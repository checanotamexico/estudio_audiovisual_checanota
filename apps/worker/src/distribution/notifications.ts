import { randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  getMexicoCityTimeParts,
  isWithinScheduleWindow,
  loadOperationalSchedule,
} from "../pipeline/editorial-schedule.js";
import {
  loadOperationalLimits,
  loadProviderRuntimeConfig,
} from "../pipeline/runtime-config.js";

export type AdminRecipient = {
  name: string;
  role: "guardia" | "respaldo";
  phone: string;
};

export type GuardAlertPayload = {
  episodeDate: string;
  episodeId: string;
  status: string;
  panelUrl: string;
  recipients?: AdminRecipient[];
  now?: Date;
  webhookUrl?: string;
  fetchImpl?: typeof fetch;
  maxAttempts?: number;
  retryDelayMs?: number;
  db?: Pick<SupabaseClient, "from">;
  requestId?: string;
};

export type RecipientReceipt = {
  name: string;
  role: "guardia" | "respaldo";
  phoneMasked: string;
  delivered: boolean;
  attempts: number;
  httpStatus: number | null;
  providerMessageId: string | null;
  receivedAt: string | null;
  estimatedCostUsd: number;
  error?: string;
};

export type GuardAlertResult = {
  delivered: boolean;
  channel: "whatsapp";
  scheduledWindowCdmx: string;
  executedAtCdmx: string;
  withinWindow: boolean;
  message: string;
  receipts: RecipientReceipt[];
  totalCostUsd: number;
};

function maskPhone(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  if (digits.length <= 4) return "****";
  return `***${digits.slice(-4)}`;
}

function resolveDefaultAdminRecipients(): AdminRecipient[] {
  const list = process.env.WHATSAPP_ADMIN_PHONES?.split(",")
    .map((p) => p.trim())
    .filter(Boolean);
  if (list && list.length >= 2) {
    return [
      { name: "Héctor (Guardia)", role: "guardia", phone: list[0] },
      { name: "Tisbe (Respaldo)", role: "respaldo", phone: list[1] },
    ];
  }
  const guard = process.env.WHATSAPP_GUARD_PHONE?.trim() ?? "";
  const backup = process.env.WHATSAPP_BACKUP_PHONE?.trim() ?? "";
  const out: AdminRecipient[] = [];
  if (guard) out.push({ name: "Héctor (Guardia)", role: "guardia", phone: guard });
  if (backup) out.push({ name: "Tisbe (Respaldo)", role: "respaldo", phone: backup });
  return out;
}

