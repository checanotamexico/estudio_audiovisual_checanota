import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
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
} from "../brand/brand-v2-2.js";
import { createChannelPackages } from "../distribution/channel-packager.js";
import {
  computeContrastRatio,
  inspectTemplateCandidateSvg,
  validateAiTransparencyNotice,
  validateBrandContrastPair,
  validateFormatSafeZones,
  validateMinimumLogoSize,
  validateSoberModeCompliance,
  verifyV03ManifestIntegrity,
} from "./visual-qa.js";

async function main() {
  // 1. Integridad SHA-256 y estructura XML de los 13 SVG v03 y 5 fuentes TTF
  const integrity = verifyV03ManifestIntegrity();
  assert.equal(integrity.passed, true, `Integridad v03 fallida: ${integrity.errors.join("; ")}`);
  assert.equal(integrity.checkedAssets, 13, "Deben verificarse exactamente 13 activos SVG v03");
  assert.equal(integrity.checkedFonts, 5, "Deben verificarse exactamente 5 archivos TTF oficiales");

  // 2. Preflight de plantillas candidatas: BB-09 de muestra debe ser bloqueado por EJEMPLO/marcadores
  const repoRoot = resolveBrandRepoRoot();
  const bb09Demo = readFileSync(
    resolve(repoRoot, "02_Plantillas/michinoticiero_noticia_cuadrada_1080x1080_v03.svg"),
    "utf8",
  );
  const demoCheck = inspectTemplateCandidateSvg(bb09Demo, "BB-09");
  assert.equal(demoCheck.passed, false, "BB-09 de demostración debe quedar bloqueado");
  assert.ok(
    demoCheck.errors.some((e) => e.includes("EJEMPLO")),
    "Debe detectar el rótulo EJEMPLO visible",
  );

  // 3. Contrastes sRGB Brand Book 2.2 p. 6
  assert.ok(validateBrandContrastPair(BRAND_COLORS.azulNoche, BRAND_COLORS.cremaPapel).passed);
  assert.ok(validateBrandContrastPair(BRAND_COLORS.grisPizarra, BRAND_COLORS.cremaPapel).passed);
  assert.ok(validateBrandContrastPair(BRAND_COLORS.azulNoche, BRAND_COLORS.naranjaEditorial).passed);
  assert.ok(validateBrandContrastPair(BRAND_COLORS.azulNoche, BRAND_COLORS.verdeVerificado).passed);
  assert.ok(validateBrandContrastPair(BRAND_COLORS.naranjaTexto, BRAND_COLORS.cremaPapel).passed);
  assert.ok(validateBrandContrastPair(BRAND_COLORS.verdeTexto, BRAND_COLORS.cremaPapel).passed);
  // Pares NO aptos según Brand Book 2.2 p. 6
  assert.equal(validateBrandContrastPair("#FFFFFF", BRAND_COLORS.naranjaEditorial).passed, false);
  assert.equal(
    validateBrandContrastPair(BRAND_COLORS.cremaPapel, BRAND_COLORS.verdeVerificado, "normal_aa").passed,
    false,
  );
  assert.ok(computeContrastRatio(BRAND_COLORS.azulNoche, BRAND_COLORS.cremaPapel) >= 14.5);

  // 4. Dimensiones mínimas de logotipo (Brand Book 2.2 p. 5)
  assert.equal(validateMinimumLogoSize("isotipo", 36).passed, true);
  assert.equal(validateMinimumLogoSize("isotipo", 24).passed, false);
  assert.equal(validateMinimumLogoSize("cuadrado", 420).passed, true);
  assert.equal(validateMinimumLogoSize("cuadrado", 140).passed, false);
  assert.equal(validateMinimumLogoSize("horizontal", 630).passed, true);
  assert.equal(validateMinimumLogoSize("horizontal", 140).passed, false);

  // 5. Zonas seguras oficiales por formato (720p, 1080p, cuadrado, vertical, YouTube)
  assert.equal(
    validateFormatSafeZones("1080p", [{ name: "pleca", x: 110, y: 845, w: 960, h: 136 }]).passed,
    true,
  );
  assert.equal(
    validateFormatSafeZones("square", [{ name: "titular", x: 72, y: 560, w: 936, h: 120 }]).passed,
    true,
  );
  assert.equal(
    validateFormatSafeZones("vertical", [{ name: "titular", x: 72, y: 1020, w: 848, h: 280 }]).passed,
    true,
  );
  assert.equal(
    validateFormatSafeZones("vertical", [{ name: "titular_fuera", x: 72, y: 1600, w: 848, h: 200 }]).passed,
    false,
  );
  assert.equal(
    validateFormatSafeZones("youtube_banner", [{ name: "logo", x: 507, y: 508, w: 1546, h: 423 }]).passed,
    true,
  );

  // 6. Catálogo conciliado de 9 personajes sin duplicados y CAT-09 pendiente D07
  assert.equal(ALL_CHARACTER_KEYS.length, 9);
  assert.equal(CHARACTER_CATALOG_V2_2.length, 9);
  const codes = new Set(CHARACTER_CATALOG_V2_2.map((c) => c.catCode));
  assert.equal(codes.size, 9, "No debe haber códigos CAT-XX duplicados");
  const voiceIds = CHARACTER_CATALOG_V2_2.map((c) => c.registeredVoiceId).filter(Boolean);
  assert.equal(new Set(voiceIds).size, 8, "Los 8 voice_id registrados deben ser únicos");
  const brisa = CHARACTER_CATALOG_V2_2.find((c) => c.catCode === "CAT-09");
  assert.ok(brisa && brisa.registeredVoiceId === null && brisa.d07Pending === true);

  const emptyCatalog = {
    from: () => ({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => ({
            data: {
              character_key: "meteorology_01",
              voice_id: null,
              model_id: "eleven_multilingual_v2",
              is_active: false,
              validated_at: null,
            },
            error: null,
          }),
        }),
      }),
    }),
  } as unknown as VoiceCatalogReader;

  await assert.rejects(
    () => getVoiceForCharacter("meteorology_01", emptyCatalog),
    /VOICE_CATALOG_PENDING_D07/,
  );

  // 7. Modo sobrio y declaración de transparencia de IA (D03)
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
  assert.equal(
    validateSoberModeCompliance({
      editorialMode: "sobrio",
      primaryCharacter: "reporter_01",
      allowHumor: true,
      accentHexUsed: BRAND_COLORS.naranjaEditorial,
      templateId: "BB-07",
    }).passed,
    false,
  );

  const pkgs = createChannelPackages({
    episodeDate: "2026-12-30",
    title: "Prueba de homologación 2.2",
    summary: "Resumen de verificación interna sin publicación.",
    artifactSha256: "a".repeat(64),
    durationSeconds: 15,
  });
  for (const pkg of pkgs) {
    assert.equal(
      validateAiTransparencyNotice(pkg.caption),
      true,
      `Falta declaración autorizada D03 en paquete ${pkg.channel}`,
    );
  }
  assert.equal(validateAiTransparencyNotice(AI_TRANSPARENCY_STATEMENT), true);

  console.log("TEST PASSED: QA visual Brand Book 2.2 (13 SVG v03, 5 TTF, contrastes, safe zones, 9 personajes, D03, modo sobrio)");
}

main().catch((err: unknown) => {
  console.error(err);
  process.exitCode = 1;
});
