import { createClient } from "@supabase/supabase-js";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { createHash } from "node:crypto";
import {
  S3Client,
  GetObjectCommand,
  PutObjectCommand,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import {
  fields,
  kinds,
  nextSheet,
  type Asset,
  type Revision,
} from "@/lib/cast";
const env = process.env;
const hash = (b: Uint8Array) => createHash("sha256").update(b).digest("hex");
const fail = (error: string, status = 400) =>
  Response.json({ error }, { status });
async function handle(req: Request) {
  const auth = await createSupabaseServerClient();
  const {
    data: { user },
  } = await auth.auth.getUser();
  if (!user) return fail("Inicia sesión", 401);
  const db = createClient(
    env.NEXT_PUBLIC_SUPABASE_URL!,
    env.SUPABASE_SERVICE_ROLE_KEY!,
  );
  const { data: profile } = await db
    .from("profiles")
    .select("role,is_active")
    .eq("id", user.id)
    .single();
  if (!profile?.is_active) return fail("Sin acceso", 403);
  const admin = profile.role === "admin";
  if (req.method === "POST" && !admin) return fail("Sin acceso", 403);
  const url = new URL(req.url),
    cat = url.searchParams.get("cat");
  if (cat && !/^CAT-(0[1-9]|[1-9][0-9]{1,8})$/.test(cat))
    return fail("Identificador inválido");
  const r2 = new S3Client({
    region: "auto",
    endpoint: env.R2_ENDPOINT,
    credentials: {
      accessKeyId: env.R2_ACCESS_KEY_ID!,
      secretAccessKey: env.R2_SECRET_ACCESS_KEY!,
    },
  });
  const ref = (a: Asset) => ({ Bucket: env.R2_BUCKET_NAME!, Key: a.key });
  async function verify(a: Asset) {
    const obj = await r2.send(new GetObjectCommand(ref(a)));
    if (!obj.Body || hash(await obj.Body.transformToByteArray()) !== a.sha)
      throw Error("Integridad");
  }
  if (req.method === "GET" && !cat) {
    const { data, error } = await db.from("cast_directory").select("*");
    if (error) throw error;
    const rows = await Promise.all(
      data
        .filter((d) => admin || (!d.archived && d.live_revision))
        .sort((a, b) => a.cat.localeCompare(b.cat, "en", { numeric: true }))
        .map(async (d) => {
          const p =
            admin && "latest_payload" in d ? d.latest_payload : d.live_payload;
          const a =
            (p.assets as Asset[]).find((x) => x.avatar) ??
            (p.assets as Asset[]).find((x) => x.kind === "retrato");
          return {
            cat: d.cat,
            name: p.name,
            revision: d.live_revision,
            archived: d.archived,
            src: a
              ? await getSignedUrl(r2, new GetObjectCommand(ref(a)), {
                  expiresIn: 3600,
                })
              : null,
          };
        }),
    );
    return Response.json(
      { rows, admin },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  }
  if (req.method === "POST" && !cat) {
    if (!admin || req.headers.get("origin") !== url.origin)
      return fail("Sin acceso", 403);
    const form = await req.formData(),
      name = String(form.get("name") || "").trim(),
      role = String(form.get("role") || "").trim();
    if (
      form.get("action") !== "create" ||
      !name ||
      !role ||
      name.length > 120 ||
      role.length > 500
    )
      return fail("Revisa nombre y función");
    const { data, error } = await db.rpc("new_cast_member", {
      member_name: name,
      member_role: role,
      author: user.id,
    });
    return error
      ? fail("No se pudo crear el expediente", 409)
      : Response.json({ cat: data }, { status: 201 });
  }
  if (!cat) return fail("Falta personaje");
  if (!admin) {
    const { data } = await db
      .from("cast_directory")
      .select("archived")
      .eq("cat", cat)
      .single();
    if (!data || data.archived) return fail("Personaje no disponible", 404);
  }
  function query() {
    const q = db
      .from("cast_revisions")
      .select("*")
      .eq("cat", cat)
      .order("revision", { ascending: false });
    return admin ? q : q.eq("approved", true).eq("archived", false);
  }
  const { data, error } = await query().limit(1).single();
  if (error) return fail("Expediente no disponible", 503);
  const latest = data as Revision;
  const number = Number(url.searchParams.get("version") || latest.revision);
  const row: Revision =
    number === latest.revision
      ? latest
      : (await query().eq("revision", number).single()).data;
  if (!row) return fail("Versión no disponible", 404);
  if (req.method === "GET") {
    let q = db
      .from("cast_revisions")
      .select("revision,archived,approved,created_at,reason,actor")
      .eq("cat", cat)
      .order("revision", { ascending: false });
    if (!admin) q = q.eq("approved", true).eq("archived", false);
    const history = await q;
    if (history.error) throw history.error;
    const links = await Promise.all(
      row.payload.assets.map((a) =>
        getSignedUrl(r2, new GetObjectCommand(ref(a)), { expiresIn: 3600 }),
      ),
    );
    return Response.json(
      { row, links, history: history.data, latest: latest.revision },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  }
  if (!admin || req.headers.get("origin") !== url.origin)
    return fail("Se requiere administrador activo y origen válido", 403);
  const form = await req.formData();
  if (Number(form.get("latest")) !== latest.revision)
    return fail("Hay otra revisión. Recarga antes de continuar.", 409);
  const action = form.get("action"),
    reason = String(form.get("reason") || "").trim();
  if (!reason || reason.length > 500) return fail("Indica el motivo");
  if (action === "archive" || action === "restore") {
    if (
      number !== latest.revision ||
      Boolean(latest.archived) === (action === "archive")
    )
      return fail("Estado incompatible", 409);
    const { error } = await db
      .from("cast_revisions")
      .insert({
        cat,
        revision: number + 1,
        actor: user.id,
        approved: latest.approved,
        archived: action === "archive",
        reason: (action === "archive" ? "Baja · " : "Restauración · ") + reason,
        payload: latest.payload,
      });
    return error
      ? fail("Recarga el expediente", 409)
      : Response.json({ ok: true });
  }
  if (latest.archived)
    return fail("Restaura el personaje antes de editar", 409);
  let payload = row.payload;
  if (action === "draft") {
    let asset: Asset | undefined;
    const file = form.get("file");
    let bytes: Buffer | undefined;
    if (file instanceof File && file.size) {
      const kind = String(form.get("kind")) as Asset["kind"];
      if (!Object.hasOwn(kinds, kind) || file.size > 32 * 1024 * 1024)
        return fail("Tipo o tamaño inválido");
      bytes = Buffer.from(await file.arrayBuffer());
      const ext =
        bytes.subarray(0, 8).toString("hex") === "89504e470d0a1a0a"
          ? "png"
          : bytes.subarray(0, 3).toString("hex") === "ffd8ff"
            ? "jpeg"
            : bytes.toString("ascii", 4, 8) === "ftyp"
              ? "mp4"
              : bytes.toString("ascii", 0, 3) === "ID3" ||
                  (bytes[0] === 255 && (bytes[1] & 224) === 224)
                ? "mp3"
                : null;
      if (
        !ext ||
        !(kind === "voz"
          ? ext === "mp3"
          : kind === "loop"
            ? ext === "mp4"
            : kind === "referencia" || ["png", "jpeg"].includes(ext))
      )
        return fail("Formato incompatible con la categoría");
      if (kind.startsWith("scene") && (cat !== "CAT-01" || ext !== "png"))
        return fail("Se requiere un escenario PNG en CAT-01");
      const sha = hash(bytes);
      asset = {
        kind,
        label: file.name.slice(0, 150),
        sha,
        key: "maestros/elenco/" + cat + "/" + sha + "." + ext,
        type:
          ext === "mp4"
            ? "video/mp4"
            : ext === "mp3"
              ? "audio/mpeg"
              : "image/" + ext,
      };
    }
    try {
      payload = nextSheet(payload, form, asset);
    } catch {
      return fail(
        "Revisa los campos y selecciona el archivo que vas a sustituir.",
      );
    }
    if (asset && bytes) {
      try {
        await r2.send(
          new PutObjectCommand({
            ...ref(asset),
            Body: bytes,
            ContentType: asset.type,
            IfNoneMatch: "*",
          }),
        );
      } catch (e) {
        if (
          (e as { $metadata?: { httpStatusCode?: number } }).$metadata
            ?.httpStatusCode !== 412
        )
          throw e;
      }
      await verify(asset);
    }
  } else if (action === "approve") {
    if (row.approved || number !== latest.revision)
      return fail("Solo puedes aprobar el último borrador");
    if (payload.key.startsWith("cast_")) {
      if (
        !["retrato", "voz", "poses", "expresiones"].every((k) =>
          payload.assets.some((a) => a.kind === k),
        ) ||
        !Object.keys(fields).every((k) =>
          payload[k as keyof typeof fields]?.trim(),
        )
      )
        return fail(
          "Completa la ficha, el retrato, la muestra de voz, las poses y las expresiones antes de aprobar",
        );
    } else {
      const { data: voice } = await db
        .from("voice_catalog")
        .select("voice_id,validated_at,is_active,d07_approved")
        .eq("character_key", payload.key)
        .single();
      if (
        !voice?.validated_at ||
        !voice.is_active ||
        voice.voice_id !== payload.voice ||
        (cat === "CAT-09" && !voice.d07_approved)
      )
        return fail("Valida la voz en el catálogo antes de aprobar");
    }
    for (const a of payload.assets) await verify(a);
  } else return fail("Acción inválida");
  const result = await db.from("cast_revisions").insert({
    cat,
    revision: latest.revision + 1,
    actor: user.id,
    reason,
    approved: action === "approve",
    payload,
  });
  if (result.error)
    return fail(
      "No se guardó. Recarga para comprobar la versión vigente.",
      409,
    );
  return Response.json({ ok: true });
}
async function route(req: Request) {
  try {
    return await handle(req);
  } catch {
    return fail(
      "No se pudo verificar Supabase o R2. No se confirmó el cambio.",
      503,
    );
  }
}
export { route as GET, route as POST };
