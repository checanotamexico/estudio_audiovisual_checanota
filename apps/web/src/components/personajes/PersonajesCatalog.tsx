"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Edit3,
  Mic,
  PauseCircle,
  PlayCircle,
  Plus,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  UserCircle2,
  Users,
  X,
} from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase";
import {
  fetchPersonajesSnapshot,
  mutatePersonajes,
  type CharacterRecord,
  type CharacterRoleFilter,
  type PersonajesSnapshot,
} from "@/lib/supabase/personajes";

interface PersonajesCatalogProps {
  initialSnapshot: PersonajesSnapshot;
}

const ROLE_FILTERS: { id: CharacterRoleFilter; label: string }[] = [
  { id: "all", label: "Todos los roles" },
  { id: "conductor", label: "Conductor principal" },
  { id: "reportero", label: "Reportero" },
  { id: "analista", label: "Analista" },
  { id: "invitado", label: "Invitado" },
];

export function PersonajesCatalog({ initialSnapshot }: PersonajesCatalogProps) {
  const [snapshot, setSnapshot] = useState<PersonajesSnapshot>(initialSnapshot);
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "paused">(
    "all",
  );
  const [roleFilter, setRoleFilter] = useState<CharacterRoleFilter>("all");
  const [refreshing, setRefreshing] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [drawerMode, setDrawerMode] = useState<"closed" | "create" | "edit">(
    "closed",
  );
  const [editingChar, setEditingChar] = useState<CharacterRecord | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{
    tone: "success" | "error";
    text: string;
  } | null>(null);

  // Form state for create/edit drawer
  const [formCode, setFormCode] = useState("");
  const [formSlug, setFormSlug] = useState("");
  const [formName, setFormName] = useState("");
  const [formRole, setFormRole] = useState("");
  const [formVoiceModel, setFormVoiceModel] = useState("");
  const [formVoiceId, setFormVoiceId] = useState("");
  const [formRigAssetKey, setFormRigAssetKey] = useState("");
  const [formIsActive, setFormIsActive] = useState(true);
  const [formAllowTragic, setFormAllowTragic] = useState(false);
  const [formMaxSegments, setFormMaxSegments] = useState("2");
  const [formStylePrompt, setFormStylePrompt] = useState("");
  const [formRestrictions, setFormRestrictions] = useState("");

  const feedbackTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const supabase = useMemo(() => {
    try {
      return createSupabaseBrowserClient();
    } catch {
      return null;
    }
  }, []);

  const showFeedback = useCallback((tone: "success" | "error", text: string) => {
    setFeedback({ tone, text });
    if (feedbackTimer.current) clearTimeout(feedbackTimer.current);
    feedbackTimer.current = setTimeout(() => setFeedback(null), 5000);
  }, []);

  const refresh = useCallback(async () => {
    if (!supabase) return;
    setRefreshing(true);
    try {
      const next = await fetchPersonajesSnapshot(supabase);
      setSnapshot(next);
    } catch (err) {
      showFeedback(
        "error",
        err instanceof Error ? err.message : "Error al cargar personajes.",
      );
    } finally {
      setRefreshing(false);
    }
  }, [supabase, showFeedback]);

  useEffect(() => {
    if (!supabase) return;
    const channel = supabase
      .channel("personajes-catalog")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "characters" },
        () => {
          void refresh();
        },
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [supabase, refresh]);

  useEffect(() => {
    return () => {
      if (feedbackTimer.current) clearTimeout(feedbackTimer.current);
    };
  }, []);

  const filteredCharacters = useMemo(() => {
    return snapshot.characters.filter((c) => {
      if (statusFilter === "active" && !c.isActive) return false;
      if (statusFilter === "paused" && c.isActive) return false;
      if (roleFilter !== "all" && c.roleCategory !== roleFilter) return false;
      return true;
    });
  }, [snapshot.characters, statusFilter, roleFilter]);

  const openCreateDrawer = () => {
    const nextNum = String(snapshot.characters.length + 1).padStart(2, "0");
    setEditingChar(null);
    setFormCode(`CAT-${nextNum}`);
    setFormSlug("");
    setFormName("");
    setFormRole("Reportero de campo");
    setFormVoiceModel("ElevenLabs · es-MX");
    setFormVoiceId("");
    setFormRigAssetKey("");
    setFormIsActive(true);
    setFormAllowTragic(false);
    setFormMaxSegments("2");
    setFormStylePrompt("");
    setFormRestrictions("");
    setDrawerMode("create");
  };

  const openEditDrawer = (char: CharacterRecord) => {
    setEditingChar(char);
    setFormCode(char.code);
    setFormSlug(char.slug);
    setFormName(char.name);
    setFormRole(char.role);
    setFormVoiceModel(char.voiceModel);
    setFormVoiceId(char.voiceId ?? "");
    setFormRigAssetKey(char.rigAssetKey);
    setFormIsActive(char.isActive);
    setFormAllowTragic(char.governance.allowTragic);
    setFormMaxSegments(String(char.governance.maxSegmentsPerEpisode));
    setFormStylePrompt(char.governance.stylePrompt);
    setFormRestrictions(char.governance.restrictions);
    setDrawerMode("edit");
  };

  const handleCopyVoice = async (id: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1600);
    } catch {
      // ignore
    }
  };

  const handleSaveDrawer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    try {
      const governance = {
        allowTragic: formAllowTragic,
        maxSegmentsPerEpisode: Math.max(1, Math.min(5, Number(formMaxSegments) || 2)),
        stylePrompt: formStylePrompt.trim(),
        restrictions: formRestrictions.trim(),
      };

      const res =
        drawerMode === "create"
          ? await mutatePersonajes({
              action: "create_character",
              slug: formSlug.trim() || formName.trim(),
              code: formCode.trim(),
              name: formName.trim(),
              role: formRole.trim(),
              voiceModel: formVoiceModel.trim(),
              voiceId: formVoiceId.trim(),
              rigAssetKey: formRigAssetKey.trim(),
              governance,
            })
          : await mutatePersonajes({
              action: "update_character",
              characterId: editingChar!.id,
              code: formCode.trim(),
              name: formName.trim(),
              role: formRole.trim(),
              voiceModel: formVoiceModel.trim(),
              voiceId: formVoiceId.trim(),
              rigAssetKey: formRigAssetKey.trim(),
              isActive: formIsActive,
              governance,
            });

      setDrawerMode("closed");
      showFeedback("success", res.message);
      await refresh();
    } catch (err) {
      showFeedback(
        "error",
        err instanceof Error ? err.message : "Error al guardar cambios.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleActive = async (char: CharacterRecord) => {
    try {
      const res = await mutatePersonajes({
        action: "toggle_active",
        characterId: char.id,
        isActive: !char.isActive,
      });
      showFeedback("success", res.message);
      await refresh();
    } catch (err) {
      showFeedback(
        "error",
        err instanceof Error ? err.message : "Error al actualizar disponibilidad.",
      );
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-display text-xl font-extrabold tracking-tight text-[#132238] sm:text-2xl">
            Personajes · Catálogo Oficial (CAT-01 a CAT-09)
          </h1>
          <p className="mt-0.5 text-xs text-[#2D3748]">
            Elenco conciliado con Character Book 1.0 ({snapshot.activeCount}{" "}
            activos), voces ElevenLabs sin duplicados y control D07 pendiente.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void refresh()}
            disabled={refreshing}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-[#101623] px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-800/80 disabled:opacity-60"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${refreshing ? "animate-spin text-amber-400" : "text-slate-400"}`}
            />
            Actualizar
          </button>

          <button
            type="button"
            onClick={openCreateDrawer}
            className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-4 py-2 text-xs font-bold text-slate-950 shadow-sm hover:bg-amber-400"
          >
            <Plus className="h-4 w-4" />
            Nuevo personaje
          </button>
        </div>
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

      {/* Filters */}
      <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-800/90 bg-[#101623] p-3.5">
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              { id: "all", label: `Todos (${snapshot.characters.length})` },
              { id: "active", label: `Activos (${snapshot.activeCount})` },
              { id: "paused", label: `En pausa (${snapshot.pausedCount})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                statusFilter === tab.id
                  ? "border-amber-500/40 bg-amber-500/15 text-amber-200"
                  : "border-transparent bg-slate-900/60 text-slate-400 hover:text-slate-200"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap gap-1.5">
          {ROLE_FILTERS.map((rf) => (
            <button
              key={rf.id}
              type="button"
              onClick={() => setRoleFilter(rf.id)}
              className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition ${
                roleFilter === rf.id
                  ? "border-sky-500/40 bg-sky-500/15 text-sky-200"
                  : "border-slate-800 bg-[#0b1019] text-slate-400 hover:text-slate-200"
              }`}
            >
              {rf.label}
            </button>
          ))}
        </div>
      </section>

      {/* Character Cards Grid */}
      {filteredCharacters.length === 0 ? (
        <section className="rounded-2xl border border-slate-800/90 bg-[#101623] p-10 text-center">
          <Users className="mx-auto h-8 w-8 text-slate-500" />
          <p className="mt-3 text-xs text-slate-400">
            No hay personajes que coincidan con los filtros seleccionados.
          </p>
        </section>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filteredCharacters.map((char) => (
            <article
              key={char.id}
              className={`flex min-w-0 flex-col justify-between space-y-4 overflow-hidden rounded-2xl border p-5 ${
                char.isActive
                  ? "border-slate-800/90 bg-[#101623]"
                  : "border-slate-800/60 bg-[#0c111b] opacity-80"
              }`}
            >
              <div className="min-w-0 space-y-3">
                <div className="flex min-w-0 items-start justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    {char.imageUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={char.imageUrl}
                        alt={char.name}
                        className="h-12 w-12 rounded-xl border border-slate-700 object-cover"
                      />
                    ) : (
                      <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-amber-500/30 bg-amber-500/10 text-amber-300">
                        <UserCircle2 className="h-6 w-6" />
                      </div>
                    )}
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] font-bold text-amber-300">
                          {char.code}
                        </span>
                        <span
                          className={`rounded border px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                            char.isActive
                              ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
                              : "border-slate-700 bg-slate-800 text-slate-400"
                          }`}
                        >
                          {char.isActive ? "Activo" : "En pausa"}
                        </span>
                      </div>
                      <h2 className="mt-1 text-sm font-bold text-slate-100">
                        {char.name}
                      </h2>
                      <p className="text-[11px] text-slate-400">{char.role}</p>
                    </div>
                  </div>
                </div>

                {/* Voice ID + Rig Asset */}
                <div className="space-y-1.5 rounded-xl border border-[#132238]/15 bg-[#F7F4EE] p-3 text-[11px] text-[#2D3748]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-[#2D3748]">
                      <Mic className="h-3.5 w-3.5 text-[#C2410C]" />
                      <span className="truncate font-mono text-[#132238]">
                        {char.voicePendingD07
                          ? "PENDIENTE D07 (sin voice_id)"
                          : char.voiceId || char.voiceModel}
                      </span>
                    </span>
                    {!char.voicePendingD07 && (
                      <button
                        type="button"
                        onClick={() =>
                          void handleCopyVoice(
                            char.id,
                            char.voiceId || char.voiceModel,
                          )
                        }
                        className="inline-flex shrink-0 items-center gap-1 rounded border border-[#132238]/20 bg-white px-1.5 py-0.5 text-[10px] font-semibold text-[#132238] hover:bg-[#132238] hover:text-[#F7F4EE]"
                      >
                        {copiedId === char.id ? (
                          <Check className="h-3 w-3 text-[#157A52]" />
                        ) : (
                          <Copy className="h-3 w-3" />
                        )}
                        {copiedId === char.id ? "Copiado" : "Copiar"}
                      </button>
                    )}
                  </div>
                  <div className="truncate font-mono text-[10px] text-[#2D3748]/75">
                    Asset maestro: {char.rigAssetKey}
                  </div>
                  <div className="text-[10px] text-[#2D3748]">
                    Control D07: {char.d07PendingNote}
                  </div>
                  {char.voiceSampleUrl && (
                    <audio
                      controls
                      preload="none"
                      src={char.voiceSampleUrl}
                      className="mt-1.5 h-7 w-full"
                    />
                  )}
                </div>

                {/* Governance Flags Summary */}
                <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                  {char.governance.allowTragic ? (
                    <span className="inline-flex items-center gap-1 rounded border border-emerald-500/35 bg-emerald-500/10 px-2 py-0.5 font-semibold text-emerald-300">
                      <ShieldCheck className="h-3 w-3" />
                      Autorizado notas sensibles
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded border border-rose-500/35 bg-rose-500/10 px-2 py-0.5 font-semibold text-rose-200">
                      <ShieldAlert className="h-3 w-3" />
                      Sin notas sensibles
                    </span>
                  )}
                  <span className="rounded border border-slate-800 bg-slate-900 px-2 py-0.5 font-mono text-slate-300">
                    Máx. {char.governance.maxSegmentsPerEpisode} seg/episodio
                  </span>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 border-t border-slate-800/80 pt-3">
                <button
                  type="button"
                  onClick={() => void handleToggleActive(char)}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-[11px] font-semibold text-slate-300 hover:bg-slate-800"
                >
                  {char.isActive ? (
                    <>
                      <PauseCircle className="h-3.5 w-3.5 text-amber-400" />
                      Pausar
                    </>
                  ) : (
                    <>
                      <PlayCircle className="h-3.5 w-3.5 text-emerald-400" />
                      Activar
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => openEditDrawer(char)}
                  className="inline-flex items-center gap-1 rounded-lg border border-amber-500/35 bg-amber-500/12 px-3 py-1.5 text-[11px] font-bold text-amber-200 hover:bg-amber-500/20"
                >
                  <Edit3 className="h-3.5 w-3.5" />
                  Ficha y gobernanza
                </button>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Drawer: Create / Edit Character & Governance */}
      {drawerMode !== "closed" && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div
            className="fixed inset-0 bg-slate-950/75 backdrop-blur-xs"
            onClick={() => !submitting && setDrawerMode("closed")}
          />
          <form
            onSubmit={handleSaveDrawer}
            className="relative z-10 flex h-full w-full max-w-lg flex-col border-l border-slate-800 bg-[#0d121c] shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
              <h2 className="text-sm font-bold text-slate-100">
                {drawerMode === "create"
                  ? "Nuevo Personaje en Elenco"
                  : `Ficha Técnica · ${editingChar?.name}`}
              </h2>
              <button
                type="button"
                onClick={() => setDrawerMode("closed")}
                className="rounded-md p-1 text-slate-400 hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto p-5 text-xs">
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block space-y-1">
                  <span className="text-[11px] font-semibold uppercase text-slate-400">
                    Código
                  </span>
                  <input
                    type="text"
                    value={formCode}
                    onChange={(e) => setFormCode(e.target.value)}
                    placeholder="CAT-05"
                    className="w-full rounded-lg border border-slate-700 bg-[#0a0f18] px-3 py-2 font-mono text-slate-100 focus:border-amber-500/60 focus:outline-none"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-[11px] font-semibold uppercase text-slate-400">
                    Nombre
                  </span>
                  <input
                    type="text"
                    required
                    value={formName}
                    onChange={(e) => setFormName(e.target.value)}
                    placeholder="Michi Deportes"
                    className="w-full rounded-lg border border-slate-700 bg-[#0a0f18] px-3 py-2 text-slate-100 focus:border-amber-500/60 focus:outline-none"
                  />
                </label>
              </div>

              <label className="block space-y-1">
                <span className="text-[11px] font-semibold uppercase text-slate-400">
                  Rol editorial
                </span>
                <input
                  type="text"
                  required
                  value={formRole}
                  onChange={(e) => setFormRole(e.target.value)}
                  placeholder="Analista económico y datos"
                  className="w-full rounded-lg border border-slate-700 bg-[#0a0f18] px-3 py-2 text-slate-100 focus:border-amber-500/60 focus:outline-none"
                />
              </label>

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block space-y-1">
                  <span className="text-[11px] font-semibold uppercase text-slate-400">
                    Voice ID (ElevenLabs)
                  </span>
                  <input
                    type="text"
                    value={formVoiceId}
                    onChange={(e) => setFormVoiceId(e.target.value)}
                    placeholder="voice_id..."
                    className="w-full rounded-lg border border-slate-700 bg-[#0a0f18] px-3 py-2 font-mono text-slate-100 focus:border-amber-500/60 focus:outline-none"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-[11px] font-semibold uppercase text-slate-400">
                    Modelo de voz
                  </span>
                  <input
                    type="text"
                    value={formVoiceModel}
                    onChange={(e) => setFormVoiceModel(e.target.value)}
                    placeholder="ElevenLabs · es-MX-v2"
                    className="w-full rounded-lg border border-slate-700 bg-[#0a0f18] px-3 py-2 text-slate-100 focus:border-amber-500/60 focus:outline-none"
                  />
                </label>
              </div>

              <label className="block space-y-1">
                <span className="text-[11px] font-semibold uppercase text-slate-400">
                  Clave de Asset Maestro (R2 / Rig)
                </span>
                <input
                  type="text"
                  value={formRigAssetKey}
                  onChange={(e) => setFormRigAssetKey(e.target.value)}
                  placeholder="maestros/rigs/michi_nuevo.glb"
                  className="w-full rounded-lg border border-slate-700 bg-[#0a0f18] px-3 py-2 font-mono text-slate-100 focus:border-amber-500/60 focus:outline-none"
                />
              </label>

              <div className="space-y-3 rounded-xl border border-slate-800 bg-[#0b1019] p-4">
                <div className="text-[11px] font-bold uppercase tracking-wider text-amber-300">
                  Reglas de Gobernanza Editorial
                </div>

                <label className="flex cursor-pointer items-center gap-2.5 text-slate-200">
                  <input
                    type="checkbox"
                    checked={formAllowTragic}
                    onChange={(e) => setFormAllowTragic(e.target.checked)}
                    className="accent-amber-500"
                  />
                  <span>
                    Habilitado para notas sensibles / trágicas (tono sobrio)
                  </span>
                </label>

                <label className="block space-y-1">
                  <span className="text-[11px] text-slate-400">
                    Límite de segmentos por episodio (1 a 5)
                  </span>
                  <input
                    type="number"
                    min={1}
                    max={5}
                    value={formMaxSegments}
                    onChange={(e) => setFormMaxSegments(e.target.value)}
                    className="w-28 rounded-lg border border-slate-700 bg-[#0a0f18] px-3 py-1.5 font-mono text-slate-100 focus:border-amber-500/60 focus:outline-none"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-[11px] text-slate-400">
                    Prompt base de estilo y personalidad
                  </span>
                  <textarea
                    rows={3}
                    value={formStylePrompt}
                    onChange={(e) => setFormStylePrompt(e.target.value)}
                    className="w-full rounded-lg border border-slate-700 bg-[#0a0f18] p-2.5 text-slate-100 focus:border-amber-500/60 focus:outline-none"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-[11px] text-slate-400">
                    Restricciones de uso editorial
                  </span>
                  <textarea
                    rows={2}
                    value={formRestrictions}
                    onChange={(e) => setFormRestrictions(e.target.value)}
                    className="w-full rounded-lg border border-slate-700 bg-[#0a0f18] p-2.5 text-slate-100 focus:border-amber-500/60 focus:outline-none"
                  />
                </label>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-slate-800 px-5 py-4">
              <button
                type="button"
                disabled={submitting}
                onClick={() => setDrawerMode("closed")}
                className="rounded-lg border border-slate-700 px-3.5 py-2 text-xs font-semibold text-slate-300 hover:bg-slate-800"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="rounded-lg bg-amber-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-amber-400 disabled:opacity-50"
              >
                {submitting
                  ? "Guardando..."
                  : drawerMode === "create"
                    ? "Crear personaje"
                    : "Guardar cambios"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
