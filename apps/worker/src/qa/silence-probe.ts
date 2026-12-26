import { execFile } from "node:child_process";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

export type SilenceEvent = {
  startSeconds: number;
  endSeconds: number;
  durationSeconds: number;
};

export type SilenceProbeResult = {
  maxSilenceSeconds: number;
  events: SilenceEvent[];
  worstEvent: SilenceEvent | null;
};

export async function probeSilenceEvents(
  filePath: string,
): Promise<SilenceProbeResult> {
  const { stderr } = await execFileAsync(
    "ffmpeg",
    [
      "-hide_banner",
      "-i",
      filePath,
      "-af",
      "silencedetect=noise=-35dB:d=0.1",
      "-f",
      "null",
      "-",
    ],
    { maxBuffer: 10 * 1024 * 1024 },
  );

  const events: SilenceEvent[] = [];
  let currentStart = 0;

  for (const line of stderr.split(/\r?\n/)) {
    const startMatch = line.match(/silence_start:\s*([0-9.]+)/);
    if (startMatch) {
      currentStart = Number(startMatch[1]);
      continue;
    }

    const endMatch = line.match(
      /silence_end:\s*([0-9.]+)\s*\|\s*silence_duration:\s*([0-9.]+)/,
    );
    if (endMatch) {
      events.push({
        startSeconds: Number(currentStart.toFixed(3)),
        endSeconds: Number(Number(endMatch[1]).toFixed(3)),
        durationSeconds: Number(Number(endMatch[2]).toFixed(3)),
      });
    }
  }

  let worstEvent: SilenceEvent | null = null;
  for (const event of events) {
    if (!worstEvent || event.durationSeconds > worstEvent.durationSeconds) {
      worstEvent = event;
    }
  }

  return {
    maxSilenceSeconds: worstEvent?.durationSeconds ?? 0,
    events,
    worstEvent,
  };
}

export async function detectMaxSilenceSeconds(
  filePath: string,
): Promise<number> {
  const result = await probeSilenceEvents(filePath);
  return result.maxSilenceSeconds;
}
