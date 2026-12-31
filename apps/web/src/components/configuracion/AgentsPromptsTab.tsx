"use client";

/**
 * Pestaña "Agentes IA y Prompts" de Configuración.
 * - Lista de agentes del estudio.
 * - Editor de prompt de sistema / plantilla de usuario.
 * - Selector de proveedor y modelo + temperatura + habilitado.
 * - Consola de prueba simulada (sin llamadas reales en esta fase).
 * Todo persiste en el store demo (localStorage).
 */

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Bot,
  CheckCircle2,
  Cpu,
  FlaskConical,
  LoaderCircle,
  Play,
  Power,
  RotateCcw,
  Save,
  Sparkles,
} from "lucide-react";
import { useDemoStore } from "@/data/demo/demoStore";
import {
  AI_PROVIDER_CATALOG,
  createDefaultAgents,
  modelsForProvider,
  providerName,
  simulateAgentRun,
  type AgentPromptConfig,
  type AgentTestResult,
  type AiProviderId,
} from "@/data/demo/agentsDemo";

const SAMPLE_INPUT = `Fecha: hoy (CST).
Temas de ejemplo:
1) Autoridades presentan avance del programa de verificación de fuentes.
2) Reporte del clima: frente frío en el norte del país.
3) Selección de 6 notas para el MICHINOTICIERO de esta noche.
Genera tu salida según tus instrucciones.`;

function cloneAgent(agent: AgentPromptConfig): AgentPromptConfig {
  return { ...agent };
}

