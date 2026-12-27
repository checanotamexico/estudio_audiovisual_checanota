"use client";

import { useEffect, useState, useRef, useCallback } from "react";
import { useRouter } from "next/navigation";
import { createSupabaseBrowserClient } from "@/lib/supabase";
import {
  Radio,
  RefreshCw,
  LogOut,
  ShieldCheck,
  History,
  Play,
  ExternalLink,
} from "lucide-react";
import "./panel.css";

type Snapshot = {
  episode: {
    id: string;
    episode_date: string;
    status: string;
    title: string;
    panel_revision: number;
    panel_version: string;
    editorial_hold: boolean;
    editorial_hold_reason: string;
  };
  news:
    | {
        id: string;
        headline: string;
        source_url: string;
        metadata: { status?: string; verificationStatus?: string };
      }[]
    | null;
  segments:
    | { id: string; title: string; text: string; duration_seconds: number;
        dialogue?: {character:string; text:string}[]; source_news_ids?: string[] }[]
    | null;
  scripts: { version: number; content: unknown }[] | null;
  master: { sha256: string; duration_seconds?: number; metadata?: { captionsVtt?: string; cues?: number; model?: string } } | null;
  preview: string | null;
  render: { id: string; status: string } | null;
  qa: {
    passed: boolean;
    blocking_failures: unknown[];
    metrics: Record<string, unknown>;
  } | null;
  signature: { signed_at: string } | null;
  jobs:
    | {
        id: string;
        operation: string;
        state: string;
        attempt: number;
        result: { progress?: number; error?: string };
      }[]
    | null;
  costs:
    | {
        provider: string;
        amount: number;
        currency: string;
        operation: string;
      }[]
    | null;
  history:
    | {
        id: string;
        action: string;
        created_at: string;
        metadata: {
          reason?: string;
          previous_hash?: string;
          revision?: number;
        };
      }[]
    | null;
  distribution:
    | { id: string; channel: string; status: string; remote_post_id?: string }[]
    | null;
};
const labels: Record<string, string> = {
  draft: "Borrador",
  researching: "Investigación",
  scripted: "Guion listo",
  rendering: "En producción",
  qa_passed: "QA aprobado",
  qa_failed: "QA bloqueado",
  pending_approval: "Por aprobar",
  approved: "Aprobado",
  published: "Publicado",
  held: "Retenido",
  approve: "Aprobación",
  final: "Firma",
  hold: "Retención",
  release: "Liberación",
  regenerate: "Regeneración",
  prepare: "Preparar materiales",
  generate: "Generar guion",
  assemble: "Ensamblar",
  queued: "En cola",
  running: "En marcha",
  done: "Completado",
  failed: "Fallido",
  publish: "Distribución",
  verified: "Verificada",
};
const errors: Record<string, string> = {
  VERSION_NOT_CURRENT: "La versión cambió. Actualiza el expediente.",
  QA_BLOCKED: "Hace falta un QA válido para esta versión.",
  APPROVAL_HASH_MISMATCH: "El hash del maestro no coincide.",
  ALREADY_SIGNED: "La otra sesión ya firmó esta versión.",
  ADMIN_REQUIRED: "Se requiere un administrador activo.",
  SCHEMA_UNAVAILABLE:
    "Este entorno aún no tiene instalado el esquema del panel.",
  PROVIDER_UNAVAILABLE:
    "Servicio no disponible. Revisa el estado antes de repetir.",
  PUBLISH_BLOCKED: "Publicación bloqueada. Falta una firma válida.",
  EDITORIAL_LOCKED: "La selección de noticias está cerrada.",
  SELECTION_REQUIRED: "Primero confirma la selección de noticias.",
};
const zone = "America/Mexico_City";
const today = () =>
  new Intl.DateTimeFormat("sv-SE", { timeZone: zone }).format();
