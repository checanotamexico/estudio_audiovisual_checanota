import type { SupabaseClient } from "@supabase/supabase-js";
import {
  getOperationalDateCST,
  type EpisodeDbStatus,
} from "@/lib/supabase/panel";

export type PipelineLineStatus =
  | "Sin ciclo"
  | "En cola"
  | "Renderizando"
  | "QA bloqueado"
  | "Ensamblado";

export type QaCheckStatus = "pass" | "fail" | "pending";

export interface QaBlockerItem {
  id: string;
  code: string;
  capsuleNumber: number | null;
  capsuleLabel: string;
  segmentId: string | null;
  cause: string;
  detectedMetric: string | null;
  recommendedAction: string;
  timestampSeconds: number | null;
  checkedAt: string | null;
}

export interface QaChecksBreakdown {
  audioTts: QaCheckStatus;
  lipSyncVideo: QaCheckStatus;
  silences: QaCheckStatus;
  formatAspect: QaCheckStatus;
}

export interface StudioMediaAsset {
  id: string;
  assetType: "audio" | "character" | "background" | "graphic" | "master";
  storageKey: string;
  sha256: string;
  durationSeconds: number | null;
  previewUrl: string | null;
  createdAt: string;
}

export interface StudioCapsuleItem {
  slotKey: string;
  kind: "intro" | "segment" | "outro" | "master";
  segmentNumber: number | null;
  segmentId: string | null;
  label: string;
  title: string;
  character: string | null;
  expectedDurationSeconds: number | null;
  actualDurationSeconds: number | null;
  qaStatus: "qa_approved" | "qa_blocked" | "rendering" | "pending";
  checks: QaChecksBreakdown;
  blockers: QaBlockerItem[];
  mediaAsset: StudioMediaAsset | null;
}

export interface RenderJobLogRow {
  id: string;
  panelVersion: string | null;
  resolution: string;
  status: "queued" | "processing" | "succeeded" | "failed";
  errorMessage: string | null;
  createdAt: string;
  finishedAt: string | null;
  durationSeconds: number | null;
  jobType: string;
  attempt: number;
}

export interface EstudioEpisodeContext {
  id: string;
  episodeDate: string;
  title: string | null;
  status: EpisodeDbStatus;
  panelVersion: string;
  panelRevision: number;
  masterSha256: string | null;
  hasActiveSignature: boolean;
  isPublished: boolean;
}

export interface EstudioSnapshot {
  operationalDate: string;
  fetchedAt: string;
  episode: EstudioEpisodeContext | null;
  pipelineStatus: PipelineLineStatus;
  capsulesApprovedCount: number;
  capsulesTotalCount: number;
  renderCostUsd: number;
  blockers: QaBlockerItem[];
  capsules: StudioCapsuleItem[];
  masterItem: StudioCapsuleItem | null;
  renderJobs: RenderJobLogRow[];
}

export type SpotCorrectionType =
  | "regenerate_tts"
  | "trim_silence"
  | "rerender_frame"
  | "fix_lipsync"
  | "adjust_mix";

export const SPOT_CORRECTION_OPTIONS: {
  value: SpotCorrectionType;
  label: string;
}[] = [
  { value: "regenerate_tts", label: "Regenerar audio TTS" },
  { value: "trim_silence", label: "Ajustar corte de silencio" },
  { value: "rerender_frame", label: "Re-renderizar cuadro / escena" },
  { value: "fix_lipsync", label: "Corregir sincronización labial" },
  { value: "adjust_mix", label: "Ajustar mezcla / volumen LUFS" },
];

// ---------------------------------------------------------------------------
// Formatting & Parsing Helpers
// ---------------------------------------------------------------------------

