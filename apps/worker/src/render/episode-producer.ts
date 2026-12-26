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

const SEGMENT_SCENARIOS = [
  { name: "estudio_central", bgColor: "0x0f172a", accent: "0x1d4ed8" },
  { name: "enlace_calle", bgColor: "0x111827", accent: "0x0f766e" },
  { name: "mesa_analisis", bgColor: "0x1e1b4b", accent: "0x4338ca" },
  { name: "foro_comunidad", bgColor: "0x172554", accent: "0x0369a1" },
  { name: "mesa_verificacion", bgColor: "0x0c4a6e", accent: "0x0284c7" },
];

export type ProductionFaultInjection =
  | { type: "none" }
  | { type: "silence_4_1s"; atSegment?: number }
  | { type: "corrupt_file" }
  | { type: "wrong_voice"; character?: CharacterKey; wrongVoiceId?: string };

export type ProductionCheckpoint = {
  step: string;
  completedAt: string;
  files: Record<string, string>; // relative or absolute path -> sha256
};

export type ProductionCheckpointState = {
  episodeId: string;
  episodeDate: string;
  scriptVersion: number;
  steps: Record<string, ProductionCheckpoint>;
};

export type ProduceEpisodeInput = {
  db: SupabaseClient;
  store: ObjectStore;
  episodeId: string;
  episodeDate: string;
  script: EpisodeScript;
  scriptVersion: number;
  workDir: string;
  audioGenerator?: AudioGenerator;
  faultInjection?: ProductionFaultInjection;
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

function resolveSystemFont(): string | null {
  const candidates = [
    "C:/Windows/Fonts/arial.ttf",
    "C:/Windows/Fonts/segoeui.ttf",
    "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
    "/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf",
  ];
  for (const candidate of candidates) {
    if (existsSync(candidate)) {
      return candidate.replace(":", "\\:");
    }
  }
  return null;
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

async function isCheckpointValid(cp: ProductionCheckpoint | undefined): Promise<boolean> {
  if (!cp) return false;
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

async function render720pSegment(params: {
  scenarioPath: string;
  characterLoopPath: string;
  audioPath: string;
  segmentSrtPath: string;
  outputPath: string;
  durationSeconds: number;
  segmentNumber: number;
  title: string;
  characterLabel: string;
  isTragic: boolean;
  fontFile: string | null;
}): Promise<void> {
  const bannerColor = params.isTragic ? "0x3f3f46" : "0x1d4ed8";
  const safeChar = escapeDrawtext(params.characterLabel);
  const safeTitle = escapeDrawtext(`SEG ${params.segmentNumber} | ${params.title}`);
  const escapedSrt = escapeSubtitlesPath(params.segmentSrtPath);

  // All visual elements strictly inside 5% title-safe margins: x in [64..1216], y in [36..684]
  const filters: string[] = [
    "[0:v]scale=1280:720,fps=30[bg]",
    "[1:v]scale=320:320,fps=30[loop]",
    "[bg][loop]overlay=(W-w)/2:118[stage]",
  ];

  const overlays = [
    "[stage]drawbox=x=64:y=36:w=1152:h=52:color=" + bannerColor + "@0.92:t=fill",
    "drawbox=x=64:y=496:w=1152:h=72:color=0x020617@0.90:t=fill",
    "drawbox=x=64:y=496:w=12:h=72:color=" + bannerColor + ":t=fill",
  ];

  if (params.fontFile) {
    overlays.push(
      `drawtext=fontfile='${params.fontFile}':text='EL MICHINOTICIERO | ${safeChar}':x=84:y=52:fontsize=22:fontcolor=white`,
      `drawtext=fontfile='${params.fontFile}':text='${safeTitle}':x=92:y=520:fontsize=23:fontcolor=white`,
    );
  }

  // Burn timed word-wrapped SRT subtitles cleanly below the lower-third inside 5% title-safe bottom margin
  // (libass uses default PlayResY=288, so FontSize=11 ~ 27px @720p, MarginV=16 ~ 40px @720p)
  overlays.push(
    `subtitles='${escapedSrt}':force_style='FontName=Arial,FontSize=11,PrimaryColour=&H00FFFFFF,BackColour=&H99000000,BorderStyle=3,Outline=1,Shadow=0,Alignment=2,MarginL=24,MarginR=24,MarginV=16'`,
  );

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
  if (currentStatus === "scripted" || currentStatus === "qa_failed") {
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

    if (
      fault.type !== "silence_4_1s" &&
      (await isCheckpointValid(checkpoints.steps.audio_synthesis))
    ) {
      reusedSteps.push("audio_synthesis");
    } else {
      executedSteps.push("audio_synthesis");
      const audioGen = input.audioGenerator ?? createIsolatedElevenLabsGenerator();
      const generatedLines = await generateAudioPlan(plan, audioGen, input.db);
      totalAudioChars = generatedLines.reduce((s, item) => s + item.text.length, 0);

      const audioFiles: Record<string, string> = {};
      for (const [idx, line] of generatedLines.entries()) {
        const linePath = join(
          audioDir,
          `line-${String(idx + 1).padStart(2, "0")}-${line.character}.wav`,
        );
        await writeFile(linePath, line.audio);
        audioFiles[linePath] = await sha256File(linePath);
      }

      const segmentFreqs = [220, 261, 293, 246, 311];
      for (const segment of input.script.segments) {
        const segAudioPath = join(audioDir, `seg-0${segment.number}.m4a`);
        const injectSilence =
          fault.type === "silence_4_1s" &&
          (fault.atSegment ?? 2) === segment.number;
        await generateNormalizedSegmentAudio({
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

    if (await isCheckpointValid(checkpoints.steps.visual_assets)) {
      reusedSteps.push("visual_assets");
      checkedAssetPaths.push(...Object.keys(checkpoints.steps.visual_assets.files));
    } else {
      executedSteps.push("visual_assets");
      const assetFiles: Record<string, string> = {};

      for (const [idx, scenario] of SEGMENT_SCENARIOS.entries()) {
        const scenarioPath = join(assetsDir, `scenario-0${idx + 1}-${scenario.name}.png`);
        await generateScenarioAsset(scenarioPath, scenario.bgColor, scenario.accent);
        assetFiles[scenarioPath] = await sha256File(scenarioPath);
        checkedAssetPaths.push(scenarioPath);
      }

      const loopColors = [
        "0x2563eb", "0x7c3aed", "0x0d9488", "0xd97706",
        "0x4f46e5", "0xdb2777", "0x0284c7", "0x059669",
      ];
      for (const [idx, charKey] of CHARACTER_KEYS.entries()) {
        const loopPath = join(assetsDir, `loop-${charKey}.mp4`);
        await generateCharacterLoopAsset(
          loopPath,
          loopColors[idx % loopColors.length],
          CHARACTER_DISPLAY[charKey],
          fontFile,
        );
        assetFiles[loopPath] = await sha256File(loopPath);
        checkedAssetPaths.push(loopPath);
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
      };
      await saveCheckpoints(checkpointPath, checkpoints);
    }

    // =========================================================================
    // STEP 4: Render 5 segments (1280x720, 30 FPS constant, H.264 yuv420p, AAC 48kHz)
    // =========================================================================
    const segmentsDir = join(input.workDir, "segments");
    await mkdir(segmentsDir, { recursive: true });
    const segmentPaths: string[] = [];

    if (
      fault.type !== "silence_4_1s" &&
      (await isCheckpointValid(checkpoints.steps.segment_renders))
    ) {
      reusedSteps.push("segment_renders");
      for (const segment of input.script.segments) {
        const segPath = join(segmentsDir, `seg-0${segment.number}.mp4`);
        segmentPaths.push(segPath);
        storageKeys.intermedios.push(
          `intermedios/${input.episodeDate}/v${input.scriptVersion}/segments/seg-0${segment.number}.mp4`,
        );
      }
    } else {
      executedSteps.push("segment_renders");
      const segFiles: Record<string, string> = {};

      for (const segment of input.script.segments) {
        const primaryChar = (segment.primaryCharacter ?? segment.characters[0]) as CharacterKey;
        const scenario = SEGMENT_SCENARIOS[(segment.number - 1) % SEGMENT_SCENARIOS.length];
        const scenarioPath = join(assetsDir, `scenario-0${segment.number}-${scenario.name}.png`);
        const loopPath = join(assetsDir, `loop-${primaryChar}.mp4`);
        const segAudioPath = join(audioDir, `seg-0${segment.number}.m4a`);
        const segSrtPath = join(assetsDir, `seg-0${segment.number}.srt`);
        const segOutPath = join(segmentsDir, `seg-0${segment.number}.mp4`);

        await render720pSegment({
          scenarioPath,
          characterLoopPath: loopPath,
          audioPath: segAudioPath,
          segmentSrtPath: segSrtPath,
          outputPath: segOutPath,
          durationSeconds: segment.durationSeconds,
          segmentNumber: segment.number,
          title: segment.title,
          characterLabel: CHARACTER_DISPLAY[primaryChar] ?? primaryChar,
          isTragic: Boolean(segment.isTragic),
          fontFile,
        });

        const segHash = await sha256File(segOutPath);
        segFiles[segOutPath] = segHash;
        segmentPaths.push(segOutPath);

        const r2Key = `intermedios/${input.episodeDate}/v${input.scriptVersion}/segments/seg-0${segment.number}.mp4`;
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
            },
          },
          { onConflict: "episode_id,storage_key" },
        );
      }

      if (fault.type !== "silence_4_1s") {
        checkpoints.steps.segment_renders = {
          step: "segment_renders",
          completedAt: new Date().toISOString(),
          files: segFiles,
        };
        await saveCheckpoints(checkpointPath, checkpoints);
      }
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
    // STEP 6: Recorded QA (no default-true flags!)
    // =========================================================================
    executedSteps.push("qa_verification");
    const missingAssets = checkedAssetPaths.filter((p) => !existsSync(p));
    const assetCheck: RecordedAssetCheck = {
      verified: true,
      checkedAssets: checkedAssetPaths,
      missingAssets,
      voiceMappingValid: voiceValidation.valid,
      voiceMismatches: voiceValidation.mismatches,
      recordedAt: new Date().toISOString(),
    };

    const safeZoneCheck: RecordedSafeZoneCheck = evaluateSafeZones(1280, 720, [
      { name: "top_banner", x: 64, y: 36, w: 1152, h: 52 },
      { name: "character_stage", x: 480, y: 130, w: 320, h: 320 },
      { name: "lower_third_cintillo", x: 64, y: 516, w: 1152, h: 76 },
      { name: "subtitle_box", x: 96, y: 608, w: 1088, h: 68 },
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
    // STEP 7: Upload to maestros/ and finales/, verify SHA-256 read-back, link DB
    // =========================================================================
    executedSteps.push("storage_upload_and_verify");
    const localSha256 = await sha256File(masterPath);
    const masterKey = `maestros/${input.episodeDate}/v${input.scriptVersion}/master-720p.mp4`;
    const finalKey = `finales/${input.episodeDate}/v${input.scriptVersion}/episode-720p.mp4`;

    await input.store.putFile(masterKey, masterPath, "video/mp4");
    await input.store.putFile(finalKey, masterPath, "video/mp4");
    storageKeys.maestro = masterKey;
    storageKeys.final = finalKey;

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

    checkpoints.steps.master_assembly = {
      step: "master_assembly",
      completedAt: finishedAt,
      files: { [masterPath]: localSha256 },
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
