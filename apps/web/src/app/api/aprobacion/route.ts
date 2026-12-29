import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { verifyMaster } from "@/lib/master";
import type { AprobacionMutationPayload } from "@/lib/supabase/aprobacion";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const FRIENDLY_RPC_ERRORS: Record<string, string> = {
  VERSION_NOT_CURRENT:
    "La versión del episodio cambió. Actualiza el expediente antes de firmar.",
  QA_BLOCKED:
    "El episodio tiene bloqueos de QA o una retención editorial activa.",
  APPROVAL_HASH_MISMATCH:
    "El hash SHA-256 no coincide con el maestro vigente.",
  ALREADY_SIGNED: "Esta versión ya cuenta con una firma criptográfica vigente.",
  ADMIN_REQUIRED: "Se requiere un administrador activo.",
  ALREADY_PUBLISHED: "El episodio ya fue publicado.",
  DISTRIBUTION_ACTIVE:
    "No se puede retener mientras exista una distribución activa.",
  REASON_REQUIRED: "Debes proporcionar un motivo obligatorio.",
  INVALID_STATUS: "El estado actual del episodio no permite esta operación.",
};

function createServiceClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) {
    throw new Error("Faltan variables de servidor de Supabase.");
  }
  return createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

function mapRpcError(rawMessage: string): string {
  for (const [code, msg] of Object.entries(FRIENDLY_RPC_ERRORS)) {
    if (rawMessage.includes(code)) return msg;
  }
  return rawMessage || "No se pudo completar la operación en Supabase.";
}

