import {
  generateCharacterAudio,
  type AudioGenerator,
} from "./character-audio.js";
import type { AudioPlanItem } from "./audio-plan.js";
import type { SpeechResult } from "./elevenlabs.js";
import type { VoiceCatalogReader } from "./voices.js";

export type GeneratedAudioItem = AudioPlanItem & {
  audio: Uint8Array;
  contentType: string;
};

export async function generateAudioPlan(
  plan: AudioPlanItem[],
  generator?: AudioGenerator,
  catalog?: VoiceCatalogReader,
): Promise<GeneratedAudioItem[]> {
  if (plan.length === 0) {
    throw new Error("AUDIO_GENERATION_FAILED: empty audio plan");
  }

  const generated: GeneratedAudioItem[] = [];

  for (const item of plan) {
    const result: SpeechResult = await generateCharacterAudio(
      item.character,
      item.text,
      generator,
      catalog,
    );

    if (result.audio.length === 0) {
      throw new Error(
        `AUDIO_GENERATION_FAILED: empty audio for ${item.character}`,
      );
    }

    generated.push({
      ...item,
      audio: result.audio,
      contentType: result.contentType,
    });
  }

  return generated;
}
