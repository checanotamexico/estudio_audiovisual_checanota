'use client';

import { useState } from 'react';
import {
  CheckSquare,
  Cpu,
  DollarSign,
  FileText,
  Film,
  FolderArchive,
  LayoutDashboard,
  MessageCircle,
  Newspaper,
  Send,
  UserCheck,
  Users,
} from 'lucide-react';
import type {
  ChannelId,
  CorrectionJob,
  DistributionChannel,
  EpisodeVersion,
  NavSection,
} from './types/editorial';
import {
  INITIAL_CAPSULES,
  INITIAL_CHANNELS,
  INITIAL_VERSIONS,
  MISMATCH_R2_SHA256,
  VALID_SHA256_V12,
} from './data/mockData';
import { PanelView } from './components/PanelView';
import { ApprovalCenterView } from './components/ApprovalCenterView';
import { SignModal } from './components/SignModal';
import { CorrectionModal } from './components/CorrectionModal';
import { DistributionView } from './components/DistributionView';
import { CostsView } from './components/CostsView';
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
  { id: 'costos', label: 'Costos', icon: DollarSign },
];

export default function App() {
  const [activeNav, setActiveNav] = useState<NavSection>('panel');
  const [versions, setVersions] = useState<EpisodeVersion[]>(INITIAL_VERSIONS);
  const [selectedVersionId, setSelectedVersionId] = useState<string>('v12');
  const [channels, setChannels] = useState<DistributionChannel[]>(INITIAL_CHANNELS);
  const [jobs, setJobs] = useState<CorrectionJob[]>([]);
  const [seekSec, setSeekSec] = useState<number | undefined>(undefined);
  const [showSignModal, setShowSignModal] = useState(false);
  const [correctionMode, setCorrectionMode] = useState<'capsula' | 'completa' | null>(null);
  const [whatsappNotice, setWhatsappNotice] = useState(false);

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

  const handleConfirmSign = () => {
    const timestamp = 'Mié 17 dic 2026, 06:34:18 CST';
    updateCurrentEpisode((ep) => ({
      ...ep,
      retainedByAbsence: false,
      signature: {
        admin: activeAdmin,
        timestamp,
        version: ep.version,
        sha256: ep.sha256,
        channels: ['Web', 'YouTube', 'Facebook', 'TikTok', 'Instagram'],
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

    // Preserve previous version and prepend the new version
    setVersions((prev) => [newVersion, ...prev]);
    setSelectedVersionId(nextVersion);
    setJobs((prev) => [newJob, ...prev]);
    setCorrectionMode(null);
  };

  const handlePublishChannel = (channelId: ChannelId) => {
    setChannels((prev) =>
      prev.map((ch) =>
        ch.id === channelId
          ? { ...ch, status: 'publicado', attempts: ch.attempts + 1, errorMessage: undefined }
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
              status: 'error',
              attempts: Math.max(1, ch.attempts + 1),
              errorMessage: `Timeout 504 al conectar con API de ${ch.name}. Reintenta usando la misma idempotency key.`,
            }
          : ch
      )
    );
  };

  const handleRetryChannel = (channelId: ChannelId) => {
    // Retries ONLY that channel preserving the exact same idempotencyKey
    setChannels((prev) =>
      prev.map((ch) =>
        ch.id === channelId
          ? {
              ...ch,
              status: 'publicado',
              attempts: ch.attempts + 1,
              errorMessage: undefined,
            }
          : ch
      )
    );
  };

  const handleSimulateState = (
    mode: 'normal' | 'qa_blocked' | 'hash_mismatch' | 'absent' | 'channel_error'
  ) => {
    if (mode === 'normal') {
      updateCurrentEpisode((ep) => ({
        ...ep,
        qaPassed: true,
        qaCapsulesPassed: 8,
        qaIssues: [],
        r2Sha256: ep.sha256,
        retainedByAbsence: false,
        signature: undefined,
      }));
      setChannels(INITIAL_CHANNELS);
    } else if (mode === 'qa_blocked') {
      updateCurrentEpisode((ep) => ({
        ...ep,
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
            description: 'Desfase de lip-sync (+160 ms) detectado en Cápsula 3 (Michi Analista).',
          },
        ],
      }));
    } else if (mode === 'hash_mismatch') {
      updateCurrentEpisode((ep) => ({
        ...ep,
        qaPassed: true,
        qaCapsulesPassed: 8,
        qaIssues: [],
        signature: undefined,
        r2Sha256: MISMATCH_R2_SHA256,
      }));
    } else if (mode === 'absent') {
      updateCurrentEpisode((ep) => ({
        ...ep,
        qaPassed: true,
        qaCapsulesPassed: 8,
        qaIssues: [],
        r2Sha256: ep.sha256,
        retainedByAbsence: true,
        signature: undefined,
      }));
    } else if (mode === 'channel_error') {
      updateCurrentEpisode((ep) => ({
        ...ep,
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
          channels: ['Web', 'YouTube', 'Facebook', 'TikTok', 'Instagram'],
        },
      }));
      handleSimulateChannelError('youtube');
      setActiveNav('distribucion');
    }
  };

  return (
    <div className="min-h-screen bg-[#0b0e14] text-slate-100">
      {/* Top Bar matching Wireframe 1 */}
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
            <span className="font-mono text-xs text-slate-300">Mié 17 dic, 06:32</span>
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
          <div className="border-t border-emerald-500/20 bg-emerald-950/40 px-4 py-2 text-center text-xs text-emerald-200">
            Canal de alertas WhatsApp activo · Último ping 06:30:14 (“v12 lista para revisión”). Alerta automática programada a las 06:45 si sigue sin firma.
          </div>
        )}
      </header>

      {/* Main Shell: Sidebar + Content */}
      <div className="mx-auto flex max-w-7xl flex-col gap-6 px-4 py-6 md:flex-row">
        {/* Left Sidebar matching Wireframe 1 */}
        <aside className="w-full shrink-0 md:w-52">
          <nav className="flex gap-1 overflow-x-auto rounded-xl border border-slate-800 bg-[#111622] p-2 md:flex-col">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = activeNav === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setActiveNav(item.id)}
                  className={`flex shrink-0 items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-semibold transition ${
                    isActive
                      ? 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                      : 'text-slate-400 hover:bg-slate-800/60 hover:text-slate-200 border border-transparent'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </aside>

        {/* Active View */}
        <main className="min-w-0 flex-1">
          {activeNav === 'panel' && (
            <PanelView
              episode={currentEpisode}
              channels={channels}
              onOpenApproval={handleOpenApproval}
              onNavigate={setActiveNav}
              onSimulateState={handleSimulateState}
            />
          )}

          {activeNav === 'aprobacion' && (
            <ApprovalCenterView
              episode={currentEpisode}
              allVersions={versions}
              capsules={INITIAL_CAPSULES}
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

          {activeNav === 'costos' && (
            <CostsView capsules={INITIAL_CAPSULES} currentVersion={currentEpisode.version} />
          )}

          {activeNav === 'noticias' && <NoticiasView capsules={INITIAL_CAPSULES} />}
          {activeNav === 'personajes' && <PersonajesView />}
          {activeNav === 'guiones' && (
            <GuionesView capsules={INITIAL_CAPSULES} version={currentEpisode.version} />
          )}
          {activeNav === 'produccion' && <ProduccionView jobs={jobs} />}
          {activeNav === 'edicion' && <EdicionView capsules={INITIAL_CAPSULES} />}
          {activeNav === 'archivos' && (
            <ArchivosView
              versions={versions}
              onInspectVersion={(v) => {
                setSelectedVersionId(v);
                setActiveNav('aprobacion');
              }}
            />
          )}
        </main>
      </div>

      {/* Modals */}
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
