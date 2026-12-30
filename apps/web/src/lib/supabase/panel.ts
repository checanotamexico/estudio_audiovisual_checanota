import type { SupabaseClient } from "@supabase/supabase-js";
import {
  DEFAULT_OPERATIONAL_SCHEDULE,
  fetchOperationalSchedule,
  formatTime12hCST,
  timeToMinutes,
  type OperationalScheduleConfig,
} from "@/lib/supabase/schedule";
import { fetchOperationalLimitsRecord } from "@/lib/supabase/providers-limits";

export const OPERATIONAL_TIMEZONE = "America/Mexico_City";
export const DEFAULT_EPISODE_BUDGET_USD = Number(
  process.env.NEXT_PUBLIC_EPISODE_BUDGET_USD || "15",
);

// ---------------------------------------------------------------------------
// Strict database row types aligned with public schema
// ---------------------------------------------------------------------------

export type EpisodeDbStatus =
  | "draft"
  | "researching"
  | "scripted"
  | "rendering"
  | "qa_failed"
  | "qa_passed"
  | "pending_approval"
  | "approved"
  | "held"
  | "published";

export type EditorialSelectionMode = "pending" | "human" | "auto_absence";

export interface EpisodeRow {
  id: string;
  episode_date: string;
  status: EpisodeDbStatus;
  title: string | null;
  master_sha256: string | null;
  created_at: string;
  updated_at: string;
  editorial_selection_mode: EditorialSelectionMode;
  editorial_hold: boolean;
  editorial_hold_reason: string | null;
  editorial_cutoff_at: string | null;
  editorial_selected_by: string | null;
  editorial_selected_at: string | null;
  panel_version: string;
  panel_revision: number;
}

export interface EpisodeVersionInfo {
  versionId: string;
  revision: number;
  versionHash: string | null;
  renderJobId: string | null;
  renderStatus: "queued" | "processing" | "succeeded" | "failed" | null;
  renderCreatedAt: string | null;
  renderFinishedAt: string | null;
  renderError: string | null;
  storageKey: string | null;
  durationSeconds: number | null;
}

export interface CapsuleRow {
  id: string;
  segmentNumber: number;
  title: string;
  primaryCharacter: string;
  durationSeconds: number;
  tone: string;
  qaStatus: "qa_approved" | "qa_blocked" | "pending";
  qaReason: string | null;
}

export interface QaBlockingFailure {
  code: string;
  message: string;
  capsuleNumber: number | null;
  timestampSeconds: number | null;
}

export interface QaSummary {
  id: string | null;
  passed: boolean;
  blockingFailures: QaBlockingFailure[];
  checkedAt: string | null;
}

export interface ApprovalSummary {
  latestDecision: "approved" | "rejected" | null;
  approvedAt: string | null;
  approvedByName: string | null;
  notes: string | null;
  isSigned: boolean;
  signedAt: string | null;
  signedByName: string | null;
  signedHash: string | null;
  hashMatchesMaster: boolean;
}

export interface CostBreakdown {
  totalUsd: number;
  budgetLimitUsd: number;
  geminiUsd: number;
  elevenLabsUsd: number;
  renderUsd: number;
  otherUsd: number;
  entriesCount: number;
}

export interface DistributionRow {
  id: string;
  channel: string;
  status: string;
  remote_post_id: string | null;
  last_error: string | null;
  updated_at: string;
}

