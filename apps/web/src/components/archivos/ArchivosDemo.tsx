"use client";

/**
 * Archivos · Modo Demo
 * Lista assets generados/subidos en la sesión (incluidos los de Estudio).
 * Sube archivos reales (blob: URL para previsualizar) o registra URLs.
 * Los metadatos persisten; los archivos locales viven en la sesión.
 */

import { useRef, useState } from "react";
import {
  File as FileIcon,
  FileText,
  FolderArchive,
  Image as ImageIcon,
  Link2,
  Music,
  Plus,
  Trash2,
  Upload,
  Video as VideoIcon,
} from "lucide-react";
import {
  demoActions,
  useDemoAssets,
} from "@/data/demo/demoStore";
import {
  formatBytes,
  kindFromMime,
  newMediaId,
  registerMedia,
  getMediaUrl,
  type DemoAsset,
} from "@/data/demo";

function AssetPreview({ asset }: { asset: DemoAsset }) {
  const url =
    asset.source === "upload" ? getMediaUrl(asset.mediaId) : asset.url ?? null;

  if (asset.kind === "image" && url) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={url}
        alt={asset.name}
        className="h-full w-full object-cover"
      />
    );
  }
  if (asset.kind === "video" && url) {
    return <video src={url} muted className="h-full w-full object-cover" />;
  }
  const Icon =
    asset.kind === "audio"
      ? Music
      : asset.kind === "video"
        ? VideoIcon
        : asset.kind === "image"
          ? ImageIcon
          : asset.kind === "document" || asset.kind === "subtitle"
            ? FileText
            : FileIcon;
  return (
    <span className="flex h-full w-full items-center justify-center bg-slate-900 text-slate-500">
      <Icon className="h-8 w-8" />
    </span>
  );
}

