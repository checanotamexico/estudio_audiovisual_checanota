"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Bell,
  Bot,
  CalendarClock,
  CheckCircle2,
  Cpu,
  KeyRound,
  PauseCircle,
  PlayCircle,
  PlugZap,
  Save,
  Settings2,
  ShieldCheck,
  Users,
  X,
  XCircle,
} from "lucide-react";
import { AgentsPromptsTab } from "./AgentsPromptsTab";
import { formatTimeCST } from "@/lib/supabase/panel";
import {
  mutateConfiguracion,
  type ConfiguracionSnapshot,
  type ProviderKey,
  type ProviderOperationalStatus,
  type ProviderStatusItem,
  type StudioSystemSettings,
} from "@/lib/supabase/configuracion";
import {
  SCHEDULE_UPDATED_EVENT,
  validateOperationalSchedule,
} from "@/lib/supabase/schedule";
import {
  PROVIDER_CATALOG_BY_KEY,
  validateOperationalLimits,
} from "@/lib/supabase/providers-limits";

interface ConfiguracionPanelProps {
  initialSnapshot: ConfiguracionSnapshot;
  /** Indica que la configuración base proviene de datos demo (Supabase vacío). */
  demoMode?: boolean;
}

type ConfigTab =
  | "proveedores"
  | "agentes"
  | "calendario"
  | "notificaciones"
  | "admins";

function formatUsd(val: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 4,
  }).format(val);
}

