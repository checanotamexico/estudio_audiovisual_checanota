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
import type { Capsule, EpisodeVersion } from '../types/editorial';
import { CHAPTERS, formatSeconds, shortHash } from '../data/mockData';
import { downloadEpisodePreview } from '../utils/packageDownload';

interface ApprovalCenterViewProps {
  episode: EpisodeVersion;
  allVersions: EpisodeVersion[];
  capsules: Capsule[];
  initialSeekSec?: number;
  onBackToPanel: () => void;
  onSelectVersion: (version: string) => void;
  onOpenCorrection: (mode: 'capsula' | 'completa') => void;
  onOpenSignModal: () => void;
}

export function ApprovalCenterView(props: ApprovalCenterViewProps) {
  const key = [props.episode.sha256, props.initialSeekSec, props.episode.qaPassed].join(':');
  return <ApprovalPlayer key={key} {...props} />;
}

function ApprovalPlayer({
  episode,
  allVersions,
  capsules,
  initialSeekSec,
  onBackToPanel,
  onSelectVersion,
  onOpenCorrection,
  onOpenSignModal,
}: ApprovalCenterViewProps) {
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentSec, setCurrentSec] = useState(initialSeekSec ?? 0);
  const [copiedHash, setCopiedHash] = useState(false);
  const [activeDrawer, setActiveDrawer] = useState<'none' | 'qa' | 'versions'>(
    typeof initialSeekSec === 'number' && !episode.qaPassed ? 'qa' : 'none'
  );
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const hashMatches = episode.sha256 === episode.r2Sha256;
  const isApproved = Boolean(episode.signature);
  const canSign = episode.qaPassed && hashMatches && !isApproved;

  // Playback timer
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

  // Draw live R2 preview broadcast frame onto canvas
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

    // Subtle broadcast grid
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
    ctx.lineWidth = 1;
    for (let x = 0; x < w; x += 40) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }

    // Top-left live/preview chyron
    ctx.fillStyle = episode.isPreviewOnly ? '#f59e0b' : '#10b981';
    ctx.fillRect(20, 20, 12, 12);
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 14px monospace';
    ctx.fillText(
      episode.isPreviewOnly ? `PREVIEW R2 · ${episode.version}` : `ACTIVO R2 MASTER · ${episode.version}`,
      40,
      31
    );

    // Top-right timecode
    ctx.fillStyle = '#94a3b8';
    ctx.font = '600 14px monospace';
    ctx.fillText(`${formatSeconds(currentSec)} / 15:00`, w - 125, 31);

    // Center character avatar badge
    ctx.fillStyle = 'rgba(245, 158, 11, 0.14)';
    ctx.beginPath();
    ctx.arc(w / 2, h / 2 - 22, 46, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(245, 158, 11, 0.55)';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = '#fbbf24';
    ctx.font = 'bold 15px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(currentCapsule.character.toUpperCase(), w / 2, h / 2 - 17);
    ctx.fillStyle = '#94a3b8';
    ctx.font = '12px monospace';
    ctx.fillText(`CÁPSULA ${currentCapsule.id} · ${currentCapsule.chapter.toUpperCase()}`, w / 2, h / 2 + 4);
    ctx.textAlign = 'left';

    // Lower third chyron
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
  }, [currentSec, capsules, episode]);

  const handleCopyHash = async () => {
    try {
      await navigator.clipboard.writeText(episode.sha256);
    } catch {
      // Fallback ignored if clipboard blocked
    }
    setCopiedHash(true);
    setTimeout(() => setCopiedHash(false), 1800);
  };

  const statusPill = isApproved
    ? { label: 'APROBADO PARA PUBLICAR', classes: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40' }
    : !episode.qaPassed
      ? { label: 'QA BLOQUEADO', classes: 'bg-rose-500/15 text-rose-300 border-rose-500/40' }
      : !hashMatches
        ? { label: 'HASH INCONSISTENTE', classes: 'bg-rose-500/15 text-rose-300 border-rose-500/40' }
        : episode.retainedByAbsence
          ? { label: 'RETENIDO POR AUSENCIA', classes: 'bg-amber-500/15 text-amber-300 border-amber-500/40' }
          : { label: 'RETENIDO HASTA FIRMA', classes: 'bg-amber-500/15 text-amber-300 border-amber-500/40' };

  return (
    <div className="space-y-5">
      {/* Header matching Wireframe 2 */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-[#111622] px-5 py-3.5">
        <div className="flex items-center gap-3">
          <button
            onClick={onBackToPanel}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 bg-slate-800/80 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Panel
          </button>
          <h2 className="text-base font-bold text-slate-100">Centro de Aprobación</h2>
        </div>

        <span
          className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1 text-xs font-semibold tracking-wide ${statusPill.classes}`}
        >
          {isApproved ? <ShieldCheck className="h-3.5 w-3.5" /> : <ShieldAlert className="h-3.5 w-3.5" />}
          {statusPill.label}
        </span>
      </div>

      {/* QA Blocked Alert Banner with direct jump-to-second link */}
      {!episode.qaPassed && episode.qaIssues.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
          <div className="flex items-center gap-2.5">
            <AlertTriangle className="h-5 w-5 shrink-0 text-rose-400" />
            <div>
              <span className="font-semibold">QA bloqueado:</span> {episode.qaIssues[0].description}
            </div>
          </div>
          <button
            onClick={() => {
              setCurrentSec(episode.qaIssues[0].timestampSec);
              setActiveDrawer('qa');
            }}
            className="rounded-md bg-rose-500/20 px-3 py-1.5 font-mono text-xs font-semibold text-rose-200 hover:bg-rose-500/30"
          >
            Saltar a {episode.qaIssues[0].timestampLabel} (Cápsula {episode.qaIssues[0].capsuleId})
          </button>
        </div>
      )}

      {/* Main 2-column layout matching Wireframe 2 */}
      <div className="grid gap-5 lg:grid-cols-12">
        {/* Left Column: Video R2 + Chapters + QA/Versions toggles */}
        <div className="space-y-4 lg:col-span-7">
          <div className="overflow-hidden rounded-xl border border-slate-800 bg-[#111622]">
            {/* Video Canvas */}
            <div className="relative bg-black">
              <canvas ref={canvasRef} width={640} height={360} className="aspect-video w-full object-cover" />
              <div className="absolute right-3 bottom-22 rounded bg-slate-950/80 px-2 py-0.5 font-mono text-[10px] text-amber-300 border border-amber-500/30">
                {episode.isPreviewOnly ? 'PREVIEW R2 (NO MASTER FINAL)' : 'ACTIVO R2 REAL'}
              </div>
            </div>

            {/* Player Controls */}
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

              {/* Chapters row */}
              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                <span className="mr-1 text-slate-400">Capítulos:</span>
                {CHAPTERS.map((ch) => (
                  <button
                    key={ch.key}
                    onClick={() => setCurrentSec(ch.startSec)}
                    className="rounded border border-slate-700/80 bg-slate-800/70 px-2 py-1 text-slate-200 transition hover:border-amber-500/50 hover:text-amber-300"
                  >
                    {ch.label} <span className="font-mono text-[10px] text-slate-400">{formatSeconds(ch.startSec)}</span>
                  </button>
                ))}
              </div>

              {/* Action bar under video */}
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
                    onClick={() => setActiveDrawer((d) => (d === 'qa' ? 'none' : 'qa'))}
                    className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium ${
                      activeDrawer === 'qa'
                        ? 'border-amber-500/60 bg-amber-500/15 text-amber-300'
                        : 'border-slate-700 bg-slate-800/80 text-slate-200 hover:bg-slate-700'
                    }`}
                  >
                    <FileCheck2 className="h-3.5 w-3.5" />
                    Ver QA
                  </button>
                  <button
                    onClick={() => setActiveDrawer((d) => (d === 'versions' ? 'none' : 'versions'))}
                    className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium ${
                      activeDrawer === 'versions'
                        ? 'border-amber-500/60 bg-amber-500/15 text-amber-300'
                        : 'border-slate-700 bg-slate-800/80 text-slate-200 hover:bg-slate-700'
                    }`}
                  >
                    <History className="h-3.5 w-3.5" />
                    Ver versiones ({allVersions.length})
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Expandable QA Report Drawer */}
          {activeDrawer === 'qa' && (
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
                        {hasIssue ? 'ERROR' : 'OK ✓'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Expandable Version History Drawer */}
          {activeDrawer === 'versions' && (
            <div className="rounded-xl border border-slate-800 bg-[#111622] p-4">
              <h3 className="mb-3 text-sm font-semibold text-slate-100">Historial de versiones conservadas</h3>
              <div className="space-y-2">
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
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-bold text-slate-100">{v.version}</span>
                        <span className="text-slate-400">{v.createdAt}</span>
                        {v.signature && (
                          <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-300">
                            FIRMADA
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-slate-400">{v.notes}</p>
                      <p className="mt-0.5 font-mono text-[11px] text-slate-500">SHA-256: {shortHash(v.sha256)}</p>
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

        {/* Right Column: Expediente editorial matching Wireframe 2 */}
        <div className="space-y-4 lg:col-span-5">
          <div className="rounded-xl border border-slate-800 bg-[#111622] p-5">
            <h3 className="border-b border-slate-800 pb-3 text-sm font-bold uppercase tracking-wider text-slate-200">
              Expediente editorial
            </h3>

            <dl className="mt-4 space-y-3.5 text-sm">
              <div className="flex items-center justify-between">
                <dt className="text-slate-400">Fuentes verificadas</dt>
                <dd className="font-mono font-semibold text-emerald-400">{episode.sourcesVerified} ✓</dd>
              </div>

              <div className="flex items-center justify-between">
                <dt className="text-slate-400">Guion / escaleta</dt>
                <dd className="font-mono font-semibold text-slate-100">{episode.version}</dd>
              </div>

              <div className="flex items-center justify-between">
                <dt className="text-slate-400">QA automático</dt>
                <dd>
                  {episode.qaPassed ? (
                    <span className="rounded bg-emerald-500/15 px-2 py-0.5 font-mono text-xs font-bold text-emerald-300">
                      PASÓ
                    </span>
                  ) : (
                    <span className="rounded bg-rose-500/15 px-2 py-0.5 font-mono text-xs font-bold text-rose-300">
                      BLOQUEADO
                    </span>
                  )}
                </dd>
              </div>

              <div className="flex items-center justify-between gap-2">
                <dt className="text-slate-400">SHA-256</dt>
                <dd className="flex items-center gap-2">
                  <span className="font-mono text-xs text-slate-200">{shortHash(episode.sha256)}</span>
                  <button
                    onClick={handleCopyHash}
                    className="inline-flex items-center gap-1 rounded border border-slate-700 bg-slate-800 px-2 py-1 text-xs text-slate-200 hover:bg-slate-700"
                  >
                    {copiedHash ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
                    {copiedHash ? 'Copiado' : 'Copiar hash'}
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

              <div className="flex items-center justify-between border-t border-slate-800 pt-3">
                <dt className="text-slate-400">Versión aprobable</dt>
                <dd className="font-mono text-base font-bold text-amber-300">{episode.version}</dd>
              </div>
            </dl>

            {/* Wireframe 2 Action Buttons: [Corregir] [Regenerar] [Firmar final] */}
            <div className="mt-5 grid grid-cols-3 gap-2">
              <button
                onClick={() => onOpenCorrection('capsula')}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/90 px-3 py-2 text-xs font-semibold text-slate-100 hover:bg-slate-700"
              >
                <Wrench className="h-3.5 w-3.5" />
                Corregir
              </button>
              <button
                onClick={() => onOpenCorrection('completa')}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/90 px-3 py-2 text-xs font-semibold text-slate-100 hover:bg-slate-700"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Regenerar
              </button>
              <button
                onClick={onOpenSignModal}
                disabled={!canSign}
                className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold transition ${
                  canSign
                    ? 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                    : 'cursor-not-allowed bg-slate-800 text-slate-500 border border-slate-700/60'
                }`}
                title={
                  !episode.qaPassed
                    ? 'Deshabilitado: QA bloqueado'
                    : !hashMatches
                      ? 'Deshabilitado: hash no coincide con activo R2'
                      : isApproved
                        ? 'Episodio ya firmado'
                        : 'Abrir modal de firma final'
                }
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                Firmar final
              </button>
            </div>

            {!canSign && !isApproved && (
              <p className="mt-2.5 text-xs text-rose-300">
                {!episode.qaPassed
                  ? 'La firma está deshabilitada porque el QA automático está bloqueado.'
                  : 'La firma está deshabilitada porque el SHA-256 no coincide con el activo en R2.'}
              </p>
            )}
          </div>

          {/* Approved Signature Stamp */}
          {episode.signature && (
            <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-4 text-xs">
              <div className="flex items-center gap-2 font-bold text-emerald-300">
                <ShieldCheck className="h-4 w-4" />
                APROBADO PARA PUBLICAR
              </div>
              <dl className="mt-2.5 space-y-1.5 text-emerald-100/90">
                <div className="flex justify-between">
                  <dt className="text-emerald-300/70">Administrador:</dt>
                  <dd className="font-semibold">{episode.signature.admin}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-emerald-300/70">Timestamp:</dt>
                  <dd className="font-mono">{episode.signature.timestamp}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-emerald-300/70">Versión:</dt>
                  <dd className="font-mono font-bold">{episode.signature.version}</dd>
                </div>
                <div>
                  <dt className="text-emerald-300/70">SHA-256:</dt>
                  <dd className="mt-0.5 break-all font-mono text-[11px]">{episode.signature.sha256}</dd>
                </div>
              </dl>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
