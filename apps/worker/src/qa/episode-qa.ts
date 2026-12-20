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

  if (metrics.width !== 1280 || metrics.height !== 720) {
    failures.push("resolution_must_be_1280x720");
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