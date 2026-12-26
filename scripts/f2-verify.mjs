import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { createServer } from "node:http";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

const require = createRequire(import.meta.url);
const { createClient } = require(
  path.resolve("apps/worker/node_modules/@supabase/supabase-js"),
);
const {
  runResearchTask,
  recordHumanSelection,
  runCutoffTask,
  advanceProductionAndQaWithRetention,
} = require(path.resolve("apps/worker/dist/pipeline/editorial-cycle.js"));
const {
  buildDeterministicGeminiTransport,
} = require(path.resolve("apps/worker/dist/pipeline/gemini-script-adapter.js"));

const DIRECT_POSTGREST_URL = process.env.POSTGREST_DIRECT_URL ?? "http://127.0.0.1:13000";
let SUPABASE_URL = process.env.SUPABASE_URL ?? "";
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "f2-isolated-service-role";
const ADMIN_USER_ID = process.env.F2_ADMIN_USER_ID ?? "11111111-1111-4111-8111-111111111111";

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

let db;

function buildProposalsForDate(episodeDate) {
  return [
    {
      headline: `Obras de movilidad en San Mateo Atenco y Toluca (${episodeDate})`,
      summary: "Autoridades del Estado de México publicaron el avance de obra y desvíos viales en el Valle de Toluca.",
      sourceUrl: `https://edomex.gob.mx/noticias/movilidad-toluca-${episodeDate}`,
      publisher: "Gobierno del Estado de México",
      publishedAt: `${episodeDate}T08:00:00.000Z`,
      sources: [
        {
          url: `https://eluniversal.com.mx/edomex/movilidad-${episodeDate}`,
          publisher: "El Universal",
          sourceType: "independent_secondary",
          publishedAt: `${episodeDate}T08:15:00.000Z`,
        },
      ],
    },
    {
      headline: `Fallece cronista cultural de Toluca tras accidente vial (${episodeDate})`,
      summary: "La Secretaría de Cultura del Estado de México confirmó el deceso y decretó luto comunitario.",
      sourceUrl: `https://cultura.edomex.gob.mx/comunicado-luto-${episodeDate}`,
      publisher: "Secretaría de Cultura Edomex",
      publishedAt: `${episodeDate}T07:30:00.000Z`,
    },
    {
      headline: `Metro CDMX amplía horario por operativo invernal (${episodeDate})`,
      summary: "El Sistema de Transporte Colectivo informó horarios y estaciones en Ciudad de México.",
      sourceUrl: `https://metro.cdmx.gob.mx/comunicados/operativo-${episodeDate}`,
      publisher: "Metro CDMX",
      publishedAt: `${episodeDate}T07:45:00.000Z`,
    },
    {
      headline: `Feria artesanal comunitaria en Querétaro (${episodeDate})`,
      summary: "Productores locales de Corregidora y Querétaro abrieron programa cultural y de servicios.",
      sourceUrl: `https://queretaro.gob.mx/cultura/feria-${episodeDate}`,
      publisher: "Gobierno de Querétaro",
      publishedAt: `${episodeDate}T07:00:00.000Z`,
    },
    {
      headline: `Banxico publica indicadores trimestrales de inflación en México (${episodeDate})`,
      summary: "El banco central difundió la actualización de precios y expectativas económicas.",
      sourceUrl: `https://banxico.org.mx/publicaciones/inflacion-${episodeDate}`,
      publisher: "Banco de México",
      publishedAt: `${episodeDate}T06:30:00.000Z`,
    },
    // Rejected proposals (unverified / invalid)
    {
      headline: `Nota con protocolo inválido (${episodeDate})`,
      summary: "Debe ser rechazada por protocolo no permitido.",
      sourceUrl: "javascript:alert(1)",
    },
    {
      headline: `Rumor sin fuente primaria (${episodeDate})`,
      summary: "Comentario anónimo en redes sin corroboración.",
      sourceUrl: `https://redes.example.com/rumor-${episodeDate}`,
      sources: [
        {
          url: `https://redes.example.com/rumor-${episodeDate}`,
          publisher: "Cuenta anónima",
          sourceType: "rumor",
        },
      ],
    },
  ];
}

async function openDossierInFreshSession(episodeDate) {
  const { stdout } = await execFileAsync(
    process.execPath,
    [path.resolve("apps/worker/dist/cli/editorial.js"), "dossier", "--date", episodeDate],
    {
      encoding: "utf8",
      env: {
        ...process.env,
        SUPABASE_URL,
        SUPABASE_SERVICE_ROLE_KEY: SERVICE_KEY,
      },
    },
  );
  const parsed = JSON.parse(stdout);
  assert.equal(parsed.ok, true, `Fresh session dossier failed for ${episodeDate}`);
  return parsed.dossier;
}

