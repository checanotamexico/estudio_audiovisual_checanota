import { execFile } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { promisify } from "node:util";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createAudioPlan, type AudioPlanItem } from "../audio/audio-plan.js";
import { generateAudioPlan } from "../audio/audio-generator.js";
import type { AudioGenerator } from "../audio/character-audio.js";
import { validateVoiceCharacterMapping } from "../audio/voice-validator.js";
import { CHARACTER_KEYS, type CharacterKey } from "../audio/voices.js";
import { createRequestLogger } from "../observability/logger.js";
import {
  estimateScriptDurationSeconds,
  type EpisodeScript,
} from "../pipeline/script.js";
import {
  BRAND_COLORS,
  FFMPEG_BRAND_COLORS,
  OFFICIAL_SAFE_ZONES,
  escapeFfmpegFilterPath,
  resolveBrandFontForFfmpeg,
  resolveBrandFontsDir,
  resolveBrandIdentityPng,
  resolveBrandRepoRoot,
  wrapTextStrict,
  writeUtf8TextFile,
} from "../brand/brand-v2-2.js";
import {
  validatePublishableArtifactGate,
  validateSoberModeCompliance,
  verifyV03ManifestIntegrity,
} from "../qa/visual-qa.js";
import {
  evaluateSafeZones,
  validateRenderedEpisode,
  type EpisodeQaResult,
  type RecordedAssetCheck,
  type RecordedSafeZoneCheck,
} from "../qa/episode-qa.js";
import type { ObjectStore } from "../storage/r2.js";

const execFileAsync = promisify(execFile);

const CHARACTER_DISPLAY: Record<CharacterKey, string> = {
  anchor_01: "GATALINA RIOS",
  anchor_02: "MADAME MIAURORA",
  reporter_01: "MICHI REPORTERO",
  reporter_02: "MIMOSO",
  analyst_01: "LIC. GARRAS",
  comic_01: "MICHELLE MICHI",
  guest_01: "DON RONRONEO",
  narrator_01: "LA CHECADORA",
};

const CHARACTER_PLECA_DISPLAY: Record<CharacterKey, { name: string; role: string }> = {
  anchor_01: { name: "Gatalina Ríos", role: "Conductora principal · Michinoticiero by Checa Nota México" },
  anchor_02: { name: "Madame Miaurora", role: "Clima / horóscopo · Michinoticiero by Checa Nota México" },
  reporter_01: { name: "Michi Reportero", role: "Reporte de calle · Michinoticiero by Checa Nota México" },
  reporter_02: { name: "Mimoso", role: "Deportes · Michinoticiero by Checa Nota México" },
  analyst_01: { name: "Lic. Garras", role: "Análisis político · Michinoticiero by Checa Nota México" },
  comic_01: { name: "Michelle Michi", role: "Espectáculos · Michinoticiero by Checa Nota México" },
  guest_01: { name: "Don Ronroneo", role: "Cultura y vida regional · Michinoticiero by Checa Nota México" },
  narrator_01: { name: "La Checadora", role: "Verificación de datos · Michinoticiero by Checa Nota México" },
};

const SEGMENT_SCENARIOS = [
  { name: "estudio_central", bgColor: FFMPEG_BRAND_COLORS.azulNoche, accent: FFMPEG_BRAND_COLORS.naranjaEditorial },
  { name: "enlace_calle", bgColor: FFMPEG_BRAND_COLORS.azulNoche, accent: FFMPEG_BRAND_COLORS.naranjaEditorial },
  { name: "mesa_analisis", bgColor: FFMPEG_BRAND_COLORS.azulNoche, accent: FFMPEG_BRAND_COLORS.grisPizarra },
  { name: "foro_comunidad", bgColor: FFMPEG_BRAND_COLORS.azulNoche, accent: FFMPEG_BRAND_COLORS.naranjaEditorial },
  { name: "mesa_verificacion", bgColor: FFMPEG_BRAND_COLORS.azulNoche, accent: FFMPEG_BRAND_COLORS.verdeVerificado },
];

export type ProductionFaultInjection =
  | { type: "none" }
  | { type: "silence_4_1s"; atSegment?: number }
  | { type: "corrupt_file" }
  | { type: "wrong_voice"; character?: CharacterKey; wrongVoiceId?: string };

export const PRODUCER_RENDER_CONFIG = {
  profile: "720p",
  width: 1280,
  height: 720,
  fps: 30,
  videoCodec: "libx264",
  pixelFormat: "yuv420p",
  audioCodec: "aac",
  audioSampleRate: 48000,
  brandVersion: "2.2",
  assetsVersion: "v03",
} as const;

export type ProducerRenderConfig = {
  profile: string;
  width: number;
  height: number;
  fps: number;
  videoCodec: string;
  pixelFormat: string;
  audioCodec: string;
  audioSampleRate: number;
  brandVersion: string;
  assetsVersion: string;
};

export type SegmentDependencyManifest = {
  scenario: {
    path: string;
    sha256: string;
    version: string;
    homologated: boolean;
  };
  characterLoop: {
    characterKey: string;
    path: string;
    sha256: string;
    version: string;
    homologated: boolean;
  };
  audio: {
    path: string;
    sha256: string;
  };
  subtitles: {
    path: string;
    sha256: string;
  };
  script: {
    scriptVersion: number;
    segmentNumber: number;
    title: string;
    contentSha256: string;
  };
  graphicResources: {
    isotipoBB01: { path: string; sha256: string };
    logoHorizontalBB05: { path: string; sha256: string };
    v03ManifestSha256: string;
  };
  editorialMode: "estandar" | "sobrio";
  templateId: "BB-07" | "BB-08";
  renderConfig: ProducerRenderConfig;
  usedProvisionalAssets: boolean;
};

export type ProductionCheckpoint = {
  step: string;
  completedAt: string;
  files: Record<string, string>; // relative or absolute path -> sha256
  dependenciesHash?: string;
  dependencies?: Record<string, unknown>;
};

export type ProductionCheckpointState = {
  episodeId: string;
  episodeDate: string;
  scriptVersion: number;
  steps: Record<string, ProductionCheckpoint>;
};

export type ApprovedStudioAsset = {
  path: string;
  sha256: string;
  homologated: true;
  version?: string;
};

export type ProduceEpisodeInput = {
  db: SupabaseClient;
  store: ObjectStore;
  episodeId: string;
  episodeDate: string;
  script: EpisodeScript;
  scriptVersion: number;
  workDir: string;
  scheduledPanel?: string;
  audioGenerator?: AudioGenerator;
  faultInjection?: ProductionFaultInjection;
  /** Activos maestros aprobados y verificados por hash; si faltan, el productor usa sintéticos y los marca como provisionales */
  approvedStudioAssets?: {
    scenarios?: Record<number, ApprovedStudioAsset>;
    characterLoops?: Record<string, ApprovedStudioAsset>;
  };
  publishable?: boolean;
  requestId?: string;
  idempotencyKey?: string;
};

export type ProduceEpisodeResult = {
  ok: boolean;
  episodeId: string;
  episodeDate: string;
  scriptVersion: number;
  jobRunId: string;
  costLedgerId: string;
  renderJobId: string;
  qaResultId: string | null;
  masterPath: string | null;
  audioMasterPath: string | null;
  srtPath: string | null;
  srtCueCount: number;
  masterSha256: string | null;
  verifiedStorageSha256: string | null;
  storageKeys: {
    intermedios: string[];
    maestro: string | null;
    final: string | null;
  };
  qa: EpisodeQaResult | null;
  reusedSteps: string[];
  executedSteps: string[];
  failureReason: string | null;
  elapsedMs: number;
};

function resolveSystemFont(): string {
  return resolveBrandFontForFfmpeg("display");
}

function escapeDrawtext(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\\/g, "\\\\")
    .replace(/:/g, "\\:")
    .replace(/'/g, "")
    .replace(/[\r\n]+/g, " ")
    .slice(0, 82);
}

async function sha256File(filePath: string): Promise<string> {
  const buf = await readFile(filePath);
  return createHash("sha256").update(buf).digest("hex");
}

function formatSrtTime(totalSeconds: number): string {
  const ms = Math.round(totalSeconds * 1000);
  const hours = Math.floor(ms / 3_600_000);
  const minutes = Math.floor((ms % 3_600_000) / 60_000);
  const seconds = Math.floor((ms % 60_000) / 1000);
  const millis = ms % 1000;
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")},${String(millis).padStart(3, "0")}`;
}

