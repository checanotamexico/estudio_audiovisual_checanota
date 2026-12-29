import type { SupabaseClient } from "@supabase/supabase-js";
import {
  getOperationalDateCST,
  type EpisodeDbStatus,
} from "@/lib/supabase/panel";

export const TARGET_DURATION_SECONDS = 15 * 60; // 15:00 min objetivo
export const WORDS_PER_MINUTE_TTS = 148; // Ritmo estándar de locución noticiosa es-MX

export type SegmentTone =
  | "sobrio"
  | "informativo"
  | "informativo_agil"
  | "analitico"
  | "cercano"
  | "ludico"
  | "deportivo";

export const ALLOWED_TONES: { value: SegmentTone; label: string }[] = [
  { value: "sobrio", label: "Sobrio" },
  { value: "informativo", label: "Informativo" },
  { value: "informativo_agil", label: "Informativo ágil" },
  { value: "analitico", label: "Analítico" },
  { value: "cercano", label: "Cercano" },
  { value: "ludico", label: "Lúdico" },
  { value: "deportivo", label: "Deportivo" },
];

export type CapsuleSlotKey =
  | "intro"
  | "segment_1"
  | "segment_2"
  | "segment_3"
  | "segment_4"
  | "segment_5"
  | "outro";

export interface CharacterOption {
  id: string;
  key: string; // slug or character_key (e.g. anchor_01, michi-conductora)
  name: string;
  role: string;
  voiceModel: string;
  voiceId: string | null;
  rigAssetKey: string;
  isActive: boolean;
}

export interface LinkedNewsContext {
  id: string;
  headline: string;
  summary: string | null;
  sourceUrl: string;
  sourceName: string;
  isTragic: boolean;
}

export interface EditableCapsule {
  slotKey: CapsuleSlotKey;
  kind: "intro" | "segment" | "outro";
  segmentNumber: number | null; // 1..5 for segments, null for intro/outro
  dbId: string | null;
  label: string;
  title: string;
  primaryCharacter: string;
  characters: string[];
  tone: SegmentTone;
  isTragic: boolean;
  durationSeconds: number;
  text: string;
  visualNotes: string;
  sourceNewsIds: string[];
  linkedNews: LinkedNewsContext[];
}

export interface ScriptVersionSummary {
  id: string;
  version: number;
  isCurrent: boolean;
  status: "draft" | "approved" | "rejected";
  selectionMode: "recommended" | "human" | "auto_absence";
  promptVersion: string;
  model: string | null;
  totalDurationSeconds: number | null;
  createdAt: string;
  authorType: "ai" | "admin";
  authorName: string;
  changeReason: string;
  restoredFromVersion: number | null;
}

export interface GuionesEpisodeContext {
  id: string;
  episodeDate: string;
  title: string | null;
  status: EpisodeDbStatus;
  panelRevision: number;
  editorialHold: boolean;
  isEditable: boolean;
  editLockReason: string | null;
}

export interface GuionesSnapshot {
  operationalDate: string;
  fetchedAt: string;
  episode: GuionesEpisodeContext | null;
  versions: ScriptVersionSummary[];
  viewedScriptId: string | null;
  viewedVersion: number | null;
  isViewingCurrent: boolean;
  capsules: EditableCapsule[];
  totalDurationSeconds: number;
  characters: CharacterOption[];
}

// ---------------------------------------------------------------------------
// Text, Word Count & Duration Helpers
// ---------------------------------------------------------------------------

export function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).filter(Boolean).length;
}

export function estimateSpeechSeconds(text: string): number {
  const words = countWords(text);
  if (words === 0) return 0;
  return Math.max(5, Math.round((words / WORDS_PER_MINUTE_TTS) * 60));
}

