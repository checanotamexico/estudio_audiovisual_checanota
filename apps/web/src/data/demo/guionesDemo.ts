/**
 * Capa de datos demo · Guiones / Estudio
 * ---------------------------------------
 * Construye el `GuionesSnapshot` tipado, cápsulas editables y operaciones
 * locales: crear desde cero, generar borrador con IA (simulado) a partir de
 * las noticias seleccionadas, guardar versiones, restaurar y aprobar/enviar.
 */

import {
  estimateSpeechSeconds,
  type CapsuleSlotKey,
  type CharacterOption,
  type EditableCapsule,
  type GuionesSnapshot,
  type ScriptVersionSummary,
} from "@/lib/supabase/guiones";
import type { NewsItemRecord } from "@/lib/supabase/noticias";
import type { EpisodeDbStatus } from "@/lib/supabase/panel";
import { DEMO_EPISODE_ID } from "./panelDemo";

const nowIso = (): string => new Date().toISOString();

export interface GuionDemoDocument {
  snapshot: GuionesSnapshot;
  capsules: EditableCapsule[];
  viewedVersion: number | null;
  approved: boolean;
  /** Cápsulas congeladas por versión para poder restaurar. */
  versionCapsules: Record<number, EditableCapsule[]>;
  updatedAt: string;
}

// ---------------------------------------------------------------------------
// Personajes demo (coinciden con el Brand Book del estudio)
// ---------------------------------------------------------------------------

export function createDemoCharacters(): CharacterOption[] {
  return [
    {
      id: "demo-char-01",
      key: "cat-01",
      name: "Gatalina Ríos (CAT-01) · Conductora",
      role: "Conducción principal",
      voiceModel: "elevenlabs",
      voiceId: "demo-voice-cat01",
      rigAssetKey: "rig/cat-01",
      isActive: true,
    },
    {
      id: "demo-char-02",
      key: "cat-02",
      name: "Don Gato (CAT-02) · Análisis",
      role: "Comentario y contexto",
      voiceModel: "elevenlabs",
      voiceId: "demo-voice-cat02",
      rigAssetKey: "rig/cat-02",
      isActive: true,
    },
    {
      id: "demo-char-03",
      key: "cat-03",
      name: "Compa Gato (CAT-03) · Deportes y calle",
      role: "Bloque ligero / deportes",
      voiceModel: "elevenlabs",
      voiceId: "demo-voice-cat03",
      rigAssetKey: "rig/cat-03",
      isActive: true,
    },
  ];
}

const CHARACTER_KEYS = ["cat-01", "cat-02", "cat-03"] as const;

// ---------------------------------------------------------------------------
// Construcción de cápsulas
// ---------------------------------------------------------------------------

function linkedFromNews(news: NewsItemRecord) {
  return [
    {
      id: news.id,
      headline: news.headline,
      summary: news.summary,
      sourceUrl: news.sourceUrl,
      sourceName: news.sourceName,
      isTragic: news.isTragic,
    },
  ];
}

function segmentScript(news: NewsItemRecord, index: number): string {
  const headline = news.headline.replace(/\.$/, "");
  const summary = news.summary?.trim();
  if (news.isTragic) {
    return [
      `Atención. ${headline}.`,
      summary ? `${summary}` : "",
      "Seguimos informando con respeto y responsabilidad. Los detalles en pantalla.",
    ]
      .filter(Boolean)
      .join(" ");
  }
  const openings = [
    "Le contamos que",
    "En información verificada,",
    "Vamos con el contexto:",
    "Y ahora,",
    "Desde la redacción,",
  ];
  const opening = openings[index % openings.length];
  return [
    `${opening} ${headline.charAt(0).toLowerCase()}${headline.slice(1)}.`,
    summary ? `${summary}` : "",
    "Esta información fue cruzada con fuentes independientes por el equipo de Checa Nota.",
  ]
    .filter(Boolean)
    .join(" ");
}

