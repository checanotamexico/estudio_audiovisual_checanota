"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  ExternalLink,
  Newspaper,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  X,
  XCircle,
} from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase";
import { formatTimeCST } from "@/lib/supabase/panel";
import {
  DEFAULT_OPERATIONAL_SCHEDULE,
  formatTime12hCST,
} from "@/lib/supabase/schedule";
import {
  MAX_ESCALETA_SEGMENTS,
  deriveCutoffState,
  fetchNoticiasSnapshot,
  formatMinutesCountdown,
  mutateNoticias,
  type NewsEditorialStatus,
  type NewsFilterTab,
  type NewsItemRecord,
  type NoticiasSnapshot,
} from "@/lib/supabase/noticias";
import { NewsManualModal } from "./NewsManualModal";
import {
  demoActions,
  getDemoState,
  useDemoNoticias,
} from "@/data/demo/demoStore";
import {
  applyNewsAction,
  createDemoNoticiasSnapshot,
  newsActionMessage,
  type DemoNewsAction,
  type ManualNewsFields,
} from "@/data/demo/noticiasDemo";

interface NoticiasBoardProps {
  initialSnapshot: NoticiasSnapshot;
  /** Supabase vacío/no disponible: todas las acciones operan en el store local. */
  demoMode?: boolean;
}

type NewsModalState =
  | { mode: "add" }
  | { mode: "edit"; item: NewsItemRecord }
  | null;

interface FeedbackBanner {
  tone: "success" | "error";
  text: string;
}

const STATUS_BADGE: Record<
  NewsEditorialStatus,
  { label: string; classes: string }
> = {
  proposed: {
    label: "Propuesta",
    classes: "border-slate-700 bg-slate-800/80 text-slate-300",
  },
  verified: {
    label: "Verificada",
    classes: "border-sky-500/40 bg-sky-500/15 text-sky-200",
  },
  selected: {
    label: "Seleccionada",
    classes: "border-emerald-500/45 bg-emerald-500/15 text-emerald-200",
  },
  rejected: {
    label: "Rechazada",
    classes: "border-rose-500/40 bg-rose-500/10 text-rose-300",
  },
};

