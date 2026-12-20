import { connection } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase-server";

type Episode = {
  id: string;
  episode_date: string;
  status: string;
  title: string | null;
};

export default async function Home() {
  await connection();
  const supabase = await createSupabaseServerClient();

  const { data: episodes, error } = await supabase
    .from("episodes")
    .select("id, episode_date, status, title")
    .order("episode_date", { ascending: false })
    .limit(20);

  const episodeList = (episodes ?? []) as Episode[];

  return (
    <main className="min-h-screen bg-slate-950 px-6 py-10 text-slate-100">
      <div className="mx-auto max-w-6xl">
        <header className="mb-10">
          <p className="mb-2 text-sm font-semibold uppercase tracking-[0.25em] text-orange-400">
            Estudio audiovisual automatizado
          </p>
          <h1 className="text-4xl font-bold tracking-tight">
            El Michinoticiero
          </h1>
          <p className="mt-3 max-w-2xl text-slate-400">
            Panel de control del noticiero diario. NingÃƒÆ’Ã‚Âºn episodio se
            distribuirÃƒÆ’Ã‚Â¡ sin QA aprobado y firma humana.
          </p>
        </header>

        <section className="rounded-2xl border border-slate-800 bg-slate-900 p-6">
          <div className="flex items-center justify-between gap-4">
            <h2 className="text-xl font-semibold">Episodios</h2>
            <span className="rounded-full bg-slate-800 px-3 py-1 text-sm text-slate-300">
              {episodeList.length} registrados
            </span>
          </div>

          {error && (
            <p className="mt-5 rounded-lg border border-red-900 bg-red-950/40 p-4 text-sm text-red-300">
              No fue posible consultar los episodios: {error.message}
            </p>
          )}

          {!error && episodeList.length === 0 && (
            <p className="mt-5 rounded-lg border border-slate-800 bg-slate-950 p-4 text-slate-400">
              TodavÃƒÆ’Ã‚Â­a no hay episodios registrados.
            </p>
          )}

          {episodeList.length > 0 && (
            <div className="mt-5 overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-700 text-slate-400">
                  <tr>
                    <th className="px-3 py-3">Fecha</th>
                    <th className="px-3 py-3">TÃƒÆ’Ã‚Â­tulo</th>
                    <th className="px-3 py-3">Estado</th>
                  </tr>
                </thead>
                <tbody>
                  {episodeList.map((episode) => (
                    <tr key={episode.id} className="border-b border-slate-800">
                      <td className="px-3 py-3">{episode.episode_date}</td>
                      <td className="px-3 py-3">
                        {episode.title ?? "Sin tÃƒÆ’Ã‚Â­tulo"}
                      </td>
                      <td className="px-3 py-3 text-orange-300">
                        {episode.status}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <footer className="mt-8 text-sm text-slate-500">
          MVP v1.0 Ãƒâ€šÃ‚Â· ProducciÃƒÆ’Ã‚Â³n en 720p Ãƒâ€šÃ‚Â· PublicaciÃƒÆ’Ã‚Â³n protegida por firma
        </footer>
      </div>
    </main>
  );
}