function emptyCapsule(
  slotKey: CapsuleSlotKey,
  kind: EditableCapsule["kind"],
  segmentNumber: number | null,
  label: string,
  title: string,
  character: string,
): EditableCapsule {
  return {
    slotKey,
    kind,
    segmentNumber,
    dbId: null,
    label,
    title,
    primaryCharacter: character,
    characters: [character],
    tone: "informativo",
    isTragic: false,
    durationSeconds: 0,
    text: "",
    visualNotes: "",
    sourceNewsIds: [],
    linkedNews: [],
  };
}

/** Genera la escaleta de 7 bloques (apertura + 5 segmentos + cierre). */
export function buildCapsulesFromNews(
  news: NewsItemRecord[],
  options: { empty?: boolean } = {},
): EditableCapsule[] {
  const characters = createDemoCharacters();
  const charKey = (i: number) =>
    characters[i % characters.length]?.key ?? CHARACTER_KEYS[0];

  if (options.empty) {
    return [
      emptyCapsule("intro", "intro", null, "Apertura", "Apertura", charKey(0)),
      ...[1, 2, 3, 4, 5].map((n) =>
        emptyCapsule(
          `segment_${n}` as CapsuleSlotKey,
          "segment",
          n,
          `Segmento ${n}`,
          `Segmento ${n}`,
          charKey(n - 1),
        ),
      ),
      emptyCapsule("outro", "outro", null, "Cierre", "Cierre", charKey(0)),
    ];
  }

  const picked = news.slice(0, 5);
  const capsules: EditableCapsule[] = [];

  // Apertura
  const introText =
    "Michi, michi… buenas noches. Bienvenidos a MICHINOTICIERO, el noticiero de Checa Nota México. Esto es lo verificamos para ustedes el día de hoy.";
  capsules.push({
    ...emptyCapsule("intro", "intro", null, "Apertura", "Apertura · Bienvenida", charKey(0)),
    text: introText,
    durationSeconds: estimateSpeechSeconds(introText),
    tone: "informativo_agil",
    visualNotes: "Isotipo animado · pleca BB-08 · entrada en Azul Noche con acento Naranja.",
  });

  // Segmentos 1..5
  for (let i = 0; i < 5; i += 1) {
    const item = picked[i];
    const slot = `segment_${i + 1}` as CapsuleSlotKey;
    if (item) {
      const text = segmentScript(item, i);
      capsules.push({
        ...emptyCapsule(
          slot,
          "segment",
          i + 1,
          `Segmento ${i + 1}`,
          item.headline.slice(0, 72),
          item.isTragic ? "cat-01" : charKey(i),
        ),
        text,
        durationSeconds: estimateSpeechSeconds(text),
        tone: item.isTragic ? "sobrio" : i === 3 ? "deportivo" : "informativo",
        isTragic: item.isTragic,
        visualNotes: item.isTragic
          ? "Modo Sobrio: sin acentos naranja, sin humor. Placa sobria y fotografía con tratamiento neutro."
          : `Lower third con fuente: ${item.sourceName}. B-roll sugerido y gráfico de contexto.`,
        sourceNewsIds: [item.id],
        linkedNews: linkedFromNews(item),
      });
    } else {
      const fallbackText =
        "Segmento en preparación. El equipo editorial completará este bloque con la siguiente nota verificada.";
      capsules.push({
        ...emptyCapsule(
          slot,
          "segment",
          i + 1,
          `Segmento ${i + 1}`,
          `Segmento ${i + 1} · Por asignar`,
          charKey(i),
        ),
        text: fallbackText,
        durationSeconds: estimateSpeechSeconds(fallbackText),
        visualNotes: "Pendiente de asignación editorial.",
      });
    }
  }

  // Cierre
  const hasTragic = picked.some((n) => n.isTragic);
  const outroText = hasTragic
    ? "Esta noche acompañamos con respeto a las familias afectadas. Manténganse informados por fuentes oficiales. Buenas noches."
    : "Ya lo saben: si no lo verificamos, no lo maullamos. Gracias por acompañarnos en MICHINOTICIERO. Buenas noches.";
  capsules.push({
    ...emptyCapsule("outro", "outro", null, "Cierre", "Cierre · Despedida", charKey(0)),
    text: outroText,
    durationSeconds: estimateSpeechSeconds(outroText),
    tone: hasTragic ? "sobrio" : "cercano",
    isTragic: hasTragic,
    visualNotes: hasTragic
      ? "Cierre sobrio con placa institucional."
      : "Frase firma + isotipo · llamada a redes de Checa Nota.",
  });

  return capsules;
}

