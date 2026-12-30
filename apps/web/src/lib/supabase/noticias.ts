import type { SupabaseClient } from "@supabase/supabase-js";
import {
  getCurrentMinutesCST,
  getOperationalDateCST,
  type EditorialSelectionMode,
  type EpisodeDbStatus,
} from "@/lib/supabase/panel";
import {
  DEFAULT_OPERATIONAL_SCHEDULE,
  fetchOperationalSchedule,
  timeToMinutes,
} from "@/lib/supabase/schedule";

export const MAX_ESCALETA_SEGMENTS = 5;
export const CUTOFF_HOUR_CST = 4;
export const CUTOFF_MINUTE_CST = 30;
export const CUTOFF_TOTAL_MINUTES = CUTOFF_HOUR_CST * 60 + CUTOFF_MINUTE_CST;

export type NewsEditorialStatus =
  | "proposed"
  | "verified"
  | "selected"
  | "rejected";

export type NewsFilterTab =
  | "all"
  | "proposed"
  | "verified"
  | "selected"
  | "rejected";

export interface NewsItemMetadata {
  status?: string;
  verificationStatus?: string;
  reliability?: string | number;
  source_name?: string;
  sourceName?: string;
  is_tragic?: boolean;
  isTragic?: boolean;
  segment_order?: number | null;
  rejection_reason?: string | null;
  auto_selected_at_0430?: boolean;
  independent_sources?: string[];
  editor_note?: string;
  evaluation?: {
    editorialScore?: number;
    reliabilityScore?: number;
    region?: string;
    isTragic?: boolean;
    is_tragic?: boolean;
  };
  [key: string]: unknown;
}

export interface NewsItemRecord {
  id: string;
  episodeId: string;
  sourceUrl: string;
  sourceName: string;
  headline: string;
  summary: string | null;
  publishedAt: string | null;
  collectedAt: string;
  contentHash: string;
  editorialStatus: NewsEditorialStatus;
  reliabilityLabel: string;
  reliabilityScore: number | null;
  isVerified: boolean;
  isTragic: boolean;
  segmentOrder: number | null;
  rejectionReason: string | null;
  autoSelectedAt0430: boolean;
  region: string | null;
  independentSourcesCount: number;
  rawMetadata: NewsItemMetadata;
}

export interface NoticiasEpisodeContext {
  id: string;
  episodeDate: string;
  title: string | null;
  status: EpisodeDbStatus;
  editorialSelectionMode: EditorialSelectionMode;
  editorialHold: boolean;
  editorialHoldReason: string | null;
  editorialCutoffAt: string | null;
  editorialSelectedAt: string | null;
  editorialSelectedByName: string | null;
  panelRevision: number;
}

export interface NoticiasSnapshot {
  operationalDate: string;
  fetchedAt: string;
  editorialCutoffTime: string;
  episode: NoticiasEpisodeContext | null;
  items: NewsItemRecord[];
  selectedCount: number;
  tragicCount: number;
  countsByStatus: {
    all: number;
    proposed: number;
    verified: number;
    selected: number;
    rejected: number;
  };
}

export type CutoffBannerState =
  | {
      kind: "confirmed";
      adminName: string;
      selectedAt: string | null;
    }
  | {
      kind: "auto_cutoff";
      reason: string | null;
    }
  | {
      kind: "open_window";
      minutesRemaining: number;
    }
  | {
      kind: "past_window_pending";
    };

// ---------------------------------------------------------------------------
// Parsing & Domain Normalization Helpers
// ---------------------------------------------------------------------------

function extractHostLabel(url: string): string {
  try {
    const parsed = new URL(url);
    return parsed.hostname.replace(/^www\./i, "");
  } catch {
    return "Fuente externa";
  }
}

export function normalizeNewsStatus(
  meta: NewsItemMetadata | null | undefined,
): NewsEditorialStatus {
  const raw = String(meta?.status ?? "").toLowerCase().trim();
  if (raw === "approved" || raw === "selected") return "selected";
  if (raw === "rejected") return "rejected";
  if (
    raw === "verified" ||
    String(meta?.verificationStatus ?? "").toLowerCase() === "verified"
  ) {
    return "verified";
  }
  return "proposed";
}

function normalizeReliability(meta: NewsItemMetadata | null | undefined): {
  label: string;
  score: number | null;
} {
  const evalScore =
    typeof meta?.evaluation?.reliabilityScore === "number"
      ? meta.evaluation.reliabilityScore
      : typeof meta?.evaluation?.editorialScore === "number"
        ? meta.evaluation.editorialScore
        : typeof meta?.reliability === "number"
          ? meta.reliability
          : null;

  if (typeof meta?.reliability === "string" && meta.reliability.trim()) {
    return { label: meta.reliability.trim(), score: evalScore };
  }

  if (evalScore !== null) {
    const normalized = evalScore <= 1 ? Math.round(evalScore * 100) : Math.round(evalScore);
    if (normalized >= 80) return { label: "Alta", score: normalized };
    if (normalized >= 55) return { label: "Media", score: normalized };
    return { label: "En verificación", score: normalized };
  }

  const verified =
    String(meta?.status ?? "").toLowerCase() === "verified" ||
    String(meta?.verificationStatus ?? "").toLowerCase() === "verified";
  return { label: verified ? "Verificada" : "En verificación", score: null };
}

