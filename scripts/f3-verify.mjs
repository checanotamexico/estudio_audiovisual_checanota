import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { createServer } from "node:http";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);
const require = createRequire(import.meta.url);
const { createClient } = require(
  path.resolve("apps/worker/node_modules/@supabase/supabase-js"),
);
const { runResearchTask } = require(
  path.resolve("apps/worker/dist/pipeline/editorial-cycle.js"),
);
const { buildDeterministicGeminiTransport } = require(
  path.resolve("apps/worker/dist/pipeline/gemini-script-adapter.js"),
);
const {
  produceEpisode720p,
  createIsolatedElevenLabsGenerator,
} = require(path.resolve("apps/worker/dist/render/episode-producer.js"));
const { createLocalPrefixObjectStore } = require(
  path.resolve("apps/worker/dist/storage/r2.js"),
);

const DIRECT_POSTGREST_URL = process.env.POSTGREST_DIRECT_URL ?? "http://127.0.0.1:13000";
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "f3-isolated-service-role";
const ADMIN_USER_ID = process.env.F3_ADMIN_USER_ID ?? "11111111-1111-4111-8111-111111111111";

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

async function assertSignatureBlocked(db, episodeId, renderJobId, storageKey, sha256) {
  const { error } = await db.rpc("sign_episode", {
    p_episode_id: episodeId,
    p_artifact_sha256: sha256,
    p_signed_by: ADMIN_USER_ID,
    p_render_id: renderJobId,
    p_storage_key: storageKey,
  });
  assert.ok(error, "Expected sign_episode to be blocked after QA/production failure");
  return error.message;
}

