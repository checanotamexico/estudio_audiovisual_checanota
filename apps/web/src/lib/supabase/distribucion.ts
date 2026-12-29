import type { SupabaseClient } from "@supabase/supabase-js";
import {
  getOperationalDateCST,
  type EpisodeDbStatus,
} from "@/lib/supabase/panel";

export type AutoChannelId = "web" | "youtube";
export type SocialChannelId = "tiktok" | "instagram" | "facebook" | "x";

export type ChannelDisplayStatus =
  | "Preparado"
  | "Publicando"
  | "API pendiente"
  | "Publicado"
  | "Error";

export interface AutoChannelCardData {
  id: AutoChannelId;
  name: string;
  subtitle: string;
  jobId: string | null;
  status: ChannelDisplayStatus;
  idempotencyKey: string;
  publishedAt: string | null;
  externalPostId: string | null;
  externalUrl: string | null;
  attemptCount: number;
  lastError: string | null;
  deliveryMode: string;
}

export interface DownloadableAssetItem {
  id: string;
  assetType: string;
  label: string;
  storageKey: string;
  sha256: string;
  durationSeconds: number | null;
  downloadUrl: string | null;
}

export interface SocialPackageCardData {
  id: SocialChannelId;
  name: string;
  formatLabel: string;
  copyText: string;
  hashtags: string;
  assets: DownloadableAssetItem[];
  manualPublished: boolean;
  manualPublishedAt: string | null;
  manualPublishedBy: string | null;
  manualExternalUrl: string | null;
}

export interface DistributionReceiptRow {
  id: string;
  channel: string;
  revisionLabel: string;
  sha256: string;
  idempotencyKey: string;
  externalUrl: string | null;
  externalPostId: string | null;
  publishedAt: string;
  status: string;
  sourceLabel: string;
}

export interface SeoPublishMetadata {
  title: string;
  description: string;
  tags: string;
}

export interface DistribucionEpisodeContext {
  id: string;
  episodeDate: string;
  title: string | null;
  status: EpisodeDbStatus;
  panelVersion: string;
  panelRevision: number;
  masterSha256: string | null;
  masterStorageKey: string | null;
  masterDurationSeconds: number | null;
  hasValidSignature: boolean;
  signedByName: string | null;
  signedAt: string | null;
  signedSha256: string | null;
}

export interface DistribucionSnapshot {
  operationalDate: string;
  fetchedAt: string;
  episode: DistribucionEpisodeContext | null;
  autoChannels: AutoChannelCardData[];
  socialPackages: SocialPackageCardData[];
  receipts: DistributionReceiptRow[];
  seoMetadata: SeoPublishMetadata;
  canRunScheduledPublish: boolean;
}

