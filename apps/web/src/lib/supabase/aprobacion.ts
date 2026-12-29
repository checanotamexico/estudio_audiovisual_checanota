import type { SupabaseClient } from "@supabase/supabase-js";
import {
  getOperationalDateCST,
  type EditorialSelectionMode,
  type EpisodeDbStatus,
} from "@/lib/supabase/panel";

export type GovernanceBannerKind =
  | "no_episode"
  | "approved_signed"
  | "qa_blocked"
  | "held_auto_0430"
  | "held_manual"
  | "pending_approval"
  | "in_production";

export type PublishScopeChannel =
  | "web"
  | "youtube"
  | "facebook"
  | "tiktok"
  | "instagram";

export const PUBLISH_SCOPE_OPTIONS: {
  id: PublishScopeChannel;
  label: string;
  detail: string;
}[] = [
  {
    id: "web",
    label: "Sitio Web (El Michinoticiero)",
    detail: "Publicación automática a las 08:00 CST",
  },
  {
    id: "youtube",
    label: "YouTube",
    detail: "Publicación automática con miniatura y capítulos",
  },
  {
    id: "facebook",
    label: "Facebook (Paquete Social)",
    detail: "Video 16:9 + copy + hashtags descargables",
  },
  {
    id: "tiktok",
    label: "TikTok (Paquete Social)",
    detail: "Video vertical 9:16 + subtítulos + copy",
  },
  {
    id: "instagram",
    label: "Instagram Reels (Paquete Social)",
    detail: "Reel 9:16 + portada + copy",
  },
];

export interface DossierNewsItem {
  id: string;
  headline: string;
  summary: string | null;
  sourceUrl: string;
  sourceName: string;
  segmentOrder: number | null;
  isTragic: boolean;
  selectionOrigin: "human" | "auto_0430";
}

export interface DossierSegmentItem {
  id: string;
  segmentNumber: number;
  title: string;
  primaryCharacter: string;
  tone: string;
  isTragic: boolean;
  durationSeconds: number;
}

export interface DossierQaItem {
  passed: boolean;
  checkedAt: string | null;
  blockingFailures: string[];
  checks: {
    audio: "pass" | "fail" | "pending";
    lipSync: "pass" | "fail" | "pending";
    silences: "pass" | "fail" | "pending";
    format: "pass" | "fail" | "pending";
  };
}

export interface DossierCostSummary {
  totalUsd: number;
  llmUsd: number;
  ttsUsd: number;
  renderUsd: number;
  otherUsd: number;
}

export interface SignatureHistoryRow {
  id: string;
  revisionLabel: string;
  sha256: string;
  adminName: string;
  timestamp: string;
  status: "Vigente" | "Revocada por regeneración" | "Revocada por retención";
  scope: string[];
  notes: string | null;
}

export interface AprobacionEpisodeContext {
  id: string;
  episodeDate: string;
  title: string | null;
  status: EpisodeDbStatus;
  panelVersion: string;
  panelRevision: number;
  editorialSelectionMode: EditorialSelectionMode;
  editorialHold: boolean;
  editorialHoldReason: string | null;
  masterSha256: string | null;
  masterStorageKey: string | null;
  masterDurationSeconds: number | null;
  masterResolution: string | null;
  masterPreviewUrl: string | null;
  latestRenderId: string | null;
  scriptVersion: number | null;
}

export interface AprobacionSnapshot {
  operationalDate: string;
  fetchedAt: string;
  episode: AprobacionEpisodeContext | null;
  governanceKind: GovernanceBannerKind;
  canSign: boolean;
  signDisabledReason: string | null;
  canReleaseHold: boolean;
  activeSignature: {
    id: string;
    sha256: string;
    signedAt: string;
    signedByName: string;
    matchesMaster: boolean;
  } | null;
  news: DossierNewsItem[];
  segments: DossierSegmentItem[];
  qa: DossierQaItem;
  costs: DossierCostSummary;
  history: SignatureHistoryRow[];
  currentAdminName: string;
}

function extractHost(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./i, "");
  } catch {
    return "Fuente externa";
  }
}

