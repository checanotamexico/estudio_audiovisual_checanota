import {
  generateCharacterAudio,
  type AudioGenerator,
} from "./character-audio.js";

const calls: Array<{ text: string; voiceId: string }> = [];

const fakeGenerator: AudioGenerator = async (text, voiceId) => {
  calls.push({ text, voiceId });

  return {
    audio: new Uint8Array([1, 2, 3]),
    contentType: "audio/mpeg",
  };
};

async function main() {
  const result = await generateCharacterAudio(
    "Michi Uno",
    "  Texto de prueba.  ",
    fakeGenerator,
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

  if (!calls[0].voiceId) {
    throw new Error("TEST FAILED: no se envió el identificador de voz");
  }

  console.log("TEST PASSED: servicio de audio por personaje");
  console.log({
    character: "Michi Uno",
    audioBytes: result.audio.length,
    configuredVoice: Boolean(calls[0].voiceId),
  });
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});