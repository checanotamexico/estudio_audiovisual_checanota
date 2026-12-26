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
  | 'costos';

export type ChapterKey = 'apertura' | 'política' | 'calle' | 'local' | 'cierre';

export interface QAIssue {
  id: string;
  capsuleId: number;
  timestampSec: number;
  timestampLabel: string;
  severity: 'bloqueante' | 'advertencia';
  code: string;
  description: string;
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
  signature?: EpisodeSignature;
}

export interface Capsule {
  id: number;
  title: string;
  chapter: ChapterKey;
  startSec: number;
  endSec: number;
  character: string;
  assets: string[];
  qaStatus: 'ok' | 'error';
  qaNote?: string;
  costUsd: number;
  provider: string;
  sourceUrl: string;
  sourceName: string;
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
  status: 'preparado' | 'publicando' | 'publicado' | 'error' | 'paquete_listo';
  idempotencyKey: string;
  errorMessage?: string;
  attempts: number;
  lastAttemptAt?: string;
  packageDescription?: string;
  artifacts?: string[];
  publishedUrl?: string;
}

export interface ProviderCost {
  provider: string;
  category: 'Voz TTS' | 'Video / Avatar' | 'Guion / LLM' | 'Render / Transcode' | 'Almacenamiento R2';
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
