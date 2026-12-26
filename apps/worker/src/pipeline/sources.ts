import { createHash } from "node:crypto";
import {
  detectMourning,
  evaluateNewsItem,
  type EvaluatedNewsItem,
} from "./editorial-evaluator.js";

export type EditorialRegion =
  | "cdmx"
  | "edomex"
  | "queretaro"
  | "national"
  | "international";

export type VerificationStatus =
  | "verified"
  | "partially_verified"
  | "unverified"
  | "contradicted"
  | "conflicted";

export type EditorialTone =
  | "sobrio"
  | "informativo"
  | "informativo_agil"
  | "analitico"
  | "cercano"
  | "ludico"
  | "deportivo";

export type SourceType =
  | "primary"
  | "independent_secondary"
  | "statement"
  | "rumor"
  | "comment";

export type IdentifiableSource = {
  sourceId: string;
  url: string;
  publisher: string;
  domain: string;
  sourceType: SourceType;
  originAgency?: string | null;
  supportsClaim?: boolean;
  publishedAt: string | null;
  accessedAt: string;
};

export type EditorialProposalInput = {
  newsId?: string;
  sourceUrl: string;
  publisher?: string;
  sourceType?: SourceType;
  originAgency?: string | null;
  supportsClaim?: boolean;
  headline: string;
  summary?: string | null;
  publishedAt?: string | null;
  accessedAt?: string;
  sources?: Array<{
    url: string;
    publisher?: string;
    sourceType?: SourceType;
    originAgency?: string | null;
    supportsClaim?: boolean;
    publishedAt?: string | null;
    accessedAt?: string;
  }>;
  metadata?: Record<string, unknown>;
};

export type VerifiedProposal = EvaluatedNewsItem & {
  newsId: string;
  editorialRegion: EditorialRegion;
  verificationStatus: VerificationStatus;
  sources: IdentifiableSource[];
  isTragic: boolean;
  recommendedCharacter: string;
  tone: EditorialTone;
  prohibitedElements: string[];
  recommendation: "include" | "contextualize" | "hold" | "reject";
  reason: string;
};

export type RejectedProposal = {
  headline: string;
  sourceUrl: string;
  reason: string;
};

const EDOMEX_TERMS = [
  "estado de mexico", "edomex", "toluca", "san mateo atenco", "metepec",
  "naucalpan", "tlalnepantla", "ecatepec", "nezahualcoyotl", "texcoco",
  "lerma", "zinacantepec", "valle de toluca",
];

const CDMX_TERMS = [
  "cdmx", "ciudad de mexico", "metro cdmx", "metrobus", "alcaldia",
  "zocalo", "iztapalapa", "coyoacan", "benito juarez", "cuauhtemoc",
  "jefa de gobierno", "gobierno capitalino",
];

const QUERETARO_TERMS = [
  "queretaro", "corregidora", "el marques", "san juan del rio",
  "sierra gorda", "acueducto de queretaro",
];

const NATIONAL_TERMS = [
  "mexico", "senado", "diputados", "banxico", "inegi", "sep", "imss",
  "pemex", "cfe", "monterrey", "guadalajara", "puebla", "scjn", "ine",
  "secretaria de", "gobierno federal",
];

const EXTRA_TRAGIC_TERMS = [
  "desaparecida", "desaparecido", "lesiones graves", "suicidio",
  "victima", "duelo", "derrumbe", "explosion", "incendio fatal",
  "accidente mortal", "siniestro fatal",
];

