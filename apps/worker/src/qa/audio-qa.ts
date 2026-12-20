import { execFile } from "node:child_process";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

export type AudioQaResult = {
  passed: boolean;
  durationSeconds: number;
  codec: string | null;
  failures: string[];
};

export async function validateEpisodeAudio(
  filePath: string,
): Promise<AudioQaResult> {
  const { stdout } = await execFileAsync("ffprobe", [
    "-v",
    "error",
    "-show_entries",
    "format=duration",
    "-show_entries",
    "stream=codec_type,codec_name",
    "-of",
    "json",
    filePath,
  ]);

  const result = JSON.parse(stdout) as {
    format?: { duration?: string };
    streams?: Array<{ codec_type?: string; codec_name?: string }>;
  };

  const durationSeconds = Number(result.format?.duration ?? 0);
  const audio = (result.streams ?? []).find(
    (stream) => stream.codec_type === "audio",
  );

  const failures: string[] = [];

  if (durationSeconds < 840 || durationSeconds > 960) {
    failures.push("audio_duration_must_be_between_840_and_960_seconds");
  }

  if (!audio) {
    failures.push("audio_stream_missing");
  }

  if (audio?.codec_name !== "mp3" && audio?.codec_name !== "aac") {
    failures.push("audio_codec_unsupported");
  }

  return {
    passed: failures.length === 0,
    durationSeconds,
    codec: audio?.codec_name ?? null,
    failures,
  };
}