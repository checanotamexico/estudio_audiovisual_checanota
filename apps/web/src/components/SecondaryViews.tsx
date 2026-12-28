import { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Cpu,
  ExternalLink,
  FileCheck2,
  FileText,
  Film,
  FolderArchive,
  Image as ImageIcon,
  Mic,
  Newspaper,
  RefreshCw,
  ShieldCheck,
  Users,
  Wrench,
} from 'lucide-react';
import type {
  ArchiveFile,
  Capsule,
  CapsuleStatus,
  CorrectionJob,
  EpisodeVersion,
  NewsItem,
  NewsStatus,
  VersionStatus,
} from '../types/editorial';
import { ARCHIVE_FILES, CHAPTERS, CHARACTERS, formatSeconds, shortHash } from '../data/mockData';

const NEWS_BADGE: Record<NewsStatus, string> = {
  Propuesta: 'bg-slate-800 text-slate-300 border-slate-700',
  Verificada: 'bg-sky-500/15 text-sky-300 border-sky-500/40',
  Seleccionada: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40',
  Rechazada: 'bg-rose-500/15 text-rose-300 border-rose-500/40',
};

const CAPSULE_BADGE: Record<CapsuleStatus, string> = {
  'En cola': 'bg-slate-800 text-slate-300 border-slate-700',
  Renderizando: 'bg-sky-500/15 text-sky-300 border-sky-500/40',
  'QA aprobado': 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40',
  'QA bloqueado': 'bg-rose-500/15 text-rose-300 border-rose-500/40',
  Regenerando: 'bg-amber-500/15 text-amber-300 border-amber-500/40',
};

const VERSION_BADGE: Record<VersionStatus, string> = {
  Borrador: 'bg-slate-800 text-slate-300 border-slate-700',
  Aprobada: 'bg-amber-500/15 text-amber-300 border-amber-500/40',
  Firmada: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40',
  Obsoleta: 'bg-slate-900 text-slate-500 border-slate-800',
};

