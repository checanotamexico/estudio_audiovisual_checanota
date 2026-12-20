import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

export type RenderProfile = "720p" | "1080p";

export type EpisodeRenderInput = {
  audioPath: string;
  outputPath: string;
  durationSeconds: number;
  profile?: RenderProfile;
  backgroundPath?: string;
  characterLoopPath?: string;
  headline?: string;
  characterLabel?: string;
  isMourning?: boolean;
};

export type EpisodeRenderResult = {
  outputPath: string;
  artifactSha256: string;
  width: number;
  height: number;
  fps: number;
  profile: RenderProfile;
};

function resolveSystemFont(): string | null {
  const candidates = [
    "C:/Windows/Fonts/arial.ttf",
    "C:/Windows/Fonts/segoeui.ttf",
    "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
    "/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf",
  ];
  for (const candidate of candidates) {
    if (existsSync(candidate)) {
      return candidate.replace(":", "\\:");
    }
  }
  return null;
}

function escapeDrawtext(text: string): string {
  return text
    .replace(/\\/g, "\\\\")
    .replace(/:/g, "\\:")
    .replace(/'/g, "")
    .replace(/[\r\n]+/g, " ")
    .slice(0, 90);
}

export async function computeFileSha256(filePath: string): Promise<string> {
  const buffer = await readFile(filePath);
  return createHash("sha256").update(buffer).digest("hex");
}

export async function renderEpisode(
  input: EpisodeRenderInput,
): Promise<EpisodeRenderResult> {
  if (!Number.isFinite(input.durationSeconds) || input.durationSeconds <= 0) {
    throw new Error("RENDER_INVALID: duration must be positive");
  }

  const profile: RenderProfile = input.profile ?? "720p";
  const width = profile === "1080p" ? 1920 : 1280;
  const height = profile === "1080p" ? 1080 : 720;
  const scaleFactor = profile === "1080p" ? 1.5 : 1;

  const bgColor = input.isMourning ? "0x18181b" : "0x0f172a";
  const bannerColor = input.isMourning ? "0x3f3f46" : "0x1d4ed8";
  const safeHeadline = escapeDrawtext(input.headline ?? "EL MICHINOTICIERO - EDICION DIARIA");
  const safeCharacter = escapeDrawtext(input.characterLabel ?? "ESTUDIO CENTRAL");
  const fontFile = resolveSystemFont();

  const hasCustomBg = Boolean(input.backgroundPath && existsSync(input.backgroundPath));
  const hasCharacterLoop = Boolean(input.characterLoopPath && existsSync(input.characterLoopPath));

  const args: string[] = ["-y"];

  if (hasCustomBg && input.backgroundPath) {
    args.push("-loop", "1", "-i", input.backgroundPath);
  } else {
    args.push("-f", "lavfi", "-i", `color=c=${bgColor}:s=${width}x${height}:r=30`);
  }

  if (hasCharacterLoop && input.characterLoopPath) {
    args.push("-stream_loop", "-1", "-i", input.characterLoopPath);
  }

  args.push("-i", input.audioPath);

  const audioInputIdx = hasCharacterLoop ? 2 : 1;

  const filters: string[] = [
    `[0:v]scale=${width}:${height}:force_original_aspect_ratio=increase,crop=${width}:${height},fps=30[bg]`,
  ];

  let currentVideo = "[bg]";
  const charSize = Math.round(480 * scaleFactor);
  const boxSize = Math.round(400 * scaleFactor);
  const boxX = Math.round((width - boxSize) / 2);
  const boxY = Math.round(120 * scaleFactor);

  if (hasCharacterLoop) {
    filters.push(`[1:v]scale=${charSize}:${charSize}:force_original_aspect_ratio=decrease[char]`);
    filters.push(`${currentVideo}[char]overlay=(W-w)/2:(H-h)/2-${Math.round(20 * scaleFactor)}[stage]`);
    currentVideo = "[stage]";
  } else {
    filters.push(`${currentVideo}drawbox=x=${boxX}:y=${boxY}:w=${boxSize}:h=${boxSize}:color=0x1e293b@0.95:t=fill[stage]`);
    currentVideo = "[stage]";
  }

  const topBarH = Math.round(56 * scaleFactor);
  const ltX = Math.round(64 * scaleFactor);
  const ltY = Math.round(568 * scaleFactor);
  const ltW = Math.round(1152 * scaleFactor);
  const ltH = Math.round(88 * scaleFactor);
  const accentW = Math.round(12 * scaleFactor);

  const graphicChain = [
    `${currentVideo}drawbox=x=0:y=0:w=${width}:h=${topBarH}:color=${bannerColor}@0.92:t=fill`,
    `drawbox=x=${ltX}:y=${ltY}:w=${ltW}:h=${ltH}:color=0x020617@0.88:t=fill`,
    `drawbox=x=${ltX}:y=${ltY}:w=${accentW}:h=${ltH}:color=${bannerColor}:t=fill`,
  ];

  if (fontFile) {
    graphicChain.push(
      `drawtext=fontfile='${fontFile}':text='EL MICHINOTICIERO | ${safeCharacter}':x=${Math.round(24 * scaleFactor)}:y=${Math.round(18 * scaleFactor)}:fontsize=${Math.round(22 * scaleFactor)}:fontcolor=white`,
      `drawtext=fontfile='${fontFile}':text='${safeHeadline}':x=${Math.round(92 * scaleFactor)}:y=${Math.round(598 * scaleFactor)}:fontsize=${Math.round(24 * scaleFactor)}:fontcolor=white`,
    );
  }

  filters.push(`${graphicChain.join(",")}[outv]`);

  args.push(
    "-filter_complex",
    filters.join(";"),
    "-map",
    "[outv]",
    "-map",
    `${audioInputIdx}:a:0`,
    "-t",
    String(input.durationSeconds),
    "-c:v",
    "libx264",
    "-pix_fmt",
    "yuv420p",
    "-c:a",
    "aac",
    "-ar",
    "48000",
    "-shortest",
    input.outputPath,
  );

  await execFileAsync("ffmpeg", args);

  const artifactSha256 = await computeFileSha256(input.outputPath);

  return {
    outputPath: input.outputPath,
    artifactSha256,
    width,
    height,
    fps: 30,
    profile,
  };
}