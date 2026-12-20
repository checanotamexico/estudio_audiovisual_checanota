export type ScriptLine = { character: string; text: string };

export type ScriptSegment = {
  number: number;
  title: string;
  text: string;
  durationSeconds: number;
  characters: string[];
  dialogue: ScriptLine[];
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
  const dialogueCharacters = new Set<string>();
  const knownCharacters = new Set(["anchor_01", "anchor_02", "reporter_01", "reporter_02", "analyst_01", "comic_01", "guest_01", "narrator_01"]);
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

    if (segment.dialogue.length === 0) throw new Error("SCRIPT_INVALID: each segment needs dialogue");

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
      if (!knownCharacters.has(character.trim())) throw new Error(`SCRIPT_INVALID: unknown character: ${character}`);
    }

    for (const line of segment.dialogue) {
      if (!line.character.trim() || !line.text.trim()) throw new Error("SCRIPT_INVALID: dialogue character and text are required");
      if (!knownCharacters.has(line.character.trim())) throw new Error(`SCRIPT_INVALID: unknown character: ${line.character}`);
      if (!segment.characters.includes(line.character.trim())) throw new Error("SCRIPT_INVALID: dialogue character must belong to segment");
      dialogueCharacters.add(line.character.trim());
    }

    totalDuration += segment.durationSeconds;
  });

  if (characters.size !== 8) {
    throw new Error("SCRIPT_INVALID: exactly 8 characters are required");
  }
  if (dialogueCharacters.size !== 8) throw new Error("SCRIPT_INVALID: exactly 8 characters are required in dialogue");

  if (totalDuration < 840 || totalDuration > 960) {
    throw new Error(
      "SCRIPT_INVALID: total duration must be between 840 and 960 seconds",
    );
  }
}
