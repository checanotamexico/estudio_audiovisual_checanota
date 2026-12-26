import { CheckCircle2, Cpu, ExternalLink, FileText, Film, FolderArchive, Newspaper, Users } from 'lucide-react';
import type { Capsule, CorrectionJob, EpisodeVersion } from '../types/editorial';
import { CHARACTERS, formatSeconds, shortHash } from '../data/mockData';

export function NoticiasView({ capsules }: { capsules: Capsule[] }) {
  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-slate-800 bg-[#111622] px-5 py-4">
        <div className="flex items-center gap-2">
          <Newspaper className="h-4 w-4 text-amber-400" />
          <h2 className="text-base font-bold text-slate-100">Fuentes verificadas del episodio (8/8)</h2>
        </div>
        <p className="mt-1 text-xs text-slate-400">
          Todas las fuentes fueron verificadas antes de 06:15 para la escaleta matutina.
        </p>
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        {capsules.map((cap) => (
          <div key={cap.id} className="rounded-xl border border-slate-800 bg-[#111622] p-4 text-xs">
            <div className="flex items-center justify-between">
              <span className="rounded bg-slate-800 px-2 py-0.5 font-mono font-semibold text-amber-300">
                Cápsula #{cap.id} · {cap.chapter}
              </span>
              <span className="inline-flex items-center gap-1 font-semibold text-emerald-400">
                <CheckCircle2 className="h-3.5 w-3.5" /> Verificada
              </span>
            </div>
            <h3 className="mt-2.5 text-sm font-semibold text-slate-100">{cap.title}</h3>
            <p className="mt-1 text-slate-400">{cap.sourceName}</p>
            <a
              href={cap.sourceUrl}
              target="_blank"
              rel="noreferrer"
              className="mt-2 inline-flex items-center gap-1 font-mono text-[11px] text-sky-400 hover:text-sky-300"
            >
              {cap.sourceUrl} <ExternalLink className="h-3 w-3" />
            </a>
          </div>
        ))}
      </div>
    </div>
  );
}

