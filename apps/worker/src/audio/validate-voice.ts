import "dotenv/config";
import { mkdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { performance } from "node:perf_hooks";
import { getVoiceForCharacter } from "./voices.js";
import { synthesizeSpeech } from "./elevenlabs.js";

export const VALIDATION_TEXT = "Este es un fragmento de validación de audio para El Michinoticiero.";

function mask(value: string | undefined): string | undefined {
  return value ? `${value.slice(0, 4)}…${value.slice(-4)}` : undefined;
}

export async function validateVoice(characterKey: string) {
  const voice = await getVoiceForCharacter(characterKey, undefined, true);
  const started = performance.now();
  const result = await synthesizeSpeech({ text: VALIDATION_TEXT, voiceId: voice.voice_id, modelId: voice.model_id });
  const durationMs = Math.round(performance.now() - started);
  const outputDir = join(tmpdir(), "el-michinoticiero-voice-validation");
  await mkdir(outputDir, { recursive: true });
  const outputPath = join(outputDir, `${characterKey}-${Date.now()}.mp3`);
  await writeFile(outputPath, result.audio);
  const costPerThousand = Number(process.env.ELEVENLABS_COST_PER_1K_CHAR_USD ?? 0);
  const costEstimatedUsd = Number(((VALIDATION_TEXT.length / 1000) * costPerThousand).toFixed(6));
  const record = { characterKey, status: "valid", outputPath, requestId: mask(result.requestId), durationMs, modelId: voice.model_id, costEstimatedUsd };
  console.log(JSON.stringify(record));
  return record;
}

const characterKey = process.argv[2];
if (characterKey) {
  validateVoice(characterKey).catch((error: unknown) => {
    console.error(JSON.stringify({ characterKey, status: "failed", error: error instanceof Error ? error.message : "unknown_error" }));
    process.exitCode = 1;
  });
}
