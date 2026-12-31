"use client";

/**
 * Distribución · Modo Demo
 * Programar o marcar como publicado manualmente por plataforma, pegando el
 * enlace público. La primera publicación actualiza el episodio global a
 * "Publicado" (también en el Panel).
 */

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  CalendarClock,
  CheckCircle2,
  Clock,
  ExternalLink,
  Facebook,
  Instagram,
  MessageCircle,
  Music2,
  Radio,
  Send,
  Twitter,
  Youtube,
} from "lucide-react";
import { getOperationalDateCST } from "@/lib/supabase/panel";
import {
  demoActions,
  getDemoState,
  useDemoDistribution,
} from "@/data/demo/demoStore";
import {
  createDistributionState,
  type PlatformId,
  type PlatformState,
} from "@/data/demo/productionDemo";

const PLATFORM_ICON: Record<PlatformId, typeof Youtube> = {
  youtube: Youtube,
  tiktok: Music2,
  reels: Instagram,
  x: Twitter,
  facebook: Facebook,
  whatsapp: MessageCircle,
};

function PlatformCard({
  platform,
  onSchedule,
  onPublish,
}: {
  platform: PlatformState;
  onSchedule: (id: PlatformId) => void;
  onPublish: (id: PlatformId, url: string) => void;
}) {
  const [url, setUrl] = useState(platform.publicUrl ?? "");
  const [askUrl, setAskUrl] = useState(false);
  const Icon = PLATFORM_ICON[platform.id] ?? Send;

  return (
    <article
      className={`flex flex-col rounded-2xl border p-4 transition ${
        platform.status === "published"
          ? "border-emerald-500/35 bg-[#0e1a18]"
          : platform.status === "scheduled"
            ? "border-amber-500/35 bg-[#171a26]"
            : "border-slate-800/90 bg-[#101623]"
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-700 bg-slate-900 text-slate-200">
            <Icon className="h-5 w-5" />
          </span>
          <div>
            <h3 className="text-sm font-bold text-slate-50">{platform.label}</h3>
            <p className="text-[11px] text-slate-400">{platform.handle}</p>
          </div>
        </div>
        <span
          className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase ${
            platform.status === "published"
              ? "border-emerald-500/40 bg-emerald-500/12 text-emerald-300"
              : platform.status === "scheduled"
                ? "border-amber-400/45 bg-amber-500/15 text-amber-200"
                : "border-slate-700 bg-slate-800/70 text-slate-400"
          }`}
        >
          {platform.status === "published" ? (
            <CheckCircle2 className="h-3 w-3" />
          ) : platform.status === "scheduled" ? (
            <Clock className="h-3 w-3" />
          ) : (
            <Radio className="h-3 w-3" />
          )}
          {platform.status === "published"
            ? "Publicado"
            : platform.status === "scheduled"
              ? "Programado"
              : "Pendiente"}
        </span>
      </div>

      {platform.status === "scheduled" && platform.scheduledAt && (
        <p className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-amber-500/25 bg-amber-500/8 px-2.5 py-1.5 text-[11px] font-semibold text-amber-200">
          <CalendarClock className="h-3.5 w-3.5" />
          Salida programada:{" "}
          {new Date(platform.scheduledAt).toLocaleString("es-MX", {
            dateStyle: "short",
            timeStyle: "short",
          })}
        </p>
      )}

      {platform.status === "published" && platform.publicUrl && (
        <a
          href={platform.publicUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-3 inline-flex items-center gap-1.5 break-all rounded-lg border border-emerald-500/25 bg-emerald-500/8 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-200 hover:bg-emerald-500/15"
        >
          <ExternalLink className="h-3.5 w-3.5 shrink-0" />
          {platform.publicUrl}
        </a>
      )}

      <div className="mt-auto space-y-2 pt-4">
        {platform.status !== "published" && !askUrl && (
          <div className="flex flex-wrap gap-2">
            {platform.status === "idle" && (
              <button
                type="button"
                onClick={() => onSchedule(platform.id)}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/12 px-3 py-2 text-[11px] font-bold text-amber-200 transition hover:bg-amber-500/22"
              >
                <CalendarClock className="h-3.5 w-3.5" />
                Programar
              </button>
            )}
            <button
              type="button"
              onClick={() => setAskUrl(true)}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-2 text-[11px] font-extrabold text-slate-950 transition hover:bg-emerald-400"
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              Marcar publicado manualmente
            </button>
          </div>
        )}

        {askUrl && platform.status !== "published" && (
          <div className="space-y-2 rounded-xl border border-slate-700 bg-[#0a0f18] p-2.5">
            <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Enlace público de la publicación
            </label>
            <input
              type="url"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://..."
              className="w-full rounded-lg border border-slate-700 bg-[#0b1019] px-2.5 py-2 text-[11px] text-slate-100 placeholder:text-slate-600 focus:border-emerald-500/60 focus:outline-none"
            />
            <div className="flex gap-2">
              <button
                type="button"
                disabled={!url.trim()}
                onClick={() => onPublish(platform.id, url.trim())}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-2 text-[11px] font-extrabold text-slate-950 hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                Confirmar publicación
              </button>
              <button
                type="button"
                onClick={() => setAskUrl(false)}
                className="rounded-lg border border-slate-700 px-3 py-2 text-[11px] font-semibold text-slate-300 hover:bg-slate-800"
              >
                Cancelar
              </button>
            </div>
          </div>
        )}
      </div>
    </article>
  );
}

export function DistribucionDemo() {
  const [date] = useState(() => getOperationalDateCST());
  const distribution = useDemoDistribution(date);

  useEffect(() => {
    if (!distribution) {
      demoActions.saveDistribution(date, createDistributionState(date));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [distribution, date]);

  const dist = distribution ?? createDistributionState(date);
  const publishedCount = dist.platforms.filter(
    (p) => p.status === "published",
  ).length;
  const scheduledCount = dist.platforms.filter(
    (p) => p.status === "scheduled",
  ).length;

  const updatePlatform = (id: PlatformId, patch: Partial<PlatformState>) => {
    const current =
      getDemoState().distributionByDate[date] ??
      createDistributionState(date);
    const next: typeof dist = {
      ...current,
      updatedAt: new Date().toISOString(),
      platforms: current.platforms.map((p) =>
        p.id === id ? { ...p, ...patch } : p,
      ),
    };
    demoActions.saveDistribution(date, next);
  };

  const handleSchedule = (id: PlatformId) => {
    const when = new Date(Date.now() + 60 * 60 * 1000).toISOString();
    updatePlatform(id, { status: "scheduled", scheduledAt: when });
  };

  const handlePublish = (id: PlatformId, publicUrl: string) => {
    const now = new Date().toISOString();
    const current =
      getDemoState().distributionByDate[date] ?? dist;
    const wasPublished = current.episodePublished;
    const next: typeof dist = {
      ...current,
      updatedAt: now,
      episodePublished: true,
      publishedAt: current.publishedAt ?? now,
      platforms: current.platforms.map((p) =>
        p.id === id
          ? { ...p, status: "published", publicUrl, updatedAt: now }
          : p,
      ),
    };
    demoActions.saveDistribution(date, next);
    if (!wasPublished) {
      // Estado global del episodio -> Publicado (también en el Panel).
      demoActions.markEpisodePublished(date, now);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-100 sm:text-2xl">
            Distribución Multicanal
          </h1>
          <p className="mt-0.5 text-xs text-slate-400">
            Programa o confirma publicaciones manualmente. La primera
            publicación marca el episodio como <strong>Publicado</strong>.
          </p>
        </div>
        <Link
          href="/aprobacion"
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#101623] px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-800"
        >
          ← Volver a Aprobación
        </Link>
      </div>

      {/* Estado global */}
      <section
        className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-5 py-4 ${
          dist.episodePublished
            ? "border-emerald-500/45 bg-emerald-500/10"
            : "border-slate-800/90 bg-[#101623]"
        }`}
      >
        <div className="flex items-center gap-3">
          <span
            className={`inline-flex h-10 w-10 items-center justify-center rounded-xl border ${
              dist.episodePublished
                ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
                : "border-amber-500/35 bg-amber-500/12 text-amber-300"
            }`}
          >
            {dist.episodePublished ? (
              <CheckCircle2 className="h-5 w-5" />
            ) : (
              <Send className="h-5 w-5" />
            )}
          </span>
          <div>
            <p className="text-sm font-extrabold text-slate-50">
              {dist.episodePublished
                ? "Episodio Publicado"
                : "Episodio aprobado · listo para distribuir"}
            </p>
            <p className="text-[11px] text-slate-400">
              {publishedCount} plataforma(s) publicada(s) · {scheduledCount}{" "}
              programada(s)
              {dist.publishedAt
                ? ` · primera salida ${new Date(dist.publishedAt).toLocaleString("es-MX")}`
                : ""}
            </p>
          </div>
        </div>
        {dist.episodePublished && (
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-4 py-2 text-xs font-bold text-emerald-200 hover:bg-emerald-500/25"
          >
            <CheckCircle2 className="h-4 w-4" />
            Ver Panel actualizado
          </Link>
        )}
      </section>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {dist.platforms.map((p) => (
          <PlatformCard
            key={p.id}
            platform={p}
            onSchedule={handleSchedule}
            onPublish={handlePublish}
          />
        ))}
      </div>
    </div>
  );
}
