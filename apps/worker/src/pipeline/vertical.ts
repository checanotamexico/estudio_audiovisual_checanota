import {
  normalizeNewsItem,
  type NewsInput,
  type NormalizedNewsItem,
} from "./news.js";
import { LocalScriptGenerator } from "./script-adapter.js";
import { validateScript, type EpisodeScript } from "./script.js";

export type VerticalDraft = {
  news: NormalizedNewsItem[];
  script: EpisodeScript;
  promptVersion: string;
};

export async function createVerticalDraft(
  inputs: NewsInput[],
): Promise<VerticalDraft> {
  if (inputs.length === 0) {
    throw new Error("VERTICAL_PIPELINE_FAILED: no news received");
  }

  const news = inputs.map(normalizeNewsItem);
  const generator = new LocalScriptGenerator();
  const script = await generator.generate(news);

  validateScript(script);

  return {
    news,
    script,
    promptVersion: script.version,
  };
}