export function formatDurationMMSS(totalSeconds: number): string {
  const safe = Math.max(0, Math.round(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function extractHost(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./i, "");
  } catch {
    return "Fuente externa";
  }
}

function normalizeTone(raw: unknown): SegmentTone {
  const valid: SegmentTone[] = [
    "sobrio",
    "informativo",
    "informativo_agil",
    "analitico",
    "cercano",
    "ludico",
    "deportivo",
  ];
  if (typeof raw === "string" && valid.includes(raw as SegmentTone)) {
    return raw as SegmentTone;
  }
  return "informativo";
}

function getEditLockState(status: EpisodeDbStatus): {
  isEditable: boolean;
  reason: string | null;
} {
  if (status === "published") {
    return {
      isEditable: false,
      reason: "Episodio publicado: el guion está cerrado en modo solo lectura.",
    };
  }
  if (status === "approved") {
    return {
      isEditable: false,
      reason:
        "Episodio aprobado para publicación: edita o regenera desde Aprobación/Estudio si requieres cambios.",
    };
  }
  if (status === "rendering") {
    return {
      isEditable: true,
      reason:
        "El episodio está en renderizado: guardar creará una nueva versión de guion para el siguiente render.",
    };
  }
  return { isEditable: true, reason: null };
}

// ---------------------------------------------------------------------------
// Supabase Read Query (Server & Browser compatible)
// ---------------------------------------------------------------------------

export async function fetchGuionesSnapshot(
  supabase: SupabaseClient,
  operationalDate: string = getOperationalDateCST(),
  requestedVersion?: number | null,
): Promise<GuionesSnapshot> {
  const fetchedAt = new Date().toISOString();

  const [epRes, charsRes] = await Promise.all([
    supabase
      .from("episodes")
      .select(
        "id, episode_date, title, status, panel_revision, editorial_hold",
      )
      .eq("episode_date", operationalDate)
      .maybeSingle(),
    supabase
      .from("characters")
      .select("id, slug, name, role, voice_model, rig_asset_key, is_active")
      .order("created_at", { ascending: true }),
  ]);

  if (epRes.error) {
    throw new Error(`No se pudo consultar el episodio: ${epRes.error.message}`);
  }

  const characters: CharacterOption[] = (charsRes.data ?? []).map((c) => ({
    id: c.id,
    key: c.slug,
    name: c.name,
    role: c.role,
    voiceModel: c.voice_model,
    voiceId: c.voice_model,
    rigAssetKey: c.rig_asset_key,
    isActive: Boolean(c.is_active),
  }));

  // Ensure anchor_01 is always selectable if referenced by tragic governance rule
  if (!characters.some((c) => c.key === "anchor_01")) {
    characters.unshift({
      id: "anchor_01",
      key: "anchor_01",
      name: "Michi Conductora (Titular)",
      role: "Conducción titular · Tono sobrio autorizado",
      voiceModel: "ElevenLabs · es-MX-conductora",
      voiceId: "es-MX-conductora",
      rigAssetKey: "maestros/rigs/michi_conductora.glb",
      isActive: true,
    });
  }

  if (!epRes.data) {
    return {
      operationalDate,
      fetchedAt,
      episode: null,
      versions: [],
      viewedScriptId: null,
      viewedVersion: null,
      isViewingCurrent: true,
      capsules: [],
      totalDurationSeconds: 0,
      characters,
    };
  }

  const epRow = epRes.data;
  const lockState = getEditLockState(epRow.status as EpisodeDbStatus);

  const episode: GuionesEpisodeContext = {
    id: epRow.id,
    episodeDate: epRow.episode_date,
    title: epRow.title ?? null,
    status: epRow.status as EpisodeDbStatus,
    panelRevision: epRow.panel_revision ?? 1,
    editorialHold: Boolean(epRow.editorial_hold),
    isEditable: lockState.isEditable,
    editLockReason: lockState.reason,
  };

  const [scriptsRes, newsRes] = await Promise.all([
    supabase
      .from("episode_scripts")
      .select(
        "id, version, content, prompt_version, status, created_at, is_current, selection_mode, total_duration_seconds, model, metadata",
      )
      .eq("episode_id", epRow.id)
      .order("version", { ascending: false }),
    supabase
      .from("news_items")
      .select("id, headline, summary, source_url, metadata")
      .eq("episode_id", epRow.id),
  ]);

  if (scriptsRes.error) {
    throw new Error(
      `No se pudieron cargar las versiones de guion: ${scriptsRes.error.message}`,
    );
  }

  const newsMap = new Map<string, LinkedNewsContext>();
  for (const n of newsRes.data ?? []) {
    const meta = (n.metadata ?? {}) as Record<string, unknown>;
    const evalObj = (meta.evaluation ?? {}) as Record<string, unknown>;
    newsMap.set(n.id, {
      id: n.id,
      headline: n.headline,
      summary: n.summary ?? null,
      sourceUrl: n.source_url,
      sourceName:
        (typeof meta.source_name === "string" && meta.source_name.trim()) ||
        (typeof meta.sourceName === "string" && meta.sourceName.trim()) ||
        extractHost(n.source_url),
      isTragic: Boolean(
        meta.is_tragic ?? meta.isTragic ?? evalObj.is_tragic ?? evalObj.isTragic,
      ),
    });
  }

  const rawScripts = scriptsRes.data ?? [];

  const versions: ScriptVersionSummary[] = rawScripts.map((s) => {
    const meta = (s.metadata ?? {}) as Record<string, unknown>;
    const authorType = meta.author_type === "admin" ? "admin" : "ai";
    const authorName =
      typeof meta.author_name === "string" && meta.author_name.trim()
        ? meta.author_name.trim()
        : authorType === "admin"
          ? "Administrador"
          : s.model
            ? `Worker IA (${s.model})`
            : "Worker IA";
    const changeReason =
      typeof meta.change_reason === "string" && meta.change_reason.trim()
        ? meta.change_reason.trim()
        : s.version === 1
          ? "Generación automática inicial desde escaleta diaria"
          : "Actualización de guion";

    const estimatedDuration =
      typeof meta.estimated_duration_seconds === "number"
        ? meta.estimated_duration_seconds
        : s.total_duration_seconds ?? null;

    return {
      id: s.id,
      version: s.version,
      isCurrent: Boolean(s.is_current),
      status: (s.status as ScriptVersionSummary["status"]) ?? "draft",
      selectionMode:
        (s.selection_mode as ScriptVersionSummary["selectionMode"]) ??
        "recommended",
      promptVersion: s.prompt_version,
      model: s.model ?? null,
      totalDurationSeconds: estimatedDuration,
      createdAt: s.created_at,
      authorType,
      authorName,
      changeReason,
      restoredFromVersion:
        typeof meta.restored_from_version === "number"
          ? meta.restored_from_version
          : null,
    };
  });

  if (rawScripts.length === 0) {
    return {
      operationalDate,
      fetchedAt,
      episode,
      versions: [],
      viewedScriptId: null,
      viewedVersion: null,
      isViewingCurrent: true,
      capsules: [],
      totalDurationSeconds: 0,
      characters,
    };
  }

  const activeScript =
    (typeof requestedVersion === "number"
      ? rawScripts.find((s) => s.version === requestedVersion)
      : undefined) ??
    rawScripts.find((s) => s.is_current) ??
    rawScripts[0];

  const { data: segmentRows, error: segError } = await supabase
    .from("script_segments")
    .select(
      "id, segment_number, title, primary_character, characters, tone, is_tragic, duration_seconds, text, dialogue, source_news_ids",
    )
    .eq("script_id", activeScript.id)
    .order("segment_number", { ascending: true });

  if (segError) {
    throw new Error(
      `No se pudieron cargar los segmentos del guion: ${segError.message}`,
    );
  }

  const contentObj = (activeScript.content ?? {}) as Record<string, unknown>;
  const visualNotesMap = (contentObj.visual_notes_by_segment ?? {}) as Record<
    string,
    string
  >;

  const introRaw = (contentObj.intro ?? null) as Record<string, unknown> | null;
  const outroRaw = (contentObj.outro ?? null) as Record<string, unknown> | null;

  const defaultAnchor = characters[0]?.key ?? "anchor_01";

  const introCapsule: EditableCapsule = {
    slotKey: "intro",
    kind: "intro",
    segmentNumber: null,
    dbId: null,
    label: "Intro",
    title:
      typeof introRaw?.title === "string" && introRaw.title.trim()
        ? introRaw.title
        : "Apertura y titulares del día",
    primaryCharacter:
      typeof introRaw?.primary_character === "string"
        ? introRaw.primary_character
        : defaultAnchor,
    characters: [
      typeof introRaw?.primary_character === "string"
        ? introRaw.primary_character
        : defaultAnchor,
    ],
    tone: normalizeTone(introRaw?.tone ?? "informativo_agil"),
    isTragic: false,
    durationSeconds:
      typeof introRaw?.duration_seconds === "number" && introRaw.duration_seconds > 0
        ? introRaw.duration_seconds
        : estimateSpeechSeconds(
            typeof introRaw?.text === "string" ? introRaw.text : "",
          ) || 35,
    text: typeof introRaw?.text === "string" ? introRaw.text : "",
    visualNotes:
      typeof introRaw?.visual_notes === "string" ? introRaw.visual_notes : "",
    sourceNewsIds: [],
    linkedNews: [],
  };

  const segmentCapsules: EditableCapsule[] = (segmentRows ?? []).map((seg) => {
    const sourceIds = Array.isArray(seg.source_news_ids)
      ? (seg.source_news_ids as string[])
      : [];
    const linkedNews = sourceIds
      .map((id) => newsMap.get(id))
      .filter((n): n is LinkedNewsContext => Boolean(n));
    const inheritedTragic =
      Boolean(seg.is_tragic) || linkedNews.some((n) => n.isTragic);

    const visualFromMap = visualNotesMap[String(seg.segment_number)] ?? "";

    return {
      slotKey: `segment_${seg.segment_number}` as CapsuleSlotKey,
      kind: "segment",
      segmentNumber: seg.segment_number,
      dbId: seg.id,
      label: `Segmento ${seg.segment_number}`,
      title: seg.title,
      primaryCharacter: seg.primary_character,
      characters:
        Array.isArray(seg.characters) && seg.characters.length > 0
          ? (seg.characters as string[])
          : [seg.primary_character],
      tone: inheritedTragic ? "sobrio" : normalizeTone(seg.tone),
      isTragic: inheritedTragic,
      durationSeconds: seg.duration_seconds,
      text: seg.text,
      visualNotes: visualFromMap,
      sourceNewsIds: sourceIds,
      linkedNews,
    };
  });

  const outroCapsule: EditableCapsule = {
    slotKey: "outro",
    kind: "outro",
    segmentNumber: null,
    dbId: null,
    label: "Cierre",
    title:
      typeof outroRaw?.title === "string" && outroRaw.title.trim()
        ? outroRaw.title
        : "Despedida y llamado a la audiencia",
    primaryCharacter:
      typeof outroRaw?.primary_character === "string"
        ? outroRaw.primary_character
        : defaultAnchor,
    characters: [
      typeof outroRaw?.primary_character === "string"
        ? outroRaw.primary_character
        : defaultAnchor,
    ],
    tone: normalizeTone(outroRaw?.tone ?? "cercano"),
    isTragic: false,
    durationSeconds:
      typeof outroRaw?.duration_seconds === "number" && outroRaw.duration_seconds > 0
        ? outroRaw.duration_seconds
        : estimateSpeechSeconds(
            typeof outroRaw?.text === "string" ? outroRaw.text : "",
          ) || 30,
    text: typeof outroRaw?.text === "string" ? outroRaw.text : "",
    visualNotes:
      typeof outroRaw?.visual_notes === "string" ? outroRaw.visual_notes : "",
    sourceNewsIds: [],
    linkedNews: [],
  };

  const capsules = [introCapsule, ...segmentCapsules, outroCapsule];
  const totalDurationSeconds = capsules.reduce(
    (sum, c) => sum + (c.durationSeconds || 0),
    0,
  );

  return {
    operationalDate,
    fetchedAt,
    episode,
    versions,
    viewedScriptId: activeScript.id,
    viewedVersion: activeScript.version,
    isViewingCurrent: Boolean(activeScript.is_current),
    capsules,
    totalDurationSeconds,
    characters,
  };
}

// ---------------------------------------------------------------------------
// Typed Mutation Helpers (via authenticated server route /api/guiones)
// ---------------------------------------------------------------------------

export interface SaveScriptCapsuleInput {
  slotKey: CapsuleSlotKey;
  kind: "intro" | "segment" | "outro";
  segmentNumber: number | null;
  title: string;
  primaryCharacter: string;
  characters: string[];
  tone: SegmentTone;
  isTragic: boolean;
  durationSeconds: number;
  text: string;
  visualNotes: string;
  sourceNewsIds: string[];
}

export type GuionesMutationPayload =
  | {
      action: "save_version";
      episodeId: string;
      baseScriptId: string | null;
      changeReason: string;
      capsules: SaveScriptCapsuleInput[];
    }
  | {
      action: "restore_version";
      episodeId: string;
      sourceScriptId: string;
      reason?: string;
    }
  | {
      action: "send_to_render";
      episodeId: string;
    };

export interface GuionesMutationResult {
  ok: boolean;
  message: string;
  newVersion?: number;
}

export async function mutateGuiones(
  payload: GuionesMutationPayload,
): Promise<GuionesMutationResult> {
  const response = await fetch("/api/guiones", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });

  const body = (await response.json().catch(() => ({}))) as {
    message?: string;
    error?: string;
    newVersion?: number;
  };

  if (!response.ok) {
    throw new Error(
      body.error || body.message || "No se pudo guardar el guion.",
    );
  }

  return {
    ok: true,
    message: body.message || "Guion actualizado correctamente.",
    newVersion: body.newVersion,
  };
}
