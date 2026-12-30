import { measureAudioLoudness, type LoudnessMetrics } from "./loudness-probe.js";
import { probeMedia, type MediaMetrics } from "./media-probe.js";
import { probeSilenceEvents, type SilenceEvent } from "./silence-probe.js";

export type RecordedAssetCheck = {
  verified: boolean;
  checkedAssets: string[];
  missingAssets: string[];
  voiceMappingValid: boolean;
  voiceMismatches: string[];
  recordedAt: string;
};

export type RecordedSafeZoneCheck = {
  verified: boolean;
  width: number;
  height: number;
  titleSafeMarginPct: number;
  elementsChecked: Array<{
    name: string;
    x: number;
    y: number;
    w: number;
    h: number;
    withinTitleSafe: boolean;
  }>;
  violations: string[];
  passed: boolean;
  recordedAt: string;
};

export type RecordedSyncCheck = {
  verified: boolean;
  avSyncDriftSeconds: number;
  avStartOffsetSeconds: number;
  maxAllowedDriftSeconds: number;
  passed: boolean;
  recordedAt: string;
};

export type EpisodeQaOptions = {
  profile?: "720p" | "1080p" | "square" | "vertical" | "youtube_banner";
  assetCheck?: RecordedAssetCheck;
  safeZoneCheck?: RecordedSafeZoneCheck;
  enforceLoudness?: boolean;
  targetLufs?: number;
  lufsTolerance?: number;
  maxTruePeakDbtp?: number;
  maxAvSyncDriftSeconds?: number;
};

export type EpisodeQaResult = {
  passed: boolean;
  blockingFailures: string[];
  metrics: MediaMetrics & {
    maxSilenceSeconds: number;
    worstSilenceEvent: SilenceEvent | null;
    loudness: LoudnessMetrics | null;
    syncCheck: RecordedSyncCheck;
    assetCheck: RecordedAssetCheck | null;
    safeZoneCheck: RecordedSafeZoneCheck | null;
  };
};

export function evaluateSafeZones(
  width: number,
  height: number,
  elements: Array<{ name: string; x: number; y: number; w: number; h: number }>,
  titleSafeMarginPct = 5,
): RecordedSafeZoneCheck {
  const minX = Math.floor((width * titleSafeMarginPct) / 100);
  const maxX = Math.ceil(width - minX);
  const minY = Math.floor((height * titleSafeMarginPct) / 100);
  const maxY = Math.ceil(height - minY);

  const violations: string[] = [];
  const elementsChecked = elements.map((el) => {
    const within =
      el.x >= minX &&
      el.y >= minY &&
      el.x + el.w <= maxX &&
      el.y + el.h <= maxY;
    if (!within) {
      violations.push(
        `safe_zone_violation:${el.name}(x=${el.x},y=${el.y},w=${el.w},h=${el.h},bounds=[${minX}..${maxX},${minY}..${maxY}])`,
      );
    }
    return { ...el, withinTitleSafe: within };
  });

  return {
    verified: true,
    width,
    height,
    titleSafeMarginPct,
    elementsChecked,
    violations,
    passed: violations.length === 0,
    recordedAt: new Date().toISOString(),
  };
}

