"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import JSZip from "jszip";
import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  ExternalLink,
  Fingerprint,
  Globe,
  Link2,
  Lock,
  Package,
  RefreshCw,
  RotateCcw,
  Send,
  Share2,
  ShieldCheck,
  X,
  XCircle,
  Tv,
} from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase";
import { formatTimeCST, shortenSha256 } from "@/lib/supabase/panel";
import {
  fetchDistribucionSnapshot,
  mutateDistribucion,
  type AutoChannelCardData,
  type AutoChannelId,
  type ChannelDisplayStatus,
  type DistribucionSnapshot,
  type SocialPackageCardData,
} from "@/lib/supabase/distribucion";

interface DistribucionHubProps {
  initialSnapshot: DistribucionSnapshot;
}

const CHANNEL_STATUS_BADGE: Record<ChannelDisplayStatus, string> = {
  Preparado: "border-amber-500/40 bg-amber-500/12 text-amber-200",
  Publicando: "border-sky-500/40 bg-sky-500/15 text-sky-200",
  "API pendiente": "border-slate-700 bg-slate-800/80 text-slate-400",
  Publicado: "border-emerald-500/45 bg-emerald-500/15 text-emerald-200",
  Error: "border-rose-500/50 bg-rose-500/15 text-rose-200",
};

