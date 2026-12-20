import { fetch } from "undici";

export type GuardAlertPayload = {
  episodeDate: string;
  episodeId: string;
  status: string;
  panelUrl: string;
};

export async function sendGuardAlertWhatsApp(
  payload: GuardAlertPayload,
): Promise<{ delivered: boolean; channel: "whatsapp"; message: string }> {
  const message =
    `[El Michinoticiero 06:45] Episodio ${payload.episodeDate} en estado "${payload.status}". ` +
    `Revisar y firmar antes de 07:45 en: ${payload.panelUrl}/episodes/${payload.episodeId}`;

  const webhookUrl = process.env.WHATSAPP_WEBHOOK_URL;
  if (!webhookUrl) {
    return { delivered: false, channel: "whatsapp", message };
  }

  const res = await fetch(webhookUrl, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      to: process.env.WHATSAPP_GUARD_PHONE ?? "",
      text: message,
    }),
  });

  if (!res.ok) {
    throw new Error(`WHATSAPP_ALERT_FAILED: ${res.status}`);
  }

  return { delivered: true, channel: "whatsapp", message };
}

export type DailyReportPayload = {
  episodeDate: string;
  status: string;
  publishedChannels: string[];
  totalCostUsd: number;
};

export async function sendDailyResendReport(
  payload: DailyReportPayload,
): Promise<{ delivered: boolean; channel: "resend"; subject: string }> {
  const subject = `[El Michinoticiero 20:00] Reporte Operativo ${payload.episodeDate} (${payload.status})`;
  const apiKey = process.env.RESEND_API_KEY;
  const toEmail = process.env.REPORT_TO_EMAIL;
  const fromEmail = process.env.REPORT_FROM_EMAIL ?? "onboarding@resend.dev";

  if (!apiKey || !toEmail) {
    return { delivered: false, channel: "resend", subject };
  }

  const textBody = [
    `Fecha: ${payload.episodeDate}`,
    `Estado final: ${payload.status}`,
    `Canales publicados: ${payload.publishedChannels.join(", ") || "Ninguno"}`,
    `Costo acumulado del dia: $${payload.totalCostUsd.toFixed(4)} USD`,
  ].join("\n");

  const res = await fetch("https://resend.com", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      from: fromEmail,
      to: [toEmail],
      subject,
      text: textBody,
    }),
  });

  if (!res.ok) {
    throw new Error(`RESEND_REPORT_FAILED: ${res.status}`);
  }

  return { delivered: true, channel: "resend", subject };
}