import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import {
  ALL_CHARACTER_KEYS,
  CHARACTER_CATALOG_V2_2,
  getVoiceForCharacter,
  type VoiceCatalogReader,
} from "../audio/voices.js";
import {
  AI_TRANSPARENCY_STATEMENT,
  BRAND_COLORS,
  resolveBrandRepoRoot,
  wrapTextStrict,
} from "../brand/brand-v2-2.js";
import { createChannelPackages } from "../distribution/channel-packager.js";
import { renderProducerSegment720p } from "../render/episode-producer.js";
import {
  renderEpisode,
  resolveAndValidateTemplate,
} from "../render/episode-renderer.js";
import {
  computeContrastRatio,
  inspectTemplateCandidateSvg,
  sha256Buffer,
  validateAiTransparencyNotice,
  validateBrandContrastPair,
  validateFormatSafeZones,
  validateMinimumLogoSize,
  validatePublishableArtifactGate,
  validateSoberModeCompliance,
  verifyV03ManifestIntegrity,
} from "./visual-qa.js";

async function main() {
  const tmpDir = mkdtempSync(join(tmpdir(), "michi-vqa-neg-"));
  try {
    // 1. Integridad SHA-256 y estructura XML de los 13 SVG v03 y 5 fuentes TTF
    const integrity = verifyV03ManifestIntegrity();
    assert.equal(integrity.passed, true, `Integridad v03 fallida: ${integrity.errors.join("; ")}`);
    assert.equal(integrity.checkedAssets, 13);
    assert.equal(integrity.checkedFonts, 5);

    // 1b. PRUEBA NEGATIVA (IV-06): Manifiesto vacío DEBE fallar (fail-closed)
    const emptyRepo = join(tmpDir, "empty-repo");
    mkdirSync(join(emptyRepo, "05_Validacion"), { recursive: true });
    writeFileSync(
      join(emptyRepo, "05_Validacion/manifest.json"),
      JSON.stringify({ version: "empty", activos: [], fuentes_ficheros: [] }),
    );
    const emptyRes = verifyV03ManifestIntegrity(emptyRepo);
    assert.equal(emptyRes.passed, false, "Manifiesto vacío NUNCA debe aprobarse");
    assert.ok(emptyRes.errors.some((e) => e.includes("MANIFEST_INCOMPLETE_ASSETS")));
    assert.ok(emptyRes.errors.some((e) => e.includes("MANIFEST_INCOMPLETE_FONTS")));

    // 2. Preflight de plantillas candidatas: BB-09 de muestra bloqueado por EJEMPLO/marcadores
    const repoRoot = resolveBrandRepoRoot();
    const bb09Demo = readFileSync(
      resolve(repoRoot, "02_Plantillas/michinoticiero_noticia_cuadrada_1080x1080_v03.svg"),
      "utf8",
    );
    const demoCheck = inspectTemplateCandidateSvg(bb09Demo, "BB-09");
    assert.equal(demoCheck.passed, false);
    assert.ok(demoCheck.errors.some((e) => e.includes("EJEMPLO")));

    // 3. Contrastes sRGB Brand Book 2.2 p. 6 (positivos y negativos)
    assert.ok(validateBrandContrastPair(BRAND_COLORS.azulNoche, BRAND_COLORS.cremaPapel).passed);
    assert.ok(validateBrandContrastPair(BRAND_COLORS.grisPizarra, BRAND_COLORS.cremaPapel).passed);
    assert.ok(validateBrandContrastPair(BRAND_COLORS.azulNoche, BRAND_COLORS.naranjaEditorial).passed);
    assert.ok(validateBrandContrastPair(BRAND_COLORS.azulNoche, BRAND_COLORS.verdeVerificado).passed);
    assert.ok(validateBrandContrastPair(BRAND_COLORS.naranjaTexto, BRAND_COLORS.cremaPapel).passed);
    assert.ok(validateBrandContrastPair(BRAND_COLORS.verdeTexto, BRAND_COLORS.cremaPapel).passed);
    assert.equal(validateBrandContrastPair("#FFFFFF", BRAND_COLORS.naranjaEditorial).passed, false);
    assert.equal(
      validateBrandContrastPair(BRAND_COLORS.cremaPapel, BRAND_COLORS.verdeVerificado, "normal_aa").passed,
      false,
    );
    assert.ok(computeContrastRatio(BRAND_COLORS.azulNoche, BRAND_COLORS.cremaPapel) >= 14.5);

    // 4. Dimensiones mínimas de logotipo (positivos y negativos: 0, negativos, NaN)
    assert.equal(validateMinimumLogoSize("isotipo", 36).passed, true);
    assert.equal(validateMinimumLogoSize("isotipo", 0).passed, false);
    assert.equal(validateMinimumLogoSize("isotipo", -10).passed, false);
    assert.equal(validateMinimumLogoSize("cuadrado", 420).passed, true);
    assert.equal(validateMinimumLogoSize("cuadrado", 140).passed, false);
    assert.equal(validateMinimumLogoSize("horizontal", 630).passed, true);
    assert.equal(validateMinimumLogoSize("horizontal", Number.NaN).passed, false);

    // 5. Zonas seguras oficiales (positivos y NEGATIVOS: lista vacía, dimensiones <=0, coords negativas)
    assert.equal(validateFormatSafeZones("1080p", []).passed, false, "Lista vacía debe fallar");
    assert.equal(
      validateFormatSafeZones("square", [{ name: "neg", x: -1, y: 100, w: 100, h: 100 }]).passed,
      false,
      "Coordenada negativa debe fallar",
    );
    assert.equal(
      validateFormatSafeZones("square", [{ name: "zero_w", x: 100, y: 100, w: 0, h: 100 }]).passed,
      false,
      "Ancho 0 debe fallar",
    );
    assert.equal(
      validateFormatSafeZones("square", [{ name: "neg_h", x: 100, y: 100, w: 100, h: -20 }]).passed,
      false,
      "Alto negativo debe fallar",
    );
    assert.equal(
      validateFormatSafeZones("1080p", [{ name: "pleca", x: 110, y: 845, w: 960, h: 136 }]).passed,
      true,
    );
    assert.equal(
      validateFormatSafeZones("vertical", [{ name: "titular", x: 72, y: 1020, w: 848, h: 280 }]).passed,
      true,
    );
    assert.equal(
      validateFormatSafeZones("youtube_banner", [{ name: "logo", x: 507, y: 508, w: 1546, h: 423 }]).passed,
      true,
    );

    // 6. PRUEBAS NEGATIVAS de renderer: combinaciones incompatibles, sin veredicto, sin fuente, overflow, provisional
    assert.throws(
      () => resolveAndValidateTemplate("square", "estandar", "vertical_9x16"),
      /RENDER_TEMPLATE_PROFILE_MISMATCH/,
    );
    assert.throws(
      () => resolveAndValidateTemplate("720p", "estandar", "dato_verificado"),
      /RENDER_TEMPLATE_PROFILE_MISMATCH/,
    );
    assert.throws(
      () => resolveAndValidateTemplate("vertical", "estandar", "pleca"),
      /RENDER_TEMPLATE_PROFILE_MISMATCH/,
    );
    assert.throws(
      () =>
        wrapTextStrict(
          "México: información pública y verificación extraordinariamente larga para comprobar los recortes y rechazar desbordamientos sin truncar silenciosamente",
          34,
          2,
          "headline",
        ),
      /RENDER_TEXT_OVERFLOW/,
    );

    await assert.rejects(
      () =>
        renderEpisode({
          audioPath: join(tmpDir, "missing.wav"),
          outputPath: join(tmpDir, "out.mp4"),
          durationSeconds: 1,
          profile: "square",
          templateKind: "dato_verificado",
          sourceLabel: "INEGI 2026",
        }),
      /RENDER_MISSING_VERDICT/,
    );

    await assert.rejects(
      () =>
        renderEpisode({
          audioPath: join(tmpDir, "missing.wav"),
          outputPath: join(tmpDir, "out.mp4"),
          durationSeconds: 1,
          profile: "square",
          templateKind: "noticia_cuadrada",
          headline: "Nota sin fuente",
        }),
      /RENDER_MISSING_SOURCE/,
    );

    await assert.rejects(
      () =>
        renderEpisode({
          audioPath: join(tmpDir, "missing.wav"),
          outputPath: join(tmpDir, "out.mp4"),
          durationSeconds: 1,
          profile: "720p",
          publishable: true,
          headline: "Nota publicable sin activos",
        }),
      /RENDER_PROVISIONAL_ASSETS_FORBIDDEN/,
    );

    // 7. PRUEBA NEGATIVA del producer real en modo sobrio con personaje no autorizado
    await assert.rejects(
      () =>
        renderProducerSegment720p({
          scenarioPath: join(tmpDir, "bg.png"),
          characterLoopPath: join(tmpDir, "loop.mp4"),
          audioPath: join(tmpDir, "audio.m4a"),
          segmentSrtPath: join(tmpDir, "seg.srt"),
          outputPath: join(tmpDir, "seg.mp4"),
          durationSeconds: 1,
          segmentNumber: 1,
          title: "Alerta grave",
          characterLabel: "Michi Reportero",
          primaryCharacterKey: "reporter_01",
          isTragic: true,
          fontFile: null,
        }),
      /PRODUCER_SOBER_VIOLATION/,
    );

    // 8. Catálogo 9 personajes + candado independiente D07 para CAT-09 (incluso con is_active=true y allowInactive=true!)
    assert.equal(ALL_CHARACTER_KEYS.length, 9);
    assert.equal(CHARACTER_CATALOG_V2_2.length, 9);
    const fakeActiveBrisaCatalog = {
      from: () => ({
        select: () => ({
          eq: () => ({
            maybeSingle: async () => ({
              data: {
                character_key: "meteorology_01",
                voice_id: "attempted-fake-id",
                model_id: "eleven_multilingual_v2",
                is_active: true,
                validated_at: "2026-12-30T00:00:00Z",
                d07_approved: false,
              },
              error: null,
            }),
          }),
        }),
      }),
    } as unknown as VoiceCatalogReader;

    await assert.rejects(
      () => getVoiceForCharacter("meteorology_01", fakeActiveBrisaCatalog, true),
      /VOICE_CATALOG_PENDING_D07/,
      "CAT-09 Brisa Centella NO debe poder resolverse sin d07_approved=true ni siquiera con allowInactive=true",
    );

    // 9. Gate ligado al hash SHA-256 del artefacto (detecta alteración de 1 byte y activos provisionales)
    const sampleArtifact = join(tmpDir, "artifact.bin");
    writeFileSync(sampleArtifact, Buffer.from("contenido-aprobado-v1"));
    const goodSha = sha256Buffer(readFileSync(sampleArtifact));
    const provFail = validatePublishableArtifactGate({
      artifactPath: sampleArtifact,
      expectedSha256: goodSha,
      usedProvisionalStage: true,
      brandAssetsUsed: [],
      editorialMode: "estandar",
      primaryCharacter: "anchor_01",
      accentHexUsed: BRAND_COLORS.naranjaEditorial,
      templateId: "BB-07",
    });
    assert.equal(provFail.passed, false);
    assert.ok(provFail.violations.includes("PROVISIONAL_ASSETS_IN_PUBLISHABLE_OUTPUT"));

    // Alterar 1 byte -> hash debe fallar
    writeFileSync(sampleArtifact, Buffer.from("contenido-aprobado-v2"));
    const hashFail = validatePublishableArtifactGate({
      artifactPath: sampleArtifact,
      expectedSha256: goodSha,
      usedProvisionalStage: false,
      brandAssetsUsed: [sampleArtifact],
      editorialMode: "estandar",
      primaryCharacter: "anchor_01",
      accentHexUsed: BRAND_COLORS.naranjaEditorial,
      templateId: "BB-07",
    });
    assert.equal(hashFail.passed, false);
    assert.ok(hashFail.violations.some((v) => v.includes("ARTIFACT_HASH_MISMATCH")));

    // 10. Modo sobrio y declaración D03
    assert.equal(
      validateSoberModeCompliance({
        editorialMode: "sobrio",
        primaryCharacter: "anchor_01",
        allowHumor: false,
        accentHexUsed: BRAND_COLORS.grisPizarra,
        templateId: "BB-08",
      }).passed,
      true,
    );
    const pkgs = createChannelPackages({
      episodeDate: "2026-12-30",
      title: "Prueba de homologación 2.2",
      summary: "Resumen interno.",
      artifactSha256: "a".repeat(64),
      durationSeconds: 15,
    });
    for (const pkg of pkgs) {
      assert.equal(validateAiTransparencyNotice(pkg.caption), true);
    }
    assert.equal(validateAiTransparencyNotice(AI_TRANSPARENCY_STATEMENT), true);

    console.log(
      "TEST PASSED: QA visual fail-closed Brand Book 2.2 (manifiesto vacío, geometría negativa, plantillas incompatibles, sin veredicto/fuente por defecto, D07 CAT-09, hash gate, D03)",
    );
  } finally {
    rmSync(tmpDir, { recursive: true, force: true });
  }
}

main().catch((err: unknown) => {
  console.error(err);
  process.exitCode = 1;
});
