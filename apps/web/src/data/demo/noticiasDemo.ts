/**
 * Capa de datos demo · Noticias / Bandeja Editorial
 * ---------------------------------------------------
 * Snapshot tipado contra `NoticiasSnapshot` y reducer puro de acciones
 * manuales (agregar, editar, descartar, seleccionar, reordenar, confirmar
 * corte). El estado lo persiste el demoStore en localStorage.
 */

import {
  DEFAULT_OPERATIONAL_SCHEDULE,
} from "@/lib/supabase/schedule";
import type {
  NewsEditorialStatus,
  NewsItemRecord,
  NoticiasSnapshot,
} from "@/lib/supabase/noticias";
import { DEMO_EPISODE_ID } from "./panelDemo";

const nowIso = (): string => new Date().toISOString();
const minutesAgoIso = (m: number): string =>
  new Date(Date.now() - m * 60_000).toISOString();

const DEMO_CUTOFF = DEFAULT_OPERATIONAL_SCHEDULE.editorialCutoffTime;

export interface ManualNewsFields {
  headline: string;
  sourceName: string;
  category: string;
  sourceUrl?: string;
  summary?: string;
  isTragic?: boolean;
}

export type DemoNewsAction =
  | { action: "select"; newsId: string }
  | { action: "unselect"; newsId: string }
  | { action: "reject"; newsId: string; reason?: string }
  | { action: "reorder"; newsId: string; direction: "up" | "down" }
  | { action: "toggle_tragic"; newsId: string; isTragic: boolean }
  | { action: "confirm_selection"; note?: string }
  | { action: "add_manual"; fields: ManualNewsFields }
  | { action: "update_manual"; newsId: string; fields: ManualNewsFields };

function makeNews(partial: Partial<NewsItemRecord> & {
  id: string;
  headline: string;
  sourceName: string;
  status: NewsEditorialStatus;
}): NewsItemRecord {
  const { id, headline, sourceName, status, ...rest } = partial;
  return {
    episodeId: DEMO_EPISODE_ID,
    sourceUrl: `https://${slug(sourceName)}.mx/nota-demo`,
    summary: null,
    publishedAt: minutesAgoIso(180),
    collectedAt: minutesAgoIso(150),
    contentHash: `demo-hash-${id}`,
    reliabilityLabel: "Alta",
    reliabilityScore: 88,
    isVerified: status === "selected" || status === "verified",
    isTragic: false,
    segmentOrder: null,
    rejectionReason: null,
    autoSelectedAt0430: false,
    region: "Nacional",
    independentSourcesCount: 2,
    rawMetadata: { demo: true },
    ...rest,
    id,
    headline,
    sourceName,
    editorialStatus: status,
  };
}

function slug(text: string): string {
  return (
    text
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "")
      .slice(0, 18) || "fuente"
  );
}