async function main() {
  let proxy = null;
  if (!SUPABASE_URL) {
    proxy = await startRestV1Proxy(DIRECT_POSTGREST_URL);
    SUPABASE_URL = proxy.url;
  }
  db = createClient(SUPABASE_URL, SERVICE_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  try {
  const transport = buildDeterministicGeminiTransport();
  const rejectionsAndRetries = {};

  // =========================================================================
  // CORRIDA A (2026-12-27): Fallo + reintento sin duplicar + selección humana
  // =========================================================================
  const dateA = "2026-12-27";
  const proposalsA = buildProposalsForDate(dateA);

  // 1. Fault-injected Gemini response with nonexistent source_id -> must fail & log error
  const badRefTransport = async (req) => {
    const valid = await transport(req);
    const script = JSON.parse(valid.text);
    script.segments[0].claims[0].sourceIds = ["src_inexistente_f2"];
    return { text: JSON.stringify(script), inputTokens: 100, outputTokens: 100 };
  };

  let rejectedRefError = null;
  try {
    await runResearchTask(db, {
      proposals: proposalsA,
      episodeDate: dateA,
      now: new Date("2026-12-27T09:00:00.000Z"), // 03:00 America/Mexico_City
      geminiTransport: badRefTransport,
      geminiModel: "gemini-2.5-flash",
    });
  } catch (err) {
    rejectedRefError = err instanceof Error ? err.message : String(err);
  }
  assert.match(
    rejectedRefError ?? "",
    /EDITORIAL_INVALID_REFERENCE: unknown source_id "src_inexistente_f2"/,
  );
  rejectionsAndRetries.nonexistentSourceRefRejected = rejectedRefError;

  // 2. Retry 03:00 research with valid Gemini response -> attempt=2, same single episode
  const researchA = await runResearchTask(db, {
    proposals: proposalsA,
    episodeDate: dateA,
    now: new Date("2026-12-27T09:05:00.000Z"),
    geminiTransport: transport,
    geminiModel: "gemini-2.5-flash",
  });
  assert.equal(researchA.attempt, 2, "Expected attempt=2 after retry from failure");
  assert.equal(researchA.idempotentReplay, false);
  assert.equal(researchA.verifiedCount, 5);
  assert.equal(researchA.rejectedCount, 2);
  assert.equal(researchA.scriptVersion, 1);
  assert.equal(researchA.hasMourning, true);

  // 3. Repeat 03:00 research (idempotent replay) -> must not duplicate episode or script
  const researchAReplay = await runResearchTask(db, {
    proposals: proposalsA,
    episodeDate: dateA,
    now: new Date("2026-12-27T09:10:00.000Z"),
    geminiTransport: transport,
    geminiModel: "gemini-2.5-flash",
  });
  assert.equal(researchAReplay.idempotentReplay, true);
  assert.equal(researchAReplay.episodeId, researchA.episodeId);
  rejectionsAndRetries.researchReplay = {
    episodeId: researchAReplay.episodeId,
    jobRunId: researchAReplay.jobRunId,
    idempotentReplay: researchAReplay.idempotentReplay,
    attempt: researchAReplay.attempt,
  };

  // 4. OBS-03: Human selection before 04:30 DISCARDING 1 news item (feria artesanal) -> script v2
  const { data: newsRowsA } = await db
    .from("news_items")
    .select("id, headline, source_url, metadata")
    .eq("episode_id", researchA.episodeId);
  assert.equal((newsRowsA ?? []).length, 5);

  const discardedNewsA = (newsRowsA ?? []).find((r) =>
    r.headline.includes("Feria artesanal"),
  );
  assert.ok(discardedNewsA, "Expected Feria artesanal proposal to discard in human selection");
  const selectedIdsA = (newsRowsA ?? [])
    .filter((r) => r.id !== discardedNewsA.id)
    .map((r) => r.id);
  assert.equal(selectedIdsA.length, 4, "Human selection should keep 4 and discard 1");

  const humanSelA = await recordHumanSelection(db, {
    episodeDate: dateA,
    adminUserId: ADMIN_USER_ID,
    selectedNewsItemIds: selectedIdsA,
    decisionReason:
      "Guardia descarta la nota de feria artesanal por menor urgencia frente a movilidad, luto e inflación; se redistribuyen los 5 segmentos verificados y 900 s sin relleno.",
    proposalsForRegeneration: proposalsA.slice(0, 5),
    now: new Date("2026-12-27T10:10:00.000Z"),
    geminiTransport: transport,
    geminiModel: "gemini-2.5-flash",
  });
  assert.equal(humanSelA.selectionVersion, 2);
  assert.equal(humanSelA.scriptVersion, 2);

  // 5. 04:30 cutoff for Corrida A (human selection present)
  const cutoffA = await runCutoffTask(db, {
    episodeDate: dateA,
    now: new Date("2026-12-27T10:30:00.000Z"), // 04:30 America/Mexico_City
  });
  assert.equal(cutoffA.outcome, "human_selected");
  assert.equal(cutoffA.editorialHold, false);

  // 6. Production & QA for Corrida A -> pending_approval (never auto-published)
  const prodQaA = await advanceProductionAndQaWithRetention(db, {
    episodeId: researchA.episodeId,
  });
  assert.equal(prodQaA.observedHoldDuringRendering, false);
  assert.equal(prodQaA.observedHoldDuringQa, false);
  assert.equal(prodQaA.finalStatus, "pending_approval");

  // =========================================================================
  // CORRIDA B (2026-12-28): Ausencia humana al corte 04:30 + retención en Prod/QA + reintento
  // =========================================================================
  const dateB = "2026-12-28";
  const proposalsB = buildProposalsForDate(dateB);

  // 1. 03:00 research
  const researchB = await runResearchTask(db, {
    proposals: proposalsB,
    episodeDate: dateB,
    now: new Date("2026-12-28T09:00:00.000Z"),
    geminiTransport: transport,
    geminiModel: "gemini-2.5-flash",
  });
  assert.equal(researchB.verifiedCount, 5);
  assert.equal(researchB.rejectedCount, 2);
  assert.equal(researchB.scriptVersion, 1);

  // 2. 04:30 cutoff with NO human selection -> auto_absence + editorial_hold = true
  const cutoffB = await runCutoffTask(db, {
    episodeDate: dateB,
    now: new Date("2026-12-28T10:30:00.000Z"),
  });
  assert.equal(cutoffB.outcome, "auto_advanced_with_hold");
  assert.equal(cutoffB.editorialHold, true);

  // 3. Production & QA -> editorial_hold MUST be conserved during rendering & QA, ending in held
  const prodQaB = await advanceProductionAndQaWithRetention(db, {
    episodeId: researchB.episodeId,
  });
  assert.equal(prodQaB.observedHoldDuringRendering, true);
  assert.equal(prodQaB.observedHoldDuringQa, true);
  assert.equal(prodQaB.finalStatus, "held");
  assert.equal(prodQaB.finalEditorialHold, true);

  // 4. Negative check: attempt to auto-publish or queue distribution while held -> REJECTED by DB
  const { error: pubErr } = await db
    .from("episodes")
    .update({ status: "published" })
    .eq("id", researchB.episodeId);
  assert.ok(pubErr, "Expected DB to reject published transition while held");
  assert.match(pubErr.message, /EDITORIAL_HOLD_ACTIVE|INVALID_STATUS_TRANSITION/);

  const { error: distErr } = await db.rpc("queue_distribution", {
    p_episode_id: researchB.episodeId,
    p_channel: "web",
    p_artifact_sha256: "b".repeat(64),
    p_idempotency_key: `f2-held-dist-${dateB}`,
  });
  assert.ok(distErr, "Expected DB to reject distribution while held");
  assert.match(distErr.message, /PUBLICATION_BLOCKED|PUBLISH_BLOCKED/);

  rejectionsAndRetries.absenceAutoPublishBlocked = {
    publishTransitionError: pubErr.message,
    queueDistributionError: distErr.message,
  };

  // 5. Retry 04:30 cutoff after episode is held -> must NOT duplicate episode and MUST conserve hold
  const cutoffBRetry = await runCutoffTask(db, {
    episodeDate: dateB,
    now: new Date("2026-12-28T10:35:00.000Z"),
  });
  assert.equal(cutoffBRetry.idempotentReplay, true);
  assert.equal(cutoffBRetry.episodeId, researchB.episodeId);
  assert.equal(cutoffBRetry.editorialHold, true);
  assert.equal(cutoffBRetry.status, "held");

  rejectionsAndRetries.cutoffAbsenceRetry = {
    episodeId: cutoffBRetry.episodeId,
    jobRunId: cutoffBRetry.jobRunId,
    idempotentReplay: cutoffBRetry.idempotentReplay,
    editorialHold: cutoffBRetry.editorialHold,
    status: cutoffBRetry.status,
  };

  // Verify single episode per date in DB
  const { count: epCountA } = await db
    .from("episodes")
    .select("id", { count: "exact", head: true })
    .eq("episode_date", dateA);
  const { count: epCountB } = await db
    .from("episodes")
    .select("id", { count: "exact", head: true })
    .eq("episode_date", dateB);
  assert.equal(epCountA, 1, "Expected exactly 1 episode for dateA");
  assert.equal(epCountB, 1, "Expected exactly 1 episode for dateB");

  // =========================================================================
  // CIERRE: Abrir expedientes de ambas corridas desde una SESIÓN NUEVA
  // =========================================================================
  const freshDossierA = await openDossierInFreshSession(dateA);
  const freshDossierB = await openDossierInFreshSession(dateB);

  // Verify Corrida A reconstructed from fresh session (including OBS-01 & OBS-03 assertions!)
  assert.equal(freshDossierA.episode.editorial_selection_mode, "human");
  assert.equal(freshDossierA.episode.editorial_hold, false);
  assert.equal(freshDossierA.episode.status, "pending_approval");
  assert.equal(freshDossierA.integrity.segmentCount, 5);
  assert.equal(freshDossierA.integrity.allClaimsLinked, true);
  assert.equal(freshDossierA.integrity.scriptVersionCount, 2);
  assert.equal(freshDossierA.integrity.distributionJobCount, 0);

  // OBS-03: Verify v2 excludes discarded news item, preserves v1, records rejected_news_ids & reason
  const humanSelectionRowA = freshDossierA.editorialSelections.find((s) => s.mode === "human");
  assert.ok(humanSelectionRowA, "Expected human selection record in dossier A");
  assert.deepEqual(humanSelectionRowA.rejected_news_ids, [discardedNewsA.id]);
  assert.equal(humanSelectionRowA.selected_news_ids.length, 4);
  const v2SegmentsText = freshDossierA.currentSegments.map((s) => s.text).join(" ");
  assert.ok(
    !v2SegmentsText.includes("Feria artesanal"),
    "OBS-03: v2 script must exclude discarded news item content",
  );
  const v2WordCount = freshDossierA.currentSegments
    .flatMap((s) => s.dialogue)
    .reduce((sum, l) => sum + l.text.trim().split(/\s+/).length, 0);
  assert.ok(v2WordCount >= 1900, `OBS-01: expected >=1900 words in v2, got ${v2WordCount}`);

  // Verify Corrida B reconstructed from fresh session
  assert.equal(freshDossierB.episode.editorial_selection_mode, "auto_absence");
  assert.equal(freshDossierB.episode.editorial_hold, true);
  assert.equal(freshDossierB.episode.status, "held");
  assert.equal(freshDossierB.integrity.segmentCount, 5);
  assert.equal(freshDossierB.integrity.allClaimsLinked, true);
  assert.equal(freshDossierB.integrity.scriptVersionCount, 1);
  assert.equal(freshDossierB.integrity.distributionJobCount, 0);
  const bWordCount = freshDossierB.currentSegments
    .flatMap((s) => s.dialogue)
    .reduce((sum, l) => sum + l.text.trim().split(/\s+/).length, 0);
  assert.ok(bWordCount >= 1900, `OBS-01: expected >=1900 words in Corrida B, got ${bWordCount}`);

  mkdirSync("docs/f2", { recursive: true });
  writeFileSync(
    "docs/f2/corrida-humana.json",
    JSON.stringify(freshDossierA, null, 2),
  );
  writeFileSync(
    "docs/f2/corrida-ausencia.json",
    JSON.stringify(freshDossierB, null, 2),
  );
  writeFileSync(
    "docs/f2/rechazos-y-reintentos.json",
    JSON.stringify(
      {
        verifiedAt: new Date().toISOString(),
        episodeCounts: { [dateA]: epCountA, [dateB]: epCountB },
        ...rejectionsAndRetries,
        timingsMs: {
          corridaA_research: researchA.elapsedMs,
          corridaA_humanSelection: humanSelA.elapsedMs,
          corridaA_cutoff: cutoffA.elapsedMs,
          corridaB_research: researchB.elapsedMs,
          corridaB_cutoff: cutoffB.elapsedMs,
          corridaB_cutoffRetry: cutoffBRetry.elapsedMs,
        },
      },
      null,
      2,
    ),
  );

  console.log(
    JSON.stringify(
      {
        ok: true,
        corridaA: {
          episodeId: freshDossierA.episode.id,
          status: freshDossierA.episode.status,
          selectionMode: freshDossierA.episode.editorial_selection_mode,
          editorialHold: freshDossierA.episode.editorial_hold,
          scriptVersions: freshDossierA.scripts.map((s) => ({ id: s.id, version: s.version, isCurrent: s.is_current })),
          claimsLinked: freshDossierA.integrity.allClaimsLinked,
        },
        corridaB: {
          episodeId: freshDossierB.episode.id,
          status: freshDossierB.episode.status,
          selectionMode: freshDossierB.episode.editorial_selection_mode,
          editorialHold: freshDossierB.episode.editorial_hold,
          scriptVersions: freshDossierB.scripts.map((s) => ({ id: s.id, version: s.version, isCurrent: s.is_current })),
          claimsLinked: freshDossierB.integrity.allClaimsLinked,
          distributionJobs: freshDossierB.integrity.distributionJobCount,
        },
      },
      null,
      2,
    ),
  );
  } finally {
    if (proxy) proxy.server.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
