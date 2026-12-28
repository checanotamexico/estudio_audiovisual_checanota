import {
  AlertOctagon,
  AlertTriangle,
  ArrowRight,
  Bell,
  CheckCircle2,
  Clock,
  Info,
  Lock,
  MessageCircle,
  ShieldAlert,
  ShieldCheck,
  UserX,
  WifiOff,
} from 'lucide-react';
import type {
  AlertSeverity,
  DistributionChannel,
  EpisodeStatus,
  EpisodeVersion,
  NavSection,
  PriorityAlert,
} from '../types/editorial';
import { shortHash } from '../data/mockData';

export type SimulationMode =
  | 'normal'
  | 'qa_blocked'
  | 'hash_mismatch'
  | 'absent'
  | 'critical_0645'
  | 'channel_error';

interface PanelViewProps {
  episode: EpisodeVersion;
  channels: DistributionChannel[];
  critical0645: boolean;
  onOpenApproval: (jumpToSec?: number) => void;
  onNavigate: (section: NavSection) => void;
  onSimulateState: (mode: SimulationMode) => void;
  onTriggerWhatsapp: () => void;
}

const SEVERITY_STYLES: Record<AlertSeverity, { badge: string; border: string; icon: typeof AlertOctagon }> = {
  Crítica: {
    badge: 'bg-rose-500/20 text-rose-200 border-rose-500/50',
    border: 'border-rose-500/50 bg-rose-500/10',
    icon: AlertOctagon,
  },
  Bloqueante: {
    badge: 'bg-red-500/20 text-red-200 border-red-500/50',
    border: 'border-red-500/40 bg-red-500/5',
    icon: ShieldAlert,
  },
  'Acción requerida': {
    badge: 'bg-amber-500/20 text-amber-200 border-amber-500/50',
    border: 'border-amber-500/40 bg-amber-500/5',
    icon: Bell,
  },
  Informativa: {
    badge: 'bg-sky-500/20 text-sky-200 border-sky-500/40',
    border: 'border-slate-800 bg-[#0d121c]',
    icon: Info,
  },
};

