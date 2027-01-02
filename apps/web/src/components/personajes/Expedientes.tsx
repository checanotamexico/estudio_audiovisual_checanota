"use client";
/* eslint-disable @next/next/no-img-element */
import { useEffect, useState, useRef, type FormEvent } from "react";
import { fields, kinds, type Revision, type Asset } from "@/lib/cast";
type Summary = {
  archived: boolean;
  cat: string;
  name: string;
  revision: number;
  src: string;
};
type Detail = {
  row: Revision;
  history: Omit<Revision, "payload">[];
  latest: number;
  links: string[];
};
const api = "/api/expedientes";
const btn =
  "rounded-xl border border-slate-300 px-4 py-2 hover:underline disabled:opacity-50";
const input =
  "block w-full rounded-lg border border-slate-300 bg-white p-3 text-slate-900";
const tabs = [
  "Identidad",
  "Poses y expresiones",
  "Voz",
  "Prompts",
  "Set y movimiento",
  "Archivos",
  "Historial",
  "Editar",
];
async function request(path: string, options?: RequestInit) {
  const res = await fetch(api + path, { cache: "no-store", ...options });
  const json = await res.json();
  if (!res.ok) throw Error(json.error);
  return json;
}
export default function Expedientes() {
  const [rows, setRows] = useState<Summary[]>([]),
    [admin, setAdmin] = useState(false),
    [detail, setDetail] = useState<Detail>(),
    [tab, setTab] = useState(0),
    [orientation, setOrientation] = useState(""),
    [message, setMessage] = useState("Cargando expedientes…"),
    [size, setSize] = useState(20),
    [busy, setBusy] = useState(false),
    [kind, setKind] = useState<Asset["kind"]>("retrato");
  const [adding, setAdding] = useState(false),
    [archive, setArchive] = useState(false);
  const sequence = useRef(0);
  async function open(
    cat: string,
    version?: number,
    section = 0,
    refresh = false,
  ) {
    setAdding(false);
    const ticket = ++sequence.current;
    setDetail(undefined);
    setMessage("Cargando…");
    try {
      if (refresh) {
        const list = await request("");
        if (ticket !== sequence.current) return;
        setAdmin(list.admin);
        setRows(list.rows);
      }
      const result = await request(
        "?cat=" + cat + (version ? "&version=" + version : ""),
      );
      if (ticket !== sequence.current) return;
      setDetail(result);
      setTab(section);
      setOrientation("");
      setMessage("");
      setKind("retrato");
    } catch (e) {
      if (ticket === sequence.current) setMessage(String(e));
    }
  }
  useEffect(() => {
    let active = true;
    async function initialLoad() {
      try {
        const list = await request("");
        const firstCat = list.rows.find((r: Summary) => !r.archived)?.cat;
        const first = firstCat ? await request("?cat=" + firstCat) : undefined;
        if (!active) return;
        setAdmin(list.admin);
        setRows(list.rows);
        setDetail(first);
        setMessage("");
      } catch (error) {
        if (active) setMessage(String(error));
      }
    }
    void initialLoad();
    return () => {
      active = false;
    };
  }, []);
  const row = detail?.row,
    p = row?.payload;
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!detail || !row || busy) return;
    const form = new FormData(event.currentTarget);
    form.set("latest", String(detail.latest));
    const approve = form.get("action") === "approve";
    if (
      approve &&
      !confirm(
        "¿Autorizar esta revisión para los próximos guiones y producciones?",
      )
    )
      return;
    setBusy(true);
    setMessage(approve ? "Verificando archivos en R2…" : "Guardando borrador…");
    try {
      await request("?cat=" + row.cat + "&version=" + row.revision, {
        method: "POST",
        body: form,
      });
      await open(row.cat, undefined, 6, true);
    } catch (e) {
      setMessage(String(e));
    } finally {
      setBusy(false);
    }
  }
  async function membership(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = new FormData(event.currentTarget),
      action = form.get("action");
    if (action !== "create") {
      if (!row || !detail) return;
      if (
        !confirm(
          (action === "archive" ? "¿Dar de baja a " : "¿Restaurar a ") +
            row.payload.name +
            " (" +
            row.cat +
            ")?",
        )
      )
        return;
      form.set("latest", String(detail.latest));
    }
    setBusy(true);
    try {
      const result = await request(
        action === "create" ? "" : "?cat=" + row!.cat,
        { method: "POST", body: form },
      );
      if (action === "archive") {
        const list = await request("");
        setRows(list.rows);
        setDetail(undefined);
        setMessage("");
        const next = list.rows.find((r: Summary) => !r.archived);
        if (next) await open(next.cat);
      } else {
        setArchive(false);
        await open(
          result.cat || row!.cat,
          undefined,
          action === "create" ? 7 : 0,
          true,
        );
      }
    } catch (e) {
      setMessage(String(e));
    } finally {
      setBusy(false);
    }
  }
  function switchList() {
    const next = rows.find((r) => r.archived !== archive);
    setArchive(!archive);
    setAdding(false);
    setDetail(undefined);
    setMessage("");
    if (next) void open(next.cat);
  }
  const items =
    p?.assets.map((a, i) => ({ ...a, url: detail!.links[i] })) ?? [];
  const portrait = items.find((a) => a.kind === "retrato");
  const audio = items.find((a) => a.kind === "voz");
  const live = rows.find((r) => r.cat === row?.cat)?.revision;
  return (
    <main
      className="mx-auto max-w-7xl space-y-5 p-4 text-slate-900 bg-slate-50 rounded-2xl"
      style={{ fontSize: size, lineHeight: 1.5 }}
    >
      <header className="flex flex-wrap items-center gap-3">
        <h1 className="mr-auto font-bold" style={{ fontSize: "1.45em" }}>
          Expedientes maestros
        </h1>
        <button className={btn} onClick={() => setSize(Math.max(18, size - 2))}>
          A−
        </button>
        <button className={btn} onClick={() => setSize(Math.min(34, size + 2))}>
          A+
        </button>
      </header>
      {admin && (
        <div className="flex flex-wrap gap-3">
          <button
            disabled={busy}
            className={btn + " bg-teal-800 text-white"}
            onClick={() => setAdding(!adding)}
          >
            {adding ? "Cancelar alta" : "+ Nuevo personaje"}
          </button>
          <button disabled={busy} className={btn} onClick={switchList}>
            {archive
              ? "Volver al elenco"
              : "Archivados (" + rows.filter((r) => r.archived).length + ")"}
          </button>
        </div>
      )}
      {adding && (
        <form
          className="space-y-3 rounded-xl bg-white p-5"
          onSubmit={membership}
        >
          <input type="hidden" name="action" value="create" />
          <p>
            Se asignará un código CAT permanente. El personaje empezará como
            borrador.
          </p>
          <label>
            Nombre
            <input required maxLength={120} name="name" className={input} />
          </label>
          <label>
            Función editorial
            <input required maxLength={500} name="role" className={input} />
          </label>
          <button disabled={busy} className={btn}>
            Crear expediente
          </button>
        </form>
      )}
      {!rows.some((r) => r.archived === archive) && !message && (
        <p>
          {archive
            ? "No hay personajes archivados."
            : "No hay personajes disponibles."}
        </p>
      )}
      <div className="grid grid-cols-3 gap-2 lg:grid-cols-9">
        {rows
          .filter((r) => r.archived === archive)
          .map((r) => (
            <button
              key={r.cat}
              disabled={busy}
              aria-pressed={row?.cat === r.cat}
              title={r.name}
              className="rounded-xl bg-white p-1 font-semibold aria-pressed:bg-teal-800 aria-pressed:text-white"
              onClick={() => open(r.cat)}
            >
              {r.src ? (
                <img
                  className="mx-auto h-20 object-contain"
                  alt={r.name}
                  src={r.src}
                />
              ) : (
                <span className="block truncate">{r.name}</span>
              )}
              {r.cat}
            </button>
          ))}
      </div>
      {message && (
        <p role="status" className="bg-amber-100 p-3">
          {message}{" "}
          {!busy && (
            <button className={btn} onClick={() => location.reload()}>
              Recargar
            </button>
          )}
        </p>
      )}
      {row && p && detail && (
        <div key={row.cat + row.revision} className="space-y-4">
          <article className="grid overflow-hidden rounded-2xl bg-white md:grid-cols-[30%_1fr]">
            <a
              href={portrait?.url}
              target="_blank"
              rel="noreferrer"
              className="flex items-end justify-center bg-amber-100"
            >
              {portrait ? (
                <img
                  src={portrait.url}
                  className="max-h-80 object-contain"
                  alt={p.name}
                />
              ) : (
                <span>Sin retrato</span>
              )}
            </a>
            <div className="space-y-3 p-5">
              <b className="text-teal-800">
                {row.cat} · v{row.revision} ·{" "}
                {archive
                  ? "Archivado"
                  : row.approved
                    ? live === row.revision
                      ? "Aprobada y vigente"
                      : "Aprobada histórica"
                    : "Borrador"}{" "}
              </b>
              {!archive && !!live && live !== row.revision && (
                <button
                  className={btn}
                  disabled={busy}
                  onClick={() => open(row.cat, live)}
                >
                  Ver vigente v{live}
                </button>
              )}
              <h2 className="font-bold" style={{ fontSize: "1.6em" }}>
                {p.name}
              </h2>
              <p>{p.role}</p>
              <p>Voz de referencia</p>
              {audio ? (
                <audio
                  controls
                  preload="none"
                  className="w-full"
                  src={audio.url}
                />
              ) : (
                <span>Sin muestra</span>
              )}
            </div>
          </article>
          {p.key.startsWith("cast_") && (
            <p>
              Ficha editorial adicional. La asignación a un segmento de emisión
              y la validación de voz en producción son independientes.
            </p>
          )}
          {admin && row.revision === detail.latest && (
            <details className="rounded-xl bg-white p-4">
              <summary className="cursor-pointer font-semibold text-red-800">
                {archive ? "Restaurar personaje" : "Eliminar del elenco"}
              </summary>
              <form onSubmit={membership} className="space-y-3">
                <input
                  type="hidden"
                  name="action"
                  value={archive ? "restore" : "archive"}
                />
                <p>
                  {archive
                    ? "Recuperará su estado anterior."
                    : "Se archivará sin borrar archivos, versiones ni episodios anteriores."}
                </p>
                {!archive && /^CAT-0[1-8]$/.test(row.cat) && (
                  <p className="bg-amber-100 p-2">
                    Este personaje es obligatorio en el formato actual. La baja
                    detendrá los nuevos guiones automáticos hasta que lo
                    restaures o cambie el reparto.
                  </p>
                )}
                <label>
                  Motivo
                  <input
                    className={input}
                    required
                    maxLength={500}
                    name="reason"
                  />
                </label>
                <button disabled={busy} className={btn}>
                  {archive ? "Restaurar" : "Confirmar baja"}
                </button>
              </form>
            </details>
          )}
          <nav className="flex flex-wrap gap-2">
            {tabs.map((s, i) =>
              i === 7 && (!admin || archive) ? null : (
                <button
                  key={s}
                  disabled={busy}
                  onClick={() => setTab(i)}
                  aria-pressed={tab === i}
                  className={
                    btn + " aria-pressed:bg-teal-800 aria-pressed:text-white"
                  }
                >
                  {s}
                </button>
              ),
            )}
          </nav>
          <section className="space-y-4 rounded-2xl bg-white p-5 wrap-anywhere">
            {tab === 0 && <p className="whitespace-pre-line">{p.bio}</p>}
            {tab === 2 && (
              <>
                <p className="whitespace-pre-line">{p.direction}</p>
                <p>ElevenLabs · {p.voice}</p>
              </>
            )}
            {tab === 3 && (
              <>
                <b>Imagen</b>
                <p>{p.imagePrompt}</p>
                <b>Voz</b>
                <p>{p.voicePrompt}</p>
              </>
            )}
            {[1, 4, 5].includes(tab) && (
              <>
                {tab === 4 && items.some((a) => a.orientation) && (
                  <div className="flex flex-wrap items-center gap-2 my-4">
                    <strong>Locaciones</strong>
                    {["", "horizontal", "vertical"].map((value) => (
                      <button
                        key={value}
                        type="button"
                        className={
                          btn +
                          " aria-pressed:bg-teal-800 aria-pressed:text-white"
                        }
                        aria-pressed={orientation === value}
                        onClick={() => setOrientation(value)}
                      >
                        {value === "vertical"
                          ? "Vertical 9:16"
                          : value
                            ? "Horizontal 16:9"
                            : "Todas"}
                      </button>
                    ))}
                  </div>
                )}
                <div className="grid gap-5 md:grid-cols-2">
                  {items
                    .filter(
                      (a) =>
                        tab !== 4 ||
                        !orientation ||
                        !a.orientation ||
                        a.orientation === orientation,
                    )
                    .filter(
                      (a) =>
                        tab === 5 ||
                        (tab === 1
                          ? ["poses", "expresiones"].includes(a.kind)
                          : ["loop", "set", "referencia"].includes(a.kind) ||
                            a.kind.startsWith("scene")),
                    )
                    .map((a, i) => (
                      <figure key={a.key + i}>
                        <b>
                          {a.variant
                            ? a.variant === "fondo"
                              ? "Fondo"
                              : "Con personaje"
                            : kinds[a.kind]}
                          {a.width && a.height
                            ? ` · ${a.width} × ${a.height} px`
                            : ""}
                          {a.avatar ? " · Avatar" : ""}
                        </b>
                        {a.type.startsWith("image") ? (
                          <a href={a.url} target="_blank" rel="noreferrer">
                            <img
                              loading="lazy"
                              alt={a.label}
                              src={a.url}
                              className="max-h-80 object-contain bg-slate-100"
                            />
                          </a>
                        ) : a.type.startsWith("video") ? (
                          <video controls preload="none" src={a.url} />
                        ) : (
                          <audio controls preload="none" src={a.url} />
                        )}
                        <a
                          className="underline"
                          href={a.url}
                          target="_blank"
                          rel="noreferrer"
                        >
                          {a.label}
                        </a>
                        {tab === 5 && (
                          <details>
                            <summary>SHA-256</summary>
                            {a.sha}
                          </details>
                        )}
                      </figure>
                    ))}
                </div>
                {tab === 4 && !items.some((a) => a.kind === "loop") && (
                  <p>
                    Falta el video en bucle para producción. Las referencias no
                    lo sustituyen.
                  </p>
                )}
                {tab === 5 && <p>{p.origin}</p>}
              </>
            )}
            {tab === 6 && (
              <>
                {detail.history.map((h) => (
                  <div className="border-b py-3" key={h.revision}>
                    <button
                      className={btn}
                      disabled={busy}
                      onClick={() => open(row.cat, h.revision)}
                    >
                      Abrir v{h.revision}
                    </button>{" "}
                    {h.archived
                      ? "Archivado"
                      : h.approved
                        ? "Aprobada"
                        : "Borrador"}{" "}
                    · {new Date(h.created_at).toLocaleString("es-MX")}
                    <p>{h.reason}</p>
                    <small>{h.actor || "Importación inicial"}</small>
                  </div>
                ))}
                {admin &&
                  !archive &&
                  !row.approved &&
                  row.revision === detail.latest && (
                    <form onSubmit={save}>
                      <input type="hidden" name="action" value="approve" />
                      <label>
                        Motivo de autorización
                        <input
                          required
                          name="reason"
                          maxLength={500}
                          className={input}
                        />
                      </label>
                      <button
                        disabled={busy}
                        className={btn + " bg-teal-800 text-white"}
                      >
                        Aprobar versión revisada
                      </button>
                    </form>
                  )}
              </>
            )}
            {tab === 7 && admin && (
              <form onSubmit={save} className="space-y-4">
                <input type="hidden" name="action" value="draft" />
                <p>
                  Crearás un borrador a partir de v{row.revision}. La versión
                  vigente se conserva hasta la aprobación.
                </p>
                {Object.entries(fields).map(([k, label]) => (
                  <label key={k} className="block">
                    {label}
                    <textarea
                      required={
                        !p.key.startsWith("cast_") ||
                        k === "name" ||
                        k === "role"
                      }
                      name={k}
                      rows={["name", "voice"].includes(k) ? 1 : 5}
                      className={input}
                      defaultValue={p[k as keyof typeof fields]}
                    />
                  </label>
                ))}
                <fieldset className="space-y-3">
                  <legend>Archivo opcional · Hasta 32 MB</legend>
                  <select
                    aria-label="Tipo de material"
                    className={input}
                    name="kind"
                    value={kind}
                    onChange={(e) => setKind(e.target.value as Asset["kind"])}
                  >
                    {Object.entries(kinds)
                      .filter(
                        ([k]) => !k.startsWith("scene") || row.cat === "CAT-01",
                      )
                      .map(([k, v]) => (
                        <option key={k} value={k}>
                          {v}
                        </option>
                      ))}
                  </select>
                  <select
                    key={kind}
                    aria-label="Archivo a sustituir"
                    name="replace"
                    className={input}
                  >
                    <option value="">Añadir archivo</option>
                    {items
                      .filter((a) => a.kind === kind)
                      .map((a) => (
                        <option key={a.key} value={a.key}>
                          Sustituir {a.label}
                        </option>
                      ))}
                  </select>
                  <input
                    name="file"
                    type="file"
                    accept=".png,.jpg,.jpeg,.mp3,.mp4"
                    className={input}
                  />
                </fieldset>
                <label>
                  Motivo del cambio
                  <input
                    required
                    maxLength={500}
                    className={input}
                    name="reason"
                  />
                </label>
                <button
                  disabled={busy}
                  className={btn + " bg-teal-800 text-white"}
                >
                  Guardar borrador
                </button>
              </form>
            )}
          </section>
        </div>
      )}
    </main>
  );
}
