import { createClient } from "@supabase/supabase-js";
import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { GetObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { verifyMaster } from "@/lib/master";

type Context = { params: Promise<{ path: string[] }> };
const actions = new Map(
  Object.entries({
    "select-news": "select-news",
    generate: "generate",
    assemble: "assemble",
    regenerate: "regenerate",
    "approvals/final": "final",
    "distribution/prepare": "prepare",
    "distribution/publish": "publish",
    approve: "approve",
    hold: "hold",
    release: "release",
  }),
);
const uuid = /^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i;
async function preview(key: string) {
  const {
    R2_ENDPOINT: endpoint,
    R2_ACCESS_KEY_ID: accessKeyId,
    R2_SECRET_ACCESS_KEY: secretAccessKey,
    R2_BUCKET_NAME: Bucket,
  } = process.env;
  if (
    !endpoint ||
    !accessKeyId ||
    !secretAccessKey ||
    !Bucket ||
    !key?.match(/^(maestros|finales)\//) ||
    key.includes("..")
  )
    return null;
  const client = new S3Client({
    region: "auto",
    endpoint,
    credentials: { accessKeyId, secretAccessKey },
  });
  try {
    return await getSignedUrl(
      client,
      new GetObjectCommand({ Bucket, Key: key }),
      { expiresIn: 600 },
    );
  } finally {
    client.destroy();
  }
}
async function route(req: Request, ctx: Context) {
  const request_id = randomUUID();
  const reply = (body: unknown, status = 200) =>
    Response.json(body, {
      status,
      headers: {
        "Cache-Control": "private, no-store",
        "X-Request-Id": request_id,
      },
    });
  const fail = (code: string, status = 409) =>
    reply({ error: { code, message: code, request_id } }, status);
  try {
    const db = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!,
      { auth: { persistSession: false, autoRefreshToken: false } },
    );
    const { path } = await ctx.params;
    const [resource, id, ...tail] = path;
    const action = tail.join("/");
    const search = new URL(req.url).searchParams;
    const raw = req.method === "POST" ? await req.text() : "{}";
    if (raw.length > 250000) return fail("VALIDATION_ERROR", 413);
    let input;
    try {
      input = JSON.parse(raw);
    } catch {
      return fail("VALIDATION_ERROR", 422);
    }
    if (!input || typeof input !== "object" || Array.isArray(input))
      return fail("VALIDATION_ERROR", 422);
    let actor: string | null = null,
      episodeId = id,
      operation: string | undefined;
    let key = req.headers.get("idempotency-key");
    if (resource === "webhooks") {
      const worker = id === "worker" && !action;
      if (
        req.method !== "POST" ||
        (!worker && (id !== "providers" || !/^\w{1,30}$/.test(action)))
      )
        return fail("NOT_FOUND", 404);
      const secret =
        process.env[
          worker
            ? "F4_WORKER_SECRET"
            : "F4_PROVIDER_" + action.toUpperCase() + "_SECRET"
        ];
      const timestamp = req.headers.get("x-timestamp") || "";
      const signature = req.headers.get("x-signature") || "";
      if (
        !secret ||
        !/^\d{10}$/.test(timestamp) ||
        Math.abs(Date.now() / 1000 - Number(timestamp)) > 300 ||
        !/^\w{64}$/.test(signature)
      )
        return fail("UNAUTHENTICATED", 401);
      const expected = createHmac("sha256", secret)
        .update(timestamp + "." + raw)
        .digest("hex");
      if (
        !/^[a-f0-9]{64}$/.test(signature) ||
        !timingSafeEqual(Buffer.from(expected), Buffer.from(signature))
      )
        return fail("UNAUTHENTICATED", 401);
      operation = worker ? "worker" : "provider";
      if (typeof input.event_id !== "string" || !input.event_id)
        return fail("VALIDATION_ERROR", 422);
      key = [operation, action, input.event_id].join(":");
      episodeId = input.episode_id;
      input = { ...input, raw, provider: action, verified: true, timestamp };
    } else {
      const auth = await createSupabaseServerClient();
      const bearer = req.headers
        .get("authorization")
        ?.match(/^Bearer (.+)$/i)?.[1];
      const {
        data: { user },
      } = await auth.auth.getUser(bearer);
      if (!user) return fail("UNAUTHENTICATED", 401);
      actor = user.id;
      const { data: profile, error } = await db
        .from("profiles")
        .select("role,is_active")
        .eq("id", actor)
        .maybeSingle();
      if (error) return fail("PROFILE_UNAVAILABLE", 503);
      if (profile?.role !== "admin" || !profile.is_active)
        return fail("ADMIN_REQUIRED", 403);
      if (req.method === "GET") {
        if (resource === "episodes" && !id) {
          const date =
            search.get("date") ||
            new Intl.DateTimeFormat("sv-SE", {
              timeZone: "America/Mexico_City",
            }).format();
          if (!/^\d{4}-\d{2}-\d{2}$/.test(date))
            return fail("VALIDATION_ERROR", 422);
          const { data, error } = await db
            .from("episodes")
            .select("id,episode_date,title,status,panel_version,panel_revision")
            .eq("episode_date", date);
          return error
            ? fail("SCHEMA_UNAVAILABLE", 503)
            : reply({ data, date });
        }
        if (resource === "news" && !id) {
          let q = db
            .from("news_items")
            .select("*")
            .order("collected_at", { ascending: false })
            .limit(100);
          for (const field of ["region", "status"])
            if (search.has(field))
              q = q.eq("metadata->>" + field, search.get(field));
          const { data, error } = await q;
          return error ? fail("NEWS_UNAVAILABLE", 503) : reply({ data });
        }
        if (resource === "characters" && !id) {
          const [charsRes, voicesRes] = await Promise.all([
            db.from("characters").select("*").order("created_at", { ascending: true }),
            db.from("voice_catalog").select("*").order("created_at", { ascending: true }),
          ]);
          if (charsRes.error && voicesRes.error)
            return fail("SCHEMA_UNAVAILABLE", 503);
          return reply({
            data: {
              characters: charsRes.data ?? [],
              voices: voicesRes.data ?? [],
            },
          });
        }
        if (resource === "config" && !id) {
          const [adminsRes, ledgerRes] = await Promise.all([
            db
              .from("profiles")
              .select("id,email,full_name,role,is_active,created_at")
              .eq("role", "admin")
              .order("created_at", { ascending: true }),
            db
              .from("cost_ledger")
              .select("provider,model,operation,estimated_cost,currency,created_at")
              .order("created_at", { ascending: false })
              .limit(200),
          ]);
          if (adminsRes.error) return fail("PROFILE_UNAVAILABLE", 503);
          return reply({
            data: {
              admins: adminsRes.data ?? [],
              ledger: ledgerRes.data ?? [],
            },
          });
        }
        if (
          resource !== "episodes" ||
          !uuid.test(id) ||
          !["", "jobs", "qa", "distribution"].includes(action)
        )
          return fail("NOT_FOUND", 404);
        const { data, error } = await db.rpc("panel_snapshot", { p_id: id });
        if (error) return fail("SCHEMA_UNAVAILABLE", 503);
        if (!data) return fail("NOT_FOUND", 404);
        if (action)
          return reply({ data: data[action] ?? (action === "qa" ? null : []) });
        const [previewUrl, assetsRes] = await Promise.all([
          data.master ? preview(data.master.storage_key) : Promise.resolve(null),
          db
            .from("media_assets")
            .select("id,asset_type,storage_key,sha256,duration_seconds,metadata,created_at")
            .eq("episode_id", id)
            .order("created_at", { ascending: false }),
        ]);
        data.preview = previewUrl;
        data.assets = assetsRes.data ?? [];
        return reply({ data });
      }
      if (!uuid.test(id)) return fail("NOT_FOUND", 404);
      if (resource === "episodes") operation = actions.get(action);
      if (
        (resource === "news" && ["approve", "verify"].includes(action)) ||
        (resource === "jobs" && action === "retry")
      ) {
        const news = resource === "news";
        const { data } = await db
          .from(news ? "news_items" : "panel_requests")
          .select("episode_id")
          .eq("id", id)
          .maybeSingle();
        if (!data) return fail("NOT_FOUND", 404);
        episodeId = data.episode_id;
        operation = action === "approve" ? "approve-news" : action;
        input[news ? "news_id" : "job_id"] = id;
        if (
          operation === "verify" &&
          (!Array.isArray(input.independent_sources) ||
            !input.independent_sources.every(
              (s: unknown) => typeof s === "string" && /^https?:\/\//.test(s),
            ))
        )
          return fail("VALIDATION_ERROR", 422);
      }
      if (!operation) return fail("NOT_FOUND", 404);
      // The current dispatcher consumes queued jobs immediately.
      if (operation === "publish" && input.scheduled_for != null)
        return fail("SCHEDULING_UNAVAILABLE", 422);
      if (
        !key &&
        [
          "retry",
          "generate",
          "assemble",
          "publish",
          "regenerate",
          "prepare",
        ].includes(operation)
      )
        return fail("IDEMPOTENCY_KEY_REQUIRED", 422);
      key = actor + ":" + (key || request_id);
      if (["approve", "final", "publish"].includes(operation)) {
        const { data } = await db.rpc("panel_snapshot", { p_id: episodeId });
        if (!data) return fail("NOT_FOUND", 404);
        if (data.episode.panel_version !== input.version_id)
          return fail("VERSION_NOT_CURRENT");
        if (operation === "publish" && !data.signature)
          return fail("PUBLISH_BLOCKED");
        if (
          !data.master ||
          !data.qa?.passed ||
          data.qa.blocking_failures?.length
        )
          return fail("QA_BLOCKED");
        if (
          operation === "final" &&
          (!input.confirm || !Array.isArray(input.scope) || !input.scope.length)
        )
          return fail("VALIDATION_ERROR", 422);
        if (operation === "final" && input.sha256 !== data.master.sha256)
          return fail("APPROVAL_HASH_MISMATCH");
        if (input.render_id && input.render_id !== data.render.id)
          return fail("VERSION_NOT_CURRENT");
        if (
          operation !== "approve" &&
          !(await verifyMaster(data.master.storage_key, data.master.sha256))
        )
          return fail("APPROVAL_HASH_MISMATCH");
        Object.assign(input, {
          storage_key: data.master.storage_key,
          render_id: data.render.id,
          sha256: data.master.sha256,
        });
      }
    }
    if (!uuid.test(episodeId) || !uuid.test(input.version_id))
      return fail("VERSION_NOT_CURRENT");
    const { data, error } = await db.rpc("panel_action", {
      p_episode: episodeId,
      p_actor: actor,
      p_operation: operation,
      p_body: input,
      p_key: key,
    });
    if (error) {
      const code =
        error.code === "23505"
          ? "IDEMPOTENCY_CONFLICT"
          : /^[A-Z_]+$/.test(error.message)
            ? error.message
            : "ACTION_FAILED";
      console.error({ request_id, operation, code, sqlstate: error.code });
      return fail(code, code === "ADMIN_REQUIRED" ? 403 : 409);
    }
    return reply(
      data,
      operation === "final" ? 201 : data.status === "queued" ? 202 : 200,
    );
  } catch {
    console.error({ request_id, reason: "provider_unavailable" });
    return fail("PROVIDER_UNAVAILABLE", 503);
  }
}
export { route as GET, route as POST };
