import "dotenv/config";
import { existsSync, unlinkSync, writeFileSync } from "node:fs";
import { synthesizeSpeech } from "./elevenlabs.js";
import { CHARACTER_VOICES } from "./voices.js";

const outputPath = "elevenlabs-smoke-test.mp3";

async function main() {
  try {
    const voiceId = CHARACTER_VOICES["Michi Uno"];

    const result = await synthesizeSpeech({
      text: "Prueba breve de audio para El Michinoticiero.",
      voiceId,
    });

    if (result.audio.length === 0) {
      throw new Error("TEST FAILED: ElevenLabs devolvió audio vacío");
    }

    writeFileSync(outputPath, result.audio);

    if (!existsSync(outputPath)) {
      throw new Error("TEST FAILED: no se guardó el archivo de audio");
    }

    console.log("TEST PASSED: ElevenLabs generó audio correctamente");
    console.log({
      contentType: result.contentType,
      bytes: result.audio.length,
      outputPath,
    });
  } finally {
    if (existsSync(outputPath)) {
      unlinkSync(outputPath);
    }
  }
}

main().catch((error: unknown) => {
  console.error("TEST FAILED: ElevenLabs no respondió correctamente");
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});