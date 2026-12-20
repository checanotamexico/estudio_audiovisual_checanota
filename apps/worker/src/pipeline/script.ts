export type ScriptSegment = {
  number: number;
  title: string;
  text: string;
  durationSeconds: number;
  characters: string[];
};

export type EpisodeScript = {
  version: string;
  title: string;
  segments: ScriptSegment[];
};

export function validateScript(script: EpisodeScript): void {
  if (!script.version.trim()) {
    throw new Error("SCRIPT_INVALID: version is required");
  }

  if (!script.title.trim()) {
    throw new Error("SCRIPT_INVALID: title is required");
  }

  if (script.segments.length !== 5) {
    throw new Error("SCRIPT_INVALID: exactly 5 segments are required");
  }

  const characters = new Set<string>();
  let totalDuration = 0;

  script.segments.forEach((segment, index) => {
    if (segment.number !== index + 1) {
      throw new Error("SCRIPT_INVALID: segment numbers must be sequential");
    }

    if (!segment.title.trim() || !segment.text.trim()) {
      throw new Error("SCRIPT_INVALID: segment title and text are required");
    }

    if (segment.characters.length === 0) {
      throw new Error("SCRIPT_INVALID: each segment needs characters");
    }

    if (
      !Number.isFinite(segment.durationSeconds) ||
      segment.durationSeconds <= 0
    ) {
      throw new Error("SCRIPT_INVALID: duration must be positive");
    }

    for (const character of segment.characters) {
      if (!character.trim()) {
        throw new Error("SCRIPT_INVALID: character cannot be empty");
      }

      characters.add(character.trim());
    }

    totalDuration += segment.durationSeconds;
  });

  if (characters.size !== 8) {
    throw new Error("SCRIPT_INVALID: exactly 8 characters are required");
  }

  if (totalDuration < 840 || totalDuration > 960) {
    throw new Error(
      "SCRIPT_INVALID: total duration must be between 840 and 960 seconds",
    );
  }
}