function formatChapterTimestamp(seconds: number): string {
  const safe = Math.max(0, Math.round(seconds));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

function mapJobStatus(
  rawStatus: string | null | undefined,
  hasValidSignature: boolean,
): ChannelDisplayStatus {
  if (!rawStatus) {
    return hasValidSignature ? "Preparado" : "API pendiente";
  }
  const s = rawStatus.toLowerCase();
  if (s === "published" || s === "done" || s === "succeeded") return "Publicado";
  if (s === "failed" || s === "error") return "Error";
  if (s === "queued" || s === "processing" || s === "running") return "Publicando";
  return "Preparado";
}

function extractReceiptUrl(
  channel: string,
  remotePostId: string | null,
  receipt: Record<string, unknown> | null,
): string | null {
  if (receipt) {
    const candidate = receipt.url ?? receipt.permalink ?? receipt.public_url;
    if (typeof candidate === "string" && /^https?:\/\//i.test(candidate)) {
      return candidate;
    }
  }
  if (remotePostId && /^https?:\/\//i.test(remotePostId)) {
    return remotePostId;
  }
  if (channel === "youtube" && remotePostId && /^[a-zA-Z0-9_-]{8,15}$/.test(remotePostId)) {
    return `https://www.youtube.com/watch?v=${remotePostId}`;
  }
  return null;
}

function buildSeoMetadata(
  episodeDate: string,
  episodeTitle: string | null,
  segments: { segment_number: number; title: string; duration_seconds: number }[],
): SeoPublishMetadata {
  const title =
    episodeTitle?.trim() || `El Michinoticiero · Emisión ${episodeDate}`;

  let cursor = 35; // intro offset
  const chapterLines = ["00:00 Apertura y titulares del día"];
  for (const seg of segments) {
    chapterLines.push(
      `${formatChapterTimestamp(cursor)} Segmento ${seg.segment_number} · ${seg.title}`,
    );
    cursor += Math.max(10, seg.duration_seconds || 120);
  }
  chapterLines.push(`${formatChapterTimestamp(cursor)} Cierre y despedida`);

  const description = [
    `${title} — Resumen informativo diario verificado.`,
    "",
    "Capítulos:",
    ...chapterLines,
    "",
    "Producción editorial · El Michinoticiero.",
  ].join("\n");

  const tags =
    "El Michinoticiero, Noticias México, Resumen diario, Actualidad, Noticias hoy, Checanota";

  return { title, description, tags };
}

function buildSocialCopy(
  channel: SocialChannelId,
  episodeDate: string,
  episodeTitle: string | null,
  segments: { segment_number: number; title: string }[],
): { copyText: string; hashtags: string } {
  const title =
    episodeTitle?.trim() || `El Michinoticiero · Edición ${episodeDate}`;
  const bullets = segments
    .slice(0, 5)
    .map((s) => `• ${s.title}`)
    .join("\n");

  if (channel === "x") {
    const shortBullets = segments
      .slice(0, 3)
      .map((s) => `• ${s.title}`)
      .join("\n");
    return {
      copyText: `${title}\n\n${shortBullets || "Resumen informativo verificado del día."}`,
      hashtags: "#ElMichinoticiero #NoticiasHoy #Mexico",
    };
  }

  if (channel === "tiktok") {
    return {
      copyText: `${title}\nLo más relevante de hoy en formato vertical:\n${bullets || "Resumen informativo verificado del día."}`,
      hashtags:
        "#ElMichinoticiero #NoticiasEnTikTok #MexicoHoy #InformacionVerificada #ResumenDiario",
    };
  }

  if (channel === "instagram") {
    return {
      copyText: `${title}\nArranca el día informado:\n${bullets || "Resumen informativo verificado del día."}`,
      hashtags:
        "#ElMichinoticiero #ReelsNoticias #NoticiasMexico #ResumenMatutino #Checanota",
    };
  }

  return {
    copyText: `${title}\n\nLas noticias verificadas de hoy:\n${bullets || "Resumen informativo verificado del día."}`,
    hashtags:
      "#ElMichinoticiero #NoticiasHoy #Mexico #ResumenInformativo #Checanota",
  };
}

// ---------------------------------------------------------------------------
// Supabase Read Query (Server & Browser compatible)
// ---------------------------------------------------------------------------

export async function fetchDistribucionSnapshot(
  supabase: SupabaseClient,
  operationalDate: string = getOperationalDateCST(),
): Promise<DistribucionSnapshot> {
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
      autoChannels: [],
      socialPackages: [],
      receipts: [],
      seoMetadata: { title: "", description: "", tags: "" },
      canRunScheduledPublish: false,
    };
  }

  const [
    sigRes,
    jobsRes,
    assetsRes,
    scriptRes,
    segmentsRes,
    auditRes,
  ] = await Promise.all([
    supabase
      .from("publication_signatures")
      .select("id, artifact_sha256, signed_by, signed_at")
      .eq("episode_id", epRow.id)
      .maybeSingle(),
    supabase
      .from("distribution_jobs")
      .select(
        "id, channel, artifact_sha256, status, remote_post_id, created_at, idempotency_key, delivery_mode, provider_receipt, attempt_count, last_error, updated_at",
      )
      .eq("episode_id", epRow.id)
      .order("updated_at", { ascending: false }),
    supabase
      .from("media_assets")
      .select(
        "id, asset_type, storage_key, sha256, duration_seconds, created_at",
      )
      .eq("episode_id", epRow.id)
      .order("created_at", { ascending: false }),
    supabase
      .from("episode_scripts")
      .select("id")
      .eq("episode_id", epRow.id)
      .eq("is_current", true)
      .maybeSingle(),
    supabase
      .from("script_segments")
      .select("script_id, segment_number, title, duration_seconds")
      .eq("episode_id", epRow.id)
      .order("segment_number", { ascending: true }),
    supabase
      .from("audit_logs")
      .select("id, actor_id, action, metadata, created_at")
      .eq("entity_type", "episode")
      .eq("entity_id", epRow.id)
      .in("action", ["manual_social_publish", "register_manual_publish"])
      .order("created_at", { ascending: false })
      .limit(30),
  ]);

  const sigRow = sigRes.data;
  const distJobs = jobsRes.data ?? [];
  const rawAssets = assetsRes.data ?? [];
  const activeSegments = (segmentsRes.data ?? []).filter((s) =>
    scriptRes.data ? s.script_id === scriptRes.data.id : true,
  );
  const manualLogs = auditRes.data ?? [];

  const actorIds = new Set<string>();
  if (sigRow?.signed_by) actorIds.add(sigRow.signed_by);
  for (const log of manualLogs) {
    if (log.actor_id) actorIds.add(log.actor_id);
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

  const masterAsset = rawAssets.find((a) => a.asset_type === "master") ?? null;
  const masterSha256 = epRow.master_sha256 || masterAsset?.sha256 || null;

  const hasValidSignature = Boolean(
    sigRow?.artifact_sha256 &&
      masterSha256 &&
      sigRow.artifact_sha256.toLowerCase() === masterSha256.toLowerCase(),
  );

  const episode: DistribucionEpisodeContext = {
    id: epRow.id,
    episodeDate: epRow.episode_date,
    title: epRow.title ?? null,
    status: epRow.status as EpisodeDbStatus,
    panelVersion: epRow.panel_version,
    panelRevision: epRow.panel_revision ?? 1,
    masterSha256,
    masterStorageKey: masterAsset?.storage_key ?? null,
    masterDurationSeconds:
      masterAsset?.duration_seconds !== null &&
      masterAsset?.duration_seconds !== undefined
        ? Number(masterAsset.duration_seconds)
        : null,
    hasValidSignature,
    signedByName: sigRow?.signed_by
      ? (profileMap.get(sigRow.signed_by) ?? "Administrador")
      : null,
    signedAt: sigRow?.signed_at ?? null,
    signedSha256: sigRow?.artifact_sha256 ?? null,
  };

  // Automatic channels: Web & YouTube
  const autoDefinitions: {
    id: AutoChannelId;
    name: string;
    subtitle: string;
  }[] = [
    {
      id: "web",
      name: "Portal Web Oficial",
      subtitle: "Publicación automática en sitio web y feed editorial",
    },
    {
      id: "youtube",
      name: "YouTube Principal",
      subtitle: "Video 16:9 con capítulos, miniatura y descripción SEO",
    },
  ];

  const autoChannels: AutoChannelCardData[] = autoDefinitions.map((def) => {
    const job = distJobs.find((j) => j.channel === def.id) ?? null;
    const receiptObj =
      (job?.provider_receipt as Record<string, unknown> | null) ?? null;
    const externalUrl = job
      ? extractReceiptUrl(def.id, job.remote_post_id ?? null, receiptObj)
      : null;

    return {
      id: def.id,
      name: def.name,
      subtitle: def.subtitle,
      jobId: job?.id ?? null,
      status: mapJobStatus(job?.status, hasValidSignature),
      idempotencyKey:
        job?.idempotency_key ?? `${epRow.panel_version}:${def.id}`,
      publishedAt:
        job?.status === "published" || job?.status === "done"
          ? job.updated_at
          : null,
      externalPostId: job?.remote_post_id ?? null,
      externalUrl,
      attemptCount: job?.attempt_count ?? 0,
      lastError: job?.last_error ?? null,
      deliveryMode: job?.delivery_mode ?? "operational",
    };
  });

  // Downloadable assets from media_assets
  const downloadableAssets: DownloadableAssetItem[] = rawAssets
    .filter((a) => ["master", "graphic", "audio"].includes(a.asset_type))
    .map((a) => ({
      id: a.id,
      assetType: a.asset_type,
      label:
        a.asset_type === "master"
          ? "Video Master (MP4)"
          : a.asset_type === "graphic"
            ? "Portada / Miniatura"
            : "Pista de Audio",
      storageKey: a.storage_key,
      sha256: a.sha256,
      durationSeconds:
        a.duration_seconds !== null ? Number(a.duration_seconds) : null,
      downloadUrl: /^https?:\/\//i.test(a.storage_key) ? a.storage_key : null,
    }));

  // Social packages: TikTok, Instagram Reels, Facebook, X / Twitter
  const socialDefs: {
    id: SocialChannelId;
    name: string;
    formatLabel: string;
  }[] = [
    {
      id: "tiktok",
      name: "TikTok",
      formatLabel: "Video vertical 9:16 + subtítulos + copy",
    },
    {
      id: "instagram",
      name: "Instagram Reels",
      formatLabel: "Reel 9:16 + portada + copy",
    },
    {
      id: "facebook",
      name: "Facebook",
      formatLabel: "Video 16:9 + miniatura + copy",
    },
    {
      id: "x",
      name: "X / Twitter",
      formatLabel: "Clip destacado + hilo corto + enlace",
    },
  ];

  const socialPackages: SocialPackageCardData[] = socialDefs.map((def) => {
    const { copyText, hashtags } = buildSocialCopy(
      def.id,
      epRow.episode_date,
      epRow.title ?? null,
      activeSegments,
    );

    const distJob = distJobs.find((j) => j.channel === def.id) ?? null;
    const manualAudit = manualLogs.find((l) => {
      const m = (l.metadata ?? {}) as Record<string, unknown>;
      return m.channel === def.id;
    });

    const manualMeta = (manualAudit?.metadata ?? {}) as Record<string, unknown>;
    const manualPublished =
      distJob?.status === "published" || Boolean(manualAudit);

    const manualExternalUrl =
      (typeof manualMeta.external_url === "string"
        ? manualMeta.external_url
        : null) ??
      (distJob
        ? extractReceiptUrl(
            def.id,
            distJob.remote_post_id ?? null,
            (distJob.provider_receipt as Record<string, unknown> | null) ?? null,
          )
        : null);

    return {
      id: def.id,
      name: def.name,
      formatLabel: def.formatLabel,
      copyText,
      hashtags,
      assets: downloadableAssets.slice(0, 3),
      manualPublished,
      manualPublishedAt:
        manualAudit?.created_at ??
        (distJob?.status === "published" ? distJob.updated_at : null),
      manualPublishedBy: manualAudit?.actor_id
        ? (profileMap.get(manualAudit.actor_id) ?? "Administrador")
        : null,
      manualExternalUrl,
    };
  });

  // Receipts & Audit History (combining distribution_jobs receipts + manual social receipts)
  const receipts: DistributionReceiptRow[] = [];

  for (const job of distJobs) {
    const receiptObj =
      (job.provider_receipt as Record<string, unknown> | null) ?? null;
    const externalUrl = extractReceiptUrl(
      job.channel,
      job.remote_post_id ?? null,
      receiptObj,
    );
    const sourceLabel =
      receiptObj?.source === "manual_admin_registration"
        ? "Registro manual"
        : "API automática";

    receipts.push({
      id: job.id,
      channel: job.channel,
      revisionLabel: `v${epRow.panel_revision ?? 1}`,
      sha256: job.artifact_sha256,
      idempotencyKey: job.idempotency_key,
      externalUrl,
      externalPostId: job.remote_post_id ?? null,
      publishedAt: job.updated_at,
      status: job.status,
      sourceLabel,
    });
  }

  for (const log of manualLogs) {
    if (log.action !== "manual_social_publish") continue;
    const meta = (log.metadata ?? {}) as Record<string, unknown>;
    const ch = String(meta.channel ?? "social");
    // Avoid duplicating if already in distribution_jobs
    if (receipts.some((r) => r.channel === ch && r.status === "published")) {
      continue;
    }
    receipts.push({
      id: `manual-${log.id}`,
      channel: ch,
      revisionLabel: `v${epRow.panel_revision ?? 1}`,
      sha256:
        typeof meta.sha256 === "string"
          ? meta.sha256
          : (masterSha256 ?? "pendiente"),
      idempotencyKey: `${epRow.panel_version}:${ch}:manual`,
      externalUrl:
        typeof meta.external_url === "string" ? meta.external_url : null,
      externalPostId: null,
      publishedAt: log.created_at,
      status: "published",
      sourceLabel: "Manual (Redes)",
    });
  }

  const seoMetadata = buildSeoMetadata(
    epRow.episode_date,
    epRow.title ?? null,
    activeSegments,
  );

  const canRunScheduledPublish =
    hasValidSignature &&
    autoChannels.some((c) => c.status === "Preparado" || c.status === "Error");

  return {
    operationalDate,
    fetchedAt,
    episode,
    autoChannels,
    socialPackages,
    receipts,
    seoMetadata,
    canRunScheduledPublish,
  };
}

// ---------------------------------------------------------------------------
// Typed Mutation Helpers (via authenticated server route /api/distribucion)
// ---------------------------------------------------------------------------

export type DistribucionMutationPayload =
  | {
      action: "publish_channels";
      episodeId: string;
      versionId: string;
      channels: AutoChannelId[];
    }
  | {
      action: "retry_channel";
      episodeId: string;
      jobId: string;
      channel: AutoChannelId;
    }
  | {
      action: "register_manual";
      episodeId: string;
      channel: AutoChannelId;
      externalUrl: string;
      notes?: string;
    }
  | {
      action: "mark_social_manual";
      episodeId: string;
      channel: SocialChannelId;
      externalUrl?: string;
    };

export interface DistribucionMutationResult {
  ok: boolean;
  message: string;
}

export async function mutateDistribucion(
  payload: DistribucionMutationPayload,
): Promise<DistribucionMutationResult> {
  const response = await fetch("/api/distribucion", {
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
      body.error || body.message || "No se pudo ejecutar la distribución.",
    );
  }

  return {
    ok: true,
    message: body.message || "Distribución actualizada correctamente.",
  };
}