export function PanelView({
  episode,
  channels,
  critical0645,
  onOpenApproval,
  onNavigate,
  onSimulateState,
  onTriggerWhatsapp,
}: PanelViewProps) {
  const hashMatches = episode.sha256 === episode.r2Sha256;
  const isSigned = Boolean(episode.signature);
  const failedChannel = channels.find((c) => c.status === 'Error');
  const publishedAutoCount = channels.filter((c) => c.type === 'auto' && c.status === 'Publicado').length;
  const firstQaIssue = episode.qaIssues[0];

  // Regla UX: Mostrar estado de producción y publicación por separado
  const productionStatus: EpisodeStatus = critical0645
    ? 'En producción'
    : !episode.qaPassed
      ? 'QA bloqueado'
      : episode.retainedByAbsence
        ? 'Retenido'
        : isSigned
          ? 'Aprobado para publicar'
          : 'Pendiente de aprobación';

  const publicationStatus: { label: string; detail: string; tone: string } = publishedAutoCount === 2
    ? {
        label: 'Publicado',
        detail: 'Web y YouTube en vivo; paquetes sociales disponibles',
        tone: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40',
      }
    : failedChannel
      ? {
          label: `Error en ${failedChannel.name}`,
          detail: 'Reintento idempotente requerido solo en el canal afectado',
          tone: 'bg-rose-500/15 text-rose-300 border-rose-500/40',
        }
      : isSigned
        ? {
            label: 'Aprobado para publicar (08:00)',
            detail: 'Firma final vigente; distribución desbloqueada',
            tone: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40',
          }
        : {
            label: 'Retenido · No publicar',
            detail: 'Sin firma final vigente no se ejecuta distribución',
            tone: 'bg-amber-500/15 text-amber-300 border-amber-500/40',
          };

  const productionBadgeClasses =
    productionStatus === 'Aprobado para publicar'
      ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
      : productionStatus === 'QA bloqueado'
        ? 'bg-rose-500/15 text-rose-300 border-rose-500/40'
        : 'bg-amber-500/15 text-amber-300 border-amber-500/40';

  // Alertas prioritarias según especificación IA
  const alerts: PriorityAlert[] = [];

  if (critical0645) {
    alerts.push({
      id: 'al-critica',
      severity: 'Crítica',
      title: 'Episodio no listo a las 06:45 — enviar WhatsApp a ambos administradores',
      description:
        'Se superó el umbral de 06:45 sin maestro aprobado por QA. Escalamiento automático por WhatsApp a Héctor Morales y Valeria Mendoza.',
      time: '06:45',
      actionLabel: 'Notificar por WhatsApp',
    });
  }

  if (!episode.qaPassed && firstQaIssue) {
    alerts.push({
      id: 'al-bloqueante',
      severity: 'Bloqueante',
      title: `QA bloqueado: ${firstQaIssue.code} en Cápsula #${firstQaIssue.capsuleId}`,
      description: `${firstQaIssue.description} Siguiente acción: ${firstQaIssue.nextAction}`,
      time: '06:28',
      actionLabel: `Saltar a ${firstQaIssue.timestampLabel}`,
      jumpToSec: firstQaIssue.timestampSec,
    });
  }

  if (!hashMatches) {
    alerts.push({
      id: 'al-hash',
      severity: 'Bloqueante',
      title: 'Discrepancia de hash SHA-256 entre expediente y activo R2',
      description: 'La firma final permanece bloqueada hasta validar la integridad del maestro en Cloudflare R2.',
      time: '06:31',
      actionLabel: 'Revisar en Aprobación',
      targetNav: 'aprobacion',
    });
  }

  if (!isSigned) {
    alerts.push({
      id: 'al-accion',
      severity: 'Acción requerida',
      title: 'Falta aprobación final antes de las 08:00',
      description:
        'Revisa el expediente editorial, video, QA y hash SHA-256 de la versión vigente para firmar la aprobación final.',
      time: 'Límite 08:00',
      actionLabel: 'Abrir expediente',
      targetNav: 'aprobacion',
    });
  }

  if (episode.autoAdvancedAt0430) {
    alerts.push({
      id: 'al-info-0430',
      severity: 'Informativa',
      title: 'Avance automático por corte de las 04:30',
      description:
        'La selección editorial avanzó automáticamente con nota de retención al corte de las 04:30 para proteger el render de las 05:00.',
      time: '04:30',
      actionLabel: 'Ver fuentes',
      targetNav: 'noticias',
    });
  }

  // Línea de tiempo operativa según flujo diario Mermaid
  const timelineSteps = [
    {
      time: '03:00',
      label: 'Investigación',
      sub: 'Propuestas y fuentes',
      state: 'done' as const,
      nav: 'noticias' as NavSection,
    },
    {
      time: '03:30',
      label: 'Evaluación y verificación',
      sub: 'Confiabilidad de fuentes',
      state: 'done' as const,
      nav: 'noticias' as NavSection,
    },
    {
      time: '04:30',
      label: 'Selección editorial',
      sub: episode.autoAdvancedAt0430 ? 'Avance auto + nota retención' : 'Selección humana',
      state: 'done' as const,
      nav: 'noticias' as NavSection,
    },
    {
      time: '04:45',
      label: 'Guion y escaleta',
      sub: '5 segmentos · 8 cápsulas',
      state: 'done' as const,
      nav: 'guiones' as NavSection,
    },
    {
      time: '05:00',
      label: 'Render de cápsulas',
      sub: critical0645 ? 'En producción (retraso)' : '8/8 renderizadas',
      state: critical0645 ? ('active' as const) : ('done' as const),
      nav: 'produccion' as NavSection,
    },
    {
      time: '06:15',
      label: 'QA automático',
      sub: episode.qaPassed ? 'Aprobado (sin bloqueos)' : 'Bloqueo → regenerar',
      state: !episode.qaPassed ? ('blocked' as const) : critical0645 ? ('pending' as const) : ('done' as const),
      nav: 'produccion' as NavSection,
    },
    {
      time: '06:30',
      label: 'Centro de aprobación',
      sub: isSigned ? `Firmada ${episode.version}` : 'Pendiente firma SHA-256',
      state: isSigned ? ('done' as const) : ('active' as const),
      nav: 'aprobacion' as NavSection,
    },
    {
      time: '08:00',
      label: 'Distribución',
      sub: isSigned ? 'Habilitada' : 'Retenido, no publicar',
      state: publishedAutoCount === 2 ? ('done' as const) : isSigned ? ('active' as const) : ('pending' as const),
      nav: 'distribucion' as NavSection,
    },
  ];

  return (
    <div className="space-y-6">
      {/* 1. Resumen diario (producción y publicación separados) */}
      <section className="rounded-xl border border-slate-800 bg-[#111622] p-6 shadow-lg">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-800/80 pb-5">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="text-lg font-bold tracking-wide text-slate-100">RESUMEN DIARIO · EPISODIO DE HOY</h2>
              <span className="rounded bg-slate-800 px-2.5 py-0.5 font-mono text-xs font-semibold text-amber-300">
                15:00 · {episode.version} ({episode.versionStatus})
              </span>
            </div>

            {/* Estados separados: Producción vs Publicación */}
            <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
              <div className="rounded-lg border border-slate-800 bg-[#0c101a] px-3 py-2">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  Estado de producción
                </div>
                <div className="mt-1 flex items-center gap-2">
                  <span
                    className={`inline-flex items-center gap-1.5 rounded border px-2 py-0.5 text-xs font-semibold ${productionBadgeClasses}`}
                  >
                    {productionStatus === 'Aprobado para publicar' ? (
                      <ShieldCheck className="h-3.5 w-3.5" />
                    ) : (
                      <Clock className="h-3.5 w-3.5" />
                    )}
                    {productionStatus}
                  </span>
                </div>
              </div>

              <div className="rounded-lg border border-slate-800 bg-[#0c101a] px-3 py-2">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  Estado de publicación
                </div>
                <div className="mt-1 flex items-center gap-2">
                  <span
                    className={`inline-flex items-center gap-1.5 rounded border px-2 py-0.5 text-xs font-semibold ${publicationStatus.tone}`}
                  >
                    {isSigned ? <CheckCircle2 className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />}
                    {publicationStatus.label}
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-slate-400">{publicationStatus.detail}</p>
              </div>
            </div>
          </div>

          <div className="flex flex-col items-end gap-2">
            <button
              onClick={() => onOpenApproval()}
              className="inline-flex items-center gap-2 rounded-lg bg-amber-500 px-4 py-2.5 text-sm font-semibold text-slate-950 shadow-sm transition hover:bg-amber-400 active:scale-[0.99]"
            >
              Abrir expediente de aprobación
              <ArrowRight className="h-4 w-4" />
            </button>
            <span className="text-xs text-slate-400">
              Corte de publicación: <strong className="font-mono text-slate-200">08:00 CST</strong>
            </span>
          </div>
        </div>

        {/* 3 tarjetas clave */}
        <div className="mt-5 grid gap-3 sm:grid-cols-3">
          <div className="rounded-lg border border-slate-800 bg-[#0d121c] p-4">
            <div className="text-xs font-medium uppercase tracking-wider text-slate-400">QA automático</div>
            <div className="mt-2 flex items-center justify-between">
              <span className="font-mono text-base font-semibold text-slate-100">
                {episode.qaCapsulesPassed}/{episode.qaCapsulesTotal} cápsulas
              </span>
              {episode.qaPassed ? (
                <span className="inline-flex items-center gap-1 text-sm font-semibold text-emerald-400">
                  <CheckCircle2 className="h-4 w-4" /> QA aprobado
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-sm font-semibold text-rose-400">
                  <AlertTriangle className="h-4 w-4" /> QA bloqueado
                </span>
              )}
            </div>
            {!episode.qaPassed && firstQaIssue ? (
              <button
                onClick={() => onOpenApproval(firstQaIssue.timestampSec)}
                className="mt-2 text-xs font-medium text-rose-300 underline decoration-rose-400/60 underline-offset-2 hover:text-rose-200"
              >
                Ir al segundo {firstQaIssue.timestampLabel} (Cápsula #{firstQaIssue.capsuleId}) →
              </button>
            ) : (
              <p className="mt-2 text-xs text-slate-500">Sin silencios &gt;3s ni desfase labial crítico.</p>
            )}
          </div>

          <div className="rounded-lg border border-slate-800 bg-[#0d121c] p-4">
            <div className="text-xs font-medium uppercase tracking-wider text-slate-400">Firma SHA-256</div>
            <div className="mt-2 flex items-center justify-between">
              <span className="font-mono text-base font-semibold text-slate-100">
                {isSigned ? `Firmada (${episode.version})` : 'Pendiente'}
              </span>
              {isSigned ? (
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-400">
                  <ShieldCheck className="h-4 w-4" /> Vigente
                </span>
              ) : (
                <span className="text-xs font-medium text-amber-300">0/1 firmas</span>
              )}
            </div>
            {episode.signature ? (
              <div className="mt-2 space-y-0.5 text-xs text-slate-400">
                <div>{episode.signature.admin}</div>
                <div className="font-mono text-[11px]">
                  {episode.signature.timestamp} · {shortHash(episode.signature.sha256)}
                </div>
              </div>
            ) : (
              <p className="mt-2 font-mono text-[11px] text-slate-500">
                Hash vigente ({episode.version}): {shortHash(episode.sha256)}
              </p>
            )}
          </div>

          <div className="rounded-lg border border-slate-800 bg-[#0d121c] p-4">
            <div className="text-xs font-medium uppercase tracking-wider text-slate-400">Distribución</div>
            <div className="mt-2 flex items-center justify-between">
              <span className="text-base font-semibold text-slate-100">
                {!isSigned
                  ? 'Retenido'
                  : failedChannel
                    ? `Error (${failedChannel.name})`
                    : publishedAutoCount === 2
                      ? 'Publicada'
                      : 'Preparado'}
              </span>
              {!isSigned ? (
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
              Ver Web/YouTube y paquetes sociales →
            </button>
          </div>
        </div>
      </section>

      {/* 2. Alertas y tareas pendientes */}
      <section className="rounded-xl border border-slate-800 bg-[#111622] p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold uppercase tracking-wider text-slate-200">
              Alertas prioritarias y tareas pendientes ({alerts.length})
            </h3>
            <p className="text-xs text-slate-400">
              Clasificación operativa: Crítica (06:45 WhatsApp), Bloqueante (QA/render), Acción requerida (08:00) e Informativa (04:30).
            </p>
          </div>
        </div>

        <div className="space-y-2.5">
          {alerts.map((alert) => {
            const style = SEVERITY_STYLES[alert.severity];
            const Icon = style.icon;
            return (
              <div
                key={alert.id}
                className={`flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3.5 text-xs ${style.border}`}
              >
                <div className="flex items-start gap-3">
                  <Icon className="mt-0.5 h-4 w-4 shrink-0 text-slate-200" />
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`rounded border px-2 py-0.5 text-[10px] font-bold uppercase ${style.badge}`}>
                        {alert.severity}
                      </span>
                      <span className="font-mono text-[11px] text-slate-400">{alert.time}</span>
                      <span className="font-semibold text-slate-100">{alert.title}</span>
                    </div>
                    <p className="mt-1 text-slate-300">{alert.description}</p>
                  </div>
                </div>

                {alert.actionLabel && (
                  <button
                    onClick={() => {
                      if (alert.id === 'al-critica') onTriggerWhatsapp();
                      else if (typeof alert.jumpToSec === 'number') onOpenApproval(alert.jumpToSec);
                      else if (alert.targetNav) onNavigate(alert.targetNav);
                    }}
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-slate-700 bg-slate-800/90 px-3 py-1.5 font-semibold text-slate-100 hover:bg-slate-700"
                  >
                    {alert.id === 'al-critica' && <MessageCircle className="h-3.5 w-3.5 text-emerald-400" />}
                    {alert.actionLabel}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* 3. Línea de tiempo operativa (Flujo diario 03:00 → 08:00) */}
      <section className="rounded-xl border border-slate-800 bg-[#111622] p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold uppercase tracking-wider text-slate-200">
              Línea de tiempo operativa (Flujo diario 03:00 → 08:00)
            </h3>
            <p className="text-xs text-slate-400">
              Haz clic en cualquier etapa para abrir su módulo operativo.
            </p>
          </div>
          <span className="rounded bg-amber-500/15 px-2.5 py-1 font-mono text-xs font-semibold text-amber-300">
            Hora actual: {critical0645 ? '06:46 CST' : '06:32 CST'}
          </span>
        </div>

        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          {timelineSteps.map((step, idx) => (
            <button
              key={step.label}
              onClick={() => onNavigate(step.nav)}
              className={`rounded-lg border p-3 text-left transition hover:border-amber-500/50 ${
                step.state === 'blocked'
                  ? 'border-rose-500/50 bg-rose-500/10'
                  : step.state === 'active'
                    ? 'border-amber-500/50 bg-amber-500/10'
                    : step.state === 'done'
                      ? 'border-emerald-500/30 bg-[#0d121c]'
                      : 'border-slate-800 bg-[#0b0f18]'
              }`}
            >
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-mono font-bold text-slate-300">
                  {idx + 1}. {step.time}
                </span>
                <span
                  className={`font-mono text-[10px] font-bold uppercase ${
                    step.state === 'blocked'
                      ? 'text-rose-300'
                      : step.state === 'active'
                        ? 'text-amber-300'
                        : step.state === 'done'
                          ? 'text-emerald-400'
                          : 'text-slate-500'
                  }`}
                >
                  {step.state === 'done'
                    ? 'Completado'
                    : step.state === 'blocked'
                      ? 'Bloqueado'
                      : step.state === 'active'
                        ? 'En curso'
                        : 'Pendiente'}
                </span>
              </div>
              <div className="mt-1.5 text-xs font-bold text-slate-100">{step.label}</div>
              <div className="mt-0.5 text-[11px] text-slate-400">{step.sub}</div>
            </button>
          ))}
        </div>
      </section>

      {/* Simulador de escenarios operativos */}
      <section className="rounded-xl border border-slate-800/80 bg-[#0e131e] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Simulador de estados y alertas prioritarias
            </h3>
            <p className="text-xs text-slate-500">
              Prueba cada estado del flujo diario, alertas críticas 06:45, bloqueos QA, hash o error de canal.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => onSimulateState('normal')}
              className="rounded-md border border-slate-700 bg-slate-800/70 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700"
            >
              Pendiente de aprobación
            </button>
            <button
              onClick={() => onSimulateState('critical_0645')}
              className="inline-flex items-center gap-1 rounded-md border border-rose-500/50 bg-rose-500/15 px-2.5 py-1.5 text-xs font-medium text-rose-200 hover:bg-rose-500/25"
            >
              <AlertOctagon className="h-3.5 w-3.5" />
              Crítica 06:45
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
              Retenido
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
