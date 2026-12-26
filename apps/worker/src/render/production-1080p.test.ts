import { execFile } from "node:child_process";
import { existsSync, unlinkSync } from "node:fs";
import { promisify } from "node:util";
import { evaluateSafeZones, validateRenderedEpisode } from "../qa/episode-qa.js";
import { renderEpisode } from "./episode-renderer.js";

const execFileAsync = promisify(execFile);

async function main() {
  const audioPath = "prod-1080p-audio.wav";
  const videoPath = "prod-1080p-master.mp4";

  try {
    await execFileAsync("ffmpeg", [
      "-y", "-f", "lavfi", "-i", "sine=frequency=440:duration=3",
      "-ar", "48000", "-ac", "2", audioPath,
    ]);

    const rendered = await renderEpisode({
      audioPath,
      outputPath: videoPath,
      durationSeconds: 3,
      profile: "1080p",
      headline: "EMISION ESTELAR 1080P - EL MICHINOTICIERO",
      characterLabel: "ANCHOR_01",
    });

    if (rendered.width !== 1920 || rendered.height !== 1080 || rendered.fps !== 30) {
      throw new Error("TEST FAILED: 1080p render dimensions or FPS mismatch");
    }

    const qa = await validateRenderedEpisode(videoPath, {
      profile: "1080p",
      enforceLoudness: false,
      assetCheck: {
        verified: true,
        checkedAssets: [audioPath, videoPath],
        missingAssets: [],
        voiceMappingValid: true,
        voiceMismatches: [],
        recordedAt: new Date().toISOString(),
      },
      safeZoneCheck: evaluateSafeZones(1920, 1080, [
        { name: "lower_third", x: 96, y: 852, w: 1728, h: 132 },
      ]),
    });
    const nonDurationFailures = qa.blockingFailures.filter(
      (f) => f !== "duration_must_be_between_840_and_960_seconds",
    );

    if (nonDurationFailures.length > 0) {
      throw new Error(`TEST FAILED: unexpected 1080p QA failures: ${nonDurationFailures.join(", ")}`);
    }

    console.log("TEST PASSED: perfil de produccion 1920x1080 @ 30fps certificado");
  } finally {
    for (const file of [audioPath, videoPath]) {
      if (existsSync(file)) unlinkSync(file);
    }
  }
}

main().catch((err: unknown) => {
  console.error(err);
  process.exitCode = 1;
});