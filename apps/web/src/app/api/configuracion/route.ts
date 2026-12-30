import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import type { ConfiguracionMutationPayload } from "@/lib/supabase/configuracion";
import {
  mapDbRowToSchedule,
  mapScheduleToDbPayload,
  validateOperationalSchedule,
  type OperationalScheduleDbRow,
} from "@/lib/supabase/schedule";
import {
  PROVIDER_CATALOG_BY_KEY,
  maskCredentialValue,
  validateOperationalLimits,
  type ProviderKey,
  type ProviderOperationalStatus,
} from "@/lib/supabase/providers-limits";
import {
  encryptProviderSecret,
  testProviderConnection,
} from "@/lib/server/provider-crypto";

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
      .select("role, is_active, full_name, email")
      .eq("id", user.id)
      .maybeSingle();

    if (!profile?.is_active || profile.role !== "admin") {
      return NextResponse.json(
        { error: "Se requiere un administrador activo." },
        { status: 403 },
      );
    }

    const adminName =
      profile.full_name?.trim() || profile.email || user.email || "Administrador";

    const payload = (await request.json()) as Partial<ConfiguracionMutationPayload>;

    if (payload.action === "save_schedule" && payload.schedule) {
      const validation = validateOperationalSchedule(payload.schedule);
      if (!validation.valid) {
        return NextResponse.json(
          { error: validation.errors.join(" ") },
          { status: 422 },
        );
      }

      const dbPayload = {
        ...mapScheduleToDbPayload(payload.schedule),
        updated_by: user.id,
      };

      const { data: savedRow, error: schedErr } = await db
        .from("operational_schedule")
        .upsert(dbPayload, { onConflict: "id" })
        .select(
          "timezone, investigacion_automatica, corte_editorial, inicio_renderizado, limite_maestro_revision, alerta_critica_retraso, publicacion_programada, resumen_diario_operativo, updated_at, updated_by",
        )
        .single();

      if (schedErr) {
        const isBusinessRuleError =
          schedErr.code === "22023" ||
          schedErr.code === "P0001" ||
          schedErr.code === "23514";
        return NextResponse.json(
          {
            error: isBusinessRuleError
              ? schedErr.message
              : `No se pudo guardar el calendario CST: ${schedErr.message}`,
          },
          { status: isBusinessRuleError ? 422 : 500 },
        );
      }

      const persistedSchedule = mapDbRowToSchedule(
        savedRow as OperationalScheduleDbRow,
      );

      await db.from("audit_logs").insert({
        request_id: requestId,
        actor_id: user.id,
        action: "update_operational_schedule",
        entity_type: "operational_schedule",
        entity_id: "default",
        metadata: {
          timezone: "America/Mexico_City",
          schedule: persistedSchedule,
        },
      });

      return NextResponse.json({
        ok: true,
        message:
          "Calendario operativo CST guardado y sincronizado en Supabase.",
        schedule: persistedSchedule,
        updatedAt:
          (savedRow as OperationalScheduleDbRow).updated_at ??
          new Date().toISOString(),
        updatedByName: adminName,
      });
    }

    if (payload.action === "save_limits" && payload.limits) {
      const limitsInput = {
        dailyBudgetUsd: Number(payload.limits.dailyBudgetUsd),
        overBudgetAlertPercent: Number(payload.limits.overBudgetAlertPercent),
        maxRetriesPerCapsule: Number(payload.limits.maxRetriesPerCapsule),
      };

      const validation = validateOperationalLimits(limitsInput);
      if (!validation.valid) {
        return NextResponse.json(
          { error: validation.errors.join(" ") },
          { status: 422 },
        );
      }

      const { data: savedLimits, error: limitsErr } = await db
        .from("operational_limits")
        .upsert(
          {
            id: "default",
            limite_diario_episodio_usd: limitsInput.dailyBudgetUsd,
            umbral_alerta_sobrecosto_pct: limitsInput.overBudgetAlertPercent,
            maximo_reintentos_capsula: limitsInput.maxRetriesPerCapsule,
            updated_by: user.id,
          },
          { onConflict: "id" },
        )
        .select(
          "limite_diario_episodio_usd, umbral_alerta_sobrecosto_pct, maximo_reintentos_capsula, updated_at",
        )
        .single();

      if (limitsErr) {
        const isBusinessRuleError =
          limitsErr.code === "22023" ||
          limitsErr.code === "P0001" ||
          limitsErr.code === "23514";
        return NextResponse.json(
          {
            error: isBusinessRuleError
              ? limitsErr.message
              : `No se pudieron guardar los límites operativos: ${limitsErr.message}`,
          },
          { status: isBusinessRuleError ? 422 : 500 },
        );
      }

      return NextResponse.json({
        ok: true,
        message: "Límites de presupuesto y reintentos guardados en Supabase.",
        limits: {
          dailyBudgetUsd: Number(savedLimits.limite_diario_episodio_usd),
          overBudgetAlertPercent: Number(
            savedLimits.umbral_alerta_sobrecosto_pct,
          ),
          maxRetriesPerCapsule: Number(savedLimits.maximo_reintentos_capsula),
        },
        updatedAt: savedLimits.updated_at ?? new Date().toISOString(),
        updatedByName: adminName,
      });
    }

    if (
      payload.action === "toggle_provider_status" &&
      payload.providerKey &&
      payload.status
    ) {
      const catalogMeta = PROVIDER_CATALOG_BY_KEY.get(
        payload.providerKey as ProviderKey,
      );
      if (!catalogMeta) {
        return NextResponse.json(
          { error: "Proveedor no reconocido." },
          { status: 400 },
        );
      }

      const validStatuses: ProviderOperationalStatus[] = [
        "habilitado",
        "pausado",
        "mantenimiento",
      ];
      if (!validStatuses.includes(payload.status)) {
        return NextResponse.json(
          { error: "Estado operativo de proveedor inválido." },
          { status: 422 },
        );
      }

      const { data: updatedRow, error: updErr } = await db
        .from("provider_configs")
        .upsert(
          {
            provider_key: catalogMeta.key,
            display_name: catalogMeta.name,
            category: catalogMeta.category,
            status: payload.status,
            updated_by: user.id,
          },
          { onConflict: "provider_key" },
        )
        .select("provider_key, status, updated_at")
        .single();

      if (updErr) {
        return NextResponse.json(
          {
            error: `No se pudo actualizar el estado de ${catalogMeta.name}: ${updErr.message}`,
          },
          { status: 500 },
        );
      }

      return NextResponse.json({
        ok: true,
        message: `${catalogMeta.name} actualizado a estado "${updatedRow.status}".`,
        provider: {
          id: catalogMeta.key,
          status: updatedRow.status as ProviderOperationalStatus,
        },
        updatedAt: updatedRow.updated_at ?? new Date().toISOString(),
        updatedByName: adminName,
      });
    }

    if (payload.action === "save_provider_config" && payload.providerKey) {
      const catalogMeta = PROVIDER_CATALOG_BY_KEY.get(
        payload.providerKey as ProviderKey,
      );
      if (!catalogMeta) {
        return NextResponse.json(
          { error: "Proveedor no reconocido." },
          { status: 400 },
        );
      }

      const cleanConfig: Record<string, unknown> = {};
      const incoming =
        payload.config && typeof payload.config === "object"
          ? payload.config
          : {};
      for (const field of catalogMeta.fields) {
        const val = incoming[field.key];
        if (field.type === "boolean") {
          cleanConfig[field.key] = Boolean(val);
        } else if (field.type === "number") {
          const n = Number(val);
          cleanConfig[field.key] = Number.isFinite(n)
            ? n
            : catalogMeta.defaultConfig[field.key];
        } else {
          cleanConfig[field.key] =
            typeof val === "string" ? val.trim() : String(val ?? "");
        }
      }

      const rawSecret =
        typeof payload.newCredential === "string"
          ? payload.newCredential.trim()
          : "";
      let maskedCredential: string | undefined;
      let rotated = false;

      if (rawSecret && catalogMeta.supportsCredentialRotation) {
        const encryptedSecret = encryptProviderSecret(rawSecret);
        maskedCredential = maskCredentialValue(rawSecret);
        const { error: credErr } = await db
          .from("provider_credentials")
          .upsert(
            {
              provider_key: catalogMeta.key,
              encrypted_secret: encryptedSecret,
              key_version: "v1",
              updated_at: new Date().toISOString(),
              updated_by: user.id,
            },
            { onConflict: "provider_key" },
          );

        if (credErr) {
          return NextResponse.json(
            {
              error: `No se pudo cifrar/guardar la credencial de ${catalogMeta.name}: ${credErr.message}`,
            },
            { status: 500 },
          );
        }
        rotated = true;
      }

      const upsertBody: Record<string, unknown> = {
        provider_key: catalogMeta.key,
        display_name: catalogMeta.name,
        category: catalogMeta.category,
        status: payload.status ?? "habilitado",
        config: cleanConfig,
        updated_by: user.id,
      };

      if (rotated && maskedCredential) {
        upsertBody.credential_masked = maskedCredential;
        upsertBody.has_custom_credential = true;
        upsertBody.credential_updated_at = new Date().toISOString();
      }

      const { data: savedProvider, error: provErr } = await db
        .from("provider_configs")
        .upsert(upsertBody, { onConflict: "provider_key" })
        .select(
          "provider_key, status, config, credential_masked, has_custom_credential, updated_at",
        )
        .single();

      if (provErr) {
        return NextResponse.json(
          {
            error: `No se pudo guardar la configuración de ${catalogMeta.name}: ${provErr.message}`,
          },
          { status: 500 },
        );
      }

      return NextResponse.json({
        ok: true,
        message: rotated
          ? `Configuración y credencial cifrada de ${catalogMeta.name} guardadas correctamente.`
          : `Configuración operativa de ${catalogMeta.name} guardada correctamente.`,
        provider: {
          id: catalogMeta.key,
          status: savedProvider.status as ProviderOperationalStatus,
          config: (savedProvider.config ?? {}) as Record<string, unknown>,
          hasCustomCredential: Boolean(savedProvider.has_custom_credential),
          ...(savedProvider.credential_masked
            ? {
                maskedValue: String(savedProvider.credential_masked),
                configured: true,
              }
            : {}),
        },
        updatedAt: savedProvider.updated_at ?? new Date().toISOString(),
        updatedByName: adminName,
      });
    }

    if (payload.action === "test_provider_connection" && payload.providerKey) {
      const catalogMeta = PROVIDER_CATALOG_BY_KEY.get(
        payload.providerKey as ProviderKey,
      );
      if (!catalogMeta) {
        return NextResponse.json(
          { error: "Proveedor no reconocido." },
          { status: 400 },
        );
      }

      const { data: currentRow } = await db
        .from("provider_configs")
        .select("config")
        .eq("provider_key", catalogMeta.key)
        .maybeSingle();

      const config = {
        ...catalogMeta.defaultConfig,
        ...((currentRow?.config ?? {}) as Record<string, unknown>),
      };

      const result = await testProviderConnection(db, catalogMeta.key, config);
      const checkedAt = new Date().toISOString();
      const status = result.ok ? "ok" : "error";

      await db
        .from("provider_configs")
        .update({
          last_connection_status: status,
          last_connection_checked_at: checkedAt,
          last_connection_message: result.message,
          updated_by: user.id,
        })
        .eq("provider_key", catalogMeta.key);

      return NextResponse.json({
        ok: true,
        message: result.message,
        connectionTest: {
          ok: result.ok,
          status,
          checkedAt,
          message: result.message,
        },
      });
    }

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

      if (s.schedule) {
        const validation = validateOperationalSchedule(s.schedule);
        if (!validation.valid) {
          return NextResponse.json(
            { error: validation.errors.join(" ") },
            { status: 422 },
          );
        }

        const { error: schedErr } = await db
          .from("operational_schedule")
          .upsert(
            {
              ...mapScheduleToDbPayload(s.schedule),
              updated_by: user.id,
            },
            { onConflict: "id" },
          );

        if (schedErr) {
          const isBusinessRuleError =
            schedErr.code === "22023" ||
            schedErr.code === "P0001" ||
            schedErr.code === "23514";
          return NextResponse.json(
            {
              error: isBusinessRuleError
                ? schedErr.message
                : `No se pudo sincronizar el calendario CST: ${schedErr.message}`,
            },
            { status: isBusinessRuleError ? 422 : 500 },
          );
        }
      }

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
        updatedAt: new Date().toISOString(),
        updatedByName: adminName,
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
