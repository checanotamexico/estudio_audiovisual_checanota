import { createClient } from "@supabase/supabase-js";
import type { NormalizedNewsItem } from "./news.js";
import type { EpisodeScript } from "./script.js";

function required(name: string): string {
  const value = process.env[name];

  if (!value) {
    throw new Error(`SUPABASE_CONFIG_MISSING: ${name}`);
  }

  return value;
}

const supabase = createClient(
  required("SUPABASE_URL"),
  required("SUPABASE_SERVICE_ROLE_KEY"),
  {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  },
);

export async function saveNewsItems(
  episodeId: string,
  news: NormalizedNewsItem[],
): Promise<void> {
  const rows = news.map((item) => ({
    episode_id: episodeId,
    source_url: item.sourceUrl,
    headline: item.headline,
    summary: item.summary,
    published_at: item.publishedAt,
    content_hash: item.contentHash,
    metadata: item.metadata,
  }));

  const { error } = await supabase
    .from("news_items")
    .upsert(rows, {
      onConflict: "episode_id,content_hash",
      ignoreDuplicates: true,
    });

  if (error) {
    throw new Error(`NEWS_PERSISTENCE_FAILED: ${error.message}`);
  }
}

export async function saveEpisodeScript(
  episodeId: string,
  script: EpisodeScript,
): Promise<void> {
  const { error } = await supabase.from("episode_scripts").upsert(
    {
      episode_id: episodeId,
      version: 1,
      content: script,
      prompt_version: script.version,
      status: "draft",
    },
    {
      onConflict: "episode_id",
    },
  );

  if (error) {
    throw new Error(`SCRIPT_PERSISTENCE_FAILED: ${error.message}`);
  }
}