function stripAccents(text: string): string {
  return text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

export function classifyEditorialRegion(text: string): EditorialRegion {
  const clean = stripAccents(text);
  if (EDOMEX_TERMS.some((term) => clean.includes(term))) return "edomex";
  if (CDMX_TERMS.some((term) => clean.includes(term))) return "cdmx";
  if (QUERETARO_TERMS.some((term) => clean.includes(term))) return "queretaro";
  if (NATIONAL_TERMS.some((term) => clean.includes(term))) return "national";
  return "international";
}

export function detectTragicEditorial(text: string): boolean {
  if (detectMourning(text)) return true;
  const clean = stripAccents(text);
  return EXTRA_TRAGIC_TERMS.some((term) => clean.includes(term));
}

function isOfficialDomain(hostname: string): boolean {
  const host = hostname.toLowerCase();
  return (
    host.endsWith(".gob.mx") ||
    host.endsWith(".gov") ||
    host.endsWith(".edu.mx") ||
    host.endsWith(".org.mx") ||
    host === "banxico.org.mx" ||
    host === "inegi.org.mx"
  );
}

function makeSourceId(url: string, publisher: string): string {
  const hash = createHash("sha256")
    .update(`${url.trim().toLowerCase()}|${publisher.trim().toLowerCase()}`, "utf8")
    .digest("hex")
    .slice(0, 12);
  return `src_${hash}`;
}

function makeNewsId(contentHash: string): string {
  return `news_${contentHash.slice(0, 12)}`;
}

function parseIdentifiableSource(
  raw: {
    url: string;
    publisher?: string;
    sourceType?: SourceType;
    originAgency?: string | null;
    supportsClaim?: boolean;
    publishedAt?: string | null;
    accessedAt?: string;
  },
  fallbackAccessedAt: string,
): IdentifiableSource {
  let parsed: URL;
  try {
    parsed = new URL(raw.url.trim());
  } catch {
    throw new Error(`SOURCE_UNVERIFIED: invalid URL "${raw.url}"`);
  }

  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    throw new Error(`SOURCE_UNVERIFIED: unsupported protocol "${parsed.protocol}"`);
  }

  if (!parsed.hostname || !parsed.hostname.includes(".")) {
    throw new Error(`SOURCE_UNVERIFIED: unidentifiable hostname "${parsed.hostname}"`);
  }

  let normalizedPublishedAt: string | null = null;
  if (raw.publishedAt) {
    const parsedDate = new Date(raw.publishedAt);
    if (Number.isNaN(parsedDate.getTime())) {
      throw new Error(`SOURCE_UNVERIFIED: invalid publishedAt "${raw.publishedAt}"`);
    }
    normalizedPublishedAt = parsedDate.toISOString();
  }

  const accessedDate = new Date(raw.accessedAt ?? fallbackAccessedAt);
  if (Number.isNaN(accessedDate.getTime())) {
    throw new Error("SOURCE_UNVERIFIED: invalid accessedAt");
  }

  const publisher = (raw.publisher?.trim() || parsed.hostname).trim();
  const inferredType: SourceType =
    raw.sourceType ??
    (isOfficialDomain(parsed.hostname) ? "primary" : "independent_secondary");

  return {
    sourceId: makeSourceId(parsed.toString(), publisher),
    url: parsed.toString(),
    publisher,
    domain: parsed.hostname.toLowerCase(),
    sourceType: inferredType,
    originAgency: raw.originAgency?.trim() || null,
    supportsClaim: raw.supportsClaim ?? true,
    publishedAt: normalizedPublishedAt,
    accessedAt: accessedDate.toISOString(),
  };
}

function recommendCharacterAndTone(
  text: string,
  region: EditorialRegion,
  isTragic: boolean,
): { character: string; tone: EditorialTone } {
  if (isTragic) {
    return { character: "anchor_01", tone: "sobrio" };
  }
  const clean = stripAccents(text);
  if (clean.includes("clima") || clean.includes("lluvia") || clean.includes("temperatura")) {
    return { character: "anchor_02", tone: "informativo" };
  }
  if (clean.includes("futbol") || clean.includes("liga mx") || clean.includes("deporte") || clean.includes("seleccion")) {
    return { character: "reporter_02", tone: "deportivo" };
  }
  if (clean.includes("senado") || clean.includes("banxico") || clean.includes("economia") || clean.includes("inflacion") || clean.includes("reforma")) {
    return { character: "analyst_01", tone: "analitico" };
  }
  if (clean.includes("festival") || clean.includes("cine") || clean.includes("tendencia") || clean.includes("musica")) {
    return { character: "comic_01", tone: "ludico" };
  }
  if (clean.includes("falso") || clean.includes("rumor") || clean.includes("desmiente") || clean.includes("verificacion")) {
    return { character: "narrator_01", tone: "informativo" };
  }
  if (region === "queretaro" || clean.includes("cultura") || clean.includes("feria") || clean.includes("tradicion")) {
    return { character: "guest_01", tone: "cercano" };
  }
  if (region === "edomex" || region === "cdmx") {
    return { character: "reporter_01", tone: "cercano" };
  }
  return { character: "anchor_01", tone: "informativo" };
}

