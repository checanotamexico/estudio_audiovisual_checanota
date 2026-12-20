import { execFile } from "node:child_process";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

export type EpisodeRenderInput = {
  audioPath: string;
  outputPath: string;
  durationSeconds: number;
};

export async function renderEpisode(
  input: EpisodeRenderInput,
): Promise<void> {
  if (!Number.isFinite(input.durationSeconds) || input.durationSeconds <= 0) {
    throw new Error("RENDER_INVALID: duration must be positive");
  }

  await execFileAsync("ffmpeg", [
    "-y",
    "-f",
    "lavfi",
    "-i",
    "color=c=black:s=1280x720:r=30",
    "-i",
    input.audioPath,
    "-t",
    String(input.durationSeconds),
    "-map",
    "0:v:0",
    "-map",
    "1:a:0",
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
  ]);
}