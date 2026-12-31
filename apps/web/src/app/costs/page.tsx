import Link from "next/link";
import { connection } from "next/server";
import {
  ArrowLeft,
  DollarSign,
  Film,
  Mic,
  Sparkles,
} from "lucide-react";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { isDemoSessionActive } from "@/lib/demo-session-server";

export const dynamic = "force-dynamic";

interface CostRow {
  id: string;
  provider: string;
  model: string | null;
  operation: string;
  input_units: number | null;
  output_units: number | null;
  estimated_cost: number | null;
  currency: string | null;
  created_at: string;
}

const DEMO_ROWS: CostRow[] = [
  { id: "c1", provider: "gemini", model: "gemini-2.5-pro", operation: "news_research", input_units: 18200, output_units: 4100, estimated_cost: 0.1842, currency: "USD", created_at: new Date(Date.now() - 1000 * 60 * 60 * 5).toISOString() },
  { id: "c2", provider: "gemini", model: "gemini-2.5-pro", operation: "script_generation", input_units: 22400, output_units: 6800, estimated_cost: 0.312, currency: "USD", created_at: new Date(Date.now() - 1000 * 60 * 60 * 4).toISOString() },
  { id: "c3", provider: "deepseek", model: "deepseek-chat", operation: "script_capsules", input_units: 15600, output_units: 5200, estimated_cost: 0.041, currency: "USD", created_at: new Date(Date.now() - 1000 * 60 * 60 * 4).toISOString() },
  { id: "c4", provider: "elevenlabs", model: "eleven_multilingual_v2", operation: "tts_capsule_01", input_units: 0, output_units: 284, estimated_cost: 0.238, currency: "USD", created_at: new Date(Date.now() - 1000 * 60 * 60 * 3).toISOString() },
  { id: "c5", provider: "elevenlabs", model: "eleven_multilingual_v2", operation: "tts_capsule_02", input_units: 0, output_units: 461, estimated_cost: 0.386, currency: "USD", created_at: new Date(Date.now() - 1000 * 60 * 60 * 3).toISOString() },
  { id: "c6", provider: "elevenlabs", model: "eleven_multilingual_v2", operation: "tts_capsule_03", input_units: 0, output_units: 352, estimated_cost: 0.295, currency: "USD", created_at: new Date(Date.now() - 1000 * 60 * 60 * 2).toISOString() },
  { id: "c7", provider: "runpod", model: "ffmpeg-render-720p", operation: "render_capsules", input_units: 6, output_units: 6, estimated_cost: 0.92, currency: "USD", created_at: new Date(Date.now() - 1000 * 60 * 90).toISOString() },
  { id: "c8", provider: "runpod", model: "ffmpeg-assembly", operation: "master_assembly", input_units: 1, output_units: 1, estimated_cost: 0.34, currency: "USD", created_at: new Date(Date.now() - 1000 * 60 * 70).toISOString() },
  { id: "c9", provider: "gemini", model: "gemini-2.5-flash", operation: "qa_editorial", input_units: 12100, output_units: 2600, estimated_cost: 0.026, currency: "USD", created_at: new Date(Date.now() - 1000 * 60 * 55).toISOString() },
  { id: "c10", provider: "openai", model: "gpt-5-mini", operation: "distribution_metadata", input_units: 6400, output_units: 1900, estimated_cost: 0.018, currency: "USD", created_at: new Date(Date.now() - 1000 * 60 * 30).toISOString() },
  { id: "c11", provider: "cloudflare_r2", model: null, operation: "master_storage", input_units: 0, output_units: 0, estimated_cost: 0.012, currency: "USD", created_at: new Date(Date.now() - 1000 * 60 * 20).toISOString() },
  { id: "c12", provider: "resend", model: null, operation: "approval_email", input_units: 0, output_units: 1, estimated_cost: 0.001, currency: "USD", created_at: new Date(Date.now() - 1000 * 60 * 10).toISOString() },
];

const PROVIDER_LABEL: Record<string, string> = {
  gemini: "Google Gemini",
  deepseek: "DeepSeek",
  elevenlabs: "ElevenLabs",
  runpod: "Render FFmpeg",
  openai: "OpenAI",
  cloudflare_r2: "Cloudflare R2",
  resend: "Resend",
};

function formatUsd(value: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 4,
  }).format(value);
}

