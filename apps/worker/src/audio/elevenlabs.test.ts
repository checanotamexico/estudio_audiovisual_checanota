import "dotenv/config";
import { existsSync, unlinkSync, writeFileSync } from "node:fs";
import { synthesizeSpeech } from "./elevenlabs.js";
import { getVoiceForCharacter } from "./voices.js";

const outputPath = "elevenlabs-smoke-test.mp3";

async function main() {
  try {
    let voiceId = process.env.ELEVENLABS_VOICE_ID;
    let modelId = process.env.ELEVENLABS_MODEL;

    if (!voiceId) {
      const catalogVoice = await getVoiceForCharacter("anchor_01", undefined, true);
      voiceId = catalogVoice.voice_id;
      modelId = catalogVoice.model_id || modelId;
    }

    const result = await synthesizeSpeech({
      text: "Prueba breve de audio para El Michinoticiero.",
      voiceId,
      modelId,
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
