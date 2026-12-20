import "dotenv/config";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { LocalScriptGenerator } from "../pipeline/script-adapter.js";
import { normalizeNewsItem } from "../pipeline/news.js";
import { createAudioPlan } from "./audio-plan.js";
import { generateAudioPlan } from "./audio-generator.js";

const execFileAsync = promisify(execFile);

async function main() {
  const news = normalizeNewsItem({
    sourceUrl: "https://example.com/real-audio-smoke-test",
    headline: "Prueba controlada de audio del episodio",
    summary: "Prueba de generación de audio real.",
  });

  const script = await new LocalScriptGenerator().generate([news]);
  const plan = await createAudioPlan(script);
  const generated = await generateAudioPlan(plan);

  const outputDir = join(tmpdir(), `el-michinoticiero-audio-${Date.now()}`);
  await mkdir(outputDir, { recursive: true });

  const files: string[] = [];

  for (const [index, item] of generated.entries()) {
    const filePath = join(
      outputDir,
      `${String(index + 1).padStart(2, "0")}-${item.character}.mp3`,
    );
    await writeFile(filePath, item.audio);
    files.push(filePath);
  }

  const listPath = join(outputDir, "concat.txt");
  const masterPath = join(outputDir, "episode-audio-master.mp3");

  await writeFile(
    listPath,
    files.map((file) => `file '${file.replaceAll("'", "'\\''")}'`).join("\n"),
  );

  await execFileAsync("ffmpeg", [
    "-y",
    "-f",
    "concat",
    "-safe",
    "0",
    "-i",
    listPath,
    "-c",
    "copy",
    masterPath,
  ]);

  const manifest = {
    outputDir,
    masterPath,
    items: generated.length,
    totalCharacters: generated.reduce(
      (total, item) => total + item.text.length,
      0,
    ),
  };

  await writeFile(
    join(outputDir, "manifest.json"),
    JSON.stringify(manifest, null, 2),
  );

  console.log(JSON.stringify(manifest, null, 2));
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});

