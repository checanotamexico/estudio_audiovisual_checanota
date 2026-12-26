import { useState } from 'react';
import { AlertTriangle, Cpu, Layers, RefreshCw, Wrench, X } from 'lucide-react';
import type { Capsule, CorrectionJob, EpisodeVersion } from '../types/editorial';
import { CHARACTERS, formatSeconds } from '../data/mockData';

interface CorrectionModalProps {
  episode: EpisodeVersion;
  nextVersion: string;
  initialMode: 'capsula' | 'completa';
  capsules: Capsule[];
  activeJobs: CorrectionJob[];
  onClose: () => void;
  onCreateJob: (payload: {
    mode: 'capsula' | 'completa';
    segmentId?: number;
    character?: string;
    reason: string;
    affectedRange: string;
    assetsUsed: string[];
    expectedImpact: string;
  }) => void;
}

export function CorrectionModal({
  episode,
  nextVersion,
  initialMode,
  capsules,
  activeJobs,
  onClose,
  onCreateJob,
}: CorrectionModalProps) {
  const [mode, setMode] = useState<'capsula' | 'completa'>(initialMode);
  const [segmentId, setSegmentId] = useState<number>(2);
  const [character, setCharacter] = useState<string>('Michi Reportero');
  const [reason, setReason] = useState('');
  const [confirmFullRegen, setConfirmFullRegen] = useState(false);
  const [confirmText, setConfirmText] = useState('');

  const selectedCapsule = capsules.find((c) => c.id === segmentId) ?? capsules[1];
  const affectedRange =
    mode === 'capsula'
      ? `${formatSeconds(selectedCapsule.startSec)} – ${formatSeconds(selectedCapsule.endSec)} (${
          selectedCapsule.endSec - selectedCapsule.startSec
        }s)`
      : '0:00 – 15:00 (900s · Episodio completo)';

  const assetsUsed =
    mode === 'capsula'
      ? selectedCapsule.assets
      : ['Todas las 8 cápsulas', '4 rigs de personajes', 'Escaleta completa + master 16:9 y 9:16'];

  const expectedImpact =
    mode === 'capsula'
      ? `Re-render parcial de segmento #${selectedCapsule.id} (${character}) + re-ensamble · ~2 min · ~$0.42 USD`
      : 'Re-generación completa de voz, video y QA de las 8 cápsulas · ~14 min · ~$3.88 USD';

  const latestJob = activeJobs[0];

  const canSubmit =
    reason.trim().length >= 5 &&
    (mode === 'capsula' || (confirmFullRegen && confirmText.trim().toUpperCase() === 'REGENERAR'));

  const handleSubmit = () => {
    if (!canSubmit) return;
    onCreateJob({
      mode,
      segmentId: mode === 'capsula' ? segmentId : undefined,
      character: mode === 'capsula' ? character : undefined,
      reason: reason.trim(),
      affectedRange,
      assetsUsed,
      expectedImpact,
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs">
      <div className="w-full max-w-2xl rounded-xl border border-slate-700 bg-[#111622] shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
          <div className="flex items-center gap-2">
            {mode === 'capsula' ? (
              <Wrench className="h-5 w-5 text-amber-400" />
            ) : (
              <RefreshCw className="h-5 w-5 text-rose-400" />
            )}
            <h3 className="text-base font-bold text-slate-100">Corrección de episodio {episode.version}</h3>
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
          {/* Mode selection matching Wireframe 4 */}
          <div className="space-y-2.5">
            <label
              className={`flex cursor-pointer flex-wrap items-center gap-3 rounded-lg border p-3.5 transition ${
                mode === 'capsula'
                  ? 'border-amber-500/60 bg-amber-500/10'
                  : 'border-slate-800 bg-[#0d121c] hover:border-slate-700'
              }`}
            >
              <input
                type="radio"
                name="correctionMode"
                checked={mode === 'capsula'}
                onChange={() => setMode('capsula')}
                className="h-4 w-4 accent-amber-500"
              />
              <span className="font-semibold text-slate-100">Cápsula específica</span>

              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="text-slate-400">Segmento</span>
                <select
                  value={segmentId}
                  onChange={(e) => {
                    const id = Number(e.target.value);
                    setSegmentId(id);
                    const cap = capsules.find((c) => c.id === id);
                    if (cap) setCharacter(cap.character);
                  }}
                  disabled={mode !== 'capsula'}
                  className="rounded border border-slate-700 bg-slate-900 px-2 py-1 font-mono text-slate-100"
                >
                  {capsules.map((c) => (
                    <option key={c.id} value={c.id}>
                      [{c.id}] {c.chapter}
                    </option>
                  ))}
                </select>

                <span className="text-slate-400">Personaje</span>
                <select
                  value={character}
                  onChange={(e) => setCharacter(e.target.value)}
                  disabled={mode !== 'capsula'}
                  className="rounded border border-slate-700 bg-slate-900 px-2 py-1 text-slate-100"
                >
                  {CHARACTERS.map((ch) => (
                    <option key={ch.id} value={ch.name}>
                      {ch.name}
                    </option>
                  ))}
                </select>
              </div>
            </label>

            <label
              className={`flex cursor-pointer items-center gap-3 rounded-lg border p-3.5 transition ${
                mode === 'completa'
                  ? 'border-rose-500/60 bg-rose-500/10'
                  : 'border-slate-800 bg-[#0d121c] hover:border-slate-700'
              }`}
            >
              <input
                type="radio"
                name="correctionMode"
                checked={mode === 'completa'}
                onChange={() => setMode('completa')}
                className="h-4 w-4 accent-rose-500"
              />
              <div>
                <span className="font-semibold text-slate-100">Regeneración completa</span>
                <span className="ml-2 text-xs text-rose-300">(Requiere confirmación adicional)</span>
              </div>
            </label>
          </div>

          {/* Impact & technical details (required by spec) */}
          <div className="rounded-lg border border-slate-800 bg-[#0c101a] p-4 text-xs">
            <div className="mb-2 flex items-center gap-1.5 font-semibold uppercase tracking-wider text-slate-400">
              <Cpu className="h-3.5 w-3.5 text-amber-400" />
              Diagnóstico de impacto y estado del job
            </div>
            <dl className="space-y-2">
              <div className="flex flex-wrap justify-between gap-2">
                <dt className="text-slate-400">Segundo afectado:</dt>
                <dd className="font-mono font-semibold text-amber-300">{affectedRange}</dd>
              </div>
              <div className="flex flex-wrap justify-between gap-2">
                <dt className="text-slate-400">Impacto esperado:</dt>
                <dd className="text-slate-200">{expectedImpact}</dd>
              </div>
              <div>
                <dt className="mb-1 text-slate-400">Assets usados:</dt>
                <dd className="flex flex-wrap gap-1.5">
                  {assetsUsed.map((asset) => (
                    <span
                      key={asset}
                      className="rounded border border-slate-700 bg-slate-800/80 px-2 py-0.5 font-mono text-[11px] text-slate-300"
                    >
                      {asset}
                    </span>
                  ))}
                </dd>
              </div>
              <div className="flex items-center justify-between border-t border-slate-800 pt-2">
                <dt className="text-slate-400">Estado del job:</dt>
                <dd className="font-mono text-emerald-300">
                  {latestJob ? `Último: ${latestJob.targetVersion} (${latestJob.status})` : 'Listo para encolar'}
                </dd>
              </div>
            </dl>
          </div>

          {/* Mandatory Reason */}
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-300">
              Motivo obligatorio <span className="text-rose-400">*</span>
            </label>
            <input
              type="text"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Ej. Ajustar pronunciación de cifra presupuestal y nivelación de audio en segmento 2"
              className="w-full rounded-lg border border-slate-700 bg-[#0b0f18] px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-amber-500 focus:outline-none"
            />
          </div>

          {/* Extra confirmation for full regeneration */}
          {mode === 'completa' && (
            <div className="space-y-2.5 rounded-lg border border-rose-500/40 bg-rose-500/10 p-3.5 text-xs">
              <div className="flex items-center gap-2 font-semibold text-rose-200">
                <AlertTriangle className="h-4 w-4 text-rose-400" />
                Confirmación adicional para regeneración completa
              </div>
              <label className="flex cursor-pointer items-center gap-2 text-rose-100">
                <input
                  type="checkbox"
                  checked={confirmFullRegen}
                  onChange={(e) => setConfirmFullRegen(e.target.checked)}
                  className="h-4 w-4 accent-rose-500"
                />
                Entiendo que esto re-renderizará las 8 cápsulas completas dentro de la ventana crítica.
              </label>
              <div className="flex items-center gap-2">
                <span className="text-rose-200">Escribe</span>
                <code className="rounded bg-rose-950 px-1.5 py-0.5 font-mono font-bold text-rose-200">REGENERAR</code>
                <input
                  type="text"
                  value={confirmText}
                  onChange={(e) => setConfirmText(e.target.value)}
                  placeholder="REGENERAR"
                  className="w-36 rounded border border-rose-500/40 bg-slate-950 px-2 py-1 font-mono text-xs text-slate-100 focus:outline-none"
                />
              </div>
            </div>
          )}

          {/* Version preservation guarantee */}
          <div className="flex items-center gap-2 rounded-lg border border-slate-800 bg-slate-900/60 px-3 py-2 text-xs text-slate-300">
            <Layers className="h-4 w-4 text-amber-400" />
            <span>
              Se conservará la versión anterior (<strong className="font-mono">{episode.version}</strong>) y se creará{' '}
              <strong className="font-mono text-amber-300">{nextVersion}</strong>.
            </span>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-slate-800 px-5 py-3.5">
          <button
            onClick={onClose}
            className="rounded-lg border border-slate-700 bg-slate-800 px-4 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-700"
          >
            Cancelar
          </button>
          <button
            onClick={handleSubmit}
            disabled={!canSubmit}
            className={`rounded-lg px-4 py-2 text-xs font-bold transition ${
              canSubmit
                ? 'bg-amber-500 text-slate-950 hover:bg-amber-400'
                : 'cursor-not-allowed border border-slate-700 bg-slate-800 text-slate-500'
            }`}
          >
            Crear job ({nextVersion})
          </button>
        </div>
      </div>
    </div>
  );
}
