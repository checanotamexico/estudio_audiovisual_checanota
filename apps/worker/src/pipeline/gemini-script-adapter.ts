import { createHash } from "node:crypto";
import { GoogleGenAI, Type, type Schema } from "@google/genai";
import type { NormalizedNewsItem } from "./news.js";
import type { EpisodeScript, ScriptDurationEstimate } from "./script.js";
import { validateEditorialScript, validateScript } from "./script.js";
import type { VerifiedProposal } from "./sources.js";

export const EDITORIAL_PROMPT_ID = "P-01-04-editorial-script";
export const EDITORIAL_PROMPT_VERSION = "script-v2";

export type GeminiUsageMetrics = {
  inputTokens: number;
  outputTokens: number;
  estimatedCostUsd: number;
};

export type EditorialGenerationResult = {
  script: EpisodeScript;
  model: string;
  promptId: string;
  promptVersion: string;
  inputHash: string;
  outputHash: string;
  usage: GeminiUsageMetrics;
  durationEstimate: ScriptDurationEstimate;
  providerAttempts: number;
};

export type GeminiRawResponse = {
  text: string;
  inputTokens?: number;
  outputTokens?: number;
};

export type GeminiTransport = (request: {
  model: string;
  contents: string;
}) => Promise<GeminiRawResponse>;

function required(name: string): string {
  const value = process.env[name];

  if (!value) {
    throw new Error(`GEMINI_CONFIG_MISSING: ${name}`);
  }

  return value;
}

function sha256(value: string): string {
  return createHash("sha256").update(value, "utf8").digest("hex");
}

function isTransientProviderError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return /(429|500|502|503|504|timeout|ETIMEDOUT|ECONNRESET|ENOTFOUND|UNAVAILABLE|RESOURCE_EXHAUSTED|fetch failed)/i.test(
    message,
  );
}

export function estimateGeminiFlashCostUsd(
  inputTokens: number,
  outputTokens: number,
): number {
  const inputCost = (Math.max(0, inputTokens) / 1_000_000) * 0.15;
  const outputCost = (Math.max(0, outputTokens) / 1_000_000) * 0.60;
  return Number((inputCost + outputCost).toFixed(6));
}

export function buildGeminiRules(news: NormalizedNewsItem[]): string[] {
  const hasMourning = news.some((item) => {
    const ev = item.metadata?.evaluation as { isMourning?: boolean } | undefined;
    return Boolean(ev?.isMourning || item.metadata?.isTragic);
  });

  const rules = [
    "Devuelve únicamente JSON válido sin Markdown.",
    "Usa exactamente 5 segmentos numerados del 1 al 5.",
    "Usa exactamente los 8 personajes canónicos: anchor_01, anchor_02, reporter_01, reporter_02, analyst_01, comic_01, guest_01, narrator_01.",
    "La duración total efectiva del diálogo hablado debe estar entre 840 y 960 segundos (~2050 a 2350 palabras en español mexicano).",
    "No inventes hechos, cifras ni fuentes que no aparezcan en las propuestas recibidas.",
    "Prioriza noticias locales del Estado de México (local_edomex / edomex), CDMX y Querétaro en los primeros segmentos.",
    "Cada segmento debe incluir primaryCharacter, tone, isTragic, newsIds y claims con sourceIds exactos pertenecientes a las noticias de ese segmento.",
  ];

  if (hasMourning) {
    rules.push(
      "ALERTA LUCTUOSA ACTIVA: Existe al menos una noticia de fallecimiento o tragedia. Asigna obligatoriamente primaryCharacter='anchor_01' (Gatalina Ríos), tone='sobrio', isTragic=true y cero humor ni sátira en los segmentos luctuosos.",
    );
  }

  return rules;
}

