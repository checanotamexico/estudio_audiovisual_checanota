import { renderEpisode } from "../render/episode-renderer.js";
import {
  validateRenderedEpisode,
  type EpisodeQaResult,
} from "../qa/episode-qa.js";

export type RenderQaInput = {
  audioPath: string;
  outputPath: string;
  durationSeconds: number;
  assetsValid?: boolean;
  lipSyncValid?: boolean;
};

export type RenderQaResult = EpisodeQaResult & {
  outputPath: string;
};

export async function renderAndValidateEpisode(
  input: RenderQaInput,
): Promise<RenderQaResult> {
  await renderEpisode({
    audioPath: input.audioPath,
    outputPath: input.outputPath,
    durationSeconds: input.durationSeconds,
  });

  const qa = await validateRenderedEpisode(
    input.outputPath,
    input.assetsValid ?? true,
    input.lipSyncValid ?? true,
  );

  return {
    ...qa,
    outputPath: input.outputPath,
  };
}