function escapeSubtitlesPath(filePath: string): string {
  return filePath
    .replace(/\\/g, "/")
    .replace(/:/g, "\\:")
    .replace(/'/g, "\\'");
}

export type SrtBuildResult = {
  srt: string;
  cueCount: number;
  firstStartSeconds: number;
  lastEndSeconds: number;
  maxLineLength: number;
};

/**
 * Splits text into readable broadcast subtitle cues strictly on word boundaries
 * (never cutting words mid-word), with at most maxLinesPerCue lines of maxCharsPerLine.
 */
export function chunkCaptionLines(
  text: string,
  maxCharsPerLine = 42,
  maxLinesPerCue = 2,
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];

  const lines: string[] = [];
  let current = "";

  for (const word of words) {
    if (!current) {
      current = word;
    } else if (current.length + 1 + word.length <= maxCharsPerLine) {
      current = `${current} ${word}`;
    } else {
      lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);

  const cues: string[] = [];
  for (let i = 0; i < lines.length; i += maxLinesPerCue) {
    cues.push(lines.slice(i, i + maxLinesPerCue).join("\n"));
  }
  return cues;
}

export function buildTimedSrtForSegments(
  segments: EpisodeScript["segments"],
  startAtZero = true,
): SrtBuildResult {
  const output: string[] = [];
  let cursor = startAtZero ? 0 : 0;
  let cueIndex = 1;
  let firstStartSeconds = 0;
  let lastEndSeconds = 0;
  let maxLineLength = 0;

  for (const segment of segments) {
    const segStart = cursor;
    const segEnd = segStart + segment.durationSeconds;
    const turnWeights = segment.dialogue.map((l) =>
      Math.max(1, l.text.trim().split(/\s+/).filter(Boolean).length),
    );
    const totalSegWords = turnWeights.reduce((a, b) => a + b, 0);

    let segCursor = segStart;
    for (const [turnIdx, line] of segment.dialogue.entries()) {
      const turnDuration =
        (segment.durationSeconds * turnWeights[turnIdx]) / totalSegWords;
      const speaker =
        CHARACTER_DISPLAY[line.character as CharacterKey] ?? line.character;
      const cues = chunkCaptionLines(`${speaker}: ${line.text}`, 44, 2);
      const cueWordCounts = cues.map((c) =>
        Math.max(1, c.split(/\s+/).filter(Boolean).length),
      );
      const totalCueWords = cueWordCounts.reduce((a, b) => a + b, 0);

      for (const [cueIdx, cueText] of cues.entries()) {
        const cueDur = (turnDuration * cueWordCounts[cueIdx]) / totalCueWords;
        const start = segCursor;
        const end = Math.min(segEnd, start + Math.max(0.4, cueDur));
        if (cueIndex === 1) firstStartSeconds = start;
        lastEndSeconds = end;

        for (const subLine of cueText.split("\n")) {
          if (subLine.length > maxLineLength) maxLineLength = subLine.length;
        }

        output.push(
          String(cueIndex),
          `${formatSrtTime(start)} --> ${formatSrtTime(end)}`,
          cueText,
          "",
        );
        segCursor = end;
        cueIndex += 1;
      }
    }
    cursor = segEnd;
  }

  return {
    srt: output.join("\n"),
    cueCount: cueIndex - 1,
    firstStartSeconds: Number(firstStartSeconds.toFixed(3)),
    lastEndSeconds: Number(lastEndSeconds.toFixed(3)),
    maxLineLength,
  };
}

export function buildEpisodeSrt(script: EpisodeScript): string {
  return buildTimedSrtForSegments(script.segments, true).srt;
}

async function loadCheckpoints(
  filePath: string,
  episodeId: string,
  episodeDate: string,
  scriptVersion: number,
): Promise<ProductionCheckpointState> {
  if (existsSync(filePath)) {
    const parsed = JSON.parse(await readFile(filePath, "utf8")) as ProductionCheckpointState;
    if (
      parsed.episodeId === episodeId &&
      parsed.scriptVersion === scriptVersion
    ) {
      return parsed;
    }
  }
  return { episodeId, episodeDate, scriptVersion, steps: {} };
}

async function saveCheckpoints(
  filePath: string,
  state: ProductionCheckpointState,
): Promise<void> {
  await writeFile(filePath, JSON.stringify(state, null, 2), "utf8");
}

function canonicalizeValue(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(canonicalizeValue);
  }
  if (value !== null && typeof value === "object") {
    const sorted: Record<string, unknown> = {};
    for (const key of Object.keys(value as Record<string, unknown>).sort()) {
      sorted[key] = canonicalizeValue((value as Record<string, unknown>)[key]);
    }
    return sorted;
  }
  return value;
}

export function computeDependencyHash(manifest: unknown): string {
  const canonicalJson = JSON.stringify(canonicalizeValue(manifest));
  return createHash("sha256").update(canonicalJson, "utf8").digest("hex");
}

export async function buildSegmentDependencyManifest(params: {
  scenarioPath: string;
  scenarioVersion: string;
  scenarioHomologated: boolean;
  characterKey: string;
  characterLoopPath: string;
  characterLoopVersion: string;
  characterLoopHomologated: boolean;
  audioPath: string;
  srtPath: string;
  scriptVersion: number;
  segmentNumber: number;
  segmentTitle: string;
  segmentContent: unknown;
  isotipoPath?: string;
  logoHorizontalPath?: string;
  v03ManifestPath?: string;
  editorialMode: "estandar" | "sobrio";
  renderConfig?: ProducerRenderConfig;
}): Promise<{ manifest: SegmentDependencyManifest; dependenciesHash: string }> {
  const isotipoPath = params.isotipoPath ?? resolveBrandIdentityPng("BB-01");
  const logoHorizontalPath = params.logoHorizontalPath ?? resolveBrandIdentityPng("BB-05");
  const v03ManifestPath =
    params.v03ManifestPath ?? join(resolveBrandRepoRoot(), "05_Validacion", "manifest.json");

  const [
    scenarioSha,
    loopSha,
    audioSha,
    srtSha,
    isotipoSha,
    logoSha,
    v03ManifestSha,
  ] = await Promise.all([
    sha256File(params.scenarioPath),
    sha256File(params.characterLoopPath),
    sha256File(params.audioPath),
    sha256File(params.srtPath),
    sha256File(isotipoPath),
    sha256File(logoHorizontalPath),
    sha256File(v03ManifestPath),
  ]);

  const manifest: SegmentDependencyManifest = {
    scenario: {
      path: params.scenarioPath,
      sha256: scenarioSha,
      version: params.scenarioVersion,
      homologated: params.scenarioHomologated,
    },
    characterLoop: {
      characterKey: params.characterKey,
      path: params.characterLoopPath,
      sha256: loopSha,
      version: params.characterLoopVersion,
      homologated: params.characterLoopHomologated,
    },
    audio: {
      path: params.audioPath,
      sha256: audioSha,
    },
    subtitles: {
      path: params.srtPath,
      sha256: srtSha,
    },
    script: {
      scriptVersion: params.scriptVersion,
      segmentNumber: params.segmentNumber,
      title: params.segmentTitle,
      contentSha256: computeDependencyHash(params.segmentContent),
    },
    graphicResources: {
      isotipoBB01: { path: isotipoPath, sha256: isotipoSha },
      logoHorizontalBB05: { path: logoHorizontalPath, sha256: logoSha },
      v03ManifestSha256: v03ManifestSha,
    },
    editorialMode: params.editorialMode,
    templateId: params.editorialMode === "sobrio" ? "BB-08" : "BB-07",
    renderConfig: params.renderConfig ?? { ...PRODUCER_RENDER_CONFIG },
    usedProvisionalAssets: !params.scenarioHomologated || !params.characterLoopHomologated,
  };

  return {
    manifest,
    dependenciesHash: computeDependencyHash(manifest),
  };
}

export async function isCheckpointValidForDependencies(
  cp: ProductionCheckpoint | undefined,
  expectedDependenciesHash: string,
  options?: { requireHomologated?: boolean },
): Promise<boolean> {
  if (!cp) return false;
  if (!cp.dependenciesHash || cp.dependenciesHash !== expectedDependenciesHash) {
    return false;
  }
  if (
    options?.requireHomologated &&
    cp.dependencies?.usedProvisionalAssets !== false
  ) {
    return false;
  }
  const entries = Object.entries(cp.files);
  if (entries.length === 0) return false;
  for (const [filePath, expectedHash] of entries) {
    if (!existsSync(filePath)) return false;
    const actual = await sha256File(filePath);
    if (actual !== expectedHash) return false;
  }
  return true;
}

/**
 * Generates deterministic speech-like tonal WAV bytes for isolated verification
 * when ELEVENLABS_API_KEY is not configured.
 */
