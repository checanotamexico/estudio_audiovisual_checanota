import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Copy,
  Download,
  FileCheck2,
  History,
  Pause,
  Play,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Wrench,
} from 'lucide-react';
import type { Capsule, DistributionChannel, EpisodeVersion, VersionStatus } from '../types/editorial';
import { CHAPTERS, formatSeconds, shortHash } from '../data/mockData';
import { downloadEpisodePreview } from '../utils/packageDownload';

interface ApprovalCenterViewProps {
  episode: EpisodeVersion;
  allVersions: EpisodeVersion[];
  capsules: Capsule[];
  channels: DistributionChannel[];
  initialSeekSec?: number;
  onBackToPanel: () => void;
  onSelectVersion: (version: string) => void;
  onOpenCorrection: (mode: 'capsula' | 'completa') => void;
  onOpenSignModal: () => void;
}

const VERSION_BADGE: Record<VersionStatus, string> = {
  Borrador: 'bg-slate-800 text-slate-300 border-slate-700',
  Aprobada: 'bg-amber-500/15 text-amber-300 border-amber-500/40',
  Firmada: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40',
  Obsoleta: 'bg-slate-900 text-slate-500 border-slate-800',
};

export function ApprovalCenterView(props: ApprovalCenterViewProps) {
  const key = [props.episode.sha256, props.initialSeekSec, props.episode.qaPassed].join(':');
  return <ApprovalPlayer key={key} {...props} />;
}