function extractFailureMessages(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw.map((item) => {
    if (typeof item === "string") {
      return item === "silence_over_3_seconds"
        ? "Silencio detectado mayor a 3 segundos"
        : item;
    }
    if (item && typeof item === "object") {
      const o = item as Record<string, unknown>;
      return String(
        o.message ?? o.reason ?? o.description ?? o.code ?? "Fallo QA",
      );
    }
    return "Fallo técnico QA";
  });
}

// ---------------------------------------------------------------------------
// Supabase Read Query (Server & Browser compatible)
// ---------------------------------------------------------------------------

export async function fetchAprobacionSnapshot(
  supabase: SupabaseClient,
  operationalDate: string = getOperationalDateCST(),
): Promise<AprobacionSnapshot> {
  const fetchedAt = new Date().toISOString();

  const [epRes, authRes] = await Promise.all([
    supabase
      .from("episodes")
      .select(
        "id, episode_date, title, status, panel_version, panel_revision, editorial_selection_mode, editorial_hold, editorial_hold_reason, master_sha256",
      )
      .eq("episode_date", operationalDate)
      .maybeSingle(),
    supabase.auth.getUser(),
  ]);

  if (epRes.error) {
    throw new Error(`No se pudo consultar el episodio: ${epRes.error.message}`);
  }

  let currentAdminName = "Administrador";
  const authUser = authRes.data?.user;
  if (authUser) {
    const { data: myProfile } = await supabase
      .from("profiles")
      .select("full_name, email")
      .eq("id", authUser.id)
      .maybeSingle();
    currentAdminName =
      myProfile?.full_name?.trim() ||
      myProfile?.email ||
      authUser.email ||
      "Administrador";
  }

  if (!epRes.data) {
    return {
      operationalDate,
      fetchedAt,
      episode: null,
      governanceKind: "no_episode",
      canSign: false,
      signDisabledReason: "No existe un episodio registrado para esta fecha.",
      canReleaseHold: false,
      activeSignature: null,
      news: [],
      segments: [],
      qa: {
        passed: false,
        checkedAt: null,
        blockingFailures: [],
        checks: {
          audio: "pending",
          lipSync: "pending",
          silences: "pending",
          format: "pending",
        },
      },
      costs: { totalUsd: 0, llmUsd: 0, ttsUsd: 0, renderUsd: 0, otherUsd: 0 },
      history: [],
      currentAdminName,
    };
  }

  const epRow = epRes.data;

  const [
    renderRes,
    masterRes,
    qaRes,
    sigRes,
    approvalsRes,
    newsRes,
    scriptRes,
    segmentsRes,
    costsRes,
    auditRes,
  ] = await Promise.all([
    supabase
      .from("render_jobs")
      .select("id, resolution, status, output_asset_id, created_at")
      .eq("episode_id", epRow.id)
      .eq("panel_version", epRow.panel_version)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase
      .from("media_assets")
      .select("id, storage_key, sha256, duration_seconds, created_at")
      .eq("episode_id", epRow.id)
      .eq("asset_type", "master")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase
      .from("qa_results")
      .select("id, passed, blocking_failures, created_at")
      .eq("episode_id", epRow.id)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase
      .from("publication_signatures")
      .select("id, artifact_sha256, signed_by, signed_at, release_render")
      .eq("episode_id", epRow.id)
      .maybeSingle(),
    supabase
      .from("episode_approvals")
      .select("id, approved_by, approved_at, decision, notes, release_hash")
      .eq("episode_id", epRow.id)
      .order("approved_at", { ascending: false }),
    supabase
      .from("news_items")
      .select("id, headline, summary, source_url, metadata")
      .eq("episode_id", epRow.id)
      .order("collected_at", { ascending: true }),
    supabase
      .from("episode_scripts")
      .select("id, version")
      .eq("episode_id", epRow.id)
      .eq("is_current", true)
      .maybeSingle(),
    supabase
      .from("script_segments")
      .select(
        "id, script_id, segment_number, title, primary_character, tone, is_tragic, duration_seconds",
      )
      .eq("episode_id", epRow.id)
      .order("segment_number", { ascending: true }),
    supabase
      .from("cost_ledger")
      .select("provider, operation, estimated_cost")
      .eq("episode_id", epRow.id),
    supabase
      .from("audit_logs")
      .select("id, actor_id, action, metadata, created_at")
      .eq("entity_type", "episode")
      .eq("entity_id", epRow.id)
      .in("action", ["final", "hold", "regenerate", "sign_episode"])
      .order("created_at", { ascending: false })
      .limit(30),
  ]);

  const latestRender = renderRes.data;
  const masterAsset = masterRes.data;
  const latestQa = qaRes.data;
  const signatureRow = sigRes.data;
  const approvalRows = approvalsRes.data ?? [];
  const auditRows = auditRes.data ?? [];

  // Resolve profile names for all actors involved
  const actorIds = new Set<string>();
  if (signatureRow?.signed_by) actorIds.add(signatureRow.signed_by);
  for (const a of approvalRows) {
    if (a.approved_by) actorIds.add(a.approved_by);
  }
  for (const log of auditRows) {
    if (log.actor_id) actorIds.add(log.actor_id);
    const prevSig = (log.metadata as Record<string, unknown> | null)
      ?.previous_signature as Record<string, unknown> | null | undefined;
    if (prevSig && typeof prevSig.signed_by === "string") {
      actorIds.add(prevSig.signed_by);
    }
  }

  const profileMap = new Map<string, string>();
  if (actorIds.size > 0) {
    const { data: profiles } = await supabase
      .from("profiles")
      .select("id, full_name, email")
      .in("id", Array.from(actorIds));
    for (const p of profiles ?? []) {
      profileMap.set(p.id, p.full_name?.trim() || p.email || "Administrador");
    }
  }

  const masterSha256 = epRow.master_sha256 || masterAsset?.sha256 || null;
  const masterPreviewUrl =
    masterAsset?.storage_key && /^https?:\/\//i.test(masterAsset.storage_key)
      ? masterAsset.storage_key
      : null;

  const episode: AprobacionEpisodeContext = {
    id: epRow.id,
    episodeDate: epRow.episode_date,
    title: epRow.title ?? null,
    status: epRow.status as EpisodeDbStatus,
    panelVersion: epRow.panel_version,
    panelRevision: epRow.panel_revision ?? 1,
    editorialSelectionMode:
      epRow.editorial_selection_mode as EditorialSelectionMode,
    editorialHold: Boolean(epRow.editorial_hold),
    editorialHoldReason: epRow.editorial_hold_reason ?? null,
    masterSha256,
    masterStorageKey: masterAsset?.storage_key ?? null,
    masterDurationSeconds:
      masterAsset?.duration_seconds !== null &&
      masterAsset?.duration_seconds !== undefined
        ? Number(masterAsset.duration_seconds)
        : null,
    masterResolution: latestRender?.resolution ?? "1280x720",
    masterPreviewUrl,
    latestRenderId: latestRender?.id ?? null,
    scriptVersion: scriptRes.data?.version ?? null,
  };

  // QA summary
  const blockingFailures = extractFailureMessages(latestQa?.blocking_failures);
  const qaExists = Boolean(latestQa?.id);
  const qaPassed = Boolean(latestQa?.passed) && blockingFailures.length === 0;
  const joinedFailures = blockingFailures.join(" ").toLowerCase();

  const qa: DossierQaItem = {
    passed: qaPassed,
    checkedAt: latestQa?.created_at ?? null,
    blockingFailures,
    checks: {
      audio: !qaExists
        ? "pending"
        : joinedFailures.includes("audio") ||
            joinedFailures.includes("tts") ||
            joinedFailures.includes("lufs")
          ? "fail"
          : "pass",
      lipSync: !qaExists
        ? "pending"
        : joinedFailures.includes("lip") || joinedFailures.includes("sync")
          ? "fail"
          : "pass",
      silences: !qaExists
        ? "pending"
        : joinedFailures.includes("silenc")
          ? "fail"
          : "pass",
      format: !qaExists
        ? "pending"
        : !qaPassed &&
            !joinedFailures.includes("audio") &&
            !joinedFailures.includes("lip") &&
            !joinedFailures.includes("silenc")
          ? "fail"
          : "pass",
    },
  };

  // Selected news items for dossier
  const news: DossierNewsItem[] = (newsRes.data ?? [])
    .filter((n) => {
      const meta = (n.metadata ?? {}) as Record<string, unknown>;
      const st = String(meta.status ?? "").toLowerCase();
      return st === "approved" || st === "selected";
    })
    .map((n) => {
      const meta = (n.metadata ?? {}) as Record<string, unknown>;
      const evalObj = (meta.evaluation ?? {}) as Record<string, unknown>;
      const rawOrder = meta.segment_order;
      return {
        id: n.id,
        headline: n.headline,
        summary: n.summary ?? null,
        sourceUrl: n.source_url,
        sourceName:
          (typeof meta.source_name === "string" && meta.source_name.trim()) ||
          (typeof meta.sourceName === "string" && meta.sourceName.trim()) ||
          extractHost(n.source_url),
        segmentOrder: typeof rawOrder === "number" ? rawOrder : null,
        isTragic: Boolean(
          meta.is_tragic ??
            meta.isTragic ??
            evalObj.is_tragic ??
            evalObj.isTragic,
        ),
        selectionOrigin:
          meta.auto_selected_at_0430 ||
          epRow.editorial_selection_mode === "auto_absence"
            ? ("auto_0430" as const)
            : ("human" as const),
      };
    })
    .sort((a, b) => (a.segmentOrder ?? 99) - (b.segmentOrder ?? 99));

  // Segments from active script
  const segments: DossierSegmentItem[] = (segmentsRes.data ?? [])
    .filter((s) => (scriptRes.data ? s.script_id === scriptRes.data.id : true))
    .map((s) => ({
      id: s.id,
      segmentNumber: s.segment_number,
      title: s.title,
      primaryCharacter: s.primary_character,
      tone: s.tone,
      isTragic: Boolean(s.is_tragic),
      durationSeconds: s.duration_seconds,
    }));

  // Costs breakdown
  let llmUsd = 0;
  let ttsUsd = 0;
  let renderUsd = 0;
  let otherUsd = 0;
  for (const row of costsRes.data ?? []) {
    const amount = Number(row.estimated_cost ?? 0);
    const prov = String(row.provider ?? "").toLowerCase();
    const op = String(row.operation ?? "").toLowerCase();
    if (prov.includes("gemini") || prov.includes("google") || op.includes("script")) {
      llmUsd += amount;
    } else if (prov.includes("eleven") || op.includes("tts")) {
      ttsUsd += amount;
    } else if (
      prov.includes("render") ||
      prov.includes("ffmpeg") ||
      prov.includes("runpod") ||
      prov.includes("modal") ||
      op.includes("render")
    ) {
      renderUsd += amount;
    } else {
      otherUsd += amount;
    }
  }
  const costs: DossierCostSummary = {
    totalUsd: llmUsd + ttsUsd + renderUsd + otherUsd,
    llmUsd,
    ttsUsd,
    renderUsd,
    otherUsd,
  };

  // Active signature
  const activeSignature = signatureRow
    ? {
        id: signatureRow.id,
        sha256: signatureRow.artifact_sha256,
        signedAt: signatureRow.signed_at,
        signedByName:
          profileMap.get(signatureRow.signed_by) ?? "Administrador",
        matchesMaster: Boolean(
          masterSha256 &&
            signatureRow.artifact_sha256.toLowerCase() ===
              masterSha256.toLowerCase(),
        ),
      }
    : null;

  // Build Signature & Revocation History
  const history: SignatureHistoryRow[] = [];

  if (activeSignature) {
    const finalAudit = auditRows.find((a) => a.action === "final");
    const scopeArr = Array.isArray(
      (finalAudit?.metadata as Record<string, unknown> | null)?.scope,
    )
      ? ((finalAudit?.metadata as Record<string, unknown>).scope as string[])
      : [];

    history.push({
      id: activeSignature.id,
      revisionLabel: `v${episode.panelRevision}`,
      sha256: activeSignature.sha256,
      adminName: activeSignature.signedByName,
      timestamp: activeSignature.signedAt,
      status: "Vigente",
      scope: scopeArr,
      notes: approvalRows[0]?.notes ?? null,
    });
  }

  for (const log of auditRows) {
    if (log.action !== "regenerate" && log.action !== "hold") continue;
    const meta = (log.metadata ?? {}) as Record<string, unknown>;
    const prevSig = meta.previous_signature as Record<string, unknown> | null;
    if (!prevSig || typeof prevSig.artifact_sha256 !== "string") continue;

    const revNum = typeof meta.revision === "number" ? meta.revision : null;
    history.push({
      id: `revoked-${log.id}`,
      revisionLabel: revNum ? `v${revNum}` : "Anterior",
      sha256: prevSig.artifact_sha256,
      adminName:
        typeof prevSig.signed_by === "string"
          ? (profileMap.get(prevSig.signed_by) ?? "Administrador")
          : "Administrador",
      timestamp:
        typeof prevSig.signed_at === "string"
          ? prevSig.signed_at
          : log.created_at,
      status:
        log.action === "regenerate"
          ? "Revocada por regeneración"
          : "Revocada por retención",
      scope: [],
      notes: typeof meta.reason === "string" ? meta.reason : null,
    });
  }

  // Governance banner & sign eligibility
  let governanceKind: GovernanceBannerKind = "in_production";
  if (
    activeSignature?.matchesMaster ||
    episode.status === "published"
  ) {
    governanceKind = "approved_signed";
  } else if (episode.status === "qa_failed" || (qaExists && !qaPassed)) {
    governanceKind = "qa_blocked";
  } else if (episode.editorialHold) {
    governanceKind =
      episode.editorialSelectionMode === "auto_absence"
        ? "held_auto_0430"
        : "held_manual";
  } else if (
    qaPassed &&
    masterSha256 &&
    ["qa_passed", "pending_approval", "approved"].includes(episode.status)
  ) {
    governanceKind = "pending_approval";
  }

  let signDisabledReason: string | null = null;
  if (episode.status === "published") {
    signDisabledReason = "El episodio ya fue publicado.";
  } else if (activeSignature?.matchesMaster) {
    signDisabledReason = "Esta versión ya cuenta con firma criptográfica vigente.";
  } else if (episode.editorialHold) {
    signDisabledReason =
      "Debes levantar la retención editorial antes de firmar la aprobación final.";
  } else if (!qaPassed) {
    signDisabledReason =
      "El QA técnico debe estar aprobado sin bloqueos para habilitar la firma.";
  } else if (!masterSha256 || !episode.latestRenderId) {
    signDisabledReason =
      "Aún no existe un maestro ensamblado con hash SHA-256 para esta versión.";
  }

  const canSign = signDisabledReason === null;
  const canReleaseHold =
    episode.editorialHold &&
    ["held", "qa_passed"].includes(episode.status);

  return {
    operationalDate,
    fetchedAt,
    episode,
    governanceKind,
    canSign,
    signDisabledReason,
    canReleaseHold,
    activeSignature,
    news,
    segments,
    qa,
    costs,
    history,
    currentAdminName,
  };
}

// ---------------------------------------------------------------------------
// Typed Mutation Helpers (via authenticated server route /api/aprobacion)
// ---------------------------------------------------------------------------

export type AprobacionMutationPayload =
  | {
      action: "sign_final";
      episodeId: string;
      versionId: string;
      sha256: string;
      scope: PublishScopeChannel[];
      confirm: boolean;
      notes?: string;
    }
  | {
      action: "hold_episode";
      episodeId: string;
      versionId: string;
      reason: string;
    }
  | {
      action: "release_hold";
      episodeId: string;
      versionId: string;
      reason: string;
    };

export interface AprobacionMutationResult {
  ok: boolean;
  message: string;
}

export async function mutateAprobacion(
  payload: AprobacionMutationPayload,
): Promise<AprobacionMutationResult> {
  const response = await fetch("/api/aprobacion", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });

  const body = (await response.json().catch(() => ({}))) as {
    message?: string;
    error?: string;
  };

  if (!response.ok) {
    throw new Error(
      body.error || body.message || "No se pudo ejecutar la acción de aprobación.",
    );
  }

  return {
    ok: true,
    message: body.message || "Acción registrada en el expediente.",
  };
}