const EDITORIAL_SCRIPT_RESPONSE_SCHEMA: Schema = {
  type: Type.OBJECT,
  required: ["version", "title", "segments"],
  properties: {
    version: { type: Type.STRING },
    title: { type: Type.STRING },
    segments: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        required: [
          "number",
          "title",
          "primaryCharacter",
          "tone",
          "isTragic",
          "durationSeconds",
          "newsIds",
          "characters",
          "text",
          "dialogue",
          "claims",
        ],
        properties: {
          number: { type: Type.INTEGER },
          title: { type: Type.STRING },
          primaryCharacter: { type: Type.STRING },
          tone: { type: Type.STRING },
          isTragic: { type: Type.BOOLEAN },
          durationSeconds: { type: Type.INTEGER },
          newsIds: { type: Type.ARRAY, items: { type: Type.STRING } },
          characters: { type: Type.ARRAY, items: { type: Type.STRING } },
          text: { type: Type.STRING },
          dialogue: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              required: ["character", "text"],
              properties: {
                character: { type: Type.STRING },
                text: { type: Type.STRING },
              },
            },
          },
          claims: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              required: ["text", "type", "character", "sourceIds"],
              properties: {
                text: { type: Type.STRING },
                type: { type: Type.STRING },
                character: { type: Type.STRING },
                sourceIds: { type: Type.ARRAY, items: { type: Type.STRING } },
              },
            },
          },
        },
      },
    },
  },
};

export function createGoogleGenAiTransport(apiKey?: string): GeminiTransport {
  const resolvedKey = apiKey ?? required("GEMINI_API_KEY");
  const client = new GoogleGenAI({ apiKey: resolvedKey });

  return async ({ model, contents }) => {
    const response = await client.models.generateContent({
      model,
      contents,
      config: {
        responseMimeType: "application/json",
        responseSchema: EDITORIAL_SCRIPT_RESPONSE_SCHEMA,
        temperature: 0.3,
        maxOutputTokens: 24576,
      },
    });

    return {
      text: response.text ?? "",
      inputTokens: response.usageMetadata?.promptTokenCount ?? 0,
      outputTokens: response.usageMetadata?.candidatesTokenCount ?? 0,
    };
  };
}

export class GeminiScriptGenerator {
  private readonly transport: GeminiTransport | null;
  private readonly model: string;
  private readonly maxAttempts: number;
  private readonly retryDelayMs: number;

  constructor(
    options: {
      transport?: GeminiTransport;
      model?: string;
      apiKey?: string;
      maxAttempts?: number;
      retryDelayMs?: number;
    } = {},
  ) {
    this.model = options.model ?? process.env.GEMINI_MODEL ?? "gemini-3.5-flash-lite";
    this.maxAttempts = Math.max(1, options.maxAttempts ?? 3);
    this.retryDelayMs = Math.max(0, options.retryDelayMs ?? 250);
    if (options.transport) {
      this.transport = options.transport;
    } else if (options.apiKey || process.env.GEMINI_API_KEY) {
      this.transport = createGoogleGenAiTransport(options.apiKey);
    } else {
      this.transport = null;
    }
  }

  private getTransport(): GeminiTransport {
    if (!this.transport) {
      return createGoogleGenAiTransport();
    }
    return this.transport;
  }

  private async invokeWithRetry(contents: string): Promise<{
    response: GeminiRawResponse;
    attempts: number;
  }> {
    let lastError: unknown;
    for (let attempt = 1; attempt <= this.maxAttempts; attempt += 1) {
      try {
        const response = await this.getTransport()({
          model: this.model,
          contents,
        });
        return { response, attempts: attempt };
      } catch (error: unknown) {
        lastError = error;
        if (!isTransientProviderError(error) || attempt === this.maxAttempts) {
          if (isTransientProviderError(error)) {
            throw new Error(
              `GEMINI_PROVIDER_UNAVAILABLE: failed after ${attempt} attempt(s): ${
                error instanceof Error ? error.message : String(error)
              }`,
            );
          }
          throw error;
        }
        if (this.retryDelayMs > 0) {
          await new Promise((resolve) =>
            setTimeout(resolve, this.retryDelayMs * attempt),
          );
        }
      }
    }
    throw lastError;
  }

