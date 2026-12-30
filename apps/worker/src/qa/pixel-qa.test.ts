import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { promisify } from "node:util";
import {
  inspectSafeZoneMarginsPixels,
  inspectSoberModePixels,
  measureRenderedRegionContrast,
} from "./pixel-qa.js";

const execFileAsync = promisify(execFile);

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

  // 1b. Prueba positiva de detección: modo estándar P01 SÍ contiene píxeles naranja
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
  assert.equal(plecaContrast.passedAA, true);

  const bb10Contrast = await measureRenderedRegionContrast(
    resolve(evDir, "R06-cuadrado-ultima-hora-BB10.png"),
    { x: 72, y: 200, w: 936, h: 200 },
  );
  assert.equal(bb10Contrast.passedAA, true);

  const bb11VerdictContrast = await measureRenderedRegionContrast(
    resolve(evDir, "R07-cuadrado-dato-verificado-BB11.png"),
    { x: 72, y: 430, w: 936, h: 120 },
  );
  assert.equal(bb11VerdictContrast.passedAA, true);

  // 4. PRUEBAS NEGATIVAS DE PÍXELES REALES (contraste, recortes/fuga de zona segura y modo sobrio)
  const tmpDir = mkdtempSync(join(tmpdir(), "michi-pixel-neg-"));
  try {
    // 4a. Negativa modo sobrio: inyectar bloque Naranja Editorial #FF6B2B -> DEBE ser rechazado
    const badSoberPng = join(tmpDir, "bad-sober.png");
    await execFileAsync("ffmpeg", [
      "-y",
      "-f",
      "lavfi",
      "-i",
      "color=c=0x132238:s=320x180:d=1",
      "-vf",
      "drawbox=x=40:y=40:w=20:h=20:color=0xFF6B2B:t=fill",
      "-frames:v",
      "1",
      badSoberPng,
    ]);
    const badSoberRes = await inspectSoberModePixels(badSoberPng);
    assert.equal(badSoberRes.passed, false, "Debe rechazar fotograma sobrio con píxeles naranja");
    assert.ok(badSoberRes.orangePixelCount >= 350);

    // 4b. Negativa recortes/zona segura: fuga en margen prohibido x=20 (< 72) en 1080x1080 -> DEBE ser rechazada
    const badMarginPng = join(tmpDir, "bad-margin-square.png");
    await execFileAsync("ffmpeg", [
      "-y",
      "-f",
      "lavfi",
      "-i",
      "color=c=0xF7F4EE:s=1080x1080:d=1",
      "-vf",
      "drawbox=x=20:y=200:w=80:h=40:color=0x132238:t=fill",
      "-frames:v",
      "1",
      badMarginPng,
    ]);
    const badMarginRes = await inspectSafeZoneMarginsPixels(badMarginPng, "square");
    assert.equal(badMarginRes.passed, false, "Debe rechazar fuga de píxeles fuera de zona segura 72px");
    assert.ok(badMarginRes.leakedPixels > 0);

    // 4c. Negativa contraste: texto blanco #FFFFFF sobre Naranja Editorial #FF6B2B (~2.84:1 < 4.5:1) -> DEBE ser rechazada
    const badContrastPng = join(tmpDir, "bad-contrast.png");
    await execFileAsync("ffmpeg", [
      "-y",
      "-f",
      "lavfi",
      "-i",
      "color=c=0xFF6B2B:s=400x200:d=1",
      "-vf",
      "drawbox=x=50:y=50:w=100:h=40:color=0xFFFFFF:t=fill",
      "-frames:v",
      "1",
      badContrastPng,
    ]);
    const badContrastRes = await measureRenderedRegionContrast(badContrastPng, {
      x: 0,
      y: 0,
      w: 400,
      h: 200,
    });
    assert.equal(
      badContrastRes.passedAA,
      false,
      `Contraste blanco/naranja debe fallar AA, medido=${badContrastRes.contrastRatio}:1`,
    );
    assert.ok(badContrastRes.contrastRatio < 3.5);
  } finally {
    rmSync(tmpDir, { recursive: true, force: true });
  }

  console.log(
    "TEST PASSED: QA real de píxeles (positivos + negativos: sobrio, fuga de zona segura y contraste AA)",
    {
      plecaContrast: plecaContrast.contrastRatio,
      bb10Contrast: bb10Contrast.contrastRatio,
      bb11VerdictContrast: bb11VerdictContrast.contrastRatio,
    },
  );
}

main().catch((err: unknown) => {
  console.error(err);
  process.exitCode = 1;
});
