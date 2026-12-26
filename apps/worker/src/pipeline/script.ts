import type { EditorialTone } from "./sources.js";

export type ScriptLine = { character: string; text: string };

export type ClaimType =
  | "fact"
  | "statement"
  | "version"
  | "analysis"
  | "opinion";

export type ScriptClaim = {
  text: string;
  type: ClaimType;
  character: string;
  sourceIds: string[];
};

export type ScriptSegment = {
  number: number;
  title: string;
  text: string;
  durationSeconds: number;
  characters: string[];
  dialogue: ScriptLine[];
  primaryCharacter?: string;
  tone?: EditorialTone;
  isTragic?: boolean;
  newsIds?: string[];
  claims?: ScriptClaim[];
};

export type EpisodeScript = {
  version: string;
  title: string;
  segments: ScriptSegment[];
};

export const CANONICAL_CHARACTERS = [
  "anchor_01",
  "anchor_02",
  "reporter_01",
  "reporter_02",
  "analyst_01",
  "comic_01",
  "guest_01",
  "narrator_01",
] as const;

export const CHARACTER_WORDS_PER_SECOND: Record<string, number> = {
  anchor_01: 2.35,
  anchor_02: 2.45,
  reporter_01: 2.50,
  reporter_02: 2.60,
  analyst_01: 2.40,
  comic_01: 2.65,
  guest_01: 2.35,
  narrator_01: 2.45,
};

export type ScriptDurationEstimate = {
  totalWords: number;
  declaredDurationSeconds: number;
  estimatedDurationSeconds: number;
  perCharacter: Record<string, { words: number; estimatedSeconds: number }>;
  perSegment: Array<{
    number: number;
    words: number;
    declaredSeconds: number;
    estimatedSeconds: number;
  }>;
};

export function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).filter(Boolean).length;
}

export function estimateLineDurationSeconds(character: string, text: string): number {
  const words = countWords(text);
  if (words === 0) return 0;
  const wps = CHARACTER_WORDS_PER_SECOND[character] ?? 2.45;
  // Speech duration + natural turn-taking pause (1.0s)
  return Number((words / wps + 1.0).toFixed(2));
}

export function estimateScriptDurationSeconds(script: EpisodeScript): ScriptDurationEstimate {
  let totalWords = 0;
  let declaredDurationSeconds = 0;
  let estimatedDurationSeconds = 0;
  const perCharacter: Record<string, { words: number; estimatedSeconds: number }> = {};
  const perSegment: ScriptDurationEstimate["perSegment"] = [];

  for (const segment of script.segments) {
    let segWords = 0;
    let segEstimated = 1.5; // segment transition/intro cue
    for (const line of segment.dialogue) {
      const words = countWords(line.text);
      const lineSec = estimateLineDurationSeconds(line.character, line.text);
      segWords += words;
      segEstimated += lineSec;
      const cur = perCharacter[line.character] ?? { words: 0, estimatedSeconds: 0 };
      cur.words += words;
      cur.estimatedSeconds = Number((cur.estimatedSeconds + lineSec).toFixed(2));
      perCharacter[line.character] = cur;
    }
    segEstimated = Number(segEstimated.toFixed(2));
    totalWords += segWords;
    declaredDurationSeconds += segment.durationSeconds;
    estimatedDurationSeconds += segEstimated;
    perSegment.push({
      number: segment.number,
      words: segWords,
      declaredSeconds: segment.durationSeconds,
      estimatedSeconds: segEstimated,
    });
  }

  return {
    totalWords,
    declaredDurationSeconds,
    estimatedDurationSeconds: Number(estimatedDurationSeconds.toFixed(2)),
    perCharacter,
    perSegment,
  };
}

const KNOWN_CHARACTERS = new Set<string>(CANONICAL_CHARACTERS);

const VALID_TONES = new Set<string>([
  "sobrio",
  "informativo",
  "informativo_agil",
  "analitico",
  "cercano",
  "ludico",
  "deportivo",
]);

const VALID_CLAIM_TYPES = new Set<string>([
  "fact",
  "statement",
  "version",
  "analysis",
  "opinion",
]);

