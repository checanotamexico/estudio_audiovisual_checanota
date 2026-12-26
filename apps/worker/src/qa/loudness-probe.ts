import { execFile } from "node:child_process";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

export type LoudnessMetrics = {
  integratedLufs: number;
  loudnessRangeLu: number;
  truePeakDbtp: number;
};

export async function measureAudioLoudness(
  filePath: string,
): Promise<LoudnessMetrics> {
  const { stderr } = await execFileAsync(
    "ffmpeg",
    [
      "-hide_banner",
      "-nostats",
      "-i",
      filePath,
      "-af",
      "ebur128=peak=true",
      "-f",
      "null",
      "-",
    ],
    { maxBuffer: 10 * 1024 * 1024 },
  );

  const summaryIdx = stderr.lastIndexOf("Summary:");
  const summary = summaryIdx >= 0 ? stderr.slice(summaryIdx) : stderr;

  const integratedMatch = summary.match(/I:\s*(-?[0-9.]+)\s*LUFS/);
  const lraMatch = summary.match(/LRA:\s*(-?[0-9.]+)\s*LU/);
  const peakMatch = summary.match(/Peak:\s*(-?[0-9.]+)\s*dBFS/);

  if (!integratedMatch || !peakMatch) {
    throw new Error("LOUDNESS_PROBE_FAILED: unable to parse ebur128 summary");
  }

  return {
    integratedLufs: Number(Number(integratedMatch[1]).toFixed(2)),
    loudnessRangeLu: lraMatch ? Number(Number(lraMatch[1]).toFixed(2)) : 0,
    truePeakDbtp: Number(Number(peakMatch[1]).toFixed(2)),
  };
}
