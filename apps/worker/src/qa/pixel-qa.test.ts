import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import {
  inspectSafeZoneMarginsPixels,
  inspectSoberModePixels,
  measureRenderedRegionContrast,
} from "./pixel-qa.js";

async function main() {
  const evDir = resolve(process.cwd(), "../../docs/homologacion-v2.2/evidencias-render");
  if (!existsSync(evDir)) {
    throw new Error(`EVIDENCE_DIR_MISSING: ${evDir}`);
  }

  // 1. Modo sobrio REAL en píxeles (0 píxeles naranja en P02, R02, R04)
  for (const file of [
    "P02-producer-720p-sobrio.png",
    "R02-720p-sobrio.png",
    "R04-1080p-sobrio.png",
  ]) {
    const res = await inspectSoberModePixels(resolve(evDir, file));
    assert.equal(
      res.passed,
      true,
      `Modo sobrio violado en píxeles reales de ${file}: orangePixelCount=${res.orangePixelCount}`,
    );
  }

  // 1b. Prueba positiva de detección: modo estándar P01 y R06 SÍ contienen píxeles naranja
  const stdCheck = await inspectSoberModePixels(resolve(evDir, "P01-producer-720p-estandar.png"));
  assert.ok(stdCheck.orangePixelCount > 100, "P01 estándar debe contener barra Naranja Editorial");

  // 2. Zonas seguras y cero recortes en píxeles reales (BB-09, BB-10, BB-11, BB-12, BB-13)
  for (const [file, fmt] of [
    ["R05-cuadrado-noticia-BB09.png", "square"],
    ["R06-cuadrado-ultima-hora-BB10.png", "square"],
    ["R07-cuadrado-dato-verificado-BB11.png", "square"],
    ["R08-vertical-9x16-BB12.png", "vertical"],
    ["R09-portada-youtube-BB13.png", "youtube_banner"],
  ] as const) {
    const marginRes = await inspectSafeZoneMarginsPixels(resolve(evDir, file), fmt);
    assert.equal(
      marginRes.passed,
      true,
      `Fuga de píxeles fuera de zona segura en ${file} (${fmt}): leakedPixels=${marginRes.leakedPixels}`,
    );
  }

  // 3. Contraste real medido en píxeles renderizados (>= 4.5:1 AA)
  const plecaContrast = await measureRenderedRegionContrast(
    resolve(evDir, "P02-producer-720p-sobrio.png"),
    { x: 73, y: 563, w: 640, h: 91 },
  );
  assert.equal(
    plecaContrast.passedAA,
    true,
    `Contraste insuficiente en pleca BB-08: ${plecaContrast.contrastRatio}:1`,
  );

  const bb10Contrast = await measureRenderedRegionContrast(
    resolve(evDir, "R06-cuadrado-ultima-hora-BB10.png"),
    { x: 72, y: 200, w: 936, h: 200 },
  );
  assert.equal(
    bb10Contrast.passedAA,
    true,
    `Contraste insuficiente en BB-10 Última Hora: ${bb10Contrast.contrastRatio}:1`,
  );

  const bb11VerdictContrast = await measureRenderedRegionContrast(
    resolve(evDir, "R07-cuadrado-dato-verificado-BB11.png"),
    { x: 72, y: 430, w: 936, h: 120 },
  );
  assert.equal(
    bb11VerdictContrast.passedAA,
    true,
    `Contraste insuficiente en veredicto BB-11 Engañosa: ${bb11VerdictContrast.contrastRatio}:1`,
  );

  console.log("TEST PASSED: QA real de píxeles (0 naranja en sobrio, 0 fugas fuera de zona segura en BB-09..BB-13, contraste AA medido en píxeles)", {
    plecaContrast: plecaContrast.contrastRatio,
    bb10Contrast: bb10Contrast.contrastRatio,
    bb11VerdictContrast: bb11VerdictContrast.contrastRatio,
  });
}

main().catch((err: unknown) => {
  console.error(err);
  process.exitCode = 1;
});