export function validateScript(script: EpisodeScript): void {
  if (!script || typeof script !== "object") {
    throw new Error("SCRIPT_INVALID: script must be an object");
  }

  if (typeof script.version !== "string" || !script.version.trim()) {
    throw new Error("SCRIPT_INVALID: version is required");
  }

  if (typeof script.title !== "string" || !script.title.trim()) {
    throw new Error("SCRIPT_INVALID: title is required");
  }

  if (!Array.isArray(script.segments) || script.segments.length !== 5) {
    throw new Error("SCRIPT_INVALID: exactly 5 segments are required");
  }

  const characters = new Set<string>();
  const dialogueCharacters = new Set<string>();
  let totalDuration = 0;

  script.segments.forEach((segment, index) => {
    if (!segment || typeof segment !== "object") {
      throw new Error("SCRIPT_INVALID: segment must be an object");
    }

    if (segment.number !== index + 1) {
      throw new Error("SCRIPT_INVALID: segment numbers must be sequential");
    }

    if (
      typeof segment.title !== "string" ||
      !segment.title.trim() ||
      typeof segment.text !== "string" ||
      !segment.text.trim()
    ) {
      throw new Error("SCRIPT_INVALID: segment title and text are required");
    }

    if (!Array.isArray(segment.characters) || segment.characters.length === 0) {
      throw new Error("SCRIPT_INVALID: each segment needs characters");
    }

    if (!Array.isArray(segment.dialogue) || segment.dialogue.length === 0) {
      throw new Error("SCRIPT_INVALID: each segment needs dialogue");
    }

    if (
      !Number.isFinite(segment.durationSeconds) ||
      segment.durationSeconds <= 0
    ) {
      throw new Error("SCRIPT_INVALID: duration must be positive");
    }

    for (const character of segment.characters) {
      if (typeof character !== "string" || !character.trim()) {
        throw new Error("SCRIPT_INVALID: character cannot be empty");
      }

      characters.add(character.trim());
      if (!KNOWN_CHARACTERS.has(character.trim())) {
        throw new Error(`SCRIPT_INVALID: unknown character: ${character}`);
      }
    }

    for (const line of segment.dialogue) {
      if (
        !line ||
        typeof line.character !== "string" ||
        !line.character.trim() ||
        typeof line.text !== "string" ||
        !line.text.trim()
      ) {
        throw new Error("SCRIPT_INVALID: dialogue character and text are required");
      }
      if (!KNOWN_CHARACTERS.has(line.character.trim())) {
        throw new Error(`SCRIPT_INVALID: unknown character: ${line.character}`);
      }
      if (!segment.characters.includes(line.character.trim())) {
        throw new Error("SCRIPT_INVALID: dialogue character must belong to segment");
      }
      dialogueCharacters.add(line.character.trim());
    }

    totalDuration += segment.durationSeconds;
  });

  if (characters.size !== 8) {
    throw new Error("SCRIPT_INVALID: exactly 8 characters are required");
  }
  if (dialogueCharacters.size !== 8) {
    throw new Error("SCRIPT_INVALID: exactly 8 characters are required in dialogue");
  }

  if (totalDuration < 840 || totalDuration > 960) {
    throw new Error(
      "SCRIPT_INVALID: total duration must be between 840 and 960 seconds",
    );
  }
}

