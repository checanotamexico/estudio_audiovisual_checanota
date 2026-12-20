import { normalizeNewsItem, type NewsInput, type NormalizedNewsItem } from "./news.js";

export type RegionCategory = "local_edomex" | "nacional" | "internacional";

export type EditorialEvaluation = {
  verifiedSource: boolean;
  sourceDomain: string;
  region: RegionCategory;
  isMourning: boolean;
  tone: "sobrio" | "informativo_agil";
  allowHumor: boolean;
  editorialScore: number;
};

export type EvaluatedNewsItem = NormalizedNewsItem & {
  evaluation: EditorialEvaluation;
};

const EDOMEX_KEYWORDS = [
  "estado de mexico", "edomex", "toluca", "san mateo atenco", "metepec",
  "naucalpan", "tlalnepantla", "ecatepec", "nezahualcoyotl", "texcoco",
  "lerma", "zinacantepec", "valle de toluca", "valle de mexico",
];

const MEXICO_KEYWORDS = [
  "mexico", "cdmx", "ciudad de mexico", "senado", "diputados", "banxico",
  "inegi", "sep", "imss", "pemex", "cfe", "monterrey", "guadalajara", "puebla",
];

const MOURNING_KEYWORDS = [
  "fallece", "fallecio", "muere", "murio", "muertos", "fallecidos",
  "victimas mortales", "luto", "deceso", "tragedia", "sismo fatal",
  "desplome", "homicidio", "asesinato", "masacre", "velorio", "sepelio",
];

function stripAccents(text: string): string {
  return text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

export function classifyRegion(text: string): RegionCategory {
  const clean = stripAccents(text);
  if (EDOMEX_KEYWORDS.some((kw) => clean.includes(kw))) return "local_edomex";
  if (MEXICO_KEYWORDS.some((kw) => clean.includes(kw))) return "nacional";
  return "internacional";
}

export function detectMourning(text: string): boolean {
  const clean = stripAccents(text);
  return MOURNING_KEYWORDS.some((kw) => clean.includes(kw));
}

export function evaluateNewsItem(input: NewsInput): EvaluatedNewsItem {
  const base = normalizeNewsItem(input);
  let parsedUrl: URL;
  try {
    parsedUrl = new URL(base.sourceUrl);
  } catch {
    throw new Error(`NEWS_UNVERIFIED_SOURCE: invalid URL "${base.sourceUrl}"`);
  }

  if (parsedUrl.protocol !== "https:" && parsedUrl.protocol !== "http:") {
    throw new Error(`NEWS_UNVERIFIED_SOURCE: unsupported protocol "${parsedUrl.protocol}"`);
  }

  const combinedText = `${base.headline} ${base.summary ?? ""}`;
  const region = classifyRegion(combinedText);
  const isMourning = detectMourning(combinedText);

  let score = 40;
  if (parsedUrl.protocol === "https:") score += 15;
  if (base.summary && base.summary.length >= 30) score += 15;
  if (base.publishedAt) score += 10;
  if (region === "local_edomex") score += 20;
  else if (region === "nacional") score += 10;

  const evaluation: EditorialEvaluation = {
    verifiedSource: true,
    sourceDomain: parsedUrl.hostname,
    region,
    isMourning,
    tone: isMourning ? "sobrio" : "informativo_agil",
    allowHumor: !isMourning,
    editorialScore: Math.min(100, score),
  };

  return {
    ...base,
    metadata: {
      ...base.metadata,
      evaluation,
    },
    evaluation,
  };
}