export async function POST(request: Request) {
  const requestId = randomUUID();

  try {
    const authClient = await createSupabaseServerClient();
    const {
      data: { user },
      error: authError,
    } = await authClient.auth.getUser();

    if (authError || !user) {
      return NextResponse.json(
        { error: "Sesión no autenticada." },
        { status: 401 },
      );
    }

    const db = createServiceClient();

    const { data: profile, error: profileError } = await db
      .from("profiles")
      .select("role, is_active")
      .eq("id", user.id)
      .maybeSingle();

    if (profileError) {
      return NextResponse.json(
        { error: "No se pudo verificar el perfil del administrador." },
        { status: 503 },
      );
    }

    if (!profile?.is_active || profile.role !== "admin") {
      return NextResponse.json(
        {
          error:
            "Se requiere un administrador activo para firmar o retener episodios.",
        },
        { status: 403 },
      );
    }

    const payload = (await request.json()) as Partial<AprobacionMutationPayload>;

    if (
      !payload.action ||
      !payload.episodeId ||
      !UUID_REGEX.test(payload.episodeId) ||
      !payload.versionId ||
      !UUID_REGEX.test(payload.versionId)
    ) {
      return NextResponse.json(
        { error: "Solicitud inválida: faltan identificadores del episodio." },
        { status: 400 },
      );
    }

    // -----------------------------------------------------------------------
    // Action: release_hold
    // -----------------------------------------------------------------------
    if (payload.action === "release_hold") {
      const reason = payload.reason?.trim() || "";
      if (!reason) {
        return NextResponse.json(
          { error: "Indica el motivo de liberación de la retención editorial." },
          { status: 422 },
        );
      }

      const { error: rpcErr } = await db.rpc("panel_action", {
        p_episode: payload.episodeId,
        p_actor: user.id,
        p_operation: "release",
        p_body: {
          version_id: payload.versionId,
          reason,
        },
        p_key: `${user.id}:aprobacion:release:${requestId}`,
      });

      if (rpcErr) {
        return NextResponse.json(
          { error: mapRpcError(rpcErr.message) },
          { status: 409 },
        );
      }

      return NextResponse.json({
        ok: true,
        message:
          "Retención editorial levantada. El episodio quedó listo para firma final.",
      });
    }

    // -----------------------------------------------------------------------
    // Action: hold_episode (Retener / Devolver a Estudio)
    // -----------------------------------------------------------------------
    if (payload.action === "hold_episode") {
      const reason = payload.reason?.trim() || "";
      if (!reason) {
        return NextResponse.json(
          { error: "Debes indicar un motivo obligatorio para retener el episodio." },
          { status: 422 },
        );
      }

      const { error: rpcErr } = await db.rpc("panel_action", {
        p_episode: payload.episodeId,
        p_actor: user.id,
        p_operation: "hold",
        p_body: {
          version_id: payload.versionId,
          reason,
        },
        p_key: `${user.id}:aprobacion:hold:${requestId}`,
      });

      if (rpcErr) {
        return NextResponse.json(
          { error: mapRpcError(rpcErr.message) },
          { status: 409 },
        );
      }

      return NextResponse.json({
        ok: true,
        message:
          "Episodio retenido editorialmente. Cualquier firma previa quedó revocada.",
      });
    }

    // -----------------------------------------------------------------------
    // Action: sign_final (Approve + Cryptographic SHA-256 Signature)
    // -----------------------------------------------------------------------
    if (payload.action === "sign_final") {
      if (
        !payload.confirm ||
        !Array.isArray(payload.scope) ||
        payload.scope.length === 0
      ) {
        return NextResponse.json(
          {
            error:
              "Debes confirmar conformidad editorial y seleccionar al menos un canal de publicación.",
          },
          { status: 422 },
        );
      }

      // Fetch authoritative panel_snapshot for exact render_id, storage_key and sha256
      const { data: snap, error: snapErr } = await db.rpc("panel_snapshot", {
        p_id: payload.episodeId,
      });

      if (snapErr || !snap) {
        return NextResponse.json(
          { error: "No se pudo cargar el expediente vigente del episodio." },
          { status: 503 },
        );
      }

      if (snap.episode?.panel_version !== payload.versionId) {
        return NextResponse.json(
          { error: FRIENDLY_RPC_ERRORS.VERSION_NOT_CURRENT },
          { status: 409 },
        );
      }

      if (
        !snap.master ||
        !snap.render?.id ||
        !snap.qa?.passed ||
        (Array.isArray(snap.qa.blocking_failures) &&
          snap.qa.blocking_failures.length > 0)
      ) {
        return NextResponse.json(
          { error: FRIENDLY_RPC_ERRORS.QA_BLOCKED },
          { status: 409 },
        );
      }

      if (
        String(snap.master.sha256).toLowerCase() !==
        String(payload.sha256 ?? "").toLowerCase()
      ) {
        return NextResponse.json(
          { error: FRIENDLY_RPC_ERRORS.APPROVAL_HASH_MISMATCH },
          { status: 409 },
        );
      }

      // Verify R2 artifact digest when R2 env vars are configured
      const hasR2 = Boolean(
        process.env.R2_ENDPOINT &&
          process.env.R2_ACCESS_KEY_ID &&
          process.env.R2_SECRET_ACCESS_KEY &&
          process.env.R2_BUCKET_NAME,
      );
      if (hasR2) {
        const verified = await verifyMaster(
          snap.master.storage_key,
          snap.master.sha256,
        );
        if (!verified) {
          return NextResponse.json(
            { error: FRIENDLY_RPC_ERRORS.APPROVAL_HASH_MISMATCH },
            { status: 409 },
          );
        }
      }

      const commonBody = {
        version_id: payload.versionId,
        render_id: snap.render.id,
        storage_key: snap.master.storage_key,
        sha256: snap.master.sha256,
        reason: payload.notes?.trim() || "Aprobación y firma final editorial",
      };

      // Step 1: Approve episode first if not yet in 'approved' state
      if (
        snap.episode.status === "qa_passed" ||
        snap.episode.status === "pending_approval"
      ) {
        const { error: approveErr } = await db.rpc("panel_action", {
          p_episode: payload.episodeId,
          p_actor: user.id,
          p_operation: "approve",
          p_body: commonBody,
          p_key: `${user.id}:aprobacion:approve:${requestId}`,
        });

        if (approveErr) {
          return NextResponse.json(
            { error: mapRpcError(approveErr.message) },
            { status: 409 },
          );
        }
      }

      // Step 2: Emit immutable SHA-256 signature via panel_action('final')
      const { error: finalErr } = await db.rpc("panel_action", {
        p_episode: payload.episodeId,
        p_actor: user.id,
        p_operation: "final",
        p_body: {
          ...commonBody,
          confirm: true,
          scope: payload.scope,
        },
        p_key: `${user.id}:aprobacion:final:${requestId}`,
      });

      if (finalErr) {
        return NextResponse.json(
          { error: mapRpcError(finalErr.message) },
          { status: 409 },
        );
      }

      return NextResponse.json(
        {
          ok: true,
          message:
            "Firma criptográfica SHA-256 registrada. Episodio aprobado para publicación.",
        },
        { status: 201 },
      );
    }

    return NextResponse.json(
      { error: "Acción de aprobación no soportada." },
      { status: 400 },
    );
  } catch (err) {
    console.error("[/api/aprobacion]", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Error interno al procesar la aprobación.",
      },
      { status: 500 },
    );
  }
}