export function validateEditorialScript(
  script: EpisodeScript,
  context: {
    validSourceIds: Set<string>;
    validNewsIds: Set<string>;
    tragicNewsIds: Set<string>;
    newsSourceMap?: Map<string, Set<string>>;
    sourceSupportsMap?: Map<string, boolean>;
    enforceNarrativeDuration?: boolean;
  },
): ScriptDurationEstimate {
  validateScript(script);

  const durationEstimate = estimateScriptDurationSeconds(script);
  if (context.enforceNarrativeDuration !== false) {
    if (
      durationEstimate.estimatedDurationSeconds < 840 ||
      durationEstimate.estimatedDurationSeconds > 960
    ) {
      throw new Error(
        `EDITORIAL_INSUFFICIENT_SCRIPT_DURATION: estimated=${durationEstimate.estimatedDurationSeconds}s (words=${durationEstimate.totalWords}) must be between 840 and 960 seconds`,
      );
    }

    for (const segEst of durationEstimate.perSegment) {
      if (
        segEst.estimatedSeconds < segEst.declaredSeconds * 0.75 ||
        segEst.estimatedSeconds > segEst.declaredSeconds * 1.3
      ) {
        throw new Error(
          `EDITORIAL_SEGMENT_DURATION_MISMATCH: segment ${segEst.number} estimated=${segEst.estimatedSeconds}s (words=${segEst.words}) vs declared=${segEst.declaredSeconds}s`,
        );
      }
    }
  }

  for (const segment of script.segments) {
    const primaryCharacter = segment.primaryCharacter ?? segment.characters[0];
    if (!KNOWN_CHARACTERS.has(primaryCharacter)) {
      throw new Error(`EDITORIAL_INVALID: unknown primaryCharacter "${primaryCharacter}"`);
    }
    if (!segment.characters.includes(primaryCharacter)) {
      throw new Error(`EDITORIAL_INVALID: primaryCharacter "${primaryCharacter}" not in segment characters`);
    }

    if (!segment.tone || !VALID_TONES.has(segment.tone)) {
      throw new Error(`EDITORIAL_INVALID: segment ${segment.number} has invalid or missing tone "${String(segment.tone)}"`);
    }

    const newsIds = segment.newsIds ?? [];
    if (newsIds.length === 0) {
      throw new Error(`EDITORIAL_INVALID: segment ${segment.number} must reference at least one newsId`);
    }

    let referencesTragic = false;
    const allowedSegmentSourceIds = new Set<string>();
    for (const newsId of newsIds) {
      if (!context.validNewsIds.has(newsId)) {
        throw new Error(`EDITORIAL_INVALID_REFERENCE: unknown news_id "${newsId}" in segment ${segment.number}`);
      }
      if (context.tragicNewsIds.has(newsId)) {
        referencesTragic = true;
      }
      const mapped = context.newsSourceMap?.get(newsId);
      if (mapped) {
        for (const sid of mapped) allowedSegmentSourceIds.add(sid);
      }
    }

    if (referencesTragic || segment.isTragic) {
      if (!segment.isTragic) {
        throw new Error(`EDITORIAL_MOURNING_VIOLATION: segment ${segment.number} covers tragic news without isTragic=true`);
      }
      if (primaryCharacter !== "anchor_01") {
        throw new Error(`EDITORIAL_MOURNING_VIOLATION: tragic segment ${segment.number} must use primaryCharacter anchor_01 (Gatalina Ríos), got "${primaryCharacter}"`);
      }
      if (segment.tone !== "sobrio") {
        throw new Error(`EDITORIAL_MOURNING_VIOLATION: tragic segment ${segment.number} must use tone "sobrio", got "${segment.tone}"`);
      }
    }

    if (!Array.isArray(segment.claims) || segment.claims.length === 0) {
      throw new Error(`EDITORIAL_INVALID: segment ${segment.number} must include claims linked to sources`);
    }

    for (const claim of segment.claims) {
      if (!claim || typeof claim.text !== "string" || !claim.text.trim()) {
        throw new Error(`EDITORIAL_INVALID: empty claim text in segment ${segment.number}`);
      }
      if (!VALID_CLAIM_TYPES.has(claim.type)) {
        throw new Error(`EDITORIAL_INVALID: invalid claim type "${String(claim.type)}" in segment ${segment.number}`);
      }
      if (!KNOWN_CHARACTERS.has(claim.character)) {
        throw new Error(`EDITORIAL_INVALID: unknown claim character "${claim.character}" in segment ${segment.number}`);
      }
      if (!Array.isArray(claim.sourceIds)) {
        throw new Error(`EDITORIAL_INVALID: claim sourceIds must be an array in segment ${segment.number}`);
      }
      if ((claim.type === "fact" || claim.type === "statement") && claim.sourceIds.length === 0) {
        throw new Error(`EDITORIAL_INVALID_REFERENCE: factual claim in segment ${segment.number} is missing sourceIds`);
      }
      for (const sourceId of claim.sourceIds) {
        if (!context.validSourceIds.has(sourceId)) {
          throw new Error(`EDITORIAL_INVALID_REFERENCE: unknown source_id "${sourceId}" in segment ${segment.number}`);
        }
        if (context.newsSourceMap && !allowedSegmentSourceIds.has(sourceId)) {
          throw new Error(
            `EDITORIAL_SOURCE_MISMATCH: source_id "${sourceId}" does not belong to segment ${segment.number} newsIds [${newsIds.join(",")}]`,
          );
        }
        if (context.sourceSupportsMap && context.sourceSupportsMap.get(sourceId) === false) {
          throw new Error(
            `EDITORIAL_CLAIM_CONTRADICTS_SOURCE: source_id "${sourceId}" contradicts claim in segment ${segment.number}`,
          );
        }
      }
    }
  }

  return durationEstimate;
}
