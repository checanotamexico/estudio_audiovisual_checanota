export type QaInput = {
  durationSeconds: number;
  width: number;
  height: number;
  fps: number;
  silenceSeconds: number;
  audioValid: boolean;
  assetsValid: boolean;
  lipSyncValid: boolean;
};

export type QaResult = {
  passed: boolean;
  blockingFailures: string[];
};

export function validateEpisode(input: QaInput): QaResult {
  const failures: string[] = [];

  if (input.silenceSeconds > 3) {
    failures.push("silence_over_3_seconds");
  }

  if (!input.audioValid) {
    failures.push("audio_invalid");
  }

  if (input.width !== 1280 || input.height !== 720) {
    failures.push("resolution_must_be_1280x720");
  }

  if (input.fps < 23 || input.fps > 31) {
    failures.push("fps_out_of_range");
  }

  if (input.durationSeconds < 840 || input.durationSeconds > 960) {
    failures.push("duration_must_be_between_14_and_16_minutes");
  }

  if (!input.assetsValid) {
    failures.push("assets_invalid");
  }

  if (!input.lipSyncValid) {
    failures.push("lip_sync_invalid");
  }

  return {
    passed: failures.length === 0,
    blockingFailures: failures,
  };
}
