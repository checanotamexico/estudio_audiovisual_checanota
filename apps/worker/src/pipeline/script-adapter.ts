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
          characters: ["Michi Uno", "Michi Dos"],
        },
        {
          number: 2,
          title: "La noticia principal",
          text: firstNews.summary ?? firstNews.headline,
          durationSeconds: 180,
          characters: ["Michi Tres", "Michi Cuatro"],
        },
        {
          number: 3,
          title: "Contexto",
          text: `Contexto editorial sobre: ${firstNews.headline}`,
          durationSeconds: 180,
          characters: ["Michi Cinco", "Michi Seis"],
        },
        {
          number: 4,
          title: "Voces del estudio",
          text: "Análisis y comentarios del equipo editorial.",
          durationSeconds: 180,
          characters: ["Michi Siete"],
        },
        {
          number: 5,
          title: "Cierre",
          text: "Resumen final y despedida del noticiero.",
          durationSeconds: 180,
          characters: ["Michi Ocho"],
        },
      ],
    };
  }
}