  async generate(news: NormalizedNewsItem[]): Promise<EpisodeScript> {
    if (news.length === 0) {
      throw new Error("SCRIPT_GENERATION_FAILED: no news items received");
    }

    const payload = JSON.stringify({
      task: "Genera el guion diario de El Michinoticiero.",
      rules: buildGeminiRules(news),
      news,
    });

    const { response } = await this.invokeWithRetry(payload);

    if (!response.text.trim()) {
      throw new Error("SCRIPT_GENERATION_FAILED: empty Gemini response");
    }

    let script: EpisodeScript;
    try {
      script = JSON.parse(response.text) as EpisodeScript;
    } catch {
      throw new Error("SCRIPT_GENERATION_FAILED: invalid JSON response");
    }

    validateScript(script);
    return script;
  }

  async generateEditorial(
    proposals: VerifiedProposal[],
    options: { episodeDate: string; selectionMode: string; cast?: ReturnType<typeof import("./cast.js").castForScript> },
  ): Promise<EditorialGenerationResult> {
    if (proposals.length === 0) {
      throw new Error("SCRIPT_GENERATION_FAILED: no verified proposals received");
    }

    const validSourceIds = new Set<string>();
    const validNewsIds = new Set<string>();
    const tragicNewsIds = new Set<string>();
    const newsSourceMap = new Map<string, Set<string>>();
    const sourceSupportsMap = new Map<string, boolean>();

    const compactProposals = proposals.map((p) => {
      validNewsIds.add(p.newsId);
      if (p.isTragic) tragicNewsIds.add(p.newsId);
      const itemSourceIds = new Set<string>();
      for (const src of p.sources) {
        validSourceIds.add(src.sourceId);
        itemSourceIds.add(src.sourceId);
        sourceSupportsMap.set(src.sourceId, src.supportsClaim !== false);
      }
      newsSourceMap.set(p.newsId, itemSourceIds);
      return {
        newsId: p.newsId,
        headline: p.headline,
        summary: p.summary,
        region: p.editorialRegion,
        verificationStatus: p.verificationStatus,
        editorialScore: p.evaluation.editorialScore,
        isTragic: p.isTragic,
        recommendedCharacter: p.recommendedCharacter,
        tone: p.tone,
        sources: p.sources.map((s) => ({
          sourceId: s.sourceId,
          publisher: s.publisher,
          url: s.url,
          publishedAt: s.publishedAt,
          accessedAt: s.accessedAt,
        })),
      };
    });

    const tragicProposals = compactProposals.filter((p) => p.isTragic);
    const regularProposals = compactProposals.filter((p) => !p.isTragic);
    const pickRegular = (idx: number) =>
      regularProposals[idx % Math.max(1, regularProposals.length)] ?? compactProposals[0];

    const segmentPlan = [
      {
        segmentNumber: 1,
        primaryCharacter: "anchor_01",
        characters: ["anchor_01", "anchor_02"],
        isTragic: tragicProposals.length > 0,
        requiredTone: tragicProposals.length > 0 ? "sobrio" : "informativo",
        assignedNewsIds:
          tragicProposals.length > 0
            ? tragicProposals.map((p) => p.newsId)
            : [pickRegular(0).newsId],
      },
      {
        segmentNumber: 2,
        primaryCharacter: "reporter_01",
        characters: ["reporter_01", "reporter_02"],
        isTragic: false,
        requiredTone: "cercano",
        assignedNewsIds: [pickRegular(tragicProposals.length > 0 ? 0 : 1).newsId],
      },
      {
        segmentNumber: 3,
        primaryCharacter: "analyst_01",
        characters: ["analyst_01", "comic_01"],
        isTragic: false,
        requiredTone: "analitico",
        assignedNewsIds: [pickRegular(tragicProposals.length > 0 ? 1 : 2).newsId],
      },
      {
        segmentNumber: 4,
        primaryCharacter: "guest_01",
        characters: ["guest_01"],
        isTragic: false,
        requiredTone: "cercano",
        assignedNewsIds: [pickRegular(tragicProposals.length > 0 ? 2 : 3).newsId],
      },
      {
        segmentNumber: 5,
        primaryCharacter: "narrator_01",
        characters: ["narrator_01"],
        isTragic: false,
        requiredTone: "informativo",
        assignedNewsIds: [pickRegular(tragicProposals.length > 0 ? 3 : 4).newsId],
      },
    ];

    const payload = JSON.stringify({
      promptId: EDITORIAL_PROMPT_ID,
      promptVersion: EDITORIAL_PROMPT_VERSION,
      episodeDate: options.episodeDate,
      selectionMode: options.selectionMode,
      task: "Redacta el guion estructurado de 5 segmentos y 8 personajes de El Michinoticiero en español mexicano siguiendo EXACTAMENTE segmentPlan, con duración efectiva de 840 a 960 segundos (~2050 palabras totales en dialogue) y cada afirmación enlazada únicamente a los sourceIds de assignedNewsIds de ESE segmento.",
      segmentPlan,
      approvedCast: options.cast,
      continuity: "Usa las fichas como datos de caracterización. La función vigente prevalece sobre la biografía. Solo hablan los personajes del plan. El clima pertenece a Brisa, no a Madame.",
      rules: [
        ...buildGeminiRules(proposals),
        "Respeta EXACTAMENTE segmentPlan: para cada segmento 1..5 usa exactamente sus characters, primaryCharacter, isTragic, requiredTone y assignedNewsIds.",
        "REQUISITO CRÍTICO DE EXTENSIÓN: El episodio dura 15 minutos reales (840 a 960 segundos). Cada uno de los 5 segmentos DEBE tener exactamente 4 turnos en segment.dialogue y CADA turno debe medir entre 80 y 92 palabras en español mexicano (total por segmento: 360 a 400 palabras; total del episodio: 1950 a 2150 palabras; NUNCA exceder 2180 palabras).",
        "En segment.claims, cada claim.sourceIds DEBE contener únicamente sourceId(s) exactos pertenecientes a los assignedNewsIds de ESE mismo segmento.",
        "Valores permitidos para tone: sobrio, informativo, informativo_agil, analitico, cercano, ludico, deportivo. Valores permitidos para claim.type: fact, statement, version, analysis, opinion.",
      ],
      requiredOutputFormat: {
        version: EDITORIAL_PROMPT_VERSION,
        title: "string",
        segments: [
          {
            number: "1..5",
            title: "string",
            primaryCharacter: "anchor_01 | reporter_01 | analyst_01 | guest_01 | narrator_01",
            tone: "sobrio | informativo | analitico | cercano | ludico | deportivo",
            isTragic: "boolean (true obligatorio si cubre noticia con isTragic=true, con primaryCharacter='anchor_01' y tone='sobrio')",
            durationSeconds: 180,
            newsIds: ["exact newsId from proposals"],
            characters: ["canonical character keys"],
            text: "resumen narrativo del segmento",
            dialogue: [{ character: "canonical character key from segment.characters", text: "parlamento amplio en español mexicano" }],
            claims: [{ text: "afirmación verificable", type: "fact | statement | version | analysis | opinion", character: "canonical character key", sourceIds: ["exact sourceId belonging to segment.newsIds"] }],
          },
        ],
      },
      proposals: compactProposals,
    });

    const inputHash = sha256(payload);
    let currentPayload = payload;
    let totalInputTokens = 0;
    let totalOutputTokens = 0;
    let totalAttempts = 0;
    let finalOutputHash = "";
    let script!: EpisodeScript;
    let durationEstimate!: ScriptDurationEstimate;

    for (let revision = 1; revision <= 3; revision += 1) {
      const { response, attempts } = await this.invokeWithRetry(currentPayload);
      totalAttempts += attempts;

      if (!response.text.trim()) {
        throw new Error("SCRIPT_GENERATION_FAILED: empty Gemini response");
      }

      totalInputTokens +=
        response.inputTokens && response.inputTokens > 0
          ? response.inputTokens
          : Math.ceil(currentPayload.length / 4);
      totalOutputTokens +=
        response.outputTokens && response.outputTokens > 0
          ? response.outputTokens
          : Math.ceil(response.text.length / 4);
      finalOutputHash = sha256(response.text);

      try {
        script = JSON.parse(response.text) as EpisodeScript;
      } catch {
        throw new Error("SCRIPT_GENERATION_FAILED: invalid JSON response");
      }

      try {
        durationEstimate = validateEditorialScript(script, {
          validSourceIds,
          validNewsIds,
          tragicNewsIds,
          newsSourceMap,
          sourceSupportsMap,
          enforceNarrativeDuration: true,
        });
        break;
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err);
        if (
          revision < 3 &&
          (msg.startsWith("EDITORIAL_INSUFFICIENT_SCRIPT_DURATION:") ||
            msg.startsWith("EDITORIAL_SEGMENT_DURATION_MISMATCH:") ||
            msg.startsWith("EDITORIAL_MOURNING_VIOLATION:"))
        ) {
          currentPayload = JSON.stringify({
            instruction: `CORRECCIÓN OBLIGATORIA (revisión ${revision}): tu borrador anterior falló validación (${msg}). Si excedió 960 s RECORTA aproximadamente 20% de cada parlamento hasta quedar en ~2050 palabras totales (~85 palabras por turno en 4 turnos por segmento). Si quedó debajo de 840 s AMPLÍA hasta ~2050 palabras totales. Respeta EXACTAMENTE segmentPlan, newsIds, sourceIds, 5 segmentos y 8 personajes sin inventar hechos.`,
            segmentPlan,
            previousDraft: script,
            proposals: compactProposals,
          });
          continue;
        }
        throw err;
      }
    }

