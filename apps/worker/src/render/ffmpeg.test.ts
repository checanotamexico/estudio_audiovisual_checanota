import { existsSync, unlinkSync } from "node:fs";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { renderSyntheticVideo } from "./ffmpeg.js";

const execFileAsync = promisify(execFile);
const outputPath = "render-smoke-test.mp4";

async function main() {
  try {
    await renderSyntheticVideo({
      outputPath,
      durationSeconds: 1,
    });

    if (!existsSync(outputPath)) {
      throw new Error("TEST FAILED: FFmpeg no creó el archivo");
    }

    const { stdout } = await execFileAsync("ffprobe", [
      "-v",
      "error",
      "-show_entries",
      "stream=width,height,r_frame_rate",
      "-of",
      "default=noprint_wrappers=1",
      outputPath,
    ]);

    if (
      !stdout.includes("width=1280") ||
      !stdout.includes("height=720") ||
      !stdout.includes("r_frame_rate=30/1")
    ) {
      throw new Error(`TEST FAILED: características incorrectas:\n${stdout}`);
    }

    console.log("TEST PASSED: render sintético 720p correcto");
    console.log(stdout.trim());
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