"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertOctagon,
  AlertTriangle,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clapperboard,
  Clock,
  Cpu,
  DollarSign,
  Film,
  Layers,
  Play,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Wrench,
  X,
  XCircle,
} from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase";
import { formatTimeCST, shortenSha256 } from "@/lib/supabase/panel";
import {
  SPOT_CORRECTION_OPTIONS,
  fetchEstudioSnapshot,
  formatSecondsMMSS,
  formatUsdShort,
  mutateEstudio,
  type EstudioSnapshot,
  type PipelineLineStatus,
  type QaBlockerItem,
  type QaCheckStatus,
  type SpotCorrectionType,
  type StudioCapsuleItem,
} from "@/lib/supabase/estudio";

interface EstudioWorkspaceProps {
  initialSnapshot: EstudioSnapshot;
}

type ModalState =
  | null
  | {
      kind: "spot";
      capsuleLabel: string;
      segmentId: string | null;
      initialTimestamp: number;
    }
  | {
      kind: "capsule";
      capsuleLabel: string;
      segmentId: string | null;
    }
  | {
      kind: "episode";
    };

const PIPELINE_BADGE: Record<PipelineLineStatus, string> = {
  "Sin ciclo": "border-slate-700 bg-slate-800/80 text-slate-300",
  "En cola": "border-sky-500/40 bg-sky-500/15 text-sky-200",
  Renderizando: "border-amber-500/45 bg-amber-500/15 text-amber-200",
  "QA bloqueado": "border-rose-500/50 bg-rose-500/15 text-rose-200",
  Ensamblado: "border-emerald-500/45 bg-emerald-500/15 text-emerald-200",
};