export function PersonajesView() {
  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-slate-800 bg-[#111622] px-5 py-4">
        <div className="flex items-center gap-2">
          <Users className="h-4 w-4 text-amber-400" />
          <h2 className="text-base font-bold text-slate-100">Elenco de personajes · El Michinoticiero</h2>
        </div>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        {CHARACTERS.map((ch) => (
          <div key={ch.id} className="rounded-xl border border-slate-800 bg-[#111622] p-4 text-xs">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-100">{ch.name}</h3>
              <span className="rounded bg-emerald-500/15 px-2 py-0.5 font-semibold text-emerald-300">{ch.status}</span>
            </div>
            <p className="mt-1 text-slate-400">{ch.role}</p>
            <div className="mt-3 space-y-1 rounded-lg border border-slate-800 bg-[#0d121c] p-2.5 font-mono text-[11px] text-slate-300">
              <div>Voz: {ch.voiceModel}</div>
              <div>Rig: {ch.rigAsset}</div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function GuionesView({ capsules, version }: { capsules: Capsule[]; version: string }) {
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between rounded-xl border border-slate-800 bg-[#111622] px-5 py-4">
        <div className="flex items-center gap-2">
          <FileText className="h-4 w-4 text-amber-400" />
          <h2 className="text-base font-bold text-slate-100">Guion y escaleta ({version})</h2>
        </div>
        <span className="font-mono text-xs text-slate-400">Duración total: 15:00</span>
      </div>
      <div className="space-y-2.5">
        {capsules.map((cap) => (
          <div key={cap.id} className="rounded-xl border border-slate-800 bg-[#111622] p-4 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="font-mono font-bold text-amber-300">
                  {formatSeconds(cap.startSec)} – {formatSeconds(cap.endSec)}
                </span>
                <span className="font-semibold text-slate-100">{cap.title}</span>
              </div>
              <span className="rounded bg-slate-800 px-2 py-0.5 text-slate-300">{cap.character}</span>
            </div>
            <p className="mt-2 leading-relaxed text-slate-300">“{cap.scriptExcerpt}”</p>
          </div>
        ))}
      </div>
    </div>
  );
}

export function ProduccionView({ jobs }: { jobs: CorrectionJob[] }) {
  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-slate-800 bg-[#111622] px-5 py-4">
        <div className="flex items-center gap-2">
          <Cpu className="h-4 w-4 text-amber-400" />
          <h2 className="text-base font-bold text-slate-100">Cola de producción y jobs de corrección</h2>
        </div>
      </div>

      {jobs.length === 0 ? (
        <div className="rounded-xl border border-slate-800 bg-[#111622] p-6 text-center text-xs text-slate-400">
          No hay jobs de corrección activos. El ensamble matutino automático terminó a las 06:30.
        </div>
      ) : (
        <div className="space-y-3">
          {jobs.map((job) => (
            <div key={job.id} className="rounded-xl border border-slate-800 bg-[#111622] p-4 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="font-semibold text-slate-100">
                  {job.sourceVersion} → <span className="font-mono text-amber-300">{job.targetVersion}</span> (
                  {job.mode === 'capsula' ? `Cápsula #${job.segmentId} · ${job.character}` : 'Regeneración completa'})
                </div>
                <span className="rounded bg-emerald-500/15 px-2 py-0.5 font-mono font-semibold text-emerald-300">
                  {job.status}
                </span>
              </div>
              <p className="mt-1.5 text-slate-300">Motivo: {job.reason}</p>
              <div className="mt-2 font-mono text-[11px] text-slate-400">
                Rango: {job.affectedRange} · {job.expectedImpact}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function EdicionView({ capsules }: { capsules: Capsule[] }) {
  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-slate-800 bg-[#111622] px-5 py-4">
        <div className="flex items-center gap-2">
          <Film className="h-4 w-4 text-amber-400" />
          <h2 className="text-base font-bold text-slate-100">Línea de tiempo de edición (15:00)</h2>
        </div>
      </div>
      <div className="rounded-xl border border-slate-800 bg-[#111622] p-5">
        <div className="flex h-12 overflow-hidden rounded-lg border border-slate-700">
          {capsules.map((cap, idx) => (
            <div
              key={cap.id}
              style={{ width: `${((cap.endSec - cap.startSec) / 900) * 100}%` }}
              className={`flex flex-col items-center justify-center border-r border-slate-900 px-1 text-[10px] font-mono ${
                idx % 2 === 0 ? 'bg-amber-500/20 text-amber-200' : 'bg-sky-500/20 text-sky-200'
              }`}
              title={`${cap.title} (${formatSeconds(cap.startSec)}–${formatSeconds(cap.endSec)})`}
            >
              <span className="font-bold">#{cap.id}</span>
              <span className="truncate opacity-80">{cap.chapter}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function ArchivosView({
  versions,
  onInspectVersion,
}: {
  versions: EpisodeVersion[];
  onInspectVersion: (v: string) => void;
}) {
  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-slate-800 bg-[#111622] px-5 py-4">
        <div className="flex items-center gap-2">
          <FolderArchive className="h-4 w-4 text-amber-400" />
          <h2 className="text-base font-bold text-slate-100">Repositorio R2 de versiones</h2>
        </div>
      </div>
      <div className="space-y-2.5">
        {versions.map((v) => (
          <div
            key={v.version}
            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-[#111622] p-4 text-xs"
          >
            <div>
              <div className="flex items-center gap-2">
                <span className="font-mono text-sm font-bold text-amber-300">{v.version}</span>
                <span className="text-slate-400">{v.createdAt}</span>
                {v.signature && (
                  <span className="rounded bg-emerald-500/15 px-2 py-0.5 font-semibold text-emerald-300">FIRMADA</span>
                )}
              </div>
              <div className="mt-1 font-mono text-[11px] text-slate-400">{v.r2Key}</div>
              <div className="mt-0.5 font-mono text-[11px] text-slate-500">SHA-256: {shortHash(v.sha256)}</div>
            </div>
            <button
              onClick={() => onInspectVersion(v.version)}
              className="rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 font-semibold text-slate-200 hover:bg-slate-700"
            >
              Abrir en Aprobación
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
