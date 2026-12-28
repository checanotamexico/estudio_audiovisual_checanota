'use client';

import { useState } from 'react';
import {
  CheckSquare,
  Cpu,
  FileText,
  Film,
  FolderArchive,
  LayoutDashboard,
  MessageCircle,
  Newspaper,
  Send,
  Settings,
  UserCheck,
  Users,
} from 'lucide-react';
import type {
  ChannelId,
  CorrectionJob,
  DistributionChannel,
  EpisodeVersion,
  NavSection,
  NewsItem,
  NewsStatus,
} from './types/editorial';
import {
  INITIAL_CAPSULES,
  INITIAL_CHANNELS,
  INITIAL_NEWS,
  INITIAL_VERSIONS,
  MISMATCH_R2_SHA256,
  VALID_SHA256_V12,
} from './data/mockData';
import { PanelView, type SimulationMode } from './components/PanelView';
import { ApprovalCenterView } from './components/ApprovalCenterView';
import { SignModal } from './components/SignModal';
import { CorrectionModal } from './components/CorrectionModal';
import { DistributionView } from './components/DistributionView';
import { ConfiguracionView } from './components/ConfiguracionView';
import {
  ArchivosView,
  EdicionView,
  GuionesView,
  NoticiasView,
  PersonajesView,
  ProduccionView,
} from './components/SecondaryViews';

const NAV_ITEMS: { id: NavSection; label: string; icon: typeof LayoutDashboard }[] = [
  { id: 'panel', label: 'Panel', icon: LayoutDashboard },
  { id: 'noticias', label: 'Noticias', icon: Newspaper },
  { id: 'personajes', label: 'Personajes', icon: Users },
  { id: 'guiones', label: 'Guiones', icon: FileText },
  { id: 'produccion', label: 'Producción', icon: Cpu },
  { id: 'edicion', label: 'Edición', icon: Film },
  { id: 'aprobacion', label: 'Aprobación', icon: CheckSquare },
  { id: 'distribucion', label: 'Distribución', icon: Send },
  { id: 'archivos', label: 'Archivos', icon: FolderArchive },
  { id: 'configuracion', label: 'Configuración', icon: Settings },
];

