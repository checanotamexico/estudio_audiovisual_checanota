import {
  CHARACTER_VOICES,
  validateVoiceCatalog,
  type CharacterName,
} from "./voices.js";
import {
  synthesizeSpeech,
  type SpeechResult,
} from "./elevenlabs.js";

export type AudioGenerator = (
  text: string,
  voiceId: string,
) => Promise<SpeechResult>;

function requireCharacter(value: string): CharacterName {
  if (!(value in CHARACTER_VOICES)) {
    throw new Error(`AUDIO_INVALID: unknown character: ${value}`);
  }

  return value as CharacterName;
}

export async function generateCharacterAudio(
  character: string,
  text: string,
  generator: AudioGenerator = (inputText, voiceId) =>
    synthesizeSpeech({
      text: inputText,
      voiceId,
    }),
): Promise<SpeechResult> {
  validateVoiceCatalog();

  const validCharacter = requireCharacter(character);
  const normalizedText = text.trim();

  if (!normalizedText) {
    throw new Error("AUDIO_INVALID: text is required");
  }

  const voiceId = CHARACTER_VOICES[validCharacter];

  return generator(normalizedText, voiceId);
}