export function deriveCutoffState(
  episode: NoticiasEpisodeContext | null,
  operationalDate: string,
  now: Date = new Date(),
  editorialCutoffTime: string = DEFAULT_OPERATIONAL_SCHEDULE.editorialCutoffTime,
): CutoffBannerState {
  if (episode?.editorialSelectionMode === "human" && !episode.editorialHold) {
    return {
      kind: "confirmed",
      adminName: episode.editorialSelectedByName || "Administrador",
      selectedAt: episode.editorialSelectedAt,
    };
  }

  if (
    episode?.editorialSelectionMode === "auto_absence" ||
    (episode?.editorialHold && episode.editorialSelectionMode !== "human")
  ) {
    return {
      kind: "auto_cutoff",
      reason: episode.editorialHoldReason,
    };
  }

  const cutoffMinutes = timeToMinutes(editorialCutoffTime) || CUTOFF_TOTAL_MINUTES;
  const todayCST = getOperationalDateCST(now);
  if (operationalDate === todayCST) {
    const currentMin = getCurrentMinutesCST(now);
    if (currentMin < cutoffMinutes) {
      return {
        kind: "open_window",
        minutesRemaining: cutoffMinutes - currentMin,
      };
    }
    return { kind: "past_window_pending" };
  }

  if (operationalDate > todayCST) {
    return { kind: "open_window", minutesRemaining: cutoffMinutes };
  }

  return { kind: "past_window_pending" };
}

export function formatMinutesCountdown(totalMinutes: number): string {
  const safe = Math.max(0, totalMinutes);
  const hours = Math.floor(safe / 60);
  const minutes = safe % 60;
  if (hours === 0) return `${minutes} min`;
  return `${hours}h ${String(minutes).padStart(2, "0")}m`;
}

// ---------------------------------------------------------------------------
// Supabase Read Query (Server & Browser compatible)
// ---------------------------------------------------------------------------