function ApprovalPlayer({
  episode,
  allVersions,
  capsules,
  channels,
  initialSeekSec,
  onBackToPanel,
  onSelectVersion,
  onOpenCorrection,
  onOpenSignModal,
}: ApprovalCenterViewProps) {
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentSec, setCurrentSec] = useState(initialSeekSec ?? 0);
  const [copiedHash, setCopiedHash] = useState(false);
  const [activeTab, setActiveTab] = useState<'expediente' | 'qa' | 'historial'>(
    typeof initialSeekSec === 'number' && !episode.qaPassed ? 'qa' : 'expediente'
  );
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const hashMatches = episode.sha256 === episode.r2Sha256;
  const isSigned = Boolean(episode.signature);
  const canSign = episode.qaPassed && hashMatches && !isSigned;

  useEffect(() => {
    if (!isPlaying) return;
    const timer = window.setInterval(() => {
      setCurrentSec((prev) => {
        if (prev >= episode.durationSeconds) {
          setIsPlaying(false);
          return episode.durationSeconds;
        }
        return prev + 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isPlaying, episode.durationSeconds]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const currentCapsule =
      capsules.find((c) => currentSec >= c.startSec && currentSec < c.endSec) ?? capsules[capsules.length - 1];

    const w = canvas.width;
    const h = canvas.height;

    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, '#0b1220');
    grad.addColorStop(1, '#172033');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
    ctx.lineWidth = 1;
    for (let x = 0; x < w; x += 40) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }

    ctx.fillStyle = isSigned ? '#10b981' : '#f59e0b';
    ctx.fillRect(20, 20, 12, 12);
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 14px monospace';
    ctx.fillText(
      `REVISIÓN DE VIDEO · ${episode.version} (${episode.versionStatus.toUpperCase()})`,
      40,
      31
    );

    ctx.fillStyle = '#94a3b8';
    ctx.font = '600 14px monospace';
    ctx.fillText(`${formatSeconds(currentSec)} / 15:00`, w - 125, 31);

    ctx.fillStyle = 'rgba(245, 158, 11, 0.14)';
    ctx.beginPath();
    ctx.arc(w / 2, h / 2 - 22, 46, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(245, 158, 11, 0.55)';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = '#fbbf24';
    ctx.font = 'bold 14px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`${currentCapsule.characterCode} · ${currentCapsule.character.toUpperCase()}`, w / 2, h / 2 - 17);
    ctx.fillStyle = '#94a3b8';
    ctx.font = '12px monospace';
    ctx.fillText(`CÁPSULA ${currentCapsule.id} · ${currentCapsule.chapter.toUpperCase()}`, w / 2, h / 2 + 4);
    ctx.textAlign = 'left';

    ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
    ctx.fillRect(0, h - 78, w, 78);
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(0, h - 78, 6, 78);

    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 16px sans-serif';
    ctx.fillText(currentCapsule.title, 20, h - 46);
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '12px sans-serif';
    const excerpt =
      currentCapsule.scriptExcerpt.length > 82
        ? `${currentCapsule.scriptExcerpt.slice(0, 82)}…`
        : currentCapsule.scriptExcerpt;
    ctx.fillText(excerpt, 20, h - 22);
  }, [currentSec, capsules, episode, isSigned]);

  const handleCopyHash = async () => {
    try {
      await navigator.clipboard.writeText(episode.sha256);
    } catch {
      // Fallback ignored if clipboard blocked
    }
    setCopiedHash(true);
    setTimeout(() => setCopiedHash(false), 1800);
  };

  const productionLabel = !episode.qaPassed
    ? 'QA bloqueado'
    : episode.retainedByAbsence
      ? 'Retenido'
      : isSigned
        ? 'Aprobado para publicar'
        : 'Pendiente de aprobación';

  const publicationLabel = isSigned ? 'Habilitado (08:00)' : 'Retenido · No publicar';

  return (
    <div className="space-y-5">
      {/* Header con estado de producción y publicación separados */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-[#111622] px-5 py-3.5">
        <div className="flex items-center gap-3">
          <button
            onClick={onBackToPanel}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 bg-slate-800/80 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Panel
          </button>
          <div>
            <h2 className="text-base font-bold text-slate-100">Centro de Aprobación</h2>
            <p className="text-[11px] text-slate-400">
              Expediente editorial · Revisión de video · Firma SHA-256 · Historial de aprobaciones
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="rounded-md border border-slate-700 bg-[#0c101a] px-2.5 py-1 text-slate-300">
            Producción:{' '}
            <strong className={isSigned ? 'text-emerald-300' : !episode.qaPassed ? 'text-rose-300' : 'text-amber-300'}>
              {productionLabel}
            </strong>
          </span>
          <span className="rounded-md border border-slate-700 bg-[#0c101a] px-2.5 py-1 text-slate-300">
            Publicación:{' '}
            <strong className={isSigned ? 'text-emerald-300' : 'text-amber-300'}>{publicationLabel}</strong>
          </span>
        </div>
      </div>

      {/* Sub-navegación del módulo Aprobación */}
      <div className="flex flex-wrap gap-2">
        {[
          { id: 'expediente', label: 'Expediente editorial y video' },
          { id: 'qa', label: `Revisión QA (${episode.qaCapsulesPassed}/${episode.qaCapsulesTotal})` },
          { id: 'historial', label: `Historial de aprobaciones (${allVersions.length})` },
        ].map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id as 'expediente' | 'qa' | 'historial')}
            className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
              activeTab === tab.id
                ? 'border-amber-500/50 bg-amber-500/15 text-amber-300'
                : 'border-slate-800 bg-[#111622] text-slate-400 hover:text-slate-200'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Banner de bloqueo QA con causa + siguiente acción */}
      {!episode.qaPassed && episode.qaIssues.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs text-rose-200">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-400" />
            <div>
              <div>
                <span className="font-bold">QA bloqueado [{episode.qaIssues[0].code}]:</span>{' '}
                {episode.qaIssues[0].description}
              </div>
              <div className="mt-0.5 text-rose-300/90">
                Siguiente acción: {episode.qaIssues[0].nextAction}
              </div>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => {
                setCurrentSec(episode.qaIssues[0].timestampSec);
                setActiveTab('qa');
              }}
              className="rounded-md bg-rose-500/20 px-3 py-1.5 font-mono font-semibold text-rose-200 hover:bg-rose-500/30"
            >
              Saltar a {episode.qaIssues[0].timestampLabel}
            </button>
            <button
              onClick={() => onOpenCorrection('capsula')}
              className="rounded-md bg-amber-500 px-3 py-1.5 font-semibold text-slate-950 hover:bg-amber-400"
            >
              Corregir cápsula
            </button>
          </div>
        </div>
      )}

      {/* Main 2-column layout */}
      <div className="grid gap-5 lg:grid-cols-12">
        {/* Left Column: Revisión de video + Tab content */}
        <div className="space-y-4 lg:col-span-7">
          <div className="overflow-hidden rounded-xl border border-slate-800 bg-[#111622]">
            <div className="relative bg-black">
              <canvas ref={canvasRef} width={640} height={360} className="aspect-video w-full object-cover" />
              <div className="absolute right-3 bottom-22 rounded border border-amber-500/30 bg-slate-950/80 px-2 py-0.5 font-mono text-[10px] text-amber-300">
                {episode.isPreviewOnly ? 'PREVIEW R2' : 'ACTIVO R2 MASTER'}
              </div>
            </div>

            <div className="space-y-3 p-4">
              <div className="flex items-center gap-3">
                <button
                  onClick={() => setIsPlaying((p) => !p)}
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-amber-500 text-slate-950 hover:bg-amber-400"
                  aria-label={isPlaying ? 'Pausar video' : 'Reproducir video'}
                >
                  {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                </button>
                <span className="font-mono text-xs text-slate-300">{formatSeconds(currentSec)}</span>
                <input
                  type="range"
                  min={0}
                  max={episode.durationSeconds}
                  value={currentSec}
                  onChange={(e) => setCurrentSec(Number(e.target.value))}
                  className="h-1.5 flex-1 cursor-pointer accent-amber-500"
                />
                <span className="font-mono text-xs text-slate-400">15:00</span>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                <span className="mr-1 text-slate-400">5 segmentos:</span>
                {CHAPTERS.map((ch) => (
                  <button
                    key={ch.key}
                    onClick={() => setCurrentSec(ch.startSec)}
                    className="rounded border border-slate-700/80 bg-slate-800/70 px-2 py-1 text-slate-200 transition hover:border-amber-500/50 hover:text-amber-300"
                  >
                    {ch.label}{' '}
                    <span className="font-mono text-[10px] text-slate-400">{formatSeconds(ch.startSec)}</span>
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 pt-3">
                <button
                  onClick={() => downloadEpisodePreview(episode)}
                  className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 bg-slate-800/80 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700"
                >
                  <Download className="h-3.5 w-3.5" />
                  Descargar preview
                </button>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setActiveTab('qa')}
                    className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 bg-slate-800/80 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700"
                  >
                    <FileCheck2 className="h-3.5 w-3.5" />
                    Ver QA
                  </button>
                  <button
                    onClick={() => setActiveTab('historial')}
                    className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 bg-slate-800/80 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700"
                  >
                    <History className="h-3.5 w-3.5" />
                    Historial ({allVersions.length})
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Sub-panel según tab activo */}
          {activeTab === 'expediente' && (
            <div className="rounded-xl border border-slate-800 bg-[#111622] p-4 text-xs">
              <h3 className="mb-3 text-sm font-semibold text-slate-100">
                Resumen de escaleta (5 segmentos) y adaptaciones por canal
              </h3>
              <div className="grid gap-2 sm:grid-cols-2">
                {channels.map((ch) => (
                  <div
                    key={ch.id}
                    className="rounded-lg border border-slate-800 bg-[#0d121c] p-2.5"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-slate-100">{ch.name}</span>
                      <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] text-slate-300">
                        {ch.status}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-slate-400">{ch.adaptation}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeTab === 'qa' && (
            <div className="rounded-xl border border-slate-800 bg-[#111622] p-4">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-100">
                  Reporte QA automático ({episode.qaCapsulesPassed}/{episode.qaCapsulesTotal} cápsulas)
                </h3>
                <span className="font-mono text-xs text-slate-400">{episode.version}</span>
              </div>
              {episode.qaIssues.length > 0 && (
                <div className="mb-3 space-y-2">
                  {episode.qaIssues.map((issue) => (
                    <div
                      key={issue.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-rose-500/40 bg-rose-500/10 p-3 text-xs"
                    >
                      <div>
                        <span className="font-mono font-bold text-rose-300">[{issue.code}]</span>{' '}
                        <span className="text-rose-100">{issue.description}</span>
                        <div className="mt-1 text-rose-200/80">Siguiente acción: {issue.nextAction}</div>
                      </div>
                      <button
                        onClick={() => setCurrentSec(issue.timestampSec)}
                        className="rounded bg-rose-500/25 px-2.5 py-1 font-mono font-semibold text-rose-200 hover:bg-rose-500/40"
                      >
                        Ir a {issue.timestampLabel}
                      </button>
                    </div>
                  ))}
                </div>
              )}
              <div className="grid gap-1.5 sm:grid-cols-2">
                {capsules.map((cap) => {
                  const hasIssue = episode.qaIssues.some((i) => i.capsuleId === cap.id);
                  return (
                    <button
                      key={cap.id}
                      onClick={() => setCurrentSec(cap.startSec)}
                      className={`flex items-center justify-between rounded-md border px-2.5 py-2 text-left text-xs ${
                        hasIssue
                          ? 'border-rose-500/40 bg-rose-500/10 text-rose-200'
                          : 'border-slate-800 bg-[#0d121c] text-slate-300 hover:border-slate-700'
                      }`}
                    >
                      <span className="truncate">
                        <strong className="font-mono">#{cap.id}</strong> {cap.title}
                      </span>
                      <span className="ml-2 shrink-0 font-mono text-[11px]">
                        {hasIssue ? 'QA bloqueado' : 'QA aprobado'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {activeTab === 'historial' && (
            <div className="rounded-xl border border-slate-800 bg-[#111622] p-4">
              <h3 className="mb-3 text-sm font-semibold text-slate-100">
                Historial de aprobaciones y versiones conservadas
              </h3>
              <div className="space-y-2.5">
                {allVersions.map((v) => (
                  <div
                    key={v.version}
                    className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3 text-xs ${
                      v.version === episode.version
                        ? 'border-amber-500/50 bg-amber-500/10'
                        : 'border-slate-800 bg-[#0d121c]'
                    }`}
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono font-bold text-slate-100">{v.version}</span>
                        <span className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${VERSION_BADGE[v.versionStatus]}`}>
                          {v.versionStatus}
                        </span>
                        <span className="text-slate-400">{v.createdAt}</span>
                      </div>
                      <p className="mt-1 text-slate-400">{v.notes}</p>
                      <p className="mt-0.5 font-mono text-[11px] text-slate-500">SHA-256: {shortHash(v.sha256)}</p>
                      {v.signature && (
                        <p className="mt-1 text-[11px] text-emerald-300">
                          Firmada por {v.signature.admin} · {v.signature.timestamp}
                        </p>
                      )}
                    </div>
                    {v.version !== episode.version && (
                      <button
                        onClick={() => onSelectVersion(v.version)}
                        className="rounded border border-slate-700 bg-slate-800 px-2.5 py-1 font-medium text-slate-200 hover:bg-slate-700"
                      >
                        Inspeccionar
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Right Column: Expediente editorial + Firma SHA-256 */}
        <div className="space-y-4 lg:col-span-5">
          <div className="rounded-xl border border-slate-800 bg-[#111622] p-5">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="text-sm font-bold uppercase tracking-wider text-slate-200">
                Expediente editorial
              </h3>
              <span className={`rounded border px-2 py-0.5 text-[10px] font-bold ${VERSION_BADGE[episode.versionStatus]}`}>
                Versión {episode.version} · {episode.versionStatus}
              </span>
            </div>

            <dl className="mt-4 space-y-3.5 text-sm">
              <div className="flex items-center justify-between">
                <dt className="text-slate-400">Fuentes verificadas</dt>
                <dd className="font-mono font-semibold text-emerald-400">{episode.sourcesVerified}/8 ✓</dd>
              </div>

              <div className="flex items-center justify-between">
                <dt className="text-slate-400">Escaleta y guion</dt>
                <dd className="font-mono font-semibold text-slate-100">5 segmentos · {episode.version}</dd>
              </div>

              <div className="flex items-center justify-between">
                <dt className="text-slate-400">QA automático</dt>
                <dd>
                  {episode.qaPassed ? (
                    <span className="rounded bg-emerald-500/15 px-2 py-0.5 font-mono text-xs font-bold text-emerald-300">
                      QA aprobado
                    </span>
                  ) : (
                    <span className="rounded bg-rose-500/15 px-2 py-0.5 font-mono text-xs font-bold text-rose-300">
                      QA bloqueado
                    </span>
                  )}
                </dd>
              </div>

              <div className="flex items-center justify-between gap-2">
                <dt className="text-slate-400">Hash SHA-256 vigente</dt>
                <dd className="flex items-center gap-2">
                  <span className="font-mono text-xs text-slate-200">{shortHash(episode.sha256)}</span>
                  <button
                    onClick={handleCopyHash}
                    className="inline-flex items-center gap-1 rounded border border-slate-700 bg-slate-800 px-2 py-1 text-xs text-slate-200 hover:bg-slate-700"
                  >
                    {copiedHash ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
                    {copiedHash ? 'Copiado' : 'Copiar'}
                  </button>
                </dd>
              </div>

              <div className="rounded-lg border border-slate-800 bg-[#0c101a] px-3 py-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">Integridad activo R2</span>
                  {hashMatches ? (
                    <span className="inline-flex items-center gap-1 font-medium text-emerald-400">
                      <CheckCircle2 className="h-3.5 w-3.5" /> Coincide
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 font-medium text-rose-400">
                      <AlertTriangle className="h-3.5 w-3.5" /> No coincide
                    </span>
                  )}
                </div>
                <div className="mt-1 truncate font-mono text-[11px] text-slate-500">{episode.r2Key}</div>
              </div>
            </dl>

            {/* Botones de decisión: Corregir puntualmente, Regenerar, Firmar aprobación final */}
            <div className="mt-5 space-y-2">
              <button
                onClick={onOpenSignModal}
                disabled={!canSign}
                className={`flex w-full items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-xs font-bold transition ${
                  canSign
                    ? 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                    : 'cursor-not-allowed border border-slate-700/60 bg-slate-800 text-slate-500'
                }`}
              >
                <ShieldCheck className="h-4 w-4" />
                Firmar aprobación final ({episode.version})
              </button>

              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() => onOpenCorrection('capsula')}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/90 px-3 py-2 text-xs font-semibold text-slate-100 hover:bg-slate-700"
                >
                  <Wrench className="h-3.5 w-3.5" />
                  Corregir puntualmente
                </button>
                <button
                  onClick={() => onOpenCorrection('completa')}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/90 px-3 py-2 text-xs font-semibold text-slate-100 hover:bg-slate-700"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Regenerar episodio
                </button>
              </div>
            </div>

            {!canSign && !isSigned && (
              <p className="mt-2.5 text-xs text-rose-300">
                {!episode.qaPassed
                  ? 'La firma está bloqueada porque el QA automático tiene fallos bloqueantes.'
                  : 'La firma está bloqueada porque el SHA-256 no coincide con el activo en R2.'}
              </p>
            )}
          </div>

          {episode.signature && (
            <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-4 text-xs">
              <div className="flex items-center gap-2 font-bold text-emerald-300">
                <ShieldCheck className="h-4 w-4" />
                APROBADO PARA PUBLICAR · FIRMA REGISTRADA
              </div>
              <dl className="mt-2.5 space-y-1.5 text-emerald-100/90">
                <div className="flex justify-between">
                  <dt className="text-emerald-300/70">Administrador:</dt>
                  <dd className="font-semibold">{episode.signature.admin}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-emerald-300/70">Fecha:</dt>
                  <dd className="font-mono">{episode.signature.timestamp}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-emerald-300/70">Versión:</dt>
                  <dd className="font-mono font-bold">{episode.signature.version}</dd>
                </div>
                <div>
                  <dt className="text-emerald-300/70">Hash SHA-256:</dt>
                  <dd className="mt-0.5 break-all font-mono text-[11px]">{episode.signature.sha256}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-emerald-300/70">Alcance:</dt>
                  <dd>{episode.signature.channels.join(', ')}</dd>
                </div>
              </dl>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