export function createDemoNoticiasSnapshot(date: string): NoticiasSnapshot {
  const items: NewsItemRecord[] = [
    makeNews({
      id: "demo-news-01",
      headline:
        "Gobierno federal presenta nuevo sistema de verificación de fuentes para medios públicos",
      sourceName: "Agencia México Informa",
      status: "selected",
      segmentOrder: 1,
      region: "Nacional",
      reliabilityScore: 94,
      summary:
        "La iniciativa busca transparentar el origen de la información y reducir la desinformación en procesos electorales; especialistas piden reglas claras de implementación.",
      collectedAt: minutesAgoIso(240),
    }),
    makeNews({
      id: "demo-news-02",
      headline:
        "Frente frío número 19 provocará descenso de temperaturas y lluvias en el norte del país",
      sourceName: "Servicio Meteorológico Nacional",
      status: "selected",
      segmentOrder: 2,
      region: "Clima",
      reliabilityLabel: "Oficial",
      reliabilityScore: 97,
      independentSourcesCount: 3,
      summary:
        "Protección Civil activó alertas en Chihuahua, Coahuila y Nuevo León por heladas y vientos de hasta 70 km/h.",
      collectedAt: minutesAgoIso(225),
    }),
    makeNews({
      id: "demo-news-03",
      headline:
        "Avance científico: equipo mexicano desarrolla batería de bajo costo con materiales reciclados",
      sourceName: "Ciencia MX",
      status: "verified",
      region: "Ciencia",
      reliabilityScore: 90,
      summary:
        "El prototipo almacena energía solar para comunidades rurales y podría reducir hasta 40% el costo de instalación.",
      collectedAt: minutesAgoIso(200),
    }),
    makeNews({
      id: "demo-news-04",
      headline:
        "Selección nacional anuncia convocatoria para la fecha FIFA con tres debuts",
      sourceName: "Deportes Hoy",
      status: "verified",
      region: "Deportes",
      reliabilityScore: 84,
      summary:
        "El director técnico confirmó el regreso de jugadores que militan en Europa y la inclusión de jóvenes de la liga local.",
      collectedAt: minutesAgoIso(190),
    }),
    makeNews({
      id: "demo-news-05",
      headline:
        "Mercados reaccionan con cautela ante el anuncio de la nueva política monetaria",
      sourceName: "Economía y Finanzas",
      status: "proposed",
      region: "Economía",
      reliabilityScore: 79,
      summary:
        "Analistas esperan que la inflación continúe cediendo durante el primer trimestre del próximo año.",
      collectedAt: minutesAgoIso(170),
    }),
    makeNews({
      id: "demo-news-06",
      headline:
        "Inauguran corredor cultural con murales de artistas locales en el centro de la ciudad",
      sourceName: "Cultura en Línea",
      status: "proposed",
      region: "Cultura",
      reliabilityScore: 72,
      independentSourcesCount: 1,
      summary:
        "El proyecto reúne 28 obras que retratan la historia de los barrios tradicionales; la entrada será gratuita durante el fin de semana.",
      collectedAt: minutesAgoIso(150),
    }),
    makeNews({
      id: "demo-news-07",
      headline:
        "Reportan incidente vial en la avenida principal; autoridades recomiendan rutas alternas",
      sourceName: "Tránsito CDMX",
      status: "proposed",
      region: "Movilidad",
      reliabilityScore: 68,
      summary:
        "El percance no dejó personas lesionadas de gravedad, pero generó carga vehicular por más de una hora.",
      collectedAt: minutesAgoIso(120),
    }),
    makeNews({
      id: "demo-news-08",
      headline:
        "Organizaciones reportan jornada de luto por el fallecimiento de una defensora ambiental",
      sourceName: "Red de Derechos Humanos",
      status: "proposed",
      region: "Nacional",
      isTragic: true,
      reliabilityScore: 81,
      summary:
        "Colectivos convocaron a una vigilia y pidieron a las autoridades garantizar protección a quienes defienden el territorio.",
      collectedAt: minutesAgoIso(100),
    }),
    makeNews({
      id: "demo-news-09",
      headline:
        "Cadena de mensajes sobre un supuesto retiro de billetes resulta ser información falsa",
      sourceName: "Verificador Checa Nota",
      status: "rejected",
      region: "Verificación",
      reliabilityLabel: "Descartada",
      reliabilityScore: 22,
      isVerified: false,
      rejectionReason: "Cadena falsa sin sustento oficial; el banco central lo desmintió.",
      summary:
        "La imagen manipulada circuló en grupos de mensajería; la autoridad monetaria confirmó que los billetes conservan su valor.",
      collectedAt: minutesAgoIso(80),
    }),
  ];

  return recompute({
    operationalDate: date,
    fetchedAt: nowIso(),
    editorialCutoffTime: DEMO_CUTOFF,
    episode: {
      id: DEMO_EPISODE_ID,
      episodeDate: date,
      title: "MICHINOTICIERO · Emisión estelar",
      status: "researching",
      editorialSelectionMode: "pending",
      editorialHold: false,
      editorialHoldReason: null,
      editorialCutoffAt: null,
      editorialSelectedAt: null,
      editorialSelectedByName: null,
      panelRevision: 3,
    },
    items,
    selectedCount: 0,
    tragicCount: 0,
    countsByStatus: {
      all: items.length,
      proposed: 0,
      verified: 0,
      selected: 0,
      rejected: 0,
    },
  });
}

// ---------------------------------------------------------------------------
// Cálculo de contadores y consistencia de escaleta
// ---------------------------------------------------------------------------

export function recompute(
  snap: NoticiasSnapshot,
): NoticiasSnapshot {
  const counts = {
    all: snap.items.length,
    proposed: 0,
    verified: 0,
    selected: 0,
    rejected: 0,
  };
  let tragic = 0;
  for (const item of snap.items) {
    counts[item.editorialStatus] += 1;
    if (item.isTragic) tragic += 1;
  }
  return {
    ...snap,
    selectedCount: counts.selected,
    tragicCount: tragic,
    countsByStatus: counts,
  };
}

function reindexSelected(items: NewsItemRecord[]): NewsItemRecord[] {
  const selected = items
    .filter((i) => i.editorialStatus === "selected")
    .sort((a, b) => (a.segmentOrder ?? 99) - (b.segmentOrder ?? 99));
  const orderMap = new Map<string, number>();
  selected.forEach((item, idx) => orderMap.set(item.id, idx + 1));
  return items.map((item) =>
    item.editorialStatus === "selected"
      ? { ...item, segmentOrder: orderMap.get(item.id) ?? item.segmentOrder }
      : item,
  );
}

// ---------------------------------------------------------------------------
// Reducer de acciones manuales (puro)
// ---------------------------------------------------------------------------

