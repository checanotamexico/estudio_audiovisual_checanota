import { existsSync, unlinkSync } from "node:fs";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { renderEpisode } from "./episode-renderer.js";
import { probeMedia } from "../qa/media-probe.js";

const execFileAsync = promisify(execFile);
const audioPath = "renderer-test-audio.wav";
const outputPath = "renderer-test-output.mp4";

async function main() {
  try {
    await execFileAsync("ffmpeg", [
      "-y",
      "-f",
      "lavfi",
      "-i",
      "sine=frequency=440:sample_rate=48000",
      "-t",
      "4",
      "-c:a",
      "pcm_s16le",
      audioPath,
    ]);

    await renderEpisode({
      audioPath,
      outputPath,
      durationSeconds: 4,
    });

    if (!existsSync(outputPath)) {
      throw new Error("TEST FAILED: no se creó el video");
    }

    const metrics = await probeMedia(outputPath);

    if (metrics.width !== 1280 || metrics.height !== 720) {
      throw new Error("TEST FAILED: resolución incorrecta");
    }

    if (metrics.fps !== 30) {
      throw new Error(`TEST FAILED: FPS incorrectos: ${metrics.fps}`);
    }

    if (!metrics.hasAudio) {
      throw new Error("TEST FAILED: falta la pista de audio");
    }

    console.log("TEST PASSED: renderizador 720p con audio funcional");
    console.log({
      width: metrics.width,
      height: metrics.height,
      fps: metrics.fps,
      audioCodec: metrics.audioCodec,
    });
  } finally {
    for (const file of [audioPath, outputPath]) {
      if (existsSync(file)) {
        unlinkSync(file);
      }
    }
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});