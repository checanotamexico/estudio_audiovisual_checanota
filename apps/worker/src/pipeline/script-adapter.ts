import type { NormalizedNewsItem } from "./news.js";
import type { EpisodeScript } from "./script.js";

export const SCRIPT_PROMPT_VERSION = "script-v1";

export type ScriptGenerator = {
  generate(news: NormalizedNewsItem[]): Promise<EpisodeScript>;
};

export class LocalScriptGenerator implements ScriptGenerator {
  async generate(news: NormalizedNewsItem[]): Promise<EpisodeScript> {
    if (news.length === 0) {
      throw new Error("SCRIPT_GENERATION_FAILED: no news items received");
    }

    const firstNews = news[0];

    return {
      version: SCRIPT_PROMPT_VERSION,
      title: "Edición diaria de prueba",
      segments: [
        {
          number: 1,
          title: "Titulares",
          text: firstNews.headline,
          durationSeconds: 180,
          characters: ["anchor_01", "anchor_02"],
          dialogue: [{ character: "anchor_01", text: firstNews.headline }, { character: "anchor_02", text: firstNews.headline }],
        },
        {
          number: 2,
          title: "La noticia principal",
          text: firstNews.summary ?? firstNews.headline,
          durationSeconds: 180,
          characters: ["reporter_01", "reporter_02"],
          dialogue: [{ character: "reporter_01", text: firstNews.summary ?? firstNews.headline }, { character: "reporter_02", text: firstNews.summary ?? firstNews.headline }],
        },
        {
          number: 3,
          title: "Contexto",
          text: `Contexto editorial sobre: ${firstNews.headline}`,
          durationSeconds: 180,
          characters: ["analyst_01", "comic_01"],
          dialogue: [{ character: "analyst_01", text: `Contexto editorial sobre: ${firstNews.headline}` }, { character: "comic_01", text: `Contexto editorial sobre: ${firstNews.headline}` }],
        },
        {
          number: 4,
          title: "Voces del estudio",
          text: "Análisis y comentarios del equipo editorial.",
          durationSeconds: 180,
          characters: ["guest_01"],
          dialogue: [{ character: "guest_01", text: "Análisis y comentarios del equipo editorial." }],
        },
        {
          number: 5,
          title: "Cierre",
          text: "Resumen final y despedida del noticiero.",
          durationSeconds: 180,
          characters: ["narrator_01"],
          dialogue: [{ character: "narrator_01", text: "Resumen final y despedida del noticiero." }],
        },
      ],
    };
  }
}
