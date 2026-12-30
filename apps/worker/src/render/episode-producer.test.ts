import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createAudioPlan } from "../audio/audio-plan.js";
import { validateVoiceCharacterMapping } from "../audio/voice-validator.js";
import type { VoiceCatalogReader } from "../audio/voices.js";
import { normalizeNewsItem } from "../pipeline/news.js";
import { LocalScriptGenerator } from "../pipeline/script-adapter.js";
import { evaluateSafeZones, validateRenderedEpisode } from "../qa/episode-qa.js";
import { createLocalPrefixObjectStore } from "../storage/r2.js";
import {
  buildEpisodeSrt,
  buildTimedSrtForSegments,
  chunkCaptionLines,
  resolveApprovedVisualAssets,
} from "./episode-producer.js";
import { createHash } from "node:crypto";

const mockVoices: Record<string, { character_key: string; voice_id: string; model_id: string; is_active: boolean; validated_at: string }> = {
  anchor_01: { character_key: "anchor_01", voice_id: "v-anchor-01", model_id: "eleven_multilingual_v2", is_active: true, validated_at: "2026-12-26T00:00:00Z" },
  anchor_02: { character_key: "anchor_02", voice_id: "v-anchor-02", model_id: "eleven_multilingual_v2", is_active: true, validated_at: "2026-12-26T00:00:00Z" },
  reporter_01: { character_key: "reporter_01", voice_id: "v-reporter-01", model_id: "eleven_multilingual_v2", is_active: true, validated_at: "2026-12-26T00:00:00Z" },
  reporter_02: { character_key: "reporter_02", voice_id: "v-reporter-02", model_id: "eleven_multilingual_v2", is_active: true, validated_at: "2026-12-26T00:00:00Z" },
  analyst_01: { character_key: "analyst_01", voice_id: "v-analyst-01", model_id: "eleven_multilingual_v2", is_active: true, validated_at: "2026-12-26T00:00:00Z" },
  comic_01: { character_key: "comic_01", voice_id: "v-comic-01", model_id: "eleven_multilingual_v2", is_active: true, validated_at: "2026-12-26T00:00:00Z" },
  guest_01: { character_key: "guest_01", voice_id: "v-guest-01", model_id: "eleven_multilingual_v2", is_active: true, validated_at: "2026-12-26T00:00:00Z" },
  narrator_01: { character_key: "narrator_01", voice_id: "v-narrator-01", model_id: "eleven_multilingual_v2", is_active: true, validated_at: "2026-12-26T00:00:00Z" },
};

const mockCatalog = {
  from: () => ({
    select: () => ({
      eq: (_col: string, val: string) => ({
        maybeSingle: async () => ({ data: mockVoices[val] ?? null, error: null }),
      }),
    }),
  }),
} as unknown as VoiceCatalogReader;

