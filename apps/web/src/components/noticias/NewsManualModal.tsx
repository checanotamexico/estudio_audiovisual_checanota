"use client";

/**
 * Modal rápido para agregar o editar una noticia manual en la demo.
 * Se monta con `key` por noticia, por lo que el estado inicial nace de props.
 */

import { useState } from "react";
import { Newspaper, X } from "lucide-react";
import type { NewsItemRecord } from "@/lib/supabase/noticias";
import type { ManualNewsFields } from "@/data/demo/noticiasDemo";

interface NewsManualModalProps {
  initial?: NewsItemRecord | null;
  onClose: () => void;
  onSubmit: (fields: ManualNewsFields) => void;
}

const CATEGORY_OPTIONS = [
  "Nacional",
  "Internacional",
  "Economía",
  "Ciencia",
  "Tecnología",
  "Deportes",
  "Cultura",
  "Clima",
  "Movilidad",
  "Verificación",
  "General",
];

export function NewsManualModal({
  initial,
  onClose,
  onSubmit,
}: NewsManualModalProps) {
  const [headline, setHeadline] = useState(initial?.headline ?? "");
  const [sourceName, setSourceName] = useState(initial?.sourceName ?? "");
  const [category, setCategory] = useState(initial?.region ?? "Nacional");
  const [sourceUrl, setSourceUrl] = useState(
    initial?.sourceUrl?.startsWith("https://") &&
      !initial.sourceUrl.includes("checanota")
      ? initial.sourceUrl
      : "",
  );
  const [summary, setSummary] = useState(initial?.summary ?? "");
  const [isTragic, setIsTragic] = useState(initial?.isTragic ?? false);
  const [error, setError] = useState("");

  const isEdit = Boolean(initial);

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!headline.trim()) {
      setError("El título de la noticia es obligatorio.");
      return;
    }
    if (!sourceName.trim()) {
      setError("Indica el nombre de la fuente.");
      return;
    }
    onSubmit({
      headline,
      sourceName,
      category,
      sourceUrl: sourceUrl.trim() || undefined,
      summary: summary.trim() || undefined,
      isTragic,
    });
  };

  const inputClass =
    "w-full rounded-lg border border-slate-700 bg-[#0a0f18] px-3 py-2 text-xs text-slate-100 placeholder:text-slate-600 focus:border-amber-500/60 focus:outline-none";
  const labelClass =
    "block space-y-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-400";

  return (
    <div
      className="fixed inset-0 z-[80] flex items-end justify-center bg-[#05080f]/75 p-0 backdrop-blur-sm sm:items-center sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label={isEdit ? "Editar noticia" : "Agregar noticia manual"}
      onClick={onClose}
    >
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[92vh] w-full max-w-lg flex-col overflow-hidden rounded-t-2xl border border-slate-700/80 bg-[#101623] shadow-2xl sm:rounded-2xl"
      >
        <div className="flex items-center justify-between gap-3 border-b border-slate-800 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-amber-500/35 bg-amber-500/15 text-amber-300">
              <Newspaper className="h-4 w-4" />
            </span>
            <div>
              <h2 className="text-sm font-extrabold text-slate-50">
                {isEdit ? "Editar noticia" : "Agregar Noticia Manual"}
              </h2>
              <p className="text-[11px] text-slate-400">
                Captura humana · disponible al instante en la bandeja
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-800 hover:text-slate-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-3.5 overflow-y-auto px-5 py-4">
          <label className={labelClass}>
            Título / titular
            <input
              type="text"
              value={headline}
              onChange={(e) => setHeadline(e.target.value)}
              placeholder="Ej. Autoridades anuncian nuevo operativo de verificación..."
              className={inputClass}
              autoFocus
            />
          </label>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className={labelClass}>
              Fuente
              <input
                type="text"
                value={sourceName}
                onChange={(e) => setSourceName(e.target.value)}
                placeholder="Ej. Agencia México"
                className={inputClass}
              />
            </label>
            <label className={labelClass}>
              Categoría
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className={inputClass}
              >
                {CATEGORY_OPTIONS.map((c) => (
                  <option key={c} value={c} className="bg-slate-900">
                    {c}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <label className={labelClass}>
            URL de la fuente (opcional)
            <input
              type="url"
              value={sourceUrl}
              onChange={(e) => setSourceUrl(e.target.value)}
              placeholder="https://..."
              className={inputClass}
            />
          </label>

          <label className={labelClass}>
            Resumen
            <textarea
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              rows={4}
              placeholder="Resume los hechos verificados, cifras y contexto..."
              className={`${inputClass} resize-y leading-relaxed`}
            />
          </label>

          <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-rose-500/30 bg-rose-500/8 px-3 py-2.5 text-xs font-semibold text-rose-200">
            <input
              type="checkbox"
              checked={isTragic}
              onChange={(e) => setIsTragic(e.target.checked)}
              className="h-4 w-4 accent-rose-500"
            />
            Nota sensible / luctuosa (activar tono sobrio obligatorio)
          </label>

          {error && (
            <p
              role="alert"
              className="rounded-lg border border-rose-500/40 bg-rose-500/12 px-3 py-2 text-[11px] font-semibold text-rose-200"
            >
              {error}
            </p>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-slate-800 px-5 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-700 bg-slate-900/70 px-4 py-2 text-xs font-semibold text-slate-300 transition hover:bg-slate-800"
          >
            Cancelar
          </button>
          <button
            type="submit"
            className="rounded-xl bg-[#FF6B2B] px-5 py-2 text-xs font-extrabold text-[#132238] shadow-md shadow-[#FF6B2B]/20 transition hover:bg-[#ff7d44]"
          >
            {isEdit ? "Guardar cambios" : "Agregar a la bandeja"}
          </button>
        </div>
      </form>
    </div>
  );
}
