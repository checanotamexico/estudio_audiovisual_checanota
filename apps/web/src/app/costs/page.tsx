import Link from "next/link";
import { connection } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase-server";

export default async function CostLedgerPage() {
  await connection();
  const supabase = await createSupabaseServerClient();

  const { data: rows, error } = await supabase
    .from("cost_ledger")
    .select("id, provider, model, operation, input_units, output_units, estimated_cost, currency, created_at")
    .order("created_at", { ascending: false })
    .limit(50);

  const ledger = rows ?? [];
  const totalUsd = ledger.reduce((acc, r) => acc + Number(r.estimated_cost ?? 0), 0);

  return (
    <main className="min-h-screen bg-slate-950 px-6 py-10 text-slate-100">
      <div className="mx-auto max-w-6xl space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <Link href="/" className="text-xs text-orange-400 hover:underline">
              &larr; Volver al Tablero
            </Link>
            <h1 className="mt-2 text-3xl font-bold">Tablero de Costos (cost_ledger)</h1>
            <p className="text-sm text-slate-400">Observabilidad financiera por proveedor y ejecucion.</p>
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-900 px-5 py-3 text-right">
            <p className="text-xs text-slate-400">Acumulado (ultimos 50 jobs)</p>
            <p className="text-2xl font-bold text-emerald-400">${totalUsd.toFixed(4)} USD</p>
          </div>
        </div>

        <section className="rounded-2xl border border-slate-800 bg-slate-900 p-6">
          {error && <p className="text-sm text-red-300">Error: {error.message}</p>}
          {!error && ledger.length === 0 ? (
            <p className="text-sm text-slate-400">Aun no hay registros en cost_ledger.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-700 text-slate-400">
                  <tr>
                    <th className="px-3 py-2">Fecha</th>
                    <th className="px-3 py-2">Proveedor</th>
                    <th className="px-3 py-2">Modelo</th>
                    <th className="px-3 py-2">Operacion</th>
                    <th className="px-3 py-2">In / Out</th>
                    <th className="px-3 py-2">Costo</th>
                  </tr>
                </thead>
                <tbody>
                  {ledger.map((row) => (
                    <tr key={row.id} className="border-b border-slate-800">
                      <td className="px-3 py-2 text-xs text-slate-400">
                        {new Date(row.created_at).toLocaleString("es-MX")}
                      </td>
                      <td className="px-3 py-2 font-semibold text-orange-300">{row.provider}</td>
                      <td className="px-3 py-2 text-xs">{row.model ?? "-"}</td>
                      <td className="px-3 py-2 text-xs">{row.operation}</td>
                      <td className="px-3 py-2 text-xs">{row.input_units} / {row.output_units}</td>
                      <td className="px-3 py-2 font-mono text-xs text-emerald-300">
                        ${Number(row.estimated_cost).toFixed(6)} {row.currency}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
