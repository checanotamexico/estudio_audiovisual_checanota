import { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Globe,
  KeyRound,
  Lock,
  Package,
  RefreshCw,
  Send,
  Share2,
} from 'lucide-react';
import type { ChannelId, ChannelStatus, DistributionChannel, EpisodeVersion } from '../types/editorial';
import { downloadSocialPackage } from '../utils/packageDownload';

interface DistributionViewProps {
  episode: EpisodeVersion;
  channels: DistributionChannel[];
  onPublishChannel: (channelId: ChannelId) => void;
  onRetryChannel: (channelId: ChannelId) => void;
  onSimulateChannelError: (channelId: ChannelId) => void;
}

const CHANNEL_BADGE: Record<ChannelStatus, string> = {
  Preparado: 'bg-slate-800 text-slate-200 border-slate-700',
  'API pendiente': 'bg-sky-500/15 text-sky-300 border-sky-500/40',
  Publicado: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40',
  Error: 'bg-rose-500/15 text-rose-300 border-rose-500/40',
};

export function DistributionView({
  episode,
  channels,
  onPublishChannel,
  onRetryChannel,
  onSimulateChannelError,
}: DistributionViewProps) {
  const [subTab, setSubTab] = useState<'todos' | 'auto' | 'paquetes'>('todos');
  const [downloadingId, setDownloadingId] = useState<ChannelId | null>(null);
  const [lastDownloaded, setLastDownloaded] = useState<{ channel: string; artifacts: string[] } | null>(null);

  const isSigned = Boolean(episode.signature);

  const visibleChannels =
    subTab === 'todos'
      ? channels
      : subTab === 'auto'
        ? channels.filter((c) => c.type === 'auto')
        : channels.filter((c) => c.type === 'paquete');

  const handleDownload = async (channel: DistributionChannel) => {
    setDownloadingId(channel.id);
    try {
      const artifacts = await downloadSocialPackage(channel, episode);
      setLastDownloaded({ channel: channel.name, artifacts });
    } finally {
      setDownloadingId(null);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-[#111622] px-5 py-4">
        <div>
          <h2 className="text-base font-bold text-slate-100">Distribución · Salida 08:00</h2>
          <p className="text-xs text-slate-400">
            Versión activa: <span className="font-mono font-semibold text-amber-300">{episode.version}</span> ·{' '}
            {isSigned
              ? 'Firma final vigente — publicación Web/YouTube habilitada'
              : 'Retenido — requiere firma final vigente para publicar'}
          </p>
        </div>

        {!isSigned && (
          <span className="inline-flex items-center gap-1.5 rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-1 text-xs font-semibold text-amber-300">
            <Lock className="h-3.5 w-3.5" />
            Retenido, no publicar
          </span>
        )}
      </div>

      {/* Sub-navegación del Sitemap Distribución */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {[
            { id: 'todos', label: 'Canales y adaptaciones' },
            { id: 'auto', label: 'Publicación web / YouTube' },
            { id: 'paquetes', label: 'Paquetes descargables para redes' },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setSubTab(tab.id as 'todos' | 'auto' | 'paquetes')}
              className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                subTab === tab.id
                  ? 'border-amber-500/50 bg-amber-500/15 text-amber-300'
                  : 'border-slate-800 bg-[#111622] text-slate-400 hover:text-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <span className="inline-flex items-center gap-1.5 rounded-lg border border-sky-500/30 bg-sky-500/10 px-2.5 py-1 text-[11px] text-sky-200">
          <Package className="h-3.5 w-3.5 text-sky-400" />
          Los paquetes descargables son una salida válida del MVP
        </span>
      </div>

      {lastDownloaded && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-200">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-emerald-400" />
            <span>
              Paquete <strong>{lastDownloaded.channel}</strong> descargado (.zip):{' '}
              <span className="font-mono">{lastDownloaded.artifacts.join(', ')}</span>
            </span>
          </div>
          <button
            onClick={() => setLastDownloaded(null)}
            className="text-emerald-300 underline hover:text-emerald-200"
          >
            Ocultar
          </button>
        </div>
      )}

      <div className="space-y-3">
        {visibleChannels.map((ch) => {
          const isAuto = ch.type === 'auto';
          const isError = ch.status === 'Error';
          const isPublished = ch.status === 'Publicado';

          return (
            <div
              key={ch.id}
              className={`rounded-xl border p-4 transition ${
                isError ? 'border-rose-500/50 bg-rose-500/5' : 'border-slate-800 bg-[#111622]'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-start gap-3">
                  <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-700 bg-slate-800/80 text-slate-200">
                    {isAuto ? <Globe className="h-4 w-4 text-amber-400" /> : <Share2 className="h-4 w-4 text-sky-400" />}
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-bold text-slate-100">{ch.name}</h3>
                      <span className={`rounded border px-2 py-0.5 text-[11px] font-semibold ${CHANNEL_BADGE[ch.status]}`}>
                        {ch.status}
                      </span>
                      {!isAuto && (
                        <span className="rounded bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                          Paquete MVP listo
                        </span>
                      )}
                    </div>

                    <p className="mt-1 text-xs text-slate-300">{ch.adaptation}</p>

                    <div className="mt-1.5 flex flex-wrap items-center gap-3 text-[11px] text-slate-400">
                      <span className="inline-flex items-center gap-1 font-mono">
                        <KeyRound className="h-3 w-3 text-slate-500" />
                        idempotency_key: <strong className="text-slate-300">{ch.idempotencyKey}</strong>
                      </span>
                      {ch.attempts > 0 && <span className="font-mono">Intentos: {ch.attempts}</span>}
                    </div>

                    {isError && ch.errorMessage && (
                      <div className="mt-2 flex items-center gap-1.5 text-xs text-rose-300">
                        <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                        <span>{ch.errorMessage}</span>
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {isAuto ? (
                    <>
                      {isError ? (
                        <button
                          onClick={() => onRetryChannel(ch.id)}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-rose-500 px-3.5 py-2 text-xs font-bold text-slate-950 hover:bg-rose-400"
                        >
                          <RefreshCw className="h-3.5 w-3.5" />
                          Reintentar solo {ch.name}
                        </button>
                      ) : isPublished ? (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-400">
                          <CheckCircle2 className="h-4 w-4" /> Publicado
                        </span>
                      ) : (
                        <button
                          onClick={() => onPublishChannel(ch.id)}
                          disabled={!isSigned}
                          className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
                            isSigned
                              ? 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                              : 'cursor-not-allowed border border-slate-700 bg-slate-800 text-slate-500'
                          }`}
                        >
                          <Send className="h-3.5 w-3.5" />
                          Publicar ahora
                        </button>
                      )}

                      {!isError && (
                        <button
                          onClick={() => onSimulateChannelError(ch.id)}
                          className="rounded-lg border border-slate-700 bg-slate-800/70 px-2.5 py-2 text-[11px] text-slate-400 hover:text-rose-300"
                        >
                          Simular error
                        </button>
                      )}
                    </>
                  ) : (
                    <button
                      onClick={() => handleDownload(ch)}
                      disabled={downloadingId === ch.id}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-3.5 py-2 text-xs font-bold text-slate-950 hover:bg-amber-400"
                    >
                      <Download className="h-3.5 w-3.5" />
                      {downloadingId === ch.id ? 'Empaquetando…' : 'Descargar paquete (.zip)'}
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
