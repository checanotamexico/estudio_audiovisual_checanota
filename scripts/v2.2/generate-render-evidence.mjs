#!/usr/bin/env node
/**
 * Genera evidencias reales de renderizado multiformato Brand Book 2.2 (720p, 1080p,
 * cuadrado BB-09/10/11, vertical 9:16 BB-12, modos estándar y sobrio), extrae fotogramas PNG,
 * mide con ffprobe y calcula hashes SHA-256 sin publicar contenido real.
 */
import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

async function main() {
  // Importar compilado de apps/worker/dist
  const { renderEpisode } = await import("../../apps/worker/dist/render/episode-renderer.js");
  const { probeMedia } = await import("../../apps/worker/dist/qa/media-probe.js");

  const outDir = resolve(process.cwd(), "docs/homologacion-v2.2/evidencias-render");
  const tmpDir = join(tmpdir(), `michi-evidence-v22-${Date.now()}`);
  mkdirSync(outDir, { recursive: true });
  mkdirSync(tmpDir, { recursive: true });

  const audioPath = join(tmpDir, "test-tone-48k.wav");
  await execFileAsync("ffmpeg", [
    "-y",
    "-f",
    "lavfi",
    "-i",
    "sine=frequency=440:sample_rate=48000:duration=2",
    audioPath,
  ]);

  const samples = [
    {
      id: "R01-720p-estandar",
      profile: "720p",
      editorialMode: "estandar",
      headline: "PRUEBA INTERNA 720P MODO ESTANDAR",
      characterLabel: "Gatalina Rios",
      characterRole: "Conductora principal - Michinoticiero by Checa Nota Mexico",
    },
    {
      id: "R02-720p-sobrio",
      profile: "720p",
      editorialMode: "sobrio",
      headline: "SIMULACRO INTERNO 720P MODO SOBRIO",
      characterLabel: "Gatalina Rios",
      characterRole: "Conductora principal - Michinoticiero by Checa Nota Mexico",
    },
    {
      id: "R03-1080p-estandar",
      profile: "1080p",
      editorialMode: "estandar",
      headline: "PRUEBA INTERNA 1080P MODO ESTANDAR",
      characterLabel: "Gatalina Rios",
      characterRole: "Conductora principal - Michinoticiero by Checa Nota Mexico",
    },
    {
      id: "R04-1080p-sobrio",
      profile: "1080p",
      editorialMode: "sobrio",
      headline: "SIMULACRO INTERNO 1080P MODO SOBRIO",
      characterLabel: "Gatalina Rios",
      characterRole: "Conductora principal - Michinoticiero by Checa Nota Mexico",
    },
    {
      id: "R05-cuadrado-noticia-BB09",
      profile: "square",
      editorialMode: "estandar",
      templateKind: "noticia_cuadrada",
      category: "PRUEBA TECNICA",
      headline: "Plantilla cuadrada BB-09 validada en entorno aislado",
      sourceLabel: "Fuente interna de prueba - 30/12/2026",
    },
    {
      id: "R06-cuadrado-ultima-hora-BB10",
      profile: "square",
      editorialMode: "estandar",
      templateKind: "ultima_hora",
      headline: "Simulacro de alerta confirmada BB-10",
      sourceLabel: "Fuente interna de prueba - 30/12/2026",
    },
    {
      id: "R07-cuadrado-dato-verificado-BB11",
      profile: "square",
      editorialMode: "estandar",
      templateKind: "dato_verificado",
      verdict: "Confirmada",
      headline: "Verificacion de muestra BB-11 con matriz D05",
      sourceLabel: "Documento interno de prueba - 30/12/2026",
    },
    {
      id: "R08-vertical-9x16-BB12",
      profile: "vertical",
      editorialMode: "estandar",
      templateKind: "vertical_9x16",
      category: "PRUEBA VERTICAL",
      headline: "Formato 9:16 BB-12 dentro de zona segura",
      sourceLabel: "Fuente interna de prueba - 30/12/2026",
    },
  ];

  const evidence = [];
  const shaLines = [];

  for (const s of samples) {
    const mp4Path = join(tmpDir, `${s.id}.mp4`);
    const framePath = join(outDir, `${s.id}.png`);
    const res = await renderEpisode({
      audioPath,
      outputPath: mp4Path,
      durationSeconds: 1.5,
      profile: s.profile,
      editorialMode: s.editorialMode,
      templateKind: s.templateKind,
      verdict: s.verdict,
      headline: s.headline,
      characterLabel: s.characterLabel,
      characterRole: s.characterRole,
      category: s.category,
      sourceLabel: s.sourceLabel,
    });

    const probe = await probeMedia(mp4Path);

    await execFileAsync("ffmpeg", [
      "-y",
      "-i",
      mp4Path,
      "-frames:v",
      "1",
      framePath,
    ]);

    const frameSha256 = createHash("sha256")
      .update(readFileSync(framePath))
      .digest("hex");

    evidence.push({
      id: s.id,
      profile: res.profile,
      editorialMode: res.editorialMode,
      templateId: res.templateId,
      width: probe.width,
      height: probe.height,
      fps: probe.fps,
      videoCodec: probe.videoCodec,
      pixelFormat: probe.pixelFormat,
      audioCodec: probe.audioCodec,
      audioSampleRate: probe.audioSampleRate,
      mp4Sha256: res.artifactSha256,
      frameFile: `${s.id}.png`,
      frameSha256,
    });

    shaLines.push(`${res.artifactSha256}  ${s.id}.mp4 (temporal verificado)`);
    shaLines.push(`${frameSha256}  ${s.id}.png`);
  }

  writeFileSync(
    join(outDir, "render-evidence.json"),
    JSON.stringify(
      {
        generatedAt: new Date().toISOString(),
        brandVersion: "2.2 Master Edition",
        assetsVersion: "v03",
        note: "Pruebas técnicas en entorno aislado. Sin publicación real. D07 sigue pendiente.",
        renders: evidence,
      },
      null,
      2,
    ),
  );
  writeFileSync(join(outDir, "SHA256SUMS.txt"), `${shaLines.join("\n")}\n`);

  rmSync(tmpDir, { recursive: true, force: true });
  console.log(`Generated ${evidence.length} render evidences in ${outDir}`);
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
