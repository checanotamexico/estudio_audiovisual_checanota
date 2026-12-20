import type { EpisodeScript } from "../pipeline/script.js";
import { getVoiceForCharacter, type CharacterKey, type VoiceCatalogReader } from "./voices.js";

export type AudioPlanItem = { segmentNumber: number; character: CharacterKey; voiceId: string; modelId: string; text: string; durationSeconds: number };

export async function createAudioPlan(script: EpisodeScript, catalog?: VoiceCatalogReader): Promise<AudioPlanItem[]> {
  const plan: AudioPlanItem[] = [];
  for (const segment of script.segments) {
    if (segment.characters.length === 0) throw new Error(`AUDIO_PLAN_INVALID: segment ${segment.number} has no characters`);
    const totalCharacters = segment.dialogue.reduce((sum, line) => sum + line.text.length, 0);
    for (const line of segment.dialogue) {
      const voice = await getVoiceForCharacter(line.character, catalog);
      plan.push({ segmentNumber: segment.number, character: voice.character_key, voiceId: voice.voice_id, modelId: voice.model_id, text: line.text, durationSeconds: segment.durationSeconds * line.text.length / totalCharacters });
    }
  }
  return plan;
}
