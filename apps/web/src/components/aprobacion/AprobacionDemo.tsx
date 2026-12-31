"use client";

/**
 * Aprobación · Modo Demo
 * Vista previa del episodio, notas de revisión, aprobar y firmar con
 * SHA-256 real (Web Crypto) o devolver a Estudio con observaciones.
 */

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  CheckCircle2,
  ClipboardCheck,
  FileWarning,
  Lock,
  PenLine,
  ShieldCheck,
  Send,
} from "lucide-react";
import { getOperationalDateCST } from "@/lib/supabase/panel";
import {
  demoActions,
  useDemoApproval,
  useDemoStudio,
} from "@/data/demo/demoStore";
import {
  computeDemoSha256,
  createApprovalState,
  simulatedScenePoster,
} from "@/data/demo/productionDemo";

export function AprobacionDemo() {
  const [date] = useState(() => getOperationalDateCST());
  const stored = useDemoApproval(date);
  const studio = useDemoStudio(date);
  const approval = useMemo(
    () => stored ?? createApprovalState(date),
    [stored, date],
  );

  const [notes, setNotes] = useState(approval.reviewNotes);
  const [observations, setObservations] = useState(approval.observations);
  const [working, setWorking] = useState<"approve" | "return" | null>(null);
  const [justSigned, setJustSigned] = useState(false);

  useEffect(() => {
    if (!stored) demoActions.saveApproval(date, createApprovalState(date));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stored, date]);

  const scenes = studio?.scenes ?? [];
  const readyCount = scenes.filter((s) => s.status === "ready").length;
  const allReady = scenes.length > 0 && readyCount === scenes.length;
  const previewScene = scenes.find((s) => s.video || s.image) ?? scenes[0];
  const previewUrl =
    previewScene?.video?.url ??
    previewScene?.image?.url ??
    simulatedScenePoster("Episodio MICHINOTICIERO", 0);

  const handleApprove = async () => {
    setWorking("approve");
    const base = stored ?? createApprovalState(date);
    const payload = [
      date,
      ...scenes.map((s) => `${s.key}:${s.status}:${s.aiVersion}`),
      notes,
      new Date().toISOString(),
    ].join("|");
    const hash = await computeDemoSha256(payload);
    const signedAt = new Date().toISOString();
    demoActions.saveApproval(date, {
      ...base,
      status: "approved",
      reviewNotes: notes,
      signatureHash: hash,
      signedAt,
      signedByName: "Operador Demo",
      updatedAt: signedAt,
    });
    setJustSigned(true);
    setWorking(null);
  };

  const handleReturn = () => {
    setWorking("return");
    const base = stored ?? createApprovalState(date);
    demoActions.saveApproval(date, {
      ...base,
      status: "returned",
      observations:
        observations.trim() ||
        "Revisar sincronía de audio y ajustes de tono en algunas cápsulas.",
      reviewNotes: notes,
      signatureHash: null,
      signedAt: null,
      updatedAt: new Date().toISOString(),
    });
    setWorking(null);
  };

  const approved = approval.status === "approved";
  const returned = approval.status === "returned";

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-100 sm:text-2xl">
            Centro de Aprobación y Firma
          </h1>
          <p className="mt-0.5 text-xs text-slate-400">
            Revisión humana obligatoria · el maestro se firma con hash SHA-256
            antes de distribuir.
          </p>
        </div>
        <Link
          href="/estudio"
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#101623] px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-800"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Volver a Estudio
        </Link>
      </div>

      {approved && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-500/40 bg-emerald-500/10 px-5 py-4">
          <div className="flex items-start gap-3">
            <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-emerald-400" />
            <div>
              <p className="text-sm font-extrabold text-emerald-100">
                Episodio aprobado y firmado digitalmente
              </p>
              <p className="mt-1 break-all font-mono text-[11px] text-emerald-200/80">
                SHA-256: {approval.signatureHash}
              </p>
              <p className="mt-0.5 text-[11px] text-emerald-200/70">
                Firmado por {approval.signedByName} ·{" "}
                {approval.signedAt
                  ? new Date(approval.signedAt).toLocaleString("es-MX")
                  : ""}
              </p>
            </div>
          </div>
          <Link
            href="/distribucion"
            className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-xs font-extrabold text-slate-950 transition hover:bg-emerald-400"
          >
            <Send className="h-4 w-4" />
            Ir a Distribución
          </Link>
        </div>
      )}

      {returned && (
        <div className="rounded-2xl border border-rose-500/45 bg-rose-500/10 px-5 py-4">
          <div className="flex items-start gap-3">
            <FileWarning className="mt-0.5 h-5 w-5 shrink-0 text-rose-400" />
            <div>
              <p className="text-sm font-extrabold text-rose-100">
                Episodio devuelto a Estudio con observaciones
              </p>
              <p className="mt-1 text-xs text-rose-200/90">
                {approval.observations}
              </p>
              <Link
                href="/estudio"
                className="mt-2 inline-flex items-center gap-1.5 rounded-lg border border-rose-400/40 bg-rose-500/15 px-3 py-1.5 text-[11px] font-bold text-rose-100 hover:bg-rose-500/25"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Corregir en Estudio
              </Link>
            </div>
          </div>
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-[1.5fr_1fr]">
        {/* Vista previa del maestro */}
        <section className="space-y-4 rounded-2xl border border-slate-800/90 bg-[#101623] p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold uppercase tracking-wider text-slate-100">
              Vista previa del episodio ensamblado
            </h2>
            <span
              className={`rounded-full border px-2.5 py-1 text-[10px] font-bold ${
                allReady
                  ? "border-emerald-500/40 bg-emerald-500/12 text-emerald-300"
                  : "border-amber-500/40 bg-amber-500/12 text-amber-300"
              }`}
            >
              {readyCount}/{scenes.length} escenas listas
            </span>
          </div>

          {previewScene?.video?.url ? (
            <video
              src={previewScene.video.url}
              controls
              className="aspect-video w-full rounded-xl border border-slate-800 bg-black"
            />
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={previewUrl}
              alt="Vista previa del episodio"
              className="aspect-video w-full rounded-xl border border-slate-800 object-cover"
            />
          )}

          <div className="space-y-1.5">
            {scenes.map((s, i) => (
              <div
                key={s.key}
                className="flex items-center justify-between gap-3 rounded-lg border border-slate-800 bg-[#0b1019] px-3 py-2 text-[11px]"
              >
                <span className="flex min-w-0 items-center gap-2">
                  <span className="font-mono text-slate-500">
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  <span className="truncate font-semibold text-slate-200">
                    {s.title}
                  </span>
                </span>
                <span
                  className={`shrink-0 font-bold ${
                    s.status === "ready"
                      ? "text-emerald-300"
                      : s.status === "generating"
                        ? "text-amber-300"
                        : "text-slate-500"
                  }`}
                >
                  {s.status === "ready"
                    ? "Lista"
                    : s.status === "generating"
                      ? "Render..."
                      : "Pendiente"}
                </span>
              </div>
            ))}
            {scenes.length === 0 && (
              <p className="rounded-lg border border-slate-800 bg-[#0b1019] px-3 py-4 text-center text-xs text-slate-500">
                No hay escenas en el Estudio para esta fecha.
              </p>
            )}
          </div>
        </section>

        {/* Panel de revisión */}
        <section className="flex flex-col gap-4 rounded-2xl border border-slate-800/90 bg-[#101623] p-5">
          <div className="flex items-center gap-2">
            <PenLine className="h-4 w-4 text-amber-400" />
            <h2 className="text-sm font-bold text-slate-100">
              Notas de revisión humana
            </h2>
          </div>
          <textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            rows={5}
            disabled={approved}
            placeholder="Observaciones de la revisión: coherencia factual, tono, subtítulos, marca, duración..."
            className="w-full resize-y rounded-xl border border-slate-700 bg-[#0a0f18] p-3 text-xs leading-relaxed text-slate-100 placeholder:text-slate-600 focus:border-amber-500/60 focus:outline-none disabled:opacity-70"
          />

          {!approved && (
            <>
              <div className="space-y-2 border-t border-slate-800 pt-4">
                <label className="text-[11px] font-bold uppercase tracking-wider text-rose-300">
                  Si devuelves el episodio, indica las observaciones
                </label>
                <textarea
                  value={observations}
                  onChange={(e) => setObservations(e.target.value)}
                  rows={3}
                  placeholder="Ej. Corregir el audio de la cápsula 2 y el lower-third de la fuente."
                  className="w-full resize-y rounded-xl border border-rose-500/30 bg-[#0a0f18] p-3 text-xs text-slate-100 placeholder:text-slate-600 focus:border-rose-500/60 focus:outline-none"
                />
              </div>

              <div className="mt-auto space-y-2">
                <button
                  type="button"
                  onClick={handleApprove}
                  disabled={working !== null}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-3 text-sm font-extrabold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-60"
                >
                  {working === "approve" ? (
                    <ClipboardCheck className="h-4 w-4 animate-pulse" />
                  ) : (
                    <ShieldCheck className="h-4 w-4" />
                  )}
                  Aprobar y Firmar (SHA-256 simulado)
                </button>
                <button
                  type="button"
                  onClick={handleReturn}
                  disabled={working !== null}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-rose-500/45 bg-rose-500/12 px-4 py-2.5 text-xs font-bold text-rose-200 transition hover:bg-rose-500/22 disabled:opacity-60"
                >
                  <FileWarning className="h-4 w-4" />
                  Devolver a Estudio con observaciones
                </button>
                <p className="flex items-center justify-center gap-1.5 pt-1 text-[10px] text-slate-500">
                  <Lock className="h-3 w-3" />
                  La firma humana es obligatoria antes de distribuir (D01).
                </p>
              </div>
            </>
          )}

          {approved && !justSigned && (
            <Link
              href="/distribucion"
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#FF6B2B] px-4 py-3 text-sm font-extrabold text-[#132238] hover:bg-[#ff7d44]"
            >
              <Send className="h-4 w-4" />
              Continuar a Distribución
            </Link>
          )}
        </section>
      </div>
    </div>
  );
}
