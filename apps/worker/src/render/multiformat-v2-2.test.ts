import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { probeMedia } from "../qa/media-probe.js";
import { renderEpisode } from "./episode-renderer.js";

const execFileAsync = promisify(execFile);

async function main() {
  const dir = mkdtempSync(join(tmpdir(), "michi-multiformat-v22-"));
  const audioPath = join(dir, "tone.wav");

  try {
    await execFileAsync("ffmpeg", [
      "-y",
      "-f",
      "lavfi",
      "-i",
      "sine=frequency=440:sample_rate=48000:duration=2",
      audioPath,
    ]);

    const cases = [
      {
        name: "720p_estandar",
        profile: "720p" as const,
        editorialMode: "estandar" as const,
        expectedW: 1280,
        expectedH: 720,
        expectedTemplate: "BB-07",
      },
      {
        name: "720p_sobrio",
        profile: "720p" as const,
        editorialMode: "sobrio" as const,
        expectedW: 1280,
        expectedH: 720,
        expectedTemplate: "BB-08",
      },
      {
        name: "1080p_estandar",
        profile: "1080p" as const,
        editorialMode: "estandar" as const,
        expectedW: 1920,
        expectedH: 1080,
        expectedTemplate: "BB-07",
      },
      {
        name: "1080p_sobrio",
        profile: "1080p" as const,
        editorialMode: "sobrio" as const,
        expectedW: 1920,
        expectedH: 1080,
        expectedTemplate: "BB-08",
      },
      {
        name: "cuadrado_noticia_BB09",
        profile: "square" as const,
        editorialMode: "estandar" as const,
        templateKind: "noticia_cuadrada" as const,
        expectedW: 1080,
        expectedH: 1080,
        expectedTemplate: "BB-09",
      },
      {
        name: "cuadrado_ultima_hora_BB10",
        profile: "square" as const,
        editorialMode: "estandar" as const,
        templateKind: "ultima_hora" as const,
        expectedW: 1080,
        expectedH: 1080,
        expectedTemplate: "BB-10",
      },
      {
        name: "cuadrado_dato_verificado_BB11",
        profile: "square" as const,
        editorialMode: "estandar" as const,
        templateKind: "dato_verificado" as const,
        verdict: "Confirmada" as const,
        expectedW: 1080,
        expectedH: 1080,
        expectedTemplate: "BB-11",
      },
      {
        name: "vertical_9x16_BB12",
        profile: "vertical" as const,
        editorialMode: "estandar" as const,
        templateKind: "vertical_9x16" as const,
        expectedW: 1080,
        expectedH: 1920,
        expectedTemplate: "BB-12",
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
        headline: `Prueba tecnica ${c.name}`,
        characterLabel: "Gatalina Rios",
        category: "VERIFICACION",
        sourceLabel: "Fuente oficial - Prueba interna",
      });

      assert.equal(res.width, c.expectedW, `${c.name}: width`);
      assert.equal(res.height, c.expectedH, `${c.name}: height`);
      assert.equal(res.templateId, c.expectedTemplate, `${c.name}: templateId`);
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
      "TEST PASSED: validación multiformato Brand Book 2.2 (720p, 1080p, cuadrado BB-09/10/11, vertical 9:16 BB-12, modos estándar y sobrio)",
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

main().catch((err: unknown) => {
  console.error(err);
  process.exitCode = 1;
});