export default function App() {
  const [activeNav, setActiveNav] = useState<NavSection>('panel');
  const [versions, setVersions] = useState<EpisodeVersion[]>(INITIAL_VERSIONS);
  const [selectedVersionId, setSelectedVersionId] = useState<string>('v12');
  const [news, setNews] = useState<NewsItem[]>(INITIAL_NEWS);
  const [channels, setChannels] = useState<DistributionChannel[]>(INITIAL_CHANNELS);
  const [jobs, setJobs] = useState<CorrectionJob[]>([]);
  const [seekSec, setSeekSec] = useState<number | undefined>(undefined);
  const [showSignModal, setShowSignModal] = useState(false);
  const [correctionMode, setCorrectionMode] = useState<'capsula' | 'completa' | null>(null);
  const [whatsappNotice, setWhatsappNotice] = useState(false);
  const [critical0645, setCritical0645] = useState(false);

  const activeAdmin = 'Héctor Morales (Administrador)';
  const currentEpisode = versions.find((v) => v.version === selectedVersionId) ?? versions[0];

  const nextVersionNumber =
    Math.max(...versions.map((v) => Number(v.version.replace('v', '')) || 12)) + 1;
  const nextVersion = `v${nextVersionNumber}`;

  const updateCurrentEpisode = (updater: (ep: EpisodeVersion) => EpisodeVersion) => {
    setVersions((prev) => prev.map((v) => (v.version === currentEpisode.version ? updater(v) : v)));
  };

  const handleOpenApproval = (jumpToSec?: number) => {
    setSeekSec(jumpToSec);
    setActiveNav('aprobacion');
  };

  const handleUpdateNewsStatus = (id: string, status: NewsStatus) => {
    setNews((prev) => prev.map((n) => (n.id === id ? { ...n, status } : n)));
  };

  const handleConfirmSign = (selectedChannels: string[]) => {
    const timestamp = 'Mié 17 dic 2026, 06:34:18 CST';
    setCritical0645(false);
    updateCurrentEpisode((ep) => ({
      ...ep,
      versionStatus: 'Firmada',
      retainedByAbsence: false,
      signature: {
        admin: activeAdmin,
        timestamp,
        version: ep.version,
        sha256: ep.sha256,
        channels: selectedChannels,
      },
    }));
    setShowSignModal(false);
  };

  const handleCreateJob = (payload: {
    mode: 'capsula' | 'completa';
    segmentId?: number;
    character?: string;
    reason: string;
    affectedRange: string;
    assetsUsed: string[];
    expectedImpact: string;
  }) => {
    const newHash = `${Math.random().toString(16).slice(2, 10)}${VALID_SHA256_V12.slice(8)}`;
    const newJob: CorrectionJob = {
      id: `job-${Date.now()}`,
      sourceVersion: currentEpisode.version,
      targetVersion: nextVersion,
      mode: payload.mode,
      segmentId: payload.segmentId,
      character: payload.character,
      reason: payload.reason,
      affectedRange: payload.affectedRange,
      assetsUsed: payload.assetsUsed,
      expectedImpact: payload.expectedImpact,
      status: 'completado',
      createdAt: 'Mié 17 dic, 06:36:05',
    };

    const newVersion: EpisodeVersion = {
      ...currentEpisode,
      version: nextVersion,
      versionStatus: 'Aprobada',
      createdAt: 'Mié 17 dic, 06:36:42',
      sha256: newHash,
      r2Sha256: newHash,
      r2Key: `r2://michinoticiero-prod/episodes/2026-12-17/${nextVersion}/master_15m.mp4`,
      qaPassed: true,
      qaCapsulesPassed: 8,
      qaCapsulesTotal: 8,
      qaIssues: [],
      signature: undefined,
      retainedByAbsence: false,
      notes:
        payload.mode === 'capsula'
          ? `Corrección puntual de cápsula #${payload.segmentId} (${payload.character}): ${payload.reason}`
          : `Regeneración completa desde ${currentEpisode.version}: ${payload.reason}`,
    };

    setCritical0645(false);
    setVersions((prev) => [
      newVersion,
      ...prev.map((v) => ({ ...v, versionStatus: 'Obsoleta' as const })),
    ]);
    setSelectedVersionId(nextVersion);
    setJobs((prev) => [newJob, ...prev]);
    setCorrectionMode(null);
  };

  const handlePublishChannel = (channelId: ChannelId) => {
    setChannels((prev) =>
      prev.map((ch) =>
        ch.id === channelId
          ? { ...ch, status: 'Publicado', attempts: ch.attempts + 1, errorMessage: undefined }
          : ch
      )
    );
  };

  const handleSimulateChannelError = (channelId: ChannelId) => {
    setChannels((prev) =>
      prev.map((ch) =>
        ch.id === channelId
          ? {
              ...ch,
              status: 'Error',
              attempts: Math.max(1, ch.attempts + 1),
              errorMessage: `Timeout 504 al conectar con API de ${ch.name}. Reintenta usando la misma idempotency key.`,
            }
          : ch
      )
    );
  };

  const handleRetryChannel = (channelId: ChannelId) => {
    setChannels((prev) =>
      prev.map((ch) =>
        ch.id === channelId
          ? { ...ch, status: 'Publicado', attempts: ch.attempts + 1, errorMessage: undefined }
          : ch
      )
    );
  };

  const handleSimulateState = (mode: SimulationMode) => {
    if (mode === 'normal') {
      setCritical0645(false);
      updateCurrentEpisode((ep) => ({
        ...ep,
        versionStatus: 'Aprobada',
        qaPassed: true,
        qaCapsulesPassed: 8,
        qaIssues: [],
        r2Sha256: ep.sha256,
        retainedByAbsence: false,
        signature: undefined,
      }));
      setChannels(INITIAL_CHANNELS);
    } else if (mode === 'critical_0645') {
      setCritical0645(true);
      setWhatsappNotice(true);
      updateCurrentEpisode((ep) => ({
        ...ep,
        versionStatus: 'Borrador',
        qaPassed: false,
        qaCapsulesPassed: 6,
        signature: undefined,
        r2Sha256: ep.sha256,
        qaIssues: [
          {
            id: 'qa-err-silence',
            capsuleId: 4,
            timestampSec: 368,
            timestampLabel: '06:08',
            severity: 'bloqueante',
            code: 'SILENCE_OVER_3S',
            description: 'Silencio mayor a 3 segundos (3.8 s) detectado en Cápsula #4 (Michi Movilidad).',
            nextAction: 'Corregir puntualmente audio de Cápsula #4 y re-ejecutar QA.',
          },
        ],
      }));
    } else if (mode === 'qa_blocked') {
      setCritical0645(false);
      updateCurrentEpisode((ep) => ({
        ...ep,
        versionStatus: 'Borrador',
        qaPassed: false,
        qaCapsulesPassed: 7,
        signature: undefined,
        r2Sha256: ep.sha256,
        qaIssues: [
          {
            id: 'qa-err-cap3',
            capsuleId: 3,
            timestampSec: 258,
            timestampLabel: '04:18',
            severity: 'bloqueante',
            code: 'LIPSYNC_DRIFT_GT_120MS',
            description: 'Desfase labial crítico (+160 ms) detectado en Cápsula #3 (CAT-03 · Michi Analista).',
            nextAction: 'Aplicar corrección puntual en Cápsula #3 o regenerar episodio.',
          },
        ],
      }));
    } else if (mode === 'hash_mismatch') {
      setCritical0645(false);
      updateCurrentEpisode((ep) => ({
        ...ep,
        versionStatus: 'Borrador',
        qaPassed: true,
        qaCapsulesPassed: 8,
        qaIssues: [],
        signature: undefined,
        r2Sha256: MISMATCH_R2_SHA256,
      }));
    } else if (mode === 'absent') {
      setCritical0645(false);
      updateCurrentEpisode((ep) => ({
        ...ep,
        versionStatus: 'Aprobada',
        qaPassed: true,
        qaCapsulesPassed: 8,
        qaIssues: [],
        r2Sha256: ep.sha256,
        retainedByAbsence: true,
        signature: undefined,
      }));
    } else if (mode === 'channel_error') {
      setCritical0645(false);
      updateCurrentEpisode((ep) => ({
        ...ep,
        versionStatus: 'Firmada',
        qaPassed: true,
        qaCapsulesPassed: 8,
        qaIssues: [],
        r2Sha256: ep.sha256,
        retainedByAbsence: false,
        signature: ep.signature ?? {
          admin: activeAdmin,
          timestamp: 'Mié 17 dic 2026, 06:34:18 CST',
          version: ep.version,
          sha256: ep.sha256,
          channels: ['Web', 'YouTube', 'Facebook (paquete)', 'TikTok (paquete)', 'Instagram (paquete)'],
        },
      }));
      handleSimulateChannelError('youtube');
      setActiveNav('distribucion');
    }
  };

  return (
    <div className="min-h-screen bg-[#0b0e14] text-slate-100">
      <header className="sticky top-0 z-30 border-b border-slate-800 bg-[#0e131d]/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-4">
            <button
              onClick={() => setActiveNav('panel')}
              className="flex items-center gap-2 text-left"
            >
              <span className="flex h-7 w-7 items-center justify-center rounded-md bg-amber-500 font-mono text-xs font-black text-slate-950">
                MN
              </span>
              <span className="text-sm font-extrabold tracking-wider text-slate-100">EL MICHINOTICIERO</span>
            </button>
            <span className="hidden h-4 w-px bg-slate-700 sm:inline-block" />
            <span className="font-mono text-xs text-slate-300">
              Mié 17 dic, {critical0645 ? '06:46' : '06:32'} CST
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setWhatsappNotice((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-3 py-1.5 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/20"
            >
              <MessageCircle className="h-3.5 w-3.5" />
              WhatsApp
            </button>
            <div className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/80 px-3 py-1.5 text-xs font-semibold text-slate-200">
              <UserCheck className="h-3.5 w-3.5 text-amber-400" />
              Administrador
            </div>
          </div>
        </div>

        {whatsappNotice && (
          <div
            className={`border-t px-4 py-2 text-center text-xs ${
              critical0645
                ? 'border-rose-500/40 bg-rose-950/60 text-rose-200'
                : 'border-emerald-500/20 bg-emerald-950/40 text-emerald-200'
            }`}
          >
            {critical0645
              ? 'ALERTA CRÍTICA 06:45 · WhatsApp enviado a ambos administradores (Héctor Morales y Valeria Mendoza): episodio no listo para revisión.'
              : 'Canal WhatsApp activo · Ambos administradores suscritos (Héctor Morales y Valeria Mendoza). Alerta crítica programada a las 06:45 si el episodio no está listo.'}
          </div>
        )}
      </header>

      <div className="mx-auto flex max-w-7xl flex-col gap-6 px-4 py-6 md:flex-row">
        <aside className="w-full shrink-0 md:w-52">
          <nav className="flex gap-1 overflow-x-auto rounded-xl border border-slate-800 bg-[#111622] p-2 md:flex-col">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = activeNav === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setActiveNav(item.id)}
                  className={`flex shrink-0 items-center gap-2.5 rounded-lg border px-3 py-2 text-left text-xs font-semibold transition ${
                    isActive
                      ? 'border-amber-500/30 bg-amber-500/15 text-amber-300'
                      : 'border-transparent text-slate-400 hover:bg-slate-800/60 hover:text-slate-200'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </aside>

        <main className="min-w-0 flex-1">
          {activeNav === 'panel' && (
            <PanelView
              episode={currentEpisode}
              channels={channels}
              critical0645={critical0645}
              onOpenApproval={handleOpenApproval}
              onNavigate={setActiveNav}
              onSimulateState={handleSimulateState}
              onTriggerWhatsapp={() => setWhatsappNotice(true)}
            />
          )}

          {activeNav === 'noticias' && (
            <NoticiasView news={news} onUpdateNewsStatus={handleUpdateNewsStatus} />
          )}

          {activeNav === 'personajes' && <PersonajesView />}

          {activeNav === 'guiones' && (
            <GuionesView
              capsules={INITIAL_CAPSULES}
              versions={versions}
              currentVersion={currentEpisode.version}
            />
          )}

          {activeNav === 'produccion' && (
            <ProduccionView
              episode={currentEpisode}
              capsules={INITIAL_CAPSULES}
              jobs={jobs}
              onOpenCorrection={(mode) => setCorrectionMode(mode)}
              onOpenApproval={handleOpenApproval}
            />
          )}

          {activeNav === 'edicion' && (
            <EdicionView
              episode={currentEpisode}
              capsules={INITIAL_CAPSULES}
              onOpenCorrection={(mode) => setCorrectionMode(mode)}
            />
          )}

          {activeNav === 'aprobacion' && (
            <ApprovalCenterView
              episode={currentEpisode}
              allVersions={versions}
              capsules={INITIAL_CAPSULES}
              channels={channels}
              initialSeekSec={seekSec}
              onBackToPanel={() => setActiveNav('panel')}
              onSelectVersion={(v) => setSelectedVersionId(v)}
              onOpenCorrection={(mode) => setCorrectionMode(mode)}
              onOpenSignModal={() => setShowSignModal(true)}
            />
          )}

          {activeNav === 'distribucion' && (
            <DistributionView
              episode={currentEpisode}
              channels={channels}
              onPublishChannel={handlePublishChannel}
              onRetryChannel={handleRetryChannel}
              onSimulateChannelError={handleSimulateChannelError}
            />
          )}

          {activeNav === 'archivos' && (
            <ArchivosView
              versions={versions}
              onInspectVersion={(v) => {
                setSelectedVersionId(v);
                setActiveNav('aprobacion');
              }}
            />
          )}

          {activeNav === 'configuracion' && (
            <ConfiguracionView onTestWhatsapp={() => setWhatsappNotice(true)} />
          )}
        </main>
      </div>

      {showSignModal && (
        <SignModal
          episode={currentEpisode}
          activeAdmin={activeAdmin}
          onClose={() => setShowSignModal(false)}
          onConfirmSign={handleConfirmSign}
        />
      )}

      {correctionMode && (
        <CorrectionModal
          episode={currentEpisode}
          nextVersion={nextVersion}
          initialMode={correctionMode}
          capsules={INITIAL_CAPSULES}
          activeJobs={jobs}
          onClose={() => setCorrectionMode(null)}
          onCreateJob={handleCreateJob}
        />
      )}
    </div>
  );
}
