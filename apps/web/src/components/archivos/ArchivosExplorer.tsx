"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Check,
  Copy,
  Download,
  Eye,
  FileAudio,
  FileImage,
  FileVideo,
  FolderArchive,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  X,
} from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase";
import { shortenSha256 } from "@/lib/supabase/panel";
import {
  fetchArchivosSnapshot,
  formatBytes,
  requestSignedAssetUrl,
  type ArchiveAssetRecord,
  type ArchiveCategory,
  type ArchivosSnapshot,
  type MediaKindFilter,
} from "@/lib/supabase/archivos";

interface ArchivosExplorerProps {
  initialSnapshot: ArchivosSnapshot;
}

function formatSec(sec: number | null): string {
  if (sec === null || !Number.isFinite(sec)) return "—";
  const safe = Math.max(0, Math.round(sec));
  return `${String(Math.floor(safe / 60)).padStart(2, "0")}:${String(safe % 60).padStart(2, "0")}`;
}

export function ArchivosExplorer({ initialSnapshot }: ArchivosExplorerProps) {
  const [snapshot, setSnapshot] = useState<ArchivosSnapshot>(initialSnapshot);
  const [activeCategory, setActiveCategory] =
    useState<ArchiveCategory>("finales");
  const [dateFilter, setDateFilter] = useState<string>("all");
  const [kindFilter, setKindFilter] = useState<MediaKindFilter>("all");
  const [integrityFilter, setIntegrityFilter] = useState<
    "all" | "verified" | "unverified"
  >("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [busyAssetId, setBusyAssetId] = useState<string | null>(null);
  const [previewModal, setPreviewModal] = useState<{
    asset: ArchiveAssetRecord;
    url: string;
  } | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const errorTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const supabase = useMemo(() => {
    try {
      return createSupabaseBrowserClient();
    } catch {
      return null;
    }
  }, []);

  const showError = useCallback((text: string) => {
    setErrorMsg(text);
    if (errorTimer.current) clearTimeout(errorTimer.current);
    errorTimer.current = setTimeout(() => setErrorMsg(null), 5500);
  }, []);

  const refresh = useCallback(async () => {
    if (!supabase) return;
    setRefreshing(true);
    try {
      const next = await fetchArchivosSnapshot(supabase);
      setSnapshot(next);
    } catch (err) {
      showError(
        err instanceof Error ? err.message : "Error al cargar archivos.",
      );
    } finally {
      setRefreshing(false);
    }
  }, [supabase, showError]);

  useEffect(() => {
    if (!supabase) return;
    const channel = supabase
      .channel("archivos-explorer")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "media_assets" },
        () => {
          void refresh();
        },
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [supabase, refresh]);

  useEffect(() => {
    return () => {
      if (errorTimer.current) clearTimeout(errorTimer.current);
    };
  }, []);

  const filteredAssets = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return snapshot.assets.filter((a) => {
      if (a.category !== activeCategory) return false;
      if (dateFilter !== "all" && a.episodeDate !== dateFilter) return false;
      if (kindFilter !== "all" && a.mediaKind !== kindFilter) return false;
      if (integrityFilter === "verified" && !a.integrityVerified) return false;
      if (integrityFilter === "unverified" && a.integrityVerified) return false;
      if (!q) return true;
      return (
        a.fileName.toLowerCase().includes(q) ||
        a.storageKey.toLowerCase().includes(q) ||
        a.sha256.toLowerCase().includes(q) ||
        (a.episodeDate?.includes(q) ?? false)
      );
    });
  }, [
    snapshot.assets,
    activeCategory,
    dateFilter,
    kindFilter,
    integrityFilter,
    searchQuery,
  ]);

  const handleCopySha = async (id: string, hash: string) => {
    try {
      await navigator.clipboard.writeText(hash);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1600);
    } catch {
      // ignore
    }
  };

  const handlePreview = async (asset: ArchiveAssetRecord) => {
    setBusyAssetId(`prev:${asset.id}`);
    try {
      const { url } = await requestSignedAssetUrl(asset.id, "inline");
      setPreviewModal({ asset, url });
    } catch (err) {
      showError(
        err instanceof Error
          ? err.message
          : "No se pudo abrir la previsualización.",
      );
    } finally {
      setBusyAssetId(null);
    }
  };

  const handleDownload = async (asset: ArchiveAssetRecord) => {
    setBusyAssetId(`dl:${asset.id}`);
    try {
      const { url } = await requestSignedAssetUrl(asset.id, "attachment");
      window.open(url, "_blank", "noopener,noreferrer");
    } catch (err) {
      showError(
        err instanceof Error ? err.message : "No se pudo iniciar la descarga.",
      );
    } finally {
      setBusyAssetId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-100 sm:text-2xl">
            Archivos · Repositorio de Entregables
          </h1>
          <p className="mt-0.5 text-xs text-slate-400">
            Explorador auditado de activos en Cloudflare R2 organizados en
            Finales, Intermedios y Maestros con verificación SHA-256.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void refresh()}
          disabled={refreshing}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-[#101623] px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-800/80 disabled:opacity-60"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${refreshing ? "animate-spin text-amber-400" : "text-slate-400"}`}
          />
          Actualizar
        </button>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 rounded-xl border border-rose-500/45 bg-rose-500/12 px-4 py-3 text-xs text-rose-200"
        >
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400" />
            <span>{errorMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setErrorMsg(null)}
            className="rounded p-0.5 hover:bg-slate-800/60"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Primary Category Tabs + Filters */}
      <section className="space-y-3 rounded-2xl border border-slate-800/90 bg-[#101623] p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5" role="tablist">
            {(
              [
                {
                  id: "finales",
                  label: "Finales",
                  count: snapshot.countsByCategory.finales,
                },
                {
                  id: "intermedios",
                  label: "Intermedios",
                  count: snapshot.countsByCategory.intermedios,
                },
                {
                  id: "maestros",
                  label: "Maestros",
                  count: snapshot.countsByCategory.maestros,
                },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                role="tab"
                type="button"
                aria-selected={activeCategory === tab.id}
                onClick={() => setActiveCategory(tab.id)}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-1.5 text-xs font-semibold transition ${
                  activeCategory === tab.id
                    ? "border-amber-500/40 bg-amber-500/15 text-amber-200"
                    : "border-transparent bg-slate-900/60 text-slate-400 hover:text-slate-200"
                }`}
              >
                <span>{tab.label}</span>
                <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px]">
                  {tab.count}
                </span>
              </button>
            ))}
          </div>

          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar clave R2 o SHA-256..."
              className="w-60 rounded-lg border border-slate-800 bg-[#0a0f18] py-1.5 pl-8 pr-3 text-xs text-slate-100 placeholder:text-slate-500 focus:border-amber-500/60 focus:outline-none"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 border-t border-slate-800/80 pt-3 text-xs">
          <select
            aria-label="Filtrar por fecha"
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value)}
            className="rounded-lg border border-slate-800 bg-[#0b1019] px-2.5 py-1.5 font-mono text-[11px] text-slate-200 outline-none"
          >
            <option value="all" className="bg-slate-900">
              Todas las fechas
            </option>
            {snapshot.availableDates.map((d) => (
              <option key={d} value={d} className="bg-slate-900">
                {d}
              </option>
            ))}
          </select>

          <select
            aria-label="Filtrar por tipo de medio"
            value={kindFilter}
            onChange={(e) => setKindFilter(e.target.value as MediaKindFilter)}
            className="rounded-lg border border-slate-800 bg-[#0b1019] px-2.5 py-1.5 text-[11px] text-slate-200 outline-none"
          >
            <option value="all" className="bg-slate-900">
              Todos los tipos
            </option>
            <option value="video" className="bg-slate-900">
              Video
            </option>
            <option value="audio" className="bg-slate-900">
              Audio
            </option>
            <option value="image" className="bg-slate-900">
              Imagen / Rig
            </option>
          </select>

          <select
            aria-label="Filtrar por integridad"
            value={integrityFilter}
            onChange={(e) =>
              setIntegrityFilter(
                e.target.value as "all" | "verified" | "unverified",
              )
            }
            className="rounded-lg border border-slate-800 bg-[#0b1019] px-2.5 py-1.5 text-[11px] text-slate-200 outline-none"
          >
            <option value="all" className="bg-slate-900">
              Integridad: Todos
            </option>
            <option value="verified" className="bg-slate-900">
              SHA-256 Verificado
            </option>
            <option value="unverified" className="bg-slate-900">
              Pendiente / Sin verificar
            </option>
          </select>
        </div>
      </section>

      {/* Assets Table */}
      <section className="rounded-2xl border border-slate-800/90 bg-[#101623] p-5">
        {filteredAssets.length === 0 ? (
          <div className="py-10 text-center">
            <FolderArchive className="mx-auto h-8 w-8 text-slate-500" />
            <p className="mt-3 text-xs text-slate-400">
              No se encontraron archivos en la categoría{" "}
              <strong className="capitalize text-slate-200">
                {activeCategory}
              </strong>{" "}
              con los filtros actuales.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                  <th className="py-2.5 pr-4">Archivo / Clave R2</th>
                  <th className="py-2.5 pr-4">Episodio / Versión</th>
                  <th className="py-2.5 pr-4">Tamaño / Duración</th>
                  <th className="py-2.5 pr-4">Hash SHA-256</th>
                  <th className="py-2.5 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {filteredAssets.map((asset) => {
                  const Icon =
                    asset.mediaKind === "audio"
                      ? FileAudio
                      : asset.mediaKind === "image"
                        ? FileImage
                        : FileVideo;

                  return (
                    <tr key={asset.id} className="hover:bg-slate-800/25">
                      <td className="py-3 pr-4">
                        <div className="flex items-center gap-2.5">
                          <Icon className="h-4 w-4 shrink-0 text-amber-400" />
                          <div className="min-w-0">
                            <div className="truncate font-semibold text-slate-100">
                              {asset.fileName}
                            </div>
                            <div className="max-w-xs truncate font-mono text-[10px] text-slate-500">
                              {asset.storageKey}
                            </div>
                          </div>
                        </div>
                      </td>

                      <td className="whitespace-nowrap py-3 pr-4">
                        <div className="font-mono text-[11px] text-slate-200">
                          {asset.episodeDate || "—"}
                        </div>
                        <div className="font-mono text-[10px] text-slate-500">
                          {asset.panelRevision
                            ? `v${asset.panelRevision}`
                            : "—"}
                        </div>
                      </td>

                      <td className="whitespace-nowrap py-3 pr-4 font-mono text-[11px] text-slate-300">
                        <div>{formatBytes(asset.sizeBytes)}</div>
                        <div className="text-[10px] text-slate-500">
                          {formatSec(asset.durationSeconds)}
                        </div>
                      </td>

                      <td className="whitespace-nowrap py-3 pr-4">
                        <div className="flex items-center gap-1.5">
                          {asset.integrityVerified ? (
                            <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
                          ) : (
                            <ShieldAlert className="h-3.5 w-3.5 text-amber-400" />
                          )}
                          <span
                            className="font-mono text-[11px] text-slate-300"
                            title={asset.sha256}
                          >
                            {shortenSha256(asset.sha256)}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              void handleCopySha(asset.id, asset.sha256)
                            }
                            className="rounded border border-slate-700 bg-slate-800 p-1 text-slate-300 hover:bg-slate-700"
                            title="Copiar SHA-256"
                          >
                            {copiedId === asset.id ? (
                              <Check className="h-3 w-3 text-emerald-400" />
                            ) : (
                              <Copy className="h-3 w-3" />
                            )}
                          </button>
                        </div>
                      </td>

                      <td className="whitespace-nowrap py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={busyAssetId === `prev:${asset.id}`}
                            onClick={() => void handlePreview(asset)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-[11px] font-semibold text-slate-200 hover:bg-slate-800 disabled:opacity-50"
                          >
                            <Eye className="h-3.5 w-3.5 text-sky-400" />
                            Ver
                          </button>
                          <button
                            type="button"
                            disabled={busyAssetId === `dl:${asset.id}`}
                            onClick={() => void handleDownload(asset)}
                            className="inline-flex items-center gap-1 rounded-lg border border-amber-500/35 bg-amber-500/12 px-2.5 py-1.5 text-[11px] font-semibold text-amber-200 hover:bg-amber-500/20 disabled:opacity-50"
                          >
                            <Download className="h-3.5 w-3.5" />
                            Descargar
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Preview Modal */}
      {previewModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-slate-950/85 backdrop-blur-xs"
            onClick={() => setPreviewModal(null)}
          />
          <div className="relative z-10 w-full max-w-3xl overflow-hidden rounded-2xl border border-slate-800 bg-[#0f1522] shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-800 px-5 py-3.5">
              <div className="min-w-0">
                <h3 className="truncate text-sm font-bold text-slate-100">
                  {previewModal.asset.fileName}
                </h3>
                <p className="truncate font-mono text-[10px] text-slate-400">
                  SHA-256: {previewModal.asset.sha256}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewModal(null)}
                className="rounded-md p-1 text-slate-400 hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="bg-black p-4">
              {previewModal.asset.mediaKind === "audio" ? (
                <audio
                  controls
                  autoPlay
                  src={previewModal.url}
                  className="w-full"
                />
              ) : previewModal.asset.mediaKind === "image" ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={previewModal.url}
                  alt={previewModal.asset.fileName}
                  className="mx-auto max-h-[65vh] rounded-lg object-contain"
                />
              ) : (
                <video
                  controls
                  autoPlay
                  src={previewModal.url}
                  className="aspect-video w-full rounded-lg"
                />
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