export function verifyAndEvaluateProposals(
  inputs: EditorialProposalInput[],
  options: { now?: Date } = {},
): {
  verified: VerifiedProposal[];
  rejected: RejectedProposal[];
  sourceCatalog: Map<string, IdentifiableSource & { newsId: string; contentHash: string }>;
} {
  const accessedAt = (options.now ?? new Date()).toISOString();
  const verified: VerifiedProposal[] = [];
  const rejected: RejectedProposal[] = [];
  const sourceCatalog = new Map<
    string,
    IdentifiableSource & { newsId: string; contentHash: string }
  >();

  for (const input of inputs) {
    try {
      const evaluated = evaluateNewsItem({
        sourceUrl: input.sourceUrl,
        headline: input.headline,
        summary: input.summary,
        publishedAt: input.publishedAt,
        metadata: input.metadata,
      });

      const normalizedTopUrl = new URL(input.sourceUrl.trim()).toString();
      const extraSources = input.sources ?? [];
      const topAlreadyListed = extraSources.some((s) => {
        try {
          return new URL(s.url.trim()).toString() === normalizedTopUrl;
        } catch {
          return false;
        }
      });

      const rawSources = [
        ...(topAlreadyListed
          ? []
          : [
              {
                url: input.sourceUrl,
                publisher: input.publisher,
                sourceType: input.sourceType,
                originAgency: input.originAgency,
                supportsClaim: input.supportsClaim,
                publishedAt: input.publishedAt,
                accessedAt: input.accessedAt,
              },
            ]),
        ...extraSources,
      ];

      const dedupSources = new Map<string, IdentifiableSource>();
      for (const rawSource of rawSources) {
        const parsed = parseIdentifiableSource(rawSource, accessedAt);
        dedupSources.set(parsed.sourceId, parsed);
      }
      const sources = [...dedupSources.values()];
      const onlyRumors = sources.every((s) => s.sourceType === "rumor" || s.sourceType === "comment");

      if (onlyRumors) {
        rejected.push({
          headline: input.headline || "(sin titular)",
          sourceUrl: input.sourceUrl || "",
          reason: "SOURCE_UNVERIFIED: solo fuentes de rumor o comentario sin respaldo primario ni secundario",
        });
        continue;
      }

      const supportingSources = sources.filter((s) => s.supportsClaim !== false);
      const contradictingSources = sources.filter((s) => s.supportsClaim === false);

      if (supportingSources.length === 0 && contradictingSources.length > 0) {
        rejected.push({
          headline: input.headline || "(sin titular)",
          sourceUrl: input.sourceUrl || "",
          reason: "SOURCE_CONTRADICTED: todas las fuentes citadas contradicen la afirmación",
        });
        continue;
      }

      // Independence check: two outlets republishing the same wire/originAgency count as 1 origin
      const distinctIndependentOrigins = new Set(
        supportingSources.map((s) =>
          s.originAgency
            ? `origin:${stripAccents(s.originAgency)}`
            : `domain:${s.domain}`,
        ),
      );
      const hasPrimary = supportingSources.some((s) => s.sourceType === "primary");

      const verificationStatus: VerificationStatus =
        contradictingSources.length > 0
          ? "conflicted"
          : distinctIndependentOrigins.size >= 2 || hasPrimary
            ? "verified"
            : "partially_verified";

      const combinedText = `${evaluated.headline} ${evaluated.summary ?? ""}`;
      const editorialRegion = classifyEditorialRegion(combinedText);
      const isTragic = detectTragicEditorial(combinedText);
      const { character, tone } = recommendCharacterAndTone(
        combinedText,
        editorialRegion,
        isTragic,
      );

      let score = evaluated.evaluation.editorialScore;
      if (editorialRegion === "edomex" || editorialRegion === "cdmx" || editorialRegion === "queretaro") {
        score = Math.min(100, Math.max(score, 85));
      }
      if (verificationStatus === "verified") {
        score = Math.min(100, score + 10);
      } else {
        score = Math.max(40, score - 10);
      }

      const newsId = input.newsId?.trim() || makeNewsId(evaluated.contentHash);
      const prohibitedElements = isTragic
        ? ["humor", "muletilla", "especulacion", "lenguaje_grafico"]
        : [];

      const proposal: VerifiedProposal = {
        ...evaluated,
        newsId,
        editorialRegion,
        verificationStatus,
        sources,
        isTragic,
        recommendedCharacter: character,
        tone,
        prohibitedElements,
        recommendation: verificationStatus === "verified" ? "include" : "contextualize",
        reason: isTragic
          ? "Nota luctuosa/sensible verificada: asignada obligatoriamente a anchor_01 (Gatalina Ríos) con tono sobrio."
          : `Propuesta ${verificationStatus} (${editorialRegion}) con ${sources.length} fuente(s) identificable(s).`,
        evaluation: {
          ...evaluated.evaluation,
          isMourning: isTragic,
          tone: isTragic ? "sobrio" : evaluated.evaluation.tone,
          allowHumor: !isTragic,
          editorialScore: score,
        },
        metadata: {
          ...evaluated.metadata,
          newsId,
          editorialRegion,
          verificationStatus,
          isTragic,
          recommendedCharacter: character,
          tone,
          prohibitedElements,
          sources,
          evaluation: {
            ...evaluated.evaluation,
            isMourning: isTragic,
            tone: isTragic ? "sobrio" : evaluated.evaluation.tone,
            allowHumor: !isTragic,
            editorialScore: score,
          },
        },
      };

      for (const source of sources) {
        sourceCatalog.set(source.sourceId, {
          ...source,
          newsId,
          contentHash: proposal.contentHash,
        });
      }

      verified.push(proposal);
    } catch (error: unknown) {
      rejected.push({
        headline: input.headline || "(sin titular)",
        sourceUrl: input.sourceUrl || "",
        reason: error instanceof Error ? error.message : String(error),
      });
    }
  }

  verified.sort((a, b) => b.evaluation.editorialScore - a.evaluation.editorialScore);

  return { verified, rejected, sourceCatalog };
}

