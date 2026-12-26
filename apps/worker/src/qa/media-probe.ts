import { execFile } from "node:child_process";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

export type MediaMetrics = {
  durationSeconds: number;
  videoDurationSeconds: number;
  audioDurationSeconds: number;
  avSyncDriftSeconds: number;
  videoStartTimeSeconds: number;
  audioStartTimeSeconds: number;
  avStartOffsetSeconds: number;
  width: number;
  height: number;
  fps: number;
  avgFps: number;
  isConstantFps: boolean;
  hasAudio: boolean;
  audioCodec: string | null;
  audioSampleRate: number | null;
  videoCodec: string | null;
  pixelFormat: string | null;
  hasSubtitles: boolean;
  subtitleCodec: string | null;
  rawFfprobe?: unknown;
};

type ProbeStream = {
  codec_type?: string;
  codec_name?: string;
  pix_fmt?: string;
  sample_rate?: string;
  width?: number;
  height?: number;
  r_frame_rate?: string;
  avg_frame_rate?: string;
  duration?: string;
  start_time?: string;
};

type ProbeFormat = {
  duration?: string;
  size?: string;
  bit_rate?: string;
  format_name?: string;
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

  return Number((numerator / denominator).toFixed(4));
}

function parseNum(value: string | undefined, fallback = 0): number {
  if (value === undefined) return fallback;
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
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
    const subtitle = streams.find((stream) => stream.codec_type === "subtitle");

    if (!video) {
      throw new Error("MEDIA_INVALID: video stream not found");
    }

    const durationSeconds = parseNum(result.format?.duration, 0);

    if (!Number.isFinite(durationSeconds) || durationSeconds <= 0) {
      throw new Error("MEDIA_INVALID: duration not found");
    }

    const videoDurationSeconds = parseNum(video.duration, durationSeconds);
    const audioDurationSeconds = audio ? parseNum(audio.duration, durationSeconds) : 0;
    const avSyncDriftSeconds = audio
      ? Number(Math.abs(videoDurationSeconds - audioDurationSeconds).toFixed(4))
      : durationSeconds;

    const videoStartTimeSeconds = parseNum(video.start_time, 0);
    const audioStartTimeSeconds = audio ? parseNum(audio.start_time, 0) : 0;
    const avStartOffsetSeconds = audio
      ? Number(Math.abs(videoStartTimeSeconds - audioStartTimeSeconds).toFixed(4))
      : 0;

    const fps = parseFps(video.r_frame_rate);
    const avgFps = parseFps(video.avg_frame_rate);
    const isConstantFps = fps > 0 && avgFps > 0 && Math.abs(fps - avgFps) <= 0.15;

    return {
      durationSeconds,
      videoDurationSeconds,
      audioDurationSeconds,
      avSyncDriftSeconds,
      videoStartTimeSeconds,
      audioStartTimeSeconds,
      avStartOffsetSeconds,
      width: Number(video.width ?? 0),
      height: Number(video.height ?? 0),
      fps,
      avgFps,
      isConstantFps,
      hasAudio: Boolean(audio),
      audioCodec: audio?.codec_name ?? null,
      audioSampleRate: audio?.sample_rate ? Number(audio.sample_rate) : null,
      videoCodec: video.codec_name ?? null,
      pixelFormat: video.pix_fmt ?? null,
      hasSubtitles: Boolean(subtitle),
      subtitleCodec: subtitle?.codec_name ?? null,
      rawFfprobe: result,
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
