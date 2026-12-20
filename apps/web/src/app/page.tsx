import Link from "next/link";
import { connection } from "next/server";
import { ApproveButton } from "@/app/episodes/ApproveButton";
import { createSupabaseServerClient } from "@/lib/supabase-server";

type Episode = {
  id: string;
  episode_date: string;
  status: string;
  title: string | null;
  master_sha256: string | null;
};

const MILESTONES = [
  { time: "03:00", label: "Investigacion y fuentes" },
  { time: "04:30", label: "Corte editorial / retencion" },
  { time: "06:30", label: "Abre revision humana" },
  { time: "06:45", label: "Alerta WhatsApp guardia" },
  { time: "07:45", label: "Cierre ventana firma" },
  { time: "20:00", label: "Reporte diario Resend" },
];

export default async function Home() {
  await connection();
  const supabase = await createSupabaseServerClient();

  const { data: episodes, error } = await supabase
    .from("episodes")
    .select("id, episode_date, status, title, master_sha256")
    .order("episode_date", { ascending: false })
    .limit(20);

  const episodeList = (episodes ?? []) as Episode[];

  return (
    <main className="min-h-screen bg-slate-950 px-6 py-10 text-slate-100">
      <div className="mx-auto max-w-6xl space-y-8">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-sm font-semibold uppercase tracking-[0.25em] text-orange-400">
              Estudio audiovisual automatizado
            </p>
            <h1 className="mt-2 text-4xl font-bold">El Michinoticiero</h1>
            <p className="mt-2 text-sm text-slate-400">
              Ningun episodio se distribuira sin QA aprobado y firma humana SHA-256.
            </p>
          </div>
          <Link
            href="/costs"
            className="rounded-xl border border-slate-700 bg-slate-900 px-4 py-2 text-sm font-semibold text-emerald-400 hover:bg-slate-800"
          >
            Tablero cost_ledger &rarr;
          </Link>
        </header>

        <div className="rounded-2xl border border-slate-800 bg-slate-900 p-5">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Linea de Tiempo Operativa (America/Mexico_City)
          </h2>
          <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {MILESTONES.map((m) => (
              <div key={m.time} className="rounded-xl border border-slate-800 bg-slate-950 p-3">
                <p className="font-mono text-sm font-bold text-orange-400">{m.time}</p>
                <p className="mt-1 text-xs text-slate-300">{m.label}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-slate-900 p-6">
          <h2 className="text-xl font-semibold">Centro de Aprobacion &mdash; Episodios</h2>

          {error && (
            <p className="mt-5 rounded-lg border border-red-900 bg-red-950/40 p-4 text-sm text-red-300">
              No fue posible consultar los episodios: {error.message}
            </p>
          )}

          {!error && episodeList.length === 0 && (
            <p className="mt-5 rounded-lg border border-slate-800 bg-slate-950 p-4 text-slate-400">
              Todavia no hay episodios registrados.
            </p>
          )}

          {episodeList.length > 0 && (
            <div className="mt-5 space-y-3">
              {episodeList.map((episode) => (
                <div
                  key={episode.id}
                  className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-800 bg-slate-950 p-4 text-sm"
                >
                  <div>
                    <p className="font-mono text-xs text-slate-400">{episode.episode_date}</p>
                    <p className="font-semibold text-white">{episode.title ?? "Sin titulo"}</p>
                    <p className="mt-1 font-mono text-xs text-slate-400">
                      Estado: <span className="text-orange-300">{episode.status}</span> &middot; SHA-256:{" "}
                      {episode.master_sha256 ? `${episode.master_sha256.slice(0, 12)}...` : "Sin firma"}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-3">
                    <Link
                      href={`/episodes/${episode.id}`}
                      className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:border-orange-400"
                    >
                      Abrir expediente
                    </Link>
                    {episode.status === "pending_approval" && (
                      <ApproveButton episodeId={episode.id} />
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </main>
  );
}