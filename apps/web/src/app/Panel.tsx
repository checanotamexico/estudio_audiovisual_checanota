"use client";

import { useEffect, useState, useRef, useCallback } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createSupabaseBrowserClient } from "@/lib/supabase";
import {
  AlertOctagon,
  AlertTriangle,
  Bell,
  CalendarClock,
  Check,
  CheckCircle2,
  CheckSquare,
  Copy,
  Cpu,
  Download,
  ExternalLink,
  FileText,
  Film,
  FolderArchive,
  History,
  Info,
  LayoutDashboard,
  Lock,
  LogOut,
  Newspaper,
  Package,
  Play,
  Radio,
  RefreshCw,
  Send,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Users,
  Wrench,
} from "lucide-react";
import type { ChannelId, DistributionChannel, EpisodeVersion, NavSection } from "@/types/editorial";
import { downloadSocialPackage } from "@/utils/packageDownload";

type MediaAssetRow = {
  id: string;
  asset_type: string;
  storage_key: string;
  sha256: string | null;
  duration_seconds: number | null;
  metadata?: Record<string, unknown> | null;
  created_at: string;
};

type NewsRow = {
  id: string;
  headline: string;
  source_url: string;
  episode_id?: string | null;
  collected_at?: string;
  metadata: {
    status?: string;
    verificationStatus?: string;
    reliability?: string;
    evaluation?: { editorialScore?: number; region?: string };
  };
};

type Snapshot = {
  episode: {
    id: string;
    episode_date: string;
    status: string;
    title: string;
    panel_revision: number;
    panel_version: string;
    editorial_hold: boolean;
    editorial_hold_reason: string;
  };
  news: NewsRow[] | null;
  segments:
    | {
        id: string;
        title: string;
        text: string;
        duration_seconds: number;
        dialogue?: { character: string; text: string }[];
        source_news_ids?: string[];
      }[]
    | null;
  scripts: { version: number; content: unknown }[] | null;
  master: {
    sha256: string;
    storage_key?: string;
    duration_seconds?: number;
    metadata?: { captionsVtt?: string; cues?: number; model?: string };
  } | null;
  preview: string | null;
  assets?: MediaAssetRow[];
  render: { id: string; status: string } | null;
  qa: {
    passed: boolean;
    blocking_failures: unknown[];
    metrics: Record<string, unknown>;
  } | null;
  signature: { signed_at: string; signed_by?: string } | null;
  jobs:
    | {
        id: string;
        operation: string;
        state: string;
        attempt: number;
        result: { progress?: number; error?: string };
      }[]
    | null;
  costs:
    | {
        provider: string;
        amount: number;
        currency: string;
        operation: string;
      }[]
    | null;
  history:
    | {
        id: string;
        action: string;
        created_at: string;
        metadata: {
          reason?: string;
          previous_hash?: string;
          revision?: number;
        };
      }[]
    | null;
  distribution:
    | { id: string; channel: string; status: string; remote_post_id?: string }[]
    | null;
};

type CharacterRow = {
  id: string;
  slug: string;
  name: string;
  role: string;
  voice_model: string;
  rig_asset_key: string;
  is_active: boolean;
};

type VoiceRow = {
  id: string;
  character_key: string;
  display_name: string;
  provider: string;
  voice_id: string;
  model_id: string;
  language: string;
  is_active: boolean;
  validated_at: string | null;
};

type AdminProfileRow = {
  id: string;
  email: string | null;
  full_name: string;
  role: string;
  is_active: boolean;
  created_at: string;
};

type LedgerRow = {
  provider: string;
  model: string | null;
  operation: string;
  estimated_cost: number;
  currency: string;
  created_at: string;
};

const OPERATIONAL_CALENDAR = [
  { time: "03:00", stage: "Investigación", detail: "Recolección automática de propuestas y fuentes primarias", owner: "Worker automático" },
  { time: "03:30", stage: "Evaluación y verificación", detail: "Cruce de fuentes, confiabilidad y clasificación editorial", owner: "Pipeline" },
  { time: "04:30", stage: "Corte de selección editorial", detail: "Si no hay selección humana, avance automático con nota de retención", owner: "Administrador / Auto" },
  { time: "04:45", stage: "Guion y escaleta", detail: "Generación de escaleta de 5 segmentos y guion por cápsula", owner: "LLM + DOC-06" },
  { time: "05:00", stage: "Render de cápsulas + QA", detail: "Render audio/video y QA bloqueante (>3s silencio, lip-sync, LUFS)", owner: "Worker de producción" },
  { time: "06:30", stage: "Centro de aprobación", detail: "Expediente editorial listo para revisión de video y firma SHA-256", owner: "Administradores" },
  { time: "06:45", stage: "Alerta crítica WhatsApp", detail: "Si el episodio no está listo, notificación inmediata a ambos administradores", owner: "Sistema de alertas" },
  { time: "08:00", stage: "Distribución", detail: "Publicación automática Web/YouTube y paquetes descargables sociales", owner: "Distribución (requiere firma)" },
];

const SOCIAL_MVP_PACKAGES: { id: ChannelId; name: string; adaptation: string; artifacts: string[] }[] = [
  {
    id: "facebook",
    name: "Facebook",
    adaptation: "Video 16:9 + copy + hashtags + miniatura (API pendiente · paquete MVP)",
    artifacts: ["video_facebook_16x9.mp4", "copy_facebook.txt", "hashtags_facebook.txt", "miniatura_facebook.png"],
  },
  {
    id: "tiktok",
    name: "TikTok",
    adaptation: "Video vertical 9:16 + subtítulos + copy + hashtags (API pendiente · paquete MVP)",
    artifacts: ["video_vertical_9x16.mp4", "copy_tiktok.txt", "hashtags_tiktok.txt", "miniatura_tiktok_cover.png"],
  },
  {
    id: "instagram",
    name: "Instagram",
    adaptation: "Reel 9:16 + portada + copy + hashtags (API pendiente · paquete MVP)",
    artifacts: ["reel_instagram_9x16.mp4", "copy_instagram.txt", "hashtags_instagram.txt", "miniatura_reel.png"],
  },
];

const NAV_ITEMS: { id: NavSection; label: string; icon: typeof LayoutDashboard }[] = [
  { id: "panel", label: "Panel", icon: LayoutDashboard },
  { id: "noticias", label: "Noticias", icon: Newspaper },
  { id: "personajes", label: "Personajes", icon: Users },
  { id: "guiones", label: "Guiones", icon: FileText },
  { id: "produccion", label: "Producción", icon: Cpu },
  { id: "edicion", label: "Edición", icon: Film },
  { id: "aprobacion", label: "Aprobación", icon: CheckSquare },
  { id: "distribucion", label: "Distribución", icon: Send },
  { id: "archivos", label: "Archivos", icon: FolderArchive },
  { id: "configuracion", label: "Configuración", icon: Settings },
];

const labels: Record<string, string> = {
  draft: "En producción",
  researching: "En producción",
  scripted: "En producción",
  rendering: "En producción",
  qa_passed: "Pendiente de aprobación",
  qa_failed: "QA bloqueado",
  pending_approval: "Pendiente de aprobación",
  approved: "Pendiente de aprobación",
  published: "Publicado",
  held: "Retenido",
  approve: "Aprobación editorial",
  final: "Firma SHA-256",
  hold: "Retención",
  release: "Liberación",
  regenerate: "Regeneración",
  prepare: "Preparar materiales",
  generate: "Generar guion",
  assemble: "Ensamblar",
  queued: "En cola",
  running: "Renderizando",
  done: "Completado",
  failed: "Error",
  publish: "Distribución",
  verified: "Verificada",
};

const errors: Record<string, string> = {
  VERSION_NOT_CURRENT: "La versión cambió. Actualiza el expediente.",
  QA_BLOCKED: "Hace falta un QA válido para esta versión.",
  APPROVAL_HASH_MISMATCH: "El hash del maestro no coincide.",
  ALREADY_SIGNED: "La otra sesión ya firmó esta versión.",
  ADMIN_REQUIRED: "Se requiere un administrador activo.",
  SCHEMA_UNAVAILABLE: "Este entorno aún no tiene instalado el esquema del panel.",
  PROVIDER_UNAVAILABLE: "Servicio no disponible. Revisa el estado antes de repetir.",
  PUBLISH_BLOCKED: "Publicación bloqueada. Falta una firma válida.",
  EDITORIAL_LOCKED: "La selección de noticias está cerrada.",
  SELECTION_REQUIRED: "Primero confirma la selección de noticias.",
};

const zone = "America/Mexico_City";
const today = () => new Intl.DateTimeFormat("sv-SE", { timeZone: zone }).format();
const time = (iso: string) =>
  new Date(iso).toLocaleTimeString("es-MX", {
    timeZone: zone,
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });

function shortHash(hash: string): string {
  if (hash.length <= 12) return hash;
  return `${hash.slice(0, 6)}…${hash.slice(-6)}`;
}

async function api(path: string, body?: object) {
  const response = await fetch("/api/v1/" + path, {
    cache: "no-store",
    ...(body
      ? {
          method: "POST",
          headers: {
            "content-type": "application/json",
            "Idempotency-Key": crypto.randomUUID(),
          },
          body: JSON.stringify(body),
        }
      : {}),
  });
  const result = await response.json();
  if (!response.ok) {
    const code = result.error?.code;
    throw Error(errors[code] || code || "No se pudo cargar la emisión.");
  }
  return result;
}

function seconds(value: unknown): number[] {
  if (!value || typeof value !== "object") return [];
  return Object.entries(value).flatMap(([k, v]) =>
    ["startSeconds", "start_seconds", "second", "affected_second", "atSeconds"].includes(k) &&
    typeof v === "number"
      ? [v]
      : seconds(v),
  );
}

function timestamp(secs: number) {
  return [Math.floor(secs / 60), Math.floor(secs % 60)]
    .map((n) => String(n).padStart(2, "0"))
    .join(":");
}

function newsDomainStatus(meta?: { status?: string; verificationStatus?: string }): string {
  const st = meta?.status;
  if (st === "approved" || st === "selected") return "Seleccionada";
  if (st === "verified" || meta?.verificationStatus === "verified") return "Verificada";
  if (st === "rejected") return "Rechazada";
  return "Propuesta";
}

