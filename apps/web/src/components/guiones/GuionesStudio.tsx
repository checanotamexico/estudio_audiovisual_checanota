"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Bot,
  Calendar,
  CheckCircle2,
  Clapperboard,
  Clock,
  ExternalLink,
  FileText,
  History,
  Lock,
  Mic,
  RefreshCw,
  RotateCcw,
  Save,
  Send,
  ShieldAlert,
  Sparkles,
  User,
  Video,
  X,
} from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase";
import { formatTimeCST } from "@/lib/supabase/panel";
import {
  ALLOWED_TONES,
  TARGET_DURATION_SECONDS,
  countWords,
  estimateSpeechSeconds,
  fetchGuionesSnapshot,
  formatDurationMMSS,
  mutateGuiones,
  type CapsuleSlotKey,
  type EditableCapsule,
  type GuionesSnapshot,
  type ScriptVersionSummary,
  type SegmentTone,
} from "@/lib/supabase/guiones";
import { demoActions, getDemoState, useDemoGuion } from "@/data/demo/demoStore";
import {
  approveAndSendToStudio,
  createEmptyGuionDoc,
  createInitialGuionDoc,
  generateAiDraft,
  restoreVersion,
  saveHumanVersion,
  type GuionDemoDocument,
} from "@/data/demo/guionesDemo";
import {
  createDemoNoticiasSnapshot,
  getSelectedNews,
} from "@/data/demo/noticiasDemo";

interface GuionesStudioProps {
  initialSnapshot: GuionesSnapshot;
  /** Supabase vacío/no disponible: el guion opera en el store local. */
  demoMode?: boolean;
}

interface FeedbackState {
  tone: "success" | "error" | "info";
  text: string;
}