export function ArchivosDemo() {
  const assets = useDemoAssets();
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [url, setUrl] = useState("");
  const [urlName, setUrlName] = useState("");

  const handleFiles = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const created: DemoAsset[] = [];
    Array.from(files).forEach((file) => {
      const mediaId = newMediaId();
      registerMedia(mediaId, file);
      created.push({
        id: `asset-${mediaId}`,
        name: file.name,
        kind: kindFromMime(file.type, file.name),
        source: "upload",
        mediaId,
        mime: file.type,
        size: file.size,
        createdAt: new Date().toISOString(),
      });
    });
    demoActions.addAssets(created);
  };

  const handleAddUrl = () => {
    const value = url.trim();
    if (!value) return;
    const name =
      urlName.trim() || value.split("/").pop()?.slice(0, 60) || "Recurso URL";
    const kind = /\.(mp3|wav|m4a|aac)(\?|$)/i.test(value)
      ? "audio"
      : /\.(mp4|mov|webm|mkv)(\?|$)/i.test(value)
        ? "video"
        : /\.(png|jpe?g|gif|webp|svg)(\?|$)/i.test(value)
          ? "image"
          : "other";
    demoActions.addAssets([
      {
        id: `asset-url-${Date.now()}`,
        name,
        kind,
        source: "url",
        url: value,
        createdAt: new Date().toISOString(),
      },
    ]);
    setUrl("");
    setUrlName("");
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-100 sm:text-2xl">
            Archivos y Medios del Episodio
          </h1>
          <p className="mt-0.5 text-xs text-slate-400">
            Assets de video, audio, imagen, subtítulos y documentos generados o
            subidos durante la sesión.
          </p>
        </div>
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#FF6B2B] px-3.5 py-2 text-xs font-extrabold text-[#132238] shadow-md shadow-[#FF6B2B]/20 transition hover:bg-[#ff7d44]"
        >
          <Upload className="h-4 w-4" />
          Subir archivos
        </button>
        <input
          ref={fileRef}
          type="file"
          multiple
          className="hidden"
          onChange={(e) => {
            handleFiles(e.target.files);
            e.target.value = "";
          }}
        />
      </div>

      {/* Agregar por URL */}
      <section className="rounded-2xl border border-slate-800/90 bg-[#101623] p-4">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-400">
            <Link2 className="h-3.5 w-3.5 text-amber-400" />
            Registrar URL
          </div>
          <input
            value={urlName}
            onChange={(e) => setUrlName(e.target.value)}
            placeholder="Nombre (opcional)"
            className="rounded-lg border border-slate-700 bg-[#0a0f18] px-3 py-2 text-xs text-slate-100 placeholder:text-slate-600 focus:border-amber-500/60 focus:outline-none sm:w-52"
          />
          <input
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://.../maestro.mp4"
            className="min-w-0 flex-1 rounded-lg border border-slate-700 bg-[#0a0f18] px-3 py-2 text-xs text-slate-100 placeholder:text-slate-600 focus:border-amber-500/60 focus:outline-none"
          />
          <button
            type="button"
            onClick={handleAddUrl}
            disabled={!url.trim()}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/12 px-4 py-2 text-xs font-bold text-amber-200 hover:bg-amber-500/22 disabled:opacity-50"
          >
            <Plus className="h-3.5 w-3.5" />
            Agregar
          </button>
        </div>
      </section>

      {assets.length === 0 ? (
        <section className="rounded-2xl border border-dashed border-slate-700 bg-[#101623]/60 p-12 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-800/80 text-slate-400">
            <FolderArchive className="h-7 w-7" />
          </div>
          <h2 className="mt-4 text-sm font-bold text-slate-100">
            Aún no hay archivos en esta sesión
          </h2>
          <p className="mx-auto mt-1.5 max-w-md text-xs text-slate-400">
            Sube el maestro de video, pistas de audio, imágenes o subtítulos; o
            agrega la URL de un asset en R2. Los medios que subas en el Estudio
            también aparecerán aquí.
          </p>
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="mt-5 inline-flex items-center gap-2 rounded-xl bg-amber-500 px-4 py-2.5 text-xs font-extrabold text-slate-950 hover:bg-amber-400"
          >
            <Upload className="h-4 w-4" />
            Subir mi primer archivo
          </button>
        </section>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {assets.map((asset) => {
            const playable =
              asset.source === "upload"
                ? getMediaUrl(asset.mediaId)
                : asset.url ?? null;
            return (
              <article
                key={asset.id}
                className="group flex flex-col overflow-hidden rounded-2xl border border-slate-800/90 bg-[#101623]"
              >
                <div className="relative aspect-video w-full overflow-hidden border-b border-slate-800">
                  <AssetPreview asset={asset} />
                  <span className="absolute left-2 top-2 rounded-md bg-[#0b1019]/85 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-amber-300 ring-1 ring-slate-700">
                    {asset.kind}
                  </span>
                  <button
                    type="button"
                    onClick={() => demoActions.removeAsset(asset.id)}
                    title="Eliminar de la lista"
                    className="absolute right-2 top-2 rounded-md bg-[#0b1019]/85 p-1.5 text-slate-300 ring-1 ring-slate-700 transition hover:text-rose-300"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
                <div className="flex flex-1 flex-col gap-1.5 p-3.5">
                  <h3
                    className="truncate text-xs font-bold text-slate-100"
                    title={asset.name}
                  >
                    {asset.name}
                  </h3>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[10px] text-slate-500">
                    <span className="uppercase">{asset.source}</span>
                    {asset.size ? <span>{formatBytes(asset.size)}</span> : null}
                    {asset.sceneTitle && (
                      <span className="truncate">· {asset.sceneTitle}</span>
                    )}
                  </div>
                  {asset.kind === "audio" && playable && (
                    <audio src={playable} controls className="mt-1 w-full" />
                  )}
                  {asset.source === "upload" && !playable && (
                    <p className="rounded-md border border-amber-500/25 bg-amber-500/8 px-2 py-1 text-[10px] text-amber-200">
                      Archivo local disponible solo en esta sesión.
                    </p>
                  )}
                  {playable && asset.kind !== "audio" && (
                    <a
                      href={playable}
                      target="_blank"
                      rel="noopener noreferrer"
                      download={asset.source === "upload" ? asset.name : undefined}
                      className="mt-auto inline-flex items-center gap-1.5 pt-1 text-[11px] font-bold text-amber-300 hover:text-amber-200"
                    >
                      {asset.kind === "video" ? (
                        <VideoIcon className="h-3.5 w-3.5" />
                      ) : (
                        <ImageIcon className="h-3.5 w-3.5" />
                      )}
                      Abrir / descargar
                    </a>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
