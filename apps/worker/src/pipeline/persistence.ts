import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { NormalizedNewsItem } from "./news.js";
import type { EpisodeScript } from "./script.js";

function required(name: string): string {
  const value = process.env[name];

  if (!value) {
    throw new Error(`SUPABASE_CONFIG_MISSING: ${name}`);
  }

  return value;
}

let cachedClient: SupabaseClient | null = null;

function getDefaultSupabaseClient(): SupabaseClient {
  if (!cachedClient) {
    cachedClient = createClient(
      required("SUPABASE_URL"),
      required("SUPABASE_SERVICE_ROLE_KEY"),
      {
        auth: {
          autoRefreshToken: false,
          persistSession: false,
        },
      },
    );
  }
  return cachedClient;
}

export async function saveNewsItems(
  episodeId: string,
  news: NormalizedNewsItem[],
  db: SupabaseClient = getDefaultSupabaseClient(),
): Promise<Array<{ id: string; content_hash: string; source_url: string; headline: string }>> {
  const rows = news.map((item) => ({
    episode_id: episodeId,
    source_url: item.sourceUrl,
    headline: item.headline,
    summary: item.summary,
    published_at: item.publishedAt,
    content_hash: item.contentHash,
    metadata: item.metadata,
  }));

  const { error } = await db
    .from("news_items")
    .upsert(rows, {
      onConflict: "episode_id,content_hash",
      ignoreDuplicates: true,
    });

  if (error) {
    throw new Error(`NEWS_PERSISTENCE_FAILED: ${error.message}`);
  }

  const { data: persisted, error: selectError } = await db
    .from("news_items")
    .select("id, content_hash, source_url, headline")
    .eq("episode_id", episodeId);

  if (selectError) {
    throw new Error(`NEWS_PERSISTENCE_READ_FAILED: ${selectError.message}`);
  }

  return (persisted ?? []) as Array<{
    id: string;
    content_hash: string;
    source_url: string;
    headline: string;
  }>;
}

export async function saveEpisodeScript(
  episodeId: string,
  script: EpisodeScript,
  options: {
    version?: number;
    selectionMode?: "recommended" | "human" | "auto_absence";
    model?: string | null;
    inputHash?: string | null;
    outputHash?: string | null;
    metadata?: Record<string, unknown>;
    db?: SupabaseClient;
  } = {},
): Promise<{ id: string; version: number }> {
  const db = options.db ?? getDefaultSupabaseClient();
  const version = options.version ?? 1;
  const totalDurationSeconds = script.segments.reduce(
    (sum, seg) => sum + seg.durationSeconds,
    0,
  );
  const toneSummary = Object.fromEntries(
    script.segments.map((seg) => [
      `segment_${seg.number}`,
      {
        primaryCharacter: seg.primaryCharacter ?? seg.characters[0],
        tone: seg.tone ?? "informativo",
        isTragic: Boolean(seg.isTragic),
        durationSeconds: seg.durationSeconds,
      },
    ]),
  );

  // Demote previous current versions before promoting the new version
  const { error: demoteError } = await db
    .from("episode_scripts")
    .update({ is_current: false })
    .eq("episode_id", episodeId)
    .neq("version", version);

  if (demoteError) {
    throw new Error(`SCRIPT_VERSION_DEMOTE_FAILED: ${demoteError.message}`);
  }

  const { data, error } = await db
    .from("episode_scripts")
    .upsert(
      {
        episode_id: episodeId,
        version,
        is_current: true,
        selection_mode: options.selectionMode ?? "recommended",
        total_duration_seconds: totalDurationSeconds,
        model: options.model ?? null,
        input_hash: options.inputHash ?? null,
        output_hash: options.outputHash ?? null,
        tone_summary: toneSummary,
        content: script,
        prompt_version: script.version,
        status: "draft",
        metadata: options.metadata ?? {},
      },
      {
        onConflict: "episode_id,version",
      },
    )
    .select("id, version")
    .single();

  if (error || !data) {
    throw new Error(`SCRIPT_PERSISTENCE_FAILED: ${error?.message ?? "no data"}`);
  }

  return data as { id: string; version: number };
}
