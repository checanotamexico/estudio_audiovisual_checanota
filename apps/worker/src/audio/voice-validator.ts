import type { AudioPlanItem } from "./audio-plan.js";
import {
  CHARACTER_KEYS,
  getVoiceForCharacter,
  type CharacterKey,
  type VoiceCatalogReader,
} from "./voices.js";

export type VoiceMappingValidationResult = {
  valid: boolean;
  checkedCharacters: CharacterKey[];
  missingCharacters: CharacterKey[];
  mismatches: string[];
  catalogVoices: Record<string, string>;
};

export async function validateVoiceCharacterMapping(
  plan: AudioPlanItem[],
  catalog?: VoiceCatalogReader,
): Promise<VoiceMappingValidationResult> {
  const mismatches: string[] = [];
  const catalogVoices: Record<string, string> = {};
  const voiceOwner = new Map<string, string>();
  const seenCharacters = new Set<CharacterKey>();

  for (const key of CHARACTER_KEYS) {
    try {
      const entry = await getVoiceForCharacter(key, catalog);
      catalogVoices[key] = entry.voice_id;
      const existingOwner = voiceOwner.get(entry.voice_id);
      if (existingOwner && existingOwner !== key) {
        mismatches.push(
          `duplicate_voice_id:${entry.voice_id}(shared_by=${existingOwner},${key})`,
        );
      } else {
        voiceOwner.set(entry.voice_id, key);
      }
    } catch (error: unknown) {
      mismatches.push(
        error instanceof Error ? error.message : `VOICE_LOOKUP_ERROR:${key}`,
      );
    }
  }

  for (const item of plan) {
    seenCharacters.add(item.character);
    const expectedVoiceId = catalogVoices[item.character];
    if (!expectedVoiceId) {
      mismatches.push(`unregistered_character:${item.character}`);
      continue;
    }
    if (item.voiceId !== expectedVoiceId) {
      mismatches.push(
        `VOICE_CHARACTER_MISMATCH: character=${item.character} expected=${expectedVoiceId} got=${item.voiceId}`,
      );
    }
  }

  const missingCharacters = CHARACTER_KEYS.filter(
    (key) => !seenCharacters.has(key),
  );
  if (missingCharacters.length > 0) {
    mismatches.push(`missing_characters:${missingCharacters.join(",")}`);
  }

  return {
    valid: mismatches.length === 0,
    checkedCharacters: [...seenCharacters],
    missingCharacters,
    mismatches,
    catalogVoices,
  };
}
