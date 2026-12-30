import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import type { ConfiguracionMutationPayload } from "@/lib/supabase/configuracion";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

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

    const { data: profile } = await db
      .from("profiles")
      .select("role, is_active")
      .eq("id", user.id)
      .maybeSingle();

    if (!profile?.is_active || profile.role !== "admin") {
      return NextResponse.json(
        { error: "Se requiere un administrador activo." },
        { status: 403 },
      );
    }

    const payload = (await request.json()) as Partial<ConfiguracionMutationPayload>;

    if (payload.action === "save_settings" && payload.settings) {
      const s = payload.settings;
      const dailyBudgetUsd = Math.max(1, Number(s.dailyBudgetUsd) || 15);
      const overBudgetAlertPercent = Math.max(
        10,
        Math.min(100, Number(s.overBudgetAlertPercent) || 85),
      );
      const maxRetriesPerCapsule = Math.max(
        1,
        Math.min(10, Math.round(Number(s.maxRetriesPerCapsule) || 3)),
      );

      const { error: insErr } = await db.from("audit_logs").insert({
        request_id: requestId,
        actor_id: user.id,
        action: "update_system_config",
        entity_type: "system_config",
        entity_id: "studio_settings",
        metadata: {
          dailyBudgetUsd,
          overBudgetAlertPercent,
          maxRetriesPerCapsule,
          schedule: s.schedule,
          notifications: s.notifications,
        },
      });

      if (insErr) {
        return NextResponse.json(
          { error: `No se pudo guardar la configuración: ${insErr.message}` },
          { status: 500 },
        );
      }

      return NextResponse.json({
        ok: true,
        message: "Parámetros operativos guardados y auditados en Supabase.",
      });
    }

    if (payload.action === "toggle_admin_active") {
      if (!payload.adminId || !UUID_REGEX.test(payload.adminId)) {
        return NextResponse.json(
          { error: "ID de administrador inválido." },
          { status: 400 },
        );
      }

      if (payload.adminId === user.id && !payload.isActive) {
        return NextResponse.json(
          { error: "No puedes desactivar tu propia cuenta de administrador." },
          { status: 422 },
        );
      }

      const { error: updErr } = await db
        .from("profiles")
        .update({
          is_active: Boolean(payload.isActive),
          updated_at: new Date().toISOString(),
        })
        .eq("id", payload.adminId);

      if (updErr) {
        return NextResponse.json(
          { error: `No se pudo actualizar el administrador: ${updErr.message}` },
          { status: 500 },
        );
      }

      await db.from("audit_logs").insert({
        request_id: requestId,
        actor_id: user.id,
        action: "toggle_admin_active",
        entity_type: "profile",
        entity_id: payload.adminId,
        metadata: { is_active: Boolean(payload.isActive) },
      });

      return NextResponse.json({
        ok: true,
        message: payload.isActive
          ? "Administrador reactivado."
          : "Administrador desactivado.",
      });
    }

    return NextResponse.json(
      { error: "Acción de configuración no soportada." },
      { status: 400 },
    );
  } catch (err) {
    console.error("[/api/configuracion]", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Error interno al guardar la configuración.",
      },
      { status: 500 },
    );
  }
}
