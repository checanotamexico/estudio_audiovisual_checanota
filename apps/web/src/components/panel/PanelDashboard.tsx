"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertOctagon,
  AlertTriangle,
  ArrowRight,
  Bell,
  Check,
  CheckCircle2,
  Clapperboard,
  Clock,
  Copy,
  DollarSign,
  Film,
  Lock,
  Play,
  Radio,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase";
import {
  buildPriorityAlerts,
  fetchPanelSnapshot,
  formatTimeCST,
  shortenSha256,
  type DailyStepperMilestone,
  type PanelSnapshot,
  type PriorityAlertLevel,
  type ProductionState,
  type PublicationState,
  type StepStatus,
} from "@/lib/supabase/panel";
import {
  DEFAULT_OPERATIONAL_SCHEDULE,
  formatTime12hCST,
} from "@/lib/supabase/schedule";
import { PanelManualControls } from "./PanelManualControls";
import { demoActions, useDemoPanel } from "@/data/demo/demoStore";
import {
  advanceToNextStage,
  createDemoPanelSnapshot,
  isCycleComplete,
  runStageNow,
  setQaBlocked,
} from "@/data/demo/panelDemo";

interface PanelDashboardProps {
  initialSnapshot: PanelSnapshot;
  /**
   * Cuando es true, el panel opera 100% sobre el store demo/localStorage
   * (Supabase vacío o no disponible). Los controles manuales persisten.
   */
  demoMode?: boolean;
}

const PRODUCTION_BADGE: Record<ProductionState, string> = {
  "En espera": "border-slate-700 bg-slate-800/80 text-slate-300",
  "En investigación": "border-sky-500/40 bg-sky-500/15 text-sky-200",
  "Generando guion": "border-indigo-500/40 bg-indigo-500/15 text-indigo-200",
  Renderizando: "border-amber-500/40 bg-amber-500/15 text-amber-200",
  "QA bloqueado": "border-rose-500/50 bg-rose-500/15 text-rose-200",
  Ensamblado: "border-emerald-500/40 bg-emerald-500/15 text-emerald-200",
};

const PUBLICATION_BADGE: Record<PublicationState, string> = {
  "Sin ciclo activo": "border-slate-700 bg-slate-800/80 text-slate-400",
  "Pendiente de aprobación": "border-amber-500/40 bg-amber-500/15 text-amber-200",
  "Retenido (Selección 04:30)":
    "border-orange-500/50 bg-orange-500/15 text-orange-200",
  "Retenido (Sin firma)": "border-rose-500/45 bg-rose-500/15 text-rose-200",
  "Aprobado para publicar":
    "border-emerald-500/45 bg-emerald-500/15 text-emerald-200",
  Publicado: "border-emerald-400/50 bg-emerald-500/20 text-emerald-100",
};

const ALERT_STYLES: Record<
  PriorityAlertLevel,
  { container: string; badge: string; Icon: typeof AlertOctagon }
> = {
  Crítica: {
    container: "border-rose-500/50 bg-rose-500/10",
    badge: "border-rose-500/50 bg-rose-500/20 text-rose-100",
    Icon: AlertOctagon,
  },
  Bloqueante: {
    container: "border-red-500/45 bg-red-500/8",
    badge: "border-red-500/50 bg-red-500/20 text-red-100",
    Icon: ShieldAlert,
  },
  "Acción requerida": {
    container: "border-amber-500/45 bg-amber-500/8",
    badge: "border-amber-500/50 bg-amber-500/20 text-amber-100",
    Icon: Bell,
  },
};