// ---------------------------------------------------------------------------
// Snapshots y versiones
// ---------------------------------------------------------------------------

function makeVersion(
  version: number,
  patch: Partial<ScriptVersionSummary> = {},
): ScriptVersionSummary {
  return {
    id: `demo-script-v${version}`,
    version,
    isCurrent: true,
    status: "draft",
    selectionMode: "human",
    promptVersion: "guion-capsulas-v3",
    model: "gemini-2.5-pro",
    totalDurationSeconds: null,
    createdAt: nowIso(),
    authorType: "ai",
    authorName: "Agente Guionista (simulado)",
    changeReason: "Borrador inicial generado con IA",
    restoredFromVersion: null,
    ...patch,
  };
}

function buildSnapshot(
  date: string,
  capsules: EditableCapsule[],
  versions: ScriptVersionSummary[],
  currentVersion: number,
  episodeStatus: EpisodeDbStatus = "scripted",
  editable = true,
  editLockReason: string | null = null,
): GuionesSnapshot {
  const current = versions.find((v) => v.version === currentVersion) ?? versions[versions.length - 1];
  return {
    operationalDate: date,
    fetchedAt: nowIso(),
    episode: {
      id: DEMO_EPISODE_ID,
      episodeDate: date,
      title: "MICHINOTICIERO · Emisión estelar",
      status: episodeStatus,
      panelRevision: 3,
      editorialHold: false,
      isEditable: editable,
      editLockReason,
    },
    versions: versions.map((v) => ({ ...v, isCurrent: v.version === currentVersion })),
    viewedScriptId: current?.id ?? null,
    viewedVersion: currentVersion,
    isViewingCurrent: true,
    capsules,
    totalDurationSeconds: capsules.reduce((sum, c) => sum + c.durationSeconds, 0),
    characters: createDemoCharacters(),
  };
}

export function createDemoGuionesSnapshot(
  date: string,
  news?: NewsItemRecord[],
): GuionesSnapshot {
  // Sin noticias, los segmentos se generan con texto de respaldo de demostración.
  const capsules = buildCapsulesFromNews(news ?? []);
  const version = makeVersion(1, {
    totalDurationSeconds: capsules.reduce((s, c) => s + c.durationSeconds, 0),
  });
  return buildSnapshot(date, capsules, [version], 1, "scripted", true, null);
}

export function createEmptyGuionDoc(date: string): GuionDemoDocument {
  const capsules = buildCapsulesFromNews([], { empty: true });
  const version = makeVersion(1, {
    authorType: "admin",
    authorName: "Operador Demo",
    model: null,
    changeReason: "Guion creado desde cero por el operador",
    totalDurationSeconds: 0,
  });
  const snapshot = buildSnapshot(date, capsules, [version], 1, "draft", true, null);
  return {
    snapshot,
    capsules,
    viewedVersion: 1,
    approved: false,
    versionCapsules: { 1: structuredClone(capsules) },
    updatedAt: nowIso(),
  };
}

export function createInitialGuionDoc(date: string): GuionDemoDocument {
  const snapshot = createDemoGuionesSnapshot(date);
  return {
    snapshot,
    capsules: snapshot.capsules,
    viewedVersion: 1,
    approved: false,
    versionCapsules: { 1: structuredClone(snapshot.capsules) },
    updatedAt: nowIso(),
  };
}

function nextVersionNumber(doc: GuionDemoDocument): number {
  return doc.snapshot.versions.reduce((max, v) => Math.max(max, v.version), 0) + 1;
}