export async function validateRenderedEpisode(
  filePath: string,
  options: EpisodeQaOptions = {},
): Promise<EpisodeQaResult> {
  const profile = options.profile ?? "720p";
  const targetLufs = options.targetLufs ?? -16;
  const lufsTolerance = options.lufsTolerance ?? 1.5;
  const maxTruePeakDbtp = options.maxTruePeakDbtp ?? -1.0;
  const maxAvSyncDriftSeconds = options.maxAvSyncDriftSeconds ?? 0.2;
  const enforceLoudness = options.enforceLoudness ?? true;
  const nowIso = new Date().toISOString();

  let metrics: MediaMetrics;
  try {
    metrics = await probeMedia(filePath);
  } catch (error: unknown) {
    return {
      passed: false,
      blockingFailures: [
        "corrupt_media_file",
        error instanceof Error ? error.message : String(error),
      ],
      metrics: {
        durationSeconds: 0,
        videoDurationSeconds: 0,
        audioDurationSeconds: 0,
        avSyncDriftSeconds: 0,
        videoStartTimeSeconds: 0,
        audioStartTimeSeconds: 0,
        avStartOffsetSeconds: 0,
        width: 0,
        height: 0,
        fps: 0,
        avgFps: 0,
        isConstantFps: false,
        hasAudio: false,
        audioCodec: null,
        audioSampleRate: null,
        videoCodec: null,
        pixelFormat: null,
        hasSubtitles: false,
        subtitleCodec: null,
        maxSilenceSeconds: 0,
        worstSilenceEvent: null,
        loudness: null,
        syncCheck: {
          verified: false,
          avSyncDriftSeconds: 0,
          avStartOffsetSeconds: 0,
          maxAllowedDriftSeconds: maxAvSyncDriftSeconds,
          passed: false,
          recordedAt: nowIso,
        },
        assetCheck: options.assetCheck ?? null,
        safeZoneCheck: options.safeZoneCheck ?? null,
      },
    };
  }

  const silence = await probeSilenceEvents(filePath);
  let loudness: LoudnessMetrics | null = null;
  const failures: string[] = [];

  if (metrics.hasAudio) {
    try {
      loudness = await measureAudioLoudness(filePath);
    } catch {
      failures.push("loudness_measurement_failed");
    }
  }

  if (silence.maxSilenceSeconds > 3) {
    failures.push("silence_over_3_seconds");
  }

  if (metrics.durationSeconds < 840 || metrics.durationSeconds > 960) {
    failures.push("duration_must_be_between_840_and_960_seconds");
  }

  const expectedWidth =
    profile === "youtube_banner"
      ? 2560
      : profile === "1080p"
        ? 1920
        : profile === "720p"
          ? 1280
          : 1080;
  const expectedHeight =
    profile === "youtube_banner"
      ? 1440
      : profile === "1080p"
        ? 1080
        : profile === "720p"
          ? 720
          : profile === "vertical"
            ? 1920
            : 1080;

  if (metrics.width !== expectedWidth || metrics.height !== expectedHeight) {
    failures.push(`resolution_must_be_${expectedWidth}x${expectedHeight}`);
  }

  if (!metrics.isConstantFps || Math.abs(metrics.fps - 30) > 0.15) {
    failures.push("fps_must_be_constant_30");
  }

  if (metrics.videoCodec !== "h264") {
    failures.push("video_codec_must_be_h264");
  }

  if (metrics.pixelFormat !== "yuv420p") {
    failures.push("pixel_format_must_be_yuv420p");
  }

  if (!metrics.hasAudio) failures.push("audio_missing");
  if (metrics.audioCodec !== "aac") failures.push("audio_codec_must_be_aac");
  if (metrics.audioSampleRate !== 48000) {
    failures.push("audio_sample_rate_must_be_48000");
  }

  if (enforceLoudness && loudness) {
    if (Math.abs(loudness.integratedLufs - targetLufs) > lufsTolerance) {
      failures.push(
        `loudness_out_of_range:${loudness.integratedLufs}LUFS(target=${targetLufs}+/-${lufsTolerance})`,
      );
    }
    if (loudness.truePeakDbtp > maxTruePeakDbtp) {
      failures.push(
        `true_peak_exceeded:${loudness.truePeakDbtp}dBTP(max=${maxTruePeakDbtp})`,
      );
    }
  }

  // Recorded A/V sync verification (never defaults to true)
  const syncPassed =
    metrics.hasAudio &&
    metrics.avSyncDriftSeconds <= maxAvSyncDriftSeconds &&
    metrics.avStartOffsetSeconds <= 0.1;

  const syncCheck: RecordedSyncCheck = {
    verified: true,
    avSyncDriftSeconds: metrics.avSyncDriftSeconds,
    avStartOffsetSeconds: metrics.avStartOffsetSeconds,
    maxAllowedDriftSeconds: maxAvSyncDriftSeconds,
    passed: syncPassed,
    recordedAt: nowIso,
  };
  if (!syncCheck.passed) {
    failures.push(`av_sync_drift_exceeded:${metrics.avSyncDriftSeconds}s`);
  }

  // Recorded asset & voice-character verification (never defaults to true!)
  if (!options.assetCheck || !options.assetCheck.verified) {
    failures.push("assets_verification_missing");
  } else {
    if (options.assetCheck.missingAssets.length > 0) {
      failures.push("assets_invalid");
    }
    if (
      !options.assetCheck.voiceMappingValid ||
      options.assetCheck.voiceMismatches.length > 0
    ) {
      failures.push("voice_character_mismatch");
    }
  }

  // Recorded safe-zone verification (never defaults to true!)
  if (!options.safeZoneCheck || !options.safeZoneCheck.verified) {
    failures.push("safe_zone_verification_missing");
  } else if (!options.safeZoneCheck.passed) {
    failures.push(...options.safeZoneCheck.violations);
  }

  return {
    passed: failures.length === 0,
    blockingFailures: failures,
    metrics: {
      ...metrics,
      maxSilenceSeconds: silence.maxSilenceSeconds,
      worstSilenceEvent: silence.worstEvent,
      loudness,
      syncCheck,
      assetCheck: options.assetCheck ?? null,
      safeZoneCheck: options.safeZoneCheck ?? null,
    },
  };
}