export default function Panel({ initialDate }: { initialDate?: string }) {
  const router = useRouter();
  const [activeNav, setActiveNav] = useState<NavSection>("panel");
  const [date, setDate] = useState(() => initialDate || today());
  const [data, setData] = useState<Snapshot | null>(null);
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  // Backend-loaded secondary catalogs (real Supabase tables via /api/v1)
  const [characters, setCharacters] = useState<CharacterRow[]>([]);
  const [voices, setVoices] = useState<VoiceRow[]>([]);
  const [admins, setAdmins] = useState<AdminProfileRow[]>([]);
  const [ledger, setLedger] = useState<LedgerRow[]>([]);
  const [globalNews, setGlobalNews] = useState<NewsRow[]>([]);
  const [newsScope, setNewsScope] = useState<"episodio" | "global">("episodio");

  const [reason, setReason] = useState("");
  const [segment, setSegment] = useState("");
  const [chosen, setChosen] = useState<string[]>([]);
  const [confirmation, setConfirmation] = useState<"" | "sign" | "publish">("");
  const [panelTab, setPanelTab] = useState<"Resumen" | "Historial">("Resumen");
  const [charTab, setCharTab] = useState<"voces" | "personajes">("voces");
  const [configTab, setConfigTab] = useState<"proveedores" | "calendario" | "notificaciones" | "administradores">("proveedores");
  const [archiveTab, setArchiveTab] = useState<"finales" | "intermedios" | "maestros">("finales");
  const [copiedHash, setCopiedHash] = useState(false);
  const [downloadingPkg, setDownloadingPkg] = useState<ChannelId | null>(null);

  const current = useRef(0);
  const video = useRef<HTMLVideoElement>(null);
  const resume = useRef(0);
  const captions = data?.master?.metadata?.captionsVtt;

  useEffect(() => {
    const player = video.current;
    if (!player || !captions) return;
    const track = document.createElement("track");
    track.kind = "captions";
    track.label = "Español";
    track.srclang = "es";
    track.src = URL.createObjectURL(new Blob([captions], { type: "text/vtt" }));
    player.appendChild(track);
    track.track.mode = "hidden";
    return () => {
      track.remove();
      URL.revokeObjectURL(track.src);
    };
  }, [captions, data?.render?.id, data?.preview, activeNav]);

  const load = useCallback(async () => {
    const seq = ++current.current;
    try {
      const rows = await api("episodes?date=" + date);
      const snapshot = rows.data[0] ? (await api("episodes/" + rows.data[0].id)).data : null;
      if (seq === current.current) {
        const player = video.current;
        resume.current =
          player?.dataset.render === snapshot?.render?.id ? player?.currentTime || 0 : 0;
        setData(snapshot);
      }
    } catch (err) {
      if (seq === current.current) {
        setData(null);
        setNotice(String((err as Error).message));
      }
    } finally {
      if (seq === current.current) setLoading(false);
    }
  }, [date]);

  const loadCatalogs = useCallback(async () => {
    try {
      const [charRes, cfgRes] = await Promise.all([
        api("characters").catch(() => null),
        api("config").catch(() => null),
      ]);
      if (charRes?.data) {
        setCharacters(charRes.data.characters ?? []);
        setVoices(charRes.data.voices ?? []);
      }
      if (cfgRes?.data) {
        setAdmins(cfgRes.data.admins ?? []);
        setLedger(cfgRes.data.ledger ?? []);
      }
    } catch {
      // ignore catalog errors; main episode view handles errors
    }
  }, []);

  useEffect(() => {
    const initial = setTimeout(() => {
      void load();
      void loadCatalogs();
    }, 0);
    return () => clearTimeout(initial);
  }, [load, loadCatalogs]);

  useEffect(() => {
    if (activeNav === "noticias" && newsScope === "global" && globalNews.length === 0) {
      void api("news")
        .then((res) => setGlobalNews(res.data ?? []))
        .catch((err) => setNotice(String((err as Error).message)));
    }
  }, [activeNav, newsScope, globalNews.length]);

  useEffect(() => {
    const timer = setInterval(() => {
      if (
        !document.hidden &&
        !busy &&
        !confirmation &&
        !video.current?.matches(":focus") &&
        video.current?.paused !== false
      ) {
        void load();
      }
    }, 45000);
    return () => clearInterval(timer);
  }, [load, busy, confirmation]);

  const ep = data?.episode;
  const path = "episodes/" + ep?.id + "/";

  async function act(action: string, extra: object = {}) {
    if (busy || !ep) return;
    setBusy(true);
    setNotice("");
    try {
      const result = await api(
        action.startsWith("news/") || action.startsWith("jobs/") ? action : path + action,
        { version_id: ep.panel_version, reason: reason.trim(), ...extra },
      );
      setNotice(
        result.status === "queued"
          ? "Solicitud registrada. Pendiente del worker."
          : "Acción registrada en el expediente.",
      );
      setReason("");
      setSegment("");
      setChosen([]);
      setConfirmation("");
    } catch (err) {
      setNotice((err as Error).message);
    } finally {
      await load();
      setBusy(false);
    }
  }

  const canReview = !!data?.qa?.passed && !data.qa.blocking_failures?.length && !!data.master;
  const signed = !!data?.signature;
  const hash = data?.master?.sha256;
  const qaSeconds = data?.qa ? [...new Set(seconds(data.qa))] : [];

  const productionStatus = !ep
    ? "Sin emisión"
    : ep.editorial_hold
      ? "Retenido"
      : data?.qa && !canReview
        ? "QA bloqueado"
        : signed
          ? "Aprobado para publicar"
          : labels[ep.status] || ep.status;

  const publishedWeb = data?.distribution?.some((d) => d.status === "published" || d.status === "done");
  const failedDist = data?.distribution?.find((d) => d.status === "failed" || d.status === "error");

  const publicationStatus = publishedWeb
    ? "Publicado"
    : failedDist
      ? `Error (${failedDist.channel})`
      : signed
        ? "Aprobado para publicar (08:00)"
        : "Retenido · No publicar";

  const versionStatus = signed ? "Firmada" : ep?.status === "approved" ? "Aprobada" : "Borrador";

  const changeDate = (v: string) => {
    setDate(v);
    setData(null);
    setLoading(true);
    setNotice("");
    setReason("");
    setChosen([]);
    setSegment("");
    setConfirmation("");
  };

  const seekVideo = (sec: number) => {
    if (video.current) {
      video.current.currentTime = sec;
      video.current.focus();
    }
  };

  const copyHash = async () => {
    if (!hash) return;
    try {
      await navigator.clipboard.writeText(hash);
    } catch {
      // ignore
    }
    setCopiedHash(true);
    setTimeout(() => setCopiedHash(false), 1600);
  };

  const handleDownloadSocialPackage = async (pkg: (typeof SOCIAL_MVP_PACKAGES)[number]) => {
    if (!ep) return;
    setDownloadingPkg(pkg.id);
    try {
      const channelObj: DistributionChannel = {
        id: pkg.id,
        name: pkg.name,
        type: "paquete",
        status: "API pendiente",
        adaptation: pkg.adaptation,
        idempotencyKey: `${ep.panel_version}:${pkg.id}`,
        attempts: 0,
        artifacts: pkg.artifacts,
      };
      const epObj: EpisodeVersion = {
        version: `v${ep.panel_revision}`,
        versionStatus: versionStatus as EpisodeVersion["versionStatus"],
        createdAt: ep.episode_date,
        durationSeconds: data?.master?.duration_seconds ?? 900,
        sha256: hash ?? "pendiente",
        r2Sha256: hash ?? "pendiente",
        r2Key: data?.master?.storage_key ?? "pendiente",
        isPreviewOnly: !signed,
        qaPassed: canReview,
        qaCapsulesPassed: data?.segments?.length ?? 0,
        qaCapsulesTotal: data?.segments?.length ?? 0,
        qaIssues: [],
        sourcesVerified: data?.news?.length ?? 0,
        notes: ep.title,
        retainedByAbsence: ep.editorial_hold,
        autoAdvancedAt0430: false,
      };
      await downloadSocialPackage(channelObj, epObj);
      setNotice(`Paquete MVP descargado para ${pkg.name} (V${ep.panel_revision}).`);
    } finally {
      setDownloadingPkg(null);
    }
  };

  // Real provider cost aggregation from cost_ledger
  const providerTotals = Object.values(
    ledger.reduce<Record<string, { provider: string; totalUsd: number; count: number; lastAt: string }>>(
      (acc, row) => {
        const key = row.provider || "desconocido";
        if (!acc[key]) acc[key] = { provider: key, totalUsd: 0, count: 0, lastAt: row.created_at };
        acc[key].totalUsd += Number(row.estimated_cost ?? 0);
        acc[key].count += 1;
        return acc;
      },
      {},
    ),
  );

  // Real media_assets partitioned by Sitemap (Finales / Intermedios / Maestros)
  const allAssets = data?.assets ?? [];
  const finalAssets = allAssets.filter(
    (a) => a.asset_type === "master" || a.storage_key.startsWith("finales/"),
  );
  const intermediateAssets = allAssets.filter(
    (a) =>
      a.asset_type !== "master" &&
      !a.storage_key.startsWith("finales/") &&
      !a.storage_key.startsWith("maestros/"),
  );
  const masterAssets = allAssets.filter((a) => a.storage_key.startsWith("maestros/"));

  // Alertas prioritarias derivadas del estado real
  const alerts: {
    id: string;
    severity: "Crítica" | "Bloqueante" | "Acción requerida" | "Informativa";
    title: string;
    detail: string;
  }[] = [];

  if (ep) {
    if (data.qa && !canReview) {
      const failures = data.qa.blocking_failures
        .map((x) =>
          x === "silence_over_3_seconds"
            ? "Silencio de más de tres segundos"
            : typeof x === "string"
              ? x
              : JSON.stringify(x),
        )
        .join(", ");
      alerts.push({
        id: "qa-block",
        severity: "Bloqueante",
        title: "QA automático bloqueado",
        detail: failures || "Se detectaron fallos bloqueantes en el maestro. Corrige o regenera.",
      });
    }
    if (!signed) {
      alerts.push({
        id: "sign-req",
        severity: "Acción requerida",
        title: "Falta aprobación final antes de las 08:00",
        detail: "Revisa video, fuentes, QA y hash SHA-256 para firmar la aprobación final.",
      });
    }
    if (ep.editorial_hold) {
      alerts.push({
        id: "hold-info",
        severity: "Crítica",
        title: "Emisión retenida editorialmente",
        detail: ep.editorial_hold_reason || "Retenida por decisión editorial; no se publicará.",
      });
    }
    if (!data.master && ep.status !== "published") {
      alerts.push({
        id: "prod-info",
        severity: "Informativa",
        title: "Esperando maestro de la versión vigente",
        detail: "Al finalizar el render (05:00) y QA, el maestro quedará disponible para firma.",
      });
    }
  }

  const timelineSteps = [
    { time: "03:00", label: "Investigación", done: Boolean(data?.news?.length), nav: "noticias" as NavSection },
    { time: "03:30", label: "Evaluación y verificación", done: Boolean(data?.news?.length), nav: "noticias" as NavSection },
    { time: "04:30", label: "Selección editorial", done: Boolean(data?.scripts?.length), nav: "noticias" as NavSection },
    { time: "04:45", label: "Guion y escaleta", done: Boolean(data?.scripts?.length || data?.segments?.length), nav: "guiones" as NavSection },
    { time: "05:00", label: "Render de cápsulas", done: Boolean(data?.master), nav: "produccion" as NavSection },
    { time: "06:15", label: "QA automático", done: canReview, nav: "produccion" as NavSection },
    { time: "06:30", label: "Centro de aprobación", done: signed, nav: "aprobacion" as NavSection },
    { time: "08:00", label: "Distribución", done: Boolean(publishedWeb), nav: "distribucion" as NavSection },
  ];

  const renderVideoBlock = () => (
    <section className="overflow-hidden rounded-xl border border-slate-800 bg-[#111622]">
      {data?.preview ? (
        <video
          key={data.render?.id}
          ref={video}
          data-render={data.render?.id}
          onLoadedMetadata={(event) => {
            if (resume.current > 0) event.currentTarget.currentTime = resume.current;
          }}
          src={data.preview}
          controls
          preload="metadata"
          aria-label="Maestro vigente"
          className="aspect-video w-full bg-black"
        />
      ) : (
        <div className="flex aspect-video flex-col items-center justify-center gap-2 bg-slate-950 text-xs text-slate-400">
          <Play className="h-8 w-8 text-amber-400" />
          <span>{hash ? "Vista previa sin conexión a R2" : "Esperando el maestro de esta versión"}</span>
        </div>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 px-4 py-3 text-xs">
        <div>
          <strong className="text-slate-100">
            Maestro · V{ep?.panel_revision}
            {data?.master?.duration_seconds ? " · " + timestamp(data.master.duration_seconds) : ""}
            {data?.master?.metadata?.cues ? " · " + data.master.metadata.cues + " subtítulos" : ""}
          </strong>
          <div className="mt-1 flex items-center gap-2 font-mono text-[11px] text-slate-400">
            <span>SHA-256: {hash ? shortHash(hash) : "Pendiente"}</span>
            {hash && (
              <button
                onClick={copyHash}
                className="inline-flex items-center gap-1 rounded border border-slate-700 bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-200 hover:bg-slate-700"
              >
                {copiedHash ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
                {copiedHash ? "Copiado" : "Copiar"}
              </button>
            )}
          </div>
        </div>
        <button
          onClick={() => void load()}
          className="rounded-md border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700"
        >
          Renovar enlace
        </button>
      </div>
    </section>
  );

  const displayedNews = newsScope === "global" ? globalNews : data?.news ?? [];

  return (
    <div className="min-h-screen bg-[#0b0e14] text-slate-100">
      <header className="sticky top-0 z-30 border-b border-slate-800 bg-[#0e131d]/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-3">
            <button onClick={() => setActiveNav("panel")} className="flex items-center gap-2 text-left">
              <span className="flex h-7 w-7 items-center justify-center rounded-md bg-amber-500 text-slate-950">
                <Radio size={16} />
              </span>
              <span className="text-sm font-extrabold tracking-wider text-slate-100">EL MICHINOTICIERO</span>
            </button>
            <span className="hidden h-4 w-px bg-slate-700 sm:inline-block" />
            <span className="text-xs text-slate-400">Control editorial</span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              aria-label="Fecha de emisión"
              type="date"
              value={date}
              onChange={(e) => changeDate(e.target.value)}
              className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 font-mono text-xs text-slate-100 focus:border-amber-500 focus:outline-none"
            />
            <button
              title="Actualizar"
              onClick={() => {
                setNotice("");
                void load();
                void loadCatalogs();
              }}
              className="rounded-lg border border-slate-700 bg-slate-800/80 p-2 text-slate-200 hover:bg-slate-700"
            >
              <RefreshCw size={15} />
            </button>
            <button
              title="Cerrar sesión"
              onClick={async () => {
                await createSupabaseBrowserClient().auth.signOut();
                router.replace("/login");
              }}
              className="rounded-lg border border-slate-700 bg-slate-800/80 p-2 text-slate-200 hover:bg-slate-700"
            >
              <LogOut size={15} />
            </button>
          </div>
        </div>
      </header>

      <div className="mx-auto flex max-w-7xl flex-col gap-6 px-4 py-6 md:flex-row">
        <aside className="w-full shrink-0 md:w-52">
          <nav className="flex gap-1 overflow-x-auto rounded-xl border border-slate-800 bg-[#111622] p-2 md:flex-col">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = activeNav === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setActiveNav(item.id)}
                  className={`flex shrink-0 items-center gap-2.5 rounded-lg border px-3 py-2 text-left text-xs font-semibold transition ${
                    isActive
                      ? "border-amber-500/30 bg-amber-500/15 text-amber-300"
                      : "border-transparent text-slate-400 hover:bg-slate-800/60 hover:text-slate-200"
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </aside>

        <main className="min-w-0 flex-1 space-y-5">
          {notice && (
            <div
              role="status"
              className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-2.5 text-xs font-medium text-amber-200"
            >
              {notice}
            </div>
          )}

          {/* Personajes y Configuración funcionan incluso si no hay episodio en la fecha seleccionada */}
          {(!ep || !data) && activeNav !== "personajes" && activeNav !== "configuracion" ? (
            <section className="rounded-xl border border-slate-800 bg-[#111622] p-8 text-center">
              <h1 className="text-lg font-bold text-slate-100">
                {loading
                  ? "Consultando emisión…"
                  : notice
                    ? "Expediente no disponible"
                    : "Sin episodio para esta fecha"}
              </h1>
              <p className="mt-1 text-xs text-slate-400">Horario del centro de México · {date}</p>
            </section>
          ) : (
            <>
              {ep && data && (
                <div className="headline flex flex-wrap items-start justify-between gap-4 rounded-xl border border-slate-800 bg-[#111622] p-5">
                  <div>
                    <small className="font-mono text-[11px] uppercase tracking-wider text-slate-400">
                      EMISIÓN DIARIA · {ep.episode_date} · CDMX
                    </small>
                    <h1 className="mt-1 text-xl font-bold text-slate-100">{ep.title || "Emisión sin título"}</h1>
                    <div className="mt-3 flex flex-wrap gap-2 text-xs">
                      <span className="rounded-md border border-slate-700 bg-[#0c101a] px-2.5 py-1 text-slate-300">
                        Producción:{" "}
                        <strong
                          className={
                            productionStatus === "Aprobado para publicar"
                              ? "text-emerald-300"
                              : productionStatus === "QA bloqueado"
                                ? "text-rose-300"
                                : "text-amber-300"
                          }
                        >
                          {productionStatus}
                        </strong>
                      </span>
                      <span className="rounded-md border border-slate-700 bg-[#0c101a] px-2.5 py-1 text-slate-300">
                        Publicación:{" "}
                        <strong className={signed ? "text-emerald-300" : "text-amber-300"}>
                          {publicationStatus}
                        </strong>
                      </span>
                      <span className="rounded-md border border-slate-700 bg-[#0c101a] px-2.5 py-1 font-mono text-amber-300">
                        V{ep.panel_revision} · {versionStatus}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      href={`/episodes/${ep.id}`}
                      className="rounded-lg border border-slate-700 bg-slate-800/80 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-700"
                    >
                      Vista detallada
                    </Link>
                    <button
                      onClick={() => setActiveNav("aprobacion")}
                      className="rounded-lg bg-amber-500 px-3.5 py-2 text-xs font-bold text-slate-950 hover:bg-amber-400"
                    >
                      Centro de Aprobación
                    </button>
                  </div>
                </div>
              )}

              {/* VIEW 1: PANEL */}
              {activeNav === "panel" && ep && data && (
                <div className="space-y-5">
                  <div className="grid gap-5 lg:grid-cols-12">
                    <div className="space-y-4 lg:col-span-7">
                      {renderVideoBlock()}

                      <div className="rounded-xl border border-slate-800 bg-[#111622] p-4">
                        <div className="mb-3 flex gap-2 border-b border-slate-800 pb-3">
                          {(["Resumen", "Historial"] as const).map((t) => (
                            <button
                              key={t}
                              aria-pressed={panelTab === t}
                              onClick={() => setPanelTab(t)}
                              className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                                panelTab === t
                                  ? "border-amber-500/50 bg-amber-500/15 text-amber-300"
                                  : "border-slate-800 bg-[#0d121c] text-slate-400 hover:text-slate-200"
                              }`}
                            >
                              {t}
                            </button>
                          ))}
                        </div>

                        {panelTab === "Resumen" ? (
                          <div className="space-y-2.5">
                            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                              Alertas prioritarias ({alerts.length})
                            </h2>
                            {alerts.length === 0 ? (
                              <p className="text-xs text-emerald-300">Sin alertas pendientes para esta versión.</p>
                            ) : (
                              alerts.map((al) => (
                                <div
                                  key={al.id}
                                  className={`rounded-lg border p-3 text-xs ${
                                    al.severity === "Crítica" || al.severity === "Bloqueante"
                                      ? "border-rose-500/40 bg-rose-500/10 text-rose-200"
                                      : al.severity === "Acción requerida"
                                        ? "border-amber-500/40 bg-amber-500/10 text-amber-200"
                                        : "border-slate-800 bg-[#0d121c] text-slate-300"
                                  }`}
                                >
                                  <div className="flex items-center gap-2 font-bold">
                                    {al.severity === "Crítica" ? (
                                      <AlertOctagon className="h-3.5 w-3.5" />
                                    ) : al.severity === "Bloqueante" ? (
                                      <ShieldAlert className="h-3.5 w-3.5" />
                                    ) : al.severity === "Acción requerida" ? (
                                      <Bell className="h-3.5 w-3.5" />
                                    ) : (
                                      <Info className="h-3.5 w-3.5" />
                                    )}
                                    <span>
                                      [{al.severity}] {al.title}
                                    </span>
                                  </div>
                                  <p className="mt-1 opacity-90">{al.detail}</p>
                                </div>
                              ))
                            )}
                          </div>
                        ) : (
                          <div className="space-y-2">
                            {data.history?.length ? (
                              data.history.map((h) => (
                                <article
                                  key={h.id}
                                  className="rounded-lg border border-slate-800 bg-[#0d121c] p-3 text-xs"
                                >
                                  <div className="flex items-center justify-between">
                                    <strong className="text-slate-100">{labels[h.action] || h.action}</strong>
                                    <span className="font-mono text-[11px] text-slate-400">{time(h.created_at)}</span>
                                  </div>
                                  {h.metadata.reason && <p className="mt-1 text-slate-300">{h.metadata.reason}</p>}
                                  {h.metadata.revision && (
                                    <code className="mt-1 block font-mono text-[11px] text-slate-500">
                                      V{h.metadata.revision} · {h.metadata.previous_hash || "Sin maestro"}
                                    </code>
                                  )}
                                </article>
                              ))
                            ) : (
                              <p className="text-xs text-slate-400">Sin acciones registradas.</p>
                            )}
                          </div>
                        )}
                      </div>
                    </div>

                    <aside className="space-y-4 lg:col-span-5">
                      <section className="rounded-xl border border-slate-800 bg-[#111622] p-4 text-xs">
                        <div className="flex items-center justify-between">
                          <h2 className="flex items-center gap-1.5 text-sm font-bold text-slate-100">
                            <ShieldCheck className="h-4 w-4 text-amber-400" />
                            Control de calidad (QA)
                          </h2>
                          <span
                            className={`rounded px-2 py-0.5 font-mono font-bold ${
                              !data.qa
                                ? "bg-slate-800 text-slate-300"
                                : canReview
                                  ? "bg-emerald-500/15 text-emerald-300"
                                  : "bg-rose-500/15 text-rose-300"
                            }`}
                          >
                            {!data.qa ? "QA pendiente" : canReview ? "QA aprobado" : "QA bloqueado"}
                          </span>
                        </div>
                        {data.qa && (
                          <div className="mt-3 space-y-2">
                            <p className="text-slate-300">
                              {data.qa.blocking_failures
                                .map((x) =>
                                  x === "silence_over_3_seconds"
                                    ? "Silencio de más de tres segundos"
                                    : typeof x === "string"
                                      ? x
                                      : JSON.stringify(x),
                                )
                                .join(", ") || "Sin fallas bloqueantes"}
                            </p>
                            {qaSeconds.length > 0 && (
                              <div className="flex flex-wrap gap-1.5">
                                {qaSeconds.map((s) => (
                                  <button
                                    key={s}
                                    onClick={() => seekVideo(s)}
                                    className="rounded bg-rose-500/20 px-2.5 py-1 font-mono font-semibold text-rose-200 hover:bg-rose-500/30"
                                  >
                                    Ir al segundo {s}
                                  </button>
                                ))}
                              </div>
                            )}
                            <details className="rounded border border-slate-800 bg-[#0c101a] p-2">
                              <summary className="cursor-pointer text-slate-400">Ver mediciones</summary>
                              <pre className="mt-2 overflow-auto text-[11px] text-slate-300">
                                {JSON.stringify(data.qa.metrics, null, 2)}
                              </pre>
                            </details>
                          </div>
                        )}
                      </section>

                      <section className="rounded-xl border border-slate-800 bg-[#111622] p-4 text-xs">
                        <h2 className="text-sm font-bold text-slate-100">Decisión editorial</h2>
                        {ep.editorial_hold && (
                          <p className="mt-2 rounded border border-rose-500/40 bg-rose-500/10 p-2 text-rose-200">
                            Retenido · {ep.editorial_hold_reason}
                          </p>
                        )}
                        <div className="mt-3 space-y-2">
                          {signed ? (
                            <div className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 p-3 text-emerald-200">
                              <strong>Firma registrada</strong> · {time(data.signature!.signed_at)}
                            </div>
                          ) : ep.status === "approved" ? (
                            <button
                              disabled={busy || !canReview || !data.preview}
                              onClick={() => setConfirmation("sign")}
                              className="w-full rounded-lg bg-emerald-500 px-4 py-2.5 font-bold text-slate-950 hover:bg-emerald-400 disabled:cursor-not-allowed disabled:bg-slate-800 disabled:text-slate-500"
                            >
                              Firmar aprobación final (V{ep.panel_revision})
                            </button>
                          ) : (
                            <button
                              disabled={
                                busy ||
                                !canReview ||
                                ep.editorial_hold ||
                                !["qa_passed", "pending_approval"].includes(ep.status)
                              }
                              onClick={() => act("approve", { render_id: data.render?.id })}
                              className="w-full rounded-lg bg-amber-500 px-4 py-2.5 font-bold text-slate-950 hover:bg-amber-400 disabled:cursor-not-allowed disabled:bg-slate-800 disabled:text-slate-500"
                            >
                              Aprobar episodio
                            </button>
                          )}
                        </div>
                      </section>
                    </aside>
                  </div>

                  <section className="rounded-xl border border-slate-800 bg-[#111622] p-5">
                    <h2 className="mb-3 text-xs font-bold uppercase tracking-wider text-slate-300">
                      Línea de tiempo operativa (03:00 → 08:00)
                    </h2>
                    <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                      {timelineSteps.map((st, idx) => (
                        <button
                          key={st.label}
                          onClick={() => setActiveNav(st.nav)}
                          className={`rounded-lg border p-3 text-left text-xs transition hover:border-amber-500/50 ${
                            st.done ? "border-emerald-500/30 bg-[#0d121c]" : "border-slate-800 bg-[#0b0f18]"
                          }`}
                        >
                          <div className="flex items-center justify-between font-mono text-[11px]">
                            <span className="text-slate-300">
                              {idx + 1}. {st.time}
                            </span>
                            <span className={st.done ? "text-emerald-400" : "text-slate-500"}>
                              {st.done ? "✓ Listo" : "Pendiente"}
                            </span>
                          </div>
                          <div className="mt-1 font-bold text-slate-100">{st.label}</div>
                        </button>
                      ))}
                    </div>
                  </section>
                </div>
              )}

              {/* VIEW 2: NOTICIAS (conectado a snapshot + GET /api/v1/news) */}
              {activeNav === "noticias" && ep && data && (
                <section className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-[#111622] p-4">
                    <div>
                      <h2 className="text-base font-bold text-slate-100">
                        Noticias · Propuestas, verificación y selección editorial
                      </h2>
                      <p className="text-xs text-slate-400">
                        Fuente y confiabilidad siempre visibles. Corte humano 04:30.
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {(["episodio", "global"] as const).map((sc) => (
                        <button
                          key={sc}
                          onClick={() => setNewsScope(sc)}
                          className={`rounded-lg border px-3 py-1.5 text-xs font-semibold ${
                            newsScope === sc
                              ? "border-amber-500/50 bg-amber-500/15 text-amber-300"
                              : "border-slate-800 bg-[#0d121c] text-slate-400"
                          }`}
                        >
                          {sc === "episodio" ? "Del episodio" : "Bandeja global"}
                        </button>
                      ))}
                      {newsScope === "episodio" && (
                        <button
                          disabled={!chosen.length || busy}
                          onClick={() =>
                            act("select-news", {
                              news_item_ids: chosen,
                              selection_note: reason,
                            })
                          }
                          className="rounded-lg bg-amber-500 px-3.5 py-1.5 text-xs font-bold text-slate-950 hover:bg-amber-400 disabled:cursor-not-allowed disabled:bg-slate-800 disabled:text-slate-500"
                        >
                          Confirmar selección ({chosen.length})
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="grid gap-3 md:grid-cols-2">
                    {displayedNews.length ? (
                      displayedNews.map((n) => {
                        const domainSt = newsDomainStatus(n.metadata);
                        return (
                          <article key={n.id} className="rounded-xl border border-slate-800 bg-[#111622] p-4 text-xs">
                            <div className="flex items-center justify-between gap-2">
                              <span className="rounded bg-slate-800 px-2 py-0.5 font-semibold text-amber-300">
                                {domainSt}
                              </span>
                              {typeof n.metadata?.evaluation?.editorialScore === "number" && (
                                <span className="font-mono text-emerald-300">
                                  Confiabilidad: {n.metadata.evaluation.editorialScore}%
                                </span>
                              )}
                            </div>
                            <label className="mt-2.5 flex items-start gap-2 font-semibold text-slate-100">
                              {newsScope === "episodio" && (
                                <input
                                  type="checkbox"
                                  checked={chosen.includes(n.id)}
                                  disabled={n.metadata?.status !== "approved"}
                                  onChange={() =>
                                    setChosen(
                                      chosen.includes(n.id)
                                        ? chosen.filter((x) => x !== n.id)
                                        : [...chosen, n.id],
                                    )
                                  }
                                  className="mt-0.5 accent-amber-500"
                                />
                              )}
                              <span>{n.headline}</span>
                            </label>
                            {/^https?:\/\//.test(n.source_url) && (
                              <a
                                href={n.source_url}
                                target="_blank"
                                rel="noreferrer"
                                className="mt-2 inline-flex items-center gap-1 break-all font-mono text-[11px] text-sky-400 hover:text-sky-300"
                              >
                                {n.source_url} <ExternalLink size={12} />
                              </a>
                            )}
                            {newsScope === "episodio" &&
                              ["draft", "researching"].includes(ep.status) &&
                              n.metadata?.status !== "approved" && (
                                <div className="mt-3">
                                  <button
                                    disabled={busy}
                                    onClick={() => {
                                      if (n.metadata?.status === "verified") {
                                        void act("news/" + n.id + "/approve");
                                      } else {
                                        const url = prompt("URL de la fuente independiente");
                                        if (url) {
                                          void act("news/" + n.id + "/verify", {
                                            status: "verified",
                                            independent_sources: [url],
                                          });
                                        }
                                      }
                                    }}
                                    className="rounded-md border border-sky-500/40 bg-sky-500/15 px-2.5 py-1 font-semibold text-sky-200 hover:bg-sky-500/25"
                                  >
                                    {n.metadata?.status === "verified" ? "Aprobar noticia" : "Verificar fuente"}
                                  </button>
                                </div>
                              )}
                          </article>
                        );
                      })
                    ) : (
                      <p className="text-xs text-slate-400">Sin fuentes registradas.</p>
                    )}
                  </div>
                </section>
              )}

              {/* VIEW 3: PERSONAJES (conectado a public.voice_catalog + public.characters vía /api/v1/characters) */}
              {activeNav === "personajes" && (
                <section className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-[#111622] p-4">
                    <div>
                      <h2 className="text-base font-bold text-slate-100">
                        Personajes · Catálogo en Supabase (voice_catalog + characters)
                      </h2>
                      <p className="text-xs text-slate-400">
                        Datos en vivo desde la base de datos: {voices.length} voces registradas · {characters.length} perfiles de estudio.
                      </p>
                    </div>
                    <div className="flex gap-2">
                      <button
                        onClick={() => setCharTab("voces")}
                        className={`rounded-lg border px-3 py-1.5 text-xs font-semibold ${
                          charTab === "voces"
                            ? "border-amber-500/50 bg-amber-500/15 text-amber-300"
                            : "border-slate-800 bg-[#0d121c] text-slate-400"
                        }`}
                      >
                        Catálogo de voces ({voices.length})
                      </button>
                      <button
                        onClick={() => setCharTab("personajes")}
                        className={`rounded-lg border px-3 py-1.5 text-xs font-semibold ${
                          charTab === "personajes"
                            ? "border-amber-500/50 bg-amber-500/15 text-amber-300"
                            : "border-slate-800 bg-[#0d121c] text-slate-400"
                        }`}
                      >
                        Rigs y fichas ({characters.length})
                      </button>
                    </div>
                  </div>

                  {charTab === "voces" ? (
                    <div className="grid gap-3 sm:grid-cols-2">
                      {voices.length ? (
                        voices.map((v, idx) => (
                          <div key={v.id} className="rounded-xl border border-slate-800 bg-[#111622] p-4 text-xs">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-mono font-bold text-amber-300">
                                CAT-{String(idx + 1).padStart(2, "0")} · {v.display_name}
                              </span>
                              <span
                                className={`rounded px-2 py-0.5 font-semibold ${
                                  v.is_active
                                    ? "bg-emerald-500/15 text-emerald-300"
                                    : "bg-slate-800 text-slate-300"
                                }`}
                              >
                                {v.is_active ? "Activa" : "Pendiente validación"}
                              </span>
                            </div>
                            <div className="mt-2 space-y-1 rounded-lg border border-slate-800 bg-[#0d121c] p-2.5 font-mono text-[11px] text-slate-300">
                              <div>character_key: {v.character_key}</div>
                              <div>voice_id: {v.voice_id}</div>
                              <div className="text-slate-400">
                                {v.provider} · {v.model_id} · {v.language}
                              </div>
                            </div>
                          </div>
                        ))
                      ) : (
                        <p className="text-xs text-slate-400">Sin voces registradas en voice_catalog.</p>
                      )}
                    </div>
                  ) : (
                    <div className="grid gap-3 sm:grid-cols-2">
                      {characters.length ? (
                        characters.map((ch) => (
                          <div key={ch.id} className="rounded-xl border border-slate-800 bg-[#111622] p-4 text-xs">
                            <div className="flex items-center justify-between">
                              <strong className="text-sm text-slate-100">{ch.name}</strong>
                              <span
                                className={`rounded px-2 py-0.5 font-semibold ${
                                  ch.is_active
                                    ? "bg-emerald-500/15 text-emerald-300"
                                    : "bg-slate-800 text-slate-400"
                                }`}
                              >
                                {ch.is_active ? "Activo" : "Inactivo"}
                              </span>
                            </div>
                            <p className="mt-1 text-slate-400">{ch.role}</p>
                            <div className="mt-2 space-y-1 rounded-lg border border-slate-800 bg-[#0d121c] p-2.5 font-mono text-[11px] text-slate-300">
                              <div>slug: {ch.slug}</div>
                              <div>voz: {ch.voice_model}</div>
                              <div className="truncate text-slate-400">rig R2: {ch.rig_asset_key}</div>
                            </div>
                          </div>
                        ))
                      ) : (
                        <p className="text-xs text-slate-400">Sin registros en public.characters.</p>
                      )}
                    </div>
                  )}
                </section>
              )}

              {/* VIEW 4: GUIONES */}
              {activeNav === "guiones" && ep && data && (
                <section className="space-y-3">
                  <div className="rounded-xl border border-slate-800 bg-[#111622] p-4">
                    <h2 className="text-base font-bold text-slate-100">
                      Guiones · Escaleta de segmentos y diálogo (V{ep.panel_revision})
                    </h2>
                  </div>
                  {data.segments?.length ? (
                    data.segments.map((s, i) => (
                      <article key={s.id} className="rounded-xl border border-slate-800 bg-[#111622] p-4 text-xs">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <h3 className="text-sm font-bold text-slate-100">
                            0{i + 1} · {s.title}
                          </h3>
                          <span className="font-mono text-amber-300">{s.duration_seconds} s</span>
                        </div>
                        <p className="mt-2 text-slate-300">{s.text}</p>
                        {s.dialogue?.length ? (
                          <details className="mt-2 rounded border border-slate-800 bg-[#0c101a] p-2.5">
                            <summary className="cursor-pointer font-semibold text-slate-300">
                              Diálogo completo · {s.dialogue.length} intervenciones
                            </summary>
                            <div className="mt-2 space-y-1">
                              {s.dialogue.map((line, idx) => (
                                <p key={idx} className="text-slate-300">
                                  <strong className="text-amber-300">{line.character}:</strong> {line.text}
                                </p>
                              ))}
                            </div>
                          </details>
                        ) : null}
                      </article>
                    ))
                  ) : (
                    <pre className="overflow-auto rounded-xl border border-slate-800 bg-[#111622] p-4 text-xs text-slate-300">
                      {JSON.stringify(data.scripts?.[0]?.content, null, 2) || "Guion pendiente"}
                    </pre>
                  )}
                </section>
              )}

              {/* VIEW 5: PRODUCCIÓN */}
              {activeNav === "produccion" && ep && data && (
                <section className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-[#111622] p-4">
                    <h2 className="text-base font-bold text-slate-100">
                      Producción · Cola de jobs, render y QA automático
                    </h2>
                    <div className="flex flex-wrap gap-2">
                      {(["generate", "assemble", "prepare"] as const).map((op) => (
                        <button
                          key={op}
                          disabled={busy}
                          onClick={() => act(op === "prepare" ? "distribution/prepare" : op)}
                          className="rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-100 hover:bg-slate-700 disabled:opacity-50"
                        >
                          {labels[op]}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-2.5">
                    {data.jobs?.length ? (
                      data.jobs.map((j) => (
                        <article
                          key={j.id}
                          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-[#111622] p-4 text-xs"
                        >
                          <div>
                            <strong className="text-slate-100">{labels[j.operation] || j.operation}</strong> ·{" "}
                            <span className="font-mono text-amber-300">{labels[j.state] || j.state}</span> · Intento{" "}
                            {j.attempt}
                            {j.result.error && <div className="mt-1 text-rose-300">{j.result.error}</div>}
                          </div>
                          {j.state === "failed" && (
                            <button
                              disabled={busy}
                              onClick={() => act("jobs/" + j.id + "/retry")}
                              className="rounded-lg bg-rose-500 px-3 py-1.5 font-bold text-slate-950 hover:bg-rose-400"
                            >
                              Reintentar
                            </button>
                          )}
                        </article>
                      ))
                    ) : (
                      <p className="rounded-xl border border-slate-800 bg-[#111622] p-5 text-xs text-slate-400">
                        Sin jobs activos registrados.
                      </p>
                    )}
                  </div>
                </section>
              )}

              {/* VIEW 6: EDICIÓN */}
              {activeNav === "edicion" && ep && data && (
                <section className="space-y-4 rounded-xl border border-slate-800 bg-[#111622] p-5 text-xs">
                  <div className="flex items-center gap-2 text-base font-bold text-slate-100">
                    <Wrench className="h-4 w-4 text-amber-400" />
                    Edición · Corrección puntual, regeneración completa y retención
                  </div>

                  <label className="block">
                    <span className="font-semibold text-slate-300">Motivo obligatorio</span>
                    <textarea
                      placeholder="Describe el cambio editorial o técnico solicitado"
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                      className="mt-1.5 w-full rounded-lg border border-slate-700 bg-[#0b0f18] p-3 text-slate-100 focus:border-amber-500 focus:outline-none"
                      rows={3}
                    />
                  </label>

                  <label className="block">
                    <span className="font-semibold text-slate-300">Alcance</span>
                    <select
                      aria-label="Alcance"
                      value={segment}
                      onChange={(e) => setSegment(e.target.value)}
                      className="mt-1.5 w-full rounded-lg border border-slate-700 bg-[#0b0f18] px-3 py-2 text-slate-100"
                    >
                      <option value="">Regeneración completa del episodio</option>
                      {data.segments?.map((s) => (
                        <option key={s.id} value={s.id}>
                          Corrección puntual · {s.title}
                        </option>
                      ))}
                    </select>
                  </label>

                  <p className="text-slate-400">
                    Al regenerar se invalida la firma vigente y se exige otro QA automático.
                  </p>

                  <div className="flex flex-wrap gap-2">
                    <button
                      disabled={!reason.trim() || busy || ep.status === "rendering"}
                      onClick={() =>
                        act("regenerate", {
                          scope: segment ? "segment" : "full",
                          segment_id: segment || null,
                        })
                      }
                      className="rounded-lg bg-amber-500 px-4 py-2 font-bold text-slate-950 hover:bg-amber-400 disabled:cursor-not-allowed disabled:bg-slate-800 disabled:text-slate-500"
                    >
                      {segment ? "Corregir cápsula" : "Regenerar episodio"}
                    </button>
                    <button
                      disabled={!reason.trim() || busy}
                      onClick={() => act(ep.editorial_hold ? "release" : "hold")}
                      className="rounded-lg border border-rose-500/40 bg-rose-500/15 px-4 py-2 font-bold text-rose-200 hover:bg-rose-500/25 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {ep.editorial_hold ? "Liberar para revisión" : "Retener emisión"}
                    </button>
                  </div>
                </section>
              )}

              {/* VIEW 7: APROBACIÓN */}
              {activeNav === "aprobacion" && ep && data && (
                <div className="grid gap-5 lg:grid-cols-12">
                  <div className="space-y-4 lg:col-span-7">{renderVideoBlock()}</div>
                  <div className="space-y-4 lg:col-span-5">
                    <section className="space-y-3 rounded-xl border border-slate-800 bg-[#111622] p-5 text-xs">
                      <h2 className="text-sm font-bold uppercase tracking-wider text-slate-200">
                        Expediente editorial · Firma SHA-256
                      </h2>
                      <div className="flex justify-between">
                        <span className="text-slate-400">Versión</span>
                        <strong className="font-mono text-amber-300">
                          V{ep.panel_revision} ({versionStatus})
                        </strong>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-400">QA automático</span>
                        <strong className={canReview ? "text-emerald-400" : "text-rose-400"}>
                          {canReview ? "QA aprobado" : "QA bloqueado"}
                        </strong>
                      </div>
                      <div>
                        <span className="text-slate-400">Hash SHA-256 vigente</span>
                        <code className="mt-1 block break-all rounded bg-slate-950 p-2 font-mono text-[11px] text-emerald-300">
                          {hash || "Pendiente"}
                        </code>
                      </div>

                      {signed ? (
                        <div className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 p-3 text-emerald-200">
                          <CheckCircle2 className="mb-1 h-4 w-4" />
                          Aprobado para publicar · Firmado {time(data.signature!.signed_at)}
                        </div>
                      ) : ep.status === "approved" ? (
                        <button
                          disabled={busy || !canReview || !data.preview}
                          onClick={() => setConfirmation("sign")}
                          className="w-full rounded-lg bg-emerald-500 px-4 py-2.5 font-bold text-slate-950 hover:bg-emerald-400 disabled:cursor-not-allowed disabled:bg-slate-800 disabled:text-slate-500"
                        >
                          Firmar aprobación final
                        </button>
                      ) : (
                        <button
                          disabled={
                            busy ||
                            !canReview ||
                            ep.editorial_hold ||
                            !["qa_passed", "pending_approval"].includes(ep.status)
                          }
                          onClick={() => act("approve", { render_id: data.render?.id })}
                          className="w-full rounded-lg bg-amber-500 px-4 py-2.5 font-bold text-slate-950 hover:bg-amber-400 disabled:cursor-not-allowed disabled:bg-slate-800 disabled:text-slate-500"
                        >
                          Aprobar episodio
                        </button>
                      )}
                    </section>

                    <section className="rounded-xl border border-slate-800 bg-[#111622] p-4 text-xs">
                      <h3 className="mb-2 flex items-center gap-1.5 font-bold text-slate-200">
                        <History className="h-4 w-4 text-amber-400" />
                        Historial de aprobaciones
                      </h3>
                      <div className="space-y-2">
                        {data.history?.length ? (
                          data.history.map((h) => (
                            <div key={h.id} className="rounded border border-slate-800 bg-[#0c101a] p-2.5">
                              <div className="flex justify-between">
                                <strong className="text-slate-100">{labels[h.action] || h.action}</strong>
                                <span className="font-mono text-slate-400">{time(h.created_at)}</span>
                              </div>
                              {h.metadata.reason && <p className="mt-1 text-slate-400">{h.metadata.reason}</p>}
                            </div>
                          ))
                        ) : (
                          <p className="text-slate-400">Sin registros aún.</p>
                        )}
                      </div>
                    </section>
                  </div>
                </div>
              )}

              {/* VIEW 8: DISTRIBUCIÓN (canales reales + paquetes descargables MVP) */}
              {activeNav === "distribucion" && ep && data && (
                <section className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-[#111622] p-4">
                    <div>
                      <h2 className="text-base font-bold text-slate-100">
                        Distribución · Canales web / YouTube y paquetes descargables MVP
                      </h2>
                      <p className="text-xs text-slate-400">
                        Los paquetes descargables son una salida válida del MVP para redes con API pendiente.
                      </p>
                    </div>
                    <button
                      disabled={!signed || busy}
                      onClick={() => setConfirmation("publish")}
                      className="rounded-lg bg-emerald-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-emerald-400 disabled:cursor-not-allowed disabled:bg-slate-800 disabled:text-slate-500"
                    >
                      Encolar publicación web
                    </button>
                  </div>

                  <div className="grid gap-3 md:grid-cols-2">
                    {data.distribution?.length ? (
                      data.distribution.map((d) => (
                        <div key={d.id} className="rounded-xl border border-slate-800 bg-[#111622] p-4 text-xs">
                          <div className="flex items-center justify-between">
                            <strong className="text-sm uppercase text-slate-100">{d.channel}</strong>
                            <span className="rounded bg-slate-800 px-2 py-0.5 font-mono text-amber-300">
                              {d.status}
                            </span>
                          </div>
                          {d.remote_post_id && (
                            <div className="mt-2 font-mono text-[11px] text-slate-400">ID: {d.remote_post_id}</div>
                          )}
                        </div>
                      ))
                    ) : (
                      <div className="rounded-xl border border-slate-800 bg-[#111622] p-4 text-xs text-slate-400 md:col-span-2">
                        {signed ? (
                          "Firma vigente detectada: listo para encolar publicación web."
                        ) : (
                          <span className="inline-flex items-center gap-1.5 text-amber-300">
                            <Lock className="h-3.5 w-3.5" /> Retenido hasta contar con firma SHA-256 vigente.
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="rounded-xl border border-slate-800 bg-[#111622] p-4">
                    <h3 className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-300">
                      <Package className="h-4 w-4 text-sky-400" />
                      Paquetes descargables para redes (MVP)
                    </h3>
                    <div className="grid gap-3 md:grid-cols-3">
                      {SOCIAL_MVP_PACKAGES.map((pkg) => (
                        <div key={pkg.id} className="rounded-lg border border-slate-800 bg-[#0d121c] p-3 text-xs">
                          <div className="flex items-center justify-between">
                            <strong className="text-slate-100">{pkg.name}</strong>
                            <span className="rounded bg-sky-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-sky-300">
                              API pendiente
                            </span>
                          </div>
                          <p className="mt-1 text-[11px] text-slate-400">{pkg.adaptation}</p>
                          <button
                            onClick={() => void handleDownloadSocialPackage(pkg)}
                            disabled={downloadingPkg === pkg.id}
                            className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-md bg-amber-500 px-3 py-1.5 font-bold text-slate-950 hover:bg-amber-400 disabled:opacity-50"
                          >
                            <Download className="h-3.5 w-3.5" />
                            {downloadingPkg === pkg.id ? "Empaquetando…" : "Descargar .zip"}
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                </section>
              )}

              {/* VIEW 9: ARCHIVOS (conectado a public.media_assets + character rigs) */}
              {activeNav === "archivos" && ep && data && (
                <section className="space-y-4">
                  <div className="flex flex-wrap gap-2">
                    {[
                      { id: "finales", label: `Finales (${finalAssets.length})` },
                      { id: "intermedios", label: `Intermedios (${intermediateAssets.length})` },
                      { id: "maestros", label: `Maestros (${masterAssets.length + characters.length})` },
                    ].map((t) => (
                      <button
                        key={t.id}
                        onClick={() => setArchiveTab(t.id as "finales" | "intermedios" | "maestros")}
                        className={`rounded-lg border px-3 py-1.5 text-xs font-semibold ${
                          archiveTab === t.id
                            ? "border-amber-500/50 bg-amber-500/15 text-amber-300"
                            : "border-slate-800 bg-[#111622] text-slate-400"
                        }`}
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>

                  <div className="space-y-2.5">
                    {archiveTab === "finales" &&
                      (finalAssets.length ? (
                        finalAssets.map((a) => (
                          <div key={a.id} className="rounded-xl border border-slate-800 bg-[#111622] p-4 text-xs">
                            <div className="font-mono font-bold text-slate-100">{a.storage_key}</div>
                            <div className="mt-1 font-mono text-[11px] text-emerald-300">
                              SHA-256: {a.sha256 ? shortHash(a.sha256) : "Pendiente"}
                            </div>
                            <div className="mt-0.5 text-slate-400">
                              Tipo: {a.asset_type} · V{ep.panel_revision} ({versionStatus})
                            </div>
                          </div>
                        ))
                      ) : (
                        <p className="rounded-xl border border-slate-800 bg-[#111622] p-4 text-xs text-slate-400">
                          Sin archivos finales registrados en media_assets para este episodio.
                        </p>
                      ))}

                    {archiveTab === "intermedios" &&
                      (intermediateAssets.length ? (
                        intermediateAssets.map((a) => (
                          <div key={a.id} className="rounded-xl border border-slate-800 bg-[#111622] p-4 text-xs">
                            <div className="font-mono font-bold text-slate-100">{a.storage_key}</div>
                            <div className="mt-1 text-slate-400">
                              Tipo: {a.asset_type} · {a.sha256 ? `SHA-256 ${shortHash(a.sha256)}` : "Sin hash"}
                            </div>
                          </div>
                        ))
                      ) : (
                        <p className="rounded-xl border border-slate-800 bg-[#111622] p-4 text-xs text-slate-400">
                          Sin archivos intermedios registrados en media_assets para este episodio.
                        </p>
                      ))}

                    {archiveTab === "maestros" && (
                      <>
                        {masterAssets.map((a) => (
                          <div key={a.id} className="rounded-xl border border-slate-800 bg-[#111622] p-4 text-xs">
                            <div className="font-mono font-bold text-slate-100">{a.storage_key}</div>
                            <div className="mt-1 font-mono text-[11px] text-emerald-300">
                              SHA-256: {a.sha256 ? shortHash(a.sha256) : "N/A"}
                            </div>
                          </div>
                        ))}
                        {characters.map((ch) => (
                          <div key={ch.id} className="rounded-xl border border-slate-800 bg-[#111622] p-4 text-xs">
                            <div className="font-mono font-bold text-amber-300">{ch.rig_asset_key}</div>
                            <div className="mt-1 text-slate-400">
                              Maestro de personaje · {ch.name} ({ch.slug})
                            </div>
                          </div>
                        ))}
                        {masterAssets.length === 0 && characters.length === 0 && (
                          <p className="rounded-xl border border-slate-800 bg-[#111622] p-4 text-xs text-slate-400">
                            Sin archivos maestros registrados.
                          </p>
                        )}
                      </>
                    )}
                  </div>
                </section>
              )}

              {/* VIEW 10: CONFIGURACIÓN (conectado a public.profiles + public.cost_ledger vía /api/v1/config) */}
              {activeNav === "configuracion" && (
                <section className="space-y-4">
                  <div className="flex flex-wrap gap-2">
                    {[
                      { id: "proveedores", label: "Proveedores y costos" },
                      { id: "calendario", label: "Calendario operativo" },
                      { id: "notificaciones", label: "Notificaciones" },
                      { id: "administradores", label: `Administradores (${admins.length})` },
                    ].map((t) => (
                      <button
                        key={t.id}
                        onClick={() =>
                          setConfigTab(t.id as "proveedores" | "calendario" | "notificaciones" | "administradores")
                        }
                        className={`rounded-lg border px-3 py-1.5 text-xs font-semibold ${
                          configTab === t.id
                            ? "border-amber-500/50 bg-amber-500/15 text-amber-300"
                            : "border-slate-800 bg-[#111622] text-slate-400"
                        }`}
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>

                  {configTab === "proveedores" && (
                    <div className="space-y-4">
                      <div className="space-y-3 rounded-xl border border-slate-800 bg-[#111622] p-4 text-xs">
                        <div className="flex items-center justify-between">
                          <h3 className="font-bold text-slate-100">Acumulado por proveedor (cost_ledger)</h3>
                          <Link href="/costs" className="text-amber-300 hover:underline">
                            Abrir tablero completo (/costs) →
                          </Link>
                        </div>
                        {providerTotals.length ? (
                          <div className="grid gap-2.5 sm:grid-cols-2">
                            {providerTotals.map((p) => (
                              <div key={p.provider} className="rounded-lg border border-slate-800 bg-[#0d121c] p-3">
                                <div className="flex items-center justify-between">
                                  <strong className="text-slate-100">{p.provider}</strong>
                                  <span className="font-mono font-bold text-emerald-300">
                                    ${p.totalUsd.toFixed(4)} USD
                                  </span>
                                </div>
                                <div className="mt-1 text-[11px] text-slate-400">{p.count} operaciones registradas</div>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <p className="text-slate-400">Aún no hay registros en cost_ledger.</p>
                        )}
                      </div>

                      {data?.costs?.length ? (
                        <div className="space-y-2 rounded-xl border border-slate-800 bg-[#111622] p-4 text-xs">
                          <h3 className="font-bold text-slate-100">Costos de este episodio</h3>
                          {data.costs.map((c, i) => (
                            <div key={i} className="flex justify-between rounded border border-slate-800 bg-[#0d121c] p-2.5">
                              <span>
                                {c.provider} · {c.operation}
                              </span>
                              <strong className="font-mono text-emerald-300">
                                {c.amount} {c.currency}
                              </strong>
                            </div>
                          ))}
                        </div>
                      ) : null}
                    </div>
                  )}

                  {configTab === "calendario" && (
                    <div className="space-y-2 rounded-xl border border-slate-800 bg-[#111622] p-4 text-xs">
                      {OPERATIONAL_CALENDAR.map((slot) => (
                        <div
                          key={slot.time + slot.stage}
                          className="flex flex-wrap items-center justify-between gap-2 rounded border border-slate-800 bg-[#0d121c] p-2.5"
                        >
                          <div className="flex items-center gap-2.5">
                            <CalendarClock className="h-3.5 w-3.5 text-amber-400" />
                            <span className="font-mono font-bold text-amber-300">{slot.time}</span>
                            <strong className="text-slate-100">{slot.stage}</strong>
                            <span className="text-slate-400">— {slot.detail}</span>
                          </div>
                          <span className="font-mono text-[11px] text-slate-400">{slot.owner}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  {configTab === "notificaciones" && (
                    <div className="space-y-2 rounded-xl border border-slate-800 bg-[#111622] p-4 text-xs">
                      <p className="text-slate-200">
                        <strong className="text-rose-300">Crítica:</strong> episodio no listo a las 06:45 → WhatsApp a ambos administradores.
                      </p>
                      <p className="text-slate-200">
                        <strong className="text-red-300">Bloqueante:</strong> silencio &gt; 3s, desfase labial crítico o error de render.
                      </p>
                      <p className="text-slate-200">
                        <strong className="text-amber-300">Acción requerida:</strong> falta aprobación final antes de las 08:00.
                      </p>
                      <p className="text-slate-200">
                        <strong className="text-sky-300">Informativa:</strong> avance automático por corte de las 04:30.
                      </p>
                    </div>
                  )}

                  {configTab === "administradores" && (
                    <div className="grid gap-3 md:grid-cols-2">
                      {admins.length ? (
                        admins.map((adm) => (
                          <div key={adm.id} className="rounded-xl border border-slate-800 bg-[#111622] p-4 text-xs">
                            <div className="flex items-center justify-between">
                              <div className="font-bold text-slate-100">
                                {adm.full_name || adm.email || "Administrador"}
                              </div>
                              <span
                                className={`rounded px-2 py-0.5 font-semibold ${
                                  adm.is_active
                                    ? "bg-emerald-500/15 text-emerald-300"
                                    : "bg-slate-800 text-slate-400"
                                }`}
                              >
                                {adm.is_active ? "Activo" : "Inactivo"}
                              </span>
                            </div>
                            <div className="mt-1 font-mono text-[11px] text-slate-300">{adm.email || adm.id}</div>
                            <div className="mt-1 text-slate-500">Rol: {adm.role} · Firma SHA-256</div>
                          </div>
                        ))
                      ) : (
                        <p className="text-xs text-slate-400">No se encontraron administradores en public.profiles.</p>
                      )}
                    </div>
                  )}
                </section>
              )}
            </>
          )}
        </main>
      </div>

      {/* Modal de confirmación de Firma SHA-256 / Publicación Web */}
      {confirmation && ep && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-xl border border-slate-700 bg-[#111622] p-5 text-xs shadow-2xl">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-100">
              {confirmation === "sign" ? (
                <ShieldCheck className="h-5 w-5 text-emerald-400" />
              ) : (
                <AlertTriangle className="h-5 w-5 text-amber-400" />
              )}
              {confirmation === "sign"
                ? `Firmar aprobación final · V${ep.panel_revision}`
                : `Confirmar envío a la cola web · V${ep.panel_revision}`}
            </div>
            <p className="mt-2 text-slate-400">Hash SHA-256 verificado para esta versión:</p>
            <code className="mt-1.5 block break-all rounded bg-slate-950 p-2.5 font-mono text-[11px] text-emerald-300">
              {hash}
            </code>
            <div className="mt-4 flex justify-end gap-2">
              <button
                onClick={() => setConfirmation("")}
                className="rounded-lg border border-slate-700 bg-slate-800 px-3.5 py-2 font-semibold text-slate-200 hover:bg-slate-700"
              >
                Cancelar
              </button>
              <button
                disabled={busy}
                onClick={() =>
                  confirmation === "sign"
                    ? act("approvals/final", {
                        render_id: data?.render?.id,
                        sha256: hash,
                        scope: ["web"],
                        confirm: true,
                      })
                    : act("distribution/publish", { channels: ["web"] })
                }
                className="rounded-lg bg-emerald-500 px-4 py-2 font-bold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
              >
                Confirmar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
