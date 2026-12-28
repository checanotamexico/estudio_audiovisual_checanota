import { useState } from 'react';
import { AlertTriangle, CheckCircle2, ShieldCheck, X } from 'lucide-react';
import type { EpisodeVersion } from '../types/editorial';

interface SignModalProps {
  episode: EpisodeVersion;
  activeAdmin: string;
  onClose: () => void;
  onConfirmSign: (channels: string[]) => void;
}

const TARGET_CHANNELS = ['Web', 'YouTube', 'Facebook (paquete)', 'TikTok (paquete)', 'Instagram (paquete)'];

export function SignModal({ episode, activeAdmin, onClose, onConfirmSign }: SignModalProps) {
  const [explicitConfirm, setExplicitConfirm] = useState(false);
  const [selectedChannels, setSelectedChannels] = useState<string[]>(TARGET_CHANNELS);

  const hashMatches = episode.sha256 === episode.r2Sha256;
  const qaOk = episode.qaPassed;
  const canSubmit = hashMatches && qaOk && explicitConfirm && selectedChannels.length > 0;
  const nowLabel = 'Mié 17 dic 2026, 06:34:18 CST';

  const toggleChannel = (channel: string) => {
    setSelectedChannels((prev) =>
      prev.includes(channel) ? prev.filter((c) => c !== channel) : [...prev, channel]
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs">
      <div className="w-full max-w-xl rounded-xl border border-slate-700 bg-[#111622] shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-emerald-400" />
            <h3 className="text-base font-bold text-slate-100">Firmar aprobación final</h3>
          </div>
          <button
            onClick={onClose}
            className="rounded-md p-1 text-slate-400 hover:bg-slate-800 hover:text-slate-200"
            aria-label="Cerrar modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 p-5 text-sm">
          {(!hashMatches || !qaOk) && (
            <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200">
              <div className="flex items-center gap-2 font-semibold">
                <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400" />
                Firma bloqueada por política de integridad
              </div>
              <ul className="mt-1.5 list-disc space-y-0.5 pl-5">
                {!qaOk && <li>El QA automático no está aprobado.</li>}
                {!hashMatches && <li>El SHA-256 del expediente no coincide con el activo almacenado en R2.</li>}
              </ul>
            </div>
          )}

          <dl className="space-y-3 rounded-lg border border-slate-800 bg-[#0c101a] p-4 text-xs">
            <div className="flex justify-between">
              <dt className="text-slate-400">Versión concreta</dt>
              <dd className="font-mono font-bold text-amber-300">{episode.version}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-400">Fecha de registro</dt>
              <dd className="font-mono text-slate-200">{nowLabel}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-400">Administrador</dt>
              <dd className="font-semibold text-slate-100">{activeAdmin}</dd>
            </div>
            <div className="border-t border-slate-800 pt-2.5">
              <dt className="mb-1 flex items-center justify-between text-slate-400">
                <span>Hash SHA-256 de la versión actual</span>
                {hashMatches ? (
                  <span className="inline-flex items-center gap-1 text-emerald-400">
                    <CheckCircle2 className="h-3.5 w-3.5" /> Coincide con R2
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-rose-400">
                    <AlertTriangle className="h-3.5 w-3.5" /> Discrepancia R2
                  </span>
                )}
              </dt>
              <dd className="break-all rounded bg-slate-900/90 p-2 font-mono text-[11px] text-slate-200">
                {episode.sha256}
              </dd>
            </div>

            <div className="border-t border-slate-800 pt-2.5">
              <dt className="mb-1.5 text-slate-400">Alcance de canales autorizados</dt>
              <dd className="flex flex-wrap gap-1.5">
                {TARGET_CHANNELS.map((ch) => {
                  const checked = selectedChannels.includes(ch);
                  return (
                    <button
                      key={ch}
                      type="button"
                      onClick={() => toggleChannel(ch)}
                      className={`rounded border px-2 py-1 text-[11px] font-medium transition ${
                        checked
                          ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-200'
                          : 'border-slate-700 bg-slate-800/60 text-slate-400'
                      }`}
                    >
                      {checked ? '✓ ' : ''}
                      {ch}
                    </button>
                  );
                })}
              </dd>
            </div>
          </dl>

          <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-slate-800 bg-[#0d121c] p-3 text-xs text-slate-200">
            <input
              type="checkbox"
              checked={explicitConfirm}
              onChange={(e) => setExplicitConfirm(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-slate-600 accent-emerald-500"
            />
            <span>
              Confirmo la versión <strong className="font-mono text-amber-300">{episode.version}</strong>, su hash
              SHA-256 y el alcance de canales. El episodio pasará a <strong>Aprobado para publicar</strong> y podrá
              distribuirse a las 08:00.
            </span>
          </label>
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-slate-800 px-5 py-3.5">
          <button
            onClick={onClose}
            className="rounded-lg border border-slate-700 bg-slate-800 px-4 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-700"
          >
            Cancelar
          </button>
          <button
            onClick={() => onConfirmSign(selectedChannels)}
            disabled={!canSubmit}
            className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-bold transition ${
              canSubmit
                ? 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                : 'cursor-not-allowed border border-slate-700 bg-slate-800 text-slate-500'
            }`}
          >
            <ShieldCheck className="h-4 w-4" />
            Firmar aprobación final
          </button>
        </div>
      </div>
    </div>
  );
}