export function NoticiasBoard({
  initialSnapshot,
  demoMode = false,
}: NoticiasBoardProps) {
  const router = useRouter();
  const [snapshot, setSnapshot] = useState<NoticiasSnapshot>(initialSnapshot);
  const [selectedDate, setSelectedDate] = useState<string>(
    initialSnapshot.operationalDate,
  );
  const [activeTab, setActiveTab] = useState<NewsFilterTab>("all");
  const [onlyTragic, setOnlyTragic] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [feedback, setFeedback] = useState<FeedbackBanner | null>(null);
  const [nowTick, setNowTick] = useState<Date>(() => new Date());
  const [modalState, setModalState] = useState<NewsModalState>(null);

  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const feedbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Hidratación desde el store demo (localStorage) tras el primer render.
  const storedNoticias = useDemoNoticias(initialSnapshot.operationalDate);
  const [hydratedDate, setHydratedDate] = useState<string | null>(null);
  if (
    demoMode &&
    storedNoticias &&
    hydratedDate !== storedNoticias.operationalDate
  ) {
    setHydratedDate(storedNoticias.operationalDate);
    setSnapshot(storedNoticias);
    setSelectedDate(storedNoticias.operationalDate);
  }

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
    feedbackTimerRef.current = setTimeout(() => {
      setFeedback(null);
    }, 5000);
  }, []);

  const loadForDate = useCallback(
    async (dateStr: string) => {
      // Modo demo: la fecha se resuelve con el store local (o una semilla nueva).
      if (demoMode) {
        setRefreshing(true);
        const existing = getDemoState().noticiasByDate[dateStr];
        const next = existing ?? createDemoNoticiasSnapshot(dateStr);
        if (!existing) demoActions.saveNoticias(dateStr, next);
        setSnapshot(next);
        setRefreshing(false);
        return;
      }
      if (!supabase) return;
      setRefreshing(true);
      try {
        const next = await fetchNoticiasSnapshot(supabase, dateStr);
        setSnapshot(next);
      } catch (err) {
        showFeedback(
          "error",
          err instanceof Error
            ? err.message
            : "Error al sincronizar la bandeja editorial.",
        );
      } finally {
        setRefreshing(false);
      }
    },
    [supabase, showFeedback, demoMode],
  );

  const scheduleRefresh = useCallback(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      void loadForDate(selectedDate);
    }, 300);
  }, [loadForDate, selectedDate]);

  // Realtime subscription to news_items and episodes (desactivada en demo).
  useEffect(() => {
    if (!supabase || demoMode) return;

    const channel = supabase
      .channel(`noticias-board-${selectedDate}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "news_items" },
        () => {
          scheduleRefresh();
        },
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "episodes" },
        () => {
          scheduleRefresh();
        },
      )
      .subscribe();

    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
      void supabase.removeChannel(channel);
    };
  }, [supabase, selectedDate, scheduleRefresh, demoMode]);

  // Update CST countdown clock every 30s
  useEffect(() => {
    const timer = setInterval(() => setNowTick(new Date()), 30_000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    return () => {
      if (feedbackTimerRef.current) clearTimeout(feedbackTimerRef.current);
    };
  }, []);

  const handleDateChange = (nextDate: string) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(nextDate)) return;
    setSelectedDate(nextDate);
    setRejectingId(null);
    setRejectReason("");
    router.replace(`/noticias?date=${nextDate}`, { scroll: false });
    void loadForDate(nextDate);
  };

  const cutoffLabel = formatTime12hCST(
    snapshot.editorialCutoffTime ||
      DEFAULT_OPERATIONAL_SCHEDULE.editorialCutoffTime,
  );

  const cutoffState = useMemo(
    () =>
      deriveCutoffState(
        snapshot.episode,
        snapshot.operationalDate,
        nowTick,
        snapshot.editorialCutoffTime,
      ),
    [
      snapshot.episode,
      snapshot.operationalDate,
      nowTick,
      snapshot.editorialCutoffTime,
    ],
  );

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return snapshot.items.filter((item) => {
      if (activeTab !== "all" && item.editorialStatus !== activeTab) {
        return false;
      }
      if (onlyTragic && !item.isTragic) {
        return false;
      }
      if (!q) return true;
      return (
        item.headline.toLowerCase().includes(q) ||
        (item.summary?.toLowerCase().includes(q) ?? false) ||
        item.sourceName.toLowerCase().includes(q)
      );
    });
  }, [snapshot.items, activeTab, onlyTragic, searchQuery]);

  const runAction = useCallback(
    async (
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
          err instanceof Error ? err.message : "No se pudo aplicar el cambio.",
        );
      } finally {
        setBusyKey(null);
      }
    },
    [showFeedback, loadForDate, selectedDate],
  );

  const persistDemoSnapshot = useCallback((next: NoticiasSnapshot) => {
    setSnapshot(next);
    demoActions.saveNoticias(next.operationalDate, next);
  }, []);

  /**
   * Punto único para acciones editoriales de las tarjetas.
   * Demo: reducer local + localStorage. Conectado: endpoint /api/noticias.
   */
  const handleNewsAction = useCallback(
    async (key: string, action: DemoNewsAction) => {
      if (demoMode) {
        setBusyKey(key);
        await new Promise((resolve) => setTimeout(resolve, 160));
        const next = applyNewsAction(snapshot, action);
        persistDemoSnapshot(next);
        setBusyKey(null);
        showFeedback("success", newsActionMessage(action.action));
        return;
      }

      const episodeId = snapshot.episode?.id;
      if (!episodeId) return;

      await runAction(key, () => {
        switch (action.action) {
          case "select":
            return mutateNoticias({
              action: "select",
              episodeId,
              newsId: action.newsId,
            });
          case "unselect":
            return mutateNoticias({
              action: "unselect",
              episodeId,
              newsId: action.newsId,
            });
          case "reject":
            return mutateNoticias({
              action: "reject",
              episodeId,
              newsId: action.newsId,
              reason: action.reason,
            });
          case "reorder":
            return mutateNoticias({
              action: "reorder",
              episodeId,
              newsId: action.newsId,
              direction: action.direction,
            });
          case "toggle_tragic":
            return mutateNoticias({
              action: "toggle_tragic",
              episodeId,
              newsId: action.newsId,
              isTragic: action.isTragic,
            });
          case "confirm_selection":
            return mutateNoticias({
              action: "confirm_selection",
              episodeId,
            });
          default:
            return Promise.resolve({
              ok: true,
              message: "Cambio manual aplicado solo en esta vista.",
            });
        }
      });
    },
    [
      demoMode,
      snapshot,
      persistDemoSnapshot,
      showFeedback,
      runAction,
    ],
  );

  const handleModalSubmit = useCallback(
    (fields: ManualNewsFields) => {
      if (modalState?.mode === "edit") {
        void handleNewsAction(`edit:${modalState.item.id}`, {
          action: "update_manual",
          newsId: modalState.item.id,
          fields,
        });
      } else {
        void handleNewsAction("add-manual", {
          action: "add_manual",
          fields,
        });
      }
      setModalState(null);
    },
    [modalState, handleNewsAction],
  );

  const ep = snapshot.episode;
  const isPublished = ep?.status === "published";

  const quotaTone =
    snapshot.selectedCount > MAX_ESCALETA_SEGMENTS
      ? "border-rose-500/50 bg-rose-500/15 text-rose-200"
      : snapshot.selectedCount === MAX_ESCALETA_SEGMENTS
        ? "border-emerald-500/45 bg-emerald-500/15 text-emerald-200"
        : "border-amber-500/45 bg-amber-500/12 text-amber-200";

  const filterTabs: { id: NewsFilterTab; label: string; count: number }[] = [
    { id: "all", label: "Todas", count: snapshot.countsByStatus.all },
    {
      id: "proposed",
      label: "Pendientes / Propuestas",
      count: snapshot.countsByStatus.proposed,
    },
    {
      id: "verified",
      label: "Verificadas",
      count: snapshot.countsByStatus.verified,
    },
    {
      id: "selected",
      label: "Seleccionadas",
      count: snapshot.countsByStatus.selected,
    },
    {
      id: "rejected",
      label: "Rechazadas",
      count: snapshot.countsByStatus.rejected,
    },
  ];

  return (
    <div className="space-y-6">
      {/* 1. ENCABEZADO OPERATIVO Y ESTADO DEL CORTE (04:30 AM CST) */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-100 sm:text-2xl">
            Bandeja Editorial · Noticias del Día
          </h1>
          <p className="mt-0.5 text-xs text-slate-400">
            Evaluación de fuentes primarias, tono editorial y conformación de la
            escaleta de 5 segmentos.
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
            className="inline-flex items-center gap-2 rounded-lg border border-slate-800 bg-[#101623] px-3 py-2 text-xs font-semibold text-slate-200 transition hover:border-slate-700 hover:bg-slate-800/80 disabled:opacity-60"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${refreshing ? "animate-spin text-amber-400" : "text-slate-400"}`}
            />
            {refreshing ? "Sincronizando..." : "Actualizar"}
          </button>

          {demoMode && (
            <button
              type="button"
              onClick={() => setModalState({ mode: "add" })}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#FF6B2B] px-3.5 py-2 text-xs font-extrabold text-[#132238] shadow-md shadow-[#FF6B2B]/20 transition hover:bg-[#ff7d44] active:scale-[0.98]"
            >
              <Plus className="h-4 w-4" strokeWidth={2.75} />
              Agregar Noticia Manual
            </button>
          )}
        </div>
      </div>

      {demoMode && (
        <div className="-mt-3 flex items-center gap-2 text-[11px] font-semibold text-emerald-300/90">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
          Modo demo: agrega, edita, descarta y selecciona notas; los cambios se
          guardan en este navegador y alimentan a Guiones.
        </div>
      )}

      {/* Inline Toast / Save Notification */}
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
            className="rounded p-0.5 text-slate-300 hover:bg-slate-800/60"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Cutoff 04:30 AM CST Status + 5-Segment Quota Card */}
      <section className="rounded-2xl border border-slate-800/90 bg-[#101623] p-5 shadow-lg">
        <div className="flex flex-wrap items-center justify-between gap-4">
          {/* Cutoff Status Indicator */}
          <div className="min-w-0 flex-1 space-y-1.5">
            {cutoffState.kind === "confirmed" && (
              <>
                <div className="inline-flex items-center gap-2 rounded-lg border border-emerald-500/45 bg-emerald-500/15 px-3 py-1 text-xs font-semibold text-emerald-200">
                  <ShieldCheck className="h-4 w-4 text-emerald-400" />
                  <span>
                    Selección editorial confirmada por {cutoffState.adminName}
                  </span>
                </div>
                <p className="text-xs text-slate-400">
                  {cutoffState.selectedAt
                    ? `Confirmada a las ${formatTimeCST(cutoffState.selectedAt)} CST.`
                    : "La pauta editorial quedó aprobada para la generación de guion."}
                </p>
              </>
            )}

            {cutoffState.kind === "auto_cutoff" && (
              <>
                <div className="inline-flex items-center gap-2 rounded-lg border border-orange-500/45 bg-orange-500/15 px-3 py-1 text-xs font-semibold text-orange-200">
                  <AlertTriangle className="h-4 w-4 text-orange-400" />
                  <span>
                    Corte automático ejecutado · Verifica las notas
                    auto-seleccionadas para levantar la retención editorial
                  </span>
                </div>
                <p className="text-xs text-slate-400">
                  {cutoffState.reason ||
                    `Al no registrarse selección manual antes de las ${cutoffLabel} CST, el episodio avanzó con retención editorial preventiva.`}
                </p>
              </>
            )}

            {cutoffState.kind === "open_window" && (
              <>
                <div className="inline-flex items-center gap-2 rounded-lg border border-amber-500/40 bg-amber-500/12 px-3 py-1 text-xs font-semibold text-amber-200">
                  <Clock className="h-4 w-4 text-amber-400" />
                  <span>
                    Ventana de selección editorial abierta hasta las{" "}
                    {cutoffLabel}
                  </span>
                  <span className="rounded bg-amber-500/20 px-1.5 py-0.5 font-mono text-[11px] text-amber-100">
                    {formatMinutesCountdown(cutoffState.minutesRemaining)}{" "}
                    restantes
                  </span>
                </div>
                <p className="text-xs text-slate-400">
                  Selecciona hasta {MAX_ESCALETA_SEGMENTS} notas verificadas y
                  confirma antes del corte para evitar retención automática.
                </p>
              </>
            )}

            {cutoffState.kind === "past_window_pending" && (
              <>
                <div className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-800/80 px-3 py-1 text-xs font-semibold text-slate-200">
                  <Clock className="h-4 w-4 text-slate-400" />
                  <span>
                    Corte de las {cutoffLabel} superado · Selección pendiente de
                    confirmación humana
                  </span>
                </div>
                <p className="text-xs text-slate-400">
                  Revisa la escaleta y confirma manualmente para registrar la
                  aprobación editorial en el expediente.
                </p>
              </>
            )}
          </div>

          {/* Editorial Quota Counter + Confirm CTA */}
          <div className="flex flex-wrap items-center gap-3">
            <div className={`rounded-xl border px-3.5 py-2 ${quotaTone}`}>
              <div className="text-[10px] font-semibold uppercase tracking-wider opacity-80">
                Cupo de escaleta
              </div>
              <div className="mt-0.5 flex items-baseline gap-1.5">
                <span className="font-mono text-base font-bold">
                  {snapshot.selectedCount} de {MAX_ESCALETA_SEGMENTS}
                </span>
                <span className="text-[11px]">segmentos seleccionados</span>
              </div>
            </div>

            {ep && (
              <button
                type="button"
                disabled={
                  isPublished ||
                  snapshot.selectedCount === 0 ||
                  snapshot.selectedCount > MAX_ESCALETA_SEGMENTS ||
                  busyKey !== null
                }
                onClick={() =>
                  void handleNewsAction("confirm-selection", {
                    action: "confirm_selection",
                  })
                }
                className="inline-flex items-center gap-2 rounded-xl bg-amber-500 px-4 py-2.5 text-xs font-bold text-slate-950 shadow-sm transition hover:bg-amber-400 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Check className="h-4 w-4" />
                {busyKey === "confirm-selection"
                  ? "Confirmando..."
                  : ep.editorialHold
                    ? "Confirmar y levantar retención"
                    : "Confirmar selección editorial"}
              </button>
            )}
          </div>
        </div>

        {/* Visual Quota Warning if incomplete or exceeded */}
        {ep && snapshot.selectedCount !== MAX_ESCALETA_SEGMENTS && (
          <div className="mt-3.5 flex items-center gap-2 border-t border-slate-800/80 pt-3 text-[11px] text-slate-400">
            <AlertTriangle
              className={`h-3.5 w-3.5 shrink-0 ${
                snapshot.selectedCount > MAX_ESCALETA_SEGMENTS
                  ? "text-rose-400"
                  : "text-amber-400"
              }`}
            />
            {snapshot.selectedCount > MAX_ESCALETA_SEGMENTS ? (
              <span className="text-rose-300">
                Se excedió el límite de {MAX_ESCALETA_SEGMENTS} segmentos.
                Retira {snapshot.selectedCount - MAX_ESCALETA_SEGMENTS} nota(s)
                de la escaleta antes de confirmar.
              </span>
            ) : (
              <span>
                Faltan{" "}
                <strong className="font-mono text-amber-300">
                  {MAX_ESCALETA_SEGMENTS - snapshot.selectedCount}
                </strong>{" "}
                nota(s) para completar la escaleta estándar de{" "}
                {MAX_ESCALETA_SEGMENTS} segmentos.
              </span>
            )}
          </div>
        )}
      </section>

      {/* 2. BARRA DE FILTROS Y BÚSQUEDA */}
      <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-800/90 bg-[#101623] p-3.5">
        <div
          role="tablist"
          aria-label="Filtrar por estado editorial"
          className="flex flex-wrap items-center gap-1.5"
        >
          {filterTabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                role="tab"
                type="button"
                aria-selected={active}
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                  active
                    ? "border-amber-500/40 bg-amber-500/15 text-amber-200"
                    : "border-transparent bg-slate-900/60 text-slate-400 hover:border-slate-700 hover:text-slate-200"
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`rounded px-1.5 py-0.5 font-mono text-[10px] ${
                    active
                      ? "bg-amber-500/25 text-amber-100"
                      : "bg-slate-800 text-slate-400"
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setOnlyTragic((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
              onlyTragic
                ? "border-rose-500/50 bg-rose-500/15 text-rose-200"
                : "border-slate-800 bg-slate-900/80 text-slate-400 hover:border-slate-700 hover:text-slate-200"
            }`}
          >
            <ShieldAlert className="h-3.5 w-3.5" />
            <span>Sensibles / Trágicas</span>
            <span className="rounded bg-slate-800/90 px-1.5 py-0.5 font-mono text-[10px]">
              {snapshot.tragicCount}
            </span>
          </button>

          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar titular o fuente..."
              className="w-56 rounded-lg border border-slate-800 bg-[#0a0f18] py-1.5 pl-8 pr-3 text-xs text-slate-100 placeholder:text-slate-500 focus:border-amber-500/60 focus:outline-none"
            />
          </div>
        </div>
      </section>

      {/* 3. LISTADO DE NOTICIAS (ALTA DENSIDAD ESCANEABLE) */}
      {!ep ? (
        <section className="rounded-2xl border border-slate-800/90 bg-[#101623] p-10 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-slate-800/80 text-slate-400">
            <Newspaper className="h-6 w-6" />
          </div>
          <h2 className="mt-4 text-sm font-bold text-slate-100">
            Sin episodio registrado para {selectedDate}
          </h2>
          <p className="mx-auto mt-1.5 max-w-md text-xs text-slate-400">
            El worker nocturno inicia la recolección automática de noticias a
            las 03:00 AM CST. Cuando las propuestas ingresen a Supabase,
            aparecerán aquí automáticamente en tiempo real.
          </p>
        </section>
      ) : filteredItems.length === 0 ? (
        <section className="rounded-2xl border border-slate-800/90 bg-[#101623] p-10 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-slate-800/80 text-slate-400">
            <Newspaper className="h-6 w-6" />
          </div>
          <h2 className="mt-4 text-sm font-bold text-slate-100">
            {snapshot.items.length === 0
              ? "Aún no hay noticias recolectadas para este episodio"
              : "Ninguna noticia coincide con los filtros activos"}
          </h2>
          <p className="mx-auto mt-1.5 max-w-md text-xs text-slate-400">
            {snapshot.items.length === 0
              ? "Las propuestas del worker de investigación aparecerán en esta bandeja automáticamente."
              : "Limpia la búsqueda o cambia la pestaña de estado para ver todas las notas del día."}
          </p>
          {snapshot.items.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setActiveTab("all");
                setOnlyTragic(false);
                setSearchQuery("");
              }}
              className="mt-4 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-700"
            >
              Restablecer filtros
            </button>
          )}
        </section>
      ) : (
        <div className="space-y-3">
          {filteredItems.map((item: NewsItemRecord) => {
            const statusStyle = STATUS_BADGE[item.editorialStatus];
            const isSelected = item.editorialStatus === "selected";
            const isRejected = item.editorialStatus === "rejected";
            const isRowBusy = busyKey?.startsWith(item.id) ?? false;
            const isRejectBoxOpen = rejectingId === item.id;
            const capturedTime = formatTimeCST(item.collectedAt);

            return (
              <article
                key={item.id}
                className={`rounded-2xl border p-4 transition sm:p-5 ${
                  isSelected
                    ? "border-emerald-500/35 bg-[#101926]"
                    : item.isTragic
                      ? "border-rose-500/35 bg-[#16121d]"
                      : "border-slate-800/90 bg-[#101623]"
                }`}
              >
                <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                  {/* Left: Segment Order + Headline + Executive Summary + Source */}
                  <div className="min-w-0 flex-1 space-y-2.5">
                    <div className="flex flex-wrap items-center gap-2">
                      {isSelected && item.segmentOrder !== null && (
                        <span className="inline-flex items-center gap-1 rounded-md bg-emerald-500/20 px-2 py-0.5 font-mono text-[11px] font-bold text-emerald-200 ring-1 ring-emerald-500/40">
                          Segmento {item.segmentOrder}
                        </span>
                      )}

                      <span
                        className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-semibold ${statusStyle.classes}`}
                      >
                        {statusStyle.label}
                      </span>

                      {item.rawMetadata?.manual === true && (
                        <span className="inline-flex items-center gap-1 rounded-md border border-[#FF6B2B]/45 bg-[#FF6B2B]/12 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[#FF8A50]">
                          <Pencil className="h-2.5 w-2.5" />
                          Manual
                        </span>
                      )}

                      {/* Reliability / Verification Indicator */}
                      <span className="inline-flex items-center gap-1 rounded-md border border-slate-700/80 bg-slate-900/90 px-2 py-0.5 text-[11px] text-slate-300">
                        <ShieldCheck className="h-3 w-3 text-sky-400" />
                        <span>Confiabilidad: {item.reliabilityLabel}</span>
                        {item.reliabilityScore !== null && (
                          <span className="font-mono text-sky-300">
                            ({item.reliabilityScore})
                          </span>
                        )}
                      </span>

                      {/* Tragic / Sensitive Tone Badge */}
                      {item.isTragic && (
                        <span className="inline-flex items-center gap-1 rounded-md border border-rose-500/50 bg-rose-500/15 px-2.5 py-0.5 text-[11px] font-bold text-rose-200">
                          <ShieldAlert className="h-3.5 w-3.5 text-rose-400" />
                          Nota sensible · Tono sobrio obligatorio
                        </span>
                      )}

                      {item.autoSelectedAt0430 && (
                        <span className="rounded-md border border-orange-500/40 bg-orange-500/10 px-2 py-0.5 text-[10px] font-semibold text-orange-200">
                          Auto-seleccionada 04:30
                        </span>
                      )}
                    </div>

                    <h2 className="text-sm font-bold leading-snug text-slate-50 sm:text-base">
                      {item.headline}
                    </h2>

                    {item.summary && (
                      <p className="text-xs leading-relaxed text-slate-300">
                        {item.summary}
                      </p>
                    )}

                    {/* Always-visible Primary Source + External Verifiable Link + Capture Time */}
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-1 text-[11px] text-slate-400">
                      <a
                        href={item.sourceUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 font-semibold text-amber-300 underline decoration-amber-400/40 underline-offset-2 hover:text-amber-200"
                      >
                        <span>Fuente: {item.sourceName}</span>
                        <ExternalLink className="h-3 w-3" />
                      </a>

                      <span className="font-mono text-slate-500">
                        Capturada {capturedTime ? `${capturedTime} CST` : "—"}
                      </span>

                      {item.region && (
                        <span className="rounded bg-slate-800/80 px-1.5 py-0.5 text-[10px] uppercase tracking-wide text-slate-300">
                          {item.region}
                        </span>
                      )}

                      {item.independentSourcesCount > 0 && (
                        <span className="text-slate-400">
                          +{item.independentSourcesCount} fuente(s) cruzada(s)
                        </span>
                      )}
                    </div>

                    {isRejected && item.rejectionReason && (
                      <div className="rounded-lg border border-rose-500/30 bg-rose-950/30 px-3 py-1.5 text-[11px] text-rose-200">
                        <strong>Motivo de rechazo:</strong>{" "}
                        {item.rejectionReason}
                      </div>
                    )}
                  </div>

                  {/* Right: Escaleta Reorder Controls + Row Actions */}
                  <div className="flex shrink-0 flex-col items-stretch gap-2 sm:flex-row sm:items-center lg:flex-col lg:items-end">
                    {/* Priority Up/Down for Selected Items */}
                    {isSelected && (
                      <div className="inline-flex items-center gap-1 rounded-lg border border-slate-800 bg-[#0b1019] p-1">
                        <button
                          type="button"
                          title="Subir prioridad en escaleta"
                          disabled={
                            isPublished ||
                            isRowBusy ||
                            (item.segmentOrder ?? 1) <= 1
                          }
                          onClick={() =>
                            void handleNewsAction(`${item.id}:up`, {
                              action: "reorder",
                              newsId: item.id,
                              direction: "up",
                            })
                          }
                          className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold text-slate-200 hover:bg-slate-800 disabled:opacity-35"
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                          Subir
                        </button>
                        <button
                          type="button"
                          title="Bajar prioridad en escaleta"
                          disabled={
                            isPublished ||
                            isRowBusy ||
                            (item.segmentOrder ?? snapshot.selectedCount) >=
                              snapshot.selectedCount
                          }
                          onClick={() =>
                            void handleNewsAction(`${item.id}:down`, {
                              action: "reorder",
                              newsId: item.id,
                              direction: "down",
                            })
                          }
                          className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold text-slate-200 hover:bg-slate-800 disabled:opacity-35"
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                          Bajar
                        </button>
                      </div>
                    )}

                    {/* Primary Row Buttons */}
                    <div className="flex flex-wrap items-center gap-2">
                      {isSelected ? (
                        <button
                          type="button"
                          disabled={isPublished || isRowBusy}
                          onClick={() =>
                            void handleNewsAction(`${item.id}:unselect`, {
                              action: "unselect",
                              newsId: item.id,
                            })
                          }
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/90 px-3 py-1.5 text-xs font-semibold text-slate-200 transition hover:bg-slate-700 disabled:opacity-50"
                        >
                          <X className="h-3.5 w-3.5" />
                          Quitar de escaleta
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={
                            isPublished ||
                            isRowBusy ||
                            snapshot.selectedCount >= MAX_ESCALETA_SEGMENTS
                          }
                          onClick={() =>
                            void handleNewsAction(`${item.id}:select`, {
                              action: "select",
                              newsId: item.id,
                            })
                          }
                          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-bold text-slate-950 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-45"
                        >
                          <Check className="h-3.5 w-3.5" />
                          Seleccionar
                        </button>
                      )}

                      {demoMode && (
                        <button
                          type="button"
                          disabled={isPublished || isRowBusy}
                          onClick={() =>
                            setModalState({ mode: "edit", item })
                          }
                          className="inline-flex items-center gap-1.5 rounded-lg border border-sky-500/35 bg-sky-500/10 px-3 py-1.5 text-xs font-semibold text-sky-200 transition hover:bg-sky-500/20 disabled:opacity-50"
                          title="Editar esta noticia"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          Editar
                        </button>
                      )}

                      {!isRejected && (
                        <button
                          type="button"
                          disabled={isPublished || isRowBusy}
                          onClick={() => {
                            if (isRejectBoxOpen) {
                              setRejectingId(null);
                              setRejectReason("");
                            } else {
                              setRejectingId(item.id);
                              setRejectReason("");
                            }
                          }}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/35 bg-rose-500/10 px-3 py-1.5 text-xs font-semibold text-rose-200 transition hover:bg-rose-500/20 disabled:opacity-50"
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          Descartar
                        </button>
                      )}

                      <button
                        type="button"
                        disabled={isPublished || isRowBusy}
                        onClick={() =>
                          void handleNewsAction(`${item.id}:tragic`, {
                            action: "toggle_tragic",
                            newsId: item.id,
                            isTragic: !item.isTragic,
                          })
                        }
                        title={
                          item.isTragic
                            ? "Quitar marca de tono sobrio obligatorio"
                            : "Marcar como nota sensible (tono sobrio obligatorio)"
                        }
                        className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition disabled:opacity-50 ${
                          item.isTragic
                            ? "border-rose-500/50 bg-rose-500/20 text-rose-100 hover:bg-rose-500/30"
                            : "border-slate-800 bg-slate-900 text-slate-400 hover:border-slate-700 hover:text-slate-200"
                        }`}
                      >
                        <ShieldAlert className="h-3.5 w-3.5" />
                        {item.isTragic ? "Sensible" : "Marcar sensible"}
                      </button>
                    </div>
                  </div>
                </div>

                {/* Inline Optional Rejection Reason Box */}
                {isRejectBoxOpen && (
                  <div className="mt-3.5 flex flex-wrap items-center gap-2 border-t border-slate-800/80 pt-3">
                    <input
                      type="text"
                      value={rejectReason}
                      onChange={(e) => setRejectReason(e.target.value)}
                      placeholder="Motivo breve de rechazo (opcional)..."
                      className="min-w-[240px] flex-1 rounded-lg border border-slate-700 bg-[#0a0f18] px-3 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:border-rose-500/60 focus:outline-none"
                    />
                    <button
                      type="button"
                      disabled={isRowBusy}
                      onClick={() => {
                        const reasonText = rejectReason.trim();
                        setRejectingId(null);
                        setRejectReason("");
                        void handleNewsAction(`${item.id}:reject`, {
                          action: "reject",
                          newsId: item.id,
                          reason: reasonText || undefined,
                        });
                      }}
                      className="rounded-lg bg-rose-500 px-3 py-1.5 text-xs font-bold text-slate-950 hover:bg-rose-400 disabled:opacity-50"
                    >
                      Confirmar rechazo
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setRejectingId(null);
                        setRejectReason("");
                      }}
                      className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-300 hover:bg-slate-800"
                    >
                      Cancelar
                    </button>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {modalState && (
        <NewsManualModal
          key={modalState.mode === "edit" ? modalState.item.id : "new-manual"}
          initial={modalState.mode === "edit" ? modalState.item : null}
          onClose={() => setModalState(null)}
          onSubmit={handleModalSubmit}
        />
      )}
    </div>
  );
}
