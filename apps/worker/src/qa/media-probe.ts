import { execFile } from "node:child_process";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

export type MediaMetrics = {
  durationSeconds: number;
  width: number;
  height: number;
  fps: number;
  hasAudio: boolean;
  audioCodec: string | null;
  videoCodec: string | null;
};

type ProbeStream = {
  codec_type?: string;
  codec_name?: string;
  width?: number;
  height?: number;
  r_frame_rate?: string;
};

type ProbeFormat = {
  duration?: string;
};

type ProbeOutput = {
  streams?: ProbeStream[];
  format?: ProbeFormat;
};

function parseFps(value: string | undefined): number {
  if (!value || !value.includes("/")) {
    return 0;
  }

  const [numerator, denominator] = value.split("/").map(Number);

  if (!Number.isFinite(numerator) || !Number.isFinite(denominator) || denominator === 0) {
    return 0;
  }

  return numerator / denominator;
}

export async function probeMedia(filePath: string): Promise<MediaMetrics> {
  try {
    const { stdout } = await execFileAsync("ffprobe", [
      "-v",
      "error",
      "-show_streams",
      "-show_format",
      "-of",
      "json",
      filePath,
    ]);

    const result = JSON.parse(stdout) as ProbeOutput;
    const streams = result.streams ?? [];
    const video = streams.find((stream) => stream.codec_type === "video");
    const audio = streams.find((stream) => stream.codec_type === "audio");

    if (!video) {
      throw new Error("MEDIA_INVALID: video stream not found");
    }

    const durationSeconds = Number(result.format?.duration ?? 0);

    if (!Number.isFinite(durationSeconds) || durationSeconds <= 0) {
      throw new Error("MEDIA_INVALID: duration not found");
    }

    return {
      durationSeconds,
      width: Number(video.width ?? 0),
      height: Number(video.height ?? 0),
      fps: parseFps(video.r_frame_rate),
      hasAudio: Boolean(audio),
      audioCodec: audio?.codec_name ?? null,
      videoCodec: video.codec_name ?? null,
    };
  } catch (error) {
    if (error instanceof Error && error.message.startsWith("MEDIA_INVALID:")) {
      throw error;
    }

    throw new Error(
      `MEDIA_PROBE_FAILED: ${
        error instanceof Error ? error.message : "unknown error"
      }`,
    );
  }
}