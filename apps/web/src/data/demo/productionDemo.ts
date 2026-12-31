/**
 * Capa de datos demo · Cadena de producción final
 * Estudio (escenas) → Aprobación (firma) → Distribución (publicación),
 * más Personajes y Archivos de sesión. Tipado y sin dependencias de red.
 */

import type { EditableCapsule } from "@/lib/supabase/guiones";
import { DEMO_EPISODE_ID } from "./panelDemo";

export { DEMO_EPISODE_ID };

const nowIso = (): string => new Date().toISOString();

// ---------------------------------------------------------------------------
// Medios y escenas (Estudio)
// ---------------------------------------------------------------------------

export type MediaKind = "audio" | "image" | "video";

export interface SceneMedia {
  kind: MediaKind;
  name: string;
  source: "upload" | "url" | "ai";
  /** URL remota o data-URI persistente (source === "url" | "ai"). */
  url?: string;
  /** Referencia al registro en memoria para archivos subidos (blob:). */
  mediaId?: string;
  mime?: string;
  size?: number;
  updatedAt: string;
}

export type SceneStatus = "pending" | "generating" | "ready";

export interface StudioScene {
  key: string;
  segmentNumber: number | null;
  title: string;
  character: string;
  tone: string;
  status: SceneStatus;
  aiVersion: number;
  audio?: SceneMedia;
  image?: SceneMedia;
  video?: SceneMedia;
  note?: string;
}

export interface StudioDemoState {
  date: string;
  scenes: StudioScene[];
  sentToApproval: boolean;
  updatedAt: string;
}

export function createStudioState(
  date: string,
  capsules: EditableCapsule[],
): StudioDemoState {
  const source = capsules.length > 0 ? capsules : [];
  const scenes: StudioScene[] = source.map((c) => ({
    key: c.slotKey,
    segmentNumber: c.segmentNumber,
    title: c.title || c.label,
    character: c.primaryCharacter,
    tone: c.tone,
    status: "pending",
    aiVersion: 0,
  }));
  return { date, scenes, sentToApproval: false, updatedAt: nowIso() };
}

