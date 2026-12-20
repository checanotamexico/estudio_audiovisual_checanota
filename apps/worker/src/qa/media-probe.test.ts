import { existsSync, unlinkSync } from "node:fs";
import { renderSyntheticVideo } from "../render/ffmpeg.js";
import { probeMedia } from "./media-probe.js";

const outputPath = "media-probe-test.mp4";

async function main() {
  try {
    await renderSyntheticVideo({
      outputPath,
      durationSeconds: 1,
    });

    const metrics = await probeMedia(outputPath);

    if (metrics.width !== 1280 || metrics.height !== 720) {
      throw new Error("TEST FAILED: resolución incorrecta");
    }

    if (metrics.fps !== 30) {
      throw new Error(`TEST FAILED: FPS incorrectos: ${metrics.fps}`);
    }

    if (!metrics.hasAudio) {
      throw new Error("TEST FAILED: no se detectó pista de audio");
    }

    if (metrics.videoCodec !== "h264") {
      throw new Error(`TEST FAILED: codec de video inesperado: ${metrics.videoCodec}`);
    }

    if (metrics.audioCodec !== "aac") {
      throw new Error(`TEST FAILED: codec de audio inesperado: ${metrics.audioCodec}`);
    }

    console.log("TEST PASSED: inspector de medios funcional");
    console.log(metrics);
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