export function applyNewsAction(
  snapshot: NoticiasSnapshot,
  action: DemoNewsAction,
): NoticiasSnapshot {
  const next: NoticiasSnapshot = structuredClone(snapshot);
  next.fetchedAt = nowIso();

  switch (action.action) {
    case "select": {
      const item = next.items.find((i) => i.id === action.newsId);
      if (!item || item.editorialStatus === "selected") return snapshot;
      if (next.selectedCount >= 5) return snapshot;
      const maxOrder = next.items
        .filter((i) => i.editorialStatus === "selected")
        .reduce((max, i) => Math.max(max, i.segmentOrder ?? 0), 0);
      item.editorialStatus = "selected";
      item.segmentOrder = maxOrder + 1;
      item.rejectionReason = null;
      break;
    }

    case "unselect": {
      const item = next.items.find((i) => i.id === action.newsId);
      if (!item) return snapshot;
      item.editorialStatus = "verified";
      item.segmentOrder = null;
      next.items = reindexSelected(next.items);
      break;
    }

    case "reject": {
      const item = next.items.find((i) => i.id === action.newsId);
      if (!item) return snapshot;
      item.editorialStatus = "rejected";
      item.rejectionReason =
        action.reason?.trim() || "Descartada manualmente por el operador.";
      item.segmentOrder = null;
      next.items = reindexSelected(next.items);
      break;
    }

    case "reorder": {
      const selected = next.items
        .filter((i) => i.editorialStatus === "selected")
        .sort((a, b) => (a.segmentOrder ?? 0) - (b.segmentOrder ?? 0));
      const idx = selected.findIndex((i) => i.id === action.newsId);
      if (idx === -1) return snapshot;
      const swapWith = action.direction === "up" ? idx - 1 : idx + 1;
      if (swapWith < 0 || swapWith >= selected.length) return snapshot;
      const a = selected[idx];
      const b = selected[swapWith];
      const orderA = a.segmentOrder;
      a.segmentOrder = b.segmentOrder;
      b.segmentOrder = orderA;
      break;
    }

    case "toggle_tragic": {
      const item = next.items.find((i) => i.id === action.newsId);
      if (!item) return snapshot;
      item.isTragic = action.isTragic;
      if (action.isTragic) {
        item.rawMetadata = { ...item.rawMetadata, isTragic: true };
      }
      break;
    }

    case "confirm_selection": {
      if (next.episode) {
        next.episode.editorialSelectionMode = "human";
        next.episode.editorialSelectedAt = nowIso();
        next.episode.editorialSelectedByName = "Operador Demo";
        next.episode.editorialCutoffAt = nowIso();
        next.episode.editorialHold = false;
        next.episode.editorialHoldReason = null;
      }
      break;
    }

    case "add_manual": {
      const f = action.fields;
      const id = `demo-news-manual-${Date.now()}`;
      const item = makeNews({
        id,
        headline: f.headline.trim(),
        sourceName: f.sourceName.trim() || "Captura manual",
        status: "verified",
        region: f.category.trim() || "General",
        summary: f.summary?.trim() || null,
        sourceUrl: f.sourceUrl?.trim() || "https://checanota.mx/captura-manual",
        isTragic: Boolean(f.isTragic),
        reliabilityLabel: "Captura humana",
        reliabilityScore: 95,
        independentSourcesCount: 0,
        collectedAt: nowIso(),
        publishedAt: nowIso(),
        rawMetadata: { manual: true, category: f.category },
      });
      next.items = [item, ...next.items];
      break;
    }

    case "update_manual": {
      const item = next.items.find((i) => i.id === action.newsId);
      if (!item) return snapshot;
      const f = action.fields;
      item.headline = f.headline.trim() || item.headline;
      item.sourceName = f.sourceName.trim() || item.sourceName;
      item.region = f.category.trim() || item.region;
      item.summary = f.summary?.trim() ?? item.summary;
      if (f.sourceUrl?.trim()) item.sourceUrl = f.sourceUrl.trim();
      item.isTragic = Boolean(f.isTragic);
      item.rawMetadata = {
        ...item.rawMetadata,
        manual: true,
        category: f.category,
      };
      break;
    }
  }

  return recompute(next);
}

/** Notas seleccionadas (escaleta), ordenadas por segmento. */
export function getSelectedNews(snapshot: NoticiasSnapshot): NewsItemRecord[] {
  return snapshot.items
    .filter((i) => i.editorialStatus === "selected")
    .sort((a, b) => (a.segmentOrder ?? 99) - (b.segmentOrder ?? 99));
}

export function newsActionMessage(action: DemoNewsAction["action"]): string {
  switch (action) {
    case "select":
      return "Noticia agregada a la escaleta.";
    case "unselect":
      return "Noticia retirada de la escaleta.";
    case "reject":
      return "Noticia descartada.";
    case "reorder":
      return "Orden de la escaleta actualizado.";
    case "toggle_tragic":
      return "Marca de nota sensible actualizada.";
    case "confirm_selection":
      return "Selección editorial confirmada manualmente. El guion puede generarse.";
    case "add_manual":
      return "Noticia manual agregada a la bandeja.";
    case "update_manual":
      return "Noticia actualizada.";
  }
}
