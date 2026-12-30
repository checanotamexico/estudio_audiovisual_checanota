import type { SupabaseClient } from "@supabase/supabase-js";

export type ArchiveCategory = "finales" | "intermedios" | "maestros";
export type MediaKindFilter = "all" | "video" | "audio" | "image";

export interface ArchiveAssetRecord {
  id: string;
  episodeId: string;
  episodeDate: string | null;
  episodeTitle: string | null;
  panelRevision: number | null;
  panelVersion: string | null;
  category: ArchiveCategory;
  assetType: string;
  mediaKind: Exclude<MediaKindFilter, "all">;
  fileName: string;
  storageKey: string;
  sha256: string;
  integrityVerified: boolean;
  sizeBytes: number | null;
  durationSeconds: number | null;
  createdAt: string;
}

export interface ArchivosSnapshot {
  fetchedAt: string;
  assets: ArchiveAssetRecord[];
  countsByCategory: {
    finales: number;
    intermedios: number;
    maestros: number;
  };
  availableDates: string[];
}

function classifyCategory(
  assetType: string,
  storageKey: string,
): ArchiveCategory {
  if (assetType === "master" || storageKey.startsWith("finales/")) {
    return "finales";
  }
  if (
    storageKey.startsWith("maestros/") ||
    assetType === "character" ||
    assetType === "background"
  ) {
    return "maestros";
  }
  return "intermedios";
}

function classifyMediaKind(
  assetType: string,
  storageKey: string,
): Exclude<MediaKindFilter, "all"> {
  const lower = storageKey.toLowerCase();
  if (
    assetType === "audio" ||
    /\.(mp3|wav|m4a|ogg|aac)$/.test(lower)
  ) {
    return "audio";
  }
  if (
    assetType === "graphic" ||
    assetType === "character" ||
    assetType === "background" ||
    /\.(png|jpg|jpeg|webp|svg|glb)$/.test(lower)
  ) {
    return "image";
  }
  return "video";
}

export function formatBytes(bytes: number | null): string {
  if (bytes === null || !Number.isFinite(bytes) || bytes <= 0) return "—";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export async function fetchArchivosSnapshot(
  supabase: SupabaseClient,
): Promise<ArchivosSnapshot> {
  const fetchedAt = new Date().toISOString();

  const [assetsRes, episodesRes] = await Promise.all([
    supabase
      .from("media_assets")
      .select(
        "id, episode_id, asset_type, storage_key, sha256, duration_seconds, metadata, created_at",
      )
      .order("created_at", { ascending: false })
      .limit(200),
    supabase
      .from("episodes")
      .select("id, episode_date, title, panel_version, panel_revision, master_sha256")
      .order("episode_date", { ascending: false })
      .limit(60),
  ]);

  if (assetsRes.error) {
    throw new Error(`No se pudieron consultar los archivos: ${assetsRes.error.message}`);
  }

  const epMap = new Map<
    string,
    {
      episode_date: string;
      title: string | null;
      panel_version: string;
      panel_revision: number;
      master_sha256: string | null;
    }
  >();

  const dateSet = new Set<string>();
  for (const ep of episodesRes.data ?? []) {
    epMap.set(ep.id, ep);
    dateSet.add(ep.episode_date);
  }

  const assets: ArchiveAssetRecord[] = (assetsRes.data ?? []).map((row) => {
    const ep = epMap.get(row.episode_id);
    const meta = (row.metadata ?? {}) as Record<string, unknown>;
    const rawSize = meta.size_bytes ?? meta.sizeBytes ?? meta.size;
    const sizeBytes =
      typeof rawSize === "number" && Number.isFinite(rawSize) ? rawSize : null;
    const fileName = row.storage_key.split("/").pop() || row.storage_key;
    const hasValidHash = /^[a-f0-9]{64}$/i.test(row.sha256 || "");
    const integrityVerified =
      hasValidHash &&
      (row.asset_type !== "master" ||
        !ep?.master_sha256 ||
        ep.master_sha256.toLowerCase() === row.sha256.toLowerCase());

    return {
      id: row.id,
      episodeId: row.episode_id,
      episodeDate: ep?.episode_date ?? null,
      episodeTitle: ep?.title ?? null,
      panelRevision: ep?.panel_revision ?? null,
      panelVersion: ep?.panel_version ?? null,
      category: classifyCategory(row.asset_type, row.storage_key),
      assetType: row.asset_type,
      mediaKind: classifyMediaKind(row.asset_type, row.storage_key),
      fileName,
      storageKey: row.storage_key,
      sha256: row.sha256,
      integrityVerified,
      sizeBytes,
      durationSeconds:
        row.duration_seconds !== null ? Number(row.duration_seconds) : null,
      createdAt: row.created_at,
    };
  });

  return {
    fetchedAt,
    assets,
    countsByCategory: {
      finales: assets.filter((a) => a.category === "finales").length,
      intermedios: assets.filter((a) => a.category === "intermedios").length,
      maestros: assets.filter((a) => a.category === "maestros").length,
    },
    availableDates: Array.from(dateSet),
  };
}

export async function requestSignedAssetUrl(
  assetId: string,
  disposition: "inline" | "attachment",
): Promise<{ url: string; fileName: string }> {
  const response = await fetch("/api/archivos", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ assetId, disposition }),
  });

  const body = (await response.json().catch(() => ({}))) as {
    url?: string;
    fileName?: string;
    error?: string;
  };

  if (!response.ok || !body.url) {
    throw new Error(
      body.error ||
        "No se pudo generar la URL firmada en Cloudflare R2 para este archivo.",
    );
  }

  return {
    url: body.url,
    fileName: body.fileName || "archivo",
  };
}
