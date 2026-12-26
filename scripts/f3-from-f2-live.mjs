import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { createServer } from "node:http";
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);
const require = createRequire(import.meta.url);
const { createClient } = require(
  path.resolve("apps/worker/node_modules/@supabase/supabase-js"),
);
const {
  produceEpisode720p,
  createIsolatedElevenLabsGenerator,
} = require(path.resolve("apps/worker/dist/render/episode-producer.js"));
const { createLocalPrefixObjectStore } = require(
  path.resolve("apps/worker/dist/storage/r2.js"),
);

const DIRECT_POSTGREST_URL = process.env.POSTGREST_DIRECT_URL ?? "http://127.0.0.1:13000";
const SERVICE_KEY = "f3-vertical-isolated-service-role";

async function startRestV1Proxy(targetBase) {
  const server = createServer(async (req, res) => {
    try {
      const strippedPath = (req.url ?? "/").replace(/^\/rest\/v1/, "") || "/";
      const chunks = [];
      for await (const c of req) chunks.push(c);
      const body = chunks.length > 0 ? Buffer.concat(chunks) : undefined;
      const headers = {};
      for (const [k, v] of Object.entries(req.headers)) {
        if (k === "host" || k === "authorization" || k === "apikey" || k === "content-length") continue;
        if (v !== undefined) headers[k] = v;
      }
      const upstream = await fetch(`${targetBase}${strippedPath}`, {
        method: req.method,
        headers,
        body: req.method === "GET" || req.method === "HEAD" ? undefined : body,
      });
      res.statusCode = upstream.status;
      upstream.headers.forEach((v, k) => {
        if (k !== "transfer-encoding" && k !== "content-encoding") res.setHeader(k, v);
      });
      const buf = Buffer.from(await upstream.arrayBuffer());
      res.end(buf);
    } catch (err) {
      res.statusCode = 502;
      res.end(JSON.stringify({ error: String(err) }));
    }
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const addr = server.address();
  return { server, url: `http://127.0.0.1:${addr.port}` };
}

async function main() {
  // 1. Load REAL live Gemini F2 dossier (F3-OBS-05)
  const f2Live = JSON.parse(readFileSync("docs/f2/corrida-gemini-real.json", "utf8"));
  const f2Episode = f2Live.dossier.episode;
  const f2ScriptRow = f2Live.dossier.scripts.find((s) => s.is_current);
  assert.ok(f2ScriptRow, "Missing current script in docs/f2/corrida-gemini-real.json");

  const script = f2ScriptRow.content;
  const scriptVersion = f2ScriptRow.version;
  const episodeDate = f2Episode.episode_date;

  const proxy = await startRestV1Proxy(DIRECT_POSTGREST_URL);
  const db = createClient(proxy.url, SERVICE_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  // Persistent conserved output bundle (F3-OBS-04: NOT deleted!)
  const bundleDir = path.resolve(`dist/f3-master-${episodeDate}`);
  const workDir = path.join(bundleDir, "work");
  const storeRoot = path.join(bundleDir, "r2-prefix-store");
  mkdirSync(bundleDir, { recursive: true });
  const store = createLocalPrefixObjectStore(storeRoot);

  try {
    // 2. Seed the live F2 episode & script in isolated DB
    const { data: ep, error: epErr } = await db
      .from("episodes")
      .insert({
        episode_date: episodeDate,
        status: "draft",
        title: f2Episode.title,
      })
      .select("id")
      .single();
    if (epErr || !ep) throw new Error(`Seed episode failed: ${epErr?.message}`);
    const episodeId = ep.id;

    await db.from("episodes").update({ status: "researching" }).eq("id", episodeId);
    await db.from("episode_scripts").insert({
      episode_id: episodeId,
      version: scriptVersion,
      is_current: true,
      selection_mode: "recommended",
      total_duration_seconds: 900,
      model: f2Live.model,
      prompt_version: f2ScriptRow.prompt_version,
      content: script,
      status: "draft",
      metadata: f2ScriptRow.metadata,
    });
    await db.from("episodes").update({ status: "scripted" }).eq("id", episodeId);

    // 3. Produce full 900s 720p30 master from the LIVE Gemini script
    const res = await produceEpisode720p({
      db,
      store,
      episodeId,
      episodeDate,
      script,
      scriptVersion,
      workDir,
      audioGenerator: createIsolatedElevenLabsGenerator(),
      faultInjection: { type: "none" },
      idempotencyKey: `production:720p:${episodeDate}:v${scriptVersion}:f2-live`,
    });

    assert.equal(res.ok, true, `Vertical F2->F3 production failed: ${res.failureReason}`);
    assert.ok(res.srtCueCount >= 100, `Expected >=100 timed SRT cues, got ${res.srtCueCount}`);
    assert.equal(res.masterSha256, res.verifiedStorageSha256);

    // 4. Conserve reproducible bundle files (F3-OBS-04)
    const conservedMaster = path.join(bundleDir, "master-720p.mp4");
    const conservedAudio = path.join(bundleDir, "episode-audio-master.m4a");
    const conservedSrt = path.join(bundleDir, "subtitles.srt");
    copyFileSync(res.masterPath, conservedMaster);
    copyFileSync(res.audioMasterPath, conservedAudio);
    copyFileSync(res.srtPath, conservedSrt);

    // Independent SHA-256 recomputation on conserved master MP4
    const independentSha256 = createHash("sha256")
      .update(readFileSync(conservedMaster))
      .digest("hex");
    assert.equal(independentSha256, res.verifiedStorageSha256);
    writeFileSync(
      path.join(bundleDir, "master-720p.mp4.sha256"),
      `${independentSha256}  master-720p.mp4\n`,
    );

    const assetManifest = {
      sourceF2Dossier: "docs/f2/corrida-gemini-real.json",
      sourceF2EpisodeId: f2Episode.id,
      sourceF2Model: f2Live.model,
      sourceF2Words: f2ScriptRow.metadata.durationEstimate.totalWords,
      sourceF2EstimatedSeconds: f2ScriptRow.metadata.durationEstimate.estimatedDurationSeconds,
      episodeId,
      episodeDate,
      scriptVersion,
      conservedFiles: {
        masterMp4: `dist/f3-master-${episodeDate}/master-720p.mp4`,
        audioMasterM4a: `dist/f3-master-${episodeDate}/episode-audio-master.m4a`,
        subtitlesSrt: `dist/f3-master-${episodeDate}/subtitles.srt`,
        sha256File: `dist/f3-master-${episodeDate}/master-720p.mp4.sha256`,
      },
      srtCueCount: res.srtCueCount,
      independentSha256,
      storageKeys: res.storageKeys,
    };
    writeFileSync(
      path.join(bundleDir, "asset-manifest.json"),
      JSON.stringify(assetManifest, null, 2),
    );
    writeFileSync(
      path.join(bundleDir, "qa-report.json"),
      JSON.stringify(
        {
          passed: res.qa.passed,
          blockingFailures: res.qa.blockingFailures,
          metrics: { ...res.qa.metrics, rawFfprobe: undefined },
        },
        null,
        2,
      ),
    );

    // 5. Extract 5 visual review frames from the live-Gemini master (verifying clean non-truncated subtitles!)
    mkdirSync("docs/f3/frames", { recursive: true });
    const frameTimestamps = [10, 190, 370, 550, 730];
    const extractedFrames = [];
    for (const [idx, ts] of frameTimestamps.entries()) {
      const framePath = `docs/f3/frames/seg-0${idx + 1}.png`;
      await execFileAsync("ffmpeg", [
        "-y",
        "-ss",
        String(ts),
        "-i",
        conservedMaster,
        "-frames:v",
        "1",
        framePath,
      ]);
      extractedFrames.push({ segment: idx + 1, timestampSeconds: ts, path: framePath });
    }

    // 6. Update docs/f3 evidence JSONs with vertical F2->F3 integration results
    writeFileSync(
      "docs/f3/ffprobe-master.json",
      JSON.stringify(res.qa.metrics.rawFfprobe, null, 2),
    );
    writeFileSync(
      "docs/f3/audio-measurements.json",
      JSON.stringify(
        {
          sourceF2Dossier: "docs/f2/corrida-gemini-real.json",
          sourceF2Words: f2ScriptRow.metadata.durationEstimate.totalWords,
          sourceF2EstimatedSeconds: f2ScriptRow.metadata.durationEstimate.estimatedDurationSeconds,
          durationSeconds: res.qa.metrics.durationSeconds,
          videoDurationSeconds: res.qa.metrics.videoDurationSeconds,
          audioDurationSeconds: res.qa.metrics.audioDurationSeconds,
          audioCodec: res.qa.metrics.audioCodec,
          audioSampleRate: res.qa.metrics.audioSampleRate,
          loudness: res.qa.metrics.loudness,
          maxSilenceSeconds: res.qa.metrics.maxSilenceSeconds,
          srtCueCount: res.srtCueCount,
          syncCheck: res.qa.metrics.syncCheck,
          safeZoneCheck: res.qa.metrics.safeZoneCheck,
        },
        null,
        2,
      ),
    );
    writeFileSync(
      "docs/f3/master-linkage.json",
      JSON.stringify(
        {
          ...assetManifest,
          renderJobId: res.renderJobId,
          qaResultId: res.qaResultId,
          jobRunId: res.jobRunId,
          costLedgerId: res.costLedgerId,
          visualReviewFrames: extractedFrames,
          elapsedMs: res.elapsedMs,
        },
        null,
        2,
      ),
    );

    console.log(
      JSON.stringify(
        {
          ok: true,
          sourceF2Dossier: "docs/f2/corrida-gemini-real.json",
          sourceF2Words: f2ScriptRow.metadata.durationEstimate.totalWords,
          sourceF2EstimatedSeconds: f2ScriptRow.metadata.durationEstimate.estimatedDurationSeconds,
          durationSeconds: res.qa.metrics.durationSeconds,
          srtCueCount: res.srtCueCount,
          loudness: res.qa.metrics.loudness,
          independentSha256,
          conservedMaster: `dist/f3-master-${episodeDate}/master-720p.mp4`,
          elapsedMs: res.elapsedMs,
        },
        null,
        2,
      ),
    );
  } finally {
    proxy.server.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