function CheckPill({
  label,
  status,
}: {
  label: string;
  status: QaCheckStatus;
}) {
  if (status === "pass") {
    return (
      <span className="inline-flex items-center gap-1 rounded-md border border-emerald-500/35 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
        <CheckCircle2 className="h-3 w-3" />
        {label}
      </span>
    );
  }
  if (status === "fail") {
    return (
      <span className="inline-flex items-center gap-1 rounded-md border border-rose-500/45 bg-rose-500/15 px-2 py-0.5 text-[10px] font-semibold text-rose-200">
        <XCircle className="h-3 w-3" />
        {label}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-md border border-slate-700/80 bg-slate-900 px-2 py-0.5 text-[10px] font-medium text-slate-400">
      <Clock className="h-3 w-3" />
      {label}
    </span>
  );
}

export function EstudioWorkspace({ initialSnapshot }: EstudioWorkspaceProps) {
  const router = useRouter();
  const [snapshot, setSnapshot] = useState<EstudioSnapshot>(initialSnapshot);
  const [selectedDate, setSelectedDate] = useState<string>(
    initialSnapshot.operationalDate,
  );
  const [refreshing, setRefreshing] = useState(false);
  const [logsExpanded, setLogsExpanded] = useState(true);
  const [modal, setModal] = useState<ModalState>(null);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{
    tone: "success" | "error";
    text: string;
  } | null>(null);

  // Modal form fields
  const [spotTimestamp, setSpotTimestamp] = useState<string>("0");
  const [spotType, setSpotType] =
    useState<SpotCorrectionType>("regenerate_tts");
  const [spotInstructions, setSpotInstructions] = useState("");
  const [regenReason, setRegenReason] = useState("");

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
        const next = await fetchEstudioSnapshot(supabase, dateStr);
        setSnapshot(next);
      } catch (err) {
        showFeedback(
          "error",
          err instanceof Error
            ? err.message
            : "Error al sincronizar el estado de Estudio.",
        );
      } finally {
        setRefreshing(false);
      }
    },
    [supabase, showFeedback],
  );

  const scheduleRefresh = useCallback(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      void loadForDate(selectedDate);
    }, 350);
  }, [loadForDate, selectedDate]);

  // Realtime subscriptions on render_jobs, qa_results, media_assets, episodes
  useEffect(() => {
    if (!supabase) return;
    const tables = ["render_jobs", "qa_results", "media_assets", "episodes"];
    const channel = supabase.channel(`estudio-workspace-${selectedDate}`);

    for (const table of tables) {
      channel.on(
        "postgres_changes",
        { event: "*", schema: "public", table },
        () => {
          scheduleRefresh();
        },
      );
    }

    channel.subscribe();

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
    router.replace(`/estudio?date=${nextDate}`, { scroll: false });
    void loadForDate(nextDate);
  };

  const openSpotModal = (
    capsuleLabel: string,
    segmentId: string | null,
    initialTimestamp = 0,
  ) => {
    setSpotTimestamp(String(Math.max(0, Math.round(initialTimestamp))));
    setSpotType("regenerate_tts");
    setSpotInstructions("");
    setModal({ kind: "spot", capsuleLabel, segmentId, initialTimestamp });
  };

  const openCapsuleRegenModal = (
    capsuleLabel: string,
    segmentId: string | null,
  ) => {
    setRegenReason("");
    setModal({ kind: "capsule", capsuleLabel, segmentId });
  };

  const openEpisodeRegenModal = () => {
    setRegenReason("");
    setModal({ kind: "episode" });
  };

  const handleSubmitModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!modal || !snapshot.episode || submitting) return;

    setSubmitting(true);
    try {
      let result;
      if (modal.kind === "spot") {
        result = await mutateEstudio({
          action: "spot_correction",
          episodeId: snapshot.episode.id,
          segmentId: modal.segmentId,
          capsuleLabel: modal.capsuleLabel,
          timestampSeconds: Math.max(0, Number(spotTimestamp) || 0),
          correctionType: spotType,
          instructions: spotInstructions.trim(),
        });
      } else if (modal.kind === "capsule") {
        result = await mutateEstudio({
          action: "regenerate_capsule",
          episodeId: snapshot.episode.id,
          segmentId: modal.segmentId,
          capsuleLabel: modal.capsuleLabel,
          reason: regenReason.trim(),
        });
      } else {
        result = await mutateEstudio({
          action: "regenerate_episode",
          episodeId: snapshot.episode.id,
          reason: regenReason.trim(),
        });
      }

      setModal(null);
      showFeedback("success", result.message);
      await loadForDate(selectedDate);
    } catch (err) {
      showFeedback(
        "error",
        err instanceof Error
          ? err.message
          : "No se pudo completar la intervención.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  const ep = snapshot.episode;

  const renderMediaPlayer = (item: StudioCapsuleItem) => {
    const asset = item.mediaAsset;
    if (!asset?.previewUrl) {
      return (
        <div className="flex items-center justify-between rounded-xl border border-slate-800/80 bg-[#0a0f18] px-3 py-2.5 text-[11px] text-slate-500">
          <span className="inline-flex items-center gap-2">
            <Play className="h-3.5 w-3.5 text-slate-600" />
            {asset
              ? `Activo registrado (${shortenSha256(asset.sha256)}) · Sin URL pública directa`
              : "Esperando activo renderizado"}
          </span>
          {asset?.durationSeconds !== null &&
            asset?.durationSeconds !== undefined && (
              <span className="font-mono text-slate-400">
                {formatSecondsMMSS(asset.durationSeconds)}
              </span>
            )}
        </div>
      );
    }

    const isAudio =
      asset.assetType === "audio" ||
      /\.(mp3|wav|m4a|ogg)(\?|$)/i.test(asset.previewUrl);

    if (isAudio) {
      return (
        <div className="rounded-xl border border-slate-800 bg-[#0a0f18] p-2.5">
          <audio
            controls
            preload="metadata"
            src={asset.previewUrl}
            className="h-8 w-full"
          />
        </div>
      );
    }

    return (
      <div className="overflow-hidden rounded-xl border border-slate-800 bg-black">
        <video
          controls
          preload="metadata"
          src={asset.previewUrl}
          className="aspect-video w-full"
        />
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* 1. ENCABEZADO OPERATIVO Y BARRA DE ESTADO DE LÍNEA */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-100 sm:text-2xl">
            Estudio · Producción, QA y Edición
          </h1>
          <p className="mt-0.5 text-xs text-slate-400">
            Monitoreo en tiempo real de renderizado, validación QA técnica e
            intervenciones puntuales por cápsula.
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
              disabled={ep.isPublished}
              onClick={openEpisodeRegenModal}
              className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/45 bg-rose-500/15 px-3.5 py-2 text-xs font-bold text-rose-200 transition hover:bg-rose-500/25 disabled:cursor-not-allowed disabled:opacity-45"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Regenerar episodio completo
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

      {/* Pipeline Status Strip */}
      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-800/90 bg-[#101623] p-4">
          <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            <span>Estado del Pipeline</span>
            <Cpu className="h-4 w-4 text-amber-400" />
          </div>
          <div className="mt-2.5">
            <span
              className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-bold ${PIPELINE_BADGE[snapshot.pipelineStatus]}`}
            >
              {snapshot.pipelineStatus}
            </span>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-800/90 bg-[#101623] p-4">
          <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            <span>Progreso de Cápsulas</span>
            <Film className="h-4 w-4 text-sky-400" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-mono text-xl font-bold text-slate-50">
              {snapshot.capsulesApprovedCount}/{snapshot.capsulesTotalCount}
            </span>
            <span className="text-xs text-slate-400">aprobadas en QA</span>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-800/90 bg-[#101623] p-4">
          <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            <span>Versión de Render</span>
            <Layers className="h-4 w-4 text-indigo-400" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-mono text-xl font-bold text-slate-50">
              {ep ? `v${ep.panelRevision}` : "—"}
            </span>
            <span className="truncate font-mono text-[11px] text-slate-400">
              {ep?.masterSha256 ? shortenSha256(ep.masterSha256) : "Sin maestro"}
            </span>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-800/90 bg-[#101623] p-4">
          <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            <span>Costo de Renderizado</span>
            <DollarSign className="h-4 w-4 text-emerald-400" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-mono text-xl font-bold text-slate-50">
              {formatUsdShort(snapshot.renderCostUsd)}
            </span>
            <span className="text-xs text-slate-400">USD acumulado</span>
          </div>
        </div>
      </section>

      {/* 2. MONITOR DE BLOQUEOS Y ALERTAS QA (DESTACADO SI HAY INCIDENCIAS) */}
      {snapshot.blockers.length > 0 && (
        <section className="rounded-2xl border border-rose-500/45 bg-rose-950/20 p-5">
          <div className="mb-3.5 flex items-center gap-2">
            <AlertOctagon className="h-4 w-4 text-rose-400" />
            <h2 className="text-sm font-bold uppercase tracking-wider text-rose-100">
              Bloqueos QA Activos ({snapshot.blockers.length})
            </h2>
          </div>

          <div className="space-y-3">
            {snapshot.blockers.map((blocker: QaBlockerItem) => (
              <div
                key={blocker.id}
                className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-rose-500/40 bg-[#16101a] p-4 text-xs"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded bg-rose-500/20 px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-rose-200 ring-1 ring-rose-500/40">
                      {blocker.capsuleLabel}
                    </span>
                    <span className="font-mono text-[11px] font-semibold text-orange-300">
                      {blocker.code}
                    </span>
                    {blocker.detectedMetric && (
                      <span className="rounded bg-slate-800 px-2 py-0.5 font-mono text-[10px] text-slate-200">
                        Métrica: {blocker.detectedMetric}
                      </span>
                    )}
                  </div>
                  <p className="font-semibold text-slate-100">
                    {blocker.cause}
                  </p>
                  <p className="text-slate-400">
                    <strong className="text-slate-300">
                      Acción recomendada:
                    </strong>{" "}
                    {blocker.recommendedAction}
                  </p>
                </div>

                {ep && !ep.isPublished && (
                  <button
                    type="button"
                    onClick={() =>
                      openSpotModal(
                        blocker.capsuleLabel,
                        blocker.segmentId,
                        blocker.timestampSeconds ?? 0,
                      )
                    }
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-rose-500 px-3.5 py-2 text-xs font-bold text-slate-950 transition hover:bg-rose-400"
                  >
                    <Wrench className="h-3.5 w-3.5" />
                    Corregir ahora
                  </button>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Empty State when no Episode */}
      {!ep ? (
        <section className="rounded-2xl border border-slate-800/90 bg-[#101623] p-10 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-slate-800/80 text-slate-400">
            <Clapperboard className="h-6 w-6" />
          </div>
          <h2 className="mt-4 text-sm font-bold text-slate-100">
            Sin línea de producción activa para {selectedDate}
          </h2>
          <p className="mx-auto mt-1.5 max-w-md text-xs text-slate-400">
            El renderizado nocturno arranca a las 05:00 AM CST una vez generado
            el guion del día. Esta vista se actualizará en vivo con cada job.
          </p>
        </section>
      ) : (
        <>
          {/* 3A. VIDEO MASTER ENSAMBLADO */}
          {snapshot.masterItem && (
            <section className="rounded-2xl border border-slate-800/90 bg-[#101623] p-5">
              <div className="grid gap-5 lg:grid-cols-12">
                <div className="lg:col-span-5">
                  {renderMediaPlayer(snapshot.masterItem)}
                </div>

                <div className="flex flex-col justify-between space-y-4 lg:col-span-7">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded bg-amber-500/20 px-2 py-0.5 font-mono text-[11px] font-bold text-amber-200 ring-1 ring-amber-500/35">
                        {snapshot.masterItem.label}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[11px] font-semibold ${
                          snapshot.masterItem.qaStatus === "qa_approved"
                            ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-200"
                            : snapshot.masterItem.qaStatus === "qa_blocked"
                              ? "border-rose-500/45 bg-rose-500/15 text-rose-200"
                              : "border-slate-700 bg-slate-800 text-slate-300"
                        }`}
                      >
                        {snapshot.masterItem.qaStatus === "qa_approved" ? (
                          <ShieldCheck className="h-3.5 w-3.5" />
                        ) : (
                          <ShieldAlert className="h-3.5 w-3.5" />
                        )}
                        {snapshot.masterItem.qaStatus === "qa_approved"
                          ? "QA Maestro Aprobado"
                          : snapshot.masterItem.qaStatus === "qa_blocked"
                            ? "QA Bloqueado"
                            : snapshot.masterItem.qaStatus === "rendering"
                              ? "Renderizando Maestro"
                              : "Pendiente de Ensamblaje"}
                      </span>
                    </div>

                    <h2 className="mt-2 text-base font-bold text-slate-50">
                      {snapshot.masterItem.title}
                    </h2>

                    <div className="mt-3 flex flex-wrap gap-1.5">
                      <CheckPill
                        label="Audio / TTS"
                        status={snapshot.masterItem.checks.audioTts}
                      />
                      <CheckPill
                        label="Lip-Sync / Video"
                        status={snapshot.masterItem.checks.lipSyncVideo}
                      />
                      <CheckPill
                        label="Silencios ≤ 3s"
                        status={snapshot.masterItem.checks.silences}
                      />
                      <CheckPill
                        label="Formato 16:9 / 9:16"
                        status={snapshot.masterItem.checks.formatAspect}
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-800/80 pt-3">
                    <div className="font-mono text-[11px] text-slate-400">
                      Duración real:{" "}
                      <span className="text-slate-200">
                        {formatSecondsMMSS(
                          snapshot.masterItem.actualDurationSeconds,
                        )}
                      </span>{" "}
                      · SHA-256:{" "}
                      <span className="text-slate-200">
                        {shortenSha256(ep.masterSha256)}
                      </span>
                    </div>

                    {!ep.isPublished && (
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            openSpotModal("Video Master", null, 0)
                          }
                          className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/12 px-3 py-1.5 text-xs font-semibold text-amber-200 hover:bg-amber-500/20"
                        >
                          <Wrench className="h-3.5 w-3.5" />
                          Corrección puntual
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </section>
          )}

          {/* 3B. LÍNEA DE ENSAMBLAJE POR CÁPSULA */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold uppercase tracking-wider text-slate-200">
                Línea de Ensamblaje por Cápsula ({snapshot.capsules.length})
              </h2>
            </div>

            {snapshot.capsules.length === 0 ? (
              <div className="rounded-2xl border border-slate-800/90 bg-[#101623] p-8 text-center text-xs text-slate-400">
                Aún no hay segmentos de guion cargados para este episodio.
              </div>
            ) : (
              <div className="grid gap-4 md:grid-cols-2">
                {snapshot.capsules.map((cap) => (
                  <article
                    key={cap.slotKey}
                    className={`flex flex-col justify-between space-y-3.5 rounded-2xl border p-4 ${
                      cap.qaStatus === "qa_blocked"
                        ? "border-rose-500/45 bg-[#16101a]"
                        : cap.qaStatus === "qa_approved"
                          ? "border-emerald-500/25 bg-[#101623]"
                          : "border-slate-800/90 bg-[#101623]"
                    }`}
                  >
                    <div className="space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="rounded bg-slate-800 px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-amber-300">
                            {cap.label}
                          </span>
                          {cap.character && (
                            <span className="font-mono text-[11px] text-slate-400">
                              {cap.character}
                            </span>
                          )}
                        </div>
                        <span className="font-mono text-[11px] text-slate-400">
                          {formatSecondsMMSS(
                            cap.actualDurationSeconds ??
                              cap.expectedDurationSeconds,
                          )}
                        </span>
                      </div>

                      <h3 className="text-sm font-bold text-slate-100">
                        {cap.title}
                      </h3>

                      {renderMediaPlayer(cap)}

                      <div className="flex flex-wrap gap-1.5 pt-0.5">
                        <CheckPill
                          label="Audio/TTS"
                          status={cap.checks.audioTts}
                        />
                        <CheckPill
                          label="Lip-Sync"
                          status={cap.checks.lipSyncVideo}
                        />
                        <CheckPill
                          label="Silencios"
                          status={cap.checks.silences}
                        />
                        <CheckPill
                          label="Formato"
                          status={cap.checks.formatAspect}
                        />
                      </div>
                    </div>

                    {!ep.isPublished && (
                      <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-800/80 pt-3">
                        <button
                          type="button"
                          onClick={() =>
                            openSpotModal(
                              cap.label,
                              cap.segmentId,
                              cap.blockers[0]?.timestampSeconds ?? 0,
                            )
                          }
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/90 px-3 py-1.5 text-xs font-semibold text-slate-200 transition hover:bg-slate-700"
                        >
                          <Wrench className="h-3.5 w-3.5 text-amber-400" />
                          Corrección puntual
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            openCapsuleRegenModal(cap.label, cap.segmentId)
                          }
                          className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/35 bg-amber-500/10 px-3 py-1.5 text-xs font-semibold text-amber-200 transition hover:bg-amber-500/20"
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          Regenerar cápsula
                        </button>
                      </div>
                    )}
                  </article>
                ))}
              </div>
            )}
          </section>

          {/* 4. BITÁCORA DE JOBS DE RENDER (COLAPSABLE) */}
          <section className="rounded-2xl border border-slate-800/90 bg-[#101623]">
            <button
              type="button"
              onClick={() => setLogsExpanded((v) => !v)}
              className="flex w-full items-center justify-between px-5 py-4 text-left"
            >
              <div>
                <h2 className="text-sm font-bold uppercase tracking-wider text-slate-100">
                  Bitácora de Jobs de Render ({snapshot.renderJobs.length})
                </h2>
                <p className="mt-0.5 text-xs text-slate-400">
                  Historial técnico de ejecuciones, reintentos, duración de
                  procesamiento y errores de FFmpeg/Render.
                </p>
              </div>
              {logsExpanded ? (
                <ChevronUp className="h-4 w-4 text-slate-400" />
              ) : (
                <ChevronDown className="h-4 w-4 text-slate-400" />
              )}
            </button>

            {logsExpanded && (
              <div className="border-t border-slate-800/80 px-5 pb-5 pt-2">
                {snapshot.renderJobs.length === 0 ? (
                  <p className="py-4 text-center text-xs text-slate-500">
                    Sin jobs registrados en `render_jobs` para este episodio.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[680px] border-collapse text-left text-xs">
                      <thead>
                        <tr className="border-b border-slate-800 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                          <th className="py-2.5 pr-4">Job ID</th>
                          <th className="py-2.5 pr-4">Tipo</th>
                          <th className="py-2.5 pr-4">Estado</th>
                          <th className="py-2.5 pr-4">Inicio CST</th>
                          <th className="py-2.5 pr-4">Duración</th>
                          <th className="py-2.5 pr-4">Intento</th>
                          <th className="py-2.5">Error / Nota</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/70">
                        {snapshot.renderJobs.map((job) => (
                          <tr key={job.id} className="hover:bg-slate-800/25">
                            <td className="whitespace-nowrap py-2.5 pr-4 font-mono text-[11px] text-slate-300">
                              {job.id.slice(0, 8)}
                            </td>
                            <td className="whitespace-nowrap py-2.5 pr-4 font-mono text-[11px] text-slate-200">
                              {job.jobType}
                            </td>
                            <td className="whitespace-nowrap py-2.5 pr-4">
                              <span
                                className={`inline-flex rounded border px-2 py-0.5 text-[10px] font-bold uppercase ${
                                  job.status === "succeeded"
                                    ? "border-emerald-500/40 bg-emerald-500/12 text-emerald-300"
                                    : job.status === "failed"
                                      ? "border-rose-500/45 bg-rose-500/15 text-rose-200"
                                      : job.status === "processing"
                                        ? "border-amber-500/45 bg-amber-500/15 text-amber-200"
                                        : "border-sky-500/40 bg-sky-500/12 text-sky-200"
                                }`}
                              >
                                {job.status}
                              </span>
                            </td>
                            <td className="whitespace-nowrap py-2.5 pr-4 font-mono text-[11px] text-slate-400">
                              {formatTimeCST(job.createdAt) ?? "--:--"} CST
                            </td>
                            <td className="whitespace-nowrap py-2.5 pr-4 font-mono text-[11px] text-slate-300">
                              {job.durationSeconds !== null
                                ? `${job.durationSeconds}s`
                                : "—"}
                            </td>
                            <td className="whitespace-nowrap py-2.5 pr-4 font-mono text-[11px] text-slate-400">
                              #{job.attempt}
                            </td>
                            <td className="max-w-xs truncate py-2.5 text-[11px] text-rose-300">
                              {job.errorMessage || (
                                <span className="text-slate-500">—</span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}
          </section>
        </>
      )}

      {/* INTERVENTION MODALS (Spot Correction / Regenerate Capsule / Regenerate Episode) */}
      {modal && ep && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-slate-950/80 backdrop-blur-xs"
            onClick={() => !submitting && setModal(null)}
          />
          <form
            onSubmit={handleSubmitModal}
            className="relative z-10 w-full max-w-lg space-y-4 rounded-2xl border border-slate-800 bg-[#0f1522] p-6 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-slate-100">
                  {modal.kind === "spot"
                    ? `Corrección puntual · ${modal.capsuleLabel}`
                    : modal.kind === "capsule"
                      ? `Regenerar cápsula · ${modal.capsuleLabel}`
                      : "Regenerar episodio completo"}
                </h3>
                <p className="mt-0.5 text-xs text-slate-400">
                  {modal.kind === "spot"
                    ? "Encola un ajuste técnico específico sin regenerar el resto del episodio."
                    : modal.kind === "capsule"
                      ? "Volverá a renderizar únicamente esta cápsula generando una nueva revisión."
                      : "Re-ejecuta el renderizado completo del episodio en una nueva revisión."}
                </p>
              </div>
              <button
                type="button"
                disabled={submitting}
                onClick={() => setModal(null)}
                aria-label="Cerrar modal"
                className="rounded-md p-1 text-slate-400 hover:bg-slate-800 hover:text-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {ep.hasActiveSignature && (
              <div className="flex items-start gap-2.5 rounded-xl border border-amber-500/45 bg-amber-500/12 p-3 text-xs text-amber-100">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                <span>
                  Este episodio tiene una firma SHA-256 vigente. Ejecutar esta
                  intervención{" "}
                  <strong>invalidará la firma anterior</strong> y requerirá una
                  nueva aprobación tras finalizar QA.
                </span>
              </div>
            )}

            {modal.kind === "spot" ? (
              <div className="space-y-3">
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="block space-y-1">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                      Segundo exacto (timestamp)
                    </span>
                    <input
                      type="number"
                      min={0}
                      max={1800}
                      required
                      value={spotTimestamp}
                      onChange={(e) => setSpotTimestamp(e.target.value)}
                      className="w-full rounded-lg border border-slate-700 bg-[#0a0f18] px-3 py-2 font-mono text-xs text-slate-100 focus:border-amber-500/60 focus:outline-none"
                    />
                  </label>

                  <label className="block space-y-1">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                      Tipo de ajuste
                    </span>
                    <select
                      value={spotType}
                      onChange={(e) =>
                        setSpotType(e.target.value as SpotCorrectionType)
                      }
                      className="w-full rounded-lg border border-slate-700 bg-[#0a0f18] px-3 py-2 text-xs text-slate-100 focus:border-amber-500/60 focus:outline-none"
                    >
                      {SPOT_CORRECTION_OPTIONS.map((opt) => (
                        <option
                          key={opt.value}
                          value={opt.value}
                          className="bg-slate-900"
                        >
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <label className="block space-y-1">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Instrucciones técnicas (obligatorio)
                  </span>
                  <textarea
                    rows={3}
                    required
                    value={spotInstructions}
                    onChange={(e) => setSpotInstructions(e.target.value)}
                    placeholder="Ej. Recortar silencio de 3.8s en el segundo 142 y re-sincronizar boca..."
                    className="w-full rounded-lg border border-slate-700 bg-[#0a0f18] p-3 text-xs text-slate-100 placeholder:text-slate-500 focus:border-amber-500/60 focus:outline-none"
                  />
                </label>
              </div>
            ) : (
              <label className="block space-y-1">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Motivo de regeneración (obligatorio)
                </span>
                <textarea
                  rows={3}
                  required
                  value={regenReason}
                  onChange={(e) => setRegenReason(e.target.value)}
                  placeholder="Describe el motivo técnico o editorial para el registro de auditoría..."
                  className="w-full rounded-lg border border-slate-700 bg-[#0a0f18] p-3 text-xs text-slate-100 placeholder:text-slate-500 focus:border-amber-500/60 focus:outline-none"
                />
              </label>
            )}

            <div className="flex items-center justify-end gap-2 border-t border-slate-800 pt-4">
              <button
                type="button"
                disabled={submitting}
                onClick={() => setModal(null)}
                className="rounded-lg border border-slate-700 px-3.5 py-2 text-xs font-semibold text-slate-300 hover:bg-slate-800"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={submitting}
                className={`rounded-lg px-4 py-2 text-xs font-bold text-slate-950 transition disabled:opacity-50 ${
                  modal.kind === "episode"
                    ? "bg-rose-500 hover:bg-rose-400"
                    : "bg-amber-500 hover:bg-amber-400"
                }`}
              >
                {submitting
                  ? "Encolando..."
                  : modal.kind === "spot"
                    ? "Encolar corrección puntual"
                    : modal.kind === "capsule"
                      ? "Confirmar regeneración"
                      : "Confirmar regeneración completa"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