export function formatSecondsMMSS(seconds: number | null | undefined): string {
  if (seconds === null || seconds === undefined || !Number.isFinite(seconds)) {
    return "--:--";
  }
  const safe = Math.max(0, Math.round(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function formatUsdShort(amount: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 4,
  }).format(amount);
}

function getRecommendedAction(code: string): string {
  const lower = code.toLowerCase();
  if (lower.includes("silence")) {
    return "Ejecutar corrección puntual en el rango de silencio y revalidar QA.";
  }
  if (lower.includes("lipsync") || lower.includes("lip_sync") || lower.includes("sync")) {
    return "Aplicar corrección de sincronización labial o regenerar la cápsula afectada.";
  }
  if (lower.includes("lufs") || lower.includes("audio") || lower.includes("tts")) {
    return "Regenerar pista TTS / normalizar audio y re-ensamblar.";
  }
  if (lower.includes("duration") || lower.includes("format") || lower.includes("ffmpeg")) {
    return "Re-renderizar la cápsula con los parámetros de formato verificados.";
  }
  return "Ejecutar corrección puntual o regenerar la cápsula afectada.";
}

function parseQaBlockers(
  rawFailures: unknown,
  metrics: Record<string, unknown>,
  checkedAt: string | null,
  segmentIdByNumber: Map<number, string>,
): QaBlockerItem[] {
  if (!Array.isArray(rawFailures)) return [];

  return rawFailures.map((item, idx) => {
    if (typeof item === "string") {
      const cause =
        item === "silence_over_3_seconds"
          ? "Silencio detectado superior a 3.0 segundos en pista de audio"
          : item;
      return {
        id: `qa-blocker-${idx}`,
        code: item,
        capsuleNumber: null,
        capsuleLabel: "Video Master",
        segmentId: null,
        cause,
        detectedMetric:
          typeof metrics.max_silence_seconds === "number"
            ? `${metrics.max_silence_seconds}s de silencio`
            : null,
        recommendedAction: getRecommendedAction(item),
        timestampSeconds: null,
        checkedAt,
      };
    }

    if (item && typeof item === "object") {
      const obj = item as Record<string, unknown>;
      const code = String(obj.code ?? obj.check ?? obj.rule ?? `QA_${idx + 1}`);
      const rawCap =
        obj.segment_number ?? obj.capsule_number ?? obj.capsuleId ?? obj.segment;
      const capsuleNumber =
        typeof rawCap === "number" && Number.isFinite(rawCap) ? rawCap : null;
      const rawTime =
        obj.startSeconds ??
        obj.start_seconds ??
        obj.second ??
        obj.affected_second ??
        obj.atSeconds;
      const timestampSeconds =
        typeof rawTime === "number" && Number.isFinite(rawTime) ? rawTime : null;

      const cause = String(
        obj.message ??
          obj.reason ??
          obj.description ??
          obj.detail ??
          (code === "silence_over_3_seconds"
            ? "Silencio detectado superior a 3.0 segundos en pista de audio"
            : `Incidencia técnica detectada (${code})`),
      );

      const detectedMetric =
        typeof obj.metric === "string"
          ? obj.metric
          : typeof obj.measured === "string" || typeof obj.measured === "number"
            ? String(obj.measured)
            : timestampSeconds !== null
              ? `En ${formatSecondsMMSS(timestampSeconds)}`
              : null;

      const recommendedAction =
        typeof obj.nextAction === "string" && obj.nextAction.trim()
          ? obj.nextAction.trim()
          : typeof obj.recommended_action === "string" &&
              obj.recommended_action.trim()
            ? obj.recommended_action.trim()
            : getRecommendedAction(code);

      return {
        id: `qa-blocker-${idx}-${code}`,
        code,
        capsuleNumber,
        capsuleLabel:
          capsuleNumber !== null ? `Segmento ${capsuleNumber}` : "Video Master",
        segmentId:
          capsuleNumber !== null
            ? (segmentIdByNumber.get(capsuleNumber) ?? null)
            : null,
        cause,
        detectedMetric,
        recommendedAction,
        timestampSeconds,
        checkedAt,
      };
    }

    return {
      id: `qa-blocker-${idx}`,
      code: `QA_${idx + 1}`,
      capsuleNumber: null,
      capsuleLabel: "Video Master",
      segmentId: null,
      cause: "Fallo bloqueante reportado por el validador QA.",
      detectedMetric: null,
      recommendedAction: "Revisar logs de render y regenerar la cápsula.",
      timestampSeconds: null,
      checkedAt,
    };
  });
}

function deriveChecksBreakdown(
  qaExists: boolean,
  capsuleBlockers: QaBlockerItem[],
  hasGlobalBlocker: boolean,
): QaChecksBreakdown {
  if (!qaExists) {
    return {
      audioTts: "pending",
      lipSyncVideo: "pending",
      silences: "pending",
      formatAspect: "pending",
    };
  }

  const codes = capsuleBlockers.map((b) => `${b.code} ${b.cause}`.toLowerCase());
  const audioFail = codes.some(
    (c) => c.includes("audio") || c.includes("tts") || c.includes("lufs"),
  );
  const lipSyncFail = codes.some(
    (c) => c.includes("lip") || c.includes("sync") || c.includes("video"),
  );
  const silenceFail = codes.some(
    (c) => c.includes("silence") || c.includes("silencio"),
  );
  const formatFail = codes.some(
    (c) =>
      c.includes("format") ||
      c.includes("aspect") ||
      c.includes("resolution") ||
      c.includes("ffmpeg") ||
      c.includes("duration"),
  );

  return {
    audioTts: audioFail ? "fail" : "pass",
    lipSyncVideo: lipSyncFail ? "fail" : "pass",
    silences: silenceFail ? "fail" : "pass",
    formatAspect:
      formatFail || (hasGlobalBlocker && !audioFail && !lipSyncFail && !silenceFail)
        ? "fail"
        : "pass",
  };
}

function resolveDirectMediaUrl(storageKey: string): string | null {
  if (/^https?:\/\//i.test(storageKey)) return storageKey;
  return null;
}

// ---------------------------------------------------------------------------
// Supabase Read Query (Server & Browser compatible)
// ---------------------------------------------------------------------------

export async function fetchEstudioSnapshot(
  supabase: SupabaseClient,
  operationalDate: string = getOperationalDateCST(),
): Promise<EstudioSnapshot> {
  const fetchedAt = new Date().toISOString();

  const { data: epRow, error: epError } = await supabase
    .from("episodes")
    .select(
      "id, episode_date, title, status, panel_version, panel_revision, master_sha256",
    )
    .eq("episode_date", operationalDate)
    .maybeSingle();

  if (epError) {
    throw new Error(`No se pudo consultar el episodio: ${epError.message}`);
  }

  if (!epRow) {
    return {
      operationalDate,
      fetchedAt,
      episode: null,
      pipelineStatus: "Sin ciclo",
      capsulesApprovedCount: 0,
      capsulesTotalCount: 0,
      renderCostUsd: 0,
      blockers: [],
      capsules: [],
      masterItem: null,
      renderJobs: [],
    };
  }

  const [
    scriptRes,
    segmentsRes,
    renderJobsRes,
    assetsRes,
    qaRes,
    costsRes,
    sigRes,
  ] = await Promise.all([
    supabase
      .from("episode_scripts")
      .select("id, content")
      .eq("episode_id", epRow.id)
      .eq("is_current", true)
      .maybeSingle(),
    supabase
      .from("script_segments")
      .select(
        "id, script_id, segment_number, title, primary_character, duration_seconds",
      )
      .eq("episode_id", epRow.id)
      .order("segment_number", { ascending: true }),
    supabase
      .from("render_jobs")
      .select(
        "id, job_run_id, resolution, status, output_asset_id, error_message, created_at, finished_at, panel_version",
      )
      .eq("episode_id", epRow.id)
      .order("created_at", { ascending: false })
      .limit(30),
    supabase
      .from("media_assets")
      .select(
        "id, asset_type, storage_key, sha256, duration_seconds, metadata, created_at",
      )
      .eq("episode_id", epRow.id)
      .order("created_at", { ascending: false }),
    supabase
      .from("qa_results")
      .select("id, render_job_id, passed, blocking_failures, metrics, created_at")
      .eq("episode_id", epRow.id)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase
      .from("cost_ledger")
      .select("provider, operation, estimated_cost")
      .eq("episode_id", epRow.id),
    supabase
      .from("publication_signatures")
      .select("id")
      .eq("episode_id", epRow.id)
      .maybeSingle(),
  ]);

  const activeScript = scriptRes.data;
  const segments = (segmentsRes.data ?? []).filter((s) =>
    activeScript ? s.script_id === activeScript.id : true,
  );
  const rawRenderJobs = renderJobsRes.data ?? [];
  const rawAssets = assetsRes.data ?? [];
  const latestQa = qaRes.data;
  const costRows = costsRes.data ?? [];

  // Resolve job_runs details for render_jobs
  const jobRunIds = rawRenderJobs
    .map((r) => r.job_run_id)
    .filter((id): id is string => Boolean(id));
  const jobRunMap = new Map<string, { job_type: string; attempt: number }>();
  if (jobRunIds.length > 0) {
    const { data: runRows } = await supabase
      .from("job_runs")
      .select("id, job_type, attempt")
      .in("id", Array.from(new Set(jobRunIds)));
    for (const row of runRows ?? []) {
      jobRunMap.set(row.id, {
        job_type: row.job_type,
        attempt: row.attempt,
      });
    }
  }

  const renderJobs: RenderJobLogRow[] = rawRenderJobs.map((job) => {
    const runMeta = job.job_run_id ? jobRunMap.get(job.job_run_id) : undefined;
    const durationSeconds =
      job.finished_at && job.created_at
        ? Math.max(
            0,
            Math.round(
              (new Date(job.finished_at).getTime() -
                new Date(job.created_at).getTime()) /
                1000,
            ),
          )
        : null;

    return {
      id: job.id,
      panelVersion: job.panel_version ?? null,
      resolution: job.resolution,
      status: job.status as RenderJobLogRow["status"],
      errorMessage: job.error_message ?? null,
      createdAt: job.created_at,
      finishedAt: job.finished_at ?? null,
      durationSeconds,
      jobType: runMeta?.job_type ?? "render_master",
      attempt: runMeta?.attempt ?? 1,
    };
  });

  // Render cost aggregation
  const renderCostUsd = costRows.reduce((sum, row) => {
    const provider = String(row.provider ?? "").toLowerCase();
    const op = String(row.operation ?? "").toLowerCase();
    if (
      provider.includes("render") ||
      provider.includes("ffmpeg") ||
      provider.includes("eleven") ||
      provider.includes("modal") ||
      provider.includes("runpod") ||
      op.includes("render") ||
      op.includes("tts") ||
      op.includes("audio") ||
      op.includes("video")
    ) {
      return sum + Number(row.estimated_cost ?? 0);
    }
    return sum;
  }, 0);

  const segmentIdByNumber = new Map<number, string>();
  for (const s of segments) {
    segmentIdByNumber.set(s.segment_number, s.id);
  }

  const qaMetrics = ((latestQa?.metrics ?? {}) as Record<string, unknown>);
  const blockers = parseQaBlockers(
    latestQa?.blocking_failures,
    qaMetrics,
    latestQa?.created_at ?? null,
    segmentIdByNumber,
  );
  const qaExists = Boolean(latestQa?.id);
  const qaPassed = Boolean(latestQa?.passed) && blockers.length === 0;

  const latestJob = renderJobs[0] ?? null;
  const isRendering =
    epRow.status === "rendering" || latestJob?.status === "processing";
  const isQueued = latestJob?.status === "queued";

  const pipelineStatus: PipelineLineStatus =
    epRow.status === "qa_failed" || (qaExists && !qaPassed)
      ? "QA bloqueado"
      : isRendering
        ? "Renderizando"
        : isQueued
          ? "En cola"
          : epRow.master_sha256 ||
              qaPassed ||
              ["qa_passed", "pending_approval", "approved", "published"].includes(
                epRow.status,
              )
            ? "Ensamblado"
            : "En cola";

  // Match media assets by segment metadata or asset_type
  const findAssetForSegment = (segNumber: number): StudioMediaAsset | null => {
    const found = rawAssets.find((a) => {
      if (a.asset_type === "master") return false;
      const meta = (a.metadata ?? {}) as Record<string, unknown>;
      return (
        meta.segment_number === segNumber ||
        meta.capsule_number === segNumber ||
        a.storage_key.includes(`segment_${segNumber}`) ||
        a.storage_key.includes(`seg_${segNumber}`) ||
        a.storage_key.includes(`capsula_${segNumber}`)
      );
    });
    if (!found) return null;
    return {
      id: found.id,
      assetType: found.asset_type as StudioMediaAsset["assetType"],
      storageKey: found.storage_key,
      sha256: found.sha256,
      durationSeconds:
        found.duration_seconds !== null ? Number(found.duration_seconds) : null,
      previewUrl: resolveDirectMediaUrl(found.storage_key),
      createdAt: found.created_at,
    };
  };

  const masterRow = rawAssets.find((a) => a.asset_type === "master") ?? null;
  const masterAsset: StudioMediaAsset | null = masterRow
    ? {
        id: masterRow.id,
        assetType: "master",
        storageKey: masterRow.storage_key,
        sha256: masterRow.sha256,
        durationSeconds:
          masterRow.duration_seconds !== null
            ? Number(masterRow.duration_seconds)
            : null,
        previewUrl: resolveDirectMediaUrl(masterRow.storage_key),
        createdAt: masterRow.created_at,
      }
    : null;

  const contentObj = ((activeScript?.content ?? {}) as Record<string, unknown>);
  const introRaw = (contentObj.intro ?? null) as Record<string, unknown> | null;
  const outroRaw = (contentObj.outro ?? null) as Record<string, unknown> | null;

  const globalBlockers = blockers.filter((b) => b.capsuleNumber === null);

  const buildCapsuleStatus = (
    capBlockers: QaBlockerItem[],
  ): StudioCapsuleItem["qaStatus"] => {
    if (capBlockers.length > 0) return "qa_blocked";
    if (qaExists) {
      if (qaPassed) return "qa_approved";
      if (globalBlockers.length === 0) return "qa_approved";
      return "qa_blocked";
    }
    if (isRendering) return "rendering";
    return "pending";
  };

  const capsules: StudioCapsuleItem[] = [];

  if (introRaw || segments.length > 0) {
    capsules.push({
      slotKey: "intro",
      kind: "intro",
      segmentNumber: null,
      segmentId: null,
      label: "Intro",
      title:
        typeof introRaw?.title === "string" && introRaw.title.trim()
          ? introRaw.title
          : "Apertura y titulares del día",
      character:
        typeof introRaw?.primary_character === "string"
          ? introRaw.primary_character
          : "anchor_01",
      expectedDurationSeconds:
        typeof introRaw?.duration_seconds === "number"
          ? introRaw.duration_seconds
          : 35,
      actualDurationSeconds: null,
      qaStatus: buildCapsuleStatus([]),
      checks: deriveChecksBreakdown(qaExists, [], globalBlockers.length > 0),
      blockers: [],
      mediaAsset: null,
    });
  }

  for (const seg of segments) {
    const capBlockers = blockers.filter(
      (b) => b.capsuleNumber === seg.segment_number,
    );
    const asset = findAssetForSegment(seg.segment_number);

    capsules.push({
      slotKey: `segment_${seg.segment_number}`,
      kind: "segment",
      segmentNumber: seg.segment_number,
      segmentId: seg.id,
      label: `Segmento ${seg.segment_number}`,
      title: seg.title,
      character: seg.primary_character,
      expectedDurationSeconds: seg.duration_seconds,
      actualDurationSeconds: asset?.durationSeconds ?? null,
      qaStatus: buildCapsuleStatus(capBlockers),
      checks: deriveChecksBreakdown(
        qaExists,
        capBlockers,
        globalBlockers.length > 0,
      ),
      blockers: capBlockers,
      mediaAsset: asset,
    });
  }

  if (outroRaw || segments.length > 0) {
    capsules.push({
      slotKey: "outro",
      kind: "outro",
      segmentNumber: null,
      segmentId: null,
      label: "Cierre",
      title:
        typeof outroRaw?.title === "string" && outroRaw.title.trim()
          ? outroRaw.title
          : "Despedida y cierre de emisión",
      character:
        typeof outroRaw?.primary_character === "string"
          ? outroRaw.primary_character
          : "anchor_01",
      expectedDurationSeconds:
        typeof outroRaw?.duration_seconds === "number"
          ? outroRaw.duration_seconds
          : 30,
      actualDurationSeconds: null,
      qaStatus: buildCapsuleStatus([]),
      checks: deriveChecksBreakdown(qaExists, [], globalBlockers.length > 0),
      blockers: [],
      mediaAsset: null,
    });
  }

  const masterItem: StudioCapsuleItem = {
    slotKey: "master",
    kind: "master",
    segmentNumber: null,
    segmentId: null,
    label: `Video Master · v${epRow.panel_revision}`,
    title: epRow.title?.trim() || `Ensamblaje final · ${epRow.episode_date}`,
    character: null,
    expectedDurationSeconds: 900,
    actualDurationSeconds: masterAsset?.durationSeconds ?? null,
    qaStatus:
      blockers.length > 0
        ? "qa_blocked"
        : qaPassed
          ? "qa_approved"
          : isRendering
            ? "rendering"
            : "pending",
    checks: deriveChecksBreakdown(qaExists, blockers, globalBlockers.length > 0),
    blockers,
    mediaAsset: masterAsset,
  };

  const capsulesApprovedCount = capsules.filter(
    (c) => c.qaStatus === "qa_approved",
  ).length;

  return {
    operationalDate,
    fetchedAt,
    episode: {
      id: epRow.id,
      episodeDate: epRow.episode_date,
      title: epRow.title ?? null,
      status: epRow.status as EpisodeDbStatus,
      panelVersion: epRow.panel_version,
      panelRevision: epRow.panel_revision ?? 1,
      masterSha256: epRow.master_sha256 ?? masterAsset?.sha256 ?? null,
      hasActiveSignature: Boolean(sigRes.data?.id),
      isPublished: epRow.status === "published",
    },
    pipelineStatus,
    capsulesApprovedCount,
    capsulesTotalCount: capsules.length,
    renderCostUsd,
    blockers,
    capsules,
    masterItem,
    renderJobs,
  };
}

// ---------------------------------------------------------------------------
// Typed Mutation Helpers (via authenticated server route /api/estudio)
// ---------------------------------------------------------------------------

export type EstudioMutationPayload =
  | {
      action: "spot_correction";
      episodeId: string;
      segmentId?: string | null;
      capsuleLabel: string;
      timestampSeconds: number;
      correctionType: SpotCorrectionType;
      instructions: string;
    }
  | {
      action: "regenerate_capsule";
      episodeId: string;
      segmentId?: string | null;
      capsuleLabel: string;
      reason: string;
    }
  | {
      action: "regenerate_episode";
      episodeId: string;
      reason: string;
    };

export interface EstudioMutationResult {
  ok: boolean;
  message: string;
  revision?: number;
}

export async function mutateEstudio(
  payload: EstudioMutationPayload,
): Promise<EstudioMutationResult> {
  const response = await fetch("/api/estudio", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });

  const body = (await response.json().catch(() => ({}))) as {
    message?: string;
    error?: string;
    revision?: number;
  };

  if (!response.ok) {
    throw new Error(
      body.error || body.message || "No se pudo encolar la intervención en Estudio.",
    );
  }

  return {
    ok: true,
    message: body.message || "Intervención registrada correctamente.",
    revision: body.revision,
  };
}