    return {
      script,
      model: this.model,
      promptId: EDITORIAL_PROMPT_ID,
      promptVersion: script.version || EDITORIAL_PROMPT_VERSION,
      inputHash,
      outputHash: finalOutputHash,
      usage: {
        inputTokens: totalInputTokens,
        outputTokens: totalOutputTokens,
        estimatedCostUsd: estimateGeminiFlashCostUsd(totalInputTokens, totalOutputTokens),
      },
      durationEstimate,
      providerAttempts: totalAttempts,
    };
  }
}

function buildBroadcastSegmentDialogue(params: {
  episodeDate: string;
  segmentNumber: number;
  news: {
    headline: string;
    summary: string | null;
    region: string;
    isTragic: boolean;
    sources: Array<{ sourceId: string; publisher: string; url: string }>;
  };
  characters: string[];
  roleLead: string;
  roleSupport?: string;
}): Array<{ character: string; text: string }> {
  const { episodeDate, segmentNumber, news, characters, roleLead, roleSupport } = params;
  const primaryPub = news.sources[0]?.publisher ?? "la fuente oficial consultada";
  const allPubs = news.sources.map((s) => s.publisher).join(" y ");
  const summary = news.summary ?? news.headline;

  if (news.isTragic) {
    // Sober, respectful, zero humor, zero graphic language, ~430 words (~180s at 2.35–2.45 wps)
    return [
      {
        character: characters[0],
        text: `Buenos días. Iniciamos la edición del ${episodeDate} de El Michinoticiero con una información verificada que abordamos con sobriedad y respeto editorial. De acuerdo con el comunicado oficial difundido por ${primaryPub}, se confirmó el siguiente hecho: ${news.headline}. ${summary} En este espacio mantenemos el compromiso de distinguir con precisión los hechos confirmados de cualquier versión no comprobada. Hasta el corte de las cuatro treinta de la mañana, hora del centro de México, la información verificada proviene directamente de ${allPubs}, sin que existan datos adicionales confirmados sobre investigaciones en curso ni elementos que ameriten especulación. Para la audiencia de la región ${news.region}, reiteramos que toda actualización será informada únicamente cuando exista confirmación documental de las autoridades competentes. Acompañamos con respeto a familiares, colegas y a la comunidad afectada, evitando cualquier adjetivo innecesario, rumor o detalle gráfico. Recordamos que el expediente editorial de esta edición conserva la referencia exacta de consulta y la fecha de publicación del documento oficial para transparencia total ante nuestra audiencia.`,
      },
      {
        character: characters[1] ?? characters[0],
        text: `Gracias, Gatalina. En complemento estricto a esta cobertura de servicio público para la fecha ${episodeDate}, revisamos únicamente la información oficial y verificable disponible para la población de ${news.region}. A partir de lo reportado por ${allPubs} respecto a ${news.headline}, recordamos a quienes transitan o realizan actividades en la zona mantener atención exclusiva a los canales institucionales de comunicación y a los avisos verificados de protección civil, movilidad y servicios comunitarios. En el bloque informativo de hoy evitamos cualquier comentario festivo o muletilla en respeto a esta nota luctuosa. Asimismo, dejamos constancia de que cualquier dato aún pendiente de confirmación por parte de ${primaryPub} se mantendrá marcado como información en desarrollo hasta recibir una nueva actualización verificada. En los siguientes segmentos continuaremos con el reporte regional, el análisis económico y la verificación de fuentes, manteniendo el rigor documental que guía cada emisión de El Michinoticiero. Seguimos con el desarrollo puntual de la agenda informativa confirmada para hoy.`,
      },
      {
        character: characters[0],
        text: `Antes de pasar al siguiente bloque, reiteramos los puntos confirmados hasta el cierre editorial de este segmento ${segmentNumber}: el titular documentado por ${primaryPub} señala que ${news.headline}, y el resumen oficial indica que ${summary}. Ningún dato adicional fuera de las fuentes registradas ha sido incorporado a este guion. Agradecemos a nuestra audiencia por acompañarnos con atención y respeto; damos paso ahora a la cobertura urbana y de servicios en el siguiente segmento del noticiero.`,
      },
    ];
  }

  if (characters.length === 1) {
    // Single-character segment (~435 words across 3 structured turns -> ~180s)
    return [
      {
        character: characters[0],
        text: `Continuamos en el segmento ${segmentNumber} de El Michinoticiero correspondiente al ${episodeDate}, desde la perspectiva de ${roleLead}. La información verificada que encabeza este espacio proviene de ${allPubs} y corresponde a la cobertura de ${news.region}: ${news.headline}. De acuerdo con el reporte documentado, ${summary} Para entender el alcance real de esta información sin añadir datos no confirmados, es importante revisar qué establece exactamente la fuente primaria consultada antes del corte editorial de la madrugada. En primer lugar, se trata de un hecho confirmado y atribuible a ${primaryPub}, con fecha de publicación verificable y registro íntegro en nuestro expediente de fuentes. Para la audiencia que sigue el noticiero desde el Estado de México, la Ciudad de México y Querétaro, este tipo de actualizaciones resultan relevantes porque impactan directamente la planeación diaria, el acceso a servicios públicos y la toma de decisiones informadas en comunidad.`,
      },
      {
        character: characters[0],
        text: `En una segunda lectura editorial sobre ${news.headline}, conviene separar con claridad lo que constituye un hecho confirmado de lo que corresponde a contexto o seguimiento institucional. Lo confirmado hasta este momento es lo informado oficialmente por ${allPubs}: ${summary} No existen elementos adicionales sin verificar que debamos incorporar ni cifras proyectadas fuera del documento de origen. Cuando una noticia tiene impacto comunitario o regional en ${news.region}, la responsabilidad periodística consiste en ofrecer claridad sobre horarios, alcances y canales oficiales donde las personas pueden consultar actualizaciones posteriores. Por esa razón, en esta edición dejamos vinculada cada afirmación factual con su identificador de fuente dentro del expediente del episodio, de modo que tanto el equipo de guardia como la audiencia puedan auditar el origen de cada dato sin ambigüedades.`,
      },
      {
        character: characters[0],
        text: `Para cerrar este segmento ${segmentNumber}, resumimos los puntos clave verificados para hoy ${episodeDate}: ${news.headline}, respaldado por ${primaryPub}, con el detalle central de que ${summary} Si a lo largo de la jornada las instancias responsables publican ampliaciones o ajustes operativos, serán incorporados en el seguimiento de la siguiente edición una vez que pasen por verificación documental. Seguimos avanzando en la escaleta de El Michinoticiero con información confirmada y transparente para toda nuestra comunidad.`,
      },
    ];
  }

  // Two-character segment (~435 words across 4 natural turns -> ~180s)
  return [
    {
      character: characters[0],
      text: `Entramos al segmento ${segmentNumber} de El Michinoticiero en esta edición del ${episodeDate}, enfocándonos en ${roleLead}. La nota verificada que analizamos corresponde a la región ${news.region} y está respaldada directamente por ${allPubs}: ${news.headline}. De acuerdo con la información oficial consultada para este corte editorial, ${summary} Lo relevante de este reporte es que ofrece información concreta y verificable para la ciudadanía, separando los hechos comprobados de cualquier especulación en redes sociales. En nuestro expediente de fuentes quedó registrada la fecha de publicación y el acceso íntegro al documento de ${primaryPub}.`,
    },
    {
      character: characters[1],
      text: `Así es, y complementando desde ${roleSupport ?? "el análisis en estudio"}, vale la pena subrayar el alcance práctico que tiene esta actualización para nuestra audiencia del ${episodeDate}. Cuando ${primaryPub} difunde un anuncio como ${news.headline}, el impacto cotidiano se refleja en la organización de traslados, tiempos de atención y seguimiento de servicios en ${news.region}. Retomando exclusivamente lo documentado en ${allPubs}, sabemos que ${summary} Mantenernos estrictamente apegados a esa evidencia nos permite explicar el contexto con claridad, sin rellenar tiempo ni atribuir declaraciones que no consten en el registro oficial.`,
    },
    {
      character: characters[0],
      text: `Exactamente. Y para quienes se incorporan en este momento a la transmisión del segmento ${segmentNumber}, recapitulamos los datos confirmados: la fuente ${primaryPub} documentó que ${news.headline}, precisando que ${summary} Todo dato que aún no haya sido confirmado por instancias oficiales permanece fuera del bloque factual y se marca como seguimiento pendiente. De esta manera, la cobertura en ${news.region} conserva utilidad pública, precisión documental y trazabilidad completa en nuestro sistema editorial.`,
    },
    {
      character: characters[1],
      text: `Para concluir este bloque ${segmentNumber} antes de pasar al siguiente segmento de la escaleta, recordamos a la audiencia consultar únicamente los canales verificados de ${allPubs} en caso de requerir actualizaciones durante el transcurso del día ${episodeDate}. Con estos datos confirmados cerramos la intervención y devolvemos la señal al estudio central de El Michinoticiero para continuar con la agenda verificada de hoy.`,
    },
  ];
}