export default async function CostLedgerPage() {
  await connection();
  const forceDemo = await isDemoSessionActive();

  let rows: CostRow[] = [];
  let source: "demo" | "live" = "demo";
  let queryError: string | null = null;

  if (!forceDemo) {
    try {
      const supabase = await createSupabaseServerClient();
      const { data, error } = await supabase
        .from("cost_ledger")
        .select(
          "id, provider, model, operation, input_units, output_units, estimated_cost, currency, created_at",
        )
        .order("created_at", { ascending: false })
        .limit(50);
      if (error) throw error;
      rows = (data ?? []) as CostRow[];
      if (rows.length > 0) source = "live";
    } catch (err) {
      queryError = err instanceof Error ? err.message : "Error al consultar costos.";
    }
  }

  if (forceDemo || rows.length === 0) {
    rows = DEMO_ROWS;
    source = "demo";
  }

  const totalUsd = rows.reduce(
    (acc, r) => acc + Number(r.estimated_cost ?? 0),
    0,
  );
  const byProvider = new Map<string, number>();
  for (const r of rows) {
    byProvider.set(
      r.provider,
      (byProvider.get(r.provider) ?? 0) + Number(r.estimated_cost ?? 0),
    );
  }
  const topProviders = [...byProvider.entries()].sort((a, b) => b[1] - a[1]);

  const cards = [
    { label: "Gasto del episodio", value: formatUsd(totalUsd), Icon: DollarSign, tone: "text-emerald-300" },
    { label: "IA · Texto", value: formatUsd((byProvider.get("gemini") ?? 0) + (byProvider.get("deepseek") ?? 0) + (byProvider.get("openai") ?? 0)), Icon: Sparkles, tone: "text-sky-300" },
    { label: "Voz TTS", value: formatUsd(byProvider.get("elevenlabs") ?? 0), Icon: Mic, tone: "text-amber-300" },
    { label: "Render y almacenamiento", value: formatUsd((byProvider.get("runpod") ?? 0) + (byProvider.get("cloudflare_r2") ?? 0)), Icon: Film, tone: "text-[#FF8A50]" },
  ];

  return (
    <div className="space-y-6 text-slate-100">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-300 hover:text-amber-200"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Volver al Panel
          </Link>
          <h1 className="mt-2 text-xl font-extrabold tracking-tight sm:text-2xl">
            Costos del Episodio
          </h1>
          <p className="mt-1 text-xs text-slate-400">
            Observabilidad financiera por proveedor, modelo y operación ·{" "}
            {source === "demo" ? (
              <span className="font-bold text-emerald-300">datos demo locales</span>
            ) : (
              <span className="font-bold text-sky-300">cost_ledger en vivo</span>
            )}
          </p>
        </div>
        <div className="rounded-xl border border-slate-800 bg-[#101623] px-5 py-3 text-right">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
            Total ({rows.length} registros)
          </p>
          <p className="text-2xl font-extrabold text-emerald-400">
            {formatUsd(totalUsd)}
          </p>
        </div>
      </div>

      {queryError && source === "demo" && (
        <p className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-2.5 text-[11px] text-amber-200">
          No se pudo leer cost_ledger ({queryError}). Mostrando datos de
          demostración.
        </p>
      )}

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map((c) => (
          <article
            key={c.label}
            className="rounded-2xl border border-slate-800/90 bg-[#101623] p-5"
          >
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                {c.label}
              </span>
              <c.Icon className={`h-4 w-4 ${c.tone}`} />
            </div>
            <p className={`mt-3 font-mono text-2xl font-extrabold ${c.tone}`}>
              {c.value}
            </p>
          </article>
        ))}
      </section>

      {topProviders.length > 0 && (
        <section className="rounded-2xl border border-slate-800/90 bg-[#101623] p-5">
          <h2 className="text-sm font-bold uppercase tracking-wider text-slate-200">
            Distribución de gasto por proveedor
          </h2>
          <div className="mt-3 space-y-2">
            {topProviders.map(([provider, amount]) => {
              const pct = totalUsd > 0 ? Math.round((amount / totalUsd) * 100) : 0;
              return (
                <div key={provider} className="flex items-center gap-3">
                  <span className="w-32 shrink-0 truncate text-[11px] font-semibold text-slate-300">
                    {PROVIDER_LABEL[provider] ?? provider}
                  </span>
                  <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-800">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-amber-400 to-[#FF6B2B]"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <span className="w-16 shrink-0 text-right font-mono text-[11px] text-emerald-300">
                    {formatUsd(amount)}
                  </span>
                </div>
              );
            })}
          </div>
        </section>
      )}

      <section className="overflow-hidden rounded-2xl border border-slate-800/90 bg-[#101623]">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-left text-xs">
            <thead>
              <tr className="border-b border-slate-800 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                <th className="px-4 py-3">Fecha</th>
                <th className="px-4 py-3">Proveedor</th>
                <th className="px-4 py-3">Modelo</th>
                <th className="px-4 py-3">Operación</th>
                <th className="px-4 py-3">In / Out</th>
                <th className="px-4 py-3 text-right">Costo</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {rows.map((row) => (
                <tr key={row.id} className="transition hover:bg-slate-800/30">
                  <td className="whitespace-nowrap px-4 py-2.5 font-mono text-[11px] text-slate-400">
                    {new Date(row.created_at).toLocaleString("es-MX", {
                      month: "short",
                      day: "2-digit",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </td>
                  <td className="px-4 py-2.5 font-bold text-amber-300">
                    {PROVIDER_LABEL[row.provider] ?? row.provider}
                  </td>
                  <td className="px-4 py-2.5 text-[11px] text-slate-400">
                    {row.model ?? "—"}
                  </td>
                  <td className="px-4 py-2.5 font-mono text-[11px] text-slate-300">
                    {row.operation}
                  </td>
                  <td className="px-4 py-2.5 font-mono text-[11px] text-slate-500">
                    {row.input_units ?? 0} / {row.output_units ?? 0}
                  </td>
                  <td className="whitespace-nowrap px-4 py-2.5 text-right font-mono text-[11px] font-bold text-emerald-300">
                    {formatUsd(Number(row.estimated_cost ?? 0))}{" "}
                    <span className="text-slate-500">{row.currency ?? "USD"}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
