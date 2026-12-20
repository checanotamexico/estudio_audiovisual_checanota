export const CHARACTER_VOICES = {
  "Michi Uno":  "nWZC6SLR8WZCzq3G5QUN",
  "Michi Dos": "vS8gx61s3wgJ2GfbZS9e",
  "Michi Tres": "a15741q1YXGyUPWVqhnI",
  "Michi Cuatro": "xEghm3A7XnMx6PRjNkrq",
  "Michi Cinco": "dcJb2yl7Kmp8FyWq8nON",
  "Michi Seis": "HZFCxk6ltvlvoqHUkt7C",
  "Michi Siete": "QJPdSXYrFtHhXDnDxHFA",
  "Michi Ocho": "8ATCrd1TLpRypiJABl8g",
} as const;

export function validateVoiceCatalog(): void {
  const characters = Object.keys(CHARACTER_VOICES);
  const voiceIds = Object.values(CHARACTER_VOICES);

  if (characters.length !== 8) {
    throw new Error("VOICE_CATALOG_INVALID: exactly 8 characters are required");
  }

  if (new Set(characters).size !== 8) {
    throw new Error("VOICE_CATALOG_INVALID: duplicate character");
  }

  if (
    voiceIds.some(
      (voiceId) => !voiceId.trim() || voiceId !== voiceId.trim(),
    )
  ) {
    throw new Error(
      "VOICE_CATALOG_INVALID: every voice ID must be non-empty and trimmed",
    );
  }

  if (new Set(voiceIds).size !== 8) {
    throw new Error("VOICE_CATALOG_INVALID: duplicate voice ID");
  }
}

export type CharacterName = keyof typeof CHARACTER_VOICES;