/** Placeholder visual SVG (data URI) para escenas "renderizadas" por IA. */
export function simulatedScenePoster(title: string, seed: number): string {
  const palette = ["#132238", "#1b2c47", "#22365a", "#0f1c30"];
  const bg = palette[seed % palette.length];
  const safe = title.replace(/[<>&"]/g, "").slice(0, 42);
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='640' height='360' viewBox='0 0 640 360'>
  <defs><linearGradient id='g' x1='0' y1='0' x2='1' y2='1'>
    <stop offset='0' stop-color='${bg}'/><stop offset='1' stop-color='#0a1322'/>
  </linearGradient></defs>
  <rect width='640' height='360' fill='url(#g)'/>
  <circle cx='540' cy='70' r='120' fill='#FF6B2B' opacity='0.10'/>
  <rect x='40' y='250' width='560' height='3' rx='1.5' fill='#FF6B2B' opacity='0.7'/>
  <text x='40' y='120' font-family='Arial, sans-serif' font-size='15' font-weight='700' fill='#FF8A50' letter-spacing='3'>ESCENA ${seed + 1} · RENDER SIMULADO</text>
  <text x='40' y='170' font-family='Arial, sans-serif' font-size='26' font-weight='800' fill='#F7F4EE'>${safe}</text>
  <text x='40' y='205' font-family='Arial, sans-serif' font-size='14' fill='#9fb3d1'>MICHINOTICIERO · motor audiovisual en modo demo</text>
</svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

// ---------------------------------------------------------------------------
// Aprobación
// ---------------------------------------------------------------------------

export type ApprovalStatus = "pending" | "approved" | "returned";

export interface ApprovalDemoState {
  date: string;
  status: ApprovalStatus;
  reviewNotes: string;
  observations: string;
  signatureHash: string | null;
  signedAt: string | null;
  signedByName: string;
  updatedAt: string;
}

export function createApprovalState(date: string): ApprovalDemoState {
  return {
    date,
    status: "pending",
    reviewNotes: "",
    observations: "",
    signatureHash: null,
    signedAt: null,
    signedByName: "Operador Demo",
    updatedAt: nowIso(),
  };
}

/** SHA-256 real (Web Crypto) sobre el contenido del episodio; se presenta como firma simulada. */
export async function computeDemoSha256(input: string): Promise<string> {
  try {
    const data = new TextEncoder().encode(input);
    const digest = await crypto.subtle.digest("SHA-256", data);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  } catch {
    // Entornos sin crypto.subtle (http no localhost): hash pseudoaleatorio estable.
    let h = 0;
    for (let i = 0; i < input.length; i += 1) {
      h = (Math.imul(31, h) + input.charCodeAt(i)) | 0;
    }
    return `demo${Math.abs(h).toString(16).padStart(8, "0")}${"0".repeat(52)}`.slice(0, 64);
  }
}

// ---------------------------------------------------------------------------
// Distribución
// ---------------------------------------------------------------------------

export type PlatformId =
  | "youtube"
  | "tiktok"
  | "reels"
  | "x"
  | "facebook"
  | "whatsapp";

export interface PlatformState {
  id: PlatformId;
  label: string;
  handle: string;
  status: "idle" | "scheduled" | "published";
  scheduledAt?: string;
  publicUrl?: string;
  updatedAt?: string;
}

export interface DistributionDemoState {
  date: string;
  platforms: PlatformState[];
  episodePublished: boolean;
  publishedAt?: string;
  updatedAt: string;
}

export const PLATFORM_SEED: Array<{
  id: PlatformId;
  label: string;
  handle: string;
}> = [
  { id: "youtube", label: "YouTube", handle: "@ChecaNotaMexico" },
  { id: "tiktok", label: "TikTok", handle: "@michinoticiero" },
  { id: "reels", label: "Instagram Reels", handle: "@checanota.mx" },
  { id: "x", label: "X (Twitter)", handle: "@ChecaNotaMX" },
  { id: "facebook", label: "Facebook", handle: "Checa Nota México" },
  { id: "whatsapp", label: "WhatsApp Canal", handle: "Canal de difusión" },
];

export function createDistributionState(
  date: string,
): DistributionDemoState {
  return {
    date,
    platforms: PLATFORM_SEED.map((p) => ({ ...p, status: "idle" as const })),
    episodePublished: false,
    updatedAt: nowIso(),
  };
}

// ---------------------------------------------------------------------------
// Personajes
// ---------------------------------------------------------------------------

export interface DemoCharacter {
  id: string;
  name: string;
  role: string;
  voiceName: string;
  voiceId: string;
  style: string;
  active: boolean;
  sampleText: string;
}

export function createDemoCharacters(): DemoCharacter[] {
  return [
    {
      id: "char-cat01",
      name: "Gatalina Ríos",
      role: "Conductora principal (CAT-01)",
      voiceName: "Voz cálida · Español CDMX",
      voiceId: "demo-voice-cat01",
      style: "Seria, cercana y ágil; conduce apertura, notas duras y cierre.",
      active: true,
      sampleText:
        "Michi, michi… buenas noches. Esto es MICHINOTICIERO, con las noticias verificadas de hoy.",
    },
    {
      id: "char-cat02",
      name: "Don Gato",
      role: "Análisis y contexto (CAT-02)",
      voiceName: "Voz grave · Narración",
      voiceId: "demo-voice-cat02",
      style: "Pausado, analítico; explica contexto y cifras.",
      active: true,
      sampleText:
        "El dato clave está en el contraste entre la cifra oficial y la tendencia de los últimos tres meses.",
    },
    {
      id: "char-cat03",
      name: "Compa Gato",
      role: "Deportes y bloque ligero (CAT-03)",
      voiceName: "Voz juvenil · Energía media",
      voiceId: "demo-voice-cat03",
      style: "Dinámico, coloquial; deportes y cultura.",
      active: true,
      sampleText:
        "Y en la cancha se vivió una noche de garra y bigotes: te traemos el resumen en menos de un minuto.",
    },
    {
      id: "char-cat04",
      name: "Michi Reportero",
      role: "Reportería en campo (CAT-04)",
      voiceName: "Voz neutra · Reporte",
      voiceId: "demo-voice-cat04",
      style: "Directo, factual; cápsulas de calle y movilidad.",
      active: false,
      sampleText:
        "Nos encontramos en el punto donde las autoridades mantienen el operativo esta noche.",
    },
  ];
}

// ---------------------------------------------------------------------------
// Archivos de sesión
// ---------------------------------------------------------------------------

export type AssetKind = MediaKind | "document" | "subtitle" | "other";

export interface DemoAsset {
  id: string;
  name: string;
  kind: AssetKind;
  source: "upload" | "url" | "ai" | "render";
  /** URL remota/data-URI (persistente). Los uploads usan mediaId en sesión. */
  url?: string;
  mediaId?: string;
  mime?: string;
  size?: number;
  sceneKey?: string;
  sceneTitle?: string;
  createdAt: string;
}

export function formatBytes(bytes?: number): string {
  if (!bytes || bytes <= 0) return "—";
  const units = ["B", "KB", "MB", "GB"];
  const i = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  return `${(bytes / 1024 ** i).toFixed(i === 0 ? 0 : 1)} ${units[i]}`;
}

export function kindFromMime(mime: string, name: string): AssetKind {
  if (mime.startsWith("audio/")) return "audio";
  if (mime.startsWith("image/")) return "image";
  if (mime.startsWith("video/")) return "video";
  if (mime.includes("subtitle") || /\.(srt|vtt)$/i.test(name)) return "subtitle";
  if (mime.includes("pdf") || /\.(txt|md|json)$/i.test(name)) return "document";
  return "other";
}
