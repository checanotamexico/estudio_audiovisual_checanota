"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertOctagon,
  AlertTriangle,
  ArrowRight,
  Calendar,
  Check,
  CheckCircle2,
  Clapperboard,
  Clock,
  Copy,
  DollarSign,
  ExternalLink,
  FileText,
  Fingerprint,
  Lock,
  Newspaper,
  Play,
  RefreshCw,
  Send,
  ShieldAlert,
  ShieldCheck,
  Unlock,
  X,
  XCircle,
} from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase";
import { formatTimeCST, shortenSha256 } from "@/lib/supabase/panel";
import {
  PUBLISH_SCOPE_OPTIONS,
  fetchAprobacionSnapshot,
  mutateAprobacion,
  type AprobacionSnapshot,
  type PublishScopeChannel,
} from "@/lib/supabase/aprobacion";

interface AprobacionCenterProps {
  initialSnapshot: AprobacionSnapshot;
}

type DossierTab = "fuentes" | "escaleta" | "qa" | "costos";
type ModalKind = null | "sign" | "hold" | "release";

function formatMMSS(sec: number | null | undefined): string {
  if (sec === null || sec === undefined || !Number.isFinite(sec)) return "--:--";
  const safe = Math.max(0, Math.round(sec));
  return `${String(Math.floor(safe / 60)).padStart(2, "0")}:${String(safe % 60).padStart(2, "0")}`;
}

function formatUsd(val: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 4,
  }).format(val);
}