export function DistribucionHub({ initialSnapshot }: DistribucionHubProps) {
  const router = useRouter();
  const [snapshot, setSnapshot] =
    useState<DistribucionSnapshot>(initialSnapshot);
  const [selectedDate, setSelectedDate] = useState<string>(
    initialSnapshot.operationalDate,
  );
  const [refreshing, setRefreshing] = useState(false);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [manualModalChannel, setManualModalChannel] =
    useState<AutoChannelCardData | null>(null);
  const [manualUrl, setManualUrl] = useState("");
  const [manualNotes, setManualNotes] = useState("");
  const [feedback, setFeedback] = useState<{
    tone: "success" | "error";
    text: string;
  } | null>(null);

  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const feedbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const supabase = useMemo(() => {
    try {
      return createSupabaseBrowserClient();
    } catch {
      return null;
    }
  }, []);

  const showFeedback = useCallback((tone: "success" | "error", text: string) => {
    setFeedback({ tone, text });
    if (feedbackTimerRef.current) clearTimeout(feedbackTimerRef.current);
    feedbackTimerRef.current = setTimeout(() => setFeedback(null), 6000);
  }, []);

  const loadForDate = useCallback(
    async (dateStr: string) => {
      if (!supabase) return;
      setRefreshing(true);
      try {
        const next = await fetchDistribucionSnapshot(supabase, dateStr);
        // Preserve server-signed R2 download URLs for matching assets
        const prevUrlMap = new Map<string, string>();
        for (const pkg of snapshot.socialPackages) {
          for (const a of pkg.assets) {
            if (a.downloadUrl) prevUrlMap.set(a.storageKey, a.downloadUrl);
          }
        }
        for (const pkg of next.socialPackages) {
          for (const a of pkg.assets) {
            if (!a.downloadUrl && prevUrlMap.has(a.storageKey)) {
              a.downloadUrl = prevUrlMap.get(a.storageKey) ?? null;
            }
          }
        }
        setSnapshot(next);
      } catch (err) {
        showFeedback(
          "error",
          err instanceof Error
            ? err.message
            : "Error al sincronizar el estado de distribución.",
        );
      } finally {
        setRefreshing(false);
      }
    },
    [supabase, snapshot.socialPackages, showFeedback],
  );

  const scheduleRefresh = useCallback(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      void loadForDate(selectedDate);
    }, 350);
  }, [loadForDate, selectedDate]);

  // Realtime subscriptions on distribution_jobs, episodes, publication_signatures
  useEffect(() => {
    if (!supabase) return;
    const channel = supabase
      .channel(`distribucion-hub-${selectedDate}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "distribution_jobs" },
        scheduleRefresh,
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "episodes" },
        scheduleRefresh,
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "publication_signatures" },
        scheduleRefresh,
      )
      .subscribe();

    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
      void supabase.removeChannel(channel);
    };
  }, [supabase, selectedDate, scheduleRefresh]);

  useEffect(() => {
    return () => {
      if (feedbackTimerRef.current) clearTimeout(feedbackTimerRef.current);
    };
  }, []);

  const handleDateChange = (nextDate: string) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(nextDate)) return;
    setSelectedDate(nextDate);
    router.replace(`/distribucion?date=${nextDate}`, { scroll: false });
    void loadForDate(nextDate);
  };

  const copyText = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // ignore
    }
  };

  const runMutation = async (
    key: string,
    fn: () => Promise<{ ok: boolean; message: string }>,
  ) => {
    setBusyKey(key);
    try {
      const result = await fn();
      showFeedback("success", result.message);
      await loadForDate(selectedDate);
    } catch (err) {
      showFeedback(
        "error",
        err instanceof Error ? err.message : "No se pudo ejecutar la acción.",
      );
    } finally {
      setBusyKey(null);
    }
  };

  const handleDownloadSocialZip = async (pkg: SocialPackageCardData) => {
    if (!snapshot.episode) return;
    setBusyKey(`zip:${pkg.id}`);
    try {
      const zip = new JSZip();
      zip.file(`copy_${pkg.id}.txt`, `${pkg.copyText}\n\n${pkg.hashtags}\n`);
      zip.file(`hashtags_${pkg.id}.txt`, `${pkg.hashtags}\n`);
      zip.file(
        "manifest.json",
        JSON.stringify(
          {
            episode_date: snapshot.episode.episodeDate,
            version: `v${snapshot.episode.panelRevision}`,
            channel: pkg.name,
            format: pkg.formatLabel,
            sha256: snapshot.episode.masterSha256,
            signed_by: snapshot.episode.signedByName,
            signed_at: snapshot.episode.signedAt,
            assets: pkg.assets.map((a) => ({
              type: a.assetType,
              storage_key: a.storageKey,
              sha256: a.sha256,
            })),
            generated_at: new Date().toISOString(),
          },
          null,
          2,
        ),
      );

      const blob = await zip.generateAsync({ type: "blob" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `michinoticiero_${snapshot.episode.episodeDate}_v${snapshot.episode.panelRevision}_${pkg.id}.zip`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      showFeedback(
        "success",
        `Paquete ZIP generado para ${pkg.name} (v${snapshot.episode.panelRevision}).`,
      );
    } finally {
      setBusyKey(null);
    }
  };

  const ep = snapshot.episode;
  const isSigned = Boolean(ep?.hasValidSignature);

  return (
    <div className="space-y-6">
      {/* 1. ENCABEZADO OPERATIVO Y CANDADO DE FIRMA SHA-256 */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-100 sm:text-2xl">
            Distribución y Salida · Canales
          </h1>
          <p className="mt-0.5 text-xs text-slate-400">
            Despacho idempotente para canales automáticos (08:00 AM CST) y
            paquetes descargables para redes sociales.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex items-center gap-2 rounded-lg border border-slate-800 bg-[#101623] px-3 py-1.5 text-xs text-slate-300">
            <Calendar className="h-3.5 w-3.5 text-amber-400" />
            <span className="sr-only">Fecha operativa</span>
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => handleDateChange(e.target.value)}
              className="bg-transparent font-mono text-xs text-slate-100 outline-none"
            />
          </label>

          <button
            type="button"
            onClick={() => void loadForDate(selectedDate)}
            disabled={refreshing}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-[#101623] px-3 py-2 text-xs font-semibold text-slate-200 transition hover:border-slate-700 hover:bg-slate-800/80 disabled:opacity-60"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${refreshing ? "animate-spin text-amber-400" : "text-slate-400"}`}
            />
            {refreshing ? "Sincronizando..." : "Actualizar"}
          </button>

          {ep && (
            <button
              type="button"
              disabled={!snapshot.canRunScheduledPublish || busyKey !== null}
              onClick={() => {
                const readyIds: AutoChannelId[] = snapshot.autoChannels
                  .filter(
                    (c) => c.status === "Preparado" || c.status === "Error",
                  )
                  .map((c) => c.id);
                if (readyIds.length === 0) return;
                void runMutation("scheduled-publish", () =>
                  mutateDistribucion({
                    action: "publish_channels",
                    episodeId: ep.id,
                    versionId: ep.panelVersion,
                    channels: readyIds,
                  }),
                );
              }}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-slate-950 shadow-sm transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-45"
            >
              <Send className="h-3.5 w-3.5" />
              {busyKey === "scheduled-publish"
                ? "Despachando..."
                : "Ejecutar publicación programada (08:00)"}
            </button>
          )}
        </div>
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          role="status"
          className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-xs font-medium ${
            feedback.tone === "success"
              ? "border-emerald-500/40 bg-emerald-500/12 text-emerald-200"
              : "border-rose-500/45 bg-rose-500/12 text-rose-200"
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.tone === "success" ? (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
            ) : (
              <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400" />
            )}
            <span>{feedback.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            aria-label="Cerrar aviso"
            className="rounded p-0.5 hover:bg-slate-800/60"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {!ep ? (
        <section className="rounded-2xl border border-slate-800/90 bg-[#101623] p-10 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-slate-800/80 text-slate-400">
            <Send className="h-6 w-6" />
          </div>
          <h2 className="mt-4 text-sm font-bold text-slate-100">
            Sin episodio registrado para {selectedDate}
          </h2>
          <p className="mx-auto mt-1.5 max-w-md text-xs text-slate-400">
            Los canales de distribución y paquetes descargables aparecerán aquí
            cuando el episodio del día sea aprobado y firmado.
          </p>
        </section>
      ) : (
        <>
          {/* SHA-256 Authorization Lock Banner */}
          <section
            className={`rounded-2xl border p-5 shadow-lg ${
              isSigned
                ? "border-emerald-500/45 bg-emerald-500/12 text-emerald-100"
                : "border-rose-500/50 bg-rose-500/12 text-rose-100"
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                {isSigned ? (
                  <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-emerald-400" />
                ) : (
                  <Lock className="mt-0.5 h-5 w-5 shrink-0 text-rose-400" />
                )}
                <div>
                  <h2 className="text-sm font-bold sm:text-base">
                    {isSigned
                      ? `Firma SHA-256 Vigente · v${ep.panelRevision}`
                      : "Distribución bloqueada · Requiere firma final vigente en Centro de Aprobación"}
                  </h2>
                  <p className="mt-1 text-xs opacity-90">
                    {isSigned ? (
                      <>
                        Firmado por <strong>{ep.signedByName}</strong> a las{" "}
                        <span className="font-mono">
                          {formatTimeCST(ep.signedAt) ?? "--:--"} CST
                        </span>{" "}
                        · Hash{" "}
                        <span className="font-mono">
                          {shortenSha256(ep.signedSha256)}
                        </span>
                      </>
                    ) : (
                      "Sin una firma criptográfica válida para la versión vigente, ningún canal automático puede despachar publicación."
                    )}
                  </p>
                </div>
              </div>

              {!isSigned && (
                <Link
                  href={`/aprobacion?date=${selectedDate}`}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-amber-400"
                >
                  <Fingerprint className="h-3.5 w-3.5" />
                  Ir a Centro de Aprobación
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              )}
            </div>
          </section>

          {/* 2. GRID DE CANALES AUTOMÁTICOS */}
          <section className="space-y-3">
            <h2 className="text-sm font-bold uppercase tracking-wider text-slate-200">
              Canales Automáticos ({snapshot.autoChannels.length})
            </h2>

            <div className="grid gap-4 lg:grid-cols-2">
              {snapshot.autoChannels.map((ch) => {
                const Icon = ch.id === "youtube" ? Tv : Globe;
                const isBusy = busyKey === `pub:${ch.id}` || busyKey === `retry:${ch.id}`;

                return (
                  <article
                    key={ch.id}
                    className="flex flex-col justify-between space-y-4 rounded-2xl border border-slate-800/90 bg-[#101623] p-5"
                  >
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-2.5">
                          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-800 text-amber-400">
                            <Icon className="h-5 w-5" />
                          </span>
                          <div>
                            <h3 className="text-sm font-bold text-slate-100">
                              {ch.name}
                            </h3>
                            <p className="text-[11px] text-slate-400">
                              {ch.subtitle}
                            </p>
                          </div>
                        </div>

                        <span
                          className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-0.5 text-[11px] font-bold ${CHANNEL_STATUS_BADGE[ch.status]}`}
                        >
                          {ch.status === "Publicado" ? (
                            <CheckCircle2 className="h-3 w-3" />
                          ) : ch.status === "Error" ? (
                            <XCircle className="h-3 w-3" />
                          ) : (
                            <Clock className="h-3 w-3" />
                          )}
                          {ch.status}
                        </span>
                      </div>

                      {/* Traceability & Idempotency */}
                      <div className="space-y-1.5 rounded-xl border border-slate-800 bg-[#0b1019] p-3 text-[11px]">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-slate-500">
                            Idempotency Key:
                          </span>
                          <span className="truncate font-mono text-slate-300">
                            {ch.idempotencyKey}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-slate-500">
                            Publicado CST:
                          </span>
                          <span className="font-mono text-slate-300">
                            {ch.publishedAt
                              ? `${formatTimeCST(ch.publishedAt)} CST`
                              : "—"}
                          </span>
                        </div>
                        {ch.externalPostId && (
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-slate-500">ID Externo:</span>
                            <span className="truncate font-mono text-emerald-300">
                              {ch.externalPostId}
                            </span>
                          </div>
                        )}
                        {ch.externalUrl && (
                          <div className="pt-1">
                            <a
                              href={ch.externalUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 font-semibold text-amber-300 hover:text-amber-200"
                            >
                              Abrir publicación en vivo
                              <ExternalLink className="h-3 w-3" />
                            </a>
                          </div>
                        )}
                      </div>

                      {ch.lastError && (
                        <div className="rounded-xl border border-rose-500/40 bg-rose-950/30 p-3 text-[11px] text-rose-200">
                          <strong>Error API:</strong> {ch.lastError}
                        </div>
                      )}
                    </div>

                    {/* Channel Actions */}
                    <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-800/80 pt-3">
                      {ch.status === "Error" && ch.jobId && (
                        <button
                          type="button"
                          disabled={!isSigned || isBusy}
                          onClick={() =>
                            void runMutation(`retry:${ch.id}`, () =>
                              mutateDistribucion({
                                action: "retry_channel",
                                episodeId: ep.id,
                                jobId: ch.jobId!,
                                channel: ch.id,
                              }),
                            )
                          }
                          className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-bold text-slate-950 hover:bg-amber-400 disabled:opacity-45"
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          Reintentar
                        </button>
                      )}

                      {ch.status !== "Publicado" && (
                        <button
                          type="button"
                          disabled={!isSigned || isBusy || ch.status === "Publicando"}
                          onClick={() =>
                            void runMutation(`pub:${ch.id}`, () =>
                              mutateDistribucion({
                                action: "publish_channels",
                                episodeId: ep.id,
                                versionId: ep.panelVersion,
                                channels: [ch.id],
                              }),
                            )
                          }
                          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-bold text-slate-950 hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-45"
                        >
                          <Send className="h-3.5 w-3.5" />
                          {isBusy ? "Enviando..." : "Publicar ahora"}
                        </button>
                      )}

                      <button
                        type="button"
                        disabled={!isSigned}
                        onClick={() => {
                          setManualUrl(ch.externalUrl ?? "");
                          setManualNotes("");
                          setManualModalChannel(ch);
                        }}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-45"
                      >
                        <Link2 className="h-3.5 w-3.5 text-amber-400" />
                        Registrar publicación manual
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>

            {/* SEO Metadata Ready to Copy */}
            <div className="rounded-2xl border border-slate-800/90 bg-[#101623] p-5">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-200">
                  Metadatos SEO y Capítulos Listos para Publicar
                </h3>
                <button
                  type="button"
                  onClick={() =>
                    void copyText(
                      "seo-all",
                      `${snapshot.seoMetadata.title}\n\n${snapshot.seoMetadata.description}\n\nEtiquetas: ${snapshot.seoMetadata.tags}`,
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1 text-[11px] font-semibold text-slate-200 hover:bg-slate-700"
                >
                  {copiedKey === "seo-all" ? (
                    <>
                      <Check className="h-3 w-3 text-emerald-400" />
                      Copiado
                    </>
                  ) : (
                    <>
                      <Copy className="h-3 w-3" />
                      Copiar todo
                    </>
                  )}
                </button>
              </div>

              <div className="grid gap-3 md:grid-cols-2">
                <div className="space-y-2 text-xs">
                  <div className="rounded-xl border border-slate-800 bg-[#0b1019] p-3">
                    <div className="text-[10px] font-semibold uppercase text-slate-500">
                      Título SEO
                    </div>
                    <div className="mt-1 font-semibold text-slate-100">
                      {snapshot.seoMetadata.title}
                    </div>
                  </div>
                  <div className="rounded-xl border border-slate-800 bg-[#0b1019] p-3">
                    <div className="text-[10px] font-semibold uppercase text-slate-500">
                      Etiquetas
                    </div>
                    <div className="mt-1 text-[11px] text-slate-300">
                      {snapshot.seoMetadata.tags}
                    </div>
                  </div>
                </div>
                <div className="rounded-xl border border-slate-800 bg-[#0b1019] p-3 text-xs">
                  <div className="text-[10px] font-semibold uppercase text-slate-500">
                    Descripción y capítulos
                  </div>
                  <pre className="mt-1 max-h-36 overflow-y-auto whitespace-pre-wrap font-sans text-[11px] leading-relaxed text-slate-300">
                    {snapshot.seoMetadata.description}
                  </pre>
                </div>
              </div>
            </div>
          </section>

          {/* 3. PAQUETES DESCARGABLES PARA REDES SOCIALES */}
          <section className="space-y-3">
            <div>
              <h2 className="text-sm font-bold uppercase tracking-wider text-slate-200">
                Paquetes Descargables para Redes Sociales
              </h2>
              <p className="mt-0.5 text-xs text-slate-400">
                Descarga directa de activos R2, paquete ZIP con copy/hashtags y
                checklist de publicación manual registrada en auditoría.
              </p>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              {snapshot.socialPackages.map((pkg) => (
                <article
                  key={pkg.id}
                  className={`flex flex-col justify-between space-y-3.5 rounded-2xl border p-4 ${
                    pkg.manualPublished
                      ? "border-emerald-500/35 bg-[#101926]"
                      : "border-slate-800/90 bg-[#101623]"
                  }`}
                >
                  <div className="space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <Share2 className="h-4 w-4 text-amber-400" />
                          <h3 className="text-sm font-bold text-slate-100">
                            {pkg.name}
                          </h3>
                        </div>
                        <p className="mt-0.5 text-[11px] text-slate-400">
                          {pkg.formatLabel}
                        </p>
                      </div>

                      {pkg.manualPublished ? (
                        <span className="inline-flex items-center gap-1 rounded border border-emerald-500/40 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-200">
                          <CheckCircle2 className="h-3 w-3" />
                          Publicada{" "}
                          {pkg.manualPublishedAt
                            ? formatTimeCST(pkg.manualPublishedAt)
                            : ""}
                        </span>
                      ) : (
                        <span className="rounded border border-slate-700 bg-slate-800/80 px-2 py-0.5 text-[10px] font-semibold text-slate-400">
                          Pendiente manual
                        </span>
                      )}
                    </div>

                    {/* Downloadable R2 Media Assets */}
                    {pkg.assets.length > 0 && (
                      <div className="space-y-1.5 rounded-xl border border-slate-800 bg-[#0b1019] p-2.5 text-[11px]">
                        {pkg.assets.map((asset) => (
                          <div
                            key={asset.id}
                            className="flex items-center justify-between gap-2"
                          >
                            <span className="truncate text-slate-300">
                              {asset.label}
                            </span>
                            {asset.downloadUrl ? (
                              <a
                                href={asset.downloadUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex shrink-0 items-center gap-1 font-semibold text-amber-300 hover:text-amber-200"
                              >
                                <Download className="h-3 w-3" />
                                Descargar
                              </a>
                            ) : (
                              <span className="font-mono text-[10px] text-slate-500">
                                {shortenSha256(asset.sha256)}
                              </span>
                            )}
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="rounded-xl border border-slate-800/80 bg-[#0b1019] p-2.5 text-[11px] text-slate-300">
                      <p className="line-clamp-3 whitespace-pre-line">
                        {pkg.copyText}
                      </p>
                      <p className="mt-1.5 font-mono text-[10px] text-amber-300/90">
                        {pkg.hashtags}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/80 pt-3">
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          void copyText(
                            `copy:${pkg.id}`,
                            `${pkg.copyText}\n\n${pkg.hashtags}`,
                          )
                        }
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-[11px] font-semibold text-slate-200 hover:bg-slate-700"
                      >
                        {copiedKey === `copy:${pkg.id}` ? (
                          <>
                            <Check className="h-3 w-3 text-emerald-400" />
                            Copiado
                          </>
                        ) : (
                          <>
                            <Copy className="h-3 w-3" />
                            Copiar copy + hashtags
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        disabled={busyKey === `zip:${pkg.id}`}
                        onClick={() => void handleDownloadSocialZip(pkg)}
                        className="inline-flex items-center gap-1 rounded-lg border border-amber-500/35 bg-amber-500/12 px-2.5 py-1.5 text-[11px] font-semibold text-amber-200 hover:bg-amber-500/20 disabled:opacity-50"
                      >
                        <Package className="h-3 w-3" />
                        {busyKey === `zip:${pkg.id}`
                          ? "Generando..."
                          : "Descargar ZIP"}
                      </button>
                    </div>

                    {!pkg.manualPublished && (
                      <button
                        type="button"
                        disabled={!isSigned || busyKey === `social:${pkg.id}`}
                        onClick={() =>
                          void runMutation(`social:${pkg.id}`, () =>
                            mutateDistribucion({
                              action: "mark_social_manual",
                              episodeId: ep.id,
                              channel: pkg.id,
                            }),
                          )
                        }
                        className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-500/12 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-200 hover:bg-emerald-500/20 disabled:cursor-not-allowed disabled:opacity-45"
                      >
                        <Check className="h-3 w-3" />
                        Marcar publicada
                      </button>
                    )}
                  </div>
                </article>
              ))}
            </div>
          </section>

          {/* 4. HISTORIAL DE RECIBOS Y AUDITORÍA DE SALIDA */}
          <section className="rounded-2xl border border-slate-800/90 bg-[#101623] p-5">
            <h2 className="text-sm font-bold uppercase tracking-wider text-slate-100">
              Historial de Recibos y Auditoría de Salida (
              {snapshot.receipts.length})
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              Registro verificable de cada despacho por canal, hash SHA-256
              publicado, clave de idempotencia y URL pública.
            </p>

            {snapshot.receipts.length === 0 ? (
              <p className="mt-4 rounded-xl border border-slate-800/80 bg-[#0b1019] py-5 text-center text-xs text-slate-500">
                Aún no se han emitido recibos de publicación para este episodio.
              </p>
            ) : (
              <div className="mt-4 overflow-x-auto">
                <table className="w-full min-w-[700px] border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-800 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                      <th className="py-2.5 pr-4">Canal</th>
                      <th className="py-2.5 pr-4">Versión / SHA-256</th>
                      <th className="py-2.5 pr-4">Idempotency Key</th>
                      <th className="py-2.5 pr-4">Origen</th>
                      <th className="py-2.5 pr-4">Enlace</th>
                      <th className="py-2.5 pr-4">Hora CST</th>
                      <th className="py-2.5 text-right">Estado</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {snapshot.receipts.map((row) => (
                      <tr key={row.id} className="hover:bg-slate-800/25">
                        <td className="whitespace-nowrap py-3 pr-4 font-semibold uppercase text-slate-200">
                          {row.channel}
                        </td>
                        <td className="whitespace-nowrap py-3 pr-4 font-mono text-[11px] text-slate-300">
                          {row.revisionLabel} · {shortenSha256(row.sha256)}
                        </td>
                        <td className="max-w-[180px] truncate py-3 pr-4 font-mono text-[11px] text-slate-400">
                          {row.idempotencyKey}
                        </td>
                        <td className="whitespace-nowrap py-3 pr-4 text-slate-300">
                          {row.sourceLabel}
                        </td>
                        <td className="whitespace-nowrap py-3 pr-4">
                          {row.externalUrl ? (
                            <a
                              href={row.externalUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 font-semibold text-amber-300 hover:text-amber-200"
                            >
                              Ver post
                              <ExternalLink className="h-3 w-3" />
                            </a>
                          ) : (
                            <span className="text-slate-500">—</span>
                          )}
                        </td>
                        <td className="whitespace-nowrap py-3 pr-4 font-mono text-[11px] text-slate-400">
                          {formatTimeCST(row.publishedAt) ?? "--:--"} CST
                        </td>
                        <td className="whitespace-nowrap py-3 text-right">
                          <span
                            className={`inline-flex rounded border px-2 py-0.5 text-[10px] font-bold uppercase ${
                              row.status === "published" ||
                              row.status === "done"
                                ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-200"
                                : row.status === "failed"
                                  ? "border-rose-500/45 bg-rose-500/15 text-rose-200"
                                  : "border-sky-500/40 bg-sky-500/12 text-sky-200"
                            }`}
                          >
                            {row.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}

      {/* MODAL: REGISTRAR PUBLICACIÓN MANUAL */}
      {manualModalChannel && ep && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-slate-950/80 backdrop-blur-xs"
            onClick={() => busyKey === null && setManualModalChannel(null)}
          />
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void runMutation(`manual:${manualModalChannel.id}`, async () => {
                const res = await mutateDistribucion({
                  action: "register_manual",
                  episodeId: ep.id,
                  channel: manualModalChannel.id,
                  externalUrl: manualUrl.trim(),
                  notes: manualNotes.trim() || undefined,
                });
                setManualModalChannel(null);
                return res;
              });
            }}
            className="relative z-10 w-full max-w-md space-y-4 rounded-2xl border border-slate-800 bg-[#0f1522] p-6 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-slate-100">
                  Registrar publicación manual · {manualModalChannel.name}
                </h3>
                <p className="mt-0.5 text-xs text-slate-400">
                  Pega la URL pública del video o nota subida manualmente para
                  emitir el recibo verificable.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setManualModalChannel(null)}
                className="rounded-md p-1 text-slate-400 hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <label className="block space-y-1">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                URL pública verificable (obligatorio)
              </span>
              <input
                type="url"
                required
                value={manualUrl}
                onChange={(e) => setManualUrl(e.target.value)}
                placeholder="https://youtube.com/watch?v=... o https://..."
                className="w-full rounded-lg border border-slate-700 bg-[#0a0f18] px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:border-amber-500/60 focus:outline-none"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Nota operativa (opcional)
              </span>
              <input
                type="text"
                value={manualNotes}
                onChange={(e) => setManualNotes(e.target.value)}
                placeholder="Ej. Subida manual por mantenimiento temporal de API."
                className="w-full rounded-lg border border-slate-700 bg-[#0a0f18] px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:border-amber-500/60 focus:outline-none"
              />
            </label>

            <div className="flex items-center justify-end gap-2 border-t border-slate-800 pt-4">
              <button
                type="button"
                onClick={() => setManualModalChannel(null)}
                className="rounded-lg border border-slate-700 px-3.5 py-2 text-xs font-semibold text-slate-300 hover:bg-slate-800"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={busyKey !== null}
                className="rounded-lg bg-emerald-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
              >
                {busyKey !== null ? "Guardando..." : "Registrar recibo"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
