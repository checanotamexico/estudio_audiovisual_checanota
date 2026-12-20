import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

export type EpisodeRenderInput = {
  audioPath: string;
  outputPath: string;
  durationSeconds: number;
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
    args.push("-f", "lavfi", "-i", `color=c=${bgColor}:s=1280x720:r=30`);
  }

  if (hasCharacterLoop && input.characterLoopPath) {
    args.push("-stream_loop", "-1", "-i", input.characterLoopPath);
  }

  args.push("-i", input.audioPath);

  const audioInputIdx = hasCharacterLoop ? 2 : 1;

  const filters: string[] = [
    "[0:v]scale=1280:720:force_original_aspect_ratio=increase,crop=1280:720,fps=30[bg]",
  ];

  let currentVideo = "[bg]";

  if (hasCharacterLoop) {
    filters.push("[1:v]scale=480:480:force_original_aspect_ratio=decrease[char]");
    filters.push(`${currentVideo}[char]overlay=(W-w)/2:(H-h)/2-20[stage]`);
    currentVideo = "[stage]";
  } else {
    filters.push(`${currentVideo}drawbox=x=440:y=120:w=400:h=400:color=0x1e293b@0.95:t=fill[stage]`);
    currentVideo = "[stage]";
  }

  const graphicChain = [
    `${currentVideo}drawbox=x=0:y=0:w=1280:h=56:color=${bannerColor}@0.92:t=fill`,
    "drawbox=x=64:y=568:w=1152:h=88:color=0x020617@0.88:t=fill",
    `drawbox=x=64:y=568:w=12:h=88:color=${bannerColor}:t=fill`,
  ];

  if (fontFile) {
    graphicChain.push(
      `drawtext=fontfile='${fontFile}':text='EL MICHINOTICIERO | ${safeCharacter}':x=24:y=18:fontsize=22:fontcolor=white`,
      `drawtext=fontfile='${fontFile}':text='${safeHeadline}':x=92:y=598:fontsize=24:fontcolor=white`,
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
    width: 1280,
    height: 720,
    fps: 30,
  };
}
