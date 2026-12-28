export type NavSection =
  | 'panel'
  | 'noticias'
  | 'personajes'
  | 'guiones'
  | 'produccion'
  | 'edicion'
  | 'aprobacion'
  | 'distribucion'
  | 'archivos'
  | 'configuracion';

export type ChapterKey = 'apertura' | 'política' | 'calle' | 'local' | 'cierre';

// Estados de dominio exactos
export type EpisodeStatus =
  | 'En producción'
  | 'QA bloqueado'
  | 'Pendiente de aprobación'
  | 'Aprobado para publicar'
  | 'Retenido'
  | 'Publicado';

export type NewsStatus = 'Propuesta' | 'Verificada' | 'Seleccionada' | 'Rechazada';

export type CapsuleStatus =
  | 'En cola'
  | 'Renderizando'
  | 'QA aprobado'
  | 'QA bloqueado'
  | 'Regenerando';

export type VersionStatus = 'Borrador' | 'Aprobada' | 'Firmada' | 'Obsoleta';

export type ChannelStatus = 'Preparado' | 'API pendiente' | 'Publicado' | 'Error';

export type AlertSeverity = 'Crítica' | 'Bloqueante' | 'Acción requerida' | 'Informativa';

export interface PriorityAlert {
  id: string;
  severity: AlertSeverity;
  title: string;
  description: string;
  time: string;
  actionLabel?: string;
  targetNav?: NavSection;
  jumpToSec?: number;
}

export interface NewsItem {
  id: string;
  headline: string;
  summary: string;
  sourceName: string;
  sourceUrl: string;
  reliability: 'Alta' | 'Media' | 'En verificación';
  reliabilityScore: number;
  status: NewsStatus;
  segment: ChapterKey;
  verifiedBy?: string;
  detectedAt: string;
  autoSelectedAt0430?: boolean;
}

export interface CharacterProfile {
  id: string;
  code: string; // CAT-01 .. CAT-08
  name: string;
  role: string;
  segmentFocus: string;
  voiceId: string;
  voiceModel: string;
  masterImage: string;
  masterImageAccent: string;
  rigAsset: string;
  doc06Governance: {
    tone: string;
    editorialLimits: string;
    visualRules: string;
    approvedDate: string;
  };
  status: 'Activo' | 'En ajuste';
}

export interface QAIssue {
  id: string;
  capsuleId: number;
  timestampSec: number;
  timestampLabel: string;
  severity: 'bloqueante' | 'advertencia';
  code: string;
  description: string;
  nextAction: string;
}

export interface EpisodeSignature {
  admin: string;
  timestamp: string;
  version: string;
  sha256: string;
  channels: string[];
}

export interface EpisodeVersion {
  version: string;
  versionStatus: VersionStatus;
  createdAt: string;
  durationSeconds: number;
  sha256: string;
  r2Sha256: string;
  r2Key: string;
  isPreviewOnly: boolean;
  qaPassed: boolean;
  qaCapsulesPassed: number;
  qaCapsulesTotal: number;
  qaIssues: QAIssue[];
  sourcesVerified: number;
  notes: string;
  retainedByAbsence: boolean;
  autoAdvancedAt0430: boolean;
  signature?: EpisodeSignature;
}

export interface Capsule {
  id: number;
  title: string;
  chapter: ChapterKey;
  startSec: number;
  endSec: number;
  character: string;
  characterCode: string;
  assets: string[];
  status: CapsuleStatus;
  qaStatus: 'ok' | 'error';
  qaNote?: string;
  qaNextAction?: string;
  costUsd: number;
  provider: string;
  sourceUrl: string;
  sourceName: string;
  reliability: 'Alta' | 'Media';
  scriptExcerpt: string;
}

export interface CorrectionJob {
  id: string;
  sourceVersion: string;
  targetVersion: string;
  mode: 'capsula' | 'completa';
  segmentId?: number;
  character?: string;
  reason: string;
  affectedRange: string;
  assetsUsed: string[];
  expectedImpact: string;
  status: 'en_cola' | 'renderizando' | 'qa' | 'completado';
  createdAt: string;
}

export type ChannelId = 'web' | 'youtube' | 'facebook' | 'tiktok' | 'instagram';

export interface DistributionChannel {
  id: ChannelId;
  name: string;
  type: 'auto' | 'paquete';
  status: ChannelStatus;
  adaptation: string;
  idempotencyKey: string;
  errorMessage?: string;
  attempts: number;
  lastAttemptAt?: string;
  packageDescription?: string;
  artifacts?: string[];
  publishedUrl?: string;
}

export interface ArchiveFile {
  id: string;
  category: 'finales' | 'intermedios' | 'maestros';
  name: string;
  version: string;
  versionStatus: VersionStatus;
  r2Key: string;
  sizeLabel: string;
  sha256: string;
  updatedAt: string;
}

export interface ProviderCost {
  provider: string;
  category: 'Voz TTS' | 'Video / Avatar' | 'Guion / LLM' | 'Render / Transcode' | 'Almacenamiento R2';
  status: 'Operativo' | 'Degradado';
  episodeUsd: number;
  monthUsd: number;
  retriesUsd: number;
  units: string;
}

export interface EpisodeCostHistory {
  episodeDate: string;
  version: string;
  totalUsd: number;
  retriesUsd: number;
  storageUsd: number;
  capsules: number;
}
