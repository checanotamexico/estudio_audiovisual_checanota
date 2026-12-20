import type { EpisodeScript, ScriptSegment } from "../pipeline/script.js";
import {
  CHARACTER_VOICES,
  validateVoiceCatalog,
  type CharacterName,
} from "./voices.js";

export type AudioPlanItem = {
  segmentNumber: number;
  character: CharacterName;
  voiceId: string;
  text: string;
  durationSeconds: number;
};

function validateCharacter(value: string): CharacterName {
  if (!(value in CHARACTER_VOICES)) {
    throw new Error(`AUDIO_PLAN_INVALID: unknown character: ${value}`);
  }

  return value as CharacterName;
}

export function createAudioPlan(
  script: EpisodeScript,
): AudioPlanItem[] {
  validateVoiceCatalog();

  const plan: AudioPlanItem[] = [];

  for (const segment of script.segments) {
    const characters = segment.characters;

    if (characters.length === 0) {
      throw new Error(
        `AUDIO_PLAN_INVALID: segment ${segment.number} has no characters`,
      );
    }

    const durationPerCharacter =
      segment.durationSeconds / characters.length;

    for (const character of characters) {
      const validCharacter = validateCharacter(character);

      plan.push({
        segmentNumber: segment.number,
        character: validCharacter,
        voiceId: CHARACTER_VOICES[validCharacter],
        text: segment.text,
        durationSeconds: durationPerCharacter,
      });
    }
  }

  return plan;
}