/**
 * Deterministic editorial Gemini response builder used ONLY when running
 * isolated verification / dry-run suites without a live GEMINI_API_KEY.
 * Produces full 15-minute broadcast-length Spanish dialogue (~2,150 words, ~900s).
 */
export function buildDeterministicGeminiTransport(): GeminiTransport {
  return async ({ contents }) => {
    const parsed = JSON.parse(contents) as {
      episodeDate: string;
      selectionMode: string;
      proposals: Array<{
        newsId: string;
        headline: string;
        summary: string | null;
        region: string;
        isTragic: boolean;
        tone: string;
        sources: Array<{ sourceId: string; publisher: string; url: string }>;
      }>;
    };

    const proposals = parsed.proposals;
    const tragic = proposals.find((p) => p.isTragic) ?? null;
    const nonTragic = proposals.filter((p) => !p.isTragic);
    const pick = (idx: number) =>
      nonTragic[idx % Math.max(1, nonTragic.length)] ?? proposals[0];

    const seg1News = tragic ?? pick(0);
    const seg2News = pick(tragic ? 0 : 1);
    const seg3News = pick(tragic ? 1 : 2);
    const seg4News = pick(tragic ? 2 : 3);
    const seg5News = pick(tragic ? 3 : 4);

    const seg1Dialogue = buildBroadcastSegmentDialogue({
      episodeDate: parsed.episodeDate,
      segmentNumber: 1,
      news: seg1News,
      characters: ["anchor_01", "anchor_02"],
      roleLead: "apertura editorial y titulares locales",
      roleSupport: "servicio público y clima informativo",
    });

    const seg2Dialogue = buildBroadcastSegmentDialogue({
      episodeDate: parsed.episodeDate,
      segmentNumber: 2,
      news: seg2News,
      characters: ["reporter_01", "reporter_02"],
      roleLead: "cobertura en calle y movilidad regional",
      roleSupport: "agenda comunitaria y seguimiento urbano",
    });

    const seg3Dialogue = buildBroadcastSegmentDialogue({
      episodeDate: parsed.episodeDate,
      segmentNumber: 3,
      news: seg3News,
      characters: ["analyst_01", "comic_01"],
      roleLead: "análisis económico e institucional",
      roleSupport: "conversación pública e impacto cotidiano",
    });

    const seg4Dialogue = buildBroadcastSegmentDialogue({
      episodeDate: parsed.episodeDate,
      segmentNumber: 4,
      news: seg4News,
      characters: ["guest_01"],
      roleLead: "vida comunitaria y servicios regionales",
    });

    const seg5Dialogue = buildBroadcastSegmentDialogue({
      episodeDate: parsed.episodeDate,
      segmentNumber: 5,
      news: seg5News,
      characters: ["narrator_01"],
      roleLead: "verificación documental y cierre editorial",
    });

    const script: EpisodeScript = {
      version: EDITORIAL_PROMPT_VERSION,
      title: `El Michinoticiero · Edición ${parsed.episodeDate} (${parsed.selectionMode})`,
      segments: [
        {
          number: 1,
          title: tragic ? "Apertura y nota luctuosa verificada" : "Apertura y titulares locales",
          primaryCharacter: "anchor_01",
          tone: tragic ? "sobrio" : "informativo",
          isTragic: Boolean(tragic),
          durationSeconds: 180,
          newsIds: [seg1News.newsId],
          characters: ["anchor_01", "anchor_02"],
          text: seg1Dialogue.map((d) => d.text).join(" "),
          dialogue: seg1Dialogue,
          claims: [
            {
              text: seg1News.headline,
              type: "fact",
              character: "anchor_01",
              sourceIds: seg1News.sources.map((s) => s.sourceId),
            },
          ],
        },
        {
          number: 2,
          title: "Cobertura regional y reporte en calle",
          primaryCharacter: "reporter_01",
          tone: "cercano",
          isTragic: false,
          durationSeconds: 180,
          newsIds: [seg2News.newsId],
          characters: ["reporter_01", "reporter_02"],
          text: seg2Dialogue.map((d) => d.text).join(" "),
          dialogue: seg2Dialogue,
          claims: [
            {
              text: seg2News.summary ?? seg2News.headline,
              type: "fact",
              character: "reporter_01",
              sourceIds: seg2News.sources.map((s) => s.sourceId),
            },
          ],
        },
        {
          number: 3,
          title: "Contexto nacional y análisis",
          primaryCharacter: "analyst_01",
          tone: "analitico",
          isTragic: false,
          durationSeconds: 180,
          newsIds: [seg3News.newsId],
          characters: ["analyst_01", "comic_01"],
          text: seg3Dialogue.map((d) => d.text).join(" "),
          dialogue: seg3Dialogue,
          claims: [
            {
              text: seg3News.headline,
              type: "statement",
              character: "analyst_01",
              sourceIds: seg3News.sources.map((s) => s.sourceId),
            },
          ],
        },
        {
          number: 4,
          title: "Vida local y comunidad",
          primaryCharacter: "guest_01",
          tone: "cercano",
          isTragic: false,
          durationSeconds: 180,
          newsIds: [seg4News.newsId],
          characters: ["guest_01"],
          text: seg4Dialogue.map((d) => d.text).join(" "),
          dialogue: seg4Dialogue,
          claims: [
            {
              text: seg4News.headline,
              type: "fact",
              character: "guest_01",
              sourceIds: seg4News.sources.map((s) => s.sourceId),
            },
          ],
        },
        {
          number: 5,
          title: "Verificación y cierre editorial",
          primaryCharacter: "narrator_01",
          tone: "informativo",
          isTragic: false,
          durationSeconds: 180,
          newsIds: [seg5News.newsId],
          characters: ["narrator_01"],
          text: seg5Dialogue.map((d) => d.text).join(" "),
          dialogue: seg5Dialogue,
          claims: [
            {
              text: seg5News.headline,
              type: "fact",
              character: "narrator_01",
              sourceIds: seg5News.sources.map((s) => s.sourceId),
            },
          ],
        },
      ],
    };

    const text = JSON.stringify(script);
    return {
      text,
      inputTokens: Math.ceil(contents.length / 4),
      outputTokens: Math.ceil(text.length / 4),
    };
  };
}