export function createIsolatedElevenLabsGenerator(): AudioGenerator {
  const freqByVoice: Record<string, number> = {
    pxGHiVl2LzEGISY8DEjS: 220,
    QJPdSXYrFtHhXDnDxHFA: 261,
    vS8gx61s3wgJ2GfbZS9e: 293,
    "8ATCrd1TLpRypiJABl8g": 329,
    a15741q1YXGyUPWVqhnI: 196,
    xEghm3A7XnMx6PRjNkrq: 349,
    dcJb2yl7Kmp8FyWq8nON: 246,
    HZFCxk6ltvlvoqHUkt7C: 311,
  };

  return async (text, voiceId) => {
    const freq = freqByVoice[voiceId] ?? 260;
    const sampleRate = 48000;
    const durationSec = 1;
    const numSamples = sampleRate * durationSec;
    const dataBytes = numSamples * 2;
    const buf = Buffer.alloc(44 + dataBytes);
    buf.write("RIFF", 0);
    buf.writeUInt32LE(36 + dataBytes, 4);
    buf.write("WAVE", 8);
    buf.write("fmt ", 12);
    buf.writeUInt32LE(16, 16);
    buf.writeUInt16LE(1, 20);
    buf.writeUInt16LE(1, 22);
    buf.writeUInt32LE(sampleRate, 24);
    buf.writeUInt32LE(sampleRate * 2, 28);
    buf.writeUInt16LE(2, 32);
    buf.writeUInt16LE(16, 34);
    buf.write("data", 36);
    buf.writeUInt32LE(dataBytes, 40);
    for (let i = 0; i < numSamples; i++) {
      const t = i / sampleRate;
      const sample = Math.round(
        0.25 * 32767 * (Math.sin(2 * Math.PI * freq * t) * 0.7 + Math.sin(2 * Math.PI * (freq * 1.5) * t) * 0.3),
      );
      buf.writeInt16LE(sample, 44 + i * 2);
    }
    return {
      audio: new Uint8Array(buf),
      contentType: "audio/wav",
      requestId: `isolated-${voiceId}-${text.length}`,
    };
  };
}

async function generateNormalizedSegmentAudio(params: {
  outputPath: string;
  durationSeconds: number;
  baseFreqHz: number;
  injectSilence41s: boolean;
}): Promise<void> {
  const { outputPath, durationSeconds, baseFreqHz, injectSilence41s } = params;
  // Continuous speech-band composite tone normalized to -16 LUFS and <= -1.5 dBTP
  // When injectSilence41s=true, mute seconds 10.0..14.15 (~4.1s silence) to test QA block!
  const audioFilter = injectSilence41s
    ? "volume=0:enable='between(t,10,14.15)',loudnorm=I=-16:TP=-1.5:LRA=11"
    : "loudnorm=I=-16:TP=-1.5:LRA=11";

  await execFileAsync(
    "ffmpeg",
    [
      "-y",
      "-f",
      "lavfi",
      "-i",
      `aevalsrc=0.6*sin(2*PI*${baseFreqHz}*t)+0.3*sin(2*PI*${Math.round(baseFreqHz * 1.25)}*t)+0.1*sin(2*PI*${Math.round(baseFreqHz * 1.5)}*t):s=48000:c=stereo:d=${durationSeconds}`,
      "-af",
      audioFilter,
      "-c:a",
      "aac",
      "-ar",
      "48000",
      "-b:a",
      "128k",
      outputPath,
    ],
    { maxBuffer: 10 * 1024 * 1024 },
  );
}

async function generateCharacterLoopAsset(
  outputPath: string,
  colorHex: string,
  label: string,
  fontFile: string | null,
): Promise<void> {
  const safe = escapeDrawtext(label);
  const vf = fontFile
    ? `drawbox=x=16:y=16:w=288:h=288:color=${colorHex}@0.95:t=fill,drawbox=x=16:y=16:w=288:h=288:color=white@0.8:t=4,drawtext=fontfile='${fontFile}':text='${safe}':x=(w-text_w)/2:y=(h-text_h)/2:fontsize=22:fontcolor=white`
    : `drawbox=x=16:y=16:w=288:h=288:color=${colorHex}@0.95:t=fill`;

  await execFileAsync("ffmpeg", [
    "-y",
    "-f",
    "lavfi",
    "-i",
    "color=c=0x1e293b:s=320x320:r=30:d=2",
    "-vf",
    vf,
    "-c:v",
    "libx264",
    "-preset",
    "ultrafast",
    "-pix_fmt",
    "yuv420p",
    outputPath,
  ]);
}

async function generateScenarioAsset(
  outputPath: string,
  bgColor: string,
  accentColor: string,
): Promise<void> {
  await execFileAsync("ffmpeg", [
    "-y",
    "-f",
    "lavfi",
    "-i",
    `color=c=${bgColor}:s=1280x720:r=30:d=1`,
    "-vf",
    `drawbox=x=0:y=0:w=1280:h=720:color=${bgColor}:t=fill,drawbox=x=64:y=96:w=1152:h=440:color=${accentColor}@0.18:t=fill`,
    "-frames:v",
    "1",
    outputPath,
  ]);
}

export async function renderProducerSegment720p(params: {
  scenarioPath: string;
  characterLoopPath: string;
  audioPath: string;
  segmentSrtPath: string;
  outputPath: string;
  durationSeconds: number;
  segmentNumber: number;
  title: string;
  characterLabel: string;
  characterRole?: string;
  primaryCharacterKey?: string;
  isTragic: boolean;
  fontFile: string | null;
}): Promise<{ templateId: "BB-07" | "BB-08"; editorialMode: "estandar" | "sobrio"; brandAssetsUsed: string[] }> {
  const editorialMode = params.isTragic ? "sobrio" : "estandar";
  const templateId = params.isTragic ? "BB-08" : "BB-07";

  if (params.isTragic && params.primaryCharacterKey && params.primaryCharacterKey !== "anchor_01") {
    throw new Error(
      `PRODUCER_SOBER_VIOLATION: segmento trágico ${params.segmentNumber} solo puede ser conducido por Gatalina Ríos (anchor_01), recibido=${params.primaryCharacterKey}`,
    );
  }

  const displayFont = params.fontFile ?? resolveBrandFontForFfmpeg("display");
  const bodyFont = resolveBrandFontForFfmpeg("body");
  const fontsDir = escapeFfmpegFilterPath(resolveBrandFontsDir());
  const isotipoPng = resolveBrandIdentityPng("BB-01");
  const logoHorizontalPng = resolveBrandIdentityPng("BB-05");

  const pleca = OFFICIAL_SAFE_ZONES["720p"].pleca; // x=73, y=563, w=640, h=91 (escala exacta de BB-07/BB-08)
  const panelColor = params.isTragic
    ? `${FFMPEG_BRAND_COLORS.grisPizarra}@0.96`
    : `${FFMPEG_BRAND_COLORS.azulNoche}@0.94`;
  const accentColor = params.isTragic
    ? FFMPEG_BRAND_COLORS.grisPizarra
    : FFMPEG_BRAND_COLORS.naranjaEditorial;

  const textDir = join(params.outputPath, "..");
  const wrappedTitle = wrapTextStrict(params.title, 56, 2, `segment_${params.segmentNumber}_title`);
  const wrappedChar = wrapTextStrict(params.characterLabel, 34, 1, `segment_${params.segmentNumber}_character`);
  const roleText =
    params.characterRole ?? "Conductora principal · Michinoticiero by Checa Nota México";
  const wrappedRole = wrapTextStrict(roleText, 62, 1, `segment_${params.segmentNumber}_role`);

  const titleTxtPath = writeUtf8TextFile(textDir, `seg-${params.segmentNumber}-title.txt`, wrappedTitle);
  const charTxtPath = writeUtf8TextFile(textDir, `seg-${params.segmentNumber}-char.txt`, wrappedChar);
  const roleTxtPath = writeUtf8TextFile(textDir, `seg-${params.segmentNumber}-role.txt`, wrappedRole);
  const escapedSrt = escapeSubtitlesPath(params.segmentSrtPath);

  // Composición oficial Brand Book 2.2:
  // [0:v] escenario Azul Noche (tenue en modo sobrio)
  // [1:v] personaje
  // [2:v] audio
  // [3:v] isotipo huella v03 (BB-01 PNG RGBA) como marca de agua superior derecha (35% opacidad en estándar; omitida en sobrio)
  // [4:v] logotipo horizontal v03 (BB-05 PNG RGBA) en cabecera institucional
  const filters: string[] = [
    params.isTragic
      ? `[0:v]scale=1280:720,fps=30,eq=brightness=-0.08:saturation=0.55[bg]`
      : `[0:v]scale=1280:720,fps=30[bg]`,
    `[1:v]scale=320:320,fps=30[loop]`,
    `[bg][loop]overlay=(W-w)/2:130[stage0]`,
    params.isTragic
      ? `[4:v]scale=210:-1,format=rgba,hue=s=0[logo_hdr]`
      : `[4:v]scale=210:-1[logo_hdr]`,
    `[stage0][logo_hdr]overlay=64:36[stage1]`,
  ];

  let stageRef = "[stage1]";
  if (!params.isTragic) {
    filters.push(
      `[3:v]scale=52:52,format=rgba,colorchannelmixer=aa=0.38[wm]`,
      `${stageRef}[wm]overlay=1164:38[stage2]`,
    );
    stageRef = "[stage2]";
  }

  const overlays = [
    // Pleca oficial BB-07 / BB-08
    `${stageRef}drawbox=x=${pleca.x}:y=${pleca.y}:w=${pleca.w}:h=${pleca.h}:color=${panelColor}:t=fill`,
    `drawbox=x=${pleca.x}:y=${pleca.y}:w=8:h=${pleca.h}:color=${accentColor}:t=fill`,
    // Titular superior dentro de zona segura (sin pérdida de acentos ni truncamiento silencioso)
    `drawtext=fontfile='${displayFont}':textfile='${titleTxtPath}':x=296:y=46:fontsize=20:line_spacing=4:fontcolor=${FFMPEG_BRAND_COLORS.cremaPapel}`,
    // Nombre y cargo en pleca BB-07 / BB-08
    `drawtext=fontfile='${displayFont}':textfile='${charTxtPath}':x=${pleca.x + 22}:y=${pleca.y + 14}:fontsize=26:fontcolor=${FFMPEG_BRAND_COLORS.cremaPapel}`,
    `drawtext=fontfile='${bodyFont}':textfile='${roleTxtPath}':x=${pleca.x + 22}:y=${pleca.y + 52}:fontsize=14:fontcolor=${FFMPEG_BRAND_COLORS.cremaPapel}@0.88`,
    // Subtítulos con fuente oficial Inter (sin Arial) dentro de zona segura inferior
    `subtitles='${escapedSrt}':fontsdir='${fontsDir}':force_style='FontName=Inter,FontSize=11,PrimaryColour=&H00EEF4F7,BackColour=&H99382213,BorderStyle=3,Outline=1,Shadow=0,Alignment=2,MarginL=24,MarginR=24,MarginV=12'`,
  ];

  filters.push(`${overlays.join(",")}[outv]`);

  await execFileAsync(
    "ffmpeg",
    [
      "-y",
      "-loop",
      "1",
      "-i",
      params.scenarioPath,
      "-stream_loop",
      "-1",
      "-i",
      params.characterLoopPath,
      "-i",
      params.audioPath,
      "-loop",
      "1",
      "-i",
      isotipoPng,
      "-loop",
      "1",
      "-i",
      logoHorizontalPng,
      "-filter_complex",
      filters.join(";"),
      "-map",
      "[outv]",
      "-map",
      "2:a:0",
      "-t",
      String(params.durationSeconds),
      "-r",
      "30",
      "-fps_mode",
      "cfr",
      "-c:v",
      "libx264",
      "-preset",
      "ultrafast",
      "-tune",
      "stillimage",
      "-g",
      "60",
      "-pix_fmt",
      "yuv420p",
      "-c:a",
      "copy",
      params.outputPath,
    ],
    { maxBuffer: 10 * 1024 * 1024 },
  );

  return {
    templateId,
    editorialMode,
    brandAssetsUsed: [isotipoPng, logoHorizontalPng],
  };
}

