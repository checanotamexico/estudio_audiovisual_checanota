"use client";

/**
 * Detalle de Episodio · Modo Demo
 * Vista integral del episodio del día: estado, maestro, firma, QA,
 * noticias, guion, aprobación y distribución. Vive dentro del StudioShell.
 */

import { useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  CheckCircle2,
  Clapperboard,
  DollarSign,
  FileText,
  Newspaper,
  Send,
  ShieldCheck,
  Video as VideoIcon,
} from "lucide-react";
import { getOperationalDateCST } from "@/lib/supabase/panel";
import {
  useDemoApproval,
  useDemoDistribution,
  useDemoGuion,
  useDemoNoticias,
  useDemoPanel,
  useDemoStudio,
} from "@/data/demo/demoStore";
import { DEMO_EPISODE_ID } from "@/data/demo/productionDemo";

function StatusPill({
  ok,
  children,
}: {
  ok?: boolean;
  children: React.ReactNode;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-bold ${
        ok
          ? "border-emerald-500/40 bg-emerald-500/12 text-emerald-300"
          : "border-amber-500/40 bg-amber-500/12 text-amber-200"
      }`}
    >
      {ok ? <CheckCircle2 className="h-3.5 w-3.5" /> : null}
      {children}
    </span>
  );
}

export function EpisodeDetailDemo({ episodeId }: { episodeId: string }) {
  const [date] = useState(() => getOperationalDateCST());
  const panel = useDemoPanel(date);
  const noticias = useDemoNoticias(date);
  const guion = useDemoGuion(date);
  const studio = useDemoStudio(date);
  const approval = useDemoApproval(date);
  const distribution = useDemoDistribution(date);

  const ep = panel?.episode;
  const isDemoId = episodeId === DEMO_EPISODE_ID || episodeId === ep?.id;
  const title = ep?.title ?? "MICHINOTICIERO · Emisión estelar";
  const selectedNews =
    noticias?.items.filter((n) => n.editorialStatus === "selected") ?? [];
  const capsules = guion?.capsules ?? [];
  const readyScenes = studio?.scenes.filter((s) => s.status === "ready").length ?? 0;
  const published = distribution?.episodePublished ?? false;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-300 hover:text-amber-200"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Volver al Panel
          </Link>
          <h1 className="mt-2 text-xl font-extrabold tracking-tight text-slate-50 sm:text-2xl">
            {title}
          </h1>
          <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-400">
            <span className="font-mono">{date}</span>
            <span>·</span>
            <span className="font-mono text-slate-500">ID {episodeId.slice(0, 8)}</span>
            {!isDemoId && (
              <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px]">
                Vista demo del episodio actual
              </span>
            )}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href="/estudio"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#101623] px-3 py-2 text-xs font-bold text-slate-200 hover:bg-slate-800"
          >
            <Clapperboard className="h-3.5 w-3.5 text-amber-400" />
            Estudio
          </Link>
          <Link
            href="/aprobacion"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#101623] px-3 py-2 text-xs font-bold text-slate-200 hover:bg-slate-800"
          >
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
            Aprobación
          </Link>
          <Link
            href="/distribucion"
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#FF6B2B] px-3 py-2 text-xs font-extrabold text-[#132238] hover:bg-[#ff7d44]"
          >
            <Send className="h-3.5 w-3.5" />
            Distribución
          </Link>
        </div>
      </div>

      {/* Estado global */}
      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-800/90 bg-[#101623] p-4">
          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
            Producción
          </p>
          <div className="mt-2">
            <StatusPill ok={readyScenes > 0}>
              {panel?.productionState ?? "En espera"}
            </StatusPill>
          </div>
          <p className="mt-2 text-[11px] text-slate-400">
            {readyScenes}/{studio?.scenes.length ?? capsules.length} escenas listas
          </p>
        </div>
        <div className="rounded-2xl border border-slate-800/90 bg-[#101623] p-4">
          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
            QA Técnico
          </p>
          <div className="mt-2">
            <StatusPill ok={panel?.qa.passed}>
              {panel?.qa.passed ? "QA aprobado" : "QA pendiente"}
            </StatusPill>
          </div>
          <p className="mt-2 text-[11px] text-slate-400">
            {panel?.qaBlockedCount ?? 0} bloqueos activos
          </p>
        </div>
        <div className="rounded-2xl border border-slate-800/90 bg-[#101623] p-4">
          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
            Firma SHA-256
          </p>
          <div className="mt-2">
            <StatusPill ok={approval?.status === "approved"}>
              {approval?.status === "approved" ? "Firmado" : "Sin firmar"}
            </StatusPill>
          </div>
          <p className="mt-2 truncate font-mono text-[10px] text-slate-500" title={approval?.signatureHash ?? ""}>
            {approval?.signatureHash
              ? `${approval.signatureHash.slice(0, 18)}…`
              : "Pendiente de revisión"}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-800/90 bg-[#101623] p-4">
          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
            Publicación
          </p>
          <div className="mt-2">
            <StatusPill ok={published}>
              {published ? "Publicado" : (panel?.publicationState ?? "Pendiente")}
            </StatusPill>
          </div>
          <p className="mt-2 text-[11px] text-slate-400">
            {distribution?.platforms.filter((p) => p.status === "published").length ?? 0}{" "}
            plataformas activas
          </p>
        </div>
      </section>

      <div className="grid gap-5 lg:grid-cols-2">
        {/* Maestro / preview */}
        <section className="space-y-3 rounded-2xl border border-slate-800/90 bg-[#101623] p-5">
          <h2 className="flex items-center gap-2 text-sm font-bold text-slate-100">
            <VideoIcon className="h-4 w-4 text-amber-400" />
            Maestro del episodio
          </h2>
          <div className="flex aspect-video items-center justify-center rounded-xl border border-slate-800 bg-gradient-to-br from-[#132238] to-[#0a1322]">
            <div className="text-center">
              <Clapperboard className="mx-auto h-10 w-10 text-[#FF6B2B]/70" />
              <p className="mt-2 text-xs font-semibold text-slate-300">
                Vista previa del render
              </p>
              <p className="text-[10px] text-slate-500">
                Sube o genera escenas en el Estudio para ver el maestro
              </p>
            </div>
          </div>
          <div className="flex items-center justify-between rounded-lg border border-slate-800 bg-[#0b1019] px-3 py-2 text-[11px]">
            <span className="text-slate-400">Hash del maestro</span>
            <span className="font-mono text-emerald-300">
              {panel?.activeVersion?.versionHash
                ? `${panel.activeVersion.versionHash.slice(0, 16)}…`
                : "Pendiente de render"}
            </span>
          </div>
        </section>

        {/* Noticias */}
        <section className="space-y-3 rounded-2xl border border-slate-800/90 bg-[#101623] p-5">
          <h2 className="flex items-center gap-2 text-sm font-bold text-slate-100">
            <Newspaper className="h-4 w-4 text-sky-400" />
            Noticias de la escaleta ({selectedNews.length})
          </h2>
          <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
            {selectedNews.length === 0 && (
              <p className="rounded-lg border border-slate-800 bg-[#0b1019] px-3 py-4 text-center text-xs text-slate-500">
                No hay notas seleccionadas.
              </p>
            )}
            {selectedNews.map((n, i) => (
              <div
                key={n.id}
                className="rounded-lg border border-slate-800 bg-[#0b1019] p-3"
              >
                <div className="flex items-center gap-2">
                  <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 font-mono text-[10px] font-bold text-emerald-300">
                    #{i + 1}
                  </span>
                  <span className="text-[10px] uppercase text-slate-500">
                    {n.sourceName}
                  </span>
                </div>
                <p className="mt-1 text-xs font-bold leading-snug text-slate-100">
                  {n.headline}
                </p>
              </div>
            ))}
          </div>
          <Link
            href="/noticias"
            className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-300 hover:text-amber-200"
          >
            Gestionar en Bandeja Editorial →
          </Link>
        </section>

        {/* Guion */}
        <section className="space-y-3 rounded-2xl border border-slate-800/90 bg-[#101623] p-5 lg:col-span-2">
          <h2 className="flex items-center gap-2 text-sm font-bold text-slate-100">
            <FileText className="h-4 w-4 text-amber-400" />
            Guion por cápsulas ({capsules.length})
          </h2>
          <div className="grid gap-2 md:grid-cols-2">
            {capsules.map((c) => (
              <div
                key={c.slotKey}
                className="rounded-lg border border-slate-800 bg-[#0b1019] p-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-bold uppercase tracking-wide text-amber-300">
                    {c.label}
                  </span>
                  <span className="font-mono text-[10px] text-slate-500">
                    {c.durationSeconds}s
                  </span>
                </div>
                <p className="mt-1 line-clamp-2 text-xs font-semibold text-slate-200">
                  {c.title}
                </p>
                <p className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-slate-400">
                  {c.text || "Sin texto todavía."}
                </p>
              </div>
            ))}
            {capsules.length === 0 && (
              <p className="text-xs text-slate-500">Guion no generado.</p>
            )}
          </div>
          <div className="flex flex-wrap gap-3 pt-1">
            <Link
              href="/guiones"
              className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-300 hover:text-amber-200"
            >
              Editar guion →
            </Link>
            <Link
              href="/costs"
              className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-400 hover:text-slate-200"
            >
              <DollarSign className="h-3.5 w-3.5" />
              Ver costos del episodio
            </Link>
          </div>
        </section>
      </div>
    </div>
  );
}
