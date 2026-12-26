import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  Lock,
  ShieldAlert,
  ShieldCheck,
  UserX,
  WifiOff,
} from 'lucide-react';
import type { DistributionChannel, EpisodeVersion, NavSection } from '../types/editorial';
import { shortHash } from '../data/mockData';

interface PanelViewProps {
  episode: EpisodeVersion;
  channels: DistributionChannel[];
  onOpenApproval: (jumpToSec?: number) => void;
  onNavigate: (section: NavSection) => void;
  onSimulateState: (mode: 'normal' | 'qa_blocked' | 'hash_mismatch' | 'absent' | 'channel_error') => void;
}

export function PanelView({
  episode,
  channels,
  onOpenApproval,
  onNavigate,
  onSimulateState,
}: PanelViewProps) {
  const hashMatches = episode.sha256 === episode.r2Sha256;
  const isApproved = Boolean(episode.signature);
  const failedChannel = channels.find((c) => c.status === 'error');
  const publishedAutoCount = channels.filter((c) => c.type === 'auto' && c.status === 'publicado').length;
  const firstQaIssue = episode.qaIssues[0];

  const getStatusBadge = () => {
    if (isApproved) {
      return {
        label: 'APROBADO PARA PUBLICAR',
        classes: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40',
      };
    }
    if (!episode.qaPassed) {
      return {
        label: 'QA BLOQUEADO',
        classes: 'bg-rose-500/15 text-rose-300 border-rose-500/40',
      };
    }
    if (!hashMatches) {
      return {
        label: 'HASH INCONSISTENTE (R2)',
        classes: 'bg-rose-500/15 text-rose-300 border-rose-500/40',
      };
    }
    if (episode.retainedByAbsence) {
      return {
        label: 'RETENIDO POR AUSENCIA',
        classes: 'bg-amber-500/15 text-amber-300 border-amber-500/40',
      };
    }
    return {
      label: 'PENDIENTE DE APROBACIÓN',
      classes: 'bg-amber-500/15 text-amber-300 border-amber-500/40',
    };
  };

  const badge = getStatusBadge();

  return (
    <div className="space-y-6">
      {/* Main Hero Card — matches Wireframe 1 */}
      <section className="rounded-xl border border-slate-800 bg-[#111622] p-6 shadow-lg">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-800/80 pb-5">
          <div>
            <div className="flex items-center gap-3">
              <h2 className="text-lg font-bold tracking-wide text-slate-100">EPISODIO DE HOY</h2>
              <span className="rounded bg-slate-800 px-2.5 py-0.5 font-mono text-xs font-semibold text-slate-300">
                15:00 · {episode.version}
              </span>
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <span
                className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-semibold tracking-wide ${badge.classes}`}
              >
                {isApproved ? <ShieldCheck className="h-3.5 w-3.5" /> : <Clock className="h-3.5 w-3.5" />}
                {badge.label}
              </span>
              <span className="text-sm text-slate-400">
                Límite <strong className="font-mono text-slate-200">08:00</strong>
              </span>
            </div>
          </div>

          <button
            onClick={() => onOpenApproval()}
            className="inline-flex items-center gap-2 rounded-lg bg-amber-500 px-4 py-2.5 text-sm font-semibold text-slate-950 shadow-sm transition hover:bg-amber-400 active:scale-[0.99]"
          >
            Abrir Centro de Aprobación
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>

        {/* 3 Core Status Rows from Wireframe 1 */}
        <div className="mt-5 grid gap-3 sm:grid-cols-3">
          {/* QA */}
          <div className="rounded-lg border border-slate-800 bg-[#0d121c] p-4">
            <div className="text-xs font-medium uppercase tracking-wider text-slate-400">QA</div>
            <div className="mt-2 flex items-center justify-between">
              <span className="font-mono text-base font-semibold text-slate-100">
                {episode.qaCapsulesPassed}/{episode.qaCapsulesTotal} cápsulas
              </span>
              {episode.qaPassed ? (
                <span className="inline-flex items-center gap-1 text-sm font-semibold text-emerald-400">
                  <CheckCircle2 className="h-4 w-4" /> ✓
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-sm font-semibold text-rose-400">
                  <AlertTriangle className="h-4 w-4" /> Bloqueado
                </span>
              )}
            </div>
            {!episode.qaPassed && firstQaIssue && (
              <button
                onClick={() => onOpenApproval(firstQaIssue.timestampSec)}
                className="mt-2 text-xs font-medium text-rose-300 underline decoration-rose-400/60 underline-offset-2 hover:text-rose-200"
              >
                Ir al segundo {firstQaIssue.timestampLabel} (Cápsula {firstQaIssue.capsuleId}) →
              </button>
            )}
          </div>

          {/* Firma */}
          <div className="rounded-lg border border-slate-800 bg-[#0d121c] p-4">
            <div className="text-xs font-medium uppercase tracking-wider text-slate-400">Firma</div>
            <div className="mt-2 flex items-center justify-between">
              <span className="font-mono text-base font-semibold text-slate-100">
                {isApproved ? '1/1 aprobaciones' : '0/1 aprobaciones'}
              </span>
              {isApproved ? (
                <span className="inline-flex items-center gap-1 text-sm font-semibold text-emerald-400">
                  <ShieldCheck className="h-4 w-4" /> Firmado
                </span>
              ) : (
                <span className="text-xs font-medium text-amber-300">Pendiente</span>
              )}
            </div>
            {episode.signature ? (
              <div className="mt-2 space-y-0.5 text-xs text-slate-400">
                <div>
                  Admin: <span className="text-slate-200">{episode.signature.admin}</span>
                </div>
                <div className="font-mono text-[11px]">
                  {episode.signature.timestamp} · {shortHash(episode.signature.sha256)}
                </div>
              </div>
            ) : episode.retainedByAbsence ? (
              <p className="mt-2 text-xs text-amber-300/90">
                Producción completa; retenido por ausencia del administrador.
              </p>
            ) : null}
          </div>

          {/* Distribución */}
          <div className="rounded-lg border border-slate-800 bg-[#0d121c] p-4">
            <div className="text-xs font-medium uppercase tracking-wider text-slate-400">Distribución</div>
            <div className="mt-2 flex items-center justify-between">
              <span className="text-base font-semibold text-slate-100">
                {!isApproved
                  ? 'Bloqueada'
                  : failedChannel
                    ? `Error en ${failedChannel.name}`
                    : publishedAutoCount === 2
                      ? 'Publicada'
                      : 'Habilitada'}
              </span>
              {!isApproved ? (
                <Lock className="h-4 w-4 text-slate-400" />
              ) : failedChannel ? (
                <WifiOff className="h-4 w-4 text-rose-400" />
              ) : (
                <CheckCircle2 className="h-4 w-4 text-emerald-400" />
              )}
            </div>
            <button
              onClick={() => onNavigate('distribucion')}
              className="mt-2 text-xs font-medium text-amber-300 hover:text-amber-200"
            >
              {failedChannel
                ? `Reintentar ${failedChannel.name} con misma idempotency key →`
                : 'Ver distribución y paquetes sociales →'}
            </button>
          </div>
        </div>

        {/* Critical Window Timeline (06:30–08:00) */}
        <div className="mt-6 rounded-lg border border-slate-800/90 bg-[#0b0f18] px-4 py-3.5">
          <div className="mb-2 flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            <span>Ventana crítica 06:30–07:45</span>
            <span className="font-mono text-amber-300">Hora actual: 06:32</span>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="flex items-center gap-2 text-sm text-emerald-300">
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-emerald-500/20 text-xs font-bold">
                ✓
              </span>
              <span className="font-mono font-semibold">06:30</span>
              <span className="text-slate-300">listo ✓</span>
            </div>
            <div className="flex items-center gap-2 text-sm text-amber-300">
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-amber-500/20 text-xs font-bold">
                !
              </span>
              <span className="font-mono font-semibold">06:45</span>
              <span className="text-slate-300">alerta si no listo</span>
            </div>
            <div className="flex items-center gap-2 text-sm text-slate-300">
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-slate-700/60 text-xs font-bold">
                →
              </span>
              <span className="font-mono font-semibold">08:00</span>
              <span className="text-slate-300">publicar</span>
            </div>
          </div>
        </div>
      </section>

      {/* Interactive Simulator for the 4+ Mandatory States */}
      <section className="rounded-xl border border-slate-800/80 bg-[#0e131e] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Simulador de estados interactivos obligatorios
            </h3>
            <p className="text-xs text-slate-500">
              Prueba en vivo cada escenario de bloqueo, retención, hash inconsistente o error de canal.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => onSimulateState('normal')}
              className="rounded-md border border-slate-700 bg-slate-800/70 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700"
            >
              Listo para firma
            </button>
            <button
              onClick={() => onSimulateState('qa_blocked')}
              className="inline-flex items-center gap-1 rounded-md border border-rose-500/40 bg-rose-500/10 px-2.5 py-1.5 text-xs font-medium text-rose-300 hover:bg-rose-500/20"
            >
              <ShieldAlert className="h-3.5 w-3.5" />
              QA bloqueado
            </button>
            <button
              onClick={() => onSimulateState('hash_mismatch')}
              className="inline-flex items-center gap-1 rounded-md border border-rose-500/40 bg-rose-500/10 px-2.5 py-1.5 text-xs font-medium text-rose-300 hover:bg-rose-500/20"
            >
              Hash inconsistente
            </button>
            <button
              onClick={() => onSimulateState('absent')}
              className="inline-flex items-center gap-1 rounded-md border border-amber-500/40 bg-amber-500/10 px-2.5 py-1.5 text-xs font-medium text-amber-300 hover:bg-amber-500/20"
            >
              <UserX className="h-3.5 w-3.5" />
              Retenido por ausencia
            </button>
            <button
              onClick={() => onSimulateState('channel_error')}
              className="inline-flex items-center gap-1 rounded-md border border-orange-500/40 bg-orange-500/10 px-2.5 py-1.5 text-xs font-medium text-orange-300 hover:bg-orange-500/20"
            >
              <WifiOff className="h-3.5 w-3.5" />
              Error de canal (YT)
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
