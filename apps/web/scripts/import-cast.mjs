// Run from repository root with node --env-file=.env.local apps/web/scripts/import-cast.mjs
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
  endpoint: env.R2_ENDPOINT,
  credentials: {
    accessKeyId: env.R2_ACCESS_KEY_ID,
    secretAccessKey: env.R2_SECRET_ACCESS_KEY,
  },
});
const read = (p) => readFileSync("maestros-elenco/" + p),
  json = (p) => JSON.parse(read(p)),
  hash = (b) => createHash("sha256").update(b).digest("hex");
const approval = json("aprobacion-fichas-01.json");
if (hash(read("propuesta-elenco.html")) !== approval.maqueta_sha256)
  throw Error("Maqueta modificada");
const keys = [
  "anchor_01",
  "reporter_01",
  "analyst_01",
  "comic_01",
  "guest_01",
  "narrator_01",
  "anchor_02",
  "reporter_02",
  "meteorology_01",
];
const plain = (s) =>
  s
    .replace(/<\/p>/g, "\n")
    .replace(/<[^>]*>/g, "")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n))
    .replaceAll("&quot;", '"')
    .replaceAll("&amp;", "&")
    .trim();
const rows = [];
for (const f of approval.fichas) {
  const cat = f.id,
    d = json(cat + "/expediente.json"),
    p = f.datos,
    assets = [];
  for (const a of d.archivos) {
    const ok = f.archivos.some(
      (b) => b.ruta === a.ruta && b.sha256 === a.sha256,
    );
    if (
      !ok &&
      !a.ruta.endsWith(".mp4") &&
      a.ruta !== d.avatar_transparente.ruta
    )
      continue;
    const Body = read(a.ruta),
      sha = hash(Body);
    if (sha !== a.sha256) throw Error(a.ruta);
    const ext = a.ruta.split(".").pop(),
      type = {
        png: "image/png",
        jpeg: "image/jpeg",
        jpg: "image/jpeg",
        mp3: "audio/mpeg",
        mp4: "video/mp4",
      }[ext];
    const Key = "maestros/elenco/" + cat + "/" + sha + "." + ext,
      ref = { Bucket: env.R2_BUCKET_NAME, Key };
    try {
      await r2.send(
        new PutObjectCommand({
          ...ref,
          Body,
          ContentType: type,
          IfNoneMatch: "*",
        }),
      );
    } catch (e) {
      if (e.$metadata?.httpStatusCode !== 412) throw e;
    }
    const remote = await r2.send(new GetObjectCommand(ref));
    if (hash(await remote.Body.transformToByteArray()) !== sha)
      throw Error(Key);
    assets.push({
      key: Key,
      sha,
      type,
      label: a.original.split("/").pop(),
      kind: ok ? a.tipo : "referencia",
      avatar: a.ruta === d.avatar_transparente.ruta,
    });
  }
  if (
    assets.filter((a) => a.kind !== "referencia").length !== f.archivos.length
  )
    throw Error(cat);
  rows.push({
    cat,
    revision: 1,
    approved: true,
    reason: "Aprobación de Héctor · " + approval.maqueta_sha256,
    payload: {
      key: keys[Number(cat.slice(-1)) - 1],
      name: p.nombre,
      role: p.funcion_vigente,
      bio: plain(p.bio),
      direction: plain(p.direccion),
      voice: p.voz_id_documentado,
      imagePrompt: p.prompts.imagen,
      voicePrompt: p.prompts.voz,
      origin: d.procedencia,
      assets,
    },
  });
  console.log(cat, assets.length);
}
const { error } = await db
  .from("cast_revisions")
  .upsert(rows, { onConflict: "cat,revision", ignoreDuplicates: true });
if (error) throw Error(error.message);
console.log("Importación completa");
