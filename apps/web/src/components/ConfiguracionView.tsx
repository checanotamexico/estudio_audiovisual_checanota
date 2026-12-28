import { useState } from 'react';
import {
  Bell,
  CalendarClock,
  CheckCircle2,
  MessageCircle,
  Server,
  Settings,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import { ADMINISTRATORS, OPERATIONAL_CALENDAR, PROVIDER_COSTS } from '../data/mockData';

export function ConfiguracionView({ onTestWhatsapp }: { onTestWhatsapp: () => void }) {
  const [subTab, setSubTab] = useState<'proveedores' | 'calendario' | 'notificaciones' | 'administradores'>(
    'proveedores'
  );
  const [notifRules, setNotifRules] = useState({
    critica0645: true,
    bloqueanteQa: true,
    accion0800: true,
    info0430: true,
  });

  const totalEpisodeUsd = PROVIDER_COSTS.reduce((acc, p) => acc + p.episodeUsd, 0);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-[#111622] px-5 py-4">
        <div className="flex items-center gap-2">
          <Settings className="h-4 w-4 text-amber-400" />
          <h2 className="text-base font-bold text-slate-100">Configuración operativa</h2>
        </div>
        <span className="font-mono text-xs text-slate-400">
          Proveedores · Calendario · Notificaciones · Administradores
        </span>
      </div>

      <div className="flex flex-wrap gap-2">
        {[
          { id: 'proveedores', label: 'Proveedores', icon: Server },
          { id: 'calendario', label: 'Calendario operativo', icon: CalendarClock },
          { id: 'notificaciones', label: 'Notificaciones', icon: Bell },
          { id: 'administradores', label: 'Administradores', icon: UserCheck },
        ].map((tab) => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              onClick={() =>
                setSubTab(tab.id as 'proveedores' | 'calendario' | 'notificaciones' | 'administradores')
              }
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                subTab === tab.id
                  ? 'border-amber-500/50 bg-amber-500/15 text-amber-300'
                  : 'border-slate-800 bg-[#111622] text-slate-400 hover:text-slate-200'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {subTab === 'proveedores' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-[#111622] px-4 py-3 text-xs">
            <span className="text-slate-300">Costo promedio por episodio (15:00 · 8 cápsulas)</span>
            <span className="font-mono text-sm font-bold text-emerald-400">${totalEpisodeUsd.toFixed(2)} USD</span>
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            {PROVIDER_COSTS.map((p) => (
              <div key={p.provider} className="rounded-xl border border-slate-800 bg-[#111622] p-4 text-xs">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-bold text-slate-100">{p.provider}</h3>
                    <span className="text-slate-400">{p.category}</span>
                  </div>
                  <span className="inline-flex items-center gap-1 rounded bg-emerald-500/15 px-2 py-0.5 font-semibold text-emerald-300">
                    <CheckCircle2 className="h-3 w-3" /> {p.status}
                  </span>
                </div>
                <p className="mt-2 font-mono text-[11px] text-slate-400">{p.units}</p>
                <div className="mt-3 flex items-center justify-between border-t border-slate-800 pt-2 font-mono">
                  <span className="text-slate-300">Episodio: ${p.episodeUsd.toFixed(2)}</span>
                  <span className="text-slate-400">Mes: ${p.monthUsd.toFixed(2)}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {subTab === 'calendario' && (
        <div className="rounded-xl border border-slate-800 bg-[#111622] p-4">
          <div className="space-y-2">
            {OPERATIONAL_CALENDAR.map((slot) => (
              <div
                key={slot.time + slot.stage}
                className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-800 bg-[#0d121c] p-3 text-xs"
              >
                <div className="flex items-center gap-3">
                  <span className="rounded bg-amber-500/15 px-2 py-0.5 font-mono font-bold text-amber-300">
                    {slot.time}
                  </span>
                  <div>
                    <div className="font-bold text-slate-100">{slot.stage}</div>
                    <div className="text-slate-400">{slot.detail}</div>
                  </div>
                </div>
                <span className="rounded bg-slate-800 px-2 py-0.5 font-mono text-[11px] text-slate-300">
                  {slot.owner}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {subTab === 'notificaciones' && (
        <div className="space-y-3 rounded-xl border border-slate-800 bg-[#111622] p-5 text-xs">
          {[
            {
              key: 'critica0645' as const,
              level: 'Crítica',
              title: 'Episodio no listo a las 06:45',
              detail: 'Enviar WhatsApp inmediato a ambos administradores (Héctor Morales y Valeria Mendoza).',
              badge: 'bg-rose-500/20 text-rose-200',
            },
            {
              key: 'bloqueanteQa' as const,
              level: 'Bloqueante',
              title: 'Falla de QA o render',
              detail: 'Silencio > 3 segundos, desfase labial crítico o error de render.',
              badge: 'bg-red-500/20 text-red-200',
            },
            {
              key: 'accion0800' as const,
              level: 'Acción requerida',
              title: 'Falta aprobación final antes de las 08:00',
              detail: 'Recordatorio operativo mientras no exista firma SHA-256 vigente.',
              badge: 'bg-amber-500/20 text-amber-200',
            },
            {
              key: 'info0430' as const,
              level: 'Informativa',
              title: 'Avance automático por corte de las 04:30',
              detail: 'Registra nota de retención cuando no hubo selección humana antes de las 04:30.',
              badge: 'bg-sky-500/20 text-sky-200',
            },
          ].map((rule) => (
            <label
              key={rule.key}
              className="flex cursor-pointer items-center justify-between gap-3 rounded-lg border border-slate-800 bg-[#0d121c] p-3.5"
            >
              <div>
                <div className="flex items-center gap-2">
                  <span className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase ${rule.badge}`}>
                    {rule.level}
                  </span>
                  <span className="font-semibold text-slate-100">{rule.title}</span>
                </div>
                <p className="mt-1 text-slate-400">{rule.detail}</p>
              </div>
              <input
                type="checkbox"
                checked={notifRules[rule.key]}
                onChange={() => setNotifRules((prev) => ({ ...prev, [rule.key]: !prev[rule.key] }))}
                className="h-4 w-4 accent-amber-500"
              />
            </label>
          ))}

          <div className="pt-2">
            <button
              onClick={onTestWhatsapp}
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-3.5 py-2 font-semibold text-emerald-200 hover:bg-emerald-500/25"
            >
              <MessageCircle className="h-4 w-4" />
              Probar alerta WhatsApp a ambos administradores
            </button>
          </div>
        </div>
      )}

      {subTab === 'administradores' && (
        <div className="grid gap-4 md:grid-cols-2">
          {ADMINISTRATORS.map((adm) => (
            <div key={adm.id} className="rounded-xl border border-slate-800 bg-[#111622] p-4 text-xs">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-100">{adm.name}</h3>
                <span className="inline-flex items-center gap-1 rounded bg-emerald-500/15 px-2 py-0.5 font-semibold text-emerald-300">
                  <ShieldCheck className="h-3.5 w-3.5" /> Firma SHA-256
                </span>
              </div>
              <p className="mt-1 text-slate-400">{adm.role}</p>
              <div className="mt-3 space-y-1 rounded-lg border border-slate-800 bg-[#0d121c] p-2.5 font-mono text-[11px] text-slate-300">
                <div>Correo: {adm.email}</div>
                <div>WhatsApp alerta 06:45: {adm.whatsapp}</div>
                <div className="text-emerald-400">Estado: Activo en guardia</div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
