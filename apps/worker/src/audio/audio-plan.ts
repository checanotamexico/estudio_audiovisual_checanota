import type { EpisodeScript } from "../pipeline/script.js";
import { getVoiceForCharacter, type CharacterKey, type VoiceCatalogReader } from "./voices.js";

export type AudioPlanItem = { segmentNumber: number; character: CharacterKey; voiceId: string; modelId: string; text: string; durationSeconds: number };

export async function createAudioPlan(script: EpisodeScript, catalog?: VoiceCatalogReader): Promise<AudioPlanItem[]> {
  const plan: AudioPlanItem[] = [];
  for (const segment of script.segments) {
    if (segment.characters.length === 0) throw new Error(`AUDIO_PLAN_INVALID: segment ${segment.number} has no characters`);
    const duration = segment.durationSeconds / segment.characters.length;
    for (const character of segment.characters) {
      const voice = await getVoiceForCharacter(character, catalog);
      plan.push({ segmentNumber: segment.number, character: voice.character_key, voiceId: voice.voice_id, modelId: voice.model_id, text: segment.text, durationSeconds: duration });
    }
  }
  return plan;
}