export function ConfiguracionPanel({
  initialSnapshot,
  demoMode = false,
}: ConfiguracionPanelProps) {
  const [snapshot, setSnapshot] =
    useState<ConfiguracionSnapshot>(initialSnapshot);
  const [activeTab, setActiveTab] = useState<ConfigTab>("proveedores");
  const [draft, setDraft] = useState<StudioSystemSettings>(
    initialSnapshot.settings,
  );
  const [saving, setSaving] = useState(false);
  const [testingProviderKey, setTestingProviderKey] =
    useState<ProviderKey | null>(null);
  const [togglingProviderKey, setTogglingProviderKey] =
    useState<ProviderKey | null>(null);
  const [editingProvider, setEditingProvider] =
    useState<ProviderStatusItem | null>(null);
  const [providerDraftStatus, setProviderDraftStatus] =
    useState<ProviderOperationalStatus>("habilitado");
  const [providerDraftConfig, setProviderDraftConfig] = useState<
    Record<string, unknown>
  >({});
  const [providerDraftCredential, setProviderDraftCredential] = useState("");
  const [savingProvider, setSavingProvider] = useState(false);
  const [feedback, setFeedback] = useState<{
    tone: "success" | "error";
    text: string;
  } | null>(null);

  const feedbackTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showFeedback = useCallback((tone: "success" | "error", text: string) => {
    setFeedback({ tone, text });
    if (feedbackTimer.current) clearTimeout(feedbackTimer.current);
    feedbackTimer.current = setTimeout(() => setFeedback(null), 5000);
  }, []);

  useEffect(() => {
    return () => {
      if (feedbackTimer.current) clearTimeout(feedbackTimer.current);
    };
  }, []);

  const scheduleValidation = useMemo(
    () => validateOperationalSchedule(draft.schedule),
    [draft.schedule],
  );

  const limitsValidation = useMemo(
    () =>
      validateOperationalLimits({
        dailyBudgetUsd: draft.dailyBudgetUsd,
        overBudgetAlertPercent: draft.overBudgetAlertPercent,
        maxRetriesPerCapsule: draft.maxRetriesPerCapsule,
      }),
    [
      draft.dailyBudgetUsd,
      draft.overBudgetAlertPercent,
      draft.maxRetriesPerCapsule,
    ],
  );

  const handleSaveLimits = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;

    const validation = validateOperationalLimits({
      dailyBudgetUsd: draft.dailyBudgetUsd,
      overBudgetAlertPercent: draft.overBudgetAlertPercent,
      maxRetriesPerCapsule: draft.maxRetriesPerCapsule,
    });
    if (!validation.valid) {
      showFeedback("error", validation.errors.join(" "));
      return;
    }

    setSaving(true);
    try {
      const res = await mutateConfiguracion({
        action: "save_limits",
        limits: {
          dailyBudgetUsd: draft.dailyBudgetUsd,
          overBudgetAlertPercent: draft.overBudgetAlertPercent,
          maxRetriesPerCapsule: draft.maxRetriesPerCapsule,
        },
      });
      setDraft((prev) => ({
        ...prev,
        ...(res.limits
          ? {
              dailyBudgetUsd: res.limits.dailyBudgetUsd,
              overBudgetAlertPercent: res.limits.overBudgetAlertPercent,
              maxRetriesPerCapsule: res.limits.maxRetriesPerCapsule,
            }
          : {}),
        updatedAt: res.updatedAt ?? new Date().toISOString(),
        updatedByName: res.updatedByName ?? prev.updatedByName,
      }));
      showFeedback("success", res.message);
    } catch (err) {
      showFeedback(
        "error",
        err instanceof Error
          ? err.message
          : "Error al guardar límites operativos.",
      );
    } finally {
      setSaving(false);
    }
  };

  const openProviderModal = (provider: ProviderStatusItem) => {
    setEditingProvider(provider);
    setProviderDraftStatus(provider.status);
    setProviderDraftConfig({ ...(provider.config ?? {}) });
    setProviderDraftCredential("");
  };

  const handleToggleProviderStatus = async (provider: ProviderStatusItem) => {
    if (togglingProviderKey) return;
    const nextStatus: ProviderOperationalStatus =
      provider.status === "habilitado" ? "pausado" : "habilitado";
    setTogglingProviderKey(provider.id);
    try {
      const res = await mutateConfiguracion({
        action: "toggle_provider_status",
        providerKey: provider.id,
        status: nextStatus,
      });
      setSnapshot((prev) => ({
        ...prev,
        providers: prev.providers.map((p) =>
          p.id === provider.id
            ? { ...p, status: res.provider?.status ?? nextStatus }
            : p,
        ),
      }));
      setDraft((prev) => ({
        ...prev,
        updatedAt: res.updatedAt ?? new Date().toISOString(),
        updatedByName: res.updatedByName ?? prev.updatedByName,
      }));
      showFeedback("success", res.message);
    } catch (err) {
      showFeedback(
        "error",
        err instanceof Error
          ? err.message
          : "No se pudo cambiar el estado del proveedor.",
      );
    } finally {
      setTogglingProviderKey(null);
    }
  };

  const handleSaveProviderConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingProvider || savingProvider) return;
    setSavingProvider(true);
    try {
      const res = await mutateConfiguracion({
        action: "save_provider_config",
        providerKey: editingProvider.id,
        status: providerDraftStatus,
        config: providerDraftConfig,
        ...(providerDraftCredential.trim()
          ? { newCredential: providerDraftCredential.trim() }
          : {}),
      });
      setSnapshot((prev) => ({
        ...prev,
        providers: prev.providers.map((p) =>
          p.id === editingProvider.id
            ? {
                ...p,
                status: res.provider?.status ?? providerDraftStatus,
                config: res.provider?.config ?? providerDraftConfig,
                hasCustomCredential:
                  res.provider?.hasCustomCredential ?? p.hasCustomCredential,
                maskedValue: res.provider?.maskedValue ?? p.maskedValue,
                configured: res.provider?.configured ?? p.configured,
              }
            : p,
        ),
      }));
      setDraft((prev) => ({
        ...prev,
        updatedAt: res.updatedAt ?? new Date().toISOString(),
        updatedByName: res.updatedByName ?? prev.updatedByName,
      }));
      setEditingProvider(null);
      setProviderDraftCredential("");
      showFeedback("success", res.message);
    } catch (err) {
      showFeedback(
        "error",
        err instanceof Error
          ? err.message
          : "No se pudo guardar la configuración del proveedor.",
      );
    } finally {
      setSavingProvider(false);
    }
  };

  const handleTestProvider = async (provider: ProviderStatusItem) => {
    if (testingProviderKey) return;
    setTestingProviderKey(provider.id);
    try {
      const res = await mutateConfiguracion({
        action: "test_provider_connection",
        providerKey: provider.id,
      });
      const test = res.connectionTest;
      if (test) {
        setSnapshot((prev) => ({
          ...prev,
          providers: prev.providers.map((p) =>
            p.id === provider.id
              ? {
                  ...p,
                  lastConnectionStatus: test.status,
                  lastConnectionCheckedAt: test.checkedAt,
                  lastConnectionMessage: test.message,
                }
              : p,
          ),
        }));
        showFeedback(test.ok ? "success" : "error", test.message);
      } else {
        showFeedback("success", res.message);
      }
    } catch (err) {
      showFeedback(
        "error",
        err instanceof Error
          ? err.message
          : "No se pudo ejecutar la prueba de conexión.",
      );
    } finally {
      setTestingProviderKey(null);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    try {
      const res = await mutateConfiguracion({
        action: "save_settings",
        settings: {
          dailyBudgetUsd: draft.dailyBudgetUsd,
          overBudgetAlertPercent: draft.overBudgetAlertPercent,
          maxRetriesPerCapsule: draft.maxRetriesPerCapsule,
          schedule: draft.schedule,
          notifications: draft.notifications,
        },
      });
      setDraft((prev) => ({
        ...prev,
        updatedAt: res.updatedAt ?? new Date().toISOString(),
        updatedByName: res.updatedByName ?? prev.updatedByName,
      }));
      showFeedback("success", res.message);
    } catch (err) {
      showFeedback(
        "error",
        err instanceof Error ? err.message : "Error al guardar parámetros.",
      );
    } finally {
      setSaving(false);
    }
  };

  const handleSaveSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;

    const validation = validateOperationalSchedule(draft.schedule);
    if (!validation.valid) {
      showFeedback("error", validation.errors.join(" "));
      return;
    }

    setSaving(true);
    try {
      const res = await mutateConfiguracion({
        action: "save_schedule",
        schedule: draft.schedule,
      });
      const persisted = res.schedule ?? draft.schedule;
      setDraft((prev) => ({
        ...prev,
        schedule: persisted,
        updatedAt: res.updatedAt ?? new Date().toISOString(),
        updatedByName: res.updatedByName ?? prev.updatedByName,
      }));
      if (typeof window !== "undefined") {
        window.dispatchEvent(
          new CustomEvent(SCHEDULE_UPDATED_EVENT, { detail: persisted }),
        );
      }
      showFeedback("success", res.message);
    } catch (err) {
      showFeedback(
        "error",
        err instanceof Error
          ? err.message
          : "Error al guardar el calendario CST.",
      );
    } finally {
      setSaving(false);
    }
  };

  const handleToggleAdmin = async (adminId: string, nextActive: boolean) => {
    try {
      const res = await mutateConfiguracion({
        action: "toggle_admin_active",
        adminId,
        isActive: nextActive,
      });
      setSnapshot((prev) => ({
        ...prev,
        admins: prev.admins.map((a) =>
          a.id === adminId ? { ...a, isActive: nextActive } : a,
        ),
      }));
      showFeedback("success", res.message);
    } catch (err) {
      showFeedback(
        "error",
        err instanceof Error
          ? err.message
          : "No se pudo actualizar el estado del administrador.",
      );
    }
  };

  const tabs: { id: ConfigTab; label: string; Icon: typeof Cpu }[] = [
    { id: "proveedores", label: "Proveedores y Límites", Icon: Cpu },
    { id: "agentes", label: "Agentes IA y Prompts", Icon: Bot },
    { id: "calendario", label: "Calendario (CST)", Icon: CalendarClock },
    { id: "notificaciones", label: "Notificaciones y Alertas", Icon: Bell },
    { id: "admins", label: "Administradores", Icon: Users },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-100 sm:text-2xl">
            Configuración · Parámetros del Estudio
          </h1>
          <p className="mt-0.5 text-xs text-slate-400">
            Integraciones, límites de presupuesto, calendario CST, alertas y
            control de administradores.
          </p>
          {demoMode && (
            <span className="mt-2 inline-flex items-center gap-1.5 rounded-full border border-emerald-500/40 bg-emerald-500/12 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-emerald-300">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
              Configuración demo · cambios locales
            </span>
          )}
        </div>

        {draft.updatedAt && (
          <span className="rounded-lg border border-slate-800 bg-[#101623] px-3 py-1.5 font-mono text-[11px] text-slate-400">
            Último ajuste: {formatTimeCST(draft.updatedAt) ?? "--:--"} CST
            {draft.updatedByName ? ` · ${draft.updatedByName}` : ""}
          </span>
        )}
      </div>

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
            className="rounded p-0.5 hover:bg-slate-800/60"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Navigation Tabs */}
      <div
        role="tablist"
        className="flex flex-wrap gap-1.5 rounded-2xl border border-slate-800/90 bg-[#101623] p-2.5"
      >
        {tabs.map(({ id, label, Icon }) => {
          const active = activeTab === id;
          return (
            <button
              key={id}
              role="tab"
              type="button"
              aria-selected={active}
              onClick={() => setActiveTab(id)}
              className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold transition ${
                active
                  ? "border-amber-500/40 bg-amber-500/15 text-amber-200"
                  : "border-transparent text-slate-400 hover:bg-slate-800/60 hover:text-slate-200"
              }`}
            >
              <Icon className="h-4 w-4" />
              <span>{label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: PROVEEDORES Y LÍMITES DE GASTO */}
      {activeTab === "proveedores" && (
        <div className="space-y-6">
          <section className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {snapshot.providers.map((prov) => {
              const isPaused = prov.status !== "habilitado";
              const isTesting = testingProviderKey === prov.id;
              const isToggling = togglingProviderKey === prov.id;
              const primaryParamEntry = Object.entries(prov.config ?? {}).find(
                ([, val]) => val !== "" && val !== null && val !== undefined,
              );

              return (
                <article
                  key={prov.id}
                  className={`flex flex-col justify-between rounded-2xl border p-4 transition ${
                    isPaused
                      ? "border-amber-500/35 bg-[#101623]/80"
                      : "border-slate-800/90 bg-[#101623]"
                  }`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h2 className="text-sm font-bold text-slate-100">
                          {prov.name}
                        </h2>
                        <p className="text-[11px] text-slate-400">
                          {prov.category}
                        </p>
                      </div>
                      <div className="flex flex-col items-end gap-1">
                        <span
                          className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[10px] font-bold uppercase ${
                            prov.configured
                              ? "border-emerald-500/40 bg-emerald-500/12 text-emerald-300"
                              : "border-amber-500/40 bg-amber-500/12 text-amber-200"
                          }`}
                        >
                          {prov.configured ? (
                            <CheckCircle2 className="h-3 w-3" />
                          ) : (
                            <XCircle className="h-3 w-3" />
                          )}
                          {prov.configured ? "Configurado" : "Pendiente"}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase ${
                            prov.status === "habilitado"
                              ? "bg-emerald-500/15 text-emerald-300"
                              : prov.status === "mantenimiento"
                                ? "bg-sky-500/15 text-sky-300"
                                : "bg-rose-500/15 text-rose-300"
                          }`}
                        >
                          {prov.status === "habilitado"
                            ? "Activo"
                            : prov.status === "mantenimiento"
                              ? "Mantenimiento"
                              : "Pausado"}
                        </span>
                      </div>
                    </div>

                    <div className="mt-3 space-y-1 rounded-xl border border-slate-800 bg-[#0b1019] p-2.5 text-[11px]">
                      <div className="flex justify-between gap-2">
                        <span className="text-slate-500">Credencial:</span>
                        <span className="font-mono text-slate-300">
                          {prov.maskedValue}
                          {prov.hasCustomCredential && (
                            <span className="ml-1 rounded bg-amber-500/15 px-1 text-[9px] text-amber-300">
                              rotada
                            </span>
                          )}
                        </span>
                      </div>
                      <div className="flex justify-between gap-2">
                        <span className="text-slate-500">Gasto registrado:</span>
                        <span className="font-mono text-amber-300">
                          {formatUsd(prov.monthSpendUsd)} ({prov.callsCount} ops)
                        </span>
                      </div>
                      {primaryParamEntry && (
                        <div className="flex justify-between gap-2">
                          <span className="text-slate-500">Parámetro:</span>
                          <span className="truncate font-mono text-slate-300">
                            {primaryParamEntry[0]}:{" "}
                            {String(primaryParamEntry[1])}
                          </span>
                        </div>
                      )}
                      {prov.lastConnectionStatus !== "untested" && (
                        <div className="flex items-center justify-between gap-2 border-t border-slate-800/80 pt-1">
                          <span className="text-slate-500">Conexión:</span>
                          <span
                            className={`truncate font-mono text-[10px] ${
                              prov.lastConnectionStatus === "ok"
                                ? "text-emerald-300"
                                : "text-rose-300"
                            }`}
                            title={prov.lastConnectionMessage ?? undefined}
                          >
                            {prov.lastConnectionStatus === "ok"
                              ? "OK"
                              : "Error"}
                            {prov.lastConnectionCheckedAt
                              ? ` · ${formatTimeCST(prov.lastConnectionCheckedAt) ?? "--:--"} CST`
                              : ""}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/80 pt-3">
                    <button
                      type="button"
                      onClick={() => void handleToggleProviderStatus(prov)}
                      disabled={isToggling}
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition disabled:opacity-50 ${
                        isPaused
                          ? "border-emerald-500/40 bg-emerald-500/12 text-emerald-200 hover:bg-emerald-500/20"
                          : "border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800"
                      }`}
                    >
                      {isPaused ? (
                        <PlayCircle className="h-3.5 w-3.5" />
                      ) : (
                        <PauseCircle className="h-3.5 w-3.5" />
                      )}
                      {isToggling
                        ? "Actualizando..."
                        : isPaused
                          ? "Activar"
                          : "Pausar"}
                    </button>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => void handleTestProvider(prov)}
                        disabled={isTesting}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-slate-200 hover:bg-slate-800 disabled:opacity-50"
                      >
                        <PlugZap className="h-3 w-3 text-amber-400" />
                        {isTesting ? "Probando..." : "Probar"}
                      </button>
                      <button
                        type="button"
                        onClick={() => openProviderModal(prov)}
                        className="inline-flex items-center gap-1 rounded-lg border border-amber-500/40 bg-amber-500/12 px-2.5 py-1 text-[11px] font-semibold text-amber-200 hover:bg-amber-500/20"
                      >
                        <Settings2 className="h-3 w-3" />
                        Configurar
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </section>

          <form
            onSubmit={handleSaveLimits}
            className="rounded-2xl border border-slate-800/90 bg-[#101623] p-5"
          >
            <h2 className="text-sm font-bold uppercase tracking-wider text-slate-100">
              Límites de Presupuesto y Reintentos
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              El worker evalúa estos límites antes y durante cada episodio:
              alerta al alcanzar el umbral y detiene nuevas generaciones al
              superar el presupuesto diario.
            </p>
            <div className="mt-4 grid gap-4 sm:grid-cols-3">
              <label className="block space-y-1.5 text-xs">
                <span className="font-semibold text-slate-300">
                  Límite diario por episodio (USD)
                </span>
                <input
                  type="number"
                  min={0.01}
                  step="0.5"
                  required
                  value={draft.dailyBudgetUsd}
                  onChange={(e) =>
                    setDraft((d) => ({
                      ...d,
                      dailyBudgetUsd: Number(e.target.value),
                    }))
                  }
                  className="w-full rounded-lg border border-slate-700 bg-[#0a0f18] px-3 py-2 font-mono text-slate-100 focus:border-amber-500/60 focus:outline-none"
                />
              </label>

              <label className="block space-y-1.5 text-xs">
                <span className="font-semibold text-slate-300">
                  Umbral de alerta de sobrecosto (%)
                </span>
                <input
                  type="number"
                  min={1}
                  max={100}
                  step={1}
                  required
                  value={draft.overBudgetAlertPercent}
                  onChange={(e) =>
                    setDraft((d) => ({
                      ...d,
                      overBudgetAlertPercent: Number(e.target.value),
                    }))
                  }
                  className="w-full rounded-lg border border-slate-700 bg-[#0a0f18] px-3 py-2 font-mono text-slate-100 focus:border-amber-500/60 focus:outline-none"
                />
              </label>

              <label className="block space-y-1.5 text-xs">
                <span className="font-semibold text-slate-300">
                  Máximo reintentos por cápsula (0–10)
                </span>
                <input
                  type="number"
                  min={0}
                  max={10}
                  step={1}
                  required
                  value={draft.maxRetriesPerCapsule}
                  onChange={(e) =>
                    setDraft((d) => ({
                      ...d,
                      maxRetriesPerCapsule: Number(e.target.value),
                    }))
                  }
                  className="w-full rounded-lg border border-slate-700 bg-[#0a0f18] px-3 py-2 font-mono text-slate-100 focus:border-amber-500/60 focus:outline-none"
                />
              </label>
            </div>

            {!limitsValidation.valid && (
              <div
                role="alert"
                className="mt-4 rounded-xl border border-rose-500/45 bg-rose-500/12 px-4 py-3 text-xs text-rose-200"
              >
                <div className="flex items-center gap-2 font-semibold text-rose-100">
                  <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400" />
                  <span>Valores de límites inválidos</span>
                </div>
                <ul className="mt-1.5 list-disc space-y-1 pl-5 text-[11px]">
                  {limitsValidation.errors.map((errMsg) => (
                    <li key={errMsg}>{errMsg}</li>
                  ))}
                </ul>
              </div>
            )}

            <div className="mt-5 flex justify-end border-t border-slate-800 pt-4">
              <button
                type="submit"
                disabled={saving || !limitsValidation.valid}
                className="inline-flex items-center gap-2 rounded-xl bg-amber-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-amber-400 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Save className="h-3.5 w-3.5" />
                {saving ? "Guardando..." : "Guardar límites"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* TAB: AGENTES IA Y PROMPTS (control manual + simulación) */}
      {activeTab === "agentes" && <AgentsPromptsTab />}

      {/* TAB 2: CALENDARIO OPERATIVO (CST) */}
      {activeTab === "calendario" && (
        <form
          onSubmit={handleSaveSchedule}
          className="rounded-2xl border border-slate-800/90 bg-[#101623] p-5"
        >
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold uppercase tracking-wider text-slate-100">
                Calendario Operativo Diario (America/Mexico_City · CST)
              </h2>
              <p className="mt-0.5 text-xs text-slate-400">
                Horarios críticos del worker nocturno, ventanas de control humano
                y emisión diaria. Secuencia obligatoria: Investigación &lt; Corte
                ≤ Render &lt; Límite maestro &lt; Alerta crítica &lt; Publicación
                &lt; Resumen diario.
              </p>
            </div>
            <span className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 font-mono text-[11px] font-semibold text-amber-200">
              Ciclo: {draft.schedule.researchTime}–{draft.schedule.publishTime}{" "}
              CST
            </span>
          </div>

          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {(
              [
                [
                  "researchTime",
                  "1. Investigación automática",
                  "Recolección de noticias y fuentes primarias",
                ],
                [
                  "editorialCutoffTime",
                  "2. Corte editorial (auto-retención)",
                  "Límite de selección humana antes de avance retenido",
                ],
                [
                  "renderStartTime",
                  "3. Inicio de renderizado",
                  "Generación de voces, cápsulas y ensamble",
                ],
                [
                  "readyDeadlineTime",
                  "4. Límite maestro listo para revisión",
                  "Maestro ensamblado con QA técnico aprobado",
                ],
                [
                  "criticalAlertTime",
                  "5. Alerta crítica de retraso",
                  "Dispara alerta WhatsApp y banner crítico en Panel",
                ],
                [
                  "publishTime",
                  "6. Publicación programada",
                  "Emisión oficial en canales autorizados con firma",
                ],
                [
                  "dailySummaryTime",
                  "7. Resumen diario operativo",
                  "Envío del reporte consolidado por correo (Resend)",
                ],
              ] as const
            ).map(([key, label, hint]) => (
              <label
                key={key}
                className="block rounded-xl border border-slate-800 bg-[#0b1019] p-3.5 text-xs"
              >
                <span className="font-semibold text-slate-200">{label}</span>
                <span className="mt-0.5 block text-[11px] text-slate-500">
                  {hint}
                </span>
                <input
                  type="time"
                  required
                  value={draft.schedule[key]}
                  onChange={(e) =>
                    setDraft((d) => ({
                      ...d,
                      schedule: { ...d.schedule, [key]: e.target.value },
                    }))
                  }
                  className="mt-2 w-full rounded-lg border border-slate-700 bg-[#090d14] px-3 py-1.5 font-mono text-sm font-bold text-amber-300 focus:border-amber-500/60 focus:outline-none"
                />
              </label>
            ))}
          </div>

          {!scheduleValidation.valid && (
            <div
              role="alert"
              className="mt-4 rounded-xl border border-rose-500/45 bg-rose-500/12 px-4 py-3 text-xs text-rose-200"
            >
              <div className="flex items-center gap-2 font-semibold text-rose-100">
                <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400" />
                <span>Orden cronológico inválido</span>
              </div>
              <ul className="mt-1.5 list-disc space-y-1 pl-5 text-[11px]">
                {scheduleValidation.errors.map((errMsg) => (
                  <li key={errMsg}>{errMsg}</li>
                ))}
              </ul>
            </div>
          )}

          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-800 pt-4">
            <span className="text-[11px] text-slate-400">
              Los cambios aplican en vivo al Panel, barra lateral y próximas
              fases del worker.
            </span>
            <button
              type="submit"
              disabled={saving || !scheduleValidation.valid}
              className="inline-flex items-center gap-2 rounded-xl bg-amber-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-amber-400 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Save className="h-3.5 w-3.5" />
              {saving ? "Guardando..." : "Guardar calendario CST"}
            </button>
          </div>
        </form>
      )}

      {/* TAB 3: NOTIFICACIONES Y REGLAS DE ALERTAS */}
      {activeTab === "notificaciones" && (
        <form
          onSubmit={handleSaveSettings}
          className="space-y-5 rounded-2xl border border-slate-800/90 bg-[#101623] p-5"
        >
          <div>
            <h2 className="text-sm font-bold uppercase tracking-wider text-slate-100">
              Notificaciones y Disparadores de Alerta
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              Destinatarios de escalamiento por WhatsApp y correo electrónico
              (Resend).
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block space-y-1.5 text-xs">
              <span className="font-semibold text-slate-300">
                Destinatarios WhatsApp (separados por coma)
              </span>
              <input
                type="text"
                value={draft.notifications.whatsappRecipients}
                onChange={(e) =>
                  setDraft((d) => ({
                    ...d,
                    notifications: {
                      ...d.notifications,
                      whatsappRecipients: e.target.value,
                    },
                  }))
                }
                placeholder="+5255..., +5255..."
                className="w-full rounded-lg border border-slate-700 bg-[#0a0f18] px-3 py-2 font-mono text-slate-100 placeholder:text-slate-600 focus:border-amber-500/60 focus:outline-none"
              />
            </label>

            <label className="block space-y-1.5 text-xs">
              <span className="font-semibold text-slate-300">
                Destinatarios Email Resend (separados por coma)
              </span>
              <input
                type="text"
                value={draft.notifications.emailRecipients}
                onChange={(e) =>
                  setDraft((d) => ({
                    ...d,
                    notifications: {
                      ...d.notifications,
                      emailRecipients: e.target.value,
                    },
                  }))
                }
                placeholder="admin@checanota.com, editor@checanota.com"
                className="w-full rounded-lg border border-slate-700 bg-[#0a0f18] px-3 py-2 text-slate-100 placeholder:text-slate-600 focus:border-amber-500/60 focus:outline-none"
              />
            </label>
          </div>

          <div className="grid gap-2.5 sm:grid-cols-2">
            {(
              [
                ["triggerQaFail", "Disparar alerta ante bloqueo técnico QA"],
                [
                  "triggerCutoff0430",
                  `Notificar avance automático por corte ${draft.schedule.editorialCutoffTime} CST`,
                ],
                [
                  "triggerDelay0645",
                  `Alerta crítica si episodio no está listo a las ${draft.schedule.criticalAlertTime} CST`,
                ],
                [
                  "triggerOverBudget",
                  "Alertar al superar umbral de presupuesto diario USD",
                ],
              ] as const
            ).map(([key, label]) => (
              <label
                key={key}
                className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-slate-800 bg-[#0b1019] p-3.5 text-xs text-slate-200"
              >
                <input
                  type="checkbox"
                  checked={draft.notifications[key]}
                  onChange={(e) =>
                    setDraft((d) => ({
                      ...d,
                      notifications: {
                        ...d.notifications,
                        [key]: e.target.checked,
                      },
                    }))
                  }
                  className="accent-amber-500"
                />
                <span>{label}</span>
              </label>
            ))}
          </div>

          <div className="flex justify-end border-t border-slate-800 pt-4">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-xl bg-amber-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-amber-400 disabled:opacity-50"
            >
              <Save className="h-3.5 w-3.5" />
              {saving ? "Guardando..." : "Guardar reglas de alerta"}
            </button>
          </div>
        </form>
      )}

      {/* TAB 4: ADMINISTRADORES Y BITÁCORA DE AUDITORÍA */}
      {activeTab === "admins" && (
        <div className="space-y-5">
          <section className="rounded-2xl border border-slate-800/90 bg-[#101623] p-5">
            <h2 className="text-sm font-bold uppercase tracking-wider text-slate-100">
              Administradores Autorizados ({snapshot.admins.length})
            </h2>
            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[600px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-800 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                    <th className="py-2.5 pr-4">Nombre</th>
                    <th className="py-2.5 pr-4">Correo</th>
                    <th className="py-2.5 pr-4">Estado</th>
                    <th className="py-2.5 pr-4">Última actualización</th>
                    <th className="py-2.5 text-right">Control</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {snapshot.admins.map((admin) => {
                    const isSelf = admin.id === snapshot.currentAdminId;
                    return (
                      <tr key={admin.id} className="hover:bg-slate-800/25">
                        <td className="py-3 pr-4 font-semibold text-slate-100">
                          {admin.fullName}{" "}
                          {isSelf && (
                            <span className="ml-1 rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] text-amber-300">
                              Tú
                            </span>
                          )}
                        </td>
                        <td className="py-3 pr-4 font-mono text-[11px] text-slate-300">
                          {admin.email}
                        </td>
                        <td className="py-3 pr-4">
                          <span
                            className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[10px] font-bold uppercase ${
                              admin.isActive
                                ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-200"
                                : "border-rose-500/40 bg-rose-500/12 text-rose-200"
                            }`}
                          >
                            <ShieldCheck className="h-3 w-3" />
                            {admin.isActive ? "Activo" : "Inactivo"}
                          </span>
                        </td>
                        <td className="py-3 pr-4 font-mono text-[11px] text-slate-400">
                          {formatTimeCST(admin.updatedAt) ?? "--:--"} CST
                        </td>
                        <td className="py-3 text-right">
                          {!isSelf && (
                            <button
                              type="button"
                              onClick={() =>
                                void handleToggleAdmin(
                                  admin.id,
                                  !admin.isActive,
                                )
                              }
                              className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-slate-200 hover:bg-slate-800"
                            >
                              {admin.isActive ? "Desactivar" : "Activar"}
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          <section className="rounded-2xl border border-slate-800/90 bg-[#101623] p-5">
            <h2 className="text-sm font-bold uppercase tracking-wider text-slate-100">
              Bitácora Reciente de Auditoría ({snapshot.recentAudit.length})
            </h2>
            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[600px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-800 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                    <th className="py-2 pr-4">Hora CST</th>
                    <th className="py-2 pr-4">Actor</th>
                    <th className="py-2 pr-4">Acción</th>
                    <th className="py-2">Entidad</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {snapshot.recentAudit.map((row) => (
                    <tr key={row.id} className="hover:bg-slate-800/25">
                      <td className="whitespace-nowrap py-2.5 pr-4 font-mono text-[11px] text-slate-400">
                        {formatTimeCST(row.createdAt) ?? "--:--"} CST
                      </td>
                      <td className="whitespace-nowrap py-2.5 pr-4 text-slate-200">
                        {row.actorName}
                      </td>
                      <td className="whitespace-nowrap py-2.5 pr-4 font-mono text-[11px] text-amber-300">
                        {row.action}
                      </td>
                      <td className="truncate py-2.5 font-mono text-[11px] text-slate-400">
                        {row.entityType}:{row.entityId.slice(0, 8)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* MODAL DE CONFIGURACIÓN DE PROVEEDOR */}
      {editingProvider && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Configurar ${editingProvider.name}`}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-xs"
        >
          <form
            onSubmit={handleSaveProviderConfig}
            className="w-full max-w-lg space-y-4 rounded-2xl border border-slate-700 bg-[#101623] p-5 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3 border-b border-slate-800 pb-3">
              <div>
                <h3 className="text-sm font-bold text-slate-100">
                  Configurar {editingProvider.name}
                </h3>
                <p className="text-[11px] text-slate-400">
                  {editingProvider.category}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingProvider(null)}
                aria-label="Cerrar modal"
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3">
              <label className="block space-y-1 text-xs">
                <span className="font-semibold text-slate-300">
                  Estado operativo
                </span>
                <select
                  value={providerDraftStatus}
                  onChange={(e) =>
                    setProviderDraftStatus(
                      e.target.value as ProviderOperationalStatus,
                    )
                  }
                  className="w-full rounded-lg border border-slate-700 bg-[#0a0f18] px-3 py-2 text-slate-100 focus:border-amber-500/60 focus:outline-none"
                >
                  <option value="habilitado">Habilitado (Operación normal)</option>
                  <option value="pausado">Pausado (Bloquear llamadas)</option>
                  <option value="mantenimiento">Modo mantenimiento</option>
                </select>
              </label>

              {(
                PROVIDER_CATALOG_BY_KEY.get(editingProvider.id)?.fields ?? []
              ).map((field) => {
                const rawVal = providerDraftConfig[field.key];
                if (field.type === "boolean") {
                  return (
                    <label
                      key={field.key}
                      className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-slate-800 bg-[#0b1019] p-3 text-xs text-slate-200"
                    >
                      <input
                        type="checkbox"
                        checked={Boolean(rawVal)}
                        onChange={(e) =>
                          setProviderDraftConfig((prev) => ({
                            ...prev,
                            [field.key]: e.target.checked,
                          }))
                        }
                        className="accent-amber-500"
                      />
                      <span>{field.label}</span>
                    </label>
                  );
                }

                if (field.type === "select") {
                  return (
                    <label key={field.key} className="block space-y-1 text-xs">
                      <span className="font-semibold text-slate-300">
                        {field.label}
                      </span>
                      <select
                        value={String(rawVal ?? "")}
                        onChange={(e) =>
                          setProviderDraftConfig((prev) => ({
                            ...prev,
                            [field.key]: e.target.value,
                          }))
                        }
                        className="w-full rounded-lg border border-slate-700 bg-[#0a0f18] px-3 py-2 text-slate-100 focus:border-amber-500/60 focus:outline-none"
                      >
                        {(field.options ?? []).map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </label>
                  );
                }

                return (
                  <label key={field.key} className="block space-y-1 text-xs">
                    <span className="font-semibold text-slate-300">
                      {field.label}
                    </span>
                    <input
                      type={field.type === "number" ? "number" : "text"}
                      step={field.step}
                      min={field.min}
                      max={field.max}
                      placeholder={field.placeholder}
                      value={
                        rawVal === undefined || rawVal === null
                          ? ""
                          : String(rawVal)
                      }
                      onChange={(e) =>
                        setProviderDraftConfig((prev) => ({
                          ...prev,
                          [field.key]:
                            field.type === "number"
                              ? Number(e.target.value)
                              : e.target.value,
                        }))
                      }
                      className="w-full rounded-lg border border-slate-700 bg-[#0a0f18] px-3 py-2 font-mono text-slate-100 placeholder:text-slate-600 focus:border-amber-500/60 focus:outline-none"
                    />
                  </label>
                );
              })}

              {PROVIDER_CATALOG_BY_KEY.get(editingProvider.id)
                ?.supportsCredentialRotation && (
                <div className="rounded-xl border border-slate-800 bg-[#0b1019] p-3.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-slate-200">
                      <KeyRound className="h-3.5 w-3.5 text-amber-400" />
                      {
                        PROVIDER_CATALOG_BY_KEY.get(editingProvider.id)
                          ?.credentialLabel
                      }
                    </span>
                    <span className="font-mono text-[10px] text-slate-400">
                      Actual: {editingProvider.maskedValue}
                    </span>
                  </div>
                  <input
                    type="password"
                    autoComplete="new-password"
                    value={providerDraftCredential}
                    onChange={(e) => setProviderDraftCredential(e.target.value)}
                    placeholder={
                      PROVIDER_CATALOG_BY_KEY.get(editingProvider.id)
                        ?.credentialPlaceholder
                    }
                    className="mt-2 w-full rounded-lg border border-slate-700 bg-[#090d14] px-3 py-2 font-mono text-xs text-amber-200 placeholder:text-slate-600 focus:border-amber-500/60 focus:outline-none"
                  />
                  <p className="mt-1.5 text-[10px] text-slate-500">
                    Déjalo vacío para conservar la credencial actual. Las claves
                    nuevas se cifran en servidor (AES-256-GCM) y nunca se
                    vuelven a mostrar en texto plano.
                  </p>
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2 border-t border-slate-800 pt-3">
              <button
                type="button"
                onClick={() => setEditingProvider(null)}
                className="rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2 text-xs font-semibold text-slate-300 hover:bg-slate-800"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={savingProvider}
                className="inline-flex items-center gap-2 rounded-xl bg-amber-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-amber-400 disabled:opacity-50"
              >
                <Save className="h-3.5 w-3.5" />
                {savingProvider ? "Guardando..." : "Guardar proveedor"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
