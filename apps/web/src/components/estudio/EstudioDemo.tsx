"use client";

/**
 * Estudio · Modo Demo Híbrido
 * Escenas derivadas de las cápsulas del guion. Permite subir/reemplazar
 * audio/imagen/video (blob: URL en sesión), pegar URLs, regenerar una escena
 * con IA (simulado) y marcarla lista manualmente.
 */

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  Clapperboard,
  Film,
  Image as ImageIcon,
  Link2,
  LoaderCircle,
  Music,
  RefreshCw,
  Send,
  Upload,
  Video as VideoIcon,
  Wand2,
} from "lucide-react";
import { getOperationalDateCST } from "@/lib/supabase/panel";
import {
  demoActions,
  getDemoState,
  useDemoGuion,
  useDemoStudio,
} from "@/data/demo/demoStore";
import { createInitialGuionDoc } from "@/data/demo/guionesDemo";
import {
  createApprovalState,
  createStudioState,
  simulatedScenePoster,
  newMediaId,
  registerMedia,
  getMediaUrl,
  type DemoAsset,
  type MediaKind,
  type SceneMedia,
  type StudioScene,
} from "@/data/demo";

function mediaUrl(media?: SceneMedia): string | null {
  if (!media) return null;
  if (media.source === "upload") return getMediaUrl(media.mediaId);
  return media.url ?? null;
}

const KIND_META: Record<
  MediaKind,
  { label: string; Icon: typeof Music; accept: string }
> = {
  audio: { label: "Audio", Icon: Music, accept: "audio/*" },
  image: { label: "Imagen", Icon: ImageIcon, accept: "image/*" },
  video: { label: "Video", Icon: VideoIcon, accept: "video/*" },
};

interface SceneCardProps {
  scene: StudioScene;
  index: number;
  onChange: (next: StudioScene) => void;
  onRegisterAsset: (asset: DemoAsset) => void;
}

