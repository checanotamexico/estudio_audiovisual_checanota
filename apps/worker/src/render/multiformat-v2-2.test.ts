import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { FFMPEG_BRAND_COLORS, type VerificationVerdict } from "../brand/brand-v2-2.js";
import { probeMedia } from "../qa/media-probe.js";
import { renderProducerSegment720p } from "./episode-producer.js";
import { renderEpisode } from "./episode-renderer.js";

const execFileAsync = promisify(execFile);

async function main() {
  const dir = mkdtempSync(join(tmpdir(), "michi-multiformat-v22-"));
  const audioPath = join(dir, "tone.wav");
  const scenarioPath = join(dir, "scenario.png");
  const loopPath = join(dir, "loop.mp4");
  const srtPath = join(dir, "seg.srt");

  try {
    await execFileAsync("ffmpeg", [
      "-y",
      "-f",
      "lavfi",
      "-i",
      "sine=frequency=440:sample_rate=48000:duration=2",
      audioPath,
    ]);

    // Escenario y loop para probar el flujo REAL de episode-producer.ts (estándar y sobrio)
    await execFileAsync("ffmpeg", [
      "-y",
      "-f",
      "lavfi",
      "-i",
      `color=c=${FFMPEG_BRAND_COLORS.azulNoche}:s=1280x720:r=30:d=1`,
      "-frames:v",
      "1",
      scenarioPath,
    ]);
    await execFileAsync("ffmpeg", [
      "-y",
      "-f",
      "lavfi",
      "-i",
      `color=c=${FFMPEG_BRAND_COLORS.grisPizarra}:s=320x320:r=30:d=2`,
      "-c:v",
      "libx264",
      "-pix_fmt",
      "yuv420p",
      loopPath,
    ]);
    writeFileSync(
      srtPath,
      "1\n00:00:00,000 --> 00:00:01,500\nMéxico: información pública verificada en estudio.\n",
      "utf8",
    );

    // 1. Flujo real de episode-producer.ts: estándar (BB-07) y sobrio (BB-08)
    const prodStdOut = join(dir, "producer-estandar.mp4");
    const prodStd = await renderProducerSegment720p({
      scenarioPath,
      characterLoopPath: loopPath,
      audioPath,
      segmentSrtPath: srtPath,
      outputPath: prodStdOut,
      durationSeconds: 1.5,
      segmentNumber: 1,
      title: "México: información pública y verificación diaria",
      characterLabel: "Gatalina Ríos",
      primaryCharacterKey: "anchor_01",
      isTragic: false,
      fontFile: null,
    });
    assert.equal(prodStd.templateId, "BB-07");
    assert.equal(prodStd.editorialMode, "estandar");
    assert.equal(prodStd.brandAssetsUsed.length, 2);

    const prodSoberOut = join(dir, "producer-sobrio.mp4");
    const prodSober = await renderProducerSegment720p({
      scenarioPath,
      characterLoopPath: loopPath,
      audioPath,
      segmentSrtPath: srtPath,
      outputPath: prodSoberOut,
      durationSeconds: 1.5,
      segmentNumber: 1,
      title: "Simulacro de alerta de Protección Civil en México",
      characterLabel: "Gatalina Ríos",
      primaryCharacterKey: "anchor_01",
      isTragic: true,
      fontFile: null,
    });
    assert.equal(prodSober.templateId, "BB-08");
    assert.equal(prodSober.editorialMode, "sobrio");

    // 2. Renderer multiformato: 720p, 1080p, cuadrado BB-09/10/11 (4 veredictos D05), vertical BB-12 y YouTube BB-13
    const cases: Array<{
      name: string;
      profile: "720p" | "1080p" | "square" | "vertical" | "youtube_banner";
      editorialMode: "estandar" | "sobrio";
      templateKind?: "pleca" | "noticia_cuadrada" | "ultima_hora" | "dato_verificado" | "vertical_9x16" | "portada_youtube";
      verdict?: VerificationVerdict;
      expectedW: number;
      expectedH: number;
      expectedTemplate: string;
    }> = [
      {
        name: "720p_estandar",
        profile: "720p",
        editorialMode: "estandar",
        expectedW: 1280,
        expectedH: 720,
        expectedTemplate: "BB-07",
      },
      {
        name: "1080p_sobrio",
        profile: "1080p",
        editorialMode: "sobrio",
        expectedW: 1920,
        expectedH: 1080,
        expectedTemplate: "BB-08",
      },
      {
        name: "cuadrado_noticia_BB09",
        profile: "square",
        editorialMode: "estandar",
        templateKind: "noticia_cuadrada",
        expectedW: 1080,
        expectedH: 1080,
        expectedTemplate: "BB-09",
      },
      {
        name: "cuadrado_ultima_hora_BB10",
        profile: "square",
        editorialMode: "estandar",
        templateKind: "ultima_hora",
        expectedW: 1080,
        expectedH: 1080,
        expectedTemplate: "BB-10",
      },
      {
        name: "cuadrado_dato_verificado_enganosa_BB11",
        profile: "square",
        editorialMode: "estandar",
        templateKind: "dato_verificado",
        verdict: "Engañosa",
        expectedW: 1080,
        expectedH: 1080,
        expectedTemplate: "BB-11",
      },
      {
        name: "vertical_9x16_BB12",
        profile: "vertical",
        editorialMode: "estandar",
        templateKind: "vertical_9x16",
        expectedW: 1080,
        expectedH: 1920,
        expectedTemplate: "BB-12",
      },
      {
        name: "portada_youtube_BB13",
        profile: "youtube_banner",
        editorialMode: "estandar",
        templateKind: "portada_youtube",
        expectedW: 2560,
        expectedH: 1440,
        expectedTemplate: "BB-13",
      },
    ];

    for (const c of cases) {
      const outputPath = join(dir, `${c.name}.mp4`);
      const res = await renderEpisode({
        audioPath,
        outputPath,
        durationSeconds: 1.5,
        profile: c.profile,
        editorialMode: c.editorialMode,
        templateKind: c.templateKind,
        verdict: c.verdict,
        headline:
          c.profile === "youtube_banner"
            ? "Periodismo serio, personalidad felina · Información verificada"
            : "México: información pública y verificación documental",
        characterLabel: "Gatalina Ríos",
        category: "VERIFICACIÓN",
        sourceLabel: "DOF / INEGI · Consulta 30/12/2026",
      });

      assert.equal(res.width, c.expectedW, `${c.name}: width`);
      assert.equal(res.height, c.expectedH, `${c.name}: height`);
      assert.equal(res.templateId, c.expectedTemplate, `${c.name}: templateId`);
      assert.ok(res.brandAssetsUsed.length >= 1, `${c.name}: must composite real v03 brand asset`);
      assert.match(res.artifactSha256, /^[a-f0-9]{64}$/, `${c.name}: sha256`);

      const metrics = await probeMedia(outputPath);
      assert.equal(metrics.width, c.expectedW, `${c.name}: ffprobe width`);
      assert.equal(metrics.height, c.expectedH, `${c.name}: ffprobe height`);
      assert.equal(metrics.videoCodec, "h264", `${c.name}: h264`);
      assert.equal(metrics.pixelFormat, "yuv420p", `${c.name}: yuv420p`);
      assert.equal(metrics.audioCodec, "aac", `${c.name}: aac`);
      assert.equal(metrics.audioSampleRate, 48000, `${c.name}: 48kHz`);
    }

    console.log(
      "TEST PASSED: flujo real episode-producer (estándar/sobrio) + multiformato Brand Book 2.2 (720p, 1080p, BB-09/10/11, BB-12, BB-13 con acentos y marcas v03)",
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

main().catch((err: unknown) => {
  console.error(err);
  process.exitCode = 1;
});
