import { evaluateNewsItem, type EvaluatedNewsItem } from "./editorial-evaluator.js";
import { isPastEditorialCutoff } from "./editorial-schedule.js";
import { buildGeminiRules } from "./gemini-script-adapter.js";
import type { NewsInput } from "./news.js";
import { LocalScriptGenerator } from "./script-adapter.js";
import { validateScript, type EpisodeScript } from "./script.js";

export type VerticalDraft = {
  news: EvaluatedNewsItem[];
  script: EpisodeScript;
  promptVersion: string;
  hasMourning: boolean;
};

export async function createVerticalDraft(
  inputs: NewsInput[],
): Promise<VerticalDraft> {
  if (inputs.length === 0) {
    throw new Error("VERTICAL_PIPELINE_FAILED: no news received");
  }

  const news = inputs
    .map(evaluateNewsItem)
    .sort((a, b) => b.evaluation.editorialScore - a.evaluation.editorialScore);

  const generator = new LocalScriptGenerator();
  const script = await generator.generate(news);

  validateScript(script);

  return {
    news,
    script,
    promptVersion: script.version,
    hasMourning: news.some((item) => item.evaluation.isMourning),
  };
}

export { isPastEditorialCutoff, buildGeminiRules };
