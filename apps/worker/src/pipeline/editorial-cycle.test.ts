import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  buildDeterministicGeminiTransport,
  GeminiScriptGenerator,
} from "./gemini-script-adapter.js";
import {
  parseRssFeedXml,
  verifyAndEvaluateProposals,
  verifySourceReachability,
  type EditorialProposalInput,
} from "./sources.js";

async function main() {
  const sampleProposals: EditorialProposalInput[] = [
    {
      headline: "Obras de movilidad avanzan en San Mateo Atenco y Toluca",
      summary: "Autoridades estatales detallaron el calendario vial del Valle de Toluca.",
      sourceUrl: "https://edomex.gob.mx/noticias/movilidad-toluca-2026",
      publisher: "Gobierno del Estado de México",
      publishedAt: "2026-12-26T08:00:00.000Z",
      sources: [
        {
          url: "https://eluniversal.com.mx/edomex/movilidad-toluca-2026",
          publisher: "El Universal",
          sourceType: "independent_secondary",
          publishedAt: "2026-12-26T08:15:00.000Z",
        },
      ],
    },
    {
      headline: "Fallece destacado cronista cultural en Toluca tras accidente vial",
      summary: "La Secretaría de Cultura estatal confirmó el deceso y decretó luto comunitario.",
      sourceUrl: "https://cultura.edomex.gob.mx/comunicado-luto-cronista",
      publisher: "Secretaría de Cultura Edomex",
      publishedAt: "2026-12-26T07:30:00.000Z",
    },
    {
      headline: "Metro CDMX anuncia ampliación de horario por operativo invernal",
      summary: "El Sistema de Transporte Colectivo detalló estaciones y frecuencias en Ciudad de México.",
      sourceUrl: "https://metro.cdmx.gob.mx/comunicados/operativo-invernal",
      publisher: "Metro CDMX",
      publishedAt: "2026-12-26T07:45:00.000Z",
    },
    {
      headline: "Feria artesanal y cultural en Querétaro registra alta asistencia comunitaria",
      summary: "Productores locales de Corregidora y Querétaro presentaron actividades familiares.",
      sourceUrl: "https://queretaro.gob.mx/cultura/feria-artesanal-2026",
      publisher: "Gobierno de Querétaro",
      publishedAt: "2026-12-26T07:00:00.000Z",
    },
    {
      headline: "Banxico publica reporte trimestral de inflación en México",
      summary: "El banco central presentó indicadores de precios y expectativas para 2027.",
      sourceUrl: "https://banxico.org.mx/publicaciones/inflacion-2026",
      publisher: "Banco de México",
      publishedAt: "2026-12-26T06:30:00.000Z",
    },
    // Invalid / rejected proposals
    {
      headline: "Nota sin fuente verificable",
      summary: "Debe ser rechazada por protocolo inválido.",
      sourceUrl: "javascript:alert(1)",
    },
    {
      headline: "Rumor viral sin respaldo",
      summary: "Solo comentario en redes.",
      sourceUrl: "https://redes.example.com/rumor-123",
      sources: [
        {
          url: "https://redes.example.com/rumor-123",
          publisher: "Cuenta anónima",
          sourceType: "rumor",
        },
      ],
    },
  ];

  // 1. Verify source filtering, region classification, score, and mourning
  const { verified, rejected, sourceCatalog } = verifyAndEvaluateProposals(
    sampleProposals,
    { now: new Date("2026-12-26T09:00:00.000Z") },
  );

  assert.equal(verified.length, 5, "Expected 5 verified proposals");
  assert.equal(rejected.length, 2, "Expected 2 rejected proposals (invalid protocol + rumor-only)");
  assert.ok(sourceCatalog.size >= 6, "Expected source catalog with >= 6 identifiable sources");

  const tragicItem = verified.find((v) => v.isTragic);
  assert.ok(tragicItem, "Expected mourning item detected");
  assert.equal(tragicItem.recommendedCharacter, "anchor_01");
  assert.equal(tragicItem.tone, "sobrio");
  assert.equal(tragicItem.evaluation.allowHumor, false);

  const regions = new Set(verified.map((v) => v.editorialRegion));
  assert.ok(regions.has("edomex"));
  assert.ok(regions.has("cdmx"));
  assert.ok(regions.has("queretaro"));
  assert.ok(regions.has("national"));

  // 2. RSS parsing test
  const rss = `<?xml version="1.0"?><rss><channel><item><title>Aviso vial en Toluca</title><link>https://edomex.gob.mx/aviso-vial</link><description>Desvíos temporales en Toluca.</description><pubDate>Sat, 26 Dec 2026 08:00:00 GMT</pubDate></item></channel></rss>`;
  const parsedRss = parseRssFeedXml(rss, "edomex.gob.mx", "2026-12-26T09:00:00.000Z");
  assert.equal(parsedRss.length, 1);
  assert.equal(parsedRss[0].sourceUrl, "https://edomex.gob.mx/aviso-vial");

  // 3. Valid Gemini editorial generation (OBS-01: full 840-960s narrative duration!)
  const validGen = new GeminiScriptGenerator({
    transport: buildDeterministicGeminiTransport(),
    model: "gemini-2.5-flash",
  });
  const result = await validGen.generateEditorial(verified, {
    episodeDate: "2026-12-26",
    selectionMode: "recommended",
  });
  assert.equal(result.script.segments.length, 5);
  assert.equal(result.script.segments[0].isTragic, true);
  assert.equal(result.script.segments[0].primaryCharacter, "anchor_01");
  assert.equal(result.script.segments[0].tone, "sobrio");
  assert.ok(result.usage.estimatedCostUsd > 0);
  assert.ok(
    result.durationEstimate.totalWords >= 1900,
    `OBS-01: expected >=1900 dialogue words, got ${result.durationEstimate.totalWords}`,
  );
  assert.ok(
    result.durationEstimate.estimatedDurationSeconds >= 840 &&
      result.durationEstimate.estimatedDurationSeconds <= 960,
    `OBS-01: expected estimated duration in 840..960s, got ${result.durationEstimate.estimatedDurationSeconds}s`,
  );

  // 4. OBS-01 Negative: Reject script declaring 900s with insufficient dialogue (~50 words)
  const shortDialogueScript = structuredClone(result.script);
  for (const seg of shortDialogueScript.segments) {
    seg.dialogue = seg.dialogue.map((line) => ({
      ...line,
      text: "Texto breve insuficiente para un episodio de quince minutos.",
    }));
  }
  const shortGen = new GeminiScriptGenerator({
    transport: async () => ({ text: JSON.stringify(shortDialogueScript) }),
  });
  await assert.rejects(
    () =>
      shortGen.generateEditorial(verified, {
        episodeDate: "2026-12-26",
        selectionMode: "recommended",
      }),
    /EDITORIAL_INSUFFICIENT_SCRIPT_DURATION/,
  );

  // 5. Reject invalid JSON from Gemini
  const badJsonGen = new GeminiScriptGenerator({
    transport: async () => ({ text: "{ not-valid-json" }),
  });
  await assert.rejects(
    () =>
      badJsonGen.generateEditorial(verified, {
        episodeDate: "2026-12-26",
        selectionMode: "recommended",
      }),
    /SCRIPT_GENERATION_FAILED: invalid JSON response/,
  );

  // 6. Reject nonexistent source_id reference
  const hallucinatedSourceScript = structuredClone(result.script);
  hallucinatedSourceScript.segments[0].claims![0].sourceIds = ["src_inexistente_999"];
  const badSourceGen = new GeminiScriptGenerator({
    transport: async () => ({ text: JSON.stringify(hallucinatedSourceScript) }),
  });
  await assert.rejects(
    () =>
      badSourceGen.generateEditorial(verified, {
        episodeDate: "2026-12-26",
        selectionMode: "recommended",
      }),
    /EDITORIAL_INVALID_REFERENCE: unknown source_id "src_inexistente_999"/,
  );

  // 7. OBS-02 Negative A: Existing source_id associated with the WRONG news item
  const wrongNewsSourceScript = structuredClone(result.script);
  const seg2SourceId = result.script.segments[1].claims![0].sourceIds[0];
  wrongNewsSourceScript.segments[0].claims![0].sourceIds = [seg2SourceId];
  const wrongSourceBindGen = new GeminiScriptGenerator({
    transport: async () => ({ text: JSON.stringify(wrongNewsSourceScript) }),
  });
  await assert.rejects(
    () =>
      wrongSourceBindGen.generateEditorial(verified, {
        episodeDate: "2026-12-26",
        selectionMode: "recommended",
      }),
    /EDITORIAL_SOURCE_MISMATCH/,
  );

  // 8. OBS-02 Negative B: Claim contradicting its source (supportsClaim=false)
  const contradictedCheck = verifyAndEvaluateProposals([
    {
      headline: "Afirmación desmentida por la fuente oficial",
      summary: "La dependencia negó el hecho reportado.",
      sourceUrl: "https://ejemplo-medio.com/desmentido",
      supportsClaim: false,
    },
  ]);
  assert.equal(contradictedCheck.verified.length, 0);
  assert.equal(contradictedCheck.rejected.length, 1);
  assert.match(contradictedCheck.rejected[0].reason, /SOURCE_CONTRADICTED/);

  const conflictedCheck = verifyAndEvaluateProposals([
    {
      headline: "Nota con fuentes en conflicto en CDMX",
      summary: "Dos fuentes discrepan sobre el alcance.",
      sourceUrl: "https://medio-a.com/nota-conflicto",
      sources: [
        {
          url: "https://medio-a.com/nota-conflicto",
          publisher: "Medio A",
          supportsClaim: true,
        },
        {
          url: "https://medio-b.com/desmentido-conflicto",
          publisher: "Medio B",
          supportsClaim: false,
        },
      ],
    },
  ]);
  assert.equal(conflictedCheck.verified[0].verificationStatus, "conflicted");
  const conflictedScript = structuredClone(result.script);
  const contradictingSourceId = conflictedCheck.verified[0].sources.find(
    (s) => s.supportsClaim === false,
  )!.sourceId;
  const extendedProposals = [...verified, conflictedCheck.verified[0]];
  conflictedScript.segments[4].newsIds = [conflictedCheck.verified[0].newsId];
  conflictedScript.segments[4].claims![0].sourceIds = [contradictingSourceId];
  const contradictGen = new GeminiScriptGenerator({
    transport: async () => ({ text: JSON.stringify(conflictedScript) }),
  });
  await assert.rejects(
    () =>
      contradictGen.generateEditorial(extendedProposals, {
        episodeDate: "2026-12-26",
        selectionMode: "recommended",
      }),
    /EDITORIAL_CLAIM_CONTRADICTS_SOURCE/,
  );

  // 9. OBS-02 Negative C: Two outlets reproducing the exact same original wire/agency -> NOT independent
  const wireDupCheck = verifyAndEvaluateProposals([
    {
      headline: "Nota internacional reproducida de la misma agencia",
      summary: "Dos portales publican exactamente el mismo despacho de agencia.",
      sourceUrl: "https://portal-uno.com/despacho-efe-1",
      sources: [
        {
          url: "https://portal-uno.com/despacho-efe-1",
          publisher: "Portal Uno",
          originAgency: "Agencia EFE #2026-401",
        },
        {
          url: "https://portal-dos.com/despacho-efe-1",
          publisher: "Portal Dos",
          originAgency: "Agencia EFE #2026-401",
        },
      ],
    },
  ]);
  assert.equal(
    wireDupCheck.verified[0].verificationStatus,
    "partially_verified",
    "Two outlets sharing the same originAgency must count as 1 origin, not verified",
  );

  // 10. OBS-02 Negative D: Unreachable / 404 source rejected by verifySourceReachability
  const reachability = await verifySourceReachability(
    verified[0].sources,
    {
      fetchImpl: (async (url: string | URL) => {
        if (String(url).includes("eluniversal")) {
          return new Response("", { status: 404 });
        }
        return new Response("ok", { status: 200 });
      }) as typeof fetch,
    },
  );
  assert.equal(reachability.reachable.length, 1);
  assert.equal(reachability.unreachable.length, 1);
  assert.match(reachability.unreachable[0].reason, /SOURCE_UNREACHABLE: HTTP 404/);

  // 11. Reject nonexistent news_id reference
  const hallucinatedNewsScript = structuredClone(result.script);
  hallucinatedNewsScript.segments[1].newsIds = ["news_inexistente_999"];
  const badNewsGen = new GeminiScriptGenerator({
    transport: async () => ({ text: JSON.stringify(hallucinatedNewsScript) }),
  });
  await assert.rejects(
    () =>
      badNewsGen.generateEditorial(verified, {
        episodeDate: "2026-12-26",
        selectionMode: "recommended",
      }),
    /EDITORIAL_INVALID_REFERENCE: unknown news_id "news_inexistente_999"/,
  );

  // 12. Reject mourning violation (wrong character or non-sobrio tone)
  const badMourningScript = structuredClone(result.script);
  badMourningScript.segments[0].tone = "ludico";
  const badMourningGen = new GeminiScriptGenerator({
    transport: async () => ({ text: JSON.stringify(badMourningScript) }),
  });
  await assert.rejects(
    () =>
      badMourningGen.generateEditorial(verified, {
        episodeDate: "2026-12-26",
        selectionMode: "recommended",
      }),
    /EDITORIAL_MOURNING_VIOLATION/,
  );

  // 13. OBS-04: Transient Gemini 503 unavailability recovery + hard failure
  let transientCalls = 0;
  const deterministic = buildDeterministicGeminiTransport();
  const recoveringGen = new GeminiScriptGenerator({
    maxAttempts: 3,
    retryDelayMs: 5,
    transport: async (req) => {
      transientCalls += 1;
      if (transientCalls < 3) {
        throw new Error("503 Service Unavailable: Gemini upstream overloaded");
      }
      return deterministic(req);
    },
  });
  const recovered = await recoveringGen.generateEditorial(verified, {
    episodeDate: "2026-12-26",
    selectionMode: "recommended",
  });
  assert.equal(recovered.providerAttempts, 3, "Expected recovery on attempt 3");

  const downGen = new GeminiScriptGenerator({
    maxAttempts: 2,
    retryDelayMs: 5,
    transport: async () => {
      throw new Error("503 Service Unavailable");
    },
  });
  await assert.rejects(
    () =>
      downGen.generateEditorial(verified, {
        episodeDate: "2026-12-26",
        selectionMode: "recommended",
      }),
    /GEMINI_PROVIDER_UNAVAILABLE/,
  );

  // 14. Verify daily-worker workflow installs from apps/worker and invokes distinct tasks
  const workflowPath = path.resolve(
    process.cwd(),
    "../../.github/workflows/daily-worker.yml",
  );
  const workflowText = readFileSync(workflowPath, "utf8");
  assert.match(workflowText, /working-directory:\s*apps\/worker/);
  assert.match(workflowText, /America\/Mexico_City/);
  assert.match(workflowText, /npm run editorial:research/);
  assert.match(workflowText, /npm run editorial:cutoff/);

  console.log(
    "TEST PASSED: F2 ciclo editorial + OBS-01 (duración real), OBS-02 (fuentes/contradicción/agencia/404) y OBS-04 (recuperación 503) verificados",
  );
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
