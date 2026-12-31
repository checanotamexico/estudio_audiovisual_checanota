import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { EpisodeActions } from "./EpisodeActions";
import { EpisodeDetailDemo } from "@/components/episodes/EpisodeDetailDemo";
import { isDemoSessionActive } from "@/lib/demo-session-server";

type PageProps = { params: Promise<{ id: string }> };

export default async function EpisodeDetailPage({ params }: PageProps) {
  await connection();
  const { id } = await params;

  if (await isDemoSessionActive()) {
    return <EpisodeDetailDemo episodeId={id} />;
  }

  const supabase = await createSupabaseServerClient();

  const [epRes, newsRes, scriptRes, qaRes, assetsRes, sigRes] = await Promise.all([
    supabase.from("episodes").select("*").eq("id", id).maybeSingle(),
    supabase.from("news_items").select("*").eq("episode_id", id).order("collected_at", { ascending: true }),
    supabase.from("episode_scripts").select("*").eq("episode_id", id).maybeSingle(),
    supabase.from("qa_results").select("*").eq("episode_id", id).order("created_at", { ascending: false }).limit(1),
    supabase.from("media_assets").select("*").eq("episode_id", id),
    supabase.from("publication_signatures").select("*").eq("episode_id", id).maybeSingle(),
  ]);

  if (!epRes.data) notFound();

  const episode = epRes.data;
  const newsItems = newsRes.data ?? [];
  const script = scriptRes.data;
  const latestQa = qaRes.data?.[0] ?? null;
  const assets = assetsRes.data ?? [];
  const signature = sigRes.data;

  const masterAsset = assets.find((a) => a.asset_type === "master") ?? assets[0];
  const r2Base = process.env.NEXT_PUBLIC_R2_PUBLIC_URL?.replace(/\/$/, "");
  const previewUrl = r2Base && masterAsset?.storage_key ? `${r2Base}/${masterAsset.storage_key}` : null;
  const candidateSha = episode.master_sha256 ?? masterAsset?.sha256 ?? "";

  return (
    <div className="space-y-6 text-slate-100">
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <Link href="/" className="text-xs text-orange-400 hover:underline">
              &larr; Volver al Tablero
            </Link>
            <h1 className="mt-2 text-3xl font-bold">{episode.title ?? `Episodio ${episode.episode_date}`}</h1>
            <p className="mt-1 text-sm text-slate-400">
              Fecha: {episode.episode_date} &middot; Estado: <span className="font-semibold text-orange-300">{episode.status}</span>
            </p>
          </div>
          <EpisodeActions
            episodeId={episode.id}
            status={episode.status}
            defaultSha256={candidateSha}
            isSigned={Boolean(signature)}
          />
        </div>

        <section className="grid gap-6 md:grid-cols-2">
          <div className="rounded-2xl border border-slate-800 bg-slate-900 p-5">
            <h2 className="text-base font-semibold">Reproductor Preview (R2)</h2>
            {previewUrl ? (
              <video controls className="mt-3 w-full rounded-xl bg-black" src={previewUrl} />
            ) : (
              <div className="mt-3 rounded-xl border border-slate-800 bg-slate-950 p-4 text-xs text-slate-400">
                <p>Objeto R2: <span className="font-mono text-slate-200">{masterAsset?.storage_key ?? "Pendiente de render"}</span></p>
                <p className="mt-1">Define NEXT_PUBLIC_R2_PUBLIC_URL para reproducir directamente en navegador.</p>
              </div>
            )}
          </div>

          <div className="space-y-3 rounded-2xl border border-slate-800 bg-slate-900 p-5 text-xs">
            <h2 className="text-base font-semibold">Candado SHA-256 y QA Bloqueante</h2>
            <div>
              <p className="text-slate-400">Hash SHA-256 Maestro:</p>
              <p className="mt-1 break-all rounded bg-slate-950 p-2 font-mono text-emerald-300">{candidateSha || "Sin hash calculado"}</p>
            </div>
            <div>
              <p className="text-slate-400">Firma Humana:</p>
              {signature ? (
                <p className="mt-1 font-semibold text-emerald-400">FIRMADO ({new Date(signature.signed_at).toLocaleString("es-MX")})</p>
              ) : (
                <p className="mt-1 font-semibold text-amber-300">BLOQUEADO &mdash; Pendiente de firma SHA-256</p>
              )}
            </div>
            <div>
              <p className="text-slate-400">QA Bloqueante:</p>
              {latestQa ? (
                <p className={latestQa.passed ? "mt-1 font-semibold text-emerald-400" : "mt-1 font-semibold text-red-400"}>
                  {latestQa.passed ? "APROBADO (720p @ 30fps, sin silencios > 3s)" : "RECHAZADO"}
                </p>
              ) : (
                <p className="mt-1 text-slate-400">Sin reporte QA registrado todavia.</p>
              )}
            </div>
          </div>
        </section>

        <section className="rounded-2xl border border-slate-800 bg-slate-900 p-5">
          <h2 className="text-base font-semibold">Fuentes Verificadas ({newsItems.length})</h2>
          {newsItems.length === 0 ? (
            <p className="mt-2 text-xs text-slate-400">No hay noticias vinculadas.</p>
          ) : (
            <div className="mt-3 space-y-2">
              {newsItems.map((item) => {
                const ev = (item.metadata as { evaluation?: { region?: string; editorialScore?: number; isMourning?: boolean } })?.evaluation;
                return (
                  <div key={item.id} className="rounded-xl border border-slate-800 bg-slate-950 p-3 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-semibold text-slate-100">{item.headline}</p>
                      <div className="flex gap-2">
                        {ev?.region && <span className="rounded bg-slate-800 px-2 py-0.5 text-slate-300">{ev.region}</span>}
                        {typeof ev?.editorialScore === "number" && <span className="rounded bg-blue-950 px-2 py-0.5 text-blue-300">Score {ev.editorialScore}</span>}
                        {ev?.isMourning && <span className="rounded bg-zinc-800 px-2 py-0.5 text-zinc-200">Nota Luctuosa</span>}
                      </div>
                    </div>
                    {item.summary && <p className="mt-1 text-slate-400">{item.summary}</p>}
                    <p className="mt-1 font-mono text-[11px] text-orange-400">{item.source_url}</p>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section className="rounded-2xl border border-slate-800 bg-slate-900 p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold">Guion Versionado</h2>
            {script && <span className="text-xs text-slate-400">v{script.version} &middot; {script.prompt_version}</span>}
          </div>
          {script ? (
            <pre className="mt-3 max-h-80 overflow-auto rounded-xl bg-slate-950 p-4 text-xs text-slate-300">
              {JSON.stringify(script.content, null, 2)}
            </pre>
          ) : (
            <p className="mt-2 text-xs text-slate-400">No hay guion registrado.</p>
          )}
        </section>
      </div>
    </div>
  );
}