const time = (iso: string) =>
  new Date(iso).toLocaleTimeString("es-MX", {
    timeZone: zone,
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
async function api(path: string, body?: object) {
  const response = await fetch("/api/v1/" + path, {
    cache: "no-store",
    ...(body
      ? {
          method: "POST",
          headers: {
            "content-type": "application/json",
            "Idempotency-Key": crypto.randomUUID(),
          },
          body: JSON.stringify(body),
        }
      : {}),
  });
  const result = await response.json();
  if (!response.ok) {
    const code = result.error?.code;
    throw Error(errors[code] || code || "No se pudo cargar la emisión.");
  }
  return result;
}
function seconds(value: unknown): number[] {
  if (!value || typeof value !== "object") return [];
  return Object.entries(value).flatMap(([k, v]) =>
    [
      "startSeconds",
      "start_seconds",
      "second",
      "affected_second",
      "atSeconds",
    ].includes(k) && typeof v === "number"
      ? [v]
      : seconds(v),
  );
}
function timestamp(seconds:number) {
  return [Math.floor(seconds / 60),Math.floor(seconds % 60)].map(n=>String(n).padStart(2,"0")).join(":");
}

export default function Panel({initialDate}:{initialDate?:string}) {
  const router = useRouter();
  const [date, setDate] = useState(()=>initialDate || today()),
    [data, setData] = useState<Snapshot | null>(null);
  const [notice, setNotice] = useState(""),
    [loading, setLoading] = useState(true),
    [busy, setBusy] = useState(false);
  const [reason, setReason] = useState(""),
    [segment, setSegment] = useState(""),
    [chosen, setChosen] = useState<string[]>([]);
  const [tab, setTab] = useState("Guion"),
    [confirmation, setConfirmation] = useState("");
  const current = useRef(0),
    video = useRef<HTMLVideoElement>(null);
  const resume = useRef(0);
  const captions = data?.master?.metadata?.captionsVtt;
  useEffect(()=>{
    const player=video.current;
    if(!player||!captions)return;
    const track=document.createElement("track");
    track.kind="captions";track.label="Español";track.srclang="es";
    track.src=URL.createObjectURL(new Blob([captions],{type:"text/vtt"}));
    player.appendChild(track);
    track.track.mode="hidden";
    return ()=>{track.remove();URL.revokeObjectURL(track.src)};
  },[captions,data?.render?.id,data?.preview]);
  const load = useCallback(async () => {
    const seq = ++current.current;
    try {
      const rows = await api("episodes?date=" + date);
      const snapshot = rows.data[0]
        ? (await api("episodes/" + rows.data[0].id)).data
        : null;
      if (seq === current.current) {
        const player=video.current;
        resume.current=player?.dataset.render===snapshot?.render?.id ? player?.currentTime || 0 : 0;
        setData(snapshot);
      }
    } catch (err) {
      if (seq === current.current) {
        setData(null);
        setNotice(String((err as Error).message));
      }
    } finally {
      if (seq === current.current) setLoading(false);
    }
  }, [date]);
  useEffect(() => {
    const initial = setTimeout(load, 0);
    return () => clearTimeout(initial);
  }, [load]);
  useEffect(() => {
    const timer = setInterval(() => {
      if (
        !document.hidden &&
        !busy &&
        !confirmation &&
        !video.current?.matches(":focus") &&
        video.current?.paused !== false
      )
        void load();
    }, 45000);
    return () => clearInterval(timer);
  }, [load, busy, confirmation]);
  const ep = data?.episode;
  const path = "episodes/" + ep?.id + "/";
  async function act(action: string, extra: object = {}) {
    if (busy || !ep) return;
    setBusy(true);
    setNotice("");
    try {
      const result = await api(
        action.startsWith("news/") || action.startsWith("jobs/")
          ? action
          : path + action,
        { version_id: ep.panel_version, reason: reason.trim(), ...extra },
      );
      setNotice(
        result.status === "queued"
          ? "Solicitud registrada. Pendiente del worker."
          : "Acción registrada en el expediente.",
      );
      setReason("");
      setSegment("");
      setChosen([]);
      setConfirmation("");
    } catch (err) {
      setNotice((err as Error).message);
    } finally {
      await load();
      setBusy(false);
    }
  }
  const canReview =
    !!data?.qa?.passed && !data.qa.blocking_failures?.length && !!data.master;
  const signed = !!data?.signature;
  const stages = ["Fuentes", "Guion", "Maestro", "QA", "Aprobación", "Firma"];
  const done = [
    data?.news?.length,
    data?.scripts?.length,
    data?.master,
    canReview,
    ep?.status === "approved" || ep?.status === "published",
    signed,
  ];
  const hash = data?.master?.sha256;
  const changeDate = (v: string) => {
    setDate(v);
    setData(null);
    setLoading(true);
    setNotice("");
    setReason("");
    setChosen([]);
    setSegment("");
    setConfirmation("");
  };
  return (
    <main className="desk">
      <header>
        <strong>
          <Radio size={22} /> EL MICHINOTICIERO
        </strong>
        <span>Control editorial</span>
        <input
          aria-label="Fecha de emisión"
          type="date"
          value={date}
          onChange={(e) => changeDate(e.target.value)}
        />
        <button
          title="Actualizar"
          onClick={() => {
            setNotice("");
            void load();
          }}
        >
          <RefreshCw size={16} />
        </button>
        <button
          title="Cerrar sesión"
          onClick={async () => {
            await createSupabaseBrowserClient().auth.signOut();
            router.replace("/login");
          }}
        >
          <LogOut size={16} />
        </button>
      </header>
      {notice && <div role="status">{notice}</div>}
      {!ep || !data ? (
        <section>
          <h1>
            {loading
              ? "Consultando emisión…"
              : notice
                ? "Expediente no disponible"
                : "Sin episodio para esta fecha"}
          </h1>
          <p>Horario del centro de México · {date}</p>
        </section>
      ) : (
        <>
          <div className="headline">
            <div>
              <small>EMISIÓN DIARIA · {ep.episode_date} · CDMX</small>
              <h1>{ep.title || "Emisión sin título"}</h1>
            </div>
            <b className={ep.editorial_hold || ep.status === "qa_failed" ? "blocked" : ""}>
              V{ep.panel_revision} ·{" "}
              {signed ? "Firmado" : labels[ep.status] || ep.status}
            </b>
          </div>
          <ol>
            {stages.map((s, i) => (
              <li key={s} className={done[i] ? "ready" : ""}>
                {done[i] ? "✓" : i + 1}　{s}
              </li>
            ))}
          </ol>
          <div className="layout">
            <div>
              <section className="screen">
                {data.preview ? (
                  <video
                    key={data.render?.id}
                    ref={video}
                    data-render={data.render?.id}
                    onLoadedMetadata={event=>{if(resume.current>0)event.currentTarget.currentTime=resume.current}}
                    src={data.preview}
                    controls
                    preload="metadata"
                    aria-label="Maestro vigente"
                  />
                ) : (
                  <div className="blank">
                    <Play />
                    {hash
                      ? "Vista previa sin conexión a R2"
                      : "Esperando el maestro de esta versión"}
                  </div>
                )}
                <div className="caption">
                  <strong>Maestro · V{ep.panel_revision}
                    {data.master?.duration_seconds ? " · "+timestamp(data.master.duration_seconds) : ""}
                    {data.master?.metadata?.cues ? " · "+data.master.metadata.cues+" subtítulos" : ""}
                  </strong>
                  <button onClick={() => void load()}>Renovar enlace</button>
                </div>
                <code>SHA-256　{hash || "Pendiente"}</code>
              </section>
              <section>
                <nav>
                  {[
                    "Guion",
                    "Fuentes",
                    "Producción",
                    "Historial",
                    "Costos",
                  ].map((x) => (
                    <button
                      key={x}
                      aria-pressed={tab === x}
                      onClick={() => setTab(x)}
                    >
                      {x}
                    </button>
                  ))}
                </nav>
                {tab === "Guion" &&
                  (data.segments?.length ? (
                    data.segments.map((s, i) => (
                      <article key={s.id}>
                        <small>
                          0{i + 1} · {s.duration_seconds} s
                        </small>
                        <h3>{s.title}</h3>
                        {data.preview && <button onClick={()=>{
                          const player=video.current;
                          if(player){
                            player.currentTime=data.segments!.slice(0,i).reduce((sum,v)=>sum+v.duration_seconds,0);
                            player.focus();
                          }
                        }}>Ir a {timestamp(data.segments!.slice(0,i).reduce((sum,v)=>sum+v.duration_seconds,0))}</button>}
                        <p>{s.text}</p>
                        {s.dialogue?.length ? <details>
                          <summary>Diálogo completo · {s.dialogue.length} intervenciones</summary>
                          {s.dialogue.map((line,index)=><p key={index}><strong>{line.character}</strong>　{line.text}</p>)}
                        </details>:null}
                        {data.news?.filter(n=>s.source_news_ids?.includes(n.id)&&/^https?:\/\//.test(n.source_url)).map(n=><a key={n.id} href={n.source_url} target="_blank" rel="noreferrer">{n.headline} <ExternalLink size={12}/></a>)}
                      </article>
                    ))
                  ) : (
                    <pre>
                      {JSON.stringify(data.scripts?.[0]?.content, null, 2) ||
                        "Guion pendiente"}
                    </pre>
                  ))}
                {tab === "Fuentes" && (
                  <>
                    {data.news?.map((n) => (
                      <article key={n.id}>
                        <label>
                          <input
                            type="checkbox"
                            checked={chosen.includes(n.id)}
                            disabled={n.metadata.status !== "approved"}
                            onChange={() =>
                              setChosen(
                                chosen.includes(n.id)
                                  ? chosen.filter((x) => x !== n.id)
                                  : [...chosen, n.id],
                              )
                            }
                          />{" "}
                          {n.headline}
                        </label>
                        {/^https?:\/\//.test(n.source_url) && (
                          <a
                            href={n.source_url}
                            target="_blank"
                            rel="noreferrer"
                          >
                            {n.source_url} <ExternalLink size={12} />
                          </a>
                        )}
                        <p>
                          {labels[n.metadata.status || ""] ||
                            n.metadata.status ||
                            (n.metadata.verificationStatus==="partially_verified" ? "Verificación parcial" : n.metadata.verificationStatus) ||
                            "Propuesta"}
                        </p>
                        {["draft","researching"].includes(ep.status) && n.metadata.status !== "approved" && (
                          <button
                            disabled={busy}
                            onClick={() => {
                              if (n.metadata.status === "verified")
                                void act("news/" + n.id + "/approve");
                              else {
                                const url = prompt(
                                  "URL de la fuente independiente",
                                );
                                if (url)
                                  void act("news/" + n.id + "/verify", {
                                    status: "verified",
                                    independent_sources: [url],
                                  });
                              }
                            }}
                          >
                            {n.metadata.status === "verified"
                              ? "Aprobar noticia"
                              : "Verificar fuente"}
                          </button>
                        )}
                      </article>
                    )) || "Sin fuentes"}
                    <button
                      disabled={!chosen.length || busy}
                      onClick={() =>
                        act("select-news", {
                          news_item_ids: chosen,
                          selection_note: reason,
                        })
                      }
                    >
                      Confirmar selección
                    </button>
                  </>
                )}
                {tab === "Producción" && (
                  <>
                    <div className="group">
                      {["generate", "assemble", "prepare"].map((x) => (
                        <button
                          disabled={busy}
                          key={x}
                          onClick={() =>
                            act(x === "prepare" ? "distribution/prepare" : x)
                          }
                        >
                          {labels[x]}
                        </button>
                      ))}
                    </div>
                    {data.jobs?.map((j) => (
                      <article key={j.id}>
                        {labels[j.operation]} · {labels[j.state]} · Intento{" "}
                        {j.attempt} {j.result.progress} {j.result.error}
                        {j.state === "failed" && (
                          <button
                            disabled={busy}
                            onClick={() => act("jobs/" + j.id + "/retry")}
                          >
                            Reintentar
                          </button>
                        )}
                      </article>
                    ))}
                    {data.distribution?.map((d) => (
                      <p key={d.id}>
                        {d.channel} · {d.status} {d.remote_post_id}
                      </p>
                    ))}
                    <button
                      disabled={!signed || busy}
                      onClick={() => setConfirmation("publish")}
                    >
                      Encolar publicación web
                    </button>
                  </>
                )}
                {tab === "Historial" &&
                  (data.history?.map((h) => (
                    <article key={h.id}>
                      <small>{time(h.created_at)}</small>
                      <h3>{labels[h.action] || h.action}</h3>
                      <p>{h.metadata.reason}</p>
                      {h.metadata.revision && (
                        <code>
                          V{h.metadata.revision} ·{" "}
                          {h.metadata.previous_hash || "Sin maestro"}
                        </code>
                      )}
                    </article>
                  )) ||
                    "Sin acciones registradas")}
                {tab === "Costos" &&
                  (data.costs?.map((c, i) => (
                    <article key={i}>
                      {c.provider} · {c.operation}　
                      <b>
                        {c.amount} {c.currency}
                      </b>
                    </article>
                  )) ||
                    "Sin costos registrados")}
              </section>
            </div>
            <aside>
              <section>
                <h2>
                  <ShieldCheck /> Control de calidad
                </h2>
                <b className={data.qa && !canReview ? "blocked" : ""}>
                  {!data.qa
                    ? "QA pendiente"
                    : canReview
                      ? "QA aprobado"
                      : "QA bloqueado"}
                </b>
                {data.qa && (
                  <>
                    <p>
                      {data.qa.blocking_failures
                        .map((x) =>
                          x === "silence_over_3_seconds"
                            ? "Silencio de más de tres segundos"
                            : typeof x === "string" ? x : JSON.stringify(x),
                        )
                        .join(", ") || "Sin fallas bloqueantes"}
                    </p>
                    {[...new Set(seconds(data.qa))].map((s) => (
                      <button
                        key={s}
                        onClick={() => {
                          if (video.current) {
                            video.current.currentTime = s;
                            video.current.focus();
                          }
                        }}
                      >
                        Ir al segundo {s}
                      </button>
                    ))}
                    <details>
                      <summary>Ver mediciones</summary>
                      <pre>{JSON.stringify(data.qa.metrics, null, 2)}</pre>
                    </details>
                  </>
                )}
              </section>
              <section>
                <h2>Decisión editorial</h2>
                {ep.editorial_hold && (
                  <p>Retenido · {ep.editorial_hold_reason}</p>
                )}
                {signed ? (
                  <p>Firma registrada · {time(data.signature!.signed_at)}</p>
                ) : ep.status === "approved" ? (
                  <button
                    className="primary"
                    disabled={busy || !canReview || !data.preview}
                    onClick={() => setConfirmation("sign")}
                  >
                    Firmar versión {ep.panel_revision}
                  </button>
                ) : (
                  <button
                    className="primary"
                    disabled={
                      busy ||
                      !canReview ||
                      ep.editorial_hold ||
                      !["qa_passed", "pending_approval"].includes(ep.status)
                    }
                    onClick={() =>
                      act("approve", { render_id: data.render?.id })
                    }
                  >
                    Aprobar episodio
                  </button>
                )}
                {confirmation && (
                  <article>
                    <p>
                      {confirmation === "sign"
                        ? "Confirmar firma para web"
                        : "Confirmar envío a la cola web"}{" "}
                      · V{ep.panel_revision}
                    </p>
                    <code>{hash}</code>
                    <div className="group">
                      <button onClick={() => setConfirmation("")}>
                        Cancelar
                      </button>
                      <button
                        disabled={busy}
                        onClick={() =>
                          confirmation === "sign"
                            ? act("approvals/final", {
                                render_id: data.render?.id,
                                sha256: hash,
                                scope: ["web"],
                                confirm: true,
                              })
                            : act("distribution/publish", { channels: ["web"] })
                        }
                      >
                        Confirmar
                      </button>
                    </div>
                  </article>
                )}
              </section>
              <section>
                <h2>
                  <History /> Corrección y retención
                </h2>
                <label>
                  Motivo
                  <textarea
                    placeholder="Describe el cambio solicitado"
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                  />
                </label>
                <select
                  aria-label="Alcance"
                  value={segment}
                  onChange={(e) => setSegment(e.target.value)}
                >
                  <option value="">Episodio completo</option>
                  {data.segments?.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.title}
                    </option>
                  ))}
                </select>
                <p>Al regenerar se invalida la firma y se exige otro QA.</p>
                <button
                  disabled={!reason.trim() || busy || ep.status === "rendering"}
                  onClick={() =>
                    act("regenerate", {
                      scope: segment ? "segment" : "full",
                      segment_id: segment || null,
                    })
                  }
                >
                  {segment ? "Corregir cápsula" : "Regenerar episodio"}
                </button>
                <button
                  disabled={!reason.trim() || busy}
                  onClick={() => act(ep.editorial_hold ? "release" : "hold")}
                >
                  {ep.editorial_hold
                    ? "Liberar para revisión"
                    : "Retener emisión"}
                </button>
              </section>
            </aside>
          </div>
        </>
      )}
    </main>
  );
}