export async function fetchNoticiasSnapshot(
  supabase: SupabaseClient,
  operationalDate: string = getOperationalDateCST(),
): Promise<NoticiasSnapshot> {
  const fetchedAt = new Date().toISOString();

  const [epRes, schedule] = await Promise.all([
    supabase
      .from("episodes")
      .select(
        "id, episode_date, title, status, editorial_selection_mode, editorial_hold, editorial_hold_reason, editorial_cutoff_at, editorial_selected_by, editorial_selected_at, panel_revision",
      )
      .eq("episode_date", operationalDate)
      .maybeSingle(),
    fetchOperationalSchedule(supabase),
  ]);

  const { data: epRow, error: epError } = epRes;

  if (epError) {
    throw new Error(`No se pudo consultar el episodio: ${epError.message}`);
  }

  if (!epRow) {
    return {
      operationalDate,
      fetchedAt,
      editorialCutoffTime: schedule.editorialCutoffTime,
      episode: null,
      items: [],
      selectedCount: 0,
      tragicCount: 0,
      countsByStatus: {
        all: 0,
        proposed: 0,
        verified: 0,
        selected: 0,
        rejected: 0,
      },
    };
  }

  const [newsRes, selectorProfileRes] = await Promise.all([
    supabase
      .from("news_items")
      .select(
        "id, episode_id, source_url, headline, summary, published_at, collected_at, content_hash, metadata",
      )
      .eq("episode_id", epRow.id)
      .order("collected_at", { ascending: false }),
    epRow.editorial_selected_by
      ? supabase
          .from("profiles")
          .select("full_name, email")
          .eq("id", epRow.editorial_selected_by)
          .maybeSingle()
      : Promise.resolve({ data: null, error: null }),
  ]);

  if (newsRes.error) {
    throw new Error(`No se pudieron cargar las noticias: ${newsRes.error.message}`);
  }

  const selectedByName =
    selectorProfileRes.data?.full_name?.trim() ||
    selectorProfileRes.data?.email ||
    null;

  const episode: NoticiasEpisodeContext = {
    id: epRow.id,
    episodeDate: epRow.episode_date,
    title: epRow.title,
    status: epRow.status as EpisodeDbStatus,
    editorialSelectionMode: epRow.editorial_selection_mode as EditorialSelectionMode,
    editorialHold: Boolean(epRow.editorial_hold),
    editorialHoldReason: epRow.editorial_hold_reason ?? null,
    editorialCutoffAt: epRow.editorial_cutoff_at ?? null,
    editorialSelectedAt: epRow.editorial_selected_at ?? null,
    editorialSelectedByName: selectedByName,
    panelRevision: epRow.panel_revision ?? 1,
  };

  const items: NewsItemRecord[] = (newsRes.data ?? []).map((row) => {
    const meta = (row.metadata ?? {}) as NewsItemMetadata;
    const editorialStatus = normalizeNewsStatus(meta);
    const { label, score } = normalizeReliability(meta);
    const isTragic = Boolean(
      meta.is_tragic ??
        meta.isTragic ??
        meta.evaluation?.is_tragic ??
        meta.evaluation?.isTragic ??
        false,
    );
    const rawOrder = meta.segment_order;
    const segmentOrder =
      editorialStatus === "selected" &&
      typeof rawOrder === "number" &&
      Number.isInteger(rawOrder) &&
      rawOrder >= 1 &&
      rawOrder <= MAX_ESCALETA_SEGMENTS
        ? rawOrder
        : null;

    const independentSources = Array.isArray(meta.independent_sources)
      ? meta.independent_sources.length
      : 0;

    return {
      id: row.id,
      episodeId: row.episode_id,
      sourceUrl: row.source_url,
      sourceName:
        (typeof meta.source_name === "string" && meta.source_name.trim()) ||
        (typeof meta.sourceName === "string" && meta.sourceName.trim()) ||
        extractHostLabel(row.source_url),
      headline: row.headline,
      summary: row.summary ?? null,
      publishedAt: row.published_at ?? null,
      collectedAt: row.collected_at,
      contentHash: row.content_hash,
      editorialStatus,
      reliabilityLabel: label,
      reliabilityScore: score,
      isVerified: editorialStatus === "verified" || editorialStatus === "selected",
      isTragic,
      segmentOrder,
      rejectionReason:
        typeof meta.rejection_reason === "string" && meta.rejection_reason.trim()
          ? meta.rejection_reason.trim()
          : null,
      autoSelectedAt0430: Boolean(meta.auto_selected_at_0430),
      region:
        typeof meta.evaluation?.region === "string"
          ? meta.evaluation.region
          : null,
      independentSourcesCount: independentSources,
      rawMetadata: meta,
    };
  });

  // Sort selected items with segmentOrder first, then by collectedAt desc
  items.sort((a, b) => {
    if (a.editorialStatus === "selected" && b.editorialStatus === "selected") {
      return (a.segmentOrder ?? 99) - (b.segmentOrder ?? 99);
    }
    if (a.editorialStatus === "selected") return -1;
    if (b.editorialStatus === "selected") return 1;
    return (
      new Date(b.collectedAt).getTime() - new Date(a.collectedAt).getTime()
    );
  });

  const countsByStatus = {
    all: items.length,
    proposed: items.filter((i) => i.editorialStatus === "proposed").length,
    verified: items.filter((i) => i.editorialStatus === "verified").length,
    selected: items.filter((i) => i.editorialStatus === "selected").length,
    rejected: items.filter((i) => i.editorialStatus === "rejected").length,
  };

  return {
    operationalDate,
    fetchedAt,
    editorialCutoffTime: schedule.editorialCutoffTime,
    episode,
    items,
    selectedCount: countsByStatus.selected,
    tragicCount: items.filter((i) => i.isTragic).length,
    countsByStatus,
  };
}

// ---------------------------------------------------------------------------
// Typed Mutation Helpers (via authenticated server route /api/noticias)
// ---------------------------------------------------------------------------

export type NoticiasMutationPayload =
  | {
      action: "select";
      episodeId: string;
      newsId: string;
    }
  | {
      action: "unselect";
      episodeId: string;
      newsId: string;
    }
  | {
      action: "reject";
      episodeId: string;
      newsId: string;
      reason?: string;
    }
  | {
      action: "reorder";
      episodeId: string;
      newsId: string;
      direction: "up" | "down";
    }
  | {
      action: "toggle_tragic";
      episodeId: string;
      newsId: string;
      isTragic: boolean;
    }
  | {
      action: "confirm_selection";
      episodeId: string;
      note?: string;
    };

export interface NoticiasMutationResult {
  ok: boolean;
  message: string;
}

export async function mutateNoticias(
  payload: NoticiasMutationPayload,
): Promise<NoticiasMutationResult> {
  const response = await fetch("/api/noticias", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });

  const body = (await response.json().catch(() => ({}))) as {
    message?: string;
    error?: string;
  };

  if (!response.ok) {
    throw new Error(
      body.error || body.message || "No se pudo guardar el cambio editorial.",
    );
  }

  return {
    ok: true,
    message: body.message || "Cambio editorial guardado en Supabase.",
  };
}