function SceneCard({ scene, index, onChange, onRegisterAsset }: SceneCardProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [pickerKind, setPickerKind] = useState<MediaKind>("audio");
  const [urlKind, setUrlKind] = useState<MediaKind>("image");
  const [urlValue, setUrlValue] = useState("");

  const ready = scene.status === "ready";
  const generating = scene.status === "generating";

  const setMedia = (kind: MediaKind, media: SceneMedia) => {
    onChange({ ...scene, [kind]: media, status: "ready" });
  };

  const handleFile = (file: File | undefined | null) => {
    if (!file) return;
    const kind = pickerKind;
    const mediaId = newMediaId();
    const blobUrl = registerMedia(mediaId, file);
    const media: SceneMedia = {
      kind,
      name: file.name,
      source: "upload",
      mediaId,
      mime: file.type,
      size: file.size,
      updatedAt: new Date().toISOString(),
    };
    setMedia(kind, media);
    onRegisterAsset({
      id: `asset-${mediaId}`,
      name: file.name,
      kind,
      source: "upload",
      mediaId,
      mime: file.type,
      size: file.size,
      sceneKey: scene.key,
      sceneTitle: scene.title,
      createdAt: new Date().toISOString(),
    });
    // blobUrl se usa solo para forzar la vista previa inmediata; el registro ya lo tiene.
    void blobUrl;
  };

  const openPicker = (kind: MediaKind) => {
    setPickerKind(kind);
    // Espera al siguiente frame para que el input actualice su `accept`.
    window.setTimeout(() => fileInputRef.current?.click(), 0);
  };

  const handleAddUrl = () => {
    const url = urlValue.trim();
    if (!url) return;
    const media: SceneMedia = {
      kind: urlKind,
      name: url.split("/").pop()?.slice(0, 48) || `URL ${urlKind}`,
      source: "url",
      url,
      updatedAt: new Date().toISOString(),
    };
    setMedia(urlKind, media);
    onRegisterAsset({
      id: `asset-url-${Date.now()}`,
      name: media.name,
      kind: urlKind,
      source: "url",
      url,
      sceneKey: scene.key,
      sceneTitle: scene.title,
      createdAt: new Date().toISOString(),
    });
    setUrlValue("");
  };

  const handleRegenerate = () => {
    onChange({ ...scene, status: "generating" });
    window.setTimeout(() => {
      const poster = simulatedScenePoster(scene.title, index + scene.aiVersion);
      onChange({
        ...scene,
        status: "ready",
        aiVersion: scene.aiVersion + 1,
        image: {
          kind: "image",
          name: `poster-ia-${scene.key}-v${scene.aiVersion + 1}.svg`,
          source: "ai",
          url: poster,
          updatedAt: new Date().toISOString(),
        },
        note: "Escena regenerada por el motor simulado (placeholder visual).",
      });
    }, 1100);
  };

  const audioUrl = mediaUrl(scene.audio);
  const imageUrl = mediaUrl(scene.image);
  const videoUrl = mediaUrl(scene.video);

  return (
    <article
      className={`rounded-2xl border p-4 transition sm:p-5 ${
        ready
          ? "border-emerald-500/30 bg-[#0e1a18]"
          : generating
            ? "border-amber-400/40 bg-[#171a26]"
            : "border-slate-800/90 bg-[#101623]"
      }`}
    >
      <input
        ref={fileInputRef}
        type="file"
        className="hidden"
        accept={KIND_META[pickerKind].accept}
        onChange={(e) => {
          handleFile(e.target.files?.[0]);
          e.target.value = "";
        }}
      />

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded bg-slate-800 px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-amber-300">
              {scene.segmentNumber ? `Cápsula ${scene.segmentNumber}` : scene.key}
            </span>
            <span
              className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase ${
                ready
                  ? "border-emerald-500/40 bg-emerald-500/12 text-emerald-300"
                  : generating
                    ? "border-amber-400/45 bg-amber-500/15 text-amber-200"
                    : "border-slate-700 bg-slate-800/70 text-slate-400"
              }`}
            >
              {generating ? (
                <LoaderCircle className="h-3 w-3 animate-spin" />
              ) : ready ? (
                <CheckCircle2 className="h-3 w-3" />
              ) : (
                <Film className="h-3 w-3" />
              )}
              {generating ? "Generando" : ready ? "Lista" : "Pendiente"}
            </span>
            {scene.aiVersion > 0 && (
              <span className="font-mono text-[10px] text-slate-500">
                IA v{scene.aiVersion}
              </span>
            )}
          </div>
          <h3 className="mt-1.5 truncate text-sm font-bold text-slate-50">
            {scene.title}
          </h3>
          <p className="mt-0.5 text-[11px] text-slate-400">
            {scene.character} · tono {scene.tone}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={handleRegenerate}
            disabled={generating}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#FF6B2B]/40 bg-[#FF6B2B]/12 px-2.5 py-1.5 text-[11px] font-bold text-[#FF9A6B] transition hover:bg-[#FF6B2B]/22 disabled:opacity-50"
          >
            <Wand2 className="h-3.5 w-3.5" />
            Regenerar escena con IA (Simulado)
          </button>
          <button
            type="button"
            onClick={() =>
              onChange({ ...scene, status: ready ? "pending" : "ready" })
            }
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-bold transition ${
              ready
                ? "border-slate-700 bg-slate-900/70 text-slate-300 hover:bg-slate-800"
                : "border-emerald-500/45 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25"
            }`}
          >
            <CheckCircle2 className="h-3.5 w-3.5" />
            {ready ? "Quitar lista" : "Marcar lista manualmente"}
          </button>
        </div>
      </div>

      {/* Previsualizaciones */}
      <div className="mt-3 grid gap-3 md:grid-cols-[1.4fr_1fr]">
        <div className="space-y-2">
          {videoUrl ? (
            <video
              src={videoUrl}
              controls
              className="aspect-video w-full rounded-xl border border-slate-800 bg-black object-contain"
            />
          ) : imageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={imageUrl}
              alt={scene.title}
              className="aspect-video w-full rounded-xl border border-slate-800 object-cover"
            />
          ) : (
            <div className="flex aspect-video w-full flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-slate-700 bg-[#0b1019] text-slate-500">
              <Clapperboard className="h-7 w-7" />
              <span className="text-[11px]">
                Sin imagen/video · sube un medio o regenera con IA
              </span>
            </div>
          )}
          {audioUrl && (
            <audio src={audioUrl} controls className="w-full" />
          )}
          {!audioUrl && scene.audio?.source === "upload" && (
            <p className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1.5 text-[10px] text-amber-200">
              El audio subido ({scene.audio.name}) pertenece a esta sesión;
              vuelve a subirlo tras recargar.
            </p>
          )}
          {scene.note && (
            <p className="text-[10px] italic text-slate-500">{scene.note}</p>
          )}
        </div>

        {/* Controles de medios */}
        <div className="space-y-2.5 rounded-xl border border-slate-800 bg-[#0b1019] p-3">
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
            Subir / reemplazar medio
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            {(Object.keys(KIND_META) as MediaKind[]).map((kind) => {
              const meta = KIND_META[kind];
              const active = Boolean(scene[kind]);
              return (
                <button
                  key={kind}
                  type="button"
                  onClick={() => openPicker(kind)}
                  className={`inline-flex flex-col items-center gap-1 rounded-lg border px-1 py-2 text-[10px] font-bold transition ${
                    active
                      ? "border-sky-500/45 bg-sky-500/12 text-sky-200"
                      : "border-slate-700 bg-slate-900/70 text-slate-300 hover:border-slate-600 hover:bg-slate-800"
                  }`}
                >
                  <meta.Icon className="h-4 w-4" />
                  {meta.label}
                  {active && <span className="text-[9px] text-emerald-300">●</span>}
                </button>
              );
            })}
          </div>

          <div className="border-t border-slate-800 pt-2.5">
            <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-500">
              <Link2 className="h-3 w-3" /> O pegar URL directa
            </div>
            <div className="mt-1.5 flex gap-1.5">
              <select
                value={urlKind}
                onChange={(e) => setUrlKind(e.target.value as MediaKind)}
                className="rounded-lg border border-slate-700 bg-[#0a0f18] px-1.5 py-1.5 text-[11px] text-slate-200 focus:border-amber-500/60 focus:outline-none"
              >
                <option value="image">Imagen</option>
                <option value="video">Video</option>
                <option value="audio">Audio</option>
              </select>
              <input
                type="url"
                value={urlValue}
                onChange={(e) => setUrlValue(e.target.value)}
                placeholder="https://..."
                className="min-w-0 flex-1 rounded-lg border border-slate-700 bg-[#0a0f18] px-2 py-1.5 text-[11px] text-slate-100 placeholder:text-slate-600 focus:border-amber-500/60 focus:outline-none"
              />
              <button
                type="button"
                onClick={handleAddUrl}
                className="inline-flex items-center rounded-lg border border-amber-500/40 bg-amber-500/15 px-2 py-1.5 text-[11px] font-bold text-amber-200 hover:bg-amber-500/25"
                title="Agregar URL"
              >
                <Upload className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </article>
  );
}