export function AprobacionCenter({ initialSnapshot }: AprobacionCenterProps) {
  const router = useRouter();
  const [snapshot, setSnapshot] = useState<AprobacionSnapshot>(initialSnapshot);
  const [selectedDate, setSelectedDate] = useState<string>(
    initialSnapshot.operationalDate,
  );
  const [activeTab, setActiveTab] = useState<DossierTab>("fuentes");
  const [refreshing, setRefreshing] = useState(false);
  const [copiedHash, setCopiedHash] = useState(false);
  const [modal, setModal] = useState<ModalKind>(null);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{
    tone: "success" | "error";
    text: string;
  } | null>(null);

  // Sign modal state
  const [selectedChannels, setSelectedChannels] = useState<PublishScopeChannel[]>(
    ["web", "youtube", "facebook", "tiktok", "instagram"],
  );
  const [editorialConformity, setEditorialConformity] = useState(false);
  const [signNotes, setSignNotes] = useState("");
  const [holdOrReleaseReason, setHoldOrReleaseReason] = useState("");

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
        const next = await fetchAprobacionSnapshot(supabase, dateStr);
        // Preserve server-signed R2 previewUrl if same episode & storageKey
        if (
          next.episode &&
          snapshot.episode &&
          next.episode.id === snapshot.episode.id &&
          next.episode.masterStorageKey === snapshot.episode.masterStorageKey &&
          !next.episode.masterPreviewUrl &&
          snapshot.episode.masterPreviewUrl
        ) {
          next.episode.masterPreviewUrl = snapshot.episode.masterPreviewUrl;
        }
        setSnapshot(next);
      } catch (err) {
        showFeedback(
          "error",
          err instanceof Error
            ? err.message
            : "Error al sincronizar el Centro de Aprobación.",
        );
      } finally {
        setRefreshing(false);
      }
    },
    [supabase, snapshot.episode, showFeedback],
  );

  const scheduleRefresh = useCallback(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      void loadForDate(selectedDate);
    }, 350);
  }, [loadForDate, selectedDate]);

  // Realtime subscriptions on episodes, publication_signatures, episode_approvals
  useEffect(() => {
    if (!supabase) return;
    const channel = supabase
      .channel(`aprobacion-center-${selectedDate}`)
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
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "episode_approvals" },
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
    router.replace(`/aprobacion?date=${nextDate}`, { scroll: false });
    void loadForDate(nextDate);
  };

  const handleCopyHash = async () => {
    const hash = snapshot.episode?.masterSha256;
    if (!hash) return;
    try {
      await navigator.clipboard.writeText(hash);
      setCopiedHash(true);
      setTimeout(() => setCopiedHash(false), 1800);
    } catch {
      // ignore
    }
  };

  const toggleChannel = (id: PublishScopeChannel) => {
    setSelectedChannels((prev) =>
      prev.includes(id) ? prev.filter((c) => c !== id) : [...prev, id],
    );
  };

  const handleConfirmSign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!snapshot.episode || !snapshot.episode.masterSha256 || submitting) return;
    setSubmitting(true);
    try {
      const result = await mutateAprobacion({
        action: "sign_final",
        episodeId: snapshot.episode.id,
        versionId: snapshot.episode.panelVersion,
        sha256: snapshot.episode.masterSha256,
        scope: selectedChannels,
        confirm: editorialConformity,
        notes: signNotes.trim() || undefined,
      });
      setModal(null);
      setEditorialConformity(false);
      setSignNotes("");
      showFeedback("success", result.message);
      await loadForDate(selectedDate);
    } catch (err) {
      showFeedback(
        "error",
        err instanceof Error ? err.message : "No se pudo emitir la firma final.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleHoldOrRelease = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!snapshot.episode || submitting || !modal) return;
    setSubmitting(true);
    try {
      const result = await mutateAprobacion({
        action: modal === "hold" ? "hold_episode" : "release_hold",
        episodeId: snapshot.episode.id,
        versionId: snapshot.episode.panelVersion,
        reason: holdOrReleaseReason.trim(),
      });
      setModal(null);
      setHoldOrReleaseReason("");
      showFeedback("success", result.message);
      await loadForDate(selectedDate);
    } catch (err) {
      showFeedback(
        "error",
        err instanceof Error ? err.message : "No se pudo completar la acción.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  const ep = snapshot.episode;

  const governanceBanner = useMemo(() => {
    switch (snapshot.governanceKind) {
      case "approved_signed":
        return {
          classes: "border-[#1E9E6A]/45 bg-[#1E9E6A]/12 text-[#157A52]",
          Icon: ShieldCheck,
          title:
            ep?.status === "published"
              ? "Publicado con firma SHA-256 verificada"
              : "Aprobado para publicar",
          detail: snapshot.activeSignature
            ? `Firmado por ${snapshot.activeSignature.signedByName} a las ${formatTimeCST(snapshot.activeSignature.signedAt) ?? "--:--"} CST · Hash ${shortenSha256(snapshot.activeSignature.sha256)}`
            : "Firma criptográfica vigente.",
        };
      case "qa_blocked":
        return {
          classes: "border-rose-500/50 bg-rose-500/12 text-rose-100",
          Icon: AlertOctagon,
          title: "Bloqueado por QA",
          detail:
            snapshot.qa.blockingFailures[0] ||
            "Existen hallazgos técnicos pendientes en Estudio antes de poder firmar.",
        };
      case "held_auto_0430":
        return {
          classes: "border-orange-500/50 bg-orange-500/12 text-orange-100",
          Icon: AlertTriangle,
          title: "Retenido · Selección automática 04:30 (requiere validación)",
          detail:
            ep?.editorialHoldReason ||
            "El episodio avanzó automáticamente a las 04:30 AM. Revisa las fuentes y libera la retención para habilitar la firma.",
        };
      case "held_manual":
        return {
          classes: "border-rose-500/45 bg-rose-500/10 text-rose-100",
          Icon: Lock,
          title: "Retenido editorialmente",
          detail:
            ep?.editorialHoldReason ||
            "Emisión detenida manualmente; no se publicará hasta ser liberada y firmada.",
        };
      case "pending_approval":
        return {
          classes: "border-amber-500/45 bg-amber-500/12 text-amber-100",
          Icon: Clock,
          title: "Pendiente de aprobación",
          detail:
            "El maestro superó QA técnico y está listo para revisión final y firma SHA-256 antes de las 08:00 AM CST.",
        };
      default:
        return {
          classes: "border-slate-700 bg-slate-900/90 text-slate-200",
          Icon: Clock,
          title: "En producción · Esperando maestro",
          detail:
            "La firma final se habilitará automáticamente al finalizar el ensamblaje y QA técnico.",
        };
    }
  }, [snapshot, ep]);

  const GovernanceIcon = governanceBanner.Icon;

  return (
    <div className="space-y-6">
      {/* 1. ENCABEZADO OPERATIVO Y ESTADO DE LIBERACIÓN */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-display text-xl font-extrabold tracking-tight text-[#132238] sm:text-2xl">
            Centro de Aprobación · Expediente Editorial
          </h1>
          <p className="mt-0.5 text-xs text-[#2D3748]">
            Auditoría consolidada previa a la publicación de las 08:00 AM CST y
            firma criptográfica SHA-256.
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
            <ShieldCheck className="h-6 w-6" />
          </div>
          <h2 className="mt-4 text-sm font-bold text-slate-100">
            Sin expediente editorial para {selectedDate}
          </h2>
          <p className="mx-auto mt-1.5 max-w-md text-xs text-slate-400">
            Cuando el ciclo diario ensamble el maestro del episodio, el
            expediente completo quedará disponible aquí para revisión y firma.
          </p>
        </section>
      ) : (
        <>
          {/* Governance Status Banner + Primary CTAs */}
          <section
            className={`rounded-2xl border p-5 shadow-lg ${governanceBanner.classes}`}
          >
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <GovernanceIcon className="mt-0.5 h-5 w-5 shrink-0" />
                <div>
                  <h2 className="text-sm font-bold sm:text-base">
                    {governanceBanner.title}
                  </h2>
                  <p className="mt-1 text-xs opacity-90">
                    {governanceBanner.detail}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {snapshot.canReleaseHold && (
                  <button
                    type="button"
                    onClick={() => {
                      setHoldOrReleaseReason("");
                      setModal("release");
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/50 bg-amber-500/20 px-3.5 py-2 text-xs font-bold text-amber-100 transition hover:bg-amber-500/30"
                  >
                    <Unlock className="h-3.5 w-3.5" />
                    Liberar retención
                  </button>
                )}

                {ep.status !== "published" && (
                  <button
                    type="button"
                    onClick={() => {
                      setHoldOrReleaseReason("");
                      setModal("hold");
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900/90 px-3.5 py-2 text-xs font-semibold text-slate-200 transition hover:bg-slate-800"
                  >
                    <Lock className="h-3.5 w-3.5 text-rose-400" />
                    Devolver a Estudio / Retener
                  </button>
                )}

                <button
                  type="button"
                  disabled={!snapshot.canSign}
                  title={snapshot.signDisabledReason ?? undefined}
                  onClick={() => {
                    setEditorialConformity(false);
                    setSignNotes("");
                    setModal("sign");
                  }}
                  className="inline-flex items-center gap-2 rounded-xl bg-amber-500 px-4 py-2 text-xs font-bold text-slate-950 shadow-sm transition hover:bg-amber-400 disabled:cursor-not-allowed disabled:opacity-45"
                >
                  <Fingerprint className="h-4 w-4" />
                  Firmar aprobación final
                </button>
              </div>
            </div>

            {!snapshot.canSign &&
              snapshot.signDisabledReason &&
              snapshot.governanceKind !== "approved_signed" && (
                <div className="mt-3 border-t border-white/10 pt-2.5 text-[11px] opacity-85">
                  <strong>Requisito para firmar:</strong>{" "}
                  {snapshot.signDisabledReason}
                </div>
              )}
          </section>

          {/* 2. COLUMNA PRINCIPAL (REVISIÓN MULTIMEDIA + EXPEDIENTE) + 3. COLUMNA LATERAL (SHA-256) */}
          <div className="grid gap-6 lg:grid-cols-12">
            {/* Main Column (8 cols) */}
            <div className="space-y-6 lg:col-span-8">
              {/* Master Video Player */}
              <section className="overflow-hidden rounded-2xl border border-slate-800/90 bg-[#101623]">
                {ep.masterPreviewUrl ? (
                  <video
                    controls
                    preload="metadata"
                    src={ep.masterPreviewUrl}
                    aria-label="Video master del episodio"
                    className="aspect-video w-full bg-black"
                  />
                ) : (
                  <div className="flex aspect-video flex-col items-center justify-center gap-2 bg-[#090d14] px-6 text-center text-xs text-slate-400">
                    <Play className="h-9 w-9 text-amber-400/80" />
                    <p className="font-semibold text-slate-200">
                      {ep.masterSha256
                        ? "Maestro ensamblado sin enlace de vista previa R2"
                        : "Esperando archivo maestro ensamblado"}
                    </p>
                    <p className="max-w-sm text-[11px] text-slate-500">
                      {ep.masterStorageKey
                        ? `Clave de almacenamiento: ${ep.masterStorageKey}`
                        : "El reproductor se habilitará al completar el renderizado."}
                    </p>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-800/90 px-5 py-3.5 text-xs">
                  <div>
                    <div className="font-bold text-slate-100">
                      {ep.title?.trim() || `Emisión diaria · ${ep.episodeDate}`}
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-2 font-mono text-[11px] text-slate-400">
                      <span>Versión v{ep.panelRevision}</span>
                      <span>·</span>
                      <span>{ep.masterResolution || "1280x720"}</span>
                      <span>·</span>
                      <span>Duración {formatMMSS(ep.masterDurationSeconds)}</span>
                    </div>
                  </div>
                  <Link
                    href={`/estudio?date=${selectedDate}`}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-800"
                  >
                    <Clapperboard className="h-3.5 w-3.5 text-amber-400" />
                    Abrir en Estudio
                  </Link>
                </div>
              </section>

              {/* Editorial Dossier Tabs */}
              <section className="rounded-2xl border border-slate-800/90 bg-[#101623]">
                <div
                  role="tablist"
                  aria-label="Secciones del expediente editorial"
                  className="flex flex-wrap gap-1 border-b border-slate-800/90 p-3"
                >
                  {(
                    [
                      {
                        id: "fuentes",
                        label: `Fuentes y Noticias (${snapshot.news.length})`,
                        Icon: Newspaper,
                      },
                      {
                        id: "escaleta",
                        label: `Escaleta y Guion (${snapshot.segments.length})`,
                        Icon: FileText,
                      },
                      {
                        id: "qa",
                        label: "Dictamen QA",
                        Icon: ShieldCheck,
                      },
                      {
                        id: "costos",
                        label: `Costos (${formatUsd(snapshot.costs.totalUsd)})`,
                        Icon: DollarSign,
                      },
                    ] as const
                  ).map(({ id, label, Icon }) => {
                    const active = activeTab === id;
                    return (
                      <button
                        key={id}
                        role="tab"
                        type="button"
                        aria-selected={active}
                        onClick={() => setActiveTab(id)}
                        className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                          active
                            ? "border-amber-500/40 bg-amber-500/15 text-amber-200"
                            : "border-transparent text-slate-400 hover:bg-slate-800/60 hover:text-slate-200"
                        }`}
                      >
                        <Icon className="h-3.5 w-3.5" />
                        <span>{label}</span>
                      </button>
                    );
                  })}
                </div>

                <div className="p-5">
                  {/* Tab 1: Fuentes y Noticias */}
                  {activeTab === "fuentes" && (
                    <div className="space-y-3">
                      {snapshot.news.length === 0 ? (
                        <p className="text-xs text-slate-400">
                          No hay noticias seleccionadas registradas para este
                          episodio.
                        </p>
                      ) : (
                        snapshot.news.map((item, idx) => (
                          <div
                            key={item.id}
                            className="rounded-xl border border-slate-800 bg-[#0b1019] p-3.5 text-xs"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="rounded bg-slate-800 px-2 py-0.5 font-mono text-[10px] font-bold text-amber-300">
                                  Seg. {item.segmentOrder ?? idx + 1}
                                </span>
                                <span
                                  className={`rounded border px-2 py-0.5 text-[10px] font-semibold ${
                                    item.selectionOrigin === "human"
                                      ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-300"
                                      : "border-orange-500/40 bg-orange-500/10 text-orange-200"
                                  }`}
                                >
                                  {item.selectionOrigin === "human"
                                    ? "Selección humana"
                                    : "Auto-seleccionada 04:30"}
                                </span>
                                {item.isTragic && (
                                  <span className="inline-flex items-center gap-1 rounded border border-rose-500/45 bg-rose-500/15 px-2 py-0.5 text-[10px] font-bold text-rose-200">
                                    <ShieldAlert className="h-3 w-3" />
                                    Nota sensible · Tono sobrio confirmado
                                  </span>
                                )}
                              </div>

                              <a
                                href={item.sourceUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 font-semibold text-amber-300 hover:text-amber-200"
                              >
                                <span>{item.sourceName}</span>
                                <ExternalLink className="h-3 w-3" />
                              </a>
                            </div>

                            <div className="mt-2 font-bold text-slate-100">
                              {item.headline}
                            </div>
                            {item.summary && (
                              <p className="mt-1 text-[11px] text-slate-400">
                                {item.summary}
                              </p>
                            )}
                          </div>
                        ))
                      )}
                    </div>
                  )}

                  {/* Tab 2: Escaleta y Guion Final */}
                  {activeTab === "escaleta" && (
                    <div className="space-y-3">
                      <div className="flex items-center justify-between text-xs text-slate-400">
                        <span>
                          Guion activo:{" "}
                          <strong className="font-mono text-slate-200">
                            {ep.scriptVersion ? `v${ep.scriptVersion}` : "—"}
                          </strong>
                        </span>
                        <Link
                          href={`/guiones?date=${selectedDate}`}
                          className="font-semibold text-amber-300 hover:text-amber-200"
                        >
                          Abrir editor completo →
                        </Link>
                      </div>

                      {snapshot.segments.length === 0 ? (
                        <p className="text-xs text-slate-400">
                          No hay segmentos registrados para el guion activo.
                        </p>
                      ) : (
                        <div className="space-y-2">
                          {snapshot.segments.map((seg) => (
                            <div
                              key={seg.id}
                              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-[#0b1019] px-3.5 py-2.5 text-xs"
                            >
                              <div>
                                <div className="flex items-center gap-2">
                                  <span className="font-mono text-[11px] font-bold text-amber-300">
                                    Segmento {seg.segmentNumber}
                                  </span>
                                  <span className="font-semibold text-slate-100">
                                    {seg.title}
                                  </span>
                                </div>
                                <div className="mt-0.5 text-[11px] text-slate-400">
                                  Personaje: {seg.primaryCharacter} · Tono:{" "}
                                  {seg.tone}
                                  {seg.isTragic ? " (Sobrio obligatorio)" : ""}
                                </div>
                              </div>
                              <span className="font-mono text-[11px] text-slate-300">
                                {formatMMSS(seg.durationSeconds)}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Tab 3: Dictamen QA */}
                  {activeTab === "qa" && (
                    <div className="space-y-4 text-xs">
                      <div className="grid gap-2.5 sm:grid-cols-2">
                        {(
                          [
                            ["Audio / TTS", snapshot.qa.checks.audio],
                            ["Lip-Sync / Video", snapshot.qa.checks.lipSync],
                            ["Silencios ≤ 3s", snapshot.qa.checks.silences],
                            ["Formato / Maestro", snapshot.qa.checks.format],
                          ] as const
                        ).map(([label, state]) => (
                          <div
                            key={label}
                            className="flex items-center justify-between rounded-xl border border-slate-800 bg-[#0b1019] px-3.5 py-2.5"
                          >
                            <span className="font-semibold text-slate-200">
                              {label}
                            </span>
                            {state === "pass" ? (
                              <span className="inline-flex items-center gap-1 font-semibold text-emerald-400">
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                Aprobado
                              </span>
                            ) : state === "fail" ? (
                              <span className="inline-flex items-center gap-1 font-semibold text-rose-400">
                                <XCircle className="h-3.5 w-3.5" />
                                Bloqueado
                              </span>
                            ) : (
                              <span className="text-slate-500">Pendiente</span>
                            )}
                          </div>
                        ))}
                      </div>

                      {snapshot.qa.blockingFailures.length > 0 && (
                        <div className="rounded-xl border border-rose-500/40 bg-rose-950/30 p-3.5">
                          <div className="font-bold text-rose-200">
                            Hallazgos bloqueantes registrados:
                          </div>
                          <ul className="mt-1.5 list-disc space-y-1 pl-4 text-rose-200/90">
                            {snapshot.qa.blockingFailures.map((f, i) => (
                              <li key={i}>{f}</li>
                            ))}
                          </ul>
                        </div>
                      )}

                      <div className="flex items-center justify-between border-t border-slate-800 pt-3">
                        <span className="font-mono text-[11px] text-slate-400">
                          Última auditoría QA:{" "}
                          {formatTimeCST(snapshot.qa.checkedAt)
                            ? `${formatTimeCST(snapshot.qa.checkedAt)} CST`
                            : "Pendiente"}
                        </span>
                        <Link
                          href={`/estudio?date=${selectedDate}`}
                          className="inline-flex items-center gap-1 font-semibold text-amber-300 hover:text-amber-200"
                        >
                          Ejecutar corrección puntual en Estudio
                          <ArrowRight className="h-3.5 w-3.5" />
                        </Link>
                      </div>
                    </div>
                  )}

                  {/* Tab 4: Costos */}
                  {activeTab === "costos" && (
                    <div className="space-y-3 text-xs">
                      <div className="grid gap-3 sm:grid-cols-4">
                        <div className="rounded-xl border border-slate-800 bg-[#0b1019] p-3">
                          <div className="text-[10px] uppercase text-slate-500">
                            Total Episodio
                          </div>
                          <div className="mt-1 font-mono text-base font-bold text-amber-300">
                            {formatUsd(snapshot.costs.totalUsd)}
                          </div>
                        </div>
                        <div className="rounded-xl border border-slate-800 bg-[#0b1019] p-3">
                          <div className="text-[10px] uppercase text-slate-500">
                            LLM (Gemini)
                          </div>
                          <div className="mt-1 font-mono text-sm font-bold text-slate-100">
                            {formatUsd(snapshot.costs.llmUsd)}
                          </div>
                        </div>
                        <div className="rounded-xl border border-slate-800 bg-[#0b1019] p-3">
                          <div className="text-[10px] uppercase text-slate-500">
                            TTS (ElevenLabs)
                          </div>
                          <div className="mt-1 font-mono text-sm font-bold text-slate-100">
                            {formatUsd(snapshot.costs.ttsUsd)}
                          </div>
                        </div>
                        <div className="rounded-xl border border-slate-800 bg-[#0b1019] p-3">
                          <div className="text-[10px] uppercase text-slate-500">
                            Render / Otros
                          </div>
                          <div className="mt-1 font-mono text-sm font-bold text-slate-100">
                            {formatUsd(
                              snapshot.costs.renderUsd + snapshot.costs.otherUsd,
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </section>
            </div>

            {/* Side Column: SHA-256 Cryptographic Integrity Card (4 cols) */}
            <aside className="space-y-4 lg:col-span-4">
              <section className="rounded-2xl border border-slate-800/90 bg-[#101623] p-5">
                <div className="flex items-center gap-2">
                  <Fingerprint className="h-4 w-4 text-amber-400" />
                  <h2 className="text-sm font-bold uppercase tracking-wider text-slate-100">
                    Integridad SHA-256
                  </h2>
                </div>

                <div className="mt-4 space-y-3">
                  <div>
                    <div className="flex items-center justify-between text-[11px] text-slate-400">
                      <span>Hash del Maestro (v{ep.panelRevision})</span>
                      {ep.masterSha256 && (
                        <button
                          type="button"
                          onClick={() => void handleCopyHash()}
                          className="inline-flex items-center gap-1 rounded border border-slate-700 bg-slate-800 px-2 py-0.5 text-[10px] font-semibold text-slate-200 hover:bg-slate-700"
                        >
                          {copiedHash ? (
                            <>
                              <Check className="h-3 w-3 text-emerald-400" />
                              Copiado
                            </>
                          ) : (
                            <>
                              <Copy className="h-3 w-3" />
                              Copiar
                            </>
                          )}
                        </button>
                      )}
                    </div>
                    <div className="mt-1.5 rounded-xl border border-slate-800 bg-[#090d14] p-3 font-mono text-[11px] leading-relaxed break-all text-amber-200">
                      {ep.masterSha256 || "Pendiente de ensamblado de maestro"}
                    </div>
                  </div>

                  <div className="rounded-xl border border-slate-800 bg-[#0b1019] p-3 text-[11px] leading-relaxed text-slate-400">
                    <strong className="text-slate-200">
                      Vínculo criptográfico inmutable:
                    </strong>{" "}
                    La firma autoriza únicamente esta versión y digest SHA-256
                    exactos. Cualquier regeneración o corrección posterior en
                    Estudio revoca automáticamente esta firma y bloquea la
                    publicación hasta nueva revisión.
                  </div>

                  {snapshot.activeSignature?.matchesMaster && (
                    <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3.5 text-xs">
                      <div className="flex items-center gap-1.5 font-bold text-emerald-200">
                        <ShieldCheck className="h-4 w-4 text-emerald-400" />
                        Sello criptográfico vigente
                      </div>
                      <div className="mt-1 text-[11px] text-emerald-100/90">
                        Firmado por {snapshot.activeSignature.signedByName} ·{" "}
                        {formatTimeCST(snapshot.activeSignature.signedAt) ??
                          "--:--"}{" "}
                        CST
                      </div>
                      <Link
                        href="/distribucion"
                        className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-2 text-xs font-bold text-slate-950 hover:bg-emerald-400"
                      >
                        <Send className="h-3.5 w-3.5" />
                        Ir a Distribución
                      </Link>
                    </div>
                  )}
                </div>
              </section>

              <section className="rounded-2xl border border-slate-800/90 bg-[#101623] p-5">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300">
                  Canales cubiertos al firmar
                </h3>
                <ul className="mt-3 space-y-2 text-xs">
                  {PUBLISH_SCOPE_OPTIONS.map((ch) => (
                    <li
                      key={ch.id}
                      className="rounded-lg border border-slate-800/80 bg-[#0b1019] px-3 py-2"
                    >
                      <div className="font-semibold text-slate-200">
                        {ch.label}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {ch.detail}
                      </div>
                    </li>
                  ))}
                </ul>
              </section>
            </aside>
          </div>

          {/* 4. HISTORIAL DE APROBACIONES Y REVOCACIONES */}
          <section className="rounded-2xl border border-slate-800/90 bg-[#101623] p-5">
            <h2 className="text-sm font-bold uppercase tracking-wider text-slate-100">
              Historial de Aprobaciones y Revocaciones ({snapshot.history.length})
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              Registro inmutable de firmas SHA-256 emitidas y revocaciones
              automáticas por regeneración o retención.
            </p>

            {snapshot.history.length === 0 ? (
              <p className="mt-4 rounded-xl border border-slate-800/80 bg-[#0b1019] py-5 text-center text-xs text-slate-500">
                Aún no se han emitido firmas criptográficas para este episodio.
              </p>
            ) : (
              <div className="mt-4 overflow-x-auto">
                <table className="w-full min-w-[640px] border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-800 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                      <th className="py-2.5 pr-4">Versión</th>
                      <th className="py-2.5 pr-4">Hash SHA-256</th>
                      <th className="py-2.5 pr-4">Administrador</th>
                      <th className="py-2.5 pr-4">Hora CST</th>
                      <th className="py-2.5 text-right">Estado</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {snapshot.history.map((row) => (
                      <tr key={row.id} className="hover:bg-slate-800/25">
                        <td className="whitespace-nowrap py-3 pr-4 font-mono font-bold text-slate-200">
                          {row.revisionLabel}
                        </td>
                        <td
                          className="whitespace-nowrap py-3 pr-4 font-mono text-[11px] text-slate-300"
                          title={row.sha256}
                        >
                          {shortenSha256(row.sha256)}
                        </td>
                        <td className="whitespace-nowrap py-3 pr-4 text-slate-200">
                          {row.adminName}
                        </td>
                        <td className="whitespace-nowrap py-3 pr-4 font-mono text-[11px] text-slate-400">
                          {formatTimeCST(row.timestamp) ?? "--:--"} CST
                        </td>
                        <td className="whitespace-nowrap py-3 text-right">
                          <span
                            className={`inline-flex rounded border px-2 py-0.5 text-[10px] font-bold uppercase ${
                              row.status === "Vigente"
                                ? "border-emerald-500/45 bg-emerald-500/15 text-emerald-200"
                                : "border-rose-500/40 bg-rose-500/12 text-rose-200"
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

      {/* MODAL: FIRMAR APROBACIÓN FINAL */}
      {modal === "sign" && ep && ep.masterSha256 && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-slate-950/80 backdrop-blur-xs"
            onClick={() => !submitting && setModal(null)}
          />
          <form
            onSubmit={handleConfirmSign}
            className="relative z-10 w-full max-w-xl space-y-4 rounded-2xl border border-amber-500/35 bg-[#0f1522] p-6 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-500/20 text-amber-300">
                  <Fingerprint className="h-5 w-5" />
                </span>
                <div>
                  <h3 className="text-base font-bold text-slate-100">
                    Confirmar Firma Criptográfica Final
                  </h3>
                  <p className="text-xs text-slate-400">
                    Autoriza la salida a distribución para la versión v
                    {ep.panelRevision}.
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={submitting}
                onClick={() => setModal(null)}
                className="rounded-md p-1 text-slate-400 hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-2 rounded-xl border border-slate-800 bg-[#090d14] p-3.5 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-400">Administrador firmante:</span>
                <span className="font-semibold text-slate-100">
                  {snapshot.currentAdminName}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Versión del episodio:</span>
                <span className="font-mono font-bold text-amber-300">
                  v{ep.panelRevision} · {ep.episodeDate}
                </span>
              </div>
              <div className="pt-1">
                <div className="text-[10px] uppercase text-slate-500">
                  Hash SHA-256 vinculado
                </div>
                <div className="mt-1 font-mono text-[11px] break-all text-emerald-300">
                  {ep.masterSha256}
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Alcance de canales autorizados
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                {PUBLISH_SCOPE_OPTIONS.map((ch) => {
                  const checked = selectedChannels.includes(ch.id);
                  return (
                    <label
                      key={ch.id}
                      className={`flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-xs transition ${
                        checked
                          ? "border-emerald-500/40 bg-emerald-500/10 text-slate-100"
                          : "border-slate-800 bg-[#0a0f18] text-slate-400"
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleChannel(ch.id)}
                        className="accent-emerald-500"
                      />
                      <span className="font-medium">{ch.label}</span>
                    </label>
                  );
                })}
              </div>
            </div>

            <label className="block space-y-1">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Nota de aprobación (opcional)
              </span>
              <input
                type="text"
                value={signNotes}
                onChange={(e) => setSignNotes(e.target.value)}
                placeholder="Ej. Revisado audio, fuentes y subtítulos sin incidencias."
                className="w-full rounded-lg border border-slate-700 bg-[#0a0f18] px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:border-amber-500/60 focus:outline-none"
              />
            </label>

            <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-amber-500/35 bg-amber-500/10 p-3 text-xs text-amber-100">
              <input
                type="checkbox"
                required
                checked={editorialConformity}
                onChange={(e) => setEditorialConformity(e.target.checked)}
                className="mt-0.5 accent-amber-500"
              />
              <span>
                Confirmo haber revisado el video maestro, las fuentes primarias,
                el dictamen QA y el hash SHA-256, y autorizo la publicación de
                esta versión exacta.
              </span>
            </label>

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
                disabled={
                  submitting ||
                  !editorialConformity ||
                  selectedChannels.length === 0
                }
                className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-4 py-2 text-xs font-bold text-slate-950 transition hover:bg-amber-400 disabled:opacity-45"
              >
                <Fingerprint className="h-3.5 w-3.5" />
                {submitting ? "Firmando..." : "Emitir firma SHA-256"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: RETENER / LIBERAR RETENCIÓN */}
      {(modal === "hold" || modal === "release") && ep && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-slate-950/80 backdrop-blur-xs"
            onClick={() => !submitting && setModal(null)}
          />
          <form
            onSubmit={handleHoldOrRelease}
            className="relative z-10 w-full max-w-md space-y-4 rounded-2xl border border-slate-800 bg-[#0f1522] p-6 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-slate-100">
                  {modal === "hold"
                    ? "Retener episodio / Devolver a Estudio"
                    : "Liberar retención editorial"}
                </h3>
                <p className="mt-0.5 text-xs text-slate-400">
                  {modal === "hold"
                    ? "Detiene cualquier publicación y revoca firmas previas de esta versión."
                    : "Habilita el episodio para firma criptográfica tras validar las notas."}
                </p>
              </div>
              <button
                type="button"
                disabled={submitting}
                onClick={() => setModal(null)}
                className="rounded-md p-1 text-slate-400 hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <label className="block space-y-1">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Motivo (obligatorio)
              </span>
              <textarea
                rows={3}
                required
                value={holdOrReleaseReason}
                onChange={(e) => setHoldOrReleaseReason(e.target.value)}
                placeholder={
                  modal === "hold"
                    ? "Ej. Ajustar dato en Segmento 3 antes de autorizar salida."
                    : "Ej. Fuentes verificadas manualmente tras corte automático 04:30."
                }
                className="w-full rounded-lg border border-slate-700 bg-[#0a0f18] p-3 text-xs text-slate-100 placeholder:text-slate-500 focus:border-amber-500/60 focus:outline-none"
              />
            </label>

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
                  modal === "hold"
                    ? "bg-rose-500 hover:bg-rose-400"
                    : "bg-amber-500 hover:bg-amber-400"
                }`}
              >
                {submitting
                  ? "Procesando..."
                  : modal === "hold"
                    ? "Confirmar retención"
                    : "Liberar retención"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
