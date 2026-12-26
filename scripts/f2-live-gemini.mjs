import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { createServer } from "node:http";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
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
const {
  fetchProposalsFromFeeds,
  verifyAndEvaluateProposals,
  verifySourceReachability,
} = require(path.resolve("apps/worker/dist/pipeline/sources.js"));

function loadGeminiKeyFromEnvLocal() {
  if (process.env.GEMINI_API_KEY) return process.env.GEMINI_API_KEY;
  const content = readFileSync(".env.local", "utf8");
  for (const line of content.split(/\r?\n/)) {
    const match = line.match(/^GEMINI_API_KEY=(.+)$/);
    if (match?.[1]?.trim()) {
      return match[1].trim().replace(/^["']|["']$/g, "");
    }
  }
  throw new Error("GEMINI_API_KEY not found in environment or .env.local");
}

const DIRECT_POSTGREST_URL = process.env.POSTGREST_DIRECT_URL ?? "http://127.0.0.1:13000";
const SERVICE_KEY = "f2-live-gemini-isolated-service-role";
const GEMINI_MODEL = process.env.GEMINI_MODEL ?? "gemini-3.5-flash-lite";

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

async function fetchRealLiveProposals(now) {
  const candidateFeeds = [
    "https://feeds.bbci.co.uk/mundo/rss.xml",
    "https://www.jornada.com.mx/rss/edicion.xml",
    "https://aristeguinoticias.com/feed/",
  ];

  const collected = [];
  const feedResults = [];

  for (const feedUrl of candidateFeeds) {
    try {
      const items = await fetchProposalsFromFeeds([feedUrl], { now, timeoutMs: 10_000 });
      feedResults.push({ feedUrl, status: "ok", count: items.length });
      collected.push(...items.slice(0, 4));
    } catch (err) {
      feedResults.push({
        feedUrl,
        status: "error",
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }

  // Keep up to 6 distinct valid proposals with real URLs
  const { verified } = verifyAndEvaluateProposals(collected, { now });
  const topVerified = verified.slice(0, 6);

  // Check real HTTP reachability of top sources
  const allSources = topVerified.flatMap((v) => v.sources);
  const reachability = await verifySourceReachability(allSources, { timeoutMs: 8_000 });
  const reachableUrls = new Set(reachability.reachable.map((s) => s.url));

  const reachableProposals = collected.filter((p) => {
    try {
      return reachableUrls.has(new URL(p.sourceUrl.trim()).toString());
    } catch {
      return false;
    }
  });

  const selected = reachableProposals.slice(0, 5);
  assert.ok(
    selected.length >= 3,
    `Expected at least 3 live reachable RSS proposals, got ${selected.length} (feeds: ${JSON.stringify(feedResults)})`,
  );

  return { proposals: selected, feedResults, reachability };
}

async function main() {
  process.env.GEMINI_API_KEY = loadGeminiKeyFromEnvLocal();

  const proxy = await startRestV1Proxy(DIRECT_POSTGREST_URL);
  const db = createClient(proxy.url, SERVICE_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  try {
    const episodeDate = "2026-12-30";
    const now = new Date("2026-12-30T09:00:00.000Z"); // 03:00 America/Mexico_City

    const { proposals, feedResults, reachability } = await fetchRealLiveProposals(now);

    // Run REAL Gemini 2.5 Flash (no mock transport!)
    const research = await runResearchTask(db, {
      proposals,
      episodeDate,
      now,
      geminiModel: GEMINI_MODEL,
    });

    // Open dossier from a FRESH session
    const { stdout } = await execFileAsync(
      process.execPath,
      [path.resolve("apps/worker/dist/cli/editorial.js"), "dossier", "--date", episodeDate],
      {
        encoding: "utf8",
        env: {
          ...process.env,
          SUPABASE_URL: proxy.url,
          SUPABASE_SERVICE_ROLE_KEY: SERVICE_KEY,
        },
      },
    );
    const parsed = JSON.parse(stdout);
    assert.equal(parsed.ok, true);
    const dossier = parsed.dossier;

    const currentScript = dossier.scripts.find((s) => s.is_current);
    const durationEstimate = currentScript?.metadata?.durationEstimate;
    const costEntry = dossier.costLedger[0];

    assert.equal(dossier.integrity.segmentCount, 5);
    assert.equal(dossier.integrity.allClaimsLinked, true);
    assert.ok(
      durationEstimate &&
        durationEstimate.estimatedDurationSeconds >= 840 &&
        durationEstimate.estimatedDurationSeconds <= 960,
      `Live Gemini script duration out of 840..960s: ${JSON.stringify(durationEstimate)}`,
    );
    assert.ok(costEntry.input_units > 0 && costEntry.output_units > 0, "Expected real Gemini token counts");

    mkdirSync("docs/f2", { recursive: true });
    writeFileSync(
      "docs/f2/corrida-gemini-real.json",
      JSON.stringify(
        {
          verifiedAt: new Date().toISOString(),
          provider: "google-genai-live",
          model: GEMINI_MODEL,
          feedResults,
          reachableSourcesCount: reachability.reachable.length,
          unreachableSourcesCount: reachability.unreachable.length,
          researchResult: research,
          dossier,
        },
        null,
        2,
      ),
    );

    console.log(
      JSON.stringify(
        {
          ok: true,
          provider: "google-genai-live",
          model: GEMINI_MODEL,
          episodeId: dossier.episode.id,
          scriptId: currentScript.id,
          jobRunId: research.jobRunId,
          costLedgerId: research.costLedgerId,
          inputTokens: costEntry.input_units,
          outputTokens: costEntry.output_units,
          estimatedCostUsd: costEntry.estimated_cost,
          totalWords: durationEstimate.totalWords,
          estimatedDurationSeconds: durationEstimate.estimatedDurationSeconds,
          segmentCount: dossier.integrity.segmentCount,
          claimsLinked: dossier.integrity.allClaimsLinked,
          liveSourcesCount: dossier.newsItems.length,
          elapsedMs: research.elapsedMs,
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