export function EstudioDemo() {
  const [date] = useState(() => getOperationalDateCST());
  const guion = useDemoGuion(date);
  const studio = useDemoStudio(date);

  // Asegura un estado de estudio derivado del guion actual.
  useEffect(() => {
    if (studio) return;
    const capsules =
      guion?.capsules ??
      getDemoState().guionesByDate[date]?.capsules ??
      createInitialGuionDoc(date).capsules;
    demoActions.saveStudio(date, createStudioState(date, capsules));
  }, [studio, date, guion]);

  const scenes = studio?.scenes ?? [];
  const readyCount = scenes.filter((s) => s.status === "ready").length;
  const allReady = scenes.length > 0 && readyCount === scenes.length;

  const updateScene = (next: StudioScene) => {
    const current = getDemoState().studioByDate[date];
    if (!current) return;
    demoActions.saveStudio(date, {
      ...current,
      updatedAt: new Date().toISOString(),
      scenes: current.scenes.map((s) => (s.key === next.key ? next : s)),
    });
  };

  const registerAsset = (asset: DemoAsset) => demoActions.addAssets([asset]);

  const sendToApproval = () => {
    const current = getDemoState().studioByDate[date];
    if (!current) return;
    demoActions.saveStudio(date, {
      ...current,
      sentToApproval: true,
      updatedAt: new Date().toISOString(),
    });
    if (!getDemoState().approvalByDate[date]) {
      demoActions.saveApproval(date, createApprovalState(date));
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-100 sm:text-2xl">
            Estudio · Producción de Escenas
          </h1>
          <p className="mt-0.5 text-xs text-slate-400">
            Modo híbrido: sube medios, regenera escenas o márcalas listas
            manualmente aunque el motor de render esté apagado.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/guiones"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#101623] px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-800"
          >
            <RefreshCw className="h-3.5 w-3.5 text-amber-400" />
            Editar guion
          </Link>
          <Link
            href="/aprobacion"
            onClick={sendToApproval}
            aria-disabled={!allReady}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-extrabold transition ${
              allReady
                ? "bg-[#FF6B2B] text-[#132238] shadow-md shadow-[#FF6B2B]/20 hover:bg-[#ff7d44]"
                : "pointer-events-none cursor-not-allowed bg-slate-800 text-slate-500"
            }`}
          >
            <Send className="h-4 w-4" />
            Enviar episodio a Aprobación ({readyCount}/{scenes.length})
          </Link>
        </div>
      </div>

      {/* Barra de progreso */}
      <section className="rounded-2xl border border-slate-800/90 bg-[#101623] p-4">
        <div className="flex items-center justify-between text-xs">
          <span className="font-bold uppercase tracking-wider text-slate-300">
            Escenas listas
          </span>
          <span className="font-mono font-bold text-emerald-300">
            {readyCount} / {scenes.length}
          </span>
        </div>
        <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-800">
          <div
            className="h-full rounded-full bg-gradient-to-r from-amber-400 to-emerald-400 transition-all"
            style={{
              width: `${scenes.length ? (readyCount / scenes.length) * 100 : 0}%`,
            }}
          />
        </div>
        {studio?.sentToApproval && (
          <p className="mt-2.5 text-[11px] font-semibold text-emerald-300">
            Episodio enviado a Aprobación.{" "}
            <Link href="/aprobacion" className="underline">
              Ir a firmar →
            </Link>
          </p>
        )}
      </section>

      <div className="grid gap-4 xl:grid-cols-2">
        {scenes.map((scene, i) => (
          <SceneCard
            key={scene.key}
            scene={scene}
            index={i}
            onChange={updateScene}
            onRegisterAsset={registerAsset}
          />
        ))}
      </div>
    </div>
  );
}
