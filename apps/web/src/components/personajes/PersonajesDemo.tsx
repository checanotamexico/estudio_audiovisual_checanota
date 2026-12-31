"use client";

/**
 * Personajes · Modo Demo
 * Catálogo editable de personajes/voces con prueba de voz simulada.
 * Persiste en el demoStore (localStorage).
 */

import { useState } from "react";
import {
  Mic,
  Pencil,
  Plus,
  Power,
  Save,
  Volume2,
  X,
} from "lucide-react";
import {
  demoActions,
  useDemoCharacters,
} from "@/data/demo/demoStore";
import type { DemoCharacter } from "@/data/demo/productionDemo";

interface FormState {
  name: string;
  role: string;
  voiceName: string;
  style: string;
  sampleText: string;
  active: boolean;
}

const EMPTY_FORM: FormState = {
  name: "",
  role: "",
  voiceName: "Voz por definir",
  style: "",
  sampleText: "",
  active: true,
};

export function PersonajesDemo() {
  const characters = useDemoCharacters();
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [testingId, setTestingId] = useState<string | null>(null);
  const [playingId, setPlayingId] = useState<string | null>(null);

  const openAdd = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setModalOpen(true);
  };

  const openEdit = (c: DemoCharacter) => {
    setEditingId(c.id);
    setForm({
      name: c.name,
      role: c.role,
      voiceName: c.voiceName,
      style: c.style,
      sampleText: c.sampleText,
      active: c.active,
    });
    setModalOpen(true);
  };

  const save = () => {
    if (!form.name.trim()) return;
    if (editingId) {
      demoActions.saveCharacters(
        characters.map((c) => (c.id === editingId ? { ...c, ...form } : c)),
      );
    } else {
      const newChar: DemoCharacter = {
        id: `char-${Date.now()}`,
        voiceId: `demo-voice-${Date.now()}`,
        ...form,
      };
      demoActions.saveCharacters([newChar, ...characters]);
    }
    setModalOpen(false);
  };

  const toggleActive = (c: DemoCharacter) => {
    demoActions.saveCharacters(
      characters.map((x) =>
        x.id === c.id ? { ...x, active: !x.active } : x,
      ),
    );
  };

  const testVoice = (c: DemoCharacter) => {
    setTestingId(c.id);
    setPlayingId(null);
    window.setTimeout(() => {
      setTestingId(null);
      setPlayingId(c.id);
      window.setTimeout(() => setPlayingId((cur) => (cur === c.id ? null : cur)), 2600);
    }, 900);
  };

  const inputCls =
    "w-full rounded-lg border border-slate-700 bg-[#0a0f18] px-3 py-2 text-xs text-slate-100 placeholder:text-slate-600 focus:border-amber-500/60 focus:outline-none";
  const labelCls =
    "block space-y-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-400";

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-100 sm:text-2xl">
            Elenco y Voces
          </h1>
          <p className="mt-0.5 text-xs text-slate-400">
            Gestiona fichas de personajes, voz asignada y pruebas de locución.
            Los cambios se guardan en este navegador.
          </p>
        </div>
        <button
          type="button"
          onClick={openAdd}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#FF6B2B] px-3.5 py-2 text-xs font-extrabold text-[#132238] shadow-md shadow-[#FF6B2B]/20 transition hover:bg-[#ff7d44]"
        >
          <Plus className="h-4 w-4" strokeWidth={2.75} />
          Agregar Personaje
        </button>
      </div>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {characters.map((c) => (
          <article
            key={c.id}
            className={`flex flex-col rounded-2xl border p-5 transition ${
              c.active
                ? "border-slate-800/90 bg-[#101623]"
                : "border-slate-800/70 bg-[#0d1320] opacity-75"
            }`}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-amber-500/30 bg-amber-500/12 font-display text-sm font-extrabold text-amber-300">
                  {c.name
                    .split(" ")
                    .map((w) => w[0])
                    .slice(0, 2)
                    .join("")}
                </span>
                <div>
                  <h2 className="text-sm font-extrabold text-slate-50">
                    {c.name}
                  </h2>
                  <p className="text-[11px] text-amber-300/90">{c.role}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => toggleActive(c)}
                title={c.active ? "Pausar personaje" : "Activar personaje"}
                className={`rounded-lg border p-1.5 transition ${
                  c.active
                    ? "border-emerald-500/40 bg-emerald-500/12 text-emerald-300"
                    : "border-slate-700 bg-slate-900 text-slate-500"
                }`}
              >
                <Power className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="mt-3 space-y-1.5 text-[11px] text-slate-400">
              <p className="flex items-center gap-1.5">
                <Mic className="h-3.5 w-3.5 text-sky-400" />
                <span className="font-semibold text-slate-300">
                  {c.voiceName}
                </span>
                <span className="font-mono text-slate-600">{c.voiceId}</span>
              </p>
              <p className="leading-relaxed">{c.style}</p>
            </div>

            <div className="mt-3 rounded-xl border border-slate-800 bg-[#0b1019] p-3">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Muestra de voz
              </p>
              <p className="mt-1 line-clamp-3 text-[11px] italic leading-relaxed text-slate-300">
                “{c.sampleText}”
              </p>
              {(testingId === c.id || playingId === c.id) && (
                <div className="mt-2 flex h-6 items-end gap-0.5">
                  {Array.from({ length: 22 }).map((_, i) => (
                    <span
                      key={i}
                      className={`w-1 rounded-sm ${playingId === c.id ? "bg-amber-400" : "bg-slate-600"}`}
                      style={{
                        height: `${20 + ((i * 37) % 80)}%`,
                        animation:
                          playingId === c.id
                            ? `pulse 0.7s ease-in-out ${i * 0.04}s infinite alternate`
                            : undefined,
                      }}
                    />
                  ))}
                </div>
              )}
            </div>

            <div className="mt-4 flex items-center gap-2">
              <button
                type="button"
                onClick={() => testVoice(c)}
                disabled={testingId === c.id}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-sky-500/40 bg-sky-500/12 px-3 py-2 text-[11px] font-bold text-sky-200 transition hover:bg-sky-500/22 disabled:opacity-60"
              >
                {testingId === c.id ? (
                  <Volume2 className="h-3.5 w-3.5 animate-pulse" />
                ) : (
                  <Volume2 className="h-3.5 w-3.5" />
                )}
                {testingId === c.id
                  ? "Sintetizando..."
                  : playingId === c.id
                    ? "Reproduciendo..."
                    : "Probar voz (Simulado)"}
              </button>
              <button
                type="button"
                onClick={() => openEdit(c)}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900/70 px-3 py-2 text-[11px] font-bold text-slate-200 transition hover:bg-slate-800"
              >
                <Pencil className="h-3.5 w-3.5" />
                Editar
              </button>
            </div>
          </article>
        ))}
      </div>

      {modalOpen && (
        <div
          className="fixed inset-0 z-[80] flex items-end justify-center bg-[#05080f]/75 backdrop-blur-sm sm:items-center sm:p-6"
          role="dialog"
          aria-modal="true"
          onClick={() => setModalOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-2xl border border-slate-700/80 bg-[#101623] p-5 shadow-2xl sm:rounded-2xl"
          >
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-sm font-extrabold text-slate-50">
                {editingId ? "Editar personaje" : "Nuevo personaje"}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Cerrar"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3.5">
              <label className={labelCls}>
                Nombre
                <input
                  className={inputCls}
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="Ej. Gatalina Ríos"
                />
              </label>
              <label className={labelCls}>
                Rol / descripción del cargo
                <input
                  className={inputCls}
                  value={form.role}
                  onChange={(e) => setForm({ ...form, role: e.target.value })}
                  placeholder="Conductora principal"
                />
              </label>
              <label className={labelCls}>
                Voz asignada
                <input
                  className={inputCls}
                  value={form.voiceName}
                  onChange={(e) =>
                    setForm({ ...form, voiceName: e.target.value })
                  }
                  placeholder="Voz cálida · Español CDMX"
                />
              </label>
              <label className={labelCls}>
                Estilo de actuación
                <textarea
                  className={`${inputCls} resize-y`}
                  rows={2}
                  value={form.style}
                  onChange={(e) => setForm({ ...form, style: e.target.value })}
                />
              </label>
              <label className={labelCls}>
                Texto de muestra
                <textarea
                  className={`${inputCls} resize-y`}
                  rows={3}
                  value={form.sampleText}
                  onChange={(e) =>
                    setForm({ ...form, sampleText: e.target.value })
                  }
                />
              </label>
              <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-200">
                <input
                  type="checkbox"
                  checked={form.active}
                  onChange={(e) => setForm({ ...form, active: e.target.checked })}
                  className="h-4 w-4 accent-amber-500"
                />
                Personaje activo en el elenco
              </label>
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-xl border border-slate-700 px-4 py-2 text-xs font-semibold text-slate-300 hover:bg-slate-800"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={save}
                disabled={!form.name.trim()}
                className="inline-flex items-center gap-2 rounded-xl bg-amber-500 px-5 py-2 text-xs font-extrabold text-slate-950 hover:bg-amber-400 disabled:opacity-50"
              >
                <Save className="h-3.5 w-3.5" />
                Guardar ficha
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