async function main() {
  const dir = mkdtempSync(join(tmpdir(), "f3-unit-"));
  try {
    // 1. Voice-to-character validation (valid & mismatched)
    const news = [
      normalizeNewsItem({
        sourceUrl: "https://edomex.gob.mx/test-f3",
        headline: "Prueba F3 de correspondencia de voces",
        summary: "Resumen de prueba para validar 8 voces y 5 segmentos.",
      }),
    ];
    const script = await new LocalScriptGenerator().generate(news);
    const plan = await createAudioPlan(script, mockCatalog);

    const validRes = await validateVoiceCharacterMapping(plan, mockCatalog);
    assert.equal(validRes.valid, true, "Expected valid 8-voice mapping");
    assert.equal(validRes.checkedCharacters.length, 8);

    const swappedPlan = structuredClone(plan);
    swappedPlan.find((i) => i.character === "reporter_01")!.voiceId = "v-anchor-01";
    const mismatchRes = await validateVoiceCharacterMapping(swappedPlan, mockCatalog);
    assert.equal(mismatchRes.valid, false, "Expected swapped voice to fail validation");
    assert.ok(
      mismatchRes.mismatches.some((m) => m.includes("VOICE_CHARACTER_MISMATCH")),
    );

    // 2. F3-OBS-03: Word-wrapped SRT generation (no mid-word cuts, full duration coverage)
    const longLine =
      "Autoridades del Estado de México confirmaron avances en infraestructura de movilidad comunitaria para Toluca y San Mateo Atenco.";
    const cues = chunkCaptionLines(longLine, 42, 2);
    assert.ok(cues.length >= 2, "Expected long sentence split across multiple cues");
    for (const cue of cues) {
      for (const l of cue.split("\n")) {
        assert.ok(l.length <= 42, `Subtitle line exceeded 42 chars: "${l}"`);
      }
    }
    assert.equal(
      cues.join(" ").replace(/\n/g, " ").replace(/\s+/g, " ").trim(),
      longLine,
      "Word-wrapping must preserve every complete word without truncation",
    );

    const srt = buildEpisodeSrt(script);
    assert.match(srt, /00:00:00,000 -->/);
    assert.match(srt, /GATALINA RIOS:/);
    assert.match(srt, /LA CHECADORA:/);
    const srtMeta = buildTimedSrtForSegments(script.segments, true);
    assert.ok(srtMeta.lastEndSeconds >= 899, `Expected full 900s coverage, got ${srtMeta.lastEndSeconds}s`);

    // 3. Safe zones check
    const goodSafe = evaluateSafeZones(1280, 720, [
      { name: "lower_third", x: 64, y: 516, w: 1152, h: 76 },
    ]);
    assert.equal(goodSafe.passed, true);

    const badSafe = evaluateSafeZones(1280, 720, [
      { name: "overflow_banner", x: 0, y: 0, w: 1280, h: 50 },
    ]);
    assert.equal(badSafe.passed, false);
    assert.ok(badSafe.violations[0]?.includes("safe_zone_violation"));

    // 4. Corrupt file check in validateRenderedEpisode
    const corruptPath = join(dir, "corrupt.mp4");
    writeFileSync(corruptPath, "NOT_A_VALID_MP4_STREAM");
    const corruptQa = await validateRenderedEpisode(corruptPath);
    assert.equal(corruptQa.passed, false);
    assert.ok(corruptQa.blockingFailures.includes("corrupt_media_file"));

    // 5. Prefix-enforced object store + SHA-256 readback
    const store = createLocalPrefixObjectStore(join(dir, "r2-sim"));
    await assert.rejects(
      () => store.putFile("otro/bad.mp4", corruptPath, "video/mp4"),
      /R2_INVALID_PREFIX/,
    );
    await store.putFile("finales/2026-12-27/test.mp4", corruptPath, "video/mp4");
    const hash = await store.getSha256("finales/2026-12-27/test.mp4");
    assert.match(hash, /^[a-f0-9]{64}$/);

    // 6. Resolución real de activos homologados + revalidación SHA-256 en checkpoints
    const approvedDir = join(dir, "approved");
    const approvedScenario = join(dir, "approved-scenario-1.png");
    const approvedLoop = join(dir, "approved-loop-anchor.mp4");
    writeFileSync(approvedScenario, "homologated-scenario-bytes-v1");
    writeFileSync(approvedLoop, "homologated-loop-bytes-v1");
    const scenSha = createHash("sha256").update("homologated-scenario-bytes-v1").digest("hex");
    const loopSha = createHash("sha256").update("homologated-loop-bytes-v1").digest("hex");

    const resolvedOk = await resolveApprovedVisualAssets({
      assetsDir: approvedDir,
      approvedStudioAssets: {
        scenarios: { 1: { path: approvedScenario, sha256: scenSha, homologated: true } },
        characterLoops: { anchor_01: { path: approvedLoop, sha256: loopSha, homologated: true } },
      },
    });
    assert.equal(resolvedOk.scenarioPaths[1], approvedScenario, "Debe resolver la ruta real del escenario homologado");
    assert.equal(resolvedOk.characterLoopPaths.anchor_01, approvedLoop, "Debe resolver la ruta real del loop homologado");
    assert.equal(resolvedOk.tamperedApprovedAssets.length, 0);
    assert.equal(resolvedOk.usedProvisionalStage, true, "Escenarios 2-5 faltantes siguen marcando provisional");

    // Alterar 1 byte del activo homologado -> debe detectarse en revalidación
    writeFileSync(approvedScenario, "homologated-scenario-bytes-v2");
    const resolvedTampered = await resolveApprovedVisualAssets({
      assetsDir: approvedDir,
      approvedStudioAssets: {
        scenarios: { 1: { path: approvedScenario, sha256: scenSha, homologated: true } },
      },
    });
    assert.ok(
      resolvedTampered.tamperedApprovedAssets.some((t) => t.startsWith("scenario_1:")),
      "Alterar 1 byte de un activo homologado debe invalidar su SHA-256",
    );

    console.log("TEST PASSED: F3 validacion de voces, zonas seguras, archivo corrupto, SRT, activos homologados y prefijos R2");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

main().catch((err: unknown) => {
  console.error(err);
  process.exitCode = 1;
});
