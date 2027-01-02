// Run from repository root with node --env-file=.env.local apps/web/scripts/import-locations.mjs --apply (omit --apply to verify only)
import { createClient } from "@supabase/supabase-js";
import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
} from "@aws-sdk/client-s3";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
const env = process.env,
  db = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY);
const r2 = new S3Client({
  region: "auto",
  requestHandler: { socketTimeout: 15000, throwOnRequestTimeout: true },
  endpoint: env.R2_ENDPOINT,
  credentials: {
    accessKeyId: env.R2_ACCESS_KEY_ID,
    secretAccessKey: env.R2_SECRET_ACCESS_KEY,
  },
});
const read = (p) => readFileSync("maestros-elenco/" + p),
  json = (p) => JSON.parse(read(p)),
  hash = (b) => createHash("sha256").update(b).digest("hex");
const manifest = "aprobacion-locaciones-01.json",
  approval = json(manifest);
const reason =
  "Importaci\u00f3n de locaciones aprobadas por " +
  approval.por +
  " / " +
  hash(read(manifest));
if (
  hash(read(approval.fichas)) !== approval.sha256 ||
  approval.por !== "H\u00e9ctor"
)
  throw Error("Registro de fichas");
const { data: admin, error } = await db
  .from("profiles")
  .select("id")
  .eq("role", "admin")
  .eq("is_active", true)
  .eq("full_name", "Hector Lomelin")
  .single();
if (error) throw error;
const rows = [],
  jobs = [];
async function verify(a) {
  for (let n = 0; n < 4; n++) {
    try {
      await check(a);
      console.log(a.key.split("/")[2], a.label);
      return;
    } catch (err) {
      if (n === 3) throw err;
      console.warn("Retry", a.label);
    }
  }
}
async function check(a) {
  const result = await r2.send(
    new GetObjectCommand({ Bucket: env.R2_BUCKET_NAME, Key: a.key }),
    { abortSignal: AbortSignal.timeout(25000) },
  );
  if (hash(await result.Body.transformToByteArray()) !== a.sha)
    throw Error(a.key);
}
async function live() {
  const { data, error } = await db
    .from("cast_directory")
    .select("cat,revision,live_revision,live_payload,archived");
  if (error) throw error;
  return data;
}
const current = await live();
if (
  approval.locaciones
    .map((x) => x.id)
    .sort()
    .join() !== "CAT-02,CAT-03,CAT-04,CAT-05,CAT-06,CAT-07,CAT-08,CAT-09"
)
  throw Error("Elenco");
for (const { id: cat, carpeta, assets } of approval.locaciones) {
  const d = json(cat + "/expediente.json"),
    v = d.avances.at(-1),
    r = current.find((x) => x.cat === cat);
  if (
    !r ||
    r.revision !== r.live_revision ||
    r.archived ||
    v.estado !== "Aprobada" ||
    v.carpeta !== carpeta ||
    JSON.stringify(v.assets) !== JSON.stringify(assets) ||
    assets.length !== 4
  )
    throw Error(cat);
  const payload = r.live_payload,
    slots = new Set();
  for (const x of assets) {
    const orientation =
      x.width === 2688 && x.height === 1512
        ? "horizontal"
        : x.width === 1512 && x.height === 2688
          ? "vertical"
          : null;
    const variant = x.label.startsWith("Fondo sin personaje")
      ? "fondo"
      : "composicion";
    const Body = read(cat + "/" + carpeta + x.name);
    if (
      !orientation ||
      !x.label.endsWith(orientation) ||
      hash(Body) !== x.sha256 ||
      x.format !== "jpeg"
    )
      throw Error(x.name);
    slots.add(orientation + variant);
    const a = {
      kind: "set",
      key: "maestros/elenco/" + cat + "/" + x.sha256 + ".jpeg",
      sha: x.sha256,
      type: "image/jpeg",
      label: x.label,
      orientation,
      variant,
      width: x.width,
      height: x.height,
    };
    if (r.live_revision === 1) payload.assets.push(a);
    else if (
      !payload.assets.some(
        (y) =>
          y.sha === a.sha &&
          y.variant === variant &&
          y.orientation === orientation,
      )
    )
      throw Error("Revisar " + cat);
    jobs.push({ a, Body });
  }
  if (slots.size !== 4) throw Error(cat);
  if (r.live_revision === 1)
    rows.push({
      cat,
      payload,
      approved: true,
      revision: 2,
      actor: admin.id,
      reason,
    });
}
async function pool(list, fn) {
  const queue = [...list];
  await Promise.all(
    Array.from({ length: 5 }, async () => {
      while (queue.length) await fn(queue.shift());
    }),
  );
}
await pool(jobs, async ({ a, Body }) => {
  if (
    process.argv.includes("--apply") &&
    !process.argv.includes("--resume") &&
    rows.length
  ) {
    try {
      await r2.send(
        new PutObjectCommand({
          Bucket: env.R2_BUCKET_NAME,
          Key: a.key,
          Body,
          ContentType: a.type,
          IfNoneMatch: "*",
        }),
      );
    } catch (e) {
      if (e.$metadata?.httpStatusCode !== 412) throw e;
    }
  }
  await verify(a);
});
console.log("R2", jobs.length);
await pool(
  current.flatMap((r) =>
    r.live_payload.assets.filter((a) => ["voz", "retrato"].includes(a.kind)),
  ),
  verify,
);
console.log("Voces y retratos verificados");
if (rows.length && process.argv.includes("--apply")) {
  const { error } = await db.from("cast_revisions").insert(rows);
  if (error) throw error;
}
for (const r of await live()) {
  const assets = r.live_payload.assets;
  const expected = approval.locaciones.find((x) => x.id === r.cat);
  if (
    expected &&
    !expected.assets.every((x) =>
      assets.some(
        (y) => y.kind === "set" && y.sha === x.sha256 && y.label === x.label,
      ),
    )
  )
    throw Error(r.cat);
  console.log(
    r.cat,
    r.live_revision,
    assets.filter((a) => a.variant).length,
    assets.filter((a) => a.kind === "voz").length,
  );
}
