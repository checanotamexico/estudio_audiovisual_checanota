#!/usr/bin/env node
/**
 * Genera evidencias reales de renderizado del flujo real (episode-producer.ts) y
 * multiformato (episode-renderer.ts): 720p, 1080p, cuadrado BB-09/10/11 (4 veredictos D05),
 * vertical 9:16 BB-12 y portada YouTube BB-13, preservando acentos y marcas v03.
 */
import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

async function main() {
  const { renderEpisode } = await import("../../apps/worker/dist/render/episode-renderer.js");
  const { renderProducerSegment720p } = await import("../../apps/worker/dist/render/episode-producer.js");
  const { probeMedia } = await import("../../apps/worker/dist/qa/media-probe.js");
  const { FFMPEG_BRAND_COLORS } = await import("../../apps/worker/dist/brand/brand-v2-2.js");

  const outDir = resolve(process.cwd(), "docs/homologacion-v2.2/evidencias-render");
  const tmpDir = join(tmpdir(), `michi-evidence-v22-${Date.now()}`);
  mkdirSync(outDir, { recursive: true });
  mkdirSync(tmpDir, { recursive: true });

  const audioPath = join(tmpDir, "test-tone-48k.wav");
  const scenarioPath = join(tmpDir, "scenario.png");
  const loopPath = join(tmpDir, "loop.mp4");
  const srtPath = join(tmpDir, "seg.srt");

  await execFileAsync("ffmpeg", [
    "-y",
    "-f",
    "lavfi",
    "-i",
    "sine=frequency=440:sample_rate=48000:duration=2",
    audioPath,
  ]);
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

  const evidence = [];
  const shaLines = [];

  // 1. Evidencias del flujo REAL de episode-producer.ts (estándar BB-07 y sobrio BB-08)
  for (const mode of [
    {
      id: "P01-producer-720p-estandar",
      isTragic: false,
      title: "México: información pública y verificación diaria",
    },
    {
      id: "P02-producer-720p-sobrio",
      isTragic: true,
      title: "Alerta de Protección Civil: información verificada",
    },
  ]) {
    const mp4Path = join(tmpDir, `${mode.id}.mp4`);
    const framePath = join(outDir, `${mode.id}.png`);
    const res = await renderProducerSegment720p({
      scenarioPath,
      characterLoopPath: loopPath,
      audioPath,
      segmentSrtPath: srtPath,
      outputPath: mp4Path,
      durationSeconds: 1.5,
      segmentNumber: 1,
      title: mode.title,
      characterLabel: "Gatalina Ríos",
      primaryCharacterKey: "anchor_01",
      isTragic: mode.isTragic,
      fontFile: null,
    });
    const probe = await probeMedia(mp4Path);
    const mp4Sha256 = createHash("sha256").update(readFileSync(mp4Path)).digest("hex");
    await execFileAsync("ffmpeg", ["-y", "-i", mp4Path, "-frames:v", "1", framePath]);
    const frameSha256 = createHash("sha256").update(readFileSync(framePath)).digest("hex");

    evidence.push({
      id: mode.id,
      engine: "episode-producer.ts",
      profile: "720p",
      editorialMode: res.editorialMode,
      templateId: res.templateId,
      width: probe.width,
      height: probe.height,
      fps: probe.fps,
      videoCodec: probe.videoCodec,
      pixelFormat: probe.pixelFormat,
      audioCodec: probe.audioCodec,
      audioSampleRate: probe.audioSampleRate,
      mp4Sha256,
      frameFile: `${mode.id}.png`,
      frameSha256,
    });
    shaLines.push(`${mp4Sha256}  ${mode.id}.mp4 (temporal verificado)`);
    shaLines.push(`${frameSha256}  ${mode.id}.png`);
  }

  // 2. Evidencias multiformato de episode-renderer.ts (720p, 1080p, BB-09/10/11, BB-12, BB-13)
  const samples = [
    {
      id: "R01-720p-estandar",
      profile: "720p",
      editorialMode: "estandar",
      headline: "México: información pública y verificación diaria",
      characterLabel: "Gatalina Ríos",
    },
    {
      id: "R02-720p-sobrio",
      profile: "720p",
      editorialMode: "sobrio",
      headline: "Cobertura sobria: protocolo de Protección Civil",
      characterLabel: "Gatalina Ríos",
    },
    {
      id: "R03-1080p-estandar",
      profile: "1080p",
      editorialMode: "estandar",
      headline: "México: información pública en alta definición",
      characterLabel: "Gatalina Ríos",
    },
    {
      id: "R04-1080p-sobrio",
      profile: "1080p",
      editorialMode: "sobrio",
      headline: "Cobertura sobria 1080p: sin acento naranja",
      characterLabel: "Gatalina Ríos",
    },
    {
      id: "R05-cuadrado-noticia-BB09",
      profile: "square",
      editorialMode: "estandar",
      templateKind: "noticia_cuadrada",
      category: "INFORMACIÓN PÚBLICA",
      headline: "México: datos oficiales verificados en plantilla BB-09",
      sourceLabel: "DOF / INEGI · Consulta 30/12/2026",
    },
    {
      id: "R06-cuadrado-ultima-hora-BB10",
      profile: "square",
      editorialMode: "estandar",
      templateKind: "ultima_hora",
      headline: "Alerta confirmada con contraste AA en BB-10",
      sourceLabel: "Protección Civil México · 30/12/2026",
    },
    {
      id: "R07-cuadrado-dato-verificado-BB11",
      profile: "square",
      editorialMode: "estandar",
      templateKind: "dato_verificado",
      verdict: "Engañosa",
      headline: "Verificación documental con veredicto explícito D05",
      sourceLabel: "Archivo público verificado · 30/12/2026",
    },
    {
      id: "R08-vertical-9x16-BB12",
      profile: "vertical",
      editorialMode: "estandar",
      templateKind: "vertical_9x16",
      category: "VERIFICACIÓN",
      headline: "México: información pública en formato 9:16 sin recorte",
      sourceLabel: "INEGI / Diario Oficial · 30/12/2026",
    },
    {
      id: "R09-portada-youtube-BB13",
      profile: "youtube_banner",
      editorialMode: "estandar",
      templateKind: "portada_youtube",
      headline: "Periodismo serio, personalidad felina · Información verificada",
    },
  ];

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
      category: s.category,
      sourceLabel: s.sourceLabel,
    });

    const probe = await probeMedia(mp4Path);
    await execFileAsync("ffmpeg", ["-y", "-i", mp4Path, "-frames:v", "1", framePath]);
    const frameSha256 = createHash("sha256").update(readFileSync(framePath)).digest("hex");

    evidence.push({
      id: s.id,
      engine: "episode-renderer.ts",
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
        note: "Pruebas técnicas en entorno aislado (flujo real episode-producer.ts + episode-renderer.ts). Sin publicación real. D07 sigue pendiente.",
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
