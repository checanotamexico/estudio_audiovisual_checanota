import { probeMedia, type MediaMetrics } from "./media-probe.js";
import { detectMaxSilenceSeconds } from "./silence-probe.js";

export type EpisodeQaResult = {
  passed: boolean;
  blockingFailures: string[];
  metrics: MediaMetrics & { maxSilenceSeconds: number };
};

export async function validateRenderedEpisode(
  filePath: string,
  assetsValid = true,
  lipSyncValid = true,
  profile: "720p" | "1080p" = "720p",
): Promise<EpisodeQaResult> {
  const metrics = await probeMedia(filePath);
  const maxSilenceSeconds = await detectMaxSilenceSeconds(filePath);
  const failures: string[] = [];

  if (maxSilenceSeconds > 3) {
    failures.push("silence_over_3_seconds");
  }

  if (metrics.durationSeconds < 840 || metrics.durationSeconds > 960) {
    failures.push("duration_must_be_between_840_and_960_seconds");
  }

  const expectedWidth = profile === "1080p" ? 1920 : 1280;
  const expectedHeight = profile === "1080p" ? 1080 : 720;

  if (metrics.width !== expectedWidth || metrics.height !== expectedHeight) {
    failures.push(`resolution_must_be_${expectedWidth}x${expectedHeight}`);
  }

  if (metrics.fps < 23 || metrics.fps > 31) {
    failures.push("fps_out_of_range");
  }

  if (!metrics.hasAudio) failures.push("audio_missing");
  if (metrics.audioCodec !== "aac") failures.push("audio_codec_must_be_aac");
  if (!assetsValid) failures.push("assets_invalid");
  if (!lipSyncValid) failures.push("lip_sync_invalid");

  return {
    passed: failures.length === 0,
    blockingFailures: failures,
    metrics: { ...metrics, maxSilenceSeconds },
  };
}