export interface AuditLogRow {
  id: string;
  action: string;
  entity_type: string;
  entity_id: string;
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface AdminUserProfile {
  id: string;
  email: string;
  fullName: string;
  initials: string;
  role: "admin" | "editor" | "viewer";
}

// ---------------------------------------------------------------------------
// Strict Domain Presentation States (Production vs Publication separated)
// ---------------------------------------------------------------------------

export type ProductionState =
  | "En espera"
  | "En investigación"
  | "Generando guion"
  | "Renderizando"
  | "QA bloqueado"
  | "Ensamblado";

export type PublicationState =
  | "Sin ciclo activo"
  | "Pendiente de aprobación"
  | "Retenido (Selección 04:30)"
  | "Retenido (Sin firma)"
  | "Aprobado para publicar"
  | "Publicado";

export type StepStatus = "completed" | "active" | "blocked" | "pending";

export interface DailyStepperMilestone {
  id: string;
  scheduledLabel: string;
  title: string;
  completedAt: string | null;
  status: StepStatus;
  detail: string;
}

export type PriorityAlertLevel = "Crítica" | "Bloqueante" | "Acción requerida";

export interface PriorityAlertItem {
  id: string;
  level: PriorityAlertLevel;
  title: string;
  detail: string;
  href: string;
  ctaLabel: string;
  timestampLabel: string;
}

export interface OperationalTimelineRow {
  id: string;
  scheduledTime: string;
  actualTime: string | null;
  service: string;
  stage: string;
  status: StepStatus;
  detail: string;
}

export interface PanelSnapshot {
  operationalDate: string;
  fetchedAt: string;
  schedule: OperationalScheduleConfig;
  episode: EpisodeRow | null;
  activeVersion: EpisodeVersionInfo | null;
  capsules: CapsuleRow[];
  capsulesReadyCount: number;
  capsulesTotalCount: number;
  qaBlockedCount: number;
  qa: QaSummary;
  approval: ApprovalSummary;
  costs: CostBreakdown;
  distributions: DistributionRow[];
  productionState: ProductionState;
  publicationState: PublicationState;
  stepper: DailyStepperMilestone[];
  timeline: OperationalTimelineRow[];
  newsCollectedAt: string | null;
  newsCount: number;
  scriptCreatedAt: string | null;
  pendingApprovalsCount: number;
}

// ---------------------------------------------------------------------------
// Timezone & Formatting Helpers (America/Mexico_City)
// ---------------------------------------------------------------------------

export function getOperationalDateCST(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("sv-SE", {
    timeZone: OPERATIONAL_TIMEZONE,
  }).format(now);
}

export function getCurrentMinutesCST(now: Date = new Date()): number {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: OPERATIONAL_TIMEZONE,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(now);

  const hour = Number(parts.find((p) => p.type === "hour")?.value ?? "0");
  const minute = Number(parts.find((p) => p.type === "minute")?.value ?? "0");
  return hour * 60 + minute;
}

export function formatTimeCST(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat("es-MX", {
    timeZone: OPERATIONAL_TIMEZONE,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(date);
}

export function formatOperationalDateLongCST(now: Date = new Date()): string {
  const formatted = new Intl.DateTimeFormat("es-MX", {
    timeZone: OPERATIONAL_TIMEZONE,
    weekday: "short",
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(now);
  return formatted.charAt(0).toUpperCase() + formatted.slice(1);
}

export function formatClockCST(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("es-MX", {
    timeZone: OPERATIONAL_TIMEZONE,
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).format(now);
}

export function computeInitials(name: string, email: string): string {
  const source = name.trim() || email.split("@")[0] || "AD";
  const words = source.split(/\s+/).filter(Boolean);
  if (words.length >= 2) {
    return `${words[0][0]}${words[1][0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

export function shortenSha256(hash: string | null | undefined): string {
  if (!hash) return "Pendiente";
  if (hash.length <= 16) return hash;
  return `${hash.slice(0, 8)}…${hash.slice(-8)}`;
}

// ---------------------------------------------------------------------------
// Parsing & State Derivation Helpers
// ---------------------------------------------------------------------------

function normalizeBlockingFailures(raw: unknown): QaBlockingFailure[] {
  if (!Array.isArray(raw)) return [];

  return raw.map((item, idx) => {
    if (typeof item === "string") {
      const human =
        item === "silence_over_3_seconds"
          ? "Silencio detectado mayor a 3 segundos en pista de audio"
          : item;
      return {
        code: item,
        message: human,
        capsuleNumber: null,
        timestampSeconds: null,
      };
    }

    if (item && typeof item === "object") {
      const obj = item as Record<string, unknown>;
      const code = String(obj.code ?? obj.check ?? obj.rule ?? `QA_${idx + 1}`);
      const message = String(
        obj.message ??
          obj.reason ??
          obj.description ??
          obj.detail ??
          (code === "silence_over_3_seconds"
            ? "Silencio detectado mayor a 3 segundos en pista de audio"
            : `Fallo QA registrado: ${code}`),
      );
      const rawCapsule =
        obj.segment_number ?? obj.capsule_number ?? obj.capsuleId ?? obj.segment;
      const rawTime =
        obj.startSeconds ??
        obj.start_seconds ??
        obj.second ??
        obj.affected_second ??
        obj.atSeconds;

      return {
        code,
        message,
        capsuleNumber:
          typeof rawCapsule === "number" && Number.isFinite(rawCapsule)
            ? rawCapsule
            : null,
        timestampSeconds:
          typeof rawTime === "number" && Number.isFinite(rawTime) ? rawTime : null,
      };
    }

    return {
      code: `QA_${idx + 1}`,
      message: "Fallo de validación técnica detectado por QA",
      capsuleNumber: null,
      timestampSeconds: null,
    };
  });
}

export function deriveProductionState(
  episode: EpisodeRow | null,
  qa: QaSummary,
  activeVersion: EpisodeVersionInfo | null,
): ProductionState {
  if (!episode) return "En espera";

  if (
    episode.status === "qa_failed" ||
    (qa.id !== null && (!qa.passed || qa.blockingFailures.length > 0))
  ) {
    return "QA bloqueado";
  }

  if (episode.status === "draft" || episode.status === "researching") {
    return "En investigación";
  }

  if (episode.status === "scripted") {
    return "Generando guion";
  }

  if (
    episode.status === "rendering" ||
    activeVersion?.renderStatus === "queued" ||
    activeVersion?.renderStatus === "processing"
  ) {
    return "Renderizando";
  }

  return "Ensamblado";
}

export function derivePublicationState(
  episode: EpisodeRow | null,
  approval: ApprovalSummary,
  distributions: DistributionRow[],
): PublicationState {
  if (!episode) return "Sin ciclo activo";

  const hasPublished =
    episode.status === "published" ||
    distributions.some((d) => d.status === "published" || d.status === "done");
  if (hasPublished) return "Publicado";

  if (episode.editorial_hold) {
    if (episode.editorial_selection_mode === "auto_absence") {
      return "Retenido (Selección 04:30)";
    }
    return "Retenido (Sin firma)";
  }

  if (approval.isSigned && approval.hashMatchesMaster) {
    return "Aprobado para publicar";
  }

  if (episode.status === "held") {
    return "Retenido (Sin firma)";
  }

  return "Pendiente de aprobación";
}

export function buildPriorityAlerts(
  snapshot: PanelSnapshot,
  now: Date = new Date(),
): PriorityAlertItem[] {
  const alerts: PriorityAlertItem[] = [];
  const minutesCST = getCurrentMinutesCST(now);
  const isToday = snapshot.operationalDate === getOperationalDateCST(now);
  const ep = snapshot.episode;
  const sched = snapshot.schedule ?? DEFAULT_OPERATIONAL_SCHEDULE;
  const criticalMinutes = timeToMinutes(sched.criticalAlertTime);

  // 1. Crítica: >= alerta_critica_retraso CST y el episodio no está listo (ensamblado con QA aprobado)
  const episodeReadyForSign =
    Boolean(ep) &&
    snapshot.productionState === "Ensamblado" &&
    snapshot.qa.passed &&
    snapshot.qaBlockedCount === 0 &&
    Boolean(snapshot.activeVersion?.versionHash);

  if (
    isToday &&
    minutesCST >= criticalMinutes &&
    !episodeReadyForSign &&
    snapshot.publicationState !== "Publicado"
  ) {
    alerts.push({
      id: "critical-0645",
      level: "Crítica",
      title: `Episodio del día no listo tras las ${formatTime12hCST(sched.criticalAlertTime)} CST`,
      detail: ep
        ? `Estado actual de producción: ${snapshot.productionState}. Se requiere intervención inmediata antes del corte de las ${formatTime12hCST(sched.publishTime)}.`
        : "No se ha registrado inicio de episodio para la fecha operativa actual. Verifica el worker nocturno.",
      href: "/estudio",
      ctaLabel: "Ir al Estudio",
      timestampLabel: `Umbral ${sched.criticalAlertTime} CST`,
    });
  }

  // 2. Bloqueante: Cápsulas o maestro con QA bloqueado (mostrando motivo exacto de FFmpeg/QA)
  if (ep && snapshot.qaBlockedCount > 0) {
    const first = snapshot.qa.blockingFailures[0];
    const extraCount = snapshot.qa.blockingFailures.length - 1;
    const capsuleSuffix =
      first?.capsuleNumber !== null && first?.capsuleNumber !== undefined
        ? ` · Cápsula #${first.capsuleNumber}`
        : "";
    const detail = first
      ? `${first.message}${extraCount > 0 ? ` (+${extraCount} hallazgo${extraCount > 1 ? "s" : ""} adicional${extraCount > 1 ? "es" : ""})` : ""}`
      : "El validador técnico detectó bloqueos de calidad en el render activo.";

    alerts.push({
      id: "blocking-qa",
      level: "Bloqueante",
      title: `QA bloqueado (${snapshot.qaBlockedCount})${capsuleSuffix}`,
      detail,
      href: "/estudio",
      ctaLabel: "Corregir en Estudio",
      timestampLabel: formatTimeCST(snapshot.qa.checkedAt)
        ? `${formatTimeCST(snapshot.qa.checkedAt)} CST`
        : "QA activo",
    });
  }

  // 3. Acción requerida: Avance automático en corte editorial sin selección humana
  if (ep && ep.editorial_selection_mode === "auto_absence") {
    alerts.push({
      id: "action-auto-0430",
      level: "Acción requerida",
      title: `Selección editorial avanzada en automático (${sched.editorialCutoffTime} CST)`,
      detail:
        ep.editorial_hold_reason ||
        `No se registró selección humana antes del corte de las ${formatTime12hCST(sched.editorialCutoffTime)}. El episodio permanece retenido hasta revisión y liberación explícita.`,
      href: "/aprobacion",
      ctaLabel: "Revisar retención",
      timestampLabel: formatTimeCST(ep.editorial_cutoff_at)
        ? `${formatTimeCST(ep.editorial_cutoff_at)} CST`
        : `${sched.editorialCutoffTime} CST`,
    });
  }

  // 4. Acción requerida: Episodio listo pero falta firma final antes de publicación programada
  if (
    ep &&
    episodeReadyForSign &&
    !snapshot.approval.isSigned &&
    snapshot.publicationState !== "Publicado"
  ) {
    alerts.push({
      id: "action-missing-signature",
      level: "Acción requerida",
      title: `Falta firma criptográfica SHA-256 antes de las ${formatTime12hCST(sched.publishTime)} CST`,
      detail:
        "El maestro pasó QA técnico y está listo para revisión final. Sin firma humana vigente, la distribución automática permanecerá bloqueada.",
      href: "/aprobacion",
      ctaLabel: "Ir a Aprobación",
      timestampLabel: `Límite ${sched.publishTime} CST`,
    });
  }

  return alerts;
}

// ---------------------------------------------------------------------------
// Supabase Queries (works with both Server Client and Browser Client)
// ---------------------------------------------------------------------------

export async function fetchPendingApprovalsCount(
  supabase: SupabaseClient,
): Promise<number> {
  const { count, error } = await supabase
    .from("episodes")
    .select("id", { count: "exact", head: true })
    .or("status.in.(qa_passed,pending_approval,held),editorial_hold.eq.true");

  if (error) {
    return 0;
  }
  return count ?? 0;
}

export async function fetchAuthenticatedProfile(
  supabase: SupabaseClient,
): Promise<AdminUserProfile | null> {
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) return null;

  const { data: profile } = await supabase
    .from("profiles")
    .select("id, email, full_name, role")
    .eq("id", user.id)
    .maybeSingle();

  const email = profile?.email || user.email || "";
  const fullName =
    profile?.full_name?.trim() ||
    (typeof user.user_metadata?.full_name === "string"
      ? user.user_metadata.full_name.trim()
      : "") ||
    email.split("@")[0] ||
    "Administrador";
  const role =
    profile?.role === "admin" || profile?.role === "editor"
      ? profile.role
      : "viewer";

  return {
    id: user.id,
    email,
    fullName,
    initials: computeInitials(fullName, email),
    role,
  };
}

export async function fetchPanelSnapshot(
  supabase: SupabaseClient,
  operationalDate: string = getOperationalDateCST(),
): Promise<PanelSnapshot> {
  const fetchedAt = new Date().toISOString();

  const [episodeRes, pendingCount, schedule, limitsRecord] = await Promise.all([
    supabase
      .from("episodes")
      .select(
        "id, episode_date, status, title, master_sha256, created_at, updated_at, editorial_selection_mode, editorial_hold, editorial_hold_reason, editorial_cutoff_at, editorial_selected_by, editorial_selected_at, panel_version, panel_revision",
      )
      .eq("episode_date", operationalDate)
      .maybeSingle(),
    fetchPendingApprovalsCount(supabase),
    fetchOperationalSchedule(supabase),
    fetchOperationalLimitsRecord(supabase),
  ]);

  if (episodeRes.error) {
    throw new Error(
      `No se pudo consultar el episodio operativo: ${episodeRes.error.message}`,
    );
  }

  const episode = (episodeRes.data as EpisodeRow | null) ?? null;

  if (!episode) {
    return buildEmptySnapshot(
      operationalDate,
      fetchedAt,
      pendingCount,
      schedule,
      limitsRecord.limits.dailyBudgetUsd,
    );
  }

  const [
    newsRes,
    scriptRes,
    segmentsRes,
    renderRes,
    masterAssetRes,
    qaRes,
    approvalRes,
    signatureRes,
    costsRes,
    distributionRes,
  ] = await Promise.all([
    supabase
      .from("news_items")
      .select("id, collected_at")
      .eq("episode_id", episode.id)
      .order("collected_at", { ascending: true }),
    supabase
      .from("episode_scripts")
      .select("id, version, created_at, is_current")
      .eq("episode_id", episode.id)
      .eq("is_current", true)
      .maybeSingle(),
    supabase
      .from("script_segments")
      .select("id, segment_number, title, primary_character, duration_seconds, tone, script_id")
      .eq("episode_id", episode.id)
      .order("segment_number", { ascending: true }),
    supabase
      .from("render_jobs")
      .select("id, status, output_asset_id, error_message, created_at, finished_at, panel_version")
      .eq("episode_id", episode.id)
      .eq("panel_version", episode.panel_version)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase
      .from("media_assets")
      .select("id, storage_key, sha256, duration_seconds, created_at")
      .eq("episode_id", episode.id)
      .eq("asset_type", "master")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase
      .from("qa_results")
      .select("id, render_job_id, passed, blocking_failures, metrics, created_at")
      .eq("episode_id", episode.id)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase
      .from("episode_approvals")
      .select("id, approved_by, approved_at, decision, notes, release_hash")
      .eq("episode_id", episode.id)
      .order("approved_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase
      .from("publication_signatures")
      .select("id, artifact_sha256, signed_by, signed_at, release_render")
      .eq("episode_id", episode.id)
      .maybeSingle(),
    supabase
      .from("cost_ledger")
      .select("provider, operation, estimated_cost")
      .eq("episode_id", episode.id),
    supabase
      .from("distribution_jobs")
      .select("id, channel, status, remote_post_id, last_error, updated_at")
      .eq("episode_id", episode.id)
      .order("updated_at", { ascending: false }),
  ]);

  const newsRows = newsRes.data ?? [];
  const currentScript = scriptRes.data;
  const rawSegments = (segmentsRes.data ?? []).filter((seg) =>
    currentScript ? seg.script_id === currentScript.id : true,
  );
  const latestRender = renderRes.data;
  const masterAsset = masterAssetRes.data;
  const latestQa = qaRes.data;
  const latestApproval = approvalRes.data;
  const signature = signatureRes.data;
  const costRows = costsRes.data ?? [];
  const distributions = (distributionRes.data ?? []) as DistributionRow[];

  // Resolve actor names for approval & signature if available
  const actorIds = [latestApproval?.approved_by, signature?.signed_by].filter(
    (id): id is string => Boolean(id),
  );
  const actorNameMap = new Map<string, string>();
  if (actorIds.length > 0) {
    const { data: profilesData } = await supabase
      .from("profiles")
      .select("id, full_name, email")
      .in("id", Array.from(new Set(actorIds)));
    for (const p of profilesData ?? []) {
      actorNameMap.set(
        p.id,
        p.full_name?.trim() || p.email || "Administrador",
      );
    }
  }

  const blockingFailures = normalizeBlockingFailures(latestQa?.blocking_failures);
  const qa: QaSummary = {
    id: latestQa?.id ?? null,
    passed: Boolean(latestQa?.passed) && blockingFailures.length === 0,
    blockingFailures,
    checkedAt: latestQa?.created_at ?? null,
  };

  const versionHash = episode.master_sha256 || masterAsset?.sha256 || null;
  const activeVersion: EpisodeVersionInfo = {
    versionId: episode.panel_version,
    revision: episode.panel_revision,
    versionHash,
    renderJobId: latestRender?.id ?? null,
    renderStatus:
      (latestRender?.status as EpisodeVersionInfo["renderStatus"]) ?? null,
    renderCreatedAt: latestRender?.created_at ?? null,
    renderFinishedAt: latestRender?.finished_at ?? null,
    renderError: latestRender?.error_message ?? null,
    storageKey: masterAsset?.storage_key ?? null,
    durationSeconds:
      masterAsset?.duration_seconds !== null &&
      masterAsset?.duration_seconds !== undefined
        ? Number(masterAsset.duration_seconds)
        : null,
  };

  // Map script_segments into capsules with QA status
  const capsules: CapsuleRow[] = rawSegments.map((seg) => {
    const matchingFailure = blockingFailures.find(
      (f) => f.capsuleNumber === seg.segment_number,
    );
    let qaStatus: CapsuleRow["qaStatus"] = "pending";
    let qaReason: string | null = null;

    if (matchingFailure) {
      qaStatus = "qa_blocked";
      qaReason = matchingFailure.message;
    } else if (qa.id !== null) {
      if (qa.passed) {
        qaStatus = "qa_approved";
      } else if (blockingFailures.every((f) => f.capsuleNumber !== null)) {
        // Specific capsules failed, this one passed
        qaStatus = "qa_approved";
      } else {
        // Master-level QA failure blocks all capsules
        qaStatus = "qa_blocked";
        qaReason = blockingFailures[0]?.message ?? "Bloqueo de QA en maestro";
      }
    }

    return {
      id: seg.id,
      segmentNumber: seg.segment_number,
      title: seg.title,
      primaryCharacter: seg.primary_character,
      durationSeconds: seg.duration_seconds,
      tone: seg.tone,
      qaStatus,
      qaReason,
    };
  });

  const capsulesReadyCount = capsules.filter(
    (c) => c.qaStatus === "qa_approved",
  ).length;
  const capsulesTotalCount = capsules.length;
  const qaBlockedCount =
    blockingFailures.length > 0
      ? blockingFailures.length
      : capsules.filter((c) => c.qaStatus === "qa_blocked").length;

  const isSigned = Boolean(signature?.artifact_sha256);
  const hashMatchesMaster = Boolean(
    isSigned &&
      versionHash &&
      signature?.artifact_sha256?.toLowerCase() === versionHash.toLowerCase(),
  );

  const approval: ApprovalSummary = {
    latestDecision:
      (latestApproval?.decision as ApprovalSummary["latestDecision"]) ?? null,
    approvedAt: latestApproval?.approved_at ?? null,
    approvedByName: latestApproval?.approved_by
      ? actorNameMap.get(latestApproval.approved_by) ?? "Administrador"
      : null,
    notes: latestApproval?.notes ?? null,
    isSigned,
    signedAt: signature?.signed_at ?? null,
    signedByName: signature?.signed_by
      ? actorNameMap.get(signature.signed_by) ?? "Administrador"
      : null,
    signedHash: signature?.artifact_sha256 ?? null,
    hashMatchesMaster,
  };

  // Cost aggregation (Gemini + ElevenLabs + Render + Other)
  let geminiUsd = 0;
  let elevenLabsUsd = 0;
  let renderUsd = 0;
  let otherUsd = 0;

  for (const row of costRows) {
    const amount = Number(row.estimated_cost ?? 0);
    const provider = String(row.provider ?? "").toLowerCase();
    const operation = String(row.operation ?? "").toLowerCase();

    if (provider.includes("gemini") || provider.includes("google")) {
      geminiUsd += amount;
    } else if (provider.includes("eleven") || operation.includes("tts")) {
      elevenLabsUsd += amount;
    } else if (
      provider.includes("render") ||
      provider.includes("ffmpeg") ||
      provider.includes("runpod") ||
      provider.includes("modal") ||
      operation.includes("render")
    ) {
      renderUsd += amount;
    } else {
      otherUsd += amount;
    }
  }

  const costs: CostBreakdown = {
    totalUsd: geminiUsd + elevenLabsUsd + renderUsd + otherUsd,
    budgetLimitUsd: limitsRecord.limits.dailyBudgetUsd,
    geminiUsd,
    elevenLabsUsd,
    renderUsd,
    otherUsd,
    entriesCount: costRows.length,
  };

  const productionState = deriveProductionState(episode, qa, activeVersion);
  const publicationState = derivePublicationState(
    episode,
    approval,
    distributions,
  );

  const newsCollectedAt = newsRows[0]?.collected_at ?? null;
  const scriptCreatedAt = currentScript?.created_at ?? null;
  const publishedJob = distributions.find(
    (d) => d.status === "published" || d.status === "done",
  );

  const stepper = buildStepper({
    episode,
    schedule,
    newsCollectedAt,
    newsCount: newsRows.length,
    scriptCreatedAt,
    activeVersion,
    qa,
    approval,
    publishedAt: publishedJob?.updated_at ?? null,
    productionState,
    publicationState,
  });

  const timeline = buildOperationalTimeline({
    episode,
    schedule,
    newsCollectedAt,
    newsCount: newsRows.length,
    scriptCreatedAt,
    capsulesTotalCount,
    activeVersion,
    qa,
    approval,
    publishedAt: publishedJob?.updated_at ?? null,
    productionState,
    publicationState,
  });

  return {
    operationalDate,
    fetchedAt,
    schedule,
    episode,
    activeVersion,
    capsules,
    capsulesReadyCount,
    capsulesTotalCount,
    qaBlockedCount,
    qa,
    approval,
    costs,
    distributions,
    productionState,
    publicationState,
    stepper,
    timeline,
    newsCollectedAt,
    newsCount: newsRows.length,
    scriptCreatedAt,
    pendingApprovalsCount: pendingCount,
  };
}

function buildEmptySnapshot(
  operationalDate: string,
  fetchedAt: string,
  pendingApprovalsCount: number,
  schedule: OperationalScheduleConfig = DEFAULT_OPERATIONAL_SCHEDULE,
  budgetLimitUsd: number = DEFAULT_EPISODE_BUDGET_USD,
): PanelSnapshot {
  const stepper: DailyStepperMilestone[] = [
    {
      id: "step-0300",
      scheduledLabel: schedule.researchTime,
      title: "Investigación",
      completedAt: null,
      status: "pending",
      detail: `Programado a las ${formatTime12hCST(schedule.researchTime)} CST`,
    },
    {
      id: "step-0430",
      scheduledLabel: schedule.editorialCutoffTime,
      title: "Corte editorial",
      completedAt: null,
      status: "pending",
      detail: "Selección humana o avance retenido",
    },
    {
      id: "step-0500",
      scheduledLabel: schedule.renderStartTime,
      title: "Guion y Render",
      completedAt: null,
      status: "pending",
      detail: "Generación de cápsulas y ensamble",
    },
    {
      id: "step-0630",
      scheduledLabel: schedule.readyDeadlineTime,
      title: "QA Técnico",
      completedAt: null,
      status: "pending",
      detail: "Validación automática de audio y video",
    },
    {
      id: "step-0630-0745",
      scheduledLabel: `${schedule.readyDeadlineTime}–${schedule.publishTime}`,
      title: "Firma",
      completedAt: null,
      status: "pending",
      detail: "Revisión editorial y firma SHA-256",
    },
    {
      id: "step-0800",
      scheduledLabel: schedule.publishTime,
      title: "Publicar",
      completedAt: null,
      status: "pending",
      detail: "Distribución multicanal",
    },
  ];

  const timeline: OperationalTimelineRow[] = [
    {
      id: "tl-0300",
      scheduledTime: `${schedule.researchTime} CST`,
      actualTime: null,
      service: "Worker de Investigación",
      stage: "Recolección y verificación de fuentes",
      status: "pending",
      detail: "En espera del inicio del ciclo nocturno",
    },
    {
      id: "tl-0430",
      scheduledTime: `${schedule.editorialCutoffTime} CST`,
      actualTime: null,
      service: "Corte Editorial",
      stage: "Selección de noticias del día",
      status: "pending",
      detail: "Pendiente de ventana de selección",
    },
    {
      id: "tl-0500",
      scheduledTime: `${schedule.renderStartTime} CST`,
      actualTime: null,
      service: "Motor de Guion + Render",
      stage: "Guion, voces y renderizado de cápsulas",
      status: "pending",
      detail: "En espera de selección editorial",
    },
    {
      id: "tl-0630",
      scheduledTime: `${schedule.readyDeadlineTime} CST`,
      actualTime: null,
      service: "Validador QA",
      stage: "Auditoría técnica de maestro",
      status: "pending",
      detail: "En espera de archivo maestro",
    },
    {
      id: "tl-0745",
      scheduledTime: `${schedule.readyDeadlineTime}–${schedule.publishTime} CST`,
      actualTime: null,
      service: "Centro de Aprobación",
      stage: "Firma SHA-256 por administrador",
      status: "pending",
      detail: "Requiere maestro aprobado por QA",
    },
    {
      id: "tl-0800",
      scheduledTime: `${schedule.publishTime} CST`,
      actualTime: null,
      service: "Distribuidor",
      stage: "Publicación Web, YouTube y paquetes sociales",
      status: "pending",
      detail: "Bloqueado hasta firma criptográfica vigente",
    },
  ];

  return {
    operationalDate,
    fetchedAt,
    schedule,
    episode: null,
    activeVersion: null,
    capsules: [],
    capsulesReadyCount: 0,
    capsulesTotalCount: 0,
    qaBlockedCount: 0,
    qa: { id: null, passed: false, blockingFailures: [], checkedAt: null },
    approval: {
      latestDecision: null,
      approvedAt: null,
      approvedByName: null,
      notes: null,
      isSigned: false,
      signedAt: null,
      signedByName: null,
      signedHash: null,
      hashMatchesMaster: false,
    },
    costs: {
      totalUsd: 0,
      budgetLimitUsd,
      geminiUsd: 0,
      elevenLabsUsd: 0,
      renderUsd: 0,
      otherUsd: 0,
      entriesCount: 0,
    },
    distributions: [],
    productionState: "En espera",
    publicationState: "Sin ciclo activo",
    stepper,
    timeline,
    newsCollectedAt: null,
    newsCount: 0,
    scriptCreatedAt: null,
    pendingApprovalsCount,
  };
}

function buildStepper(params: {
  episode: EpisodeRow;
  schedule: OperationalScheduleConfig;
  newsCollectedAt: string | null;
  newsCount: number;
  scriptCreatedAt: string | null;
  activeVersion: EpisodeVersionInfo;
  qa: QaSummary;
  approval: ApprovalSummary;
  publishedAt: string | null;
  productionState: ProductionState;
  publicationState: PublicationState;
}): DailyStepperMilestone[] {
  const {
    episode,
    schedule,
    newsCollectedAt,
    newsCount,
    scriptCreatedAt,
    activeVersion,
    qa,
    approval,
    publishedAt,
    productionState,
    publicationState,
  } = params;

  const researchDone =
    newsCount > 0 ||
    !["draft", "researching"].includes(episode.status);
  const selectionDone =
    episode.editorial_selection_mode !== "pending" ||
    Boolean(scriptCreatedAt);
  const renderDone =
    activeVersion.renderStatus === "succeeded" ||
    Boolean(activeVersion.versionHash);
  const qaBlocked = productionState === "QA bloqueado";
  const qaDone = qa.passed && !qaBlocked;
  const signedDone = approval.isSigned && approval.hashMatchesMaster;
  const publishedDone = publicationState === "Publicado";

  return [
    {
      id: "step-0300",
      scheduledLabel: schedule.researchTime,
      title: "Investigación",
      completedAt: newsCollectedAt ?? episode.created_at,
      status: researchDone ? "completed" : "active",
      detail:
        newsCount > 0
          ? `${newsCount} noticias recolectadas`
          : "Buscando fuentes primarias",
    },
    {
      id: "step-0430",
      scheduledLabel: schedule.editorialCutoffTime,
      title: "Corte editorial",
      completedAt: episode.editorial_selected_at ?? episode.editorial_cutoff_at,
      status: selectionDone
        ? episode.editorial_selection_mode === "auto_absence"
          ? "blocked"
          : "completed"
        : researchDone
          ? "active"
          : "pending",
      detail:
        episode.editorial_selection_mode === "human"
          ? "Selección humana confirmada"
          : episode.editorial_selection_mode === "auto_absence"
            ? "Avance auto · retenido"
            : "Esperando selección",
    },
    {
      id: "step-0500",
      scheduledLabel: schedule.renderStartTime,
      title: "Render",
      completedAt: activeVersion.renderFinishedAt ?? scriptCreatedAt,
      status: renderDone
        ? "completed"
        : activeVersion.renderStatus === "failed"
          ? "blocked"
          : selectionDone || episode.status === "rendering" || episode.status === "scripted"
            ? "active"
            : "pending",
      detail: renderDone
        ? `Versión v${activeVersion.revision} renderizada`
        : episode.status === "rendering"
          ? "Renderizando video y audio"
          : episode.status === "scripted"
            ? "Guion listo para render"
            : "Pendiente de ejecución",
    },
    {
      id: "step-0630",
      scheduledLabel: schedule.readyDeadlineTime,
      title: "QA Técnico",
      completedAt: qa.checkedAt,
      status: qaBlocked
        ? "blocked"
        : qaDone
          ? "completed"
          : renderDone
            ? "active"
            : "pending",
      detail: qaBlocked
        ? `${qa.blockingFailures.length} bloqueo(s) QA`
        : qaDone
          ? "Validación aprobada"
          : "Esperando maestro",
    },
    {
      id: "step-0630-0745",
      scheduledLabel: `${schedule.readyDeadlineTime}–${schedule.publishTime}`,
      title: "Firma",
      completedAt: approval.signedAt,
      status: signedDone
        ? "completed"
        : qaDone
          ? "active"
          : "pending",
      detail: signedDone
        ? `Firmado por ${approval.signedByName ?? "Admin"}`
        : qaDone
          ? "Listo para firma SHA-256"
          : "Bloqueado hasta QA",
    },
    {
      id: "step-0800",
      scheduledLabel: schedule.publishTime,
      title: "Publicar",
      completedAt: publishedAt,
      status: publishedDone
        ? "completed"
        : signedDone
          ? "active"
          : "pending",
      detail: publishedDone
        ? "Emitido en canales"
        : signedDone
          ? `Autorizado para las ${schedule.publishTime}`
          : "Requiere firma vigente",
    },
  ];
}

function buildOperationalTimeline(params: {
  episode: EpisodeRow;
  schedule: OperationalScheduleConfig;
  newsCollectedAt: string | null;
  newsCount: number;
  scriptCreatedAt: string | null;
  capsulesTotalCount: number;
  activeVersion: EpisodeVersionInfo;
  qa: QaSummary;
  approval: ApprovalSummary;
  publishedAt: string | null;
  productionState: ProductionState;
  publicationState: PublicationState;
}): OperationalTimelineRow[] {
  const {
    episode,
    schedule,
    newsCollectedAt,
    newsCount,
    scriptCreatedAt,
    capsulesTotalCount,
    activeVersion,
    qa,
    approval,
    publishedAt,
    productionState,
    publicationState,
  } = params;

  const researchDone =
    newsCount > 0 || !["draft", "researching"].includes(episode.status);
  const selectionDone =
    episode.editorial_selection_mode !== "pending" || Boolean(scriptCreatedAt);
  const scriptDone = Boolean(scriptCreatedAt);
  const renderDone =
    activeVersion.renderStatus === "succeeded" ||
    Boolean(activeVersion.versionHash);
  const qaBlocked = productionState === "QA bloqueado";
  const qaDone = qa.passed && !qaBlocked;
  const signedDone = approval.isSigned && approval.hashMatchesMaster;
  const publishedDone = publicationState === "Publicado";

  return [
    {
      id: "tl-research",
      scheduledTime: `${schedule.researchTime} CST`,
      actualTime: formatTimeCST(newsCollectedAt ?? episode.created_at),
      service: "Worker de Investigación",
      stage: "Recolección y verificación de fuentes",
      status: researchDone ? "completed" : "active",
      detail:
        newsCount > 0
          ? `${newsCount} noticias indexadas para el episodio`
          : "Ejecutando búsqueda de noticias",
    },
    {
      id: "tl-selection",
      scheduledTime: `${schedule.editorialCutoffTime} CST`,
      actualTime: formatTimeCST(
        episode.editorial_selected_at ?? episode.editorial_cutoff_at,
      ),
      service: "Corte Editorial",
      stage: "Selección de pauta diaria",
      status: selectionDone
        ? episode.editorial_selection_mode === "auto_absence"
          ? "blocked"
          : "completed"
        : researchDone
          ? "active"
          : "pending",
      detail:
        episode.editorial_selection_mode === "human"
          ? "Selección confirmada por administrador"
          : episode.editorial_selection_mode === "auto_absence"
            ? `Avance automático a las ${schedule.editorialCutoffTime} con retención editorial`
            : "En espera de selección editorial",
    },
    {
      id: "tl-script",
      scheduledTime: `${schedule.editorialCutoffTime}–${schedule.renderStartTime} CST`,
      actualTime: formatTimeCST(scriptCreatedAt),
      service: "Motor de Guion (Gemini)",
      stage: "Generación de escaleta y cápsulas",
      status: scriptDone
        ? "completed"
        : selectionDone
          ? "active"
          : "pending",
      detail: scriptDone
        ? `${capsulesTotalCount} cápsulas estructuradas en el guion activo`
        : "Pendiente de generación de guion",
    },
    {
      id: "tl-render",
      scheduledTime: `${schedule.renderStartTime} CST`,
      actualTime: formatTimeCST(activeVersion.renderFinishedAt),
      service: "Estudio de Render (ElevenLabs + FFmpeg)",
      stage: `Render de audio, video y maestro v${activeVersion.revision}`,
      status: renderDone
        ? "completed"
        : activeVersion.renderStatus === "failed"
          ? "blocked"
          : scriptDone || episode.status === "rendering"
            ? "active"
            : "pending",
      detail:
        activeVersion.renderError ||
        (renderDone
          ? `Maestro v${activeVersion.revision} ensamblado correctamente`
          : activeVersion.renderStatus === "processing"
            ? "Procesando renderizado de cápsulas"
            : "En cola de renderizado"),
    },
    {
      id: "tl-qa",
      scheduledTime: `${schedule.readyDeadlineTime} CST`,
      actualTime: formatTimeCST(qa.checkedAt),
      service: "Validador QA Automático",
      stage: "Verificación de audio, sincronía y hash",
      status: qaBlocked
        ? "blocked"
        : qaDone
          ? "completed"
          : renderDone
            ? "active"
            : "pending",
      detail: qaBlocked
        ? qa.blockingFailures[0]?.message ?? "Bloqueo técnico detectado"
        : qaDone
          ? "Sin hallazgos bloqueantes; listo para revisión"
          : "Esperando finalización del render",
    },
    {
      id: "tl-sign",
      scheduledTime: `${schedule.readyDeadlineTime}–${schedule.publishTime} CST`,
      actualTime: formatTimeCST(approval.signedAt),
      service: "Centro de Aprobación",
      stage: "Firma criptográfica SHA-256",
      status: signedDone ? "completed" : qaDone ? "active" : "pending",
      detail: signedDone
        ? `Firmado por ${approval.signedByName ?? "Administrador"}`
        : qaDone
          ? "Expediente listo para firma humana"
          : "Bloqueado hasta aprobar QA",
    },
    {
      id: "tl-publish",
      scheduledTime: `${schedule.publishTime} CST`,
      actualTime: formatTimeCST(publishedAt),
      service: "Distribuidor Multicanal",
      stage: "Publicación Web, YouTube y paquetes sociales",
      status: publishedDone ? "completed" : signedDone ? "active" : "pending",
      detail: publishedDone
        ? "Publicación confirmada con recibo de proveedor"
        : signedDone
          ? `Autorizado para emisión a las ${schedule.publishTime} CST`
          : "Retenido hasta contar con firma vigente",
    },
  ];
}
