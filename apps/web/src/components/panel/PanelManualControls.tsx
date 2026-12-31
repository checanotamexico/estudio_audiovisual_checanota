"use client";

/**
 * Barra de control manual del Panel de Control.
 * Permite crear el episodio del día y avanzar el ciclo sin esperar a los
 * workers. Todas las acciones operan sobre el estado local/demo.
 */

import {
  FastForward,
  Plus,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
} from "lucide-react";

interface PanelManualControlsProps {
  demoMode: boolean;
  hasEpisode: boolean;
  cycleComplete: boolean;
  qaBlocked: boolean;
  onCrearEpisodio: () => void;
  onAvanzarEtapa: () => void;
  onToggleQa: () => void;
  onRestablecer: () => void;
}

export function PanelManualControls({
  demoMode,
  hasEpisode,
  cycleComplete,
  qaBlocked,
  onCrearEpisodio,
  onAvanzarEtapa,
  onToggleQa,
  onRestablecer,
}: PanelManualControlsProps) {
  return (
    <section
      aria-label="Controles manuales del ciclo"
      className="rounded-2xl border border-[#FF6B2B]/25 bg-gradient-to-r from-[#171f33] via-[#121a2b] to-[#101623] p-4 shadow-lg sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex min-w-0 items-start gap-3">
          <span className="mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#FF6B2B]/35 bg-[#FF6B2B]/15 text-[#FF8A50]">
            <SlidersHorizontal className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm font-extrabold uppercase tracking-wider text-slate-50">
                Control manual del ciclo
              </h2>
              <span
                className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${
                  demoMode
                    ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
                    : "border-sky-500/40 bg-sky-500/15 text-sky-300"
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${demoMode ? "bg-emerald-400" : "bg-sky-400"}`}
                />
                {demoMode ? "Demo local · sin workers" : "Vista conectada · acciones locales"}
              </span>
            </div>
            <p className="mt-1 max-w-2xl text-xs leading-relaxed text-slate-400">
              El operador puede intervenir en cualquier momento: crea el
              episodio, ejecuta cada etapa o simula un bloqueo de QA. Los
              cambios se reflejan al instante y se guardan en este navegador.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onToggleQa}
            aria-pressed={qaBlocked}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-bold transition active:scale-[0.98] ${
              qaBlocked
                ? "border-emerald-500/45 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25"
                : "border-rose-500/40 bg-rose-500/10 text-rose-200 hover:bg-rose-500/20"
            }`}
            title={
              qaBlocked
                ? "Limpia el bloqueo de QA y aprueba el maestro"
                : "Simula un fallo de QA para ver el centro de alertas"
            }
          >
            {qaBlocked ? (
              <ShieldCheck className="h-3.5 w-3.5" />
            ) : (
              <ShieldAlert className="h-3.5 w-3.5" />
            )}
            {qaBlocked ? "Resolver QA" : "Simular bloqueo QA"}
          </button>

          <button
            type="button"
            onClick={onRestablecer}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900/70 px-3 py-2 text-xs font-semibold text-slate-300 transition hover:border-slate-600 hover:bg-slate-800 active:scale-[0.98]"
            title="Restablece el panel con datos de demostración"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Restablecer demo
          </button>

          <button
            type="button"
            onClick={onAvanzarEtapa}
            disabled={!hasEpisode || cycleComplete}
            className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400/45 bg-amber-500/15 px-3 py-2 text-xs font-bold text-amber-200 transition hover:bg-amber-500/25 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45"
            title="Ejecuta la siguiente etapa pendiente del ciclo"
          >
            <FastForward className="h-3.5 w-3.5" />
            {cycleComplete ? "Ciclo completado" : "Avanzar etapa"}
          </button>

          <button
            type="button"
            onClick={onCrearEpisodio}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#FF6B2B] px-3.5 py-2 text-xs font-extrabold text-[#132238] shadow-md shadow-[#FF6B2B]/20 transition hover:bg-[#ff7d44] active:scale-[0.98]"
            title="Crea el episodio de hoy y reinicia el ciclo manual"
          >
            <Plus className="h-4 w-4" strokeWidth={2.75} />
            Crear Nuevo Episodio Hoy
          </button>
        </div>
      </div>
    </section>
  );
}
