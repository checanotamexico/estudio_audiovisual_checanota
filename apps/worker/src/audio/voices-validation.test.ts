import { getVoiceForCharacter } from "./voices.js";

const catalog = {
  from: () => ({
    select: () => ({
      eq: () => ({
        maybeSingle: async () => ({
          data: {
            character_key: "anchor_01",
            voice_id: "test-voice",
            model_id: "eleven_multilingual_v2",
            is_active: true,
            validated_at: null,
          },
          error: null,
        }),
      }),
    }),
  }),
} as any;

async function main() {
  try {
    await getVoiceForCharacter("anchor_01", catalog);
    throw new Error("TEST FAILED: se aceptó una voz no validada");
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : String(error);
    if (!message.startsWith("VOICE_CATALOG_UNVALIDATED:")) {
      throw new Error(`TEST FAILED: error inesperado: ${message}`);
    }
    console.log("TEST PASSED: voz no validada bloqueada");
    console.log(message);
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});