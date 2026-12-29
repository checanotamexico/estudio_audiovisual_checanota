import Link from "next/link";
import { ArrowLeft, Layers } from "lucide-react";

interface ModulePlaceholderProps {
  title: string;
  group: "Operación" | "Control";
  description: string;
}

export function ModulePlaceholder({
  title,
  group,
  description,
}: ModulePlaceholderProps) {
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="inline-block rounded-md border border-slate-800 bg-slate-900 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400">
            {group}
          </span>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-100">
            {title}
          </h1>
          <p className="mt-1 text-xs text-slate-400">{description}</p>
        </div>

        <Link
          href="/"
          className="inline-flex items-center gap-2 rounded-lg border border-slate-800 bg-[#101623] px-3.5 py-2 text-xs font-semibold text-slate-200 transition hover:border-slate-700 hover:bg-slate-800/80"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Volver al Panel
        </Link>
      </div>

      <section className="rounded-2xl border border-slate-800/90 bg-[#101623] p-8 text-center">
        <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-amber-500/15 text-amber-300 ring-1 ring-amber-500/30">
          <Layers className="h-5 w-5" />
        </div>
        <h2 className="mt-4 text-sm font-bold text-slate-100">
          Módulo {title} listo para integración
        </h2>
        <p className="mx-auto mt-1.5 max-w-md text-xs text-slate-400">
          La ruta y la navegación principal de producción están activas. Este
          módulo se conectará en el siguiente paso directamente a Supabase sin
          datos simulados.
        </p>
      </section>
    </div>
  );
}
