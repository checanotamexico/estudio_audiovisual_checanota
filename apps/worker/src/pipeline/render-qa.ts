import { renderEpisode } from "../render/episode-renderer.js";
import {
  evaluateSafeZones,
  validateRenderedEpisode,
  type EpisodeQaResult,
  type RecordedAssetCheck,
} from "../qa/episode-qa.js";

export type RenderQaInput = {
  audioPath: string;
  outputPath: string;
  durationSeconds: number;
  assetCheck?: RecordedAssetCheck;
  enforceLoudness?: boolean;
};

export type RenderQaResult = EpisodeQaResult & {
  outputPath: string;
};

export async function renderAndValidateEpisode(
  input: RenderQaInput,
): Promise<RenderQaResult> {
  const rendered = await renderEpisode({
    audioPath: input.audioPath,
    outputPath: input.outputPath,
    durationSeconds: input.durationSeconds,
  });

  const safeZoneCheck = evaluateSafeZones(rendered.width, rendered.height, [
    { name: "lower_third", x: 64, y: 568, w: 1152, h: 88 },
  ]);

  const qa = await validateRenderedEpisode(input.outputPath, {
    profile: rendered.profile,
    assetCheck: input.assetCheck,
    safeZoneCheck,
    enforceLoudness: input.enforceLoudness ?? true,
  });

  return {
    ...qa,
    outputPath: input.outputPath,
  };
}