export async function sendGuardAlertWhatsApp(
  payload: GuardAlertPayload,
): Promise<GuardAlertResult> {
  const now = payload.now ?? new Date();
  const { schedule } = await loadOperationalSchedule(payload.db);
  const alertTime = schedule.alerta_critica_retraso;
  const publishTime = schedule.publicacion_programada;
  const cdmx = getMexicoCityTimeParts(now);
  const executedAtCdmx = `${cdmx.dateStr} ${String(cdmx.hour).padStart(2, "0")}:${String(cdmx.minute).padStart(2, "0")} ${schedule.timezone}`;
  const withinWindow = isWithinScheduleWindow(alertTime, now, 60);

  const message =
    `[El Michinoticiero ${alertTime}] Episodio ${payload.episodeDate} en estado "${payload.status}". ` +
    `Revisar y firmar antes de ${publishTime} en: ${payload.panelUrl}/episodes/${payload.episodeId}`;

  const webhookUrl = payload.webhookUrl ?? process.env.WHATSAPP_WEBHOOK_URL;
  const recipients = payload.recipients ?? resolveDefaultAdminRecipients();
  const fetchImpl = payload.fetchImpl ?? fetch;
  const maxAttempts = Math.max(1, payload.maxAttempts ?? 3);
  const retryDelayMs = Math.max(0, payload.retryDelayMs ?? 50);
  const requestId = payload.requestId ?? randomUUID();

  if (!webhookUrl || recipients.length === 0) {
    return {
      delivered: false,
      channel: "whatsapp",
      scheduledWindowCdmx: alertTime,
      executedAtCdmx,
      withinWindow,
      message,
      receipts: [],
      totalCostUsd: 0,
    };
  }

  const receipts: RecipientReceipt[] = [];
  const UNIT_COST_USD = 0.0085; // Meta WhatsApp utility message cost MX

  for (const recipient of recipients) {
    let delivered = false;
    let attempts = 0;
    let httpStatus: number | null = null;
    let providerMessageId: string | null = null;
    let receivedAt: string | null = null;
    let lastError: string | undefined;

    for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
      attempts = attempt;
      try {
        const res = await fetchImpl(webhookUrl, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            "x-idempotency-key": `wa-0645:${payload.episodeDate}:${recipient.role}`,
          },
          body: JSON.stringify({
            to: recipient.phone,
            role: recipient.role,
            name: recipient.name,
            episodeId: payload.episodeId,
            episodeDate: payload.episodeDate,
            text: message,
          }),
        });
        httpStatus = res.status;
        if (!res.ok) {
          lastError = `WHATSAPP_ALERT_FAILED (${recipient.role}): HTTP ${res.status}`;
          if (attempt < maxAttempts && retryDelayMs > 0) {
            await new Promise((r) => setTimeout(r, retryDelayMs * attempt));
          }
          continue;
        }
        const body = (await res.json().catch(() => ({}))) as {
          messageId?: string;
          id?: string;
          receivedAt?: string;
        };
        providerMessageId = body.messageId ?? body.id ?? `wa_${randomUUID().slice(0, 12)}`;
        receivedAt = body.receivedAt ?? new Date().toISOString();
        delivered = true;
        lastError = undefined;
        break;
      } catch (err: unknown) {
        lastError = err instanceof Error ? err.message : String(err);
        if (attempt < maxAttempts && retryDelayMs > 0) {
          await new Promise((r) => setTimeout(r, retryDelayMs * attempt));
        }
      }
    }

    const cost = delivered ? UNIT_COST_USD : 0;
    receipts.push({
      name: recipient.name,
      role: recipient.role,
      phoneMasked: maskPhone(recipient.phone),
      delivered,
      attempts,
      httpStatus,
      providerMessageId,
      receivedAt,
      estimatedCostUsd: cost,
      error: lastError,
    });
  }

  const totalCostUsd = Number(
    receipts.reduce((sum, r) => sum + r.estimatedCostUsd, 0).toFixed(6),
  );
  const allDelivered = receipts.length > 0 && receipts.every((r) => r.delivered);

  if (payload.db) {
    await payload.db.from("cost_ledger").upsert(
      {
        episode_id: payload.episodeId,
        provider: "whatsapp",
        model: "utility_alert_0645",
        operation: "guard_alert_0645",
        request_id: requestId,
        idempotency_key: `notify:wa-0645:${payload.episodeDate}`,
        input_units: receipts.length,
        output_units: receipts.filter((r) => r.delivered).length,
        estimated_cost: totalCostUsd,
        metadata: { executedAtCdmx, withinWindow, receipts },
      },
      { onConflict: "idempotency_key" },
    );

    await payload.db.from("audit_logs").insert({
      request_id: requestId,
      action: allDelivered ? "whatsapp_alert_0645_delivered" : "whatsapp_alert_0645_partial_or_failed",
      entity_type: "episode",
      entity_id: payload.episodeId,
      metadata: { executedAtCdmx, withinWindow, totalCostUsd, receipts },
    });
  }

  return {
    delivered: allDelivered,
    channel: "whatsapp",
    scheduledWindowCdmx: alertTime,
    executedAtCdmx,
    withinWindow,
    message,
    receipts,
    totalCostUsd,
  };
}

export type DailyReportPayload = {
  episodeDate: string;
  episodeId?: string;
  status: string;
  publishedChannels: string[];
  totalCostUsd: number;
  now?: Date;
  apiUrl?: string;
  apiKey?: string;
  toEmails?: string[];
  fromEmail?: string;
  fetchImpl?: typeof fetch;
  maxAttempts?: number;
  retryDelayMs?: number;
  db?: Pick<SupabaseClient, "from">;
  requestId?: string;
};

export type DailyReportResult = {
  delivered: boolean;
  channel: "resend";
  scheduledWindowCdmx: string;
  executedAtCdmx: string;
  withinWindow: boolean;
  subject: string;
  recipients: string[];
  attempts: number;
  httpStatus: number | null;
  providerEmailId: string | null;
  receivedAt: string | null;
  estimatedCostUsd: number;
  error?: string;
};

