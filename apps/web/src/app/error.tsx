"use client";

import { useEffect } from "react";
import { AlertTriangle, RefreshCw } from "lucide-react";

export default function PanelError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("[PanelError]", error);
  }, [error]);

  return (
    <div className="flex min-h-[60vh] items-center justify-center">
      <div className="w-full max-w-md rounded-2xl border border-rose-500/35 bg-[#101623] p-6 text-center shadow-xl">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-rose-500/15 text-rose-400 ring-1 ring-rose-500/30">
          <AlertTriangle className="h-6 w-6" />
        </div>
        <h2 className="mt-4 text-base font-bold text-slate-100">
          No se pudo cargar el Panel de Control
        </h2>
        <p className="mt-2 text-xs text-slate-400">
          {error.message ||
            "Ocurrió un error al consultar la base de datos en Supabase. Verifica tu conexión e inténtalo nuevamente."}
        </p>
        <button
          type="button"
          onClick={reset}
          className="mt-5 inline-flex items-center gap-2 rounded-lg bg-amber-500 px-4 py-2 text-xs font-semibold text-slate-950 transition hover:bg-amber-400"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Reintentar conexión
        </button>
      </div>
    </div>
  );
}
