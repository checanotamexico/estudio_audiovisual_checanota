import { existsSync, unlinkSync } from "node:fs";
import { renderSyntheticVideo } from "../render/ffmpeg.js";
import { validateRenderedEpisode } from "./episode-qa.js";

const outputPath = "silence-qa-test.mp4";

async function main() {
  try {
    await renderSyntheticVideo({
      outputPath,
      durationSeconds: 4,
    });

    const result = await validateRenderedEpisode(outputPath);

    if (result.passed) {
      throw new Error("TEST FAILED: se aprobó audio completamente silencioso");
    }

    if (!result.blockingFailures.includes("silence_over_3_seconds")) {
      throw new Error(
        "TEST FAILED: no se detectó silencio superior a 3 segundos",
      );
    }

    if (result.metrics.maxSilenceSeconds <= 3) {
      throw new Error(
        `TEST FAILED: silencio detectado incorrectamente: ${result.metrics.maxSilenceSeconds}`,
      );
    }

    console.log("TEST PASSED: silencio superior a 3 segundos bloqueado");
    console.log({
      passed: result.passed,
      maxSilenceSeconds: result.metrics.maxSilenceSeconds,
      failures: result.blockingFailures,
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