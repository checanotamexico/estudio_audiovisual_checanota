import { CHARACTER_VOICES, validateVoiceCatalog } from "./voices.js";

validateVoiceCatalog();

if (Object.keys(CHARACTER_VOICES).length !== 8) {
  throw new Error("TEST FAILED: catálogo incompleto");
}

console.log("TEST PASSED: catálogo de 8 voces validado");
console.log(
  Object.entries(CHARACTER_VOICES).map(([character, voiceId]) => ({
    character,
    configured: Boolean(voiceId),
  })),
);