function stepStyles(status: StepStatus) {
  switch (status) {
    case "completed":
      return {
        node: "border-emerald-500/60 bg-emerald-500/20 text-emerald-300",
        card: "border-emerald-500/25 bg-[#0d1420]",
        label: "Completado",
        labelColor: "text-emerald-400",
      };
    case "active":
      return {
        node: "border-amber-400/70 bg-amber-500/20 text-amber-200 ring-2 ring-amber-500/25",
        card: "border-amber-500/40 bg-amber-500/8",
        label: "En curso",
        labelColor: "text-amber-300",
      };
    case "blocked":
      return {
        node: "border-rose-500/70 bg-rose-500/20 text-rose-200",
        card: "border-rose-500/45 bg-rose-500/10",
        label: "Bloqueado",
        labelColor: "text-rose-300",
      };
    default:
      return {
        node: "border-slate-700 bg-slate-900 text-slate-500",
        card: "border-slate-800/80 bg-[#0b1019]",
        label: "Pendiente",
        labelColor: "text-slate-500",
      };
  }
}

function formatUsd(value: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 4,
  }).format(value);
}

export function PanelDashboard({
  initialSnapshot,
  demoMode = false,
}: PanelDashboardProps) {
  // En modo conectado el estado vive en React; en modo demo la fuente de
  // verdad es el store externo (localStorage) vía useDemoPanel.
  const [liveSnapshot, setLiveSnapshot] =
    useState<PanelSnapshot>(initialSnapshot);
  const storedPanel = useDemoPanel(initialSnapshot.operationalDate);
  const snapshot: PanelSnapshot = demoMode
    ? (storedPanel ?? initialSnapshot)
    : liveSnapshot;

  const [refreshing, setRefreshing] = useState(false);
  const [networkError, setNetworkError] = useState<string | null>(null);
  const [copiedHash, setCopiedHash] = useState(false);
  const [nowTick, setNowTick] = useState<Date>(() => new Date());
  const [flash, setFlash] = useState<string | null>(null);

  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const flashTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const supabase = useMemo(() => {
    try {
      return createSupabaseBrowserClient();
    } catch {
      return null;
    }
  }, []);

  const notify = useCallback((message: string) => {
    setFlash(message);
    if (flashTimerRef.current) clearTimeout(flashTimerRef.current);
    flashTimerRef.current = setTimeout(() => setFlash(null), 2600);
  }, []);

  useEffect(() => {
    return () => {
      if (flashTimerRef.current) clearTimeout(flashTimerRef.current);
    };
  }, []);

  /** Aplica una transición manual: store local persistido (demo) o estado React. */
  const commitManual = useCallback(
    (next: PanelSnapshot, message: string) => {
      if (demoMode) {
        demoActions.savePanel(next.operationalDate, next);
      } else {
        setLiveSnapshot(next);
      }
      notify(message);
    },
    [demoMode, notify],
  );

  const handleCreateEpisode = useCallback(() => {
    const next = createDemoPanelSnapshot(snapshot.operationalDate, "fresh");
    commitManual(
      next,
      `Nuevo episodio creado para ${next.operationalDate} · ciclo iniciado.`,
    );
  }, [snapshot.operationalDate, commitManual]);

  const handleAdvanceStage = useCallback(() => {
    const next = advanceToNextStage(snapshot);
    if (next === snapshot) {
      notify("El ciclo completo ya está ejecutado. Puedes restablecer la demo.");
      return;
    }
    commitManual(next, "Etapa ejecutada y avanzada manualmente.");
  }, [snapshot, commitManual, notify]);

  const handleRunStage = useCallback(
    (stageId: string, stageTitle: string) => {
      const next = runStageNow(snapshot, stageId);
      if (next === snapshot) {
        notify(`La etapa «${stageTitle}» ya estaba completada.`);
        return;
      }
      commitManual(next, `«${stageTitle}» ejecutada manualmente.`);
    },
    [snapshot, commitManual, notify],
  );

  const handleToggleQa = useCallback(() => {
    const willBlock = snapshot.qaBlockedCount === 0;
    const next = setQaBlocked(snapshot, willBlock);
    commitManual(
      next,
      willBlock
        ? "Bloqueo de QA simulado · revisa el centro de alertas."
        : "Bloqueo de QA resuelto · maestro aprobado.",
    );
  }, [snapshot, commitManual]);

  const handleResetDemo = useCallback(() => {
    const next = createDemoPanelSnapshot(snapshot.operationalDate, "live");
    commitManual(next, "Datos de demostración restablecidos.");
  }, [snapshot.operationalDate, commitManual]);

  const refreshSnapshot = useCallback(async () => {
    // En modo demo el estado es el store local: solo animamos el indicador.
    if (demoMode) {
      setRefreshing(true);
      setTimeout(() => setRefreshing(false), 450);
      return;
    }
    if (!supabase) return;
    setRefreshing(true);
    try {
      const next = await fetchPanelSnapshot(supabase, snapshot.operationalDate);
      setLiveSnapshot(next);
      setNetworkError(null);
    } catch (err) {
      setNetworkError(
        err instanceof Error
          ? err.message
          : "Error de red al sincronizar el estado operativo con Supabase.",
      );
    } finally {
      setRefreshing(false);
    }
  }, [demoMode, supabase, snapshot.operationalDate]);

  const scheduleRefresh = useCallback(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      void refreshSnapshot();
    }, 350);
  }, [refreshSnapshot]);

  // Real-time subscriptions for nocturnal worker updates (03:00 - 08:00 CST)
  // En modo demo el estado es local y no debe sobrescribirse con Realtime.
  useEffect(() => {
    if (!supabase || demoMode) return;

    const watchedTables = [
      "episodes",
      "render_jobs",
      "qa_results",
      "script_segments",
      "episode_scripts",
      "episode_approvals",
      "publication_signatures",
      "distribution_jobs",
      "cost_ledger",
      "news_items",
      "operational_schedule",
      "operational_limits",
    ];

    const channel = supabase.channel(
      `panel-control-${snapshot.operationalDate}`,
    );

    for (const table of watchedTables) {
      channel.on(
        "postgres_changes",
        { event: "*", schema: "public", table },
        () => {
          scheduleRefresh();
        },
      );
    }

    channel.subscribe((status) => {
      if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
        setNetworkError(
          "La suscripción en tiempo real presentó una interrupción. Puedes actualizar manualmente mientras se reconecta.",
        );
      } else if (status === "SUBSCRIBED") {
        setNetworkError((prev) =>
          prev?.includes("suscripción en tiempo real") ? null : prev,
        );
      }
    });

    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
      void supabase.removeChannel(channel);
    };
  }, [supabase, snapshot.operationalDate, scheduleRefresh, demoMode]);

  // Keep time-based rules (e.g. >= 06:45 AM CST critical alert) evaluated automatically
  useEffect(() => {
    const interval = setInterval(() => setNowTick(new Date()), 30_000);
    return () => clearInterval(interval);
  }, []);

  const alerts = useMemo(
    () => buildPriorityAlerts(snapshot, nowTick),
    [snapshot, nowTick],
  );

  const ep = snapshot.episode;
  const sched = snapshot.schedule ?? DEFAULT_OPERATIONAL_SCHEDULE;
  const activeHash = snapshot.activeVersion?.versionHash ?? null;

  const handleCopyHash = async () => {
    if (!activeHash) return;
    try {
      await navigator.clipboard.writeText(activeHash);
      setCopiedHash(true);
      setTimeout(() => setCopiedHash(false), 1800);
    } catch {
      // Clipboard unavailable in insecure context
    }
  };

  // Contextual Hero CTA
  const contextualCta = useMemo(() => {
    if (!ep) {
      return {
        href: "/noticias",
        label: "Revisar pauta de noticias",
        tone: "border border-slate-700 bg-slate-800 text-slate-100 hover:bg-slate-700",
      };
    }

    if (snapshot.productionState === "QA bloqueado" || snapshot.qaBlockedCount > 0) {
      return {
        href: "/estudio",
        label: "Corregir bloqueos en Estudio",
        tone: "bg-rose-500 text-slate-950 hover:bg-rose-400",
      };
    }

    if (
      snapshot.productionState === "Ensamblado" &&
      !snapshot.approval.isSigned
    ) {
      return {
        href: "/aprobacion",
        label: "Revisar y firmar episodio",
        tone: "bg-amber-500 text-slate-950 hover:bg-amber-400",
      };
    }

    if (
      snapshot.publicationState === "Aprobado para publicar" ||
      snapshot.publicationState === "Publicado"
    ) {
      return {
        href: "/distribucion",
        label: "Ver distribución multicanal",
        tone: "bg-emerald-500 text-slate-950 hover:bg-emerald-400",
      };
    }

    return {
      href: "/estudio",
      label: "Monitorear en Estudio",
      tone: "border border-amber-500/40 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25",
    };
  }, [ep, snapshot]);

  const budgetPercent =
    snapshot.costs.budgetLimitUsd > 0
      ? Math.min(
          100,
          Math.round(
            (snapshot.costs.totalUsd / snapshot.costs.budgetLimitUsd) * 100,
          ),
        )
      : 0;

  const cycleComplete = isCycleComplete(snapshot);

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-xl font-extrabold tracking-tight text-[#132238] sm:text-2xl">
            Panel de Control
          </h1>
          <p className="mt-0.5 text-xs text-[#2D3748]">
            Supervisión en tiempo real del ciclo nocturno y aprobación diaria ·{" "}
            <span className="font-mono font-bold text-[#132238]">
              {snapshot.operationalDate}
            </span>
          </p>
        </div>

        <button
          type="button"
          onClick={() => void refreshSnapshot()}
          disabled={refreshing}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-800 bg-[#111622] px-3 py-2 text-xs font-semibold text-slate-200 transition hover:border-slate-700 hover:bg-slate-800/80 disabled:opacity-60"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${refreshing ? "animate-spin text-amber-400" : "text-slate-400"}`}
          />
          {refreshing ? "Sincronizando..." : "Actualizar"}
        </button>
      </div>

      {/* Controles manuales híbridos (IA + operador humano) */}
      <PanelManualControls
        demoMode={demoMode}
        hasEpisode={Boolean(ep)}
        cycleComplete={cycleComplete}
        qaBlocked={snapshot.qaBlockedCount > 0}
        onCrearEpisodio={handleCreateEpisode}
        onAvanzarEtapa={handleAdvanceStage}
        onToggleQa={handleToggleQa}
        onRestablecer={handleResetDemo}
      />

      {/* Network / Sync Error Banner */}
      {networkError && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-500/40 bg-rose-950/40 px-4 py-3 text-xs text-rose-200"
        >
          <div className="flex items-center gap-2.5">
            <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400" />
            <span>{networkError}</span>
          </div>
          <button
            type="button"
            onClick={() => void refreshSnapshot()}
            className="rounded-md border border-rose-500/40 bg-rose-500/20 px-2.5 py-1 font-semibold text-rose-100 hover:bg-rose-500/30"
          >
            Reintentar
          </button>
        </div>
      )}

      {/* 1. HERO CARD · EPISODIO DEL DÍA */}
      <section className="rounded-2xl border border-slate-800/90 bg-[#101623] p-5 shadow-xl sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-800/80 pb-5">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="inline-flex items-center gap-1.5 rounded-md bg-amber-500/15 px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider text-amber-300 ring-1 ring-amber-500/30">
                <Radio className="h-3 w-3" />
                Episodio del Día
              </span>
              {ep ? (
                <span className="rounded-md border border-slate-700/80 bg-slate-900 px-2 py-0.5 font-mono text-xs font-semibold text-slate-200">
                  v{ep.panel_revision} · {ep.episode_date}
                </span>
              ) : (
                <span className="rounded-md border border-slate-800 bg-slate-900/80 px-2 py-0.5 font-mono text-xs text-slate-400">
                  {snapshot.operationalDate}
                </span>
              )}
            </div>

            {ep ? (
              <div>
                <h2 className="text-lg font-bold text-slate-50 sm:text-xl">
                  {ep.title?.trim() || `Emisión diaria · ${ep.episode_date}`}
                </h2>
                <p className="mt-1 text-xs text-slate-400">
                  Última actualización:{" "}
                  <span className="font-mono text-slate-300">
                    {formatTimeCST(ep.updated_at) ?? "--:--"} CST
                  </span>
                </p>
              </div>
            ) : (
              <div>
                <h2 className="text-lg font-bold text-slate-100 sm:text-xl">
                  Próximo ciclo programado a las{" "}
                  {formatTime12hCST(sched.researchTime)} CST
                </h2>
                <p className="mt-1 text-xs text-slate-400">
                  Aún no inicia el episodio operativo para{" "}
                  <span className="font-mono text-slate-300">
                    {snapshot.operationalDate}
                  </span>
                  . El panel se actualizará automáticamente en cuanto el worker
                  nocturno cree el registro.
                </p>
              </div>
            )}

            {/* Strict Separation: Production State vs Publication State */}
            <div className="grid gap-2.5 pt-1 sm:grid-cols-2">
              <div className="rounded-xl border border-slate-800/90 bg-[#0b1019] px-3.5 py-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">
                  Estado de Producción
                </div>
                <div className="mt-1.5 flex items-center gap-2">
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-semibold ${PRODUCTION_BADGE[snapshot.productionState]}`}
                  >
                    {snapshot.productionState === "Ensamblado" ? (
                      <CheckCircle2 className="h-3.5 w-3.5" />
                    ) : snapshot.productionState === "QA bloqueado" ? (
                      <ShieldAlert className="h-3.5 w-3.5" />
                    ) : (
                      <Clock className="h-3.5 w-3.5" />
                    )}
                    {snapshot.productionState}
                  </span>
                </div>
              </div>

              <div className="rounded-xl border border-slate-800/90 bg-[#0b1019] px-3.5 py-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">
                  Estado de Publicación
                </div>
                <div className="mt-1.5 flex items-center gap-2">
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-semibold ${PUBLICATION_BADGE[snapshot.publicationState]}`}
                  >
                    {snapshot.publicationState === "Publicado" ||
                    snapshot.publicationState === "Aprobado para publicar" ? (
                      <ShieldCheck className="h-3.5 w-3.5" />
                    ) : (
                      <Lock className="h-3.5 w-3.5" />
                    )}
                    {snapshot.publicationState}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Contextual CTA */}
          <div className="flex flex-col items-start gap-2 sm:items-end">
            <Link
              href={contextualCta.href}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold shadow-sm transition active:scale-[0.99] ${contextualCta.tone}`}
            >
              <span>{contextualCta.label}</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
            {ep && (
              <Link
                href={`/episodes/${ep.id}`}
                className="inline-flex items-center gap-1.5 text-[11px] font-bold text-slate-300 underline decoration-slate-600 underline-offset-2 transition hover:text-amber-200"
              >
                <Film className="h-3.5 w-3.5" />
                Ver detalle del episodio
              </Link>
            )}
            <span className="text-xs text-slate-400">
              Corte de publicación:{" "}
              <strong className="font-mono text-slate-200">
                {sched.publishTime} CST
              </strong>
            </span>
          </div>
        </div>

        {/* Daily Progress Stepper */}
        <div className="mt-5">
          <div className="mb-3 flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-400">
              Progreso del Ciclo Diario ({sched.researchTime} →{" "}
              {sched.publishTime} CST)
            </span>
            {ep && (
              <span className="font-mono text-[11px] text-slate-500">
                Sincronizado {formatTimeCST(snapshot.fetchedAt) ?? "--:--"} CST
              </span>
            )}
          </div>

          <ol className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-6">
            {snapshot.stepper.map(
              (milestone: DailyStepperMilestone, index: number) => {
                const styles = stepStyles(milestone.status);
                const actualTime = formatTimeCST(milestone.completedAt);

                return (
                  <li
                    key={milestone.id}
                    className={`rounded-xl border p-3 transition ${styles.card}`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`inline-flex h-6 w-6 items-center justify-center rounded-full border font-mono text-[11px] font-bold ${styles.node}`}
                      >
                        {milestone.status === "completed" ? (
                          <Check className="h-3.5 w-3.5" />
                        ) : (
                          index + 1
                        )}
                      </span>
                      <span className="font-mono text-[11px] font-semibold text-slate-300">
                        {milestone.scheduledLabel}
                      </span>
                    </div>

                    <div className="mt-2.5 text-xs font-bold text-slate-100">
                      {milestone.title}
                    </div>
                    <div className="mt-0.5 line-clamp-2 text-[11px] text-slate-400">
                      {milestone.detail}
                    </div>

                    <div className="mt-2 flex items-center justify-between border-t border-slate-800/70 pt-1.5 text-[10px]">
                      <span className={`font-semibold ${styles.labelColor}`}>
                        {styles.label}
                      </span>
                      <span className="font-mono text-slate-500">
                        {actualTime ? `${actualTime} CST` : "—"}
                      </span>
                    </div>

                    {milestone.status !== "completed" && (
                      <button
                        type="button"
                        onClick={() =>
                          handleRunStage(milestone.id, milestone.title)
                        }
                        title={`Ejecutar «${milestone.title}» manualmente (completa las etapas previas si es necesario)`}
                        className="mt-2 inline-flex w-full items-center justify-center gap-1.5 rounded-md border border-amber-400/35 bg-amber-500/10 px-2 py-1.5 text-[10px] font-bold text-amber-200 transition hover:border-amber-400/60 hover:bg-amber-500/20 active:scale-[0.99]"
                      >
                        <Play className="h-3 w-3" />
                        Ejecutar paso ahora
                      </button>
                    )}
                  </li>
                );
              },
            )}
          </ol>
        </div>
      </section>

      {/* 2. GRID DE 4 MÉTRICAS REALES (KPI CARDS) */}
      <section
        aria-label="Métricas operativas del episodio"
        className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"
      >
        {/* KPI 1: Cápsulas listas */}
        <article className="rounded-2xl border border-slate-800/90 bg-[#101623] p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Cápsulas listas
            </span>
            <Film className="h-4 w-4 text-sky-400" />
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="font-mono text-2xl font-bold text-slate-50">
              {snapshot.capsulesReadyCount}/{snapshot.capsulesTotalCount}
            </span>
            <span className="text-xs text-slate-400">QA aprobado</span>
          </div>
          <p className="mt-2 text-xs text-slate-400">
            {snapshot.capsulesTotalCount === 0
              ? "Sin cápsulas generadas aún para hoy."
              : snapshot.capsulesReadyCount === snapshot.capsulesTotalCount
                ? "Todas las cápsulas superaron validación técnica."
                : `${snapshot.capsulesTotalCount - snapshot.capsulesReadyCount} cápsula(s) pendientes o en revisión.`}
          </p>
        </article>

        {/* KPI 2: Bloqueos QA */}
        <article className="rounded-2xl border border-slate-800/90 bg-[#101623] p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Bloqueos QA
            </span>
            <ShieldAlert
              className={`h-4 w-4 ${snapshot.qaBlockedCount > 0 ? "text-rose-400" : "text-emerald-400"}`}
            />
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span
              className={`font-mono text-2xl font-bold ${
                snapshot.qaBlockedCount > 0
                  ? "text-rose-300"
                  : "text-emerald-300"
              }`}
            >
              {snapshot.qaBlockedCount}
            </span>
            <span className="text-xs text-slate-400">
              {snapshot.qaBlockedCount === 1 ? "bloqueo activo" : "bloqueos activos"}
            </span>
          </div>
          <div className="mt-2 text-xs">
            {snapshot.qaBlockedCount > 0 ? (
              <Link
                href="/estudio"
                className="inline-flex items-center gap-1 font-medium text-rose-300 hover:text-rose-200"
              >
                Revisar hallazgos en Estudio
                <ArrowRight className="h-3 w-3" />
              </Link>
            ) : (
              <span className="text-slate-400">
                {snapshot.qa.id
                  ? "Maestro libre de bloqueos técnicos."
                  : "Esperando ejecución de QA automático."}
              </span>
            )}
          </div>
        </article>

        {/* KPI 3: Integridad SHA-256 */}
        <article className="rounded-2xl border border-slate-800/90 bg-[#101623] p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Integridad SHA-256
            </span>
            <ShieldCheck
              className={`h-4 w-4 ${
                snapshot.approval.isSigned && snapshot.approval.hashMatchesMaster
                  ? "text-emerald-400"
                  : "text-amber-400"
              }`}
            />
          </div>

          <div className="mt-3 flex items-center justify-between gap-2">
            <span
              className="truncate font-mono text-sm font-bold text-slate-100"
              title={activeHash ?? "Pendiente de ensamblado"}
            >
              {shortenSha256(activeHash)}
            </span>
            {activeHash && (
              <button
                type="button"
                onClick={() => void handleCopyHash()}
                className="inline-flex shrink-0 items-center gap-1 rounded-md border border-slate-700 bg-slate-800 px-2 py-1 text-[10px] font-semibold text-slate-200 hover:bg-slate-700"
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

          <div className="mt-2.5 flex items-center justify-between text-xs">
            {snapshot.approval.isSigned && snapshot.approval.hashMatchesMaster ? (
              <span className="font-medium text-emerald-300">
                Firmada · {snapshot.approval.signedByName ?? "Admin"}
              </span>
            ) : snapshot.approval.isSigned &&
              !snapshot.approval.hashMatchesMaster ? (
              <span className="font-medium text-rose-300">
                Firma desfasada respecto al maestro
              </span>
            ) : (
              <span className="text-amber-300">Sin firma criptográfica</span>
            )}
          </div>
        </article>

        {/* KPI 4: Gasto del episodio (USD) */}
        <article className="rounded-2xl border border-slate-800/90 bg-[#101623] p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Gasto del episodio
            </span>
            <DollarSign className="h-4 w-4 text-amber-400" />
          </div>

          <div className="mt-3 flex items-baseline justify-between gap-2">
            <span className="font-mono text-2xl font-bold text-slate-50">
              {formatUsd(snapshot.costs.totalUsd)}
            </span>
            <span className="font-mono text-[11px] text-slate-400">
              / {formatUsd(snapshot.costs.budgetLimitUsd)}
            </span>
          </div>

          <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
            <div
              className={`h-full rounded-full transition-all ${
                budgetPercent >= 90
                  ? "bg-rose-500"
                  : budgetPercent >= 70
                    ? "bg-amber-400"
                    : "bg-emerald-400"
              }`}
              style={{ width: `${budgetPercent}%` }}
            />
          </div>

          <div className="mt-2 flex flex-wrap gap-x-3 gap-y-0.5 font-mono text-[10px] text-slate-400">
            <span>Gemini {formatUsd(snapshot.costs.geminiUsd)}</span>
            <span>11Labs {formatUsd(snapshot.costs.elevenLabsUsd)}</span>
            <span>Render {formatUsd(snapshot.costs.renderUsd)}</span>
          </div>
        </article>
      </section>

      {/* 3. CENTRO DE ALERTAS PRIORITARIAS (DINÁMICO) */}
      <section className="rounded-2xl border border-slate-800/90 bg-[#101623] p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold uppercase tracking-wider text-slate-100">
              Centro de Alertas Prioritarias ({alerts.length})
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              Reglas activas en tiempo real sobre bloqueos QA, corte{" "}
              {sched.editorialCutoffTime}, umbral crítico{" "}
              {sched.criticalAlertTime} y firma {sched.publishTime} CST.
            </p>
          </div>
        </div>

        {alerts.length === 0 ? (
          <div className="flex items-center gap-3 rounded-xl border border-emerald-500/25 bg-emerald-500/5 px-4 py-4 text-xs text-emerald-200">
            <Sparkles className="h-4 w-4 shrink-0 text-emerald-400" />
            <div>
              <p className="font-semibold text-emerald-100">
                Sin alertas operativas activas
              </p>
              <p className="mt-0.5 text-emerald-200/80">
                {ep
                  ? "La producción y publicación del episodio de hoy operan dentro de los umbrales normales."
                  : `En espera del inicio del ciclo nocturno programado a las ${formatTime12hCST(sched.researchTime)} CST.`}
              </p>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            {alerts.map((alert) => {
              const style = ALERT_STYLES[alert.level];
              const Icon = style.Icon;
              return (
                <div
                  key={alert.id}
                  className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4 text-xs ${style.container}`}
                >
                  <div className="flex items-start gap-3">
                    <Icon className="mt-0.5 h-4 w-4 shrink-0 text-slate-100" />
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`rounded border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${style.badge}`}
                        >
                          {alert.level}
                        </span>
                        <span className="font-mono text-[11px] text-slate-400">
                          {alert.timestampLabel}
                        </span>
                        <span className="font-semibold text-slate-100">
                          {alert.title}
                        </span>
                      </div>
                      <p className="mt-1.5 text-slate-300">{alert.detail}</p>
                    </div>
                  </div>

                  <Link
                    href={alert.href}
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900/90 px-3 py-2 font-semibold text-slate-100 transition hover:border-slate-600 hover:bg-slate-800"
                  >
                    <span>{alert.ctaLabel}</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* 4. LÍNEA DE TIEMPO OPERATIVA */}
      <section className="rounded-2xl border border-slate-800/90 bg-[#101623] p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold uppercase tracking-wider text-slate-100">
              Línea de Tiempo Operativa
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              Bitácora cronológica real del episodio de hoy por servicio y hora
              de ejecución.
            </p>
          </div>
          <Link
            href="/estudio"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-300 hover:text-amber-200"
          >
            <Clapperboard className="h-3.5 w-3.5" />
            Abrir Estudio
          </Link>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-800 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                <th className="py-2.5 pr-4">Programada</th>
                <th className="py-2.5 pr-4">Finalización real</th>
                <th className="py-2.5 pr-4">Servicio</th>
                <th className="py-2.5 pr-4">Etapa y detalle</th>
                <th className="py-2.5 text-right">Estado</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {snapshot.timeline.map((row) => {
                const styles = stepStyles(row.status);
                return (
                  <tr
                    key={row.id}
                    className="transition hover:bg-slate-800/30"
                  >
                    <td className="whitespace-nowrap py-3 pr-4 font-mono text-slate-300">
                      {row.scheduledTime}
                    </td>
                    <td className="whitespace-nowrap py-3 pr-4 font-mono text-slate-400">
                      {row.actualTime ? `${row.actualTime} CST` : "—"}
                    </td>
                    <td className="whitespace-nowrap py-3 pr-4 font-semibold text-slate-200">
                      {row.service}
                    </td>
                    <td className="py-3 pr-4">
                      <div className="font-medium text-slate-100">
                        {row.stage}
                      </div>
                      <div className="mt-0.5 text-[11px] text-slate-400">
                        {row.detail}
                      </div>
                    </td>
                    <td className="whitespace-nowrap py-3 text-right">
                      <span
                        className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-semibold ${
                          row.status === "completed"
                            ? "border-emerald-500/35 bg-emerald-500/12 text-emerald-300"
                            : row.status === "active"
                              ? "border-amber-500/40 bg-amber-500/12 text-amber-200"
                              : row.status === "blocked"
                                ? "border-rose-500/45 bg-rose-500/15 text-rose-200"
                                : "border-slate-700/80 bg-slate-800/60 text-slate-400"
                        }`}
                      >
                        {styles.label}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Toast de confirmación de acciones manuales */}
      {flash && (
        <div
          role="status"
          className="fixed bottom-5 right-5 z-[70] flex max-w-sm items-start gap-2.5 rounded-xl border border-emerald-500/40 bg-[#0d1a17] px-4 py-3 text-xs font-semibold text-emerald-100 shadow-2xl shadow-black/40"
        >
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
          <span>{flash}</span>
        </div>
      )}
    </div>
  );
}
