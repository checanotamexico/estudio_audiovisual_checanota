import "dotenv/config";
import { createClient } from "@supabase/supabase-js";
import { normalizeNewsItem } from "./news.js";
import { LocalScriptGenerator } from "./script-adapter.js";
import { saveEpisodeScript, saveNewsItems } from "./persistence.js";

async function main() {
  const supabase = createClient(
    process.env.SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    },
  );

  const episodeDate = "2099-01-12";

  const { data: episode, error: episodeError } = await supabase
    .from("episodes")
    .insert({
      episode_date: episodeDate,
      status: "draft",
      title: "Prueba de persistencia vertical",
    })
    .select("id")
    .single();

  if (episodeError || !episode) {
    throw new Error(
      `TEST FAILED: no se creó el episodio: ${episodeError?.message ?? "sin datos"}`,
    );
  }

  try {
    const news = [
      normalizeNewsItem({
        sourceUrl: "https://example.com/persistencia",
        headline: "Noticia persistida de prueba",
        summary: "Resumen persistido de prueba.",
      }),
    ];

    const generator = new LocalScriptGenerator();
    const script = await generator.generate(news);

    await saveNewsItems(episode.id, news);
    await saveEpisodeScript(episode.id, script);

    const { count: newsCount, error: newsError } = await supabase
      .from("news_items")
      .select("id", { count: "exact", head: true })
      .eq("episode_id", episode.id);

    const { count: scriptCount, error: scriptError } = await supabase
      .from("episode_scripts")
      .select("id", { count: "exact", head: true })
      .eq("episode_id", episode.id);

    if (newsError || scriptError) {
      throw new Error(
        `TEST FAILED: no se pudieron consultar los datos: ${
          newsError?.message ?? scriptError?.message
        }`,
      );
    }

    if (newsCount !== 1 || scriptCount !== 1) {
      throw new Error(
        `TEST FAILED: noticias=${newsCount}, guiones=${scriptCount}`,
      );
    }

    console.log("TEST PASSED: noticias y guion persistidos correctamente");
  } finally {
    await supabase.from("episodes").delete().eq("id", episode.id);
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});