export function GuionesStudio({
  initialSnapshot,
  demoMode = false,
}: GuionesStudioProps) {
  const router = useRouter();
  const [snapshot, setSnapshot] = useState<GuionesSnapshot>(initialSnapshot);
  const [selectedDate, setSelectedDate] = useState<string>(
    initialSnapshot.operationalDate,
  );
  const [viewedVersion, setViewedVersion] = useState<number | null>(
    initialSnapshot.viewedVersion,
  );
  const [draftCapsules, setDraftCapsules] = useState<EditableCapsule[]>(
    initialSnapshot.capsules,
  );
  const [activeSlot, setActiveSlot] = useState<CapsuleSlotKey>(
    initialSnapshot.capsules[1]?.slotKey ??
      initialSnapshot.capsules[0]?.slotKey ??
      "intro",
  );
  const [isDirty, setIsDirty] = useState(false);
  const [changeReason, setChangeReason] = useState("");
  const [historyOpen, setHistoryOpen] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [remoteUpdatePending, setRemoteUpdatePending] = useState(false);
  const [feedback, setFeedback] = useState<FeedbackState | null>(null);
  const [demoApproved, setDemoApproved] = useState(false);

  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const feedbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isDirtyRef = useRef(isDirty);

  // Store demo (localStorage): documento completo del guion por fecha.
  const storedGuion = useDemoGuion(initialSnapshot.operationalDate);
  const [versionCapsulesMap, setVersionCapsulesMap] = useState<
    Record<number, EditableCapsule[]>
  >(() => ({
    [initialSnapshot.viewedVersion ?? 1]: initialSnapshot.capsules,
  }));
  const [guionHydrated, setGuionHydrated] = useState(false);
  if (demoMode && storedGuion && !guionHydrated) {
    setGuionHydrated(true);
    setVersionCapsulesMap(storedGuion.versionCapsules);
    setSnapshot(storedGuion.snapshot);
    setDraftCapsules(storedGuion.capsules);
    setViewedVersion(storedGuion.viewedVersion);
    setDemoApproved(storedGuion.approved);
  }

  useEffect(() => {
    isDirtyRef.current = isDirty;
  }, [isDirty]);

  /** Aplica un documento demo al estado del componente y lo persiste. */
  const applyDemoDoc = useCallback((doc: GuionDemoDocument) => {
    setVersionCapsulesMap(doc.versionCapsules);
    setSnapshot(doc.snapshot);
    setDraftCapsules(doc.capsules);
    setViewedVersion(doc.viewedVersion);
    setDemoApproved(doc.approved);
    setIsDirty(false);
    demoActions.saveGuion(doc.snapshot.operationalDate, doc);
  }, []);

  /** Construye el documento actual a partir del estado React del editor. */
  const buildCurrentDoc = useCallback((): GuionDemoDocument => {
    return {
      snapshot,
      capsules: draftCapsules,
      viewedVersion,
      approved: demoApproved,
      versionCapsules: versionCapsulesMap,
      updatedAt: new Date().toISOString(),
    };
  }, [
    snapshot,
    draftCapsules,
    viewedVersion,
    demoApproved,
    versionCapsulesMap,
  ]);

  const supabase = useMemo(() => {
    try {
      return createSupabaseBrowserClient();
    } catch {
      return null;
    }
  }, []);

  const showFeedback = useCallback(
    (tone: FeedbackState["tone"], text: string) => {
      setFeedback({ tone, text });
      if (feedbackTimerRef.current) clearTimeout(feedbackTimerRef.current);
      feedbackTimerRef.current = setTimeout(() => setFeedback(null), 5500);
    },
    [],
  );

  const loadSnapshot = useCallback(
    async (dateStr: string, versionNum?: number | null) => {
      // Modo demo: el guion vive en el store local.
      if (demoMode) {
        setRefreshing(true);
        const existing = getDemoState().guionesByDate[dateStr];
        const doc = existing ?? createInitialGuionDoc(dateStr);
        if (!existing) demoActions.saveGuion(dateStr, doc);
        applyDemoDoc(doc);
        if (versionNum && doc.versionCapsules[versionNum]) {
          setDraftCapsules(doc.versionCapsules[versionNum]);
          setViewedVersion(versionNum);
          setSnapshot((prev) => ({ ...prev, isViewingCurrent: false }));
        }
        setRefreshing(false);
        return;
      }
      if (!supabase) return;
      setRefreshing(true);
      try {
        const next = await fetchGuionesSnapshot(supabase, dateStr, versionNum);
        setSnapshot(next);
        setViewedVersion(next.viewedVersion);
        setDraftCapsules(next.capsules);
        setIsDirty(false);
        setRemoteUpdatePending(false);
        setActiveSlot((prev) =>
          next.capsules.some((c) => c.slotKey === prev)
            ? prev
            : (next.capsules[1]?.slotKey ?? next.capsules[0]?.slotKey ?? "intro"),
        );
      } catch (err) {
        showFeedback(
          "error",
          err instanceof Error
            ? err.message
            : "Error al cargar el guion desde Supabase.",
        );
      } finally {
        setRefreshing(false);
      }
    },
    [supabase, showFeedback, demoMode, applyDemoDoc],
  );

  // Realtime subscription to episode_scripts and script_segments (demo: off)
  useEffect(() => {
    if (!supabase || demoMode) return;

    const handleChange = () => {
      if (isDirtyRef.current) {
        setRemoteUpdatePending(true);
        return;
      }
      if (debounceRef.current) clearTimeout(debounceRef.current);
      debounceRef.current = setTimeout(() => {
        void loadSnapshot(selectedDate, null);
      }, 350);
    };

    const channel = supabase
      .channel(`guiones-studio-${selectedDate}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "episode_scripts" },
        handleChange,
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "script_segments" },
        handleChange,
      )
      .subscribe();

    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
      void supabase.removeChannel(channel);
    };
  }, [supabase, selectedDate, loadSnapshot, demoMode]);

  useEffect(() => {
    return () => {
      if (feedbackTimerRef.current) clearTimeout(feedbackTimerRef.current);
    };
  }, []);

  const handleDateChange = (nextDate: string) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(nextDate)) return;
    setSelectedDate(nextDate);
    setChangeReason("");
    router.replace(`/guiones?date=${nextDate}`, { scroll: false });
    void loadSnapshot(nextDate, null);
  };

  const handleSelectVersion = (ver: number) => {
    setChangeReason("");
    void loadSnapshot(selectedDate, ver);
  };

  const ep = snapshot.episode;
  const canEdit = Boolean(ep?.isEditable && snapshot.isViewingCurrent);

  const activeCapsule = useMemo(
    () =>
      draftCapsules.find((c) => c.slotKey === activeSlot) ??
      draftCapsules[0] ??
      null,
    [draftCapsules, activeSlot],
  );

  const totalDraftDuration = useMemo(
    () => draftCapsules.reduce((sum, c) => sum + (c.durationSeconds || 0), 0),
    [draftCapsules],
  );

  const durationDelta = totalDraftDuration - TARGET_DURATION_SECONDS;
  const durationBadgeClasses =
    Math.abs(durationDelta) <= 60
      ? "border-emerald-500/40 bg-emerald-500/12 text-emerald-200"
      : Math.abs(durationDelta) <= 150
        ? "border-amber-500/40 bg-amber-500/12 text-amber-200"
        : "border-rose-500/45 bg-rose-500/12 text-rose-200";

  const updateActiveCapsule = (
    updater: (capsule: EditableCapsule) => EditableCapsule,
  ) => {
    if (!canEdit || !activeCapsule) return;
    setDraftCapsules((prev) =>
      prev.map((c) => (c.slotKey === activeCapsule.slotKey ? updater(c) : c)),
    );
    setIsDirty(true);
  };

  const handleSaveNewVersion = async () => {
    if (!ep || !canEdit || !isDirty) return;
    setBusyAction("save");

    if (demoMode) {
      await new Promise((resolve) => setTimeout(resolve, 220));
      const doc = saveHumanVersion(
        buildCurrentDoc(),
        draftCapsules,
        changeReason.trim(),
      );
      applyDemoDoc(doc);
      setChangeReason("");
      setBusyAction(null);
      showFeedback(
        "success",
        `Versión v${doc.viewedVersion} guardada en el navegador.`,
      );
      return;
    }

    try {
      const result = await mutateGuiones({
        action: "save_version",
        episodeId: ep.id,
        baseScriptId: snapshot.viewedScriptId,
        changeReason:
          changeReason.trim() || "Ajustes editoriales en guion y escaleta",
        capsules: draftCapsules.map((c) => ({
          slotKey: c.slotKey,
          kind: c.kind,
          segmentNumber: c.segmentNumber,
          title: c.title,
          primaryCharacter: c.primaryCharacter,
          characters: c.characters,
          tone: c.tone,
          isTragic: c.isTragic,
          durationSeconds: c.durationSeconds,
          text: c.text,
          visualNotes: c.visualNotes,
          sourceNewsIds: c.sourceNewsIds,
        })),
      });
      setChangeReason("");
      showFeedback("success", result.message);
      await loadSnapshot(selectedDate, result.newVersion ?? null);
    } catch (err) {
      showFeedback(
        "error",
        err instanceof Error ? err.message : "Error al guardar la nueva versión.",
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleRestoreVersion = async (versionItem: ScriptVersionSummary) => {
    if (!ep || !ep.isEditable) return;
    setBusyAction(`restore:${versionItem.id}`);

    if (demoMode) {
      await new Promise((resolve) => setTimeout(resolve, 220));
      const doc = restoreVersion(buildCurrentDoc(), versionItem.version);
      applyDemoDoc(doc);
      setHistoryOpen(false);
      setBusyAction(null);
      showFeedback(
        "success",
        `Contenido de v${versionItem.version} restaurado como nueva versión.`,
      );
      return;
    }

    try {
      const result = await mutateGuiones({
        action: "restore_version",
        episodeId: ep.id,
        sourceScriptId: versionItem.id,
      });
      setHistoryOpen(false);
      showFeedback("success", result.message);
      await loadSnapshot(selectedDate, result.newVersion ?? null);
    } catch (err) {
      showFeedback(
        "error",
        err instanceof Error
          ? err.message
          : "No se pudo restaurar la versión seleccionada.",
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleSendToRender = async () => {
    if (!ep) return;

    if (demoMode) {
      setBusyAction("render");
      await new Promise((resolve) => setTimeout(resolve, 350));
      // Si hay cambios sin guardar, se consolidan en una versión y se aprueba.
      let doc = buildCurrentDoc();
      if (isDirty) {
        doc = saveHumanVersion(
          doc,
          draftCapsules,
          "Versión consolidada antes de aprobación y envío a Estudio",
        );
      }
      doc = approveAndSendToStudio(doc);
      applyDemoDoc(doc);
      setBusyAction(null);
      showFeedback(
        "success",
        "Guion aprobado manualmente y enviado a Estudio (demo). Ya puedes gestionar escenas y renders.",
      );
      return;
    }

    if (isDirty) {
      showFeedback(
        "info",
        "Guarda primero tus cambios locales como nueva versión antes de enviar a Estudio.",
      );
      return;
    }
    setBusyAction("render");
    try {
      const result = await mutateGuiones({
        action: "send_to_render",
        episodeId: ep.id,
      });
      showFeedback("success", result.message);
      await loadSnapshot(selectedDate, null);
    } catch (err) {
      showFeedback(
        "error",
        err instanceof Error
          ? err.message
          : "No se pudo enviar el guion a Estudio / Render.",
      );
    } finally {
      setBusyAction(null);
    }
  };

  // ---- Acciones manuales de la demo (Frontend First) ----

  const handleCreateBlank = () => {
    const doc = createEmptyGuionDoc(selectedDate);
    applyDemoDoc(doc);
    setActiveSlot("intro");
    showFeedback(
      "success",
      "Guion en blanco creado. Completa cada cápsula y guarda una versión.",
    );
  };

  const handleGenerateAiDraft = async () => {
    if (busyAction) return;
    setBusyAction("ai-draft");
    await new Promise((resolve) => setTimeout(resolve, 650));

    // Las notas seleccionadas en Noticias alimentan el guion; si el operador
    // aún no seleccionó, se usan las notas verificadas/propuestas no descartadas.
    const noticiasSnap =
      getDemoState().noticiasByDate[selectedDate] ??
      createDemoNoticiasSnapshot(selectedDate);
    const selected = getSelectedNews(noticiasSnap);
    const newsForDraft =
      selected.length > 0
        ? selected
        : noticiasSnap.items
            .filter((n) => n.editorialStatus !== "rejected")
            .slice(0, 5);

    const baseDoc =
      getDemoState().guionesByDate[selectedDate] ?? buildCurrentDoc();
    const doc = generateAiDraft(baseDoc, newsForDraft);
    applyDemoDoc(doc);
    setActiveSlot(doc.capsules[1]?.slotKey ?? "intro");
    setBusyAction(null);
    showFeedback(
      "success",
      `Borrador IA simulado generado con ${newsForDraft.length} nota(s) · ${selected.length} seleccionada(s) en escaleta.`,
    );
  };

  const characterNameByKey = useMemo(() => {
    const map = new Map<string, string>();
    for (const ch of snapshot.characters) {
      map.set(ch.key, ch.name);
    }
    return map;
  }, [snapshot.characters]);

  const activeVersionMeta = useMemo(
    () => snapshot.versions.find((v) => v.id === snapshot.viewedScriptId) ?? null,
    [snapshot.versions, snapshot.viewedScriptId],
  );

  const selectedCharacterObj = useMemo(() => {
    if (!activeCapsule) return null;
    return (
      snapshot.characters.find((c) => c.key === activeCapsule.primaryCharacter) ??
      null
    );
  }, [activeCapsule, snapshot.characters]);

  const activeWordCount = activeCapsule ? countWords(activeCapsule.text) : 0;
  const activeEstimatedSec = activeCapsule
    ? estimateSpeechSeconds(activeCapsule.text)
    : 0;

  return (
    <div className="space-y-6">
      {/* 1. ENCABEZADO OPERATIVO Y RESUMEN DE ESCALETA */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-100 sm:text-2xl">
            Escaleta y Guiones · Episodio del Día
          </h1>
          <p className="mt-0.5 text-xs text-slate-400">
            Revisión de los 5 segmentos, asignación de personajes, duración
            estimada TTS y control de versiones.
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
            onClick={() => setHistoryOpen(true)}
            disabled={snapshot.versions.length === 0}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-[#101623] px-3 py-2 text-xs font-semibold text-slate-200 transition hover:border-slate-700 hover:bg-slate-800/80 disabled:opacity-45"
          >
            <History className="h-3.5 w-3.5 text-amber-400" />
            <span>Historial ({snapshot.versions.length})</span>
          </button>

          <button
            type="button"
            onClick={() => void loadSnapshot(selectedDate, viewedVersion)}
            disabled={refreshing}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-[#101623] px-3 py-2 text-xs font-semibold text-slate-200 transition hover:border-slate-700 hover:bg-slate-800/80 disabled:opacity-60"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${refreshing ? "animate-spin text-amber-400" : "text-slate-400"}`}
            />
            {refreshing ? "Cargando..." : "Actualizar"}
          </button>
        </div>
      </div>

      {/* Barra de control manual del guion (modo demo híbrido) */}
      {demoMode && (
        <section className="rounded-2xl border border-[#FF6B2B]/25 bg-gradient-to-r from-[#171f33] via-[#121a2b] to-[#101623] p-4 shadow-lg sm:p-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex min-w-0 items-start gap-3">
              <span className="mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#FF6B2B]/35 bg-[#FF6B2B]/15 text-[#FF8A50]">
                <Sparkles className="h-4 w-4" />
              </span>
              <div>
                <h2 className="text-sm font-extrabold uppercase tracking-wider text-slate-50">
                  Control manual del guion
                </h2>
                <p className="mt-1 max-w-2xl text-xs leading-relaxed text-slate-400">
                  Crea desde cero, genera un borrador con IA simulada a partir de
                  las noticias seleccionadas, edita cualquier cápsula y aprueba
                  para enviar a Estudio. Todo se guarda en este navegador.
                </p>
                {demoApproved && (
                  <Link
                    href="/estudio"
                    className="mt-2.5 inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/45 bg-emerald-500/15 px-3 py-1.5 text-xs font-bold text-emerald-200 transition hover:bg-emerald-500/25"
                  >
                    <Clapperboard className="h-3.5 w-3.5" />
                    Guion aprobado · Ir a Estudio para gestionar escenas
                  </Link>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleCreateBlank}
                disabled={busyAction !== null}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-600 bg-slate-900/70 px-3 py-2 text-xs font-bold text-slate-200 transition hover:border-slate-500 hover:bg-slate-800 active:scale-[0.98] disabled:opacity-50"
              >
                <FileText className="h-3.5 w-3.5" />
                Crear Guion desde Cero
              </button>

              <button
                type="button"
                onClick={() => void handleGenerateAiDraft()}
                disabled={busyAction !== null}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#FF6B2B] px-3.5 py-2 text-xs font-extrabold text-[#132238] shadow-md shadow-[#FF6B2B]/20 transition hover:bg-[#ff7d44] active:scale-[0.98] disabled:opacity-60"
              >
                {busyAction === "ai-draft" ? (
                  <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Sparkles className="h-3.5 w-3.5" />
                )}
                {busyAction === "ai-draft"
                  ? "Generando borrador..."
                  : "Generar Borrador con IA (Simulado)"}
              </button>

              <button
                type="button"
                onClick={() => void handleSendToRender()}
                disabled={busyAction !== null}
                className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/45 bg-emerald-500/15 px-3.5 py-2 text-xs font-bold text-emerald-200 transition hover:bg-emerald-500/25 active:scale-[0.98] disabled:opacity-50"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                {busyAction === "render"
                  ? "Aprobando..."
                  : "Aprobar Guion y enviar a Estudio"}
              </button>
            </div>
          </div>
        </section>
      )}

      {/* Feedback & Remote Update Notices */}
      {remoteUpdatePending && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/45 bg-amber-500/12 px-4 py-3 text-xs text-amber-200"
        >
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 shrink-0 text-amber-400" />
            <span>
              Se registró una actualización remota en Supabase mientras editabas.
              Guarda tu versión o recarga para sincronizar.
            </span>
          </div>
          <button
            type="button"
            onClick={() => void loadSnapshot(selectedDate, null)}
            className="rounded-md border border-amber-500/40 bg-amber-500/20 px-2.5 py-1 font-semibold text-amber-100 hover:bg-amber-500/30"
          >
            Recargar última versión
          </button>
        </div>
      )}

      {feedback && (
        <div
          role="status"
          className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-xs font-medium ${
            feedback.tone === "success"
              ? "border-emerald-500/40 bg-emerald-500/12 text-emerald-200"
              : feedback.tone === "info"
                ? "border-sky-500/40 bg-sky-500/12 text-sky-200"
                : "border-rose-500/45 bg-rose-500/12 text-rose-200"
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.tone === "success" ? (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
            ) : (
              <AlertTriangle className="h-4 w-4 shrink-0" />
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

      {/* Script Summary Bar */}
      {ep && snapshot.versions.length > 0 && (
        <section className="rounded-2xl border border-slate-800/90 bg-[#101623] p-4 shadow-lg sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-3">
              {/* Active Version Selector */}
              <div className="flex items-center gap-2 rounded-xl border border-slate-800 bg-[#0b1019] px-3 py-2">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                  Versión
                </span>
                <select
                  aria-label="Seleccionar versión de guion"
                  value={viewedVersion ?? ""}
                  onChange={(e) => handleSelectVersion(Number(e.target.value))}
                  className="bg-transparent font-mono text-xs font-bold text-amber-300 outline-none"
                >
                  {snapshot.versions.map((v) => (
                    <option
                      key={v.id}
                      value={v.version}
                      className="bg-slate-900 text-slate-100"
                    >
                      v{v.version} {v.isCurrent ? "· Activa" : "· Histórica"}
                    </option>
                  ))}
                </select>
              </div>

              {/* Estimated Total Duration */}
              <div
                className={`inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold ${durationBadgeClasses}`}
              >
                <Clock className="h-3.5 w-3.5" />
                <span className="font-mono">
                  {formatDurationMMSS(totalDraftDuration)} / 15:00 min objetivo
                </span>
              </div>

              {/* Editorial Lock Indicator */}
              {!snapshot.isViewingCurrent ? (
                <span className="inline-flex items-center gap-1.5 rounded-xl border border-sky-500/40 bg-sky-500/12 px-3 py-2 text-xs font-semibold text-sky-200">
                  <Lock className="h-3.5 w-3.5" />
                  Modo consulta (versión anterior)
                </span>
              ) : !ep.isEditable ? (
                <span className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/40 bg-rose-500/12 px-3 py-2 text-xs font-semibold text-rose-200">
                  <Lock className="h-3.5 w-3.5" />
                  Solo lectura ({ep.status})
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3 py-2 text-xs font-semibold text-emerald-300">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Editable
                </span>
              )}
            </div>

            {/* Primary Save / Restore / Send to Render CTAs */}
            <div className="flex flex-wrap items-center gap-2">
              {!snapshot.isViewingCurrent && activeVersionMeta && ep.isEditable && (
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={() => void handleRestoreVersion(activeVersionMeta)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-amber-500/45 bg-amber-500/15 px-3.5 py-2 text-xs font-bold text-amber-200 transition hover:bg-amber-500/25 disabled:opacity-50"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  {busyAction?.startsWith("restore:")
                    ? "Restaurando..."
                    : `Restaurar v${activeVersionMeta.version}`}
                </button>
              )}

              {canEdit && (
                <button
                  type="button"
                  disabled={!isDirty || busyAction !== null}
                  onClick={() => void handleSaveNewVersion()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-4 py-2 text-xs font-bold text-slate-950 shadow-sm transition hover:bg-amber-400 disabled:cursor-not-allowed disabled:opacity-45"
                >
                  <Save className="h-3.5 w-3.5" />
                  {busyAction === "save"
                    ? "Guardando versión..."
                    : "Guardar nueva versión de guion"}
                </button>
              )}

              {snapshot.isViewingCurrent && ep.isEditable && (
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={() => void handleSendToRender()}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-3.5 py-2 text-xs font-bold text-emerald-200 transition hover:bg-emerald-500/25 disabled:opacity-50"
                >
                  <Send className="h-3.5 w-3.5" />
                  {busyAction === "render"
                    ? "Enviando..."
                    : "Enviar a Estudio / Render"}
                </button>
              )}
            </div>
          </div>

          {/* Optional Change Reason Input when Dirty */}
          {isDirty && canEdit && (
            <div className="mt-3.5 flex flex-wrap items-center gap-2 border-t border-slate-800/80 pt-3">
              <span className="text-[11px] font-semibold text-amber-300">
                Cambios sin guardar:
              </span>
              <input
                type="text"
                value={changeReason}
                onChange={(e) => setChangeReason(e.target.value)}
                placeholder="Motivo del cambio para auditoría (ej. Ajuste de ritmo en Segmento 2)..."
                className="min-w-[260px] flex-1 rounded-lg border border-slate-700 bg-[#0a0f18] px-3 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:border-amber-500/60 focus:outline-none"
              />
            </div>
          )}

          {ep.editLockReason && (
            <div className="mt-3 flex items-center gap-2 border-t border-slate-800/80 pt-2.5 text-[11px] text-slate-400">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-400" />
              <span>{ep.editLockReason}</span>
            </div>
          )}
        </section>
      )}

      {/* Empty States */}
      {!ep ? (
        <section className="rounded-2xl border border-slate-800/90 bg-[#101623] p-10 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-slate-800/80 text-slate-400">
            <FileText className="h-6 w-6" />
          </div>
          <h2 className="mt-4 text-sm font-bold text-slate-100">
            Sin episodio registrado para {selectedDate}
          </h2>
          <p className="mx-auto mt-1.5 max-w-md text-xs text-slate-400">
            El guion se genera automáticamente tras el corte editorial de las
            04:30 AM CST. Cuando el episodio inicie, la escaleta aparecerá aquí.
          </p>
        </section>
      ) : draftCapsules.length === 0 ? (
        <section className="rounded-2xl border border-slate-800/90 bg-[#101623] p-10 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-slate-800/80 text-slate-400">
            <FileText className="h-6 w-6" />
          </div>
          <h2 className="mt-4 text-sm font-bold text-slate-100">
            Guion aún no generado para este episodio
          </h2>
          <p className="mx-auto mt-1.5 max-w-md text-xs text-slate-400">
            Confirma primero la selección de noticias en la Bandeja Editorial
            para que el motor genere la escaleta de 5 segmentos.
          </p>
          <Link
            href={`/noticias?date=${selectedDate}`}
            className="mt-4 inline-flex items-center gap-2 rounded-lg bg-amber-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-amber-400"
          >
            Ir a Noticias
          </Link>
        </section>
      ) : (
        /* 2. VISTA MAESTRA DE ESCALETA + 3. EDITOR DE GUION POR CÁPSULA */
        <div className="grid gap-5 lg:grid-cols-12">
          {/* Escaleta Sidebar (Intro + 5 Segments + Cierre) */}
          <aside className="space-y-2 lg:col-span-4">
            <div className="px-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-400">
              Escaleta del Episodio ({draftCapsules.length} bloques)
            </div>

            <div className="space-y-2">
              {draftCapsules.map((cap) => {
                const selected = cap.slotKey === activeCapsule?.slotKey;
                const charLabel =
                  characterNameByKey.get(cap.primaryCharacter) ??
                  cap.primaryCharacter;

                return (
                  <button
                    key={cap.slotKey}
                    type="button"
                    onClick={() => setActiveSlot(cap.slotKey)}
                    className={`w-full rounded-xl border p-3.5 text-left transition ${
                      selected
                        ? "border-amber-500/50 bg-amber-500/10 shadow-sm"
                        : "border-slate-800/90 bg-[#101623] hover:border-slate-700 hover:bg-slate-800/40"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`rounded px-2 py-0.5 font-mono text-[10px] font-bold uppercase ${
                          selected
                            ? "bg-amber-500 text-slate-950"
                            : "bg-slate-800 text-slate-300"
                        }`}
                      >
                        {cap.label}
                      </span>
                      <span className="font-mono text-[11px] text-slate-400">
                        {formatDurationMMSS(cap.durationSeconds)}
                      </span>
                    </div>

                    <div className="mt-2 line-clamp-2 text-xs font-bold text-slate-100">
                      {cap.linkedNews[0]?.headline || cap.title}
                    </div>

                    <div className="mt-2 flex flex-wrap items-center justify-between gap-1.5 text-[11px] text-slate-400">
                      <span className="inline-flex items-center gap-1 truncate">
                        <Mic className="h-3 w-3 shrink-0 text-amber-400" />
                        <span className="truncate">{charLabel}</span>
                      </span>

                      {cap.isTragic && (
                        <span className="inline-flex items-center gap-1 rounded border border-rose-500/45 bg-rose-500/15 px-1.5 py-0.5 text-[10px] font-bold text-rose-200">
                          <ShieldAlert className="h-3 w-3" />
                          Tono sobrio
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </aside>

          {/* Capsule Detail Editor */}
          {activeCapsule && (
            <section className="space-y-4 rounded-2xl border border-slate-800/90 bg-[#101623] p-5 lg:col-span-8">
              {/* Fixed Governance Alert when is_tragic = true */}
              {activeCapsule.isTragic && (
                <div
                  role="alert"
                  className="flex items-start gap-3 rounded-xl border border-rose-500/50 bg-rose-500/12 p-3.5 text-xs text-rose-100"
                >
                  <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
                  <div>
                    <div className="font-bold text-rose-100">
                      Nota sensible · Tono sobrio obligatorio
                    </div>
                    <p className="mt-0.5 text-rose-200/90">
                      Los remates humorísticos, chistes o reacciones lúdicas
                      están deshabilitados por política editorial. La conducción
                      se fija automáticamente en titular con tono sobrio.
                    </p>
                  </div>
                </div>
              )}

              {/* Capsule Header & Title */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800/80 pb-4">
                <div className="min-w-0 flex-1">
                  <div className="text-[10px] font-semibold uppercase tracking-[0.14em] text-amber-400">
                    {activeCapsule.label}
                  </div>
                  <input
                    type="text"
                    value={activeCapsule.title}
                    disabled={!canEdit}
                    onChange={(e) =>
                      updateActiveCapsule((c) => ({
                        ...c,
                        title: e.target.value,
                      }))
                    }
                    aria-label="Título de la cápsula"
                    className="mt-1 w-full rounded-lg border border-transparent bg-transparent text-base font-bold text-slate-50 focus:border-slate-700 focus:bg-[#0b1019] focus:px-2.5 focus:py-1 focus:outline-none disabled:opacity-80"
                  />
                </div>

                <div className="flex items-center gap-2">
                  <Link
                    href="/estudio"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-800"
                  >
                    <Clapperboard className="h-3.5 w-3.5 text-amber-400" />
                    Ver en Estudio
                  </Link>
                </div>
              </div>

              {/* Linked Source News Context */}
              {activeCapsule.linkedNews.length > 0 && (
                <div className="rounded-xl border border-slate-800 bg-[#0b1019] p-3.5">
                  <div className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400">
                    Noticia fuente vinculada (verificación factual)
                  </div>
                  <div className="mt-2 space-y-2.5">
                    {activeCapsule.linkedNews.map((news) => (
                      <div key={news.id} className="space-y-1">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-slate-100">
                            {news.headline}
                          </span>
                          <a
                            href={news.sourceUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-300 hover:text-amber-200"
                          >
                            <span>{news.sourceName}</span>
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        </div>
                        {news.summary && (
                          <p className="text-[11px] leading-relaxed text-slate-400">
                            {news.summary}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Character Assignment + Tone + Duration Controls */}
              <div className="grid gap-3 sm:grid-cols-3">
                <label className="block space-y-1.5">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Personaje asignado
                  </span>
                  <select
                    value={activeCapsule.primaryCharacter}
                    disabled={!canEdit || activeCapsule.isTragic}
                    onChange={(e) =>
                      updateActiveCapsule((c) => ({
                        ...c,
                        primaryCharacter: e.target.value,
                        characters: [e.target.value],
                      }))
                    }
                    className="w-full rounded-lg border border-slate-800 bg-[#0b1019] px-3 py-2 text-xs font-semibold text-slate-100 focus:border-amber-500/60 focus:outline-none disabled:opacity-60"
                  >
                    {snapshot.characters.map((ch) => (
                      <option
                        key={ch.key}
                        value={ch.key}
                        className="bg-slate-900 text-slate-100"
                      >
                        {ch.name}
                      </option>
                    ))}
                  </select>
                  {selectedCharacterObj && (
                    <div className="truncate font-mono text-[10px] text-slate-500">
                      Voz: {selectedCharacterObj.voiceId || selectedCharacterObj.voiceModel}
                    </div>
                  )}
                </label>

                <label className="block space-y-1.5">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Tono editorial
                  </span>
                  <select
                    value={activeCapsule.isTragic ? "sobrio" : activeCapsule.tone}
                    disabled={!canEdit || activeCapsule.isTragic}
                    onChange={(e) =>
                      updateActiveCapsule((c) => ({
                        ...c,
                        tone: e.target.value as SegmentTone,
                      }))
                    }
                    className="w-full rounded-lg border border-slate-800 bg-[#0b1019] px-3 py-2 text-xs font-semibold text-slate-100 focus:border-amber-500/60 focus:outline-none disabled:opacity-60"
                  >
                    {ALLOWED_TONES.map((t) => (
                      <option
                        key={t.value}
                        value={t.value}
                        className="bg-slate-900 text-slate-100"
                      >
                        {t.label}
                      </option>
                    ))}
                  </select>
                  <div className="text-[10px] text-slate-500">
                    {activeCapsule.isTragic
                      ? "Fijado en sobrio por regla editorial"
                      : "Controla ritmo e inflexión TTS"}
                  </div>
                </label>

                <label className="block space-y-1.5">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Duración asignada (seg)
                  </span>
                  <input
                    type="number"
                    min={5}
                    max={600}
                    value={activeCapsule.durationSeconds}
                    disabled={!canEdit}
                    onChange={(e) =>
                      updateActiveCapsule((c) => ({
                        ...c,
                        durationSeconds: Math.max(
                          5,
                          Number(e.target.value) || 5,
                        ),
                      }))
                    }
                    className="w-full rounded-lg border border-slate-800 bg-[#0b1019] px-3 py-2 font-mono text-xs font-semibold text-slate-100 focus:border-amber-500/60 focus:outline-none disabled:opacity-60"
                  />
                  <div className="font-mono text-[10px] text-slate-500">
                    Estimado texto: {formatDurationMMSS(activeEstimatedSec)}
                  </div>
                </label>
              </div>

              {/* TTS Script / Dialogue Textarea */}
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label
                    htmlFor="script-tts-editor"
                    className="text-[11px] font-semibold uppercase tracking-wider text-slate-400"
                  >
                    Guion / Bloques de locución TTS
                  </label>
                  <div className="flex items-center gap-3 font-mono text-[11px] text-slate-400">
                    <span>{activeWordCount} palabras</span>
                    <span>·</span>
                    <span className="text-amber-300">
                      ~{formatDurationMMSS(activeEstimatedSec)} locución
                    </span>
                    {canEdit &&
                      activeEstimatedSec > 0 &&
                      activeEstimatedSec !== activeCapsule.durationSeconds && (
                        <button
                          type="button"
                          onClick={() =>
                            updateActiveCapsule((c) => ({
                              ...c,
                              durationSeconds: activeEstimatedSec,
                            }))
                          }
                          className="rounded border border-slate-700 bg-slate-800 px-2 py-0.5 text-[10px] font-semibold text-slate-200 hover:bg-slate-700"
                        >
                          Aplicar duración estimada
                        </button>
                      )}
                  </div>
                </div>

                <textarea
                  id="script-tts-editor"
                  rows={10}
                  value={activeCapsule.text}
                  disabled={!canEdit}
                  onChange={(e) => {
                    const nextText = e.target.value;
                    const est = estimateSpeechSeconds(nextText);
                    updateActiveCapsule((c) => ({
                      ...c,
                      text: nextText,
                      durationSeconds: est > 0 ? est : c.durationSeconds,
                    }));
                  }}
                  placeholder="Escribe o ajusta el guion de locución para esta cápsula..."
                  className="w-full rounded-xl border border-slate-800 bg-[#0b1019] p-3.5 text-sm leading-relaxed text-slate-100 placeholder:text-slate-600 focus:border-amber-500/60 focus:outline-none disabled:opacity-75"
                />
              </div>

              {/* Camera / Visual Direction Notes */}
              <div className="space-y-1.5">
                <label
                  htmlFor="script-visual-notes"
                  className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400"
                >
                  <Video className="h-3.5 w-3.5 text-sky-400" />
                  Notas de dirección / cámara / visual
                </label>
                <textarea
                  id="script-visual-notes"
                  rows={3}
                  value={activeCapsule.visualNotes}
                  disabled={!canEdit}
                  onChange={(e) =>
                    updateActiveCapsule((c) => ({
                      ...c,
                      visualNotes: e.target.value,
                    }))
                  }
                  placeholder="Indicaciones de encuadre, gráficos en pantalla, lower-thirds o prompt visual..."
                  className="w-full rounded-xl border border-slate-800 bg-[#0b1019] p-3 text-xs leading-relaxed text-slate-200 placeholder:text-slate-600 focus:border-sky-500/60 focus:outline-none disabled:opacity-75"
                />
              </div>
            </section>
          )}
        </div>
      )}

      {/* 4. HISTORIAL DE VERSIONES Y TRAZABILIDAD (DRAWER) */}
      {historyOpen && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div
            className="fixed inset-0 bg-slate-950/75 backdrop-blur-xs"
            onClick={() => setHistoryOpen(false)}
          />
          <aside className="relative z-10 flex h-full w-full max-w-md flex-col border-l border-slate-800 bg-[#0d121c] shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
              <div className="flex items-center gap-2">
                <History className="h-4 w-4 text-amber-400" />
                <h2 className="text-sm font-bold text-slate-100">
                  Historial de Versiones de Guion
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setHistoryOpen(false)}
                aria-label="Cerrar historial"
                className="rounded-md p-1 text-slate-400 hover:bg-slate-800 hover:text-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-3 overflow-y-auto p-5">
              {snapshot.versions.map((ver) => {
                const isViewing = ver.id === snapshot.viewedScriptId;
                return (
                  <div
                    key={ver.id}
                    className={`rounded-xl border p-3.5 text-xs ${
                      ver.isCurrent
                        ? "border-emerald-500/40 bg-emerald-500/8"
                        : isViewing
                          ? "border-amber-500/40 bg-amber-500/8"
                          : "border-slate-800 bg-[#101623]"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-sm font-bold text-slate-100">
                          v{ver.version}
                        </span>
                        {ver.isCurrent && (
                          <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-bold uppercase text-emerald-300">
                            Activa
                          </span>
                        )}
                      </div>
                      <span className="font-mono text-[11px] text-slate-400">
                        {formatTimeCST(ver.createdAt) ?? "--:--"} CST
                      </span>
                    </div>

                    <div className="mt-2 flex items-center gap-1.5 text-[11px] text-slate-300">
                      {ver.authorType === "admin" ? (
                        <User className="h-3.5 w-3.5 text-amber-400" />
                      ) : (
                        <Bot className="h-3.5 w-3.5 text-sky-400" />
                      )}
                      <span className="font-semibold">{ver.authorName}</span>
                    </div>

                    <p className="mt-1.5 text-[11px] text-slate-400">
                      {ver.changeReason}
                    </p>

                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/70 pt-2.5">
                      <span className="font-mono text-[10px] text-slate-500">
                        {ver.totalDurationSeconds
                          ? `Duración: ${formatDurationMMSS(ver.totalDurationSeconds)}`
                          : "Duración estimada"}
                      </span>

                      <div className="flex items-center gap-1.5">
                        {!isViewing && (
                          <button
                            type="button"
                            onClick={() => {
                              handleSelectVersion(ver.version);
                              setHistoryOpen(false);
                            }}
                            className="rounded-md border border-slate-700 bg-slate-800 px-2.5 py-1 text-[11px] font-semibold text-slate-200 hover:bg-slate-700"
                          >
                            Inspeccionar
                          </button>
                        )}
                        {!ver.isCurrent && ep?.isEditable && (
                          <button
                            type="button"
                            disabled={busyAction !== null}
                            onClick={() => void handleRestoreVersion(ver)}
                            className="inline-flex items-center gap-1 rounded-md border border-amber-500/40 bg-amber-500/15 px-2.5 py-1 text-[11px] font-semibold text-amber-200 hover:bg-amber-500/25 disabled:opacity-50"
                          >
                            <RotateCcw className="h-3 w-3" />
                            Restaurar
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
