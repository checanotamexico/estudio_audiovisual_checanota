import { GoogleGenAI } from "@google/genai";
import type { NormalizedNewsItem } from "./news.js";
import type { EpisodeScript } from "./script.js";
import { validateScript } from "./script.js";

function required(name: string): string {
  const value = process.env[name];

  if (!value) {
    throw new Error(`GEMINI_CONFIG_MISSING: ${name}`);
  }

  return value;
}

export function buildGeminiRules(news: NormalizedNewsItem[]): string[] {
  const hasMourning = news.some((item) => {
    const ev = item.metadata?.evaluation as { isMourning?: boolean } | undefined;
    return Boolean(ev?.isMourning);
  });

  const rules = [
    "Devuelve únicamente JSON válido.",
    "Usa exactamente 5 segmentos.",
    "Usa exactamente 8 personajes distintos en todo el episodio.",
    "La duración total debe estar entre 840 y 960 segundos.",
    "No inventes hechos que no aparezcan en las noticias.",
    "Prioriza noticias locales del Estado de México (local_edomex) en el primer segmento.",
  ];

  if (hasMourning) {
    rules.push(
      "ALERTA LUCTUOSA ACTIVA: Existe al menos una noticia de fallecimiento o tragedia. Aplica tono estrictamente sobrio, respetuoso y sin humor ni sátira en los segmentos luctuosos.",
    );
  }

  return rules;
}

export class GeminiScriptGenerator {
  private readonly client = new GoogleGenAI({
    apiKey: required("GEMINI_API_KEY"),
  });

  private readonly model =
    process.env.GEMINI_MODEL ?? "gemini-2.5-flash";

  async generate(news: NormalizedNewsItem[]): Promise<EpisodeScript> {
    if (news.length === 0) {
      throw new Error("SCRIPT_GENERATION_FAILED: no news items received");
    }

    const response = await this.client.models.generateContent({
      model: this.model,
      contents: JSON.stringify({
        task: "Genera el guion diario de El Michinoticiero.",
        rules: buildGeminiRules(news),
        news,
      }),
      config: {
        responseMimeType: "application/json",
      },
    });

    const text = response.text;

    if (!text) {
      throw new Error("SCRIPT_GENERATION_FAILED: empty Gemini response");
    }

    let script: EpisodeScript;

    try {
      script = JSON.parse(text) as EpisodeScript;
    } catch {
      throw new Error("SCRIPT_GENERATION_FAILED: invalid JSON response");
    }

    validateScript(script);
    return script;
  }
}
