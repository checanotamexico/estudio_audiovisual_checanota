import { DollarSign, HardDrive, Info, RefreshCw, Server } from 'lucide-react';
import type { Capsule } from '../types/editorial';
import { EPISODE_COST_HISTORY, PROVIDER_COSTS } from '../data/mockData';

interface CostsViewProps {
  capsules: Capsule[];
  currentVersion: string;
}

export function CostsView({ capsules, currentVersion }: CostsViewProps) {
  const totalMonthUsd = PROVIDER_COSTS.reduce((acc, p) => acc + p.monthUsd, 0);
  const totalEpisodeUsd = PROVIDER_COSTS.reduce((acc, p) => acc + p.episodeUsd, 0);
  const totalRetriesUsd = PROVIDER_COSTS.reduce((acc, p) => acc + p.retriesUsd, 0);
  const storageProvider = PROVIDER_COSTS.find((p) => p.category === 'Almacenamiento R2');

  return (
    <div className="space-y-5">
      {/* Mandatory non-blocking informational banner */}
      <div className="flex items-start gap-3 rounded-xl border border-sky-500/35 bg-sky-500/10 px-4 py-3 text-xs text-sky-200">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-sky-400" />
        <div>
          <strong className="font-semibold text-sky-100">Tablero estrictamente informativo:</strong> el monitoreo de
          costos <strong>nunca detiene automáticamente la producción</strong> ni bloquea la ventana crítica 06:30–07:45.
        </div>
      </div>

      {/* Top KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-800 bg-[#111622] p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Costo acumulado (dic)</span>
            <DollarSign className="h-4 w-4 text-amber-400" />
          </div>
          <div className="mt-2 font-mono text-2xl font-bold text-slate-100">${totalMonthUsd.toFixed(2)}</div>
          <div className="mt-1 text-[11px] text-slate-500">18 episodios emitidos · USD</div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-[#111622] p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Costo episodio hoy ({currentVersion})</span>
            <Server className="h-4 w-4 text-emerald-400" />
          </div>
          <div className="mt-2 font-mono text-2xl font-bold text-slate-100">${totalEpisodeUsd.toFixed(2)}</div>
          <div className="mt-1 text-[11px] text-slate-500">8 cápsulas · 15:00 duración</div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-[#111622] p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Reintentos / correcciones</span>
            <RefreshCw className="h-4 w-4 text-orange-400" />
          </div>
          <div className="mt-2 font-mono text-2xl font-bold text-slate-100">${totalRetriesUsd.toFixed(2)}</div>
          <div className="mt-1 text-[11px] text-slate-500">Correcciones puntuales del episodio</div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-[#111622] p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Almacenamiento (R2)</span>
            <HardDrive className="h-4 w-4 text-sky-400" />
          </div>
          <div className="mt-2 font-mono text-2xl font-bold text-slate-100">
            ${(storageProvider?.monthUsd ?? 4.5).toFixed(2)}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">{storageProvider?.units}</div>
        </div>
      </div>

      {/* Cost by Provider Table */}
      <div className="rounded-xl border border-slate-800 bg-[#111622] p-5">
        <h3 className="mb-3 text-sm font-bold text-slate-100">Desglose por proveedor responsable</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-800 text-slate-400">
                <th className="pb-2.5 font-semibold">Proveedor</th>
                <th className="pb-2.5 font-semibold">Categoría</th>
                <th className="pb-2.5 font-semibold">Detalle de uso</th>
                <th className="pb-2.5 text-right font-semibold">Episodio hoy</th>
                <th className="pb-2.5 text-right font-semibold">Reintentos</th>
                <th className="pb-2.5 text-right font-semibold">Acumulado mes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {PROVIDER_COSTS.map((row) => (
                <tr key={row.provider} className="hover:bg-slate-800/30">
                  <td className="py-3 font-semibold text-slate-100">{row.provider}</td>
                  <td className="py-3 text-slate-300">{row.category}</td>
                  <td className="py-3 text-slate-400">{row.units}</td>
                  <td className="py-3 text-right font-mono text-slate-200">${row.episodeUsd.toFixed(2)}</td>
                  <td className="py-3 text-right font-mono text-amber-300">${row.retriesUsd.toFixed(2)}</td>
                  <td className="py-3 text-right font-mono font-semibold text-slate-100">${row.monthUsd.toFixed(2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Cost by Capsule + Episode History */}
      <div className="grid gap-5 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-800 bg-[#111622] p-5">
          <h3 className="mb-3 text-sm font-bold text-slate-100">Costo por cápsula ({currentVersion})</h3>
          <div className="space-y-2">
            {capsules.map((cap) => (
              <div
                key={cap.id}
                className="flex items-center justify-between rounded-lg border border-slate-800/80 bg-[#0d121c] px-3 py-2 text-xs"
              >
                <div className="min-w-0 pr-3">
                  <div className="truncate font-medium text-slate-200">
                    <span className="font-mono text-amber-300">#{cap.id}</span> {cap.title}
                  </div>
                  <div className="text-[11px] text-slate-500">Proveedor: {cap.provider}</div>
                </div>
                <span className="shrink-0 font-mono font-semibold text-slate-100">${cap.costUsd.toFixed(2)}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-[#111622] p-5">
          <h3 className="mb-3 text-sm font-bold text-slate-100">Histórico por episodio</h3>
          <div className="space-y-2">
            {EPISODE_COST_HISTORY.map((ep) => (
              <div
                key={ep.episodeDate}
                className="flex items-center justify-between rounded-lg border border-slate-800/80 bg-[#0d121c] px-3 py-2.5 text-xs"
              >
                <div>
                  <span className="font-semibold text-slate-100">{ep.episodeDate}</span>
                  <span className="ml-2 rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[11px] text-amber-300">
                    {ep.version}
                  </span>
                  <div className="mt-0.5 text-[11px] text-slate-500">
                    Reintentos: ${ep.retriesUsd.toFixed(2)} · R2: ${ep.storageUsd.toFixed(2)}
                  </div>
                </div>
                <span className="font-mono text-sm font-bold text-slate-100">${ep.totalUsd.toFixed(2)}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