export function NoticiasView({
  news,
  onUpdateNewsStatus,
}: {
  news: NewsItem[];
  onUpdateNewsStatus: (id: string, status: NewsStatus) => void;
}) {
  const [subTab, setSubTab] = useState<'bandeja' | 'verificacion' | 'seleccion'>('bandeja');

  const filtered =
    subTab === 'bandeja'
      ? news
      : subTab === 'verificacion'
        ? news.filter((n) => n.status === 'Propuesta' || n.status === 'Verificada')
        : news.filter((n) => n.status === 'Seleccionada' || n.status === 'Verificada' || n.status === 'Rechazada');

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-[#111622] px-5 py-4">
        <div>
          <div className="flex items-center gap-2">
            <Newspaper className="h-4 w-4 text-amber-400" />
            <h2 className="text-base font-bold text-slate-100">Noticias · Investigación y selección editorial</h2>
          </div>
          <p className="mt-1 text-xs text-slate-400">
            Regla editorial: nunca se oculta la fuente ni el nivel de confiabilidad. Corte humano a las{' '}
            <strong className="font-mono text-amber-300">04:30</strong> (avance automático con nota de retención).
          </p>
        </div>
        <span className="rounded border border-sky-500/30 bg-sky-500/10 px-2.5 py-1 text-[11px] font-semibold text-sky-200">
          {news.filter((n) => n.status === 'Seleccionada').length} seleccionadas ·{' '}
          {news.filter((n) => n.status === 'Verificada').length} verificadas
        </span>
      </div>

      <div className="flex flex-wrap gap-2">
        {[
          { id: 'bandeja', label: 'Bandeja de propuestas' },
          { id: 'verificacion', label: 'Evaluación y verificación' },
          { id: 'seleccion', label: 'Selección / aprobación editorial' },
        ].map((tab) => (
          <button
            key={tab.id}
            onClick={() => setSubTab(tab.id as 'bandeja' | 'verificacion' | 'seleccion')}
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

      <div className="grid gap-3 md:grid-cols-2">
        {filtered.map((item) => (
          <div key={item.id} className="rounded-xl border border-slate-800 bg-[#111622] p-4 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className={`rounded border px-2 py-0.5 text-[11px] font-semibold ${NEWS_BADGE[item.status]}`}>
                  {item.status}
                </span>
                <span className="rounded bg-slate-800 px-2 py-0.5 font-mono text-[10px] uppercase text-slate-300">
                  {item.segment}
                </span>
                <span className="font-mono text-[10px] text-slate-500">{item.detectedAt}</span>
              </div>
              <span
                className={`rounded px-2 py-0.5 font-mono text-[11px] font-semibold ${
                  item.reliability === 'Alta'
                    ? 'bg-emerald-500/15 text-emerald-300'
                    : item.reliability === 'Media'
                      ? 'bg-amber-500/15 text-amber-300'
                      : 'bg-rose-500/15 text-rose-300'
                }`}
              >
                Confiabilidad: {item.reliability} ({item.reliabilityScore}%)
              </span>
            </div>

            <h3 className="mt-2.5 text-sm font-semibold text-slate-100">{item.headline}</h3>
            <p className="mt-1 text-slate-400">{item.summary}</p>

            {/* Fuente siempre visible (regla UX obligatoria) */}
            <div className="mt-3 rounded-lg border border-slate-800 bg-[#0c101a] p-2.5">
              <div className="font-semibold text-slate-200">{item.sourceName}</div>
              <a
                href={item.sourceUrl}
                target="_blank"
                rel="noreferrer"
                className="mt-0.5 inline-flex items-center gap-1 break-all font-mono text-[11px] text-sky-400 hover:text-sky-300"
              >
                {item.sourceUrl} <ExternalLink className="h-3 w-3 shrink-0" />
              </a>
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 pt-2.5">
              <span className="text-[11px] text-slate-500">
                {item.autoSelectedAt0430 ? 'Avance auto 04:30 con nota de retención' : item.verifiedBy || 'Detectada 03:00'}
              </span>
              <div className="flex flex-wrap gap-1.5">
                {item.status === 'Propuesta' && (
                  <button
                    onClick={() => onUpdateNewsStatus(item.id, 'Verificada')}
                    className="rounded border border-sky-500/40 bg-sky-500/15 px-2.5 py-1 font-semibold text-sky-200 hover:bg-sky-500/25"
                  >
                    Verificar
                  </button>
                )}
                {item.status !== 'Seleccionada' && (
                  <button
                    onClick={() => onUpdateNewsStatus(item.id, 'Seleccionada')}
                    className="rounded border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-1 font-semibold text-emerald-200 hover:bg-emerald-500/25"
                  >
                    Seleccionar
                  </button>
                )}
                {item.status !== 'Rechazada' && (
                  <button
                    onClick={() => onUpdateNewsStatus(item.id, 'Rechazada')}
                    className="rounded border border-rose-500/40 bg-rose-500/10 px-2.5 py-1 font-semibold text-rose-300 hover:bg-rose-500/20"
                  >
                    Rechazar
                  </button>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function PersonajesView() {
  const [subTab, setSubTab] = useState<'catalogo' | 'doc06' | 'maestros'>('catalogo');
  const [selectedCode, setSelectedCode] = useState<string>('CAT-01');
  const selected = CHARACTERS.find((c) => c.code === selectedCode) ?? CHARACTERS[0];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-[#111622] px-5 py-4">
        <div>
          <div className="flex items-center gap-2">
            <Users className="h-4 w-4 text-amber-400" />
            <h2 className="text-base font-bold text-slate-100">Personajes · Catálogo CAT-01 a CAT-08</h2>
          </div>
          <p className="mt-1 text-xs text-slate-400">
            Gobernanza editorial DOC-06, imagen maestra aprobada y voice_id vinculado por personaje.
          </p>
        </div>
        <span className="font-mono text-xs text-emerald-300">8 personajes registrados</span>
      </div>

      <div className="flex flex-wrap gap-2">
        {[
          { id: 'catalogo', label: 'CAT-01 a CAT-08' },
          { id: 'doc06', label: 'Ficha y gobernanza DOC-06' },
          { id: 'maestros', label: 'Imagen maestra y voice_id' },
        ].map((tab) => (
          <button
            key={tab.id}
            onClick={() => setSubTab(tab.id as 'catalogo' | 'doc06' | 'maestros')}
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

      {subTab === 'catalogo' && (
        <div className="grid gap-4 sm:grid-cols-2">
          {CHARACTERS.map((ch) => (
            <div key={ch.code} className="rounded-xl border border-slate-800 bg-[#111622] p-4 text-xs">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="rounded bg-amber-500/15 px-2 py-0.5 font-mono font-bold text-amber-300">
                    {ch.code}
                  </span>
                  <h3 className="text-sm font-bold text-slate-100">{ch.name}</h3>
                </div>
                <span
                  className={`rounded px-2 py-0.5 font-semibold ${
                    ch.status === 'Activo'
                      ? 'bg-emerald-500/15 text-emerald-300'
                      : 'bg-amber-500/15 text-amber-300'
                  }`}
                >
                  {ch.status}
                </span>
              </div>
              <p className="mt-1.5 text-slate-300">{ch.role}</p>
              <div className="mt-3 space-y-1 rounded-lg border border-slate-800 bg-[#0d121c] p-2.5 font-mono text-[11px] text-slate-300">
                <div>voice_id: {ch.voiceId}</div>
                <div className="truncate text-slate-400">Imagen maestra: {ch.masterImage}</div>
                <div className="text-slate-500">Segmento: {ch.segmentFocus}</div>
              </div>
              <button
                onClick={() => {
                  setSelectedCode(ch.code);
                  setSubTab('doc06');
                }}
                className="mt-2.5 text-[11px] font-semibold text-amber-300 hover:text-amber-200"
              >
                Ver gobernanza DOC-06 →
              </button>
            </div>
          ))}
        </div>
      )}

      {subTab === 'doc06' && (
        <div className="grid gap-4 lg:grid-cols-12">
          <div className="space-y-1.5 lg:col-span-4">
            {CHARACTERS.map((ch) => (
              <button
                key={ch.code}
                onClick={() => setSelectedCode(ch.code)}
                className={`flex w-full items-center justify-between rounded-lg border px-3 py-2 text-left text-xs transition ${
                  selected.code === ch.code
                    ? 'border-amber-500/50 bg-amber-500/15 text-amber-200'
                    : 'border-slate-800 bg-[#111622] text-slate-300 hover:border-slate-700'
                }`}
              >
                <span>
                  <strong className="font-mono">{ch.code}</strong> · {ch.name}
                </span>
                <span className="text-[10px] text-slate-400">{ch.segmentFocus}</span>
              </button>
            ))}
          </div>

          <div className="rounded-xl border border-slate-800 bg-[#111622] p-5 text-xs lg:col-span-8">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div>
                <span className="font-mono text-amber-300">{selected.code} · DOC-06</span>
                <h3 className="mt-0.5 text-base font-bold text-slate-100">{selected.name}</h3>
              </div>
              <span className="rounded bg-emerald-500/15 px-2.5 py-1 font-mono text-[11px] text-emerald-300">
                Aprobado {selected.doc06Governance.approvedDate}
              </span>
            </div>
            <dl className="mt-4 space-y-3">
              <div className="rounded-lg border border-slate-800 bg-[#0c101a] p-3">
                <dt className="font-semibold text-slate-400">Tono editorial</dt>
                <dd className="mt-1 text-slate-100">{selected.doc06Governance.tone}</dd>
              </div>
              <div className="rounded-lg border border-slate-800 bg-[#0c101a] p-3">
                <dt className="font-semibold text-slate-400">Límites de gobernanza DOC-06</dt>
                <dd className="mt-1 text-slate-100">{selected.doc06Governance.editorialLimits}</dd>
              </div>
              <div className="rounded-lg border border-slate-800 bg-[#0c101a] p-3">
                <dt className="font-semibold text-slate-400">Reglas visuales y encuadre</dt>
                <dd className="mt-1 text-slate-100">{selected.doc06Governance.visualRules}</dd>
              </div>
            </dl>
          </div>
        </div>
      )}

      {subTab === 'maestros' && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {CHARACTERS.map((ch) => (
            <div key={ch.code} className="overflow-hidden rounded-xl border border-slate-800 bg-[#111622] text-xs">
              <div
                className={`flex h-28 flex-col items-center justify-center bg-gradient-to-br ${ch.masterImageAccent} border-b border-slate-800 p-3 text-center`}
              >
                <ImageIcon className="h-6 w-6 text-slate-100/80" />
                <span className="mt-1.5 font-mono text-xs font-bold text-slate-100">{ch.code}</span>
                <span className="text-[11px] text-slate-200">{ch.name}</span>
              </div>
              <div className="space-y-1.5 p-3">
                <div className="flex items-center gap-1.5 font-mono text-[11px] text-emerald-300">
                  <Mic className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">{ch.voiceId}</span>
                </div>
                <div className="truncate font-mono text-[10px] text-slate-400">{ch.masterImage}</div>
                <div className="truncate font-mono text-[10px] text-slate-500">Rig: {ch.rigAsset}</div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function GuionesView({
  capsules,
  versions,
  currentVersion,
}: {
  capsules: Capsule[];
  versions: EpisodeVersion[];
  currentVersion: string;
}) {
  const [subTab, setSubTab] = useState<'escaleta' | 'capsulas' | 'versiones'>('escaleta');

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-[#111622] px-5 py-4">
        <div className="flex items-center gap-2">
          <FileText className="h-4 w-4 text-amber-400" />
          <h2 className="text-base font-bold text-slate-100">Guiones · Escaleta de 5 segmentos ({currentVersion})</h2>
        </div>
        <span className="font-mono text-xs text-slate-400">5 segmentos · 8 cápsulas · 15:00</span>
      </div>

      <div className="flex flex-wrap gap-2">
        {[
          { id: 'escaleta', label: 'Escaleta de 5 segmentos' },
          { id: 'capsulas', label: 'Guion por cápsula' },
          { id: 'versiones', label: 'Versiones y cambios' },
        ].map((tab) => (
          <button
            key={tab.id}
            onClick={() => setSubTab(tab.id as 'escaleta' | 'capsulas' | 'versiones')}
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

      {subTab === 'escaleta' && (
        <div className="space-y-3">
          {CHAPTERS.map((seg) => {
            const segCapsules = capsules.filter((c) => c.chapter === seg.key);
            return (
              <div key={seg.key} className="rounded-xl border border-slate-800 bg-[#111622] p-4 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="font-bold text-amber-300">{seg.label}</span>
                    <span className="ml-2 text-slate-400">{seg.summary}</span>
                  </div>
                  <span className="font-mono text-slate-300">
                    Inicio {formatSeconds(seg.startSec)} · Duración {seg.durationLabel}
                  </span>
                </div>
                <div className="mt-3 grid gap-2 sm:grid-cols-2">
                  {segCapsules.map((cap) => (
                    <div key={cap.id} className="rounded-lg border border-slate-800 bg-[#0d121c] p-2.5">
                      <div className="flex items-center justify-between">
                        <span className="font-mono font-bold text-slate-200">
                          Cápsula #{cap.id} · {cap.characterCode}
                        </span>
                        <span className="font-mono text-[10px] text-slate-400">
                          {formatSeconds(cap.startSec)}–{formatSeconds(cap.endSec)}
                        </span>
                      </div>
                      <div className="mt-1 font-medium text-slate-100">{cap.title}</div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {subTab === 'capsulas' && (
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
                <span className="rounded bg-slate-800 px-2 py-0.5 font-mono text-slate-300">
                  {cap.characterCode} · {cap.character}
                </span>
              </div>
              <p className="mt-2 leading-relaxed text-slate-300">“{cap.scriptExcerpt}”</p>
              <div className="mt-2 text-[11px] text-slate-500">
                Fuente: {cap.sourceName} · Confiabilidad {cap.reliability}
              </div>
            </div>
          ))}
        </div>
      )}

      {subTab === 'versiones' && (
        <div className="space-y-2.5">
          {versions.map((v) => (
            <div key={v.version} className="rounded-xl border border-slate-800 bg-[#111622] p-4 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-sm font-bold text-amber-300">{v.version}</span>
                  <span className={`rounded border px-2 py-0.5 text-[10px] font-semibold ${VERSION_BADGE[v.versionStatus]}`}>
                    {v.versionStatus}
                  </span>
                </div>
                <span className="text-slate-400">{v.createdAt}</span>
              </div>
              <p className="mt-1.5 text-slate-300">{v.notes}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function ProduccionView({
  episode,
  capsules,
  jobs,
  onOpenCorrection,
  onOpenApproval,
}: {
  episode: EpisodeVersion;
  capsules: Capsule[];
  jobs: CorrectionJob[];
  onOpenCorrection: (mode: 'capsula' | 'completa') => void;
  onOpenApproval: (jumpToSec?: number) => void;
}) {
  const [subTab, setSubTab] = useState<'cola' | 'render' | 'qa'>('cola');

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-[#111622] px-5 py-4">
        <div className="flex items-center gap-2">
          <Cpu className="h-4 w-4 text-amber-400" />
          <h2 className="text-base font-bold text-slate-100">Producción · Cola, render y QA automático</h2>
        </div>
        <span className="font-mono text-xs text-slate-300">
          {episode.qaCapsulesPassed}/{episode.qaCapsulesTotal} cápsulas con QA aprobado
        </span>
      </div>

      <div className="flex flex-wrap gap-2">
        {[
          { id: 'cola', label: 'Cola de cápsulas' },
          { id: 'render', label: 'Render y composición' },
          { id: 'qa', label: 'QA automático' },
        ].map((tab) => (
          <button
            key={tab.id}
            onClick={() => setSubTab(tab.id as 'cola' | 'render' | 'qa')}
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

      {subTab === 'cola' && (
        <div className="space-y-2.5">
          {capsules.map((cap) => {
            const issue = episode.qaIssues.find((i) => i.capsuleId === cap.id);
            const effectiveStatus: CapsuleStatus = issue ? 'QA bloqueado' : cap.status;
            return (
              <div
                key={cap.id}
                className={`rounded-xl border p-4 text-xs ${
                  issue ? 'border-rose-500/40 bg-rose-500/5' : 'border-slate-800 bg-[#111622]'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold text-amber-300">#{cap.id}</span>
                    <span className="font-semibold text-slate-100">{cap.title}</span>
                    <span className="rounded bg-slate-800 px-2 py-0.5 font-mono text-[10px] text-slate-300">
                      {cap.characterCode}
                    </span>
                  </div>
                  <span className={`rounded border px-2 py-0.5 font-semibold ${CAPSULE_BADGE[effectiveStatus]}`}>
                    {effectiveStatus}
                  </span>
                </div>

                {/* Regla UX: el bloqueo explica causa y siguiente acción */}
                {issue && (
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-rose-500/40 bg-rose-500/10 p-3">
                    <div>
                      <div className="font-semibold text-rose-200">
                        Causa [{issue.code}]: {issue.description}
                      </div>
                      <div className="mt-0.5 text-rose-300/90">Siguiente acción: {issue.nextAction}</div>
                    </div>
                    <div className="flex gap-2">
                      <button
                        onClick={() => onOpenApproval(issue.timestampSec)}
                        className="rounded bg-rose-500/20 px-2.5 py-1 font-mono font-semibold text-rose-200 hover:bg-rose-500/30"
                      >
                        Ir a {issue.timestampLabel}
                      </button>
                      <button
                        onClick={() => onOpenCorrection('capsula')}
                        className="rounded bg-amber-500 px-2.5 py-1 font-semibold text-slate-950 hover:bg-amber-400"
                      >
                        Corregir cápsula
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {subTab === 'render' && (
        <div className="space-y-3">
          {jobs.length === 0 ? (
            <div className="rounded-xl border border-slate-800 bg-[#111622] p-6 text-center text-xs text-slate-400">
              Render matutino 05:00 completado para {episode.version}. Sin jobs adicionales en cola.
            </div>
          ) : (
            jobs.map((job) => (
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
            ))
          )}
        </div>
      )}

      {subTab === 'qa' && (
        <div className="rounded-xl border border-slate-800 bg-[#111622] p-5 text-xs">
          <div className="mb-3 flex items-center gap-2 font-bold text-slate-100">
            <FileCheck2 className="h-4 w-4 text-amber-400" />
            Reglas bloqueantes de QA automático
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            {[
              { label: 'Silencio > 3 segundos', ok: !episode.qaIssues.some((i) => i.code.includes('SILENCE')) },
              { label: 'Desfase labial crítico', ok: !episode.qaIssues.some((i) => i.code.includes('LIPSYNC')) },
              { label: 'Integridad SHA-256 R2', ok: episode.sha256 === episode.r2Sha256 },
            ].map((rule) => (
              <div key={rule.label} className="rounded-lg border border-slate-800 bg-[#0d121c] p-3">
                <div className="text-slate-300">{rule.label}</div>
                <div className={`mt-1.5 inline-flex items-center gap-1 font-semibold ${rule.ok ? 'text-emerald-400' : 'text-rose-400'}`}>
                  {rule.ok ? <CheckCircle2 className="h-3.5 w-3.5" /> : <AlertTriangle className="h-3.5 w-3.5" />}
                  {rule.ok ? 'Aprobado' : 'Bloqueante'}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export function EdicionView({
  episode,
  capsules,
  onOpenCorrection,
}: {
  episode: EpisodeVersion;
  capsules: Capsule[];
  onOpenCorrection: (mode: 'capsula' | 'completa') => void;
}) {
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-[#111622] px-5 py-4">
        <div className="flex items-center gap-2">
          <Film className="h-4 w-4 text-amber-400" />
          <h2 className="text-base font-bold text-slate-100">Edición · Ensamblaje, corrección puntual y regeneración</h2>
        </div>
        <span className="font-mono text-xs text-amber-300">Master 15:00 · {episode.version}</span>
      </div>

      {/* 1. Ensamblaje del episodio */}
      <div className="rounded-xl border border-slate-800 bg-[#111622] p-5">
        <h3 className="mb-3 text-xs font-bold uppercase tracking-wider text-slate-300">
          Ensamblaje del episodio (5 segmentos · 8 cápsulas)
        </h3>
        <div className="flex h-14 overflow-hidden rounded-lg border border-slate-700">
          {capsules.map((cap, idx) => (
            <div
              key={cap.id}
              style={{ width: `${((cap.endSec - cap.startSec) / 900) * 100}%` }}
              className={`flex flex-col items-center justify-center border-r border-slate-900 px-1 font-mono text-[10px] ${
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

      {/* 2. Corrección puntual y 3. Regeneración completa */}
      <div className="grid gap-4 md:grid-cols-2">
        <div className="rounded-xl border border-slate-800 bg-[#111622] p-5 text-xs">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-100">
            <Wrench className="h-4 w-4 text-amber-400" />
            Corrección puntual
          </div>
          <p className="mt-2 text-slate-400">
            Re-renderiza únicamente una cápsula afectada conservando intactos los demás segmentos. Crea una nueva
            versión sin perder la anterior y ejecuta QA automático.
          </p>
          <button
            onClick={() => onOpenCorrection('capsula')}
            className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-3.5 py-2 font-bold text-slate-950 hover:bg-amber-400"
          >
            <Wrench className="h-3.5 w-3.5" />
            Iniciar corrección puntual
          </button>
        </div>

        <div className="rounded-xl border border-rose-500/30 bg-[#111622] p-5 text-xs">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-100">
            <RefreshCw className="h-4 w-4 text-rose-400" />
            Regeneración completa
          </div>
          <p className="mt-2 text-slate-400">
            Regenera voz, video y ensamblaje de las 8 cápsulas completas. Requiere motivo obligatorio y doble
            confirmación por impacto en la ventana crítica.
          </p>
          <button
            onClick={() => onOpenCorrection('completa')}
            className="mt-4 inline-flex items-center gap-1.5 rounded-lg border border-rose-500/50 bg-rose-500/15 px-3.5 py-2 font-bold text-rose-200 hover:bg-rose-500/25"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Solicitar regeneración completa
          </button>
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
  const [category, setCategory] = useState<'finales' | 'intermedios' | 'maestros'>('finales');

  // Sync dynamic versions into Finales/Intermedios alongside static archive entries
  const dynamicFinals: ArchiveFile[] = versions.map((v, idx) => ({
    id: `dyn-${v.version}`,
    category: idx === 0 ? 'finales' : 'intermedios',
    name: `master_15m_1080p_${v.version}.mp4`,
    version: v.version,
    versionStatus: v.versionStatus,
    r2Key: v.r2Key,
    sizeLabel: '412 MB',
    sha256: v.sha256,
    updatedAt: v.createdAt,
  }));

  const allFiles = [
    ...dynamicFinals,
    ...ARCHIVE_FILES.filter((f) => !f.name.startsWith('master_15m_1080p_')),
  ];

  const visible = allFiles.filter((f) => f.category === category);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-[#111622] px-5 py-4">
        <div className="flex items-center gap-2">
          <FolderArchive className="h-4 w-4 text-amber-400" />
          <h2 className="text-base font-bold text-slate-100">Archivos · Repositorio R2</h2>
        </div>
        <span className="font-mono text-xs text-slate-400">Finales · Intermedios · Maestros</span>
      </div>

      <div className="flex flex-wrap gap-2">
        {[
          { id: 'finales', label: 'Finales' },
          { id: 'intermedios', label: 'Intermedios' },
          { id: 'maestros', label: 'Maestros' },
        ].map((tab) => (
          <button
            key={tab.id}
            onClick={() => setCategory(tab.id as 'finales' | 'intermedios' | 'maestros')}
            className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
              category === tab.id
                ? 'border-amber-500/50 bg-amber-500/15 text-amber-300'
                : 'border-slate-800 bg-[#111622] text-slate-400 hover:text-slate-200'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="space-y-2.5">
        {visible.map((file) => {
          const isVersionInspectable = versions.some((v) => v.version === file.version);
          return (
            <div
              key={file.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-[#111622] p-4 text-xs"
            >
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-sm font-bold text-slate-100">{file.name}</span>
                  <span className="font-mono font-bold text-amber-300">{file.version}</span>
                  <span className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${VERSION_BADGE[file.versionStatus]}`}>
                    {file.versionStatus}
                  </span>
                  <span className="text-slate-500">{file.sizeLabel}</span>
                </div>
                <div className="mt-1 font-mono text-[11px] text-slate-400">{file.r2Key}</div>
                <div className="mt-0.5 font-mono text-[11px] text-slate-500">
                  SHA-256: {shortHash(file.sha256)} · {file.updatedAt}
                </div>
              </div>

              {isVersionInspectable ? (
                <button
                  onClick={() => onInspectVersion(file.version)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 font-semibold text-slate-200 hover:bg-slate-700"
                >
                  <ShieldCheck className="h-3.5 w-3.5 text-amber-400" />
                  Abrir en Aprobación
                </button>
              ) : (
                <span className="rounded bg-slate-800/80 px-2.5 py-1 font-mono text-[11px] text-slate-400">
                  R2 Inmutable
                </span>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
