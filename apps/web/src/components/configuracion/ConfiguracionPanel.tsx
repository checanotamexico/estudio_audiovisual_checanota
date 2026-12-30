"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Bell,
  CalendarClock,
  CheckCircle2,
  Cpu,
  Save,
  ShieldCheck,
  Users,
  X,
  XCircle,
} from "lucide-react";
import { formatTimeCST } from "@/lib/supabase/panel";
import {
  mutateConfiguracion,
  type ConfiguracionSnapshot,
  type StudioSystemSettings,
} from "@/lib/supabase/configuracion";
import {
  SCHEDULE_UPDATED_EVENT,
  validateOperationalSchedule,
} from "@/lib/supabase/schedule";

interface ConfiguracionPanelProps {
  initialSnapshot: ConfiguracionSnapshot;
}

type ConfigTab = "proveedores" | "calendario" | "notificaciones" | "admins";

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
}: ConfiguracionPanelProps) {
  const [snapshot, setSnapshot] =
    useState<ConfiguracionSnapshot>(initialSnapshot);
  const [activeTab, setActiveTab] = useState<ConfigTab>("proveedores");
  const [draft, setDraft] = useState<StudioSystemSettings>(
    initialSnapshot.settings,
  );
  const [saving, setSaving] = useState(false);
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
        <form onSubmit={handleSaveSettings} className="space-y-6">
          <section className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {snapshot.providers.map((prov) => (
              <article
                key={prov.id}
                className="rounded-2xl border border-slate-800/90 bg-[#101623] p-4"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-bold text-slate-100">
                      {prov.name}
                    </h2>
                    <p className="text-[11px] text-slate-400">
                      {prov.category}
                    </p>
                  </div>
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
                </div>

                <div className="mt-3 space-y-1 rounded-xl border border-slate-800 bg-[#0b1019] p-2.5 text-[11px]">
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-500">Credencial:</span>
                    <span className="font-mono text-slate-300">
                      {prov.maskedValue}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-500">Gasto registrado:</span>
                    <span className="font-mono text-amber-300">
                      {formatUsd(prov.monthSpendUsd)} ({prov.callsCount} ops)
                    </span>
                  </div>
                </div>
              </article>
            ))}
          </section>

          <section className="rounded-2xl border border-slate-800/90 bg-[#101623] p-5">
            <h2 className="text-sm font-bold uppercase tracking-wider text-slate-100">
              Límites de Presupuesto y Reintentos
            </h2>
            <div className="mt-4 grid gap-4 sm:grid-cols-3">
              <label className="block space-y-1.5 text-xs">
                <span className="font-semibold text-slate-300">
                  Límite diario por episodio (USD)
                </span>
                <input
                  type="number"
                  min={1}
                  step="0.5"
                  value={draft.dailyBudgetUsd}
                  onChange={(e) =>
                    setDraft((d) => ({
                      ...d,
                      dailyBudgetUsd: Number(e.target.value) || 1,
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
                  min={10}
                  max={100}
                  value={draft.overBudgetAlertPercent}
                  onChange={(e) =>
                    setDraft((d) => ({
                      ...d,
                      overBudgetAlertPercent: Number(e.target.value) || 85,
                    }))
                  }
                  className="w-full rounded-lg border border-slate-700 bg-[#0a0f18] px-3 py-2 font-mono text-slate-100 focus:border-amber-500/60 focus:outline-none"
                />
              </label>

              <label className="block space-y-1.5 text-xs">
                <span className="font-semibold text-slate-300">
                  Máximo reintentos por cápsula
                </span>
                <input
                  type="number"
                  min={1}
                  max={10}
                  value={draft.maxRetriesPerCapsule}
                  onChange={(e) =>
                    setDraft((d) => ({
                      ...d,
                      maxRetriesPerCapsule: Number(e.target.value) || 3,
                    }))
                  }
                  className="w-full rounded-lg border border-slate-700 bg-[#0a0f18] px-3 py-2 font-mono text-slate-100 focus:border-amber-500/60 focus:outline-none"
                />
              </label>
            </div>

            <div className="mt-5 flex justify-end border-t border-slate-800 pt-4">
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 rounded-xl bg-amber-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-amber-400 disabled:opacity-50"
              >
                <Save className="h-3.5 w-3.5" />
                {saving ? "Guardando..." : "Guardar límites"}
              </button>
            </div>
          </section>
        </form>
      )}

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
    </div>
  );
}
