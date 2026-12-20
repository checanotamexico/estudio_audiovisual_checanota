import { existsSync, unlinkSync } from "node:fs";
import { renderSyntheticVideo } from "../render/ffmpeg.js";
import { validateRenderedEpisode } from "./episode-qa.js";

const outputPath = "episode-qa-invalid-test.mp4";

async function main() {
  try {
    await renderSyntheticVideo({
      outputPath,
      durationSeconds: 1,
    });

    const result = await validateRenderedEpisode(outputPath);

    if (result.passed) {
      throw new Error("TEST FAILED: se aprobó un video demasiado corto");
    }

    if (
      !result.blockingFailures.includes(
        "duration_must_be_between_840_and_960_seconds",
      )
    ) {
      throw new Error(
        "TEST FAILED: no se detectó el incumplimiento de duración",
      );
    }

    if (result.metrics.width !== 1280 || result.metrics.height !== 720) {
      throw new Error("TEST FAILED: métricas de resolución inesperadas");
    }

    if (!result.metrics.hasAudio) {
      throw new Error("TEST FAILED: no se detectó el audio sintético");
    }

    console.log("TEST PASSED: QA bloqueó el video inválido");
    console.log({
      passed: result.passed,
      failures: result.blockingFailures,
      durationSeconds: result.metrics.durationSeconds,
    });
  } finally {
    if (existsSync(outputPath)) {
      unlinkSync(outputPath);
    }
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});