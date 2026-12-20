import {
  generateCharacterAudio,
  type AudioGenerator,
} from "./character-audio.js";
import type { VoiceCatalogReader } from "./voices.js";

const calls: Array<{ text: string; voiceId: string }> = [];

const fakeGenerator: AudioGenerator = async (text, voiceId) => {
  calls.push({ text, voiceId });

  return {
    audio: new Uint8Array([1, 2, 3]),
    contentType: "audio/mpeg",
  };
};

const fakeCatalog = {
  from: () => ({
    select: () => ({
      eq: () => ({
        maybeSingle: async () => ({
          data: {
            character_key: "anchor_01",
            voice_id: "voice-anchor-01",
            model_id: "eleven_multilingual_v2",
            is_active: true,
            validated_at: "2026-12-19T00:00:00.000Z",
          },
          error: null,
        }),
      }),
    }),
  }),
} as unknown as VoiceCatalogReader;

async function main() {
  const result = await generateCharacterAudio(
    "anchor_01",
    "  Texto de prueba.  ",
    fakeGenerator,
    fakeCatalog,
  );

  if (result.contentType !== "audio/mpeg") {
    throw new Error("TEST FAILED: tipo de audio incorrecto");
  }

  if (calls.length !== 1) {
    throw new Error("TEST FAILED: el generador no fue llamado una vez");
  }

  if (calls[0].text !== "Texto de prueba.") {
    throw new Error("TEST FAILED: el texto no fue normalizado");
  }

  if (calls[0].voiceId !== "voice-anchor-01") {
    throw new Error("TEST FAILED: no se envió el identificador de voz");
  }

  console.log("TEST PASSED: servicio de audio por personaje");
  console.log({
    character: "anchor_01",
    audioBytes: result.audio.length,
    configuredVoice: Boolean(calls[0].voiceId),
  });
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