function commitNewVersion(
  doc: GuionDemoDocument,
  capsules: EditableCapsule[],
  meta: {
    authorType: "ai" | "admin";
    authorName: string;
    changeReason: string;
    model?: string | null;
    status?: ScriptVersionSummary["status"];
  },
): GuionDemoDocument {
  const version = nextVersionNumber(doc);
  const totalDuration = capsules.reduce((s, c) => s + c.durationSeconds, 0);
  const newVersion = makeVersion(version, {
    authorType: meta.authorType,
    authorName: meta.authorName,
    changeReason: meta.changeReason,
    model: meta.model === undefined ? "gemini-2.5-pro" : meta.model,
    totalDurationSeconds: totalDuration,
    status: meta.status ?? "draft",
  });
  const versions = [...doc.snapshot.versions, newVersion];
  const snapshot = buildSnapshot(
    doc.snapshot.operationalDate,
    capsules,
    versions,
    version,
    doc.snapshot.episode?.status ?? "scripted",
    doc.snapshot.episode?.isEditable ?? true,
    doc.snapshot.episode?.editLockReason ?? null,
  );
  return {
    ...doc,
    snapshot,
    capsules,
    viewedVersion: version,
    approved: false,
    versionCapsules: {
      ...doc.versionCapsules,
      [version]: structuredClone(capsules),
    },
    updatedAt: nowIso(),
  };
}

/** Genera un borrador nuevo con IA (simulado) a partir de noticias seleccionadas. */
export function generateAiDraft(
  doc: GuionDemoDocument,
  news: NewsItemRecord[],
): GuionDemoDocument {
  // Un nuevo borrador reabre el ciclo de edición aunque una versión previa
  // estuviera aprobada (el operador puede iterar en la demo).
  const base: GuionDemoDocument = {
    ...doc,
    approved: false,
    snapshot: {
      ...doc.snapshot,
      episode: doc.snapshot.episode
        ? {
            ...doc.snapshot.episode,
            status: "scripted",
            isEditable: true,
            editLockReason: null,
          }
        : null,
    },
  };
  const capsules = buildCapsulesFromNews(news);
  return commitNewVersion(base, capsules, {
    authorType: "ai",
    authorName: "Agente Guionista (simulado)",
    changeReason: `Borrador IA generado desde ${news.length} noticia(s) seleccionada(s)`,
    model: "deepseek-chat",
  });
}

/** Guarda los ajustes humanos actuales como nueva versión. */
export function saveHumanVersion(
  doc: GuionDemoDocument,
  capsules: EditableCapsule[],
  reason: string,
): GuionDemoDocument {
  return commitNewVersion(doc, capsules, {
    authorType: "admin",
    authorName: "Operador Demo",
    changeReason: reason || "Ajustes editoriales manuales en guion y cápsulas",
    model: null,
  });
}

/** Restaura una versión previa (crea una versión nueva con ese contenido). */
export function restoreVersion(
  doc: GuionDemoDocument,
  version: number,
): GuionDemoDocument {
  const historical = doc.versionCapsules[version];
  if (!historical) return doc;
  return commitNewVersion(doc, structuredClone(historical), {
    authorType: "admin",
    authorName: "Operador Demo",
    changeReason: `Restauración manual desde la versión v${version}`,
    model: null,
  });
}

/** Aprueba el guion y lo deja listo/enviado a Estudio. */
export function approveAndSendToStudio(
  doc: GuionDemoDocument,
): GuionDemoDocument {
  const currentVersion = doc.viewedVersion ?? doc.snapshot.viewedVersion ?? 1;
  const versions = doc.snapshot.versions.map((v) =>
    v.version === currentVersion ? { ...v, status: "approved" as const } : v,
  );
  const snapshot: GuionesSnapshot = {
    ...doc.snapshot,
    versions,
    isViewingCurrent: true,
    episode: doc.snapshot.episode
      ? {
          ...doc.snapshot.episode,
          status: "approved",
          isEditable: false,
          editLockReason:
            "Guion aprobado manualmente y enviado a Estudio (modo demo).",
        }
      : null,
  };
  return {
    ...doc,
    snapshot,
    approved: true,
    updatedAt: nowIso(),
  };
}