export function AgentsPromptsTab() {
  const { agents, saveAgent, resetAgents } = useDemoStore();

  const [selectedId, setSelectedId] = useState<string>(agents[0]?.id ?? "");
  const selected = useMemo(
    () => agents.find((a) => a.id === selectedId) ?? agents[0],
    [agents, selectedId],
  );

  const [draft, setDraft] = useState<AgentPromptConfig | null>(
    selected ? cloneAgent(selected) : null,
  );
  const [draftSourceId, setDraftSourceId] = useState<string>(
    selected?.id ?? "",
  );
  const [savedFlash, setSavedFlash] = useState(false);
  const [testOpen, setTestOpen] = useState(false);
  const [testInput, setTestInput] = useState(SAMPLE_INPUT);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<AgentTestResult | null>(null);
  const testTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const flashTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (testTimerRef.current) clearTimeout(testTimerRef.current);
      if (flashTimerRef.current) clearTimeout(flashTimerRef.current);
    };
  }, []);

  // Patrón React "ajustar estado durante el render": al cambiar el agente
  // seleccionado, se reemplaza el borrador antes de pintar (sin efecto en cascada).
  if (selected && selected.id !== draftSourceId) {
    setDraftSourceId(selected.id);
    setDraft(cloneAgent(selected));
    setTestResult(null);
    setTesting(false);
  }

  if (!selected || !draft) {
    return (
      <div className="rounded-2xl border border-slate-800/90 bg-[#101623] p-8 text-center text-xs text-slate-400">
        No hay agentes configurados. Restablece el catálogo demo para continuar.
        <div className="mt-4">
          <button
            type="button"
            onClick={resetAgents}
            className="inline-flex items-center gap-2 rounded-xl bg-amber-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-amber-400"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Restablecer agentes
          </button>
        </div>
      </div>
    );
  }

  const isDirty =
    JSON.stringify({ ...draft, updatedAt: null }) !==
    JSON.stringify({ ...selected, updatedAt: null });

  const updateDraft = (patch: Partial<AgentPromptConfig>) => {
    setDraft((prev) => (prev ? { ...prev, ...patch } : prev));
  };

  const handleProviderChange = (provider: AiProviderId) => {
    const firstModel = modelsForProvider(provider)[0]?.id ?? "";
    updateDraft({ provider, model: firstModel });
  };

  const handleSave = () => {
    const toSave: AgentPromptConfig = {
      ...draft,
      updatedAt: new Date().toISOString(),
    };
    saveAgent(toSave);
    setDraft(toSave);
    setSavedFlash(true);
    if (flashTimerRef.current) clearTimeout(flashTimerRef.current);
    flashTimerRef.current = setTimeout(() => setSavedFlash(false), 2400);
  };

  const handleDiscard = () => {
    setDraft(cloneAgent(selected));
    setTestResult(null);
  };

  const handleResetCatalog = () => {
    resetAgents();
    const first = createDefaultAgents()[0];
    setSelectedId(first.id);
    setDraftSourceId(first.id);
    setDraft(cloneAgent(first));
    setTestResult(null);
    setTesting(false);
  };

  const handleRunTest = () => {
    if (testing || !draft) return;
    setTesting(true);
    setTestResult(null);
    const agentSnapshot = cloneAgent(draft);
    testTimerRef.current = setTimeout(() => {
      setTestResult(simulateAgentRun(agentSnapshot, testInput));
      setTesting(false);
    }, 750 + Math.random() * 650);
  };

  return (
    <div className="space-y-4">
      {/* Aviso de modo demo */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#FF6B2B]/25 bg-[#FF6B2B]/8 px-4 py-3">
        <div className="flex items-start gap-2.5 text-xs text-slate-300">
          <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-[#FF8A50]" />
          <p>
            <strong className="text-slate-100">Modo Frontend First:</strong>{" "}
            edita prompts, cambia modelos y prueba a los agentes. Los cambios se
            guardan en este navegador y las pruebas son simuladas (sin consumo
            real de API). La conexión con Gemini, DeepSeek o Claude se activará
            después.
          </p>
        </div>
        <button
          type="button"
          onClick={handleResetCatalog}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900/70 px-3 py-1.5 text-[11px] font-semibold text-slate-300 transition hover:border-slate-600 hover:bg-slate-800"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Restablecer catálogo
        </button>
      </div>

      <div className="grid gap-4 lg:grid-cols-[300px_minmax(0,1fr)]">
        {/* Lista de agentes */}
        <aside className="space-y-2">
          <div className="rounded-2xl border border-slate-800/90 bg-[#101623] p-2.5">
            <p className="px-2 pb-2 pt-1 text-[10px] font-bold uppercase tracking-[0.14em] text-slate-500">
              Agentes del estudio ({agents.length})
            </p>
            <div className="space-y-1.5">
              {agents.map((agent) => {
                const active = agent.id === selected.id;
                return (
                  <button
                    key={agent.id}
                    type="button"
                    onClick={() => setSelectedId(agent.id)}
                    aria-current={active ? "true" : undefined}
                    className={`w-full rounded-xl border px-3 py-2.5 text-left transition ${
                      active
                        ? "border-amber-500/45 bg-amber-500/12"
                        : "border-transparent hover:border-slate-700 hover:bg-slate-800/50"
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <span
                        className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border ${
                          active
                            ? "border-amber-500/40 bg-amber-500/15 text-amber-300"
                            : "border-slate-700 bg-slate-900 text-slate-400"
                        }`}
                      >
                        <Bot className="h-4 w-4" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-1.5">
                          <span
                            className={`truncate text-xs font-bold ${active ? "text-amber-100" : "text-slate-200"}`}
                          >
                            {agent.name}
                          </span>
                          {!agent.enabled && (
                            <Power className="h-3 w-3 shrink-0 text-slate-600" />
                          )}
                        </span>
                        <span className="mt-0.5 block truncate text-[10px] text-slate-500">
                          {providerName(agent.provider)} · {agent.model}
                        </span>
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-800/90 bg-[#101623] p-4 text-[11px] leading-relaxed text-slate-400">
            <p className="font-bold text-slate-300">Gobierno de prompts</p>
            <p className="mt-1">
              Todos los agentes comparten las reglas de marca y la aprobación
              humana obligatoria (D01). Ningún agente publica por sí solo.
            </p>
          </div>
        </aside>

        {/* Editor del agente */}
        <section className="space-y-4">
          <div className="rounded-2xl border border-slate-800/90 bg-[#101623] p-5">
            {/* Encabezado */}
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-800 pb-4">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-sm font-extrabold text-slate-50">
                    {draft.name}
                  </h2>
                  <span
                    className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${
                      draft.enabled
                        ? "border-emerald-500/40 bg-emerald-500/12 text-emerald-300"
                        : "border-slate-700 bg-slate-800/70 text-slate-400"
                    }`}
                  >
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${draft.enabled ? "bg-emerald-400" : "bg-slate-500"}`}
                    />
                    {draft.enabled ? "Activo" : "Pausado"}
                  </span>
                  {isDirty && (
                    <span className="rounded-full border border-amber-500/40 bg-amber-500/12 px-2 py-0.5 text-[10px] font-bold text-amber-300">
                      Sin guardar
                    </span>
                  )}
                </div>
                <p className="mt-1 text-xs text-slate-400">{draft.role}</p>
                <p className="mt-1.5 max-w-2xl text-[11px] leading-relaxed text-slate-500">
                  {draft.description}
                </p>
              </div>

              <button
                type="button"
                role="switch"
                aria-checked={draft.enabled}
                onClick={() => updateDraft({ enabled: !draft.enabled })}
                className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-[11px] font-bold transition ${
                  draft.enabled
                    ? "border-emerald-500/40 bg-emerald-500/12 text-emerald-300"
                    : "border-slate-700 bg-slate-900 text-slate-400"
                }`}
              >
                <Power className="h-3.5 w-3.5" />
                {draft.enabled ? "Habilitado" : "Pausado"}
              </button>
            </div>

            {/* Campos básicos */}
            <div className="mt-4 grid gap-3 md:grid-cols-2">
              <label className="block space-y-1.5">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Nombre visible
                </span>
                <input
                  type="text"
                  value={draft.name}
                  onChange={(e) => updateDraft({ name: e.target.value })}
                  className="w-full rounded-lg border border-slate-700 bg-[#0a0f18] px-3 py-2 text-xs font-semibold text-slate-100 focus:border-amber-500/60 focus:outline-none"
                />
              </label>
              <label className="block space-y-1.5">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Cargo / función
                </span>
                <input
                  type="text"
                  value={draft.role}
                  onChange={(e) => updateDraft({ role: e.target.value })}
                  className="w-full rounded-lg border border-slate-700 bg-[#0a0f18] px-3 py-2 text-xs text-slate-100 focus:border-amber-500/60 focus:outline-none"
                />
              </label>
            </div>

            {/* Proveedor / modelo / temperatura */}
            <div className="mt-3 grid gap-3 md:grid-cols-[1fr_1.4fr_180px]">
              <label className="block space-y-1.5">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  <Cpu className="h-3.5 w-3.5" />
                  Proveedor
                </span>
                <select
                  value={draft.provider}
                  onChange={(e) =>
                    handleProviderChange(e.target.value as AiProviderId)
                  }
                  className="w-full rounded-lg border border-slate-700 bg-[#0a0f18] px-3 py-2 text-xs text-slate-100 focus:border-amber-500/60 focus:outline-none"
                >
                  {AI_PROVIDER_CATALOG.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1.5">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Modelo
                </span>
                <select
                  value={draft.model}
                  onChange={(e) => updateDraft({ model: e.target.value })}
                  className="w-full rounded-lg border border-slate-700 bg-[#0a0f18] px-3 py-2 text-xs text-slate-100 focus:border-amber-500/60 focus:outline-none"
                >
                  {modelsForProvider(draft.provider).map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1.5">
                <span className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Temperatura
                  <span className="font-mono text-amber-300">
                    {draft.temperature.toFixed(2)}
                  </span>
                </span>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={draft.temperature}
                  onChange={(e) =>
                    updateDraft({ temperature: Number(e.target.value) })
                  }
                  className="mt-2.5 w-full accent-amber-500"
                />
              </label>
            </div>

            {/* Prompts */}
            <div className="mt-4 space-y-3">
              <label className="block space-y-1.5">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Prompt de sistema (reglas y personalidad)
                </span>
                <textarea
                  value={draft.systemPrompt}
                  onChange={(e) => updateDraft({ systemPrompt: e.target.value })}
                  rows={9}
                  spellCheck={false}
                  className="w-full resize-y rounded-lg border border-slate-700 bg-[#0a0f18] px-3 py-2.5 font-mono text-[11px] leading-relaxed text-slate-200 focus:border-amber-500/60 focus:outline-none"
                />
              </label>

              <label className="block space-y-1.5">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Plantilla de prompt de usuario
                </span>
                <textarea
                  value={draft.userPromptTemplate}
                  onChange={(e) =>
                    updateDraft({ userPromptTemplate: e.target.value })
                  }
                  rows={4}
                  spellCheck={false}
                  className="w-full resize-y rounded-lg border border-slate-700 bg-[#0a0f18] px-3 py-2.5 font-mono text-[11px] leading-relaxed text-slate-200 focus:border-amber-500/60 focus:outline-none"
                />
                <span className="text-[10px] text-slate-600">
                  Variables de ejemplo: {"{{fecha}}"}, {"{{news_candidates_json}}"},{" "}
                  {"{{script_json}}"}. Se sustituirán automáticamente al conectar
                  los workers.
                </span>
              </label>
            </div>

            {/* Acciones */}
            <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 pt-4">
              <button
                type="button"
                onClick={() => setTestOpen((v) => !v)}
                aria-expanded={testOpen}
                className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2 text-xs font-bold transition ${
                  testOpen
                    ? "border-sky-500/45 bg-sky-500/15 text-sky-200 hover:bg-sky-500/25"
                    : "border-slate-700 bg-slate-900/70 text-slate-200 hover:border-slate-600 hover:bg-slate-800"
                }`}
              >
                <FlaskConical className="h-3.5 w-3.5" />
                {testOpen ? "Cerrar prueba" : "Probar agente"}
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleDiscard}
                  disabled={!isDirty}
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900/70 px-3.5 py-2 text-xs font-semibold text-slate-300 transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Descartar
                </button>
                <button
                  type="button"
                  onClick={handleSave}
                  disabled={!isDirty}
                  className="inline-flex items-center gap-2 rounded-xl bg-amber-500 px-4 py-2 text-xs font-bold text-slate-950 transition hover:bg-amber-400 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {savedFlash ? (
                    <CheckCircle2 className="h-3.5 w-3.5" />
                  ) : (
                    <Save className="h-3.5 w-3.5" />
                  )}
                  {savedFlash ? "Guardado" : "Guardar cambios"}
                </button>
              </div>
            </div>

            {savedFlash && (
              <p
                role="status"
                className="mt-3 flex items-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-[11px] font-semibold text-emerald-200"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                Prompt y modelo guardados en el almacenamiento local de la demo.
              </p>
            )}
          </div>

          {/* Consola de prueba */}
          {testOpen && (
            <div className="rounded-2xl border border-sky-500/25 bg-[#0d1524] p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="inline-flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-sky-200">
                  <FlaskConical className="h-4 w-4" />
                  Consola de prueba · {providerName(draft.provider)} /{" "}
                  {draft.model}
                </h3>
                <span className="rounded-full border border-slate-700 bg-slate-900/80 px-2.5 py-1 text-[10px] font-semibold text-slate-400">
                  Respuesta simulada · sin costo real
                </span>
              </div>

              <label className="mt-3 block space-y-1.5">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Entrada de prueba (puedes editarla)
                </span>
                <textarea
                  value={testInput}
                  onChange={(e) => setTestInput(e.target.value)}
                  rows={5}
                  className="w-full resize-y rounded-lg border border-slate-700 bg-[#0a0f18] px-3 py-2.5 font-mono text-[11px] leading-relaxed text-slate-200 focus:border-sky-500/60 focus:outline-none"
                />
              </label>

              <div className="mt-3 flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleRunTest}
                  disabled={testing}
                  className="inline-flex items-center gap-2 rounded-xl bg-sky-500 px-4 py-2 text-xs font-bold text-slate-950 transition hover:bg-sky-400 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {testing ? (
                    <LoaderCircle className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Play className="h-3.5 w-3.5" />
                  )}
                  {testing ? "Ejecutando..." : "Enviar prueba"}
                </button>
                <span className="text-[10px] text-slate-500">
                  Usa el prompt y modelo actualmente en el editor, aunque no
                  hayas guardado.
                </span>
              </div>

              {(testing || testResult) && (
                <div className="mt-4 rounded-xl border border-slate-800 bg-[#0a0f18] p-4">
                  {testing ? (
                    <div className="flex items-center gap-2.5 text-xs text-slate-400">
                      <LoaderCircle className="h-4 w-4 animate-spin text-sky-400" />
                      El agente está procesando la instrucción...
                    </div>
                  ) : (
                    testResult && (
                      <div className="space-y-3">
                        <pre className="max-h-80 overflow-auto whitespace-pre-wrap break-words font-mono text-[11px] leading-relaxed text-slate-200">
                          {testResult.output}
                        </pre>
                        <div className="flex flex-wrap gap-2 border-t border-slate-800 pt-3 font-mono text-[10px]">
                          <span className="rounded-md border border-slate-700 bg-slate-900 px-2 py-1 text-slate-300">
                            tokens ↑ {testResult.tokensIn}
                          </span>
                          <span className="rounded-md border border-slate-700 bg-slate-900 px-2 py-1 text-slate-300">
                            tokens ↓ {testResult.tokensOut}
                          </span>
                          <span className="rounded-md border border-slate-700 bg-slate-900 px-2 py-1 text-slate-300">
                            {testResult.latencyMs} ms
                          </span>
                          <span className="rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2 py-1 text-emerald-300">
                            costo sim. ${testResult.estimatedCostUsd.toFixed(4)} USD
                          </span>
                        </div>
                      </div>
                    )
                  )}
                </div>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