const render720pSegment = renderProducerSegment720p;

export type ResolvedVisualAssetsResult = {
  scenarioPaths: Record<number, string>;
  characterLoopPaths: Record<CharacterKey, string>;
  provisionalAssetPaths: string[];
  tamperedApprovedAssets: string[];
  usedProvisionalStage: boolean;
};

/**
 * Resuelve rutas reales de escenarios y loops de personajes validando el SHA-256 de
 * cada activo homologado (tanto en corrida inicial como al reutilizar checkpoints).
 */
export async function resolveApprovedVisualAssets(params: {
  assetsDir: string;
  approvedStudioAssets?: ProduceEpisodeInput["approvedStudioAssets"];
}): Promise<ResolvedVisualAssetsResult> {
  const scenarioPaths: Record<number, string> = {};
  const characterLoopPaths = {} as Record<CharacterKey, string>;
  const provisionalAssetPaths: string[] = [];
  const tamperedApprovedAssets: string[] = [];

  for (const [idx, scenario] of SEGMENT_SCENARIOS.entries()) {
    const segNum = idx + 1;
    const approved = params.approvedStudioAssets?.scenarios?.[segNum];
    const fallbackPath = join(params.assetsDir, `scenario-0${segNum}-${scenario.name}.png`);
    if (approved) {
      if (
        approved.homologated === true &&
        existsSync(approved.path) &&
        (await sha256File(approved.path)) === approved.sha256
      ) {
        scenarioPaths[segNum] = approved.path;
      } else {
        tamperedApprovedAssets.push(`scenario_${segNum}:${approved.path}`);
        scenarioPaths[segNum] = fallbackPath;
        provisionalAssetPaths.push(fallbackPath);
      }
    } else {
      scenarioPaths[segNum] = fallbackPath;
      provisionalAssetPaths.push(fallbackPath);
    }
  }

  for (const charKey of CHARACTER_KEYS) {
    const approved = params.approvedStudioAssets?.characterLoops?.[charKey];
    const fallbackPath = join(params.assetsDir, `loop-${charKey}.mp4`);
    if (approved) {
      if (
        approved.homologated === true &&
        existsSync(approved.path) &&
        (await sha256File(approved.path)) === approved.sha256
      ) {
        characterLoopPaths[charKey] = approved.path;
      } else {
        tamperedApprovedAssets.push(`character_loop_${charKey}:${approved.path}`);
        characterLoopPaths[charKey] = fallbackPath;
        provisionalAssetPaths.push(fallbackPath);
      }
    } else {
      characterLoopPaths[charKey] = fallbackPath;
      provisionalAssetPaths.push(fallbackPath);
    }
  }

  return {
    scenarioPaths,
    characterLoopPaths,
    provisionalAssetPaths,
    tamperedApprovedAssets,
    usedProvisionalStage: provisionalAssetPaths.length > 0 || tamperedApprovedAssets.length > 0,
  };
}

