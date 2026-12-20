import { getVoiceForCharacter, type VoiceCatalogReader } from "./voices.js";
import { synthesizeSpeech, type SpeechResult } from "./elevenlabs.js";

export type AudioGenerator = (text: string, voiceId: string, modelId?: string) => Promise<SpeechResult>;

export async function generateCharacterAudio(character: string, text: string, generator: AudioGenerator = (t, v, m) => synthesizeSpeech({ text: t, voiceId: v, modelId: m }), catalog?: VoiceCatalogReader): Promise<SpeechResult> {
  const normalizedText = text.trim();
  if (!normalizedText) throw new Error("AUDIO_INVALID: text is required");
  const voice = await getVoiceForCharacter(character, catalog);
  return generator(normalizedText, voice.voice_id, voice.model_id);
}