export async function sendDailyResendReport(
  payload: DailyReportPayload,
): Promise<DailyReportResult> {
  const now = payload.now ?? new Date();
  const [{ schedule }, { limits }, resendProvider] = await Promise.all([
    loadOperationalSchedule(payload.db),
    loadOperationalLimits(payload.db),
    loadProviderRuntimeConfig(payload.db, "resend"),
  ]);
  const summaryTime = schedule.resumen_diario_operativo;
  const cdmx = getMexicoCityTimeParts(now);
  const executedAtCdmx = `${cdmx.dateStr} ${String(cdmx.hour).padStart(2, "0")}:${String(cdmx.minute).padStart(2, "0")} ${schedule.timezone}`;
  const withinWindow = isWithinScheduleWindow(summaryTime, now, 60);

  const subject = `[El Michinoticiero ${summaryTime}] Reporte Operativo ${payload.episodeDate} (${payload.status})`;
  const apiKey =
    payload.apiKey ?? resendProvider.customSecret ?? process.env.RESEND_API_KEY;
  const toEmails =
    payload.toEmails ??
    (process.env.REPORT_EMAIL_TO ?? process.env.REPORT_TO_EMAIL ?? "")
      .split(",")
      .map((e) => e.trim())
      .filter(Boolean);
  const configuredFrom =
    typeof resendProvider.config.from_email === "string" &&
    resendProvider.config.from_email.trim()
      ? resendProvider.config.from_email.trim()
      : undefined;
  const fromEmail =
    payload.fromEmail ??
    configuredFrom ??
    process.env.REPORT_FROM_EMAIL ??
    "reportes@michinoticiero.local";
  const apiUrl =
    payload.apiUrl ??
    process.env.RESEND_API_URL ??
    "https://api.resend.com/emails";
  const fetchImpl = payload.fetchImpl ?? fetch;
  const maxAttempts = Math.max(
    1,
    payload.maxAttempts ?? Math.max(1, limits.maximo_reintentos_capsula),
  );
  const retryDelayMs = Math.max(0, payload.retryDelayMs ?? 50);
  const requestId = payload.requestId ?? randomUUID();

  if (resendProvider.status !== "habilitado") {
    return {
      delivered: false,
      channel: "resend",
      scheduledWindowCdmx: summaryTime,
      executedAtCdmx,
      withinWindow,
      subject,
      recipients: toEmails,
      attempts: 0,
      httpStatus: null,
      providerEmailId: null,
      receivedAt: null,
      estimatedCostUsd: 0,
      error: `PROVIDER_PAUSED (resend): estado "${resendProvider.status}"`,
    };
  }

  if (!apiKey || toEmails.length === 0) {
    return {
      delivered: false,
      channel: "resend",
      scheduledWindowCdmx: summaryTime,
      executedAtCdmx,
      withinWindow,
      subject,
      recipients: toEmails,
      attempts: 0,
      httpStatus: null,
      providerEmailId: null,
      receivedAt: null,
      estimatedCostUsd: 0,
    };
  }

  const textBody = [
    `Fecha: ${payload.episodeDate}`,
    `Hora CDMX: ${executedAtCdmx}`,
    `Estado final: ${payload.status}`,
    `Canales publicados: ${payload.publishedChannels.join(", ") || "Ninguno"}`,
    `Costo acumulado del día: $${payload.totalCostUsd.toFixed(4)} USD`,
  ].join("\n");

  let delivered = false;
  let attempts = 0;
  let httpStatus: number | null = null;
  let providerEmailId: string | null = null;
  let receivedAt: string | null = null;
  let lastError: string | undefined;

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    attempts = attempt;
    try {
      const res = await fetchImpl(apiUrl, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "content-type": "application/json",
          "Idempotency-Key": `resend-2000:${payload.episodeDate}`,
        },
        body: JSON.stringify({
          from: fromEmail,
          to: toEmails,
          subject,
          text: textBody,
        }),
      });
      httpStatus = res.status;
      if (!res.ok) {
        lastError = `RESEND_REPORT_FAILED: HTTP ${res.status}`;
        if (attempt < maxAttempts && retryDelayMs > 0) {
          await new Promise((r) => setTimeout(r, retryDelayMs * attempt));
        }
        continue;
      }
      const body = (await res.json().catch(() => ({}))) as { id?: string; receivedAt?: string };
      providerEmailId = body.id ?? `re_${randomUUID().slice(0, 12)}`;
      receivedAt = body.receivedAt ?? new Date().toISOString();
      delivered = true;
      lastError = undefined;
      break;
    } catch (err: unknown) {
      lastError = err instanceof Error ? err.message : String(err);
      if (attempt < maxAttempts && retryDelayMs > 0) {
        await new Promise((r) => setTimeout(r, retryDelayMs * attempt));
      }
    }
  }

  const estimatedCostUsd = delivered ? 0.0004 : 0; // Resend transactional email cost

  if (payload.db) {
    await payload.db.from("cost_ledger").upsert(
      {
        episode_id: payload.episodeId ?? null,
        provider: "resend",
        model: "daily_report_2000",
        operation: "daily_report_2000",
        request_id: requestId,
        idempotency_key: `notify:resend-2000:${payload.episodeDate}`,
        input_units: toEmails.length,
        output_units: delivered ? toEmails.length : 0,
        estimated_cost: estimatedCostUsd,
        metadata: {
          executedAtCdmx,
          withinWindow,
          attempts,
          httpStatus,
          providerEmailId,
          receivedAt,
          error: lastError,
        },
      },
      { onConflict: "idempotency_key" },
    );

    if (payload.episodeId) {
      await payload.db.from("audit_logs").insert({
        request_id: requestId,
        action: delivered ? "resend_report_2000_delivered" : "resend_report_2000_failed",
        entity_type: "episode",
        entity_id: payload.episodeId,
        metadata: {
          executedAtCdmx,
          withinWindow,
          attempts,
          providerEmailId,
          estimatedCostUsd,
          error: lastError,
        },
      });
    }
  }

  return {
    delivered,
    channel: "resend",
    scheduledWindowCdmx: summaryTime,
    executedAtCdmx,
    withinWindow,
    subject,
    recipients: toEmails,
    attempts,
    httpStatus,
    providerEmailId,
    receivedAt,
    estimatedCostUsd,
    error: lastError,
  };
}
