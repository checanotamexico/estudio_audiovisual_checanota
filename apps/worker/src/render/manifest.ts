import type { EpisodeScript } from "../pipeline/script.js";
import { validateScript } from "../pipeline/script.js";

export type RenderManifest = {
  width: 1280;
  height: 720;
  fps: 30;
  durationSeconds: number;
  segments: Array<{
    number: number;
    title: string;
    characters: string[];
    durationSeconds: number;
  }>;
};

export function createRenderManifest(
  script: EpisodeScript,
): RenderManifest {
  validateScript(script);

  return {
    width: 1280,
    height: 720,
    fps: 30,
    durationSeconds: script.segments.reduce(
      (total, segment) => total + segment.durationSeconds,
      0,
    ),
    segments: script.segments.map((segment) => ({
      number: segment.number,
      title: segment.title,
      characters: segment.characters,
      durationSeconds: segment.durationSeconds,
    })),
  };
}