export async function produceEpisode720p(
  input: ProduceEpisodeInput,
): Promise<ProduceEpisodeResult> {
  const startedMs = Date.now();
  const requestId = input.requestId ?? randomUUID();
  const logger = createRequestLogger(requestId);
  const fault = input.faultInjection ?? { type: "none" };
  const idempotencyKey =
    input.idempotencyKey ??
    `production:720p:${input.episodeDate}:v${input.scriptVersion}:${fault.type}`;

  await mkdir(input.workDir, { recursive: true });
  const checkpointPath = join(input.workDir, "checkpoints.json");
  const checkpoints = await loadCheckpoints(
    checkpointPath,
    input.episodeId,
    input.episodeDate,
    input.scriptVersion,
  );

  const reusedSteps: string[] = [];
  const executedSteps: string[] = [];
  const storageKeys: ProduceEpisodeResult["storageKeys"] = {
    intermedios: [],
    maestro: null,
    final: null,
  };

  // Start job_runs + cost_ledger
  const { data: startData, error: startErr } = await input.db.rpc("start_job", {
    p_job_type: "production_720p",
    p_idempotency_key: idempotencyKey,
    p_request_id: requestId,
    p_provider: "elevenlabs+ffmpeg",
    p_operation: "render_720p_master",
    p_model: "eleven_multilingual_v2+h264",
    p_episode_id: input.episodeId,
  });

  if (startErr) {
    throw new Error(`PRODUCTION_JOB_START_FAILED: ${startErr.message}`);
  }
  const jobRow = (Array.isArray(startData) ? startData[0] : startData) as {
    job_run_id: string;
    cost_ledger_id: string;
    already_exists: boolean;
  };

  if (jobRow.already_exists && input.scheduledPanel) throw new Error("SCHEDULED_RENDER_ALREADY_CLAIMED");
  if (jobRow.already_exists) {
    const { data: existing } = await input.db
      .from("job_runs")
      .select("attempt, status")
      .eq("id", jobRow.job_run_id)
      .single();
    if (existing && (existing as { status: string }).status === "failed") {
      await input.db
        .from("job_runs")
        .update({
          status: "retrying",
          attempt: (existing as { attempt: number }).attempt + 1,
          error_message: null,
          finished_at: null,
        })
        .eq("id", jobRow.job_run_id);
    }
  }

  // Transition episode to rendering if needed
  const { data: epRow } = await input.db
    .from("episodes")
    .select("status")
    .eq("id", input.episodeId)
    .single();
  const currentStatus = (epRow as { status: string } | null)?.status;
  if (input.scheduledPanel) {
    const claim = await input.db.from("episodes").update({status:"rendering",updated_at:new Date().toISOString()})
      .eq("id",input.episodeId).eq("panel_version",input.scheduledPanel).eq("status","scripted").select("id").single();
    if (claim.error) throw new Error(claim.error.message);
  } else if (currentStatus === "scripted" || currentStatus === "qa_failed") {
    const { error: transErr } = await input.db
      .from("episodes")
      .update({ status: "rendering", updated_at: new Date().toISOString() })
      .eq("id", input.episodeId);
    if (transErr) {
      throw new Error(`PRODUCTION_RENDER_TRANSITION_FAILED: ${transErr.message}`);
    }
  }

  const { data: renderJobRow, error: rjErr } = await input.db
    .from("render_jobs")
    .insert({
      episode_id: input.episodeId,
      job_run_id: jobRow.job_run_id,
      resolution: "1280x720",
      status: "processing",
    })
    .select("id")
    .single();

  if (rjErr || !renderJobRow) {
    throw new Error(`RENDER_JOB_CREATE_FAILED: ${rjErr?.message ?? "no data"}`);
  }
  const renderJobId = (renderJobRow as { id: string }).id;

  const recordFailure = async (
    reason: string,
    blockingFailures: string[],
    metrics: Record<string, unknown>,
  ): Promise<ProduceEpisodeResult> => {
    const finishedAt = new Date().toISOString();
    const { data: qaRow } = await input.db
      .from("qa_results")
      .insert({
        episode_id: input.episodeId,
        render_job_id: renderJobId,
        passed: false,
        blocking_failures: blockingFailures,
        metrics,
      })
      .select("id")
      .single();

    await input.db
      .from("render_jobs")
      .update({ status: "failed", error_message: reason, finished_at: finishedAt })
      .eq("id", renderJobId);

    await input.db
      .from("episodes")
      .update({ status: "qa_failed", updated_at: finishedAt })
      .eq("id", input.episodeId);

    await input.db
      .from("job_runs")
      .update({ status: "failed", error_message: reason, finished_at: finishedAt })
      .eq("id", jobRow.job_run_id);

    await input.db
      .from("cost_ledger")
      .update({
        episode_id: input.episodeId,
        metadata: {
          renderJobId,
          scriptVersion: input.scriptVersion,
          reusedSteps,
          executedSteps,
          error: reason,
        },
      })
      .eq("id", jobRow.cost_ledger_id);

    await input.db.from("audit_logs").insert({
      request_id: requestId,
      action: "production_720p_failed",
      entity_type: "episode",
      entity_id: input.episodeId,
      metadata: {
        renderJobId,
        jobRunId: jobRow.job_run_id,
        qaResultId: (qaRow as { id: string } | null)?.id ?? null,
        reason,
        blockingFailures,
        reusedSteps,
        executedSteps,
      },
    });

    return {
      ok: false,
      episodeId: input.episodeId,
      episodeDate: input.episodeDate,
      scriptVersion: input.scriptVersion,
      jobRunId: jobRow.job_run_id,
      costLedgerId: jobRow.cost_ledger_id,
      renderJobId,
      qaResultId: (qaRow as { id: string } | null)?.id ?? null,
      masterPath: null,
      audioMasterPath: null,
      srtPath: null,
      srtCueCount: 0,
      masterSha256: null,
      verifiedStorageSha256: null,
      storageKeys,
      qa: null,
      reusedSteps,
      executedSteps,
      failureReason: reason,
      elapsedMs: Date.now() - startedMs,
    };
  };

  try {
    // =========================================================================
    // STEP 1: Voice-character correspondence validation (BEFORE assembly!)
    // =========================================================================
    const plan: AudioPlanItem[] = await createAudioPlan(input.script, input.db);
    if (fault.type === "wrong_voice") {
      const targetChar = fault.character ?? "reporter_01";
      const wrongVoice = fault.wrongVoiceId ?? "pxGHiVl2LzEGISY8DEjS"; // anchor_01 voice injected into reporter_01
      for (const item of plan) {
        if (item.character === targetChar) {
          item.voiceId = wrongVoice;
        }
      }
    }

    const voiceValidation = await validateVoiceCharacterMapping(plan, input.db);
    executedSteps.push("voice_validation");

    if (!voiceValidation.valid) {
      logger.error("voice_character_validation_failed", {
        mismatches: voiceValidation.mismatches,
      });
      return recordFailure(
        `VOICE_CHARACTER_MISMATCH: ${voiceValidation.mismatches.join("; ")}`,
        ["voice_character_mismatch", ...voiceValidation.mismatches],
        { voiceValidation },
      );
    }

    // =========================================================================
    // STEP 2: Audio synthesis (ElevenLabs / injected) + normalized 5 segment tracks
    // =========================================================================
    const audioDir = join(input.workDir, "audio");
    await mkdir(audioDir, { recursive: true });
    let totalAudioChars = 0;
    const audioDependencies = {
      speech: Boolean(input.scheduledPanel),
      scriptVersion: input.scriptVersion,
      planHash: computeDependencyHash(
        plan.map((item) => ({
          character: item.character,
          voiceId: item.voiceId,
          text: item.text,
        })),
      ),
      segmentsDuration: input.script.segments.map((s) => ({
        number: s.number,
        durationSeconds: s.durationSeconds,
      })),
    };
    const audioDependenciesHash = computeDependencyHash(audioDependencies);

    if (
      fault.type !== "silence_4_1s" &&
      (await isCheckpointValidForDependencies(
        checkpoints.steps.audio_synthesis,
        audioDependenciesHash,
      ))
    ) {
      reusedSteps.push("audio_synthesis");
    } else {
      executedSteps.push("audio_synthesis");
      const audioGen = input.audioGenerator ?? createIsolatedElevenLabsGenerator();
      const generatedLines = await generateAudioPlan(plan, audioGen, input.db);
      totalAudioChars = generatedLines.reduce((s, item) => s + item.text.length, 0);

      const paths: string[] = [];
      const audioFiles: Record<string, string> = {};
      for (const [idx, line] of generatedLines.entries()) {
        const linePath = join(
          audioDir,
          `line-${String(idx + 1).padStart(2, "0")}-${line.character}.wav`,
        );
        paths.push(linePath);
        await writeFile(linePath, line.audio);
        audioFiles[linePath] = await sha256File(linePath);
      }

      const segmentFreqs = [220, 261, 293, 246, 311];
      for (const segment of input.script.segments) {
        const segAudioPath = join(audioDir, `seg-0${segment.number}.m4a`);
        const injectSilence =
          fault.type === "silence_4_1s" &&
          (fault.atSegment ?? 2) === segment.number;
        if (input.scheduledPanel) {
          const lines = paths.filter((_,i)=>generatedLines[i].segmentNumber===segment.number);
          const raw = segAudioPath+".wav";
          await execFileAsync("ffmpeg",["-y",...lines.flatMap(p=>["-i",p]),"-filter_complex",
            lines.map((_,i)=>"["+i+":a]").join("")+"concat=n="+lines.length+":v=0:a=1","-ar","48000",raw]);
          const probe = await execFileAsync("ffprobe",["-v","error","-show_entries","format=duration","-of","csv=p=0",raw]);
          const rate = Number(probe.stdout.trim()) / segment.durationSeconds;
          if (!(rate >= 0.5 && rate <= 2)) throw new Error("SPEECH_DURATION_OUT_OF_RANGE");
          await execFileAsync("ffmpeg",["-y","-i",raw,"-af","atempo="+rate+",loudnorm=I=-16:TP=-1.5:LRA=11,apad",
            "-t",String(segment.durationSeconds),"-ar","48000","-ac","2","-c:a","aac",segAudioPath]);
        } else await generateNormalizedSegmentAudio({
          outputPath: segAudioPath,
          durationSeconds: segment.durationSeconds,
          baseFreqHz: segmentFreqs[(segment.number - 1) % segmentFreqs.length],
          injectSilence41s: injectSilence,
        });
        audioFiles[segAudioPath] = await sha256File(segAudioPath);

        const r2Key = `intermedios/${input.episodeDate}/v${input.scriptVersion}/audio/seg-0${segment.number}.m4a`;
        await input.store.putFile(r2Key, segAudioPath, "audio/mp4");
        storageKeys.intermedios.push(r2Key);
      }

      if (fault.type !== "silence_4_1s") {
        checkpoints.steps.audio_synthesis = {
          step: "audio_synthesis",
          completedAt: new Date().toISOString(),
          files: audioFiles,
          dependenciesHash: audioDependenciesHash,
          dependencies: audioDependencies,
        };
        await saveCheckpoints(checkpointPath, checkpoints);
      }
    }

    // =========================================================================
    // STEP 3: Scenarios, 8 character loops, and SRT subtitles
    // =========================================================================
    const assetsDir = join(input.workDir, "assets");
    await mkdir(assetsDir, { recursive: true });
    const fontFile = resolveSystemFont();
    const srtPath = join(assetsDir, "subtitles.srt");
    const checkedAssetPaths: string[] = [];

    // Revalidar siempre rutas reales y SHA-256 de activos homologados (incluso al reutilizar checkpoints)
    const resolvedAssets = await resolveApprovedVisualAssets({
      assetsDir,
      approvedStudioAssets: input.approvedStudioAssets,
    });
    const provisionalAssetPaths = [...resolvedAssets.provisionalAssetPaths];
    const v03ManifestPath = join(resolveBrandRepoRoot(), "05_Validacion", "manifest.json");
    const v03ManifestSha256 = await sha256File(v03ManifestPath);
    const visualDependencies = {
      scriptVersion: input.scriptVersion,
      scriptContentSha256: computeDependencyHash(input.script),
      v03ManifestSha256,
      usedProvisionalAssets: resolvedAssets.usedProvisionalStage,
      scenarios: SEGMENT_SCENARIOS.map((_, idx) => {
        const segNum = idx + 1;
        const approved = input.approvedStudioAssets?.scenarios?.[segNum];
        return {
          segNum,
          path: resolvedAssets.scenarioPaths[segNum],
          approvedSha256: approved?.sha256 ?? null,
          version: approved?.version ?? "provisional",
          homologated: !provisionalAssetPaths.includes(resolvedAssets.scenarioPaths[segNum]),
        };
      }),
      characterLoops: CHARACTER_KEYS.map((charKey) => {
        const approved = input.approvedStudioAssets?.characterLoops?.[charKey];
        return {
          charKey,
          path: resolvedAssets.characterLoopPaths[charKey],
          approvedSha256: approved?.sha256 ?? null,
          version: approved?.version ?? "provisional",
          homologated: !provisionalAssetPaths.includes(resolvedAssets.characterLoopPaths[charKey]),
        };
      }),
    };
    const visualDependenciesHash = computeDependencyHash(visualDependencies);

    if (
      resolvedAssets.tamperedApprovedAssets.length === 0 &&
      (await isCheckpointValidForDependencies(
        checkpoints.steps.visual_assets,
        visualDependenciesHash,
        { requireHomologated: !resolvedAssets.usedProvisionalStage },
      ))
    ) {
      reusedSteps.push("visual_assets");
      checkedAssetPaths.push(...Object.keys(checkpoints.steps.visual_assets.files));
    } else {
      executedSteps.push("visual_assets");
      const assetFiles: Record<string, string> = {};

      for (const [idx, scenario] of SEGMENT_SCENARIOS.entries()) {
        const segNum = idx + 1;
        const targetPath = resolvedAssets.scenarioPaths[segNum];
        if (provisionalAssetPaths.includes(targetPath)) {
          await generateScenarioAsset(targetPath, scenario.bgColor, scenario.accent);
        }
        assetFiles[targetPath] = await sha256File(targetPath);
        checkedAssetPaths.push(targetPath);
      }

      const loopColors = [
        FFMPEG_BRAND_COLORS.azulNoche,
        FFMPEG_BRAND_COLORS.grisPizarra,
      ];
      for (const [idx, charKey] of CHARACTER_KEYS.entries()) {
        const targetPath = resolvedAssets.characterLoopPaths[charKey];
        if (provisionalAssetPaths.includes(targetPath)) {
          await generateCharacterLoopAsset(
            targetPath,
            loopColors[idx % loopColors.length],
            CHARACTER_PLECA_DISPLAY[charKey].name,
            fontFile,
          );
        }
        assetFiles[targetPath] = await sha256File(targetPath);
        checkedAssetPaths.push(targetPath);
      }

      const srtBuild = buildTimedSrtForSegments(input.script.segments, true);
      await writeFile(srtPath, srtBuild.srt, "utf8");
      assetFiles[srtPath] = await sha256File(srtPath);
      checkedAssetPaths.push(srtPath);

      for (const segment of input.script.segments) {
        const segSrtPath = join(assetsDir, `seg-0${segment.number}.srt`);
        const segSrtBuild = buildTimedSrtForSegments([segment], true);
        await writeFile(segSrtPath, segSrtBuild.srt, "utf8");
        assetFiles[segSrtPath] = await sha256File(segSrtPath);
        checkedAssetPaths.push(segSrtPath);
      }

      const srtKey = `intermedios/${input.episodeDate}/v${input.scriptVersion}/subtitles.srt`;
      await input.store.putFile(srtKey, srtPath, "application/x-subrip");
      storageKeys.intermedios.push(srtKey);

      checkpoints.steps.visual_assets = {
        step: "visual_assets",
        completedAt: new Date().toISOString(),
        files: assetFiles,
        dependenciesHash: visualDependenciesHash,
        dependencies: visualDependencies,
      };
      await saveCheckpoints(checkpointPath, checkpoints);
    }

    // =========================================================================
    // STEP 4: Render 5 segments (1280x720, 30 FPS constant, H.264 yuv420p, AAC 48kHz)
    // Cada segmento valida su propio manifiesto de dependencias SHA-256 antes de reutilizar.
    // =========================================================================
    const segmentsDir = join(input.workDir, "segments");
    await mkdir(segmentsDir, { recursive: true });
    const segmentPaths: string[] = [];
    const segFiles: Record<string, string> = {};
    const segmentDepHashes: Record<string, string> = {};
    let anySegmentRerendered = false;

    for (const segment of input.script.segments) {
      const primaryChar = (segment.primaryCharacter ?? segment.characters[0]) as CharacterKey;
      const scenarioPath = resolvedAssets.scenarioPaths[segment.number];
      const loopPath = resolvedAssets.characterLoopPaths[primaryChar];
      const segAudioPath = join(audioDir, `seg-0${segment.number}.m4a`);
      const segSrtPath = join(assetsDir, `seg-0${segment.number}.srt`);
      const segOutPath = join(segmentsDir, `seg-0${segment.number}.mp4`);
      const segStepKey = `segment_render_0${segment.number}`;
      const isTragic = Boolean(segment.isTragic || segment.tone === "sobrio");
      const scenarioApproved = input.approvedStudioAssets?.scenarios?.[segment.number];
      const loopApproved = input.approvedStudioAssets?.characterLoops?.[primaryChar];
      const scenarioHomologated = !provisionalAssetPaths.includes(scenarioPath);
      const loopHomologated = !provisionalAssetPaths.includes(loopPath);

      const { manifest: segDepManifest, dependenciesHash: segDepHash } =
        await buildSegmentDependencyManifest({
          scenarioPath,
          scenarioVersion: scenarioApproved?.version ?? (scenarioHomologated ? "homologated" : "provisional"),
          scenarioHomologated,
          characterKey: primaryChar,
          characterLoopPath: loopPath,
          characterLoopVersion: loopApproved?.version ?? (loopHomologated ? "homologated" : "provisional"),
          characterLoopHomologated: loopHomologated,
          audioPath: segAudioPath,
          srtPath: segSrtPath,
          scriptVersion: input.scriptVersion,
          segmentNumber: segment.number,
          segmentTitle: segment.title,
          segmentContent: segment,
          editorialMode: isTragic ? "sobrio" : "estandar",
          renderConfig: { ...PRODUCER_RENDER_CONFIG },
        });
      segmentDepHashes[segStepKey] = segDepHash;

      const canReuseSegment =
        fault.type !== "silence_4_1s" &&
        resolvedAssets.tamperedApprovedAssets.length === 0 &&
        (await isCheckpointValidForDependencies(
          checkpoints.steps[segStepKey],
          segDepHash,
          { requireHomologated: !segDepManifest.usedProvisionalAssets },
        ));

      const r2Key = `intermedios/${input.episodeDate}/v${input.scriptVersion}/segments/seg-0${segment.number}.mp4`;

      if (canReuseSegment) {
        reusedSteps.push(segStepKey);
        const segHash = checkpoints.steps[segStepKey].files[segOutPath];
        segFiles[segOutPath] = segHash;
        segmentPaths.push(segOutPath);
        storageKeys.intermedios.push(r2Key);
      } else {
        anySegmentRerendered = true;
        executedSteps.push(segStepKey);
        const plecaInfo = CHARACTER_PLECA_DISPLAY[primaryChar];
        await render720pSegment({
          scenarioPath,
          characterLoopPath: loopPath,
          audioPath: segAudioPath,
          segmentSrtPath: segSrtPath,
          outputPath: segOutPath,
          durationSeconds: segment.durationSeconds,
          segmentNumber: segment.number,
          title: segment.title,
          characterLabel: plecaInfo?.name ?? CHARACTER_DISPLAY[primaryChar] ?? primaryChar,
          characterRole: plecaInfo?.role,
          primaryCharacterKey: primaryChar,
          isTragic,
          fontFile,
        });

        const segHash = await sha256File(segOutPath);
        segFiles[segOutPath] = segHash;
        segmentPaths.push(segOutPath);

        await input.store.putFile(r2Key, segOutPath, "video/mp4");
        storageKeys.intermedios.push(r2Key);

        await input.db.from("media_assets").upsert(
          {
            episode_id: input.episodeId,
            asset_type: "graphic",
            storage_key: r2Key,
            sha256: segHash,
            duration_seconds: segment.durationSeconds,
            metadata: {
              kind: "segment_intermediate",
              segmentNumber: segment.number,
              scriptVersion: input.scriptVersion,
              renderJobId,
              dependenciesHash: segDepHash,
              usedProvisionalAssets: segDepManifest.usedProvisionalAssets,
            },
          },
          { onConflict: "episode_id,storage_key" },
        );

        if (fault.type !== "silence_4_1s") {
          checkpoints.steps[segStepKey] = {
            step: segStepKey,
            completedAt: new Date().toISOString(),
            files: { [segOutPath]: segHash },
            dependenciesHash: segDepHash,
            dependencies: segDepManifest as unknown as Record<string, unknown>,
          };
          await saveCheckpoints(checkpointPath, checkpoints);
        }
      }
    }

    if (anySegmentRerendered) {
      executedSteps.push("segment_renders");
      if (fault.type !== "silence_4_1s") {
        checkpoints.steps.segment_renders = {
          step: "segment_renders",
          completedAt: new Date().toISOString(),
          files: segFiles,
          dependenciesHash: computeDependencyHash(segmentDepHashes),
          dependencies: {
            segments: segmentDepHashes,
            usedProvisionalAssets: resolvedAssets.usedProvisionalStage,
          },
        };
        await saveCheckpoints(checkpointPath, checkpoints);
      }
    } else {
      reusedSteps.push("segment_renders");
    }

    // =========================================================================
    // STEP 5: Master assembly (concat 5 segments + mux SRT subtitles)
    // =========================================================================
    executedSteps.push("master_assembly");
    const concatListPath = join(input.workDir, "concat-segments.txt");
    await writeFile(
      concatListPath,
      segmentPaths
        .map((p) => `file '${p.replace(/\\/g, "/").replace(/'/g, "'\\''")}'`)
        .join("\n"),
      "utf8",
    );

    const masterPath = join(input.workDir, `master-${input.episodeDate}-v${input.scriptVersion}.mp4`);
    const audioMasterPath = join(input.workDir, `audio-${input.episodeDate}-v${input.scriptVersion}.m4a`);
    const episodeSrtInfo = buildTimedSrtForSegments(input.script.segments, true);

    if (fault.type === "corrupt_file") {
      await writeFile(masterPath, Buffer.from("CORRUPT_MP4_HEADER_BYTES_INVALID_0000", "utf8"));
    } else {
      await execFileAsync(
        "ffmpeg",
        [
          "-y",
          "-f",
          "concat",
          "-safe",
          "0",
          "-i",
          concatListPath,
          "-i",
          srtPath,
          "-map",
          "0:v:0",
          "-map",
          "0:a:0",
          "-map",
          "1:0",
          "-c:v",
          "copy",
          "-c:a",
          "copy",
          "-c:s",
          "mov_text",
          "-metadata:s:s:0",
          "language=spa",
          "-movflags",
          "+faststart",
          masterPath,
        ],
        { maxBuffer: 10 * 1024 * 1024 },
      );

      // Extract full normalized episode audio master for archival/verification (F3-OBS-04)
      await execFileAsync(
        "ffmpeg",
        ["-y", "-i", masterPath, "-vn", "-c:a", "copy", audioMasterPath],
        { maxBuffer: 10 * 1024 * 1024 },
      );
    }

    // =========================================================================
    // STEP 6: Recorded QA (fail-closed: liga integridad v03, modo sobrio y archivos reales)
    // =========================================================================
    executedSteps.push("qa_verification");
    const missingAssets = checkedAssetPaths.filter((p) => !existsSync(p));
    const v03Integrity = verifyV03ManifestIntegrity();
    const soberViolations: string[] = [];
    for (const seg of input.script.segments) {
      if (seg.isTragic || seg.tone === "sobrio") {
        const primary = seg.primaryCharacter ?? seg.characters[0] ?? "";
        const check = validateSoberModeCompliance({
          editorialMode: "sobrio",
          primaryCharacter: primary,
          allowHumor: false,
          accentHexUsed: BRAND_COLORS.grisPizarra,
          templateId: "BB-08",
        });
        soberViolations.push(...check.violations);
      }
    }
    const assetsReallyVerified =
      checkedAssetPaths.length > 0 &&
      missingAssets.length === 0 &&
      v03Integrity.passed &&
      soberViolations.length === 0;

    const assetCheck: RecordedAssetCheck = {
      verified: assetsReallyVerified,
      checkedAssets: checkedAssetPaths,
      missingAssets: [
        ...missingAssets,
        ...v03Integrity.errors,
        ...soberViolations,
      ],
      voiceMappingValid: voiceValidation.valid,
      voiceMismatches: voiceValidation.mismatches,
      recordedAt: new Date().toISOString(),
    };

    const pleca720 = OFFICIAL_SAFE_ZONES["720p"].pleca;
    const safeZoneCheck: RecordedSafeZoneCheck = evaluateSafeZones(1280, 720, [
      { name: "header_logo", x: 64, y: 36, w: 210, h: 66 },
      { name: "character_stage", x: 480, y: 130, w: 320, h: 320 },
      { name: "pleca_oficial", x: pleca720.x, y: pleca720.y, w: pleca720.w, h: pleca720.h },
      { name: "subtitle_box", x: 96, y: 656, w: 1088, h: 28 },
    ]);

    const qa = await validateRenderedEpisode(masterPath, {
      profile: "720p",
      assetCheck,
      safeZoneCheck,
      enforceLoudness: true,
      targetLufs: -16,
      lufsTolerance: 1.5,
      maxTruePeakDbtp: -1.0,
      maxAvSyncDriftSeconds: 0.25,
    });

    // F2-OBS-01: Contrast estimated narrative duration of script against synthesized audio duration
    const scriptEstimate = estimateScriptDurationSeconds(input.script);
    const scriptVsAudioDiff = Number(
      Math.abs(scriptEstimate.estimatedDurationSeconds - qa.metrics.audioDurationSeconds).toFixed(2),
    );
    if (
      qa.passed &&
      (scriptEstimate.estimatedDurationSeconds < 840 ||
        scriptEstimate.estimatedDurationSeconds > 960 ||
        scriptVsAudioDiff > 120)
    ) {
      qa.passed = false;
      qa.blockingFailures.push(
        `script_audio_duration_mismatch:estimated=${scriptEstimate.estimatedDurationSeconds}s,audio=${qa.metrics.audioDurationSeconds}s,words=${scriptEstimate.totalWords}`,
      );
    }

    // F3-OBS-03: Verify full timed subtitle coverage
    if (
      qa.passed &&
      (episodeSrtInfo.cueCount < 20 ||
        episodeSrtInfo.lastEndSeconds < qa.metrics.durationSeconds * 0.9)
    ) {
      qa.passed = false;
      qa.blockingFailures.push(
        `subtitles_incomplete_coverage:cues=${episodeSrtInfo.cueCount},lastEnd=${episodeSrtInfo.lastEndSeconds}s`,
      );
    }

    // Gate efectivo de integridad SHA-256 y activos publicables determinado por procedencia real
    const computedMasterSha = existsSync(masterPath) ? await sha256File(masterPath) : "";
    const hasTragicSegment = input.script.segments.some((s) => Boolean(s.isTragic || s.tone === "sobrio"));
    const usedProvisionalStage = resolvedAssets.usedProvisionalStage;
    const publishableGate = validatePublishableArtifactGate({
      artifactPath: masterPath,
      expectedSha256: computedMasterSha,
      usedProvisionalStage,
      brandAssetsUsed: [
        resolveBrandIdentityPng("BB-01"),
        resolveBrandIdentityPng("BB-05"),
      ],
      editorialMode: hasTragicSegment ? "sobrio" : "estandar",
      primaryCharacter: hasTragicSegment
        ? (input.script.segments.find((s) => s.isTragic || s.tone === "sobrio")?.primaryCharacter ?? "anchor_01")
        : "anchor_01",
      accentHexUsed: hasTragicSegment ? BRAND_COLORS.grisPizarra : BRAND_COLORS.naranjaEditorial,
      templateId: hasTragicSegment ? "BB-08" : "BB-07",
    });
    if (resolvedAssets.tamperedApprovedAssets.length > 0) {
      qa.passed = false;
      qa.blockingFailures.push(
        ...resolvedAssets.tamperedApprovedAssets.map((a) => `approved_asset_sha256_mismatch:${a}`),
      );
    }
    const blockingGateViolations = input.publishable === false
      ? publishableGate.violations.filter((v) => v !== "PROVISIONAL_ASSETS_IN_PUBLISHABLE_OUTPUT")
      : publishableGate.violations;
    if (blockingGateViolations.length > 0) {
      qa.passed = false;
      qa.blockingFailures.push(...blockingGateViolations);
    }

    if (!qa.passed) {
      logger.error("production_720p_qa_failed", {
        blockingFailures: qa.blockingFailures,
        worstSilenceEvent: qa.metrics.worstSilenceEvent,
      });
      const failedResult = await recordFailure(
        `QA_BLOCKED: ${qa.blockingFailures.join(", ")}`,
        qa.blockingFailures,
        {
          ...qa.metrics,
          rawFfprobe: undefined,
        },
      );
      return { ...failedResult, qa };
    }

    // =========================================================================
    // STEP 7: Separación inequívoca entre ensayos provisionales (intermedios/)
    // y salidas publicables (maestros/ + finales/) con lectura SHA-256.
    // =========================================================================
    executedSteps.push("storage_upload_and_verify");
    const localSha256 = await sha256File(masterPath);
    const isRehearsalOnly = usedProvisionalStage || input.publishable === false;
    const masterKey = isRehearsalOnly
      ? `intermedios/${input.episodeDate}/v${input.scriptVersion}/ensayo-provisional-master-720p.mp4`
      : `maestros/${input.episodeDate}/v${input.scriptVersion}/master-720p.mp4`;
    const finalKey = isRehearsalOnly
      ? `intermedios/${input.episodeDate}/v${input.scriptVersion}/ensayo-provisional-720p.mp4`
      : `finales/${input.episodeDate}/v${input.scriptVersion}/episode-720p.mp4`;

    await input.store.putFile(masterKey, masterPath, "video/mp4");
    await input.store.putFile(finalKey, masterPath, "video/mp4");
    if (isRehearsalOnly) {
      storageKeys.intermedios.push(masterKey, finalKey);
      storageKeys.maestro = null;
      storageKeys.final = null;
    } else {
      storageKeys.maestro = masterKey;
      storageKeys.final = finalKey;
    }

    const verifiedStorageSha256 = await input.store.getSha256(finalKey);
    if (verifiedStorageSha256 !== localSha256) {
      return recordFailure(
        `STORAGE_SHA256_MISMATCH: local=${localSha256} stored=${verifiedStorageSha256}`,
        ["storage_sha256_mismatch"],
        { localSha256, verifiedStorageSha256, finalKey },
      );
    }

    const fileStats = await stat(masterPath);

    // Record maestro + final in media_assets (final linked as render_jobs.output_asset_id)
    await input.db.from("media_assets").upsert(
      {
        episode_id: input.episodeId,
        asset_type: "master",
        storage_key: masterKey,
        sha256: localSha256,
        duration_seconds: qa.metrics.durationSeconds,
        metadata: {
          role: "maestro",
          scriptVersion: input.scriptVersion,
          renderJobId,
          jobRunId: jobRow.job_run_id,
          sizeBytes: fileStats.size,
        },
      },
      { onConflict: "episode_id,storage_key" },
    );

    const { data: finalAsset, error: assetErr } = await input.db
      .from("media_assets")
      .upsert(
        {
          episode_id: input.episodeId,
          asset_type: "master",
          storage_key: finalKey,
          sha256: verifiedStorageSha256,
          duration_seconds: qa.metrics.durationSeconds,
          metadata: {
            role: "final",
            scriptVersion: input.scriptVersion,
            renderJobId,
            jobRunId: jobRow.job_run_id,
            sizeBytes: fileStats.size,
            verifiedReadbackSha256: verifiedStorageSha256,
          },
        },
        { onConflict: "episode_id,storage_key" },
      )
      .select("id")
      .single();

    if (assetErr || !finalAsset) {
      throw new Error(`FINAL_ASSET_PERSIST_FAILED: ${assetErr?.message ?? "no data"}`);
    }
    const outputAssetId = (finalAsset as { id: string }).id;
    const finishedAt = new Date().toISOString();

    await input.db
      .from("render_jobs")
      .update({
        status: "succeeded",
        output_asset_id: outputAssetId,
        finished_at: finishedAt,
      })
      .eq("id", renderJobId);

    const { data: qaRow, error: qaErr } = await input.db
      .from("qa_results")
      .insert({
        episode_id: input.episodeId,
        render_job_id: renderJobId,
        passed: true,
        blocking_failures: [],
        metrics: {
          durationSeconds: qa.metrics.durationSeconds,
          width: qa.metrics.width,
          height: qa.metrics.height,
          fps: qa.metrics.fps,
          avgFps: qa.metrics.avgFps,
          isConstantFps: qa.metrics.isConstantFps,
          videoCodec: qa.metrics.videoCodec,
          pixelFormat: qa.metrics.pixelFormat,
          audioCodec: qa.metrics.audioCodec,
          audioSampleRate: qa.metrics.audioSampleRate,
          hasSubtitles: qa.metrics.hasSubtitles,
          maxSilenceSeconds: qa.metrics.maxSilenceSeconds,
          loudness: qa.metrics.loudness,
          syncCheck: qa.metrics.syncCheck,
          assetCheck: {
            verified: qa.metrics.assetCheck?.verified,
            checkedCount: qa.metrics.assetCheck?.checkedAssets.length ?? 0,
            missingCount: qa.metrics.assetCheck?.missingAssets.length ?? 0,
            voiceMappingValid: qa.metrics.assetCheck?.voiceMappingValid,
          },
          safeZoneCheck: {
            verified: qa.metrics.safeZoneCheck?.verified,
            passed: qa.metrics.safeZoneCheck?.passed,
            titleSafeMarginPct: qa.metrics.safeZoneCheck?.titleSafeMarginPct,
          },
        },
      })
      .select("id")
      .single();

    if (qaErr || !qaRow) {
      throw new Error(`QA_RESULT_PERSIST_FAILED: ${qaErr?.message ?? "no data"}`);
    }
    const qaResultId = (qaRow as { id: string }).id;

    await input.db
      .from("episodes")
      .update({
        status: "qa_passed",
        master_sha256: verifiedStorageSha256,
        updated_at: finishedAt,
      })
      .eq("id", input.episodeId);

    const estimatedElevenLabsCost = Number(((totalAudioChars / 1000) * 0.18).toFixed(6));

    await input.db
      .from("job_runs")
      .update({ status: "succeeded", error_message: null, finished_at: finishedAt })
      .eq("id", jobRow.job_run_id);

    await input.db
      .from("cost_ledger")
      .update({
        episode_id: input.episodeId,
        input_units: totalAudioChars,
        output_units: Math.round(qa.metrics.durationSeconds),
        estimated_cost: estimatedElevenLabsCost,
        metadata: {
          renderJobId,
          qaResultId,
          outputAssetId,
          scriptVersion: input.scriptVersion,
          masterKey,
          finalKey,
          verifiedStorageSha256,
          reusedSteps,
          executedSteps,
        },
      })
      .eq("id", jobRow.cost_ledger_id);

    await input.db.from("audit_logs").insert({
      request_id: requestId,
      action: "production_720p_succeeded",
      entity_type: "episode",
      entity_id: input.episodeId,
      metadata: {
        renderJobId,
        qaResultId,
        jobRunId: jobRow.job_run_id,
        costLedgerId: jobRow.cost_ledger_id,
        scriptVersion: input.scriptVersion,
        masterKey,
        finalKey,
        sha256: verifiedStorageSha256,
        reusedSteps,
        executedSteps,
        elapsedMs: Date.now() - startedMs,
      },
    });

    const masterAssemblyDeps = {
      scriptVersion: input.scriptVersion,
      segmentFiles: segFiles,
      segmentDependencies: segmentDepHashes,
      episodeSrtSha256: await sha256File(srtPath),
      usedProvisionalAssets: usedProvisionalStage,
      isRehearsalOnly,
    };
    checkpoints.steps.master_assembly = {
      step: "master_assembly",
      completedAt: finishedAt,
      files: { [masterPath]: localSha256 },
      dependenciesHash: computeDependencyHash(masterAssemblyDeps),
      dependencies: masterAssemblyDeps,
    };
    await saveCheckpoints(checkpointPath, checkpoints);

    return {
      ok: true,
      episodeId: input.episodeId,
      episodeDate: input.episodeDate,
      scriptVersion: input.scriptVersion,
      jobRunId: jobRow.job_run_id,
      costLedgerId: jobRow.cost_ledger_id,
      renderJobId,
      qaResultId,
      masterPath,
      audioMasterPath,
      srtPath,
      srtCueCount: episodeSrtInfo.cueCount,
      masterSha256: localSha256,
      verifiedStorageSha256,
      storageKeys,
      qa,
      reusedSteps,
      executedSteps,
      failureReason: null,
      elapsedMs: Date.now() - startedMs,
    };
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : String(error);
    return recordFailure(message, ["production_exception"], { error: message });
  }
}
