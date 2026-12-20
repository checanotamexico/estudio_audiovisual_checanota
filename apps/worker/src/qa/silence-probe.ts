import { execFile } from "node:child_process";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

export async function detectMaxSilenceSeconds(
  filePath: string,
): Promise<number> {
  const { stderr } = await execFileAsync("ffmpeg", [
    "-hide_banner",
    "-i",
    filePath,
    "-af",
    "silencedetect=noise=-35dB:d=0.1",
    "-f",
    "null",
    "-",
  ]);

  const matches = [...stderr.matchAll(/silence_duration:\s*([0-9.]+)/g)];

  return matches.reduce(
    (maximum, match) => Math.max(maximum, Number(match[1])),
    0,
  );
}