function extractXmlTag(block: string, tag: string): string | null {
  const cdataRegex = new RegExp(`<${tag}[^>]*><!\\[CDATA\\[([\\s\\S]*?)\\]\\]></${tag}>`, "i");
  const cdataMatch = block.match(cdataRegex);
  if (cdataMatch?.[1]) return cdataMatch[1].trim();

  const plainRegex = new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`, "i");
  const plainMatch = block.match(plainRegex);
  if (plainMatch?.[1]) {
    return plainMatch[1]
      .replace(/<[^>]+>/g, " ")
      .replace(/&amp;/g, "&")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&quot;/g, "\"")
      .replace(/\s+/g, " ")
      .trim();
  }
  return null;
}

export function parseRssFeedXml(xml: string, fallbackPublisher: string, accessedAt: string): EditorialProposalInput[] {
  const items: EditorialProposalInput[] = [];
  const itemMatches = xml.match(/<item\b[\s\S]*?<\/item>/gi) ?? [];

  for (const block of itemMatches) {
    const headline = extractXmlTag(block, "title");
    const sourceUrl = extractXmlTag(block, "link");
    const summary = extractXmlTag(block, "description");
    const publishedAt = extractXmlTag(block, "pubDate");
    const publisher = extractXmlTag(block, "source") ?? fallbackPublisher;

    if (!headline || !sourceUrl) continue;

    items.push({
      headline,
      sourceUrl,
      summary,
      publisher,
      publishedAt,
      accessedAt,
    });
  }

  return items;
}

export async function fetchProposalsFromFeeds(
  feedUrls: string[],
  options: {
    fetchImpl?: typeof fetch;
    now?: Date;
    timeoutMs?: number;
  } = {},
): Promise<EditorialProposalInput[]> {
  const fetchImpl = options.fetchImpl ?? fetch;
  const accessedAt = (options.now ?? new Date()).toISOString();
  const timeoutMs = options.timeoutMs ?? 10_000;
  const all: EditorialProposalInput[] = [];

  for (const feedUrl of feedUrls) {
    const parsedUrl = new URL(feedUrl);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetchImpl(feedUrl, {
        signal: controller.signal,
        headers: { "user-agent": "ElMichinoticieroWorker/1.0" },
      });
      if (!response.ok) {
        throw new Error(`FEED_FETCH_FAILED: ${feedUrl} returned HTTP ${response.status}`);
      }
      const contentType = response.headers.get("content-type") ?? "";
      const body = await response.text();
      if (contentType.includes("json") || body.trim().startsWith("[") || body.trim().startsWith("{")) {
        const parsed = JSON.parse(body) as EditorialProposalInput[] | { items?: EditorialProposalInput[] };
        const list = Array.isArray(parsed) ? parsed : (parsed.items ?? []);
        all.push(...list.map((item) => ({ ...item, accessedAt: item.accessedAt ?? accessedAt })));
      } else {
        all.push(...parseRssFeedXml(body, parsedUrl.hostname, accessedAt));
      }
    } finally {
      clearTimeout(timer);
    }
  }

  return all;
}

export async function verifySourceReachability(
  sources: IdentifiableSource[],
  options: { fetchImpl?: typeof fetch; timeoutMs?: number } = {},
): Promise<{
  reachable: IdentifiableSource[];
  unreachable: Array<{ sourceId: string; url: string; reason: string }>;
}> {
  const fetchImpl = options.fetchImpl ?? fetch;
  const timeoutMs = options.timeoutMs ?? 8_000;
  const reachable: IdentifiableSource[] = [];
  const unreachable: Array<{ sourceId: string; url: string; reason: string }> = [];

  for (const source of sources) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      let response = await fetchImpl(source.url, {
        method: "HEAD",
        signal: controller.signal,
        headers: { "user-agent": "ElMichinoticieroVerifier/1.0" },
      });
      if (response.status === 405 || response.status === 501) {
        response = await fetchImpl(source.url, {
          method: "GET",
          signal: controller.signal,
          headers: { "user-agent": "ElMichinoticieroVerifier/1.0" },
        });
      }
      if (!response.ok) {
        unreachable.push({
          sourceId: source.sourceId,
          url: source.url,
          reason: `SOURCE_UNREACHABLE: HTTP ${response.status}`,
        });
        continue;
      }
      if (response.body) {
        const text = await response.text();
        if (text.trim().length === 0 && response.headers.get("content-length") === "0") {
          unreachable.push({
            sourceId: source.sourceId,
            url: source.url,
            reason: "SOURCE_UNVERIFIABLE: empty response body",
          });
          continue;
        }
      }
      reachable.push(source);
    } catch (error: unknown) {
      unreachable.push({
        sourceId: source.sourceId,
        url: source.url,
        reason: `SOURCE_UNREACHABLE: ${error instanceof Error ? error.message : String(error)}`,
      });
    } finally {
      clearTimeout(timer);
    }
  }

  return { reachable, unreachable };
}