async function main() {
  const proxy = await startRestV1Proxy(DIRECT_POSTGREST_URL);
  const db = createClient(proxy.url, SERVICE_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const baseWorkDir = path.join(tmpdir(), `michinoticiero-f3-${Date.now()}`);
  const storeRoot = path.join(baseWorkDir, "r2-store");
  const store = createLocalPrefixObjectStore(storeRoot);
  const audioGen = createIsolatedElevenLabsGenerator();

  try {
    const episodeDate = "2026-12-29";
    const proposals = [
      {
        headline: "Obras de movilidad en San Mateo Atenco y Toluca (2026-12-29)",
        summary: "Autoridades estatales detallaron el avance de obra vial para el Valle de Toluca.",
        sourceUrl: "https://edomex.gob.mx/noticias/movilidad-toluca-2026-12-29",
        publisher: "Gobierno del Estado de México",
        publishedAt: "2026-12-29T08:00:00.000Z",
      },
      {
        headline: "Fallece cronista cultural de Toluca tras accidente vial (2026-12-29)",
        summary: "La Secretaría de Cultura estatal confirmó el deceso y decretó luto comunitario.",
        sourceUrl: "https://cultura.edomex.gob.mx/comunicado-luto-2026-12-29",
        publisher: "Secretaría de Cultura Edomex",
        publishedAt: "2026-12-29T07:30:00.000Z",
      },
      {
        headline: "Metro CDMX amplía horario por operativo invernal (2026-12-29)",
        summary: "El Sistema de Transporte Colectivo informó horarios y estaciones en Ciudad de México.",
        sourceUrl: "https://metro.cdmx.gob.mx/comunicados/operativo-2026-12-29",
        publisher: "Metro CDMX",
        publishedAt: "2026-12-29T07:45:00.000Z",
      },
      {
        headline: "Feria artesanal comunitaria en Querétaro (2026-12-29)",
        summary: "Productores locales de Corregidora y Querétaro abrieron actividades familiares.",
        sourceUrl: "https://queretaro.gob.mx/cultura/feria-2026-12-29",
        publisher: "Gobierno de Querétaro",
        publishedAt: "2026-12-29T07:00:00.000Z",
      },
      {
        headline: "Banxico publica indicadores trimestrales de inflación en México (2026-12-29)",
        summary: "El banco central difundió la actualización de precios y expectativas.",
        sourceUrl: "https://banxico.org.mx/publicaciones/inflacion-2026-12-29",
        publisher: "Banco de México",
        publishedAt: "2026-12-29T06:30:00.000Z",
      },
    ];

    // 1. Run F2 editorial research to get a persisted episode + 5-segment/8-character/900s script
    const research = await runResearchTask(db, {
      proposals,
      episodeDate,
      now: new Date("2026-12-29T09:00:00.000Z"),
      geminiTransport: buildDeterministicGeminiTransport(),
      geminiModel: "gemini-2.5-flash",
    });

    const { data: scriptRow } = await db
      .from("episode_scripts")
      .select("id, version, content")
      .eq("id", research.scriptId)
      .single();
    const script = scriptRow.content;
    const scriptVersion = scriptRow.version;
    const episodeId = research.episodeId;

    // 2. FAULT 1: Wrong voice correspondence (reporter_01 given anchor_01 voice)
    const wrongVoiceRes = await produceEpisode720p({
      db,
      store,
      episodeId,
      episodeDate,
      script,
      scriptVersion,
      workDir: path.join(baseWorkDir, "fault-wrong-voice"),
      audioGenerator: audioGen,
      faultInjection: { type: "wrong_voice", character: "reporter_01" },
    });
    assert.equal(wrongVoiceRes.ok, false, "Wrong voice must fail production");
    assert.match(wrongVoiceRes.failureReason ?? "", /VOICE_CHARACTER_MISMATCH/);
    assert.equal(wrongVoiceRes.storageKeys.final, null, "No final must be uploaded on wrong voice");
    const wrongVoiceSignBlock = await assertSignatureBlocked(
      db,
      episodeId,
      wrongVoiceRes.renderJobId,
      `finales/${episodeDate}/v${scriptVersion}/episode-720p.mp4`,
      "a".repeat(64),
    );

    // 3. FAULT 2: 4.1-second silence injection (on full 900s episode, segment 2)
    const silenceRes = await produceEpisode720p({
      db,
      store,
      episodeId,
      episodeDate,
      script,
      scriptVersion,
      workDir: path.join(baseWorkDir, "fault-silence-4-1s"),
      audioGenerator: audioGen,
      faultInjection: { type: "silence_4_1s", atSegment: 2 },
    });
    assert.equal(silenceRes.ok, false, "4.1s silence must fail QA");
    assert.ok(
      silenceRes.qa?.blockingFailures.includes("silence_over_3_seconds"),
      "Expected silence_over_3_seconds blocking failure",
    );
    assert.ok(
      (silenceRes.qa?.metrics.maxSilenceSeconds ?? 0) >= 4.0,
      `Expected maxSilenceSeconds >= 4.0, got ${silenceRes.qa?.metrics.maxSilenceSeconds}`,
    );
    assert.equal(silenceRes.storageKeys.final, null, "No final must be uploaded on 4.1s silence");
    const silenceSignBlock = await assertSignatureBlocked(
      db,
      episodeId,
      silenceRes.renderJobId,
      `finales/${episodeDate}/v${scriptVersion}/episode-720p.mp4`,
      "b".repeat(64),
    );

    // 4. FAULT 3: Corrupt master file AFTER valid checkpoints (audio + assets + 5 segments)
    const recoveryWorkDir = path.join(baseWorkDir, "recovery-master-900s");
    const corruptRes = await produceEpisode720p({
      db,
      store,
      episodeId,
      episodeDate,
      script,
      scriptVersion,
      workDir: recoveryWorkDir,
      audioGenerator: audioGen,
      faultInjection: { type: "corrupt_file" },
      idempotencyKey: `production:720p:${episodeDate}:v${scriptVersion}:main`,
    });
    assert.equal(corruptRes.ok, false, "Corrupt master file must fail QA");
    assert.ok(
      corruptRes.qa?.blockingFailures.includes("corrupt_media_file"),
      "Expected corrupt_media_file blocking failure",
    );
    assert.equal(corruptRes.storageKeys.final, null, "No final must be uploaded on corrupt file");
    const corruptSignBlock = await assertSignatureBlocked(
      db,
      episodeId,
      corruptRes.renderJobId,
      `finales/${episodeDate}/v${scriptVersion}/episode-720p.mp4`,
      "c".repeat(64),
    );

    // 5. RECOVERY from last valid step -> reuses audio_synthesis, visual_assets, segment_renders!
    const recoveredRes = await produceEpisode720p({
      db,
      store,
      episodeId,
      episodeDate,
      script,
      scriptVersion,
      workDir: recoveryWorkDir,
      audioGenerator: audioGen,
      faultInjection: { type: "none" },
      idempotencyKey: `production:720p:${episodeDate}:v${scriptVersion}:main`,
    });
    assert.equal(recoveredRes.ok, true, `Recovery failed: ${recoveredRes.failureReason}`);
    assert.deepEqual(
      recoveredRes.reusedSteps,
      ["audio_synthesis", "visual_assets", "segment_renders"],
      "Expected recovery to reuse audio_synthesis, visual_assets, and segment_renders checkpoints",
    );
    assert.equal(recoveredRes.masterSha256, recoveredRes.verifiedStorageSha256);
    assert.ok(recoveredRes.qa?.passed, "Recovered 900s master must pass strict QA");
    assert.ok(
      recoveredRes.qa.metrics.durationSeconds >= 840 &&
        recoveredRes.qa.metrics.durationSeconds <= 960,
    );
    assert.equal(recoveredRes.qa.metrics.width, 1280);
    assert.equal(recoveredRes.qa.metrics.height, 720);
    assert.equal(recoveredRes.qa.metrics.videoCodec, "h264");
    assert.equal(recoveredRes.qa.metrics.pixelFormat, "yuv420p");
    assert.equal(recoveredRes.qa.metrics.audioCodec, "aac");
    assert.equal(recoveredRes.qa.metrics.audioSampleRate, 48000);
    assert.equal(recoveredRes.qa.metrics.isConstantFps, true);
    assert.equal(recoveredRes.qa.metrics.hasSubtitles, true);

    // 6. Extract 5 visual review frames (one per segment from the 900s master)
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
        recoveredRes.masterPath,
        "-frames:v",
        "1",
        framePath,
      ]);
      extractedFrames.push({ segment: idx + 1, timestampSeconds: ts, path: framePath });
    }

    // 7. Query linked DB records to verify full traceability
    const [epFinal, mediaAssetsRes, renderJobsRes, qaResultsRes, costRes, jobsRes] =
      await Promise.all([
        db.from("episodes").select("*").eq("id", episodeId).single(),
        db.from("media_assets").select("*").eq("episode_id", episodeId).order("created_at", { ascending: true }),
        db.from("render_jobs").select("*").eq("episode_id", episodeId).order("created_at", { ascending: true }),
        db.from("qa_results").select("*").eq("episode_id", episodeId).order("created_at", { ascending: true }),
        db.from("cost_ledger").select("*").eq("episode_id", episodeId).order("created_at", { ascending: true }),
        db.from("job_runs").select("*").like("idempotency_key", `production:720p:${episodeDate}%`).order("started_at", { ascending: true }),
      ]);

    assert.equal(epFinal.data.status, "qa_passed");
    assert.equal(epFinal.data.master_sha256, recoveredRes.verifiedStorageSha256);

    // Write F3 closure evidence files
    writeFileSync(
      "docs/f3/ffprobe-master.json",
      JSON.stringify(recoveredRes.qa.metrics.rawFfprobe, null, 2),
    );
    writeFileSync(
      "docs/f3/audio-measurements.json",
      JSON.stringify(
        {
          durationSeconds: recoveredRes.qa.metrics.durationSeconds,
          videoDurationSeconds: recoveredRes.qa.metrics.videoDurationSeconds,
          audioDurationSeconds: recoveredRes.qa.metrics.audioDurationSeconds,
          audioCodec: recoveredRes.qa.metrics.audioCodec,
          audioSampleRate: recoveredRes.qa.metrics.audioSampleRate,
          loudness: recoveredRes.qa.metrics.loudness,
          maxSilenceSeconds: recoveredRes.qa.metrics.maxSilenceSeconds,
          syncCheck: recoveredRes.qa.metrics.syncCheck,
          safeZoneCheck: recoveredRes.qa.metrics.safeZoneCheck,
        },
        null,
        2,
      ),
    );
    writeFileSync(
      "docs/f3/faults-and-recovery.json",
      JSON.stringify(
        {
          fault1_wrongVoice: {
            renderJobId: wrongVoiceRes.renderJobId,
            qaResultId: wrongVoiceRes.qaResultId,
            jobRunId: wrongVoiceRes.jobRunId,
            failureReason: wrongVoiceRes.failureReason,
            finalUploaded: wrongVoiceRes.storageKeys.final,
            signatureBlockedError: wrongVoiceSignBlock,
          },
          fault2_silence41s: {
            renderJobId: silenceRes.renderJobId,
            qaResultId: silenceRes.qaResultId,
            jobRunId: silenceRes.jobRunId,
            failureReason: silenceRes.failureReason,
            maxSilenceSeconds: silenceRes.qa?.metrics.maxSilenceSeconds,
            worstSilenceEvent: silenceRes.qa?.metrics.worstSilenceEvent,
            finalUploaded: silenceRes.storageKeys.final,
            signatureBlockedError: silenceSignBlock,
          },
          fault3_corruptFile: {
            renderJobId: corruptRes.renderJobId,
            qaResultId: corruptRes.qaResultId,
            jobRunId: corruptRes.jobRunId,
            failureReason: corruptRes.failureReason,
            executedStepsBeforeFailure: corruptRes.executedSteps,
            finalUploaded: corruptRes.storageKeys.final,
            signatureBlockedError: corruptSignBlock,
          },
          recoveryFromLastValidStep: {
            renderJobId: recoveredRes.renderJobId,
            qaResultId: recoveredRes.qaResultId,
            jobRunId: recoveredRes.jobRunId,
            costLedgerId: recoveredRes.costLedgerId,
            reusedSteps: recoveredRes.reusedSteps,
            executedSteps: recoveredRes.executedSteps,
            elapsedMs: recoveredRes.elapsedMs,
            masterSha256: recoveredRes.masterSha256,
            verifiedStorageSha256: recoveredRes.verifiedStorageSha256,
          },
        },
        null,
        2,
      ),
    );
    writeFileSync(
      "docs/f3/master-linkage.json",
      JSON.stringify(
        {
          episodeId,
          episodeDate,
          scriptId: scriptRow.id,
          scriptVersion,
          episodeStatus: epFinal.data.status,
          masterSha256: epFinal.data.master_sha256,
          verifiedStorageSha256: recoveredRes.verifiedStorageSha256,
          storageKeys: recoveredRes.storageKeys,
          visualReviewFrames: extractedFrames,
          mediaAssetsCount: (mediaAssetsRes.data ?? []).length,
          renderJobs: (renderJobsRes.data ?? []).map((r) => ({
            id: r.id,
            status: r.status,
            resolution: r.resolution,
            outputAssetId: r.output_asset_id,
            errorMessage: r.error_message,
          })),
          qaResults: (qaResultsRes.data ?? []).map((q) => ({
            id: q.id,
            renderJobId: q.render_job_id,
            passed: q.passed,
            blockingFailures: q.blocking_failures,
          })),
          jobRuns: (jobsRes.data ?? []).map((j) => ({
            id: j.id,
            key: j.idempotency_key,
            status: j.status,
            attempt: j.attempt,
          })),
          costLedger: (costRes.data ?? []).map((c) => ({
            id: c.id,
            provider: c.provider,
            operation: c.operation,
            estimatedCost: c.estimated_cost,
          })),
        },
        null,
        2,
      ),
    );

    console.log(
      JSON.stringify(
        {
          ok: true,
          episodeId,
          durationSeconds: recoveredRes.qa.metrics.durationSeconds,
          resolution: `${recoveredRes.qa.metrics.width}x${recoveredRes.qa.metrics.height}`,
          fps: recoveredRes.qa.metrics.fps,
          isConstantFps: recoveredRes.qa.metrics.isConstantFps,
          videoCodec: recoveredRes.qa.metrics.videoCodec,
          pixelFormat: recoveredRes.qa.metrics.pixelFormat,
          audioCodec: recoveredRes.qa.metrics.audioCodec,
          audioSampleRate: recoveredRes.qa.metrics.audioSampleRate,
          loudness: recoveredRes.qa.metrics.loudness,
          avSyncDriftSeconds: recoveredRes.qa.metrics.avSyncDriftSeconds,
          reusedSteps: recoveredRes.reusedSteps,
          verifiedStorageSha256: recoveredRes.verifiedStorageSha256,
          frames: extractedFrames.map((f) => f.path),
        },
        null,
        2,
      ),
    );
  } finally {
    proxy.server.close();
    rmSync(baseWorkDir, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
