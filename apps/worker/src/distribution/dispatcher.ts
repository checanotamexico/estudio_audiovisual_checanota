import { createHash, randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  validateAiTransparencyNotice,
  validatePublishableArtifactGate,
} from "../qa/visual-qa.js";
import type { ChannelPackage, DistributionChannel } from "./channel-packager.js";

export type DeliveryMode = "operational" | "simulation";

export type ProviderReceipt = {
  provider: string;
  externalId: string;
  httpStatus: number;
  receivedAt: string;
  receiptHash: string;
  visibility?: "private" | "unlisted" | "public" | "staging";
  url?: string;
  reconciled?: boolean;
  raw?: Record<string, unknown>;
};

export type ChannelDeliveryAdapter = {
  providerName: string;
  deliver: (params: {
    episodeId: string;
    pkg: ChannelPackage;
    idempotencyKey: string;
  }) => Promise<ProviderReceipt>;
  reconcile?: (params: {
    episodeId: string;
    pkg: ChannelPackage;
    idempotencyKey: string;
  }) => Promise<ProviderReceipt | null>;
};

export type DispatchResult = {
  channel: DistributionChannel;
  deliveryMode: DeliveryMode;
  jobId: string | null;
  idempotencyKey: string;
  status: "published" | "failed" | "pending_reconciliation" | "simulated" | "packaged";
  remotePostId: string | null;
  receipt: ProviderReceipt | null;
  reused: boolean;
  reconciled: boolean;
  attemptCount: number;
  error?: string;
};

export type DispatchOptions = {
  mode?: DeliveryMode;
  adapters?: Partial<Record<DistributionChannel, ChannelDeliveryAdapter>>;
  idempotencyKeyBuilder?: (episodeId: string, pkg: ChannelPackage) => string;
  requestId?: string;
  /** Ruta al artefacto maestro para validar integridad SHA-256 y gate publicable antes de distribuir */
  artifactFilePath?: string;
  publishableGate?: Omit<
    Parameters<typeof validatePublishableArtifactGate>[0],
    "artifactPath" | "expectedSha256"
  >;
};

function computeReceiptHash(payload: Record<string, unknown>): string {
  return createHash("sha256")
    .update(JSON.stringify(payload), "utf8")
    .digest("hex");
}

function assertVerifiableReceipt(
  channel: string,
  receipt: ProviderReceipt | null | undefined,
): asserts receipt is ProviderReceipt {
  if (!receipt || typeof receipt !== "object") {
    throw new Error(`RECEIPT_REQUIRED (${channel}): provider did not return a verifiable receipt`);
  }
  if (!receipt.externalId || !receipt.externalId.trim()) {
    throw new Error(`RECEIPT_INVALID (${channel}): missing externalId`);
  }
  if (!Number.isInteger(receipt.httpStatus) || receipt.httpStatus < 200 || receipt.httpStatus >= 300) {
    throw new Error(`RECEIPT_INVALID (${channel}): non-2xx httpStatus ${receipt.httpStatus}`);
  }
  if (!receipt.receivedAt || Number.isNaN(Date.parse(receipt.receivedAt))) {
    throw new Error(`RECEIPT_INVALID (${channel}): invalid receivedAt`);
  }
  if (!receipt.receiptHash || !/^[a-f0-9]{64}$/i.test(receipt.receiptHash)) {
    throw new Error(`RECEIPT_INVALID (${channel}): invalid receiptHash`);
  }
}

export function createWebDeliveryAdapter(options: {
  endpointUrl: string;
  authToken?: string;
  fetchImpl?: typeof fetch;
}): ChannelDeliveryAdapter {
  const fetchImpl = options.fetchImpl ?? fetch;

  return {
    providerName: "web_test_cms",
    async reconcile({ idempotencyKey }) {
      const res = await fetchImpl(
        `${options.endpointUrl}?idempotencyKey=${encodeURIComponent(idempotencyKey)}`,
        {
          method: "GET",
          headers: options.authToken
            ? { authorization: `Bearer ${options.authToken}` }
            : {},
        },
      );
      if (res.status === 404) return null;
      if (!res.ok) {
        throw new Error(`RECONCILE_UNAVAILABLE (web): HTTP ${res.status}`);
      }
      const body = (await res.json()) as {
        externalId?: string;
        receivedAt?: string;
        url?: string;
      };
      if (!body.externalId) return null;
      const receivedAt = body.receivedAt ?? new Date().toISOString();
      return {
        provider: "web_test_cms",
        externalId: body.externalId,
        httpStatus: res.status,
        receivedAt,
        visibility: "staging",
        url: body.url,
        reconciled: true,
        receiptHash: computeReceiptHash({ ...body, httpStatus: res.status }),
        raw: body as Record<string, unknown>,
      };
    },
    async deliver({ episodeId, pkg, idempotencyKey }) {
      const res = await fetchImpl(options.endpointUrl, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-idempotency-key": idempotencyKey,
          ...(options.authToken ? { authorization: `Bearer ${options.authToken}` } : {}),
        },
        body: JSON.stringify({
          episodeId,
          episodeDate: pkg.episodeDate,
          title: pkg.title,
          caption: pkg.caption,
          hashtags: pkg.hashtags,
          artifactSha256: pkg.artifactSha256,
          idempotencyKey,
        }),
      });

      const rawText = await res.text();
      if (!res.ok) {
        throw new Error(`WEB_DELIVERY_FAILED: HTTP ${res.status} ${rawText}`);
      }
      const body = JSON.parse(rawText) as {
        externalId?: string;
        receivedAt?: string;
        url?: string;
      };
      const receivedAt = body.receivedAt ?? new Date().toISOString();
      return {
        provider: "web_test_cms",
        externalId: body.externalId ?? "",
        httpStatus: res.status,
        receivedAt,
        visibility: "staging",
        url: body.url,
        reconciled: false,
        receiptHash: computeReceiptHash({ ...body, httpStatus: res.status }),
        raw: body as Record<string, unknown>,
      };
    },
  };
}

export function createYouTubePrivateDeliveryAdapter(options: {
  endpointUrl: string;
  accessToken: string;
  fetchImpl?: typeof fetch;
}): ChannelDeliveryAdapter {
  const fetchImpl = options.fetchImpl ?? fetch;

  return {
    providerName: "youtube_private_api",
    async reconcile({ idempotencyKey }) {
      const res = await fetchImpl(
        `${options.endpointUrl}?idempotencyKey=${encodeURIComponent(idempotencyKey)}`,
        {
          method: "GET",
          headers: { authorization: `Bearer ${options.accessToken}` },
        },
      );
      if (res.status === 404) return null;
      if (!res.ok) {
        throw new Error(`RECONCILE_UNAVAILABLE (youtube): HTTP ${res.status}`);
      }
      const body = (await res.json()) as {
        videoId?: string;
        privacyStatus?: string;
        receivedAt?: string;
        url?: string;
      };
      if (!body.videoId) return null;
      const receivedAt = body.receivedAt ?? new Date().toISOString();
      return {
        provider: "youtube_private_api",
        externalId: body.videoId,
        httpStatus: res.status,
        receivedAt,
        visibility: "private",
        url: body.url ?? `https://youtu.be/${body.videoId}`,
        reconciled: true,
        receiptHash: computeReceiptHash({ ...body, httpStatus: res.status }),
        raw: body as Record<string, unknown>,
      };
    },
    async deliver({ episodeId, pkg, idempotencyKey }) {
      if (!options.accessToken.trim()) {
        throw new Error("YOUTUBE_AUTH_MISSING: private test authorization token is required");
      }
      const res = await fetchImpl(options.endpointUrl, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${options.accessToken}`,
          "x-idempotency-key": idempotencyKey,
        },
        body: JSON.stringify({
          episodeId,
          episodeDate: pkg.episodeDate,
          snippet: {
            title: pkg.title,
            description: pkg.caption,
            tags: pkg.hashtags,
          },
          status: {
            privacyStatus: "private",
          },
          artifactSha256: pkg.artifactSha256,
          idempotencyKey,
        }),
      });

      const rawText = await res.text();
      if (!res.ok) {
        throw new Error(`YOUTUBE_DELIVERY_FAILED: HTTP ${res.status} ${rawText}`);
      }
      const body = JSON.parse(rawText) as {
        videoId?: string;
        privacyStatus?: string;
        receivedAt?: string;
        url?: string;
      };
      if (body.privacyStatus !== "private") {
        throw new Error(
          `YOUTUBE_VISIBILITY_VIOLATION: expected private, got ${String(body.privacyStatus)}`,
        );
      }
      const receivedAt = body.receivedAt ?? new Date().toISOString();
      return {
        provider: "youtube_private_api",
        externalId: body.videoId ?? "",
        httpStatus: res.status,
        receivedAt,
        visibility: "private",
        url: body.url ?? `https://youtu.be/${body.videoId}`,
        reconciled: false,
        receiptHash: computeReceiptHash({ ...body, httpStatus: res.status }),
        raw: body as Record<string, unknown>,
      };
    },
  };
}

export async function dispatchSignedPackages(
  db: Pick<SupabaseClient, "from" | "rpc">,
  episodeId: string,
  packages: ChannelPackage[],
  options: DispatchOptions = {},
): Promise<DispatchResult[]> {
  const mode: DeliveryMode = options.mode ?? "operational";
  const requestId = options.requestId ?? randomUUID();
  const results: DispatchResult[] = [];

  for (const pkg of packages) {
    const normalizedSha = pkg.artifactSha256.toLowerCase();
    let idempotencyKey = options.idempotencyKeyBuilder
      ? options.idempotencyKeyBuilder(episodeId, pkg)
      : `${episodeId}:${pkg.channel}:${normalizedSha}`;

    // Strict separation: simulation NEVER marks DB rows as published!
    if (mode === "simulation") {
      results.push({
        channel: pkg.channel,
        deliveryMode: "simulation",
        jobId: null,
        idempotencyKey,
        status: "simulated",
        remotePostId: null,
        receipt: null,
        reused: false,
        reconciled: false,
        attemptCount: 0,
      });
      continue;
    }

    // Controles efectivos fail-closed OBLIGATORIOS en toda distribución operativa:
    if (!/^[a-f0-9]{64}$/.test(normalizedSha)) {
      throw new Error(`DISTRIBUTION_INVALID_SHA256 (${pkg.channel}): "${normalizedSha}"`);
    }
    if (!validateAiTransparencyNotice(pkg.caption)) {
      throw new Error(
        `DISTRIBUTION_MISSING_D03_AI_NOTICE (${pkg.channel}): falta declaración autorizada de transparencia de IA`,
      );
    }
    if (!options.artifactFilePath || !options.publishableGate) {
      throw new Error(
        `DISTRIBUTION_MISSING_INTEGRITY_GATE (${pkg.channel}): la distribución operativa exige artifactFilePath y metadatos publishableGate`,
      );
    }
    const gate = validatePublishableArtifactGate({
      artifactPath: options.artifactFilePath,
      expectedSha256: normalizedSha,
      ...options.publishableGate,
    });
    if (!gate.passed) {
      throw new Error(
        `DISTRIBUTION_PUBLISHABLE_GATE_BLOCKED (${pkg.channel}): ${gate.violations.join(", ")}`,
      );
    }

    // F5-OBS-03: If F4 Panel already queued this (episode_id, channel, artifact_sha256)
    // with its own convention (<panel_version>:<channel>), reuse that persisted key
    // unless caller explicitly supplied a custom idempotencyKeyBuilder.
    if (!options.idempotencyKeyBuilder) {
      const { data: panelExisting } = await db
        .from("distribution_jobs")
        .select("idempotency_key")
        .eq("episode_id", episodeId)
        .eq("channel", pkg.channel)
        .eq("artifact_sha256", normalizedSha)
        .maybeSingle();
      if (panelExisting && typeof (panelExisting as { idempotency_key?: string }).idempotency_key === "string") {
        idempotencyKey = (panelExisting as { idempotency_key: string }).idempotency_key;
      }
    }

    const { data: job, error: queueErr } = await db.rpc("queue_distribution", {
      p_episode_id: episodeId,
      p_channel: pkg.channel,
      p_artifact_sha256: normalizedSha,
      p_idempotency_key: idempotencyKey,
    });

    if (queueErr || !job) {
      const errDetail = (queueErr as { details?: string } | null)?.details;
      const errMsg = errDetail ? `${queueErr?.message} (${errDetail})` : (queueErr?.message ?? "unknown");
      throw new Error(
        `DISTRIBUTION_BLOCKED_OR_FAILED (${pkg.channel}): ${errMsg}`,
      );
    }

    const existingJob = job as {
      id: string;
      status: string;
      remote_post_id: string | null;
      provider_receipt: ProviderReceipt | null;
      attempt_count: number;
    };

    // Already published with verifiable receipt -> idempotent reuse without calling provider again
    if (
      existingJob.status === "published" &&
      existingJob.remote_post_id &&
      existingJob.provider_receipt
    ) {
      results.push({
        channel: pkg.channel,
        deliveryMode: "operational",
        jobId: existingJob.id,
        idempotencyKey,
        status: "published",
        remotePostId: existingJob.remote_post_id,
        receipt: existingJob.provider_receipt,
        reused: true,
        reconciled: false,
        attemptCount: existingJob.attempt_count ?? 1,
      });
      continue;
    }

    const adapter = options.adapters?.[pkg.channel];
    if (!adapter) {
      throw new Error(
        `PROVIDER_ADAPTER_MISSING (${pkg.channel}): operational delivery requires a verifiable provider adapter`,
      );
    }

    const nextAttempt = (existingJob.attempt_count ?? 0) + 1;
    let receipt: ProviderReceipt | null = null;
    let reconciled = false;

    try {
      // F5-OBS-02: On retry (attempt > 0 or pending_reconciliation), ALWAYS reconcile first.
      // If reconcile throws (e.g. HTTP 503), NEVER fall through to deliver() — keep pending_reconciliation!
      if (
        ((existingJob.attempt_count ?? 0) > 0 ||
          existingJob.status === "pending_reconciliation") &&
        adapter.reconcile
      ) {
        let reconciledReceipt: ProviderReceipt | null;
        try {
          reconciledReceipt = await adapter.reconcile({
            episodeId,
            pkg,
            idempotencyKey,
          });
        } catch (reconcileErr: unknown) {
          const recMsg =
            reconcileErr instanceof Error
              ? reconcileErr.message
              : String(reconcileErr);
          await db
            .from("distribution_jobs")
            .update({
              status: "pending_reconciliation",
              attempt_count: nextAttempt,
              last_error: recMsg,
              updated_at: new Date().toISOString(),
            })
            .eq("id", existingJob.id);

          await db.from("audit_logs").insert({
            request_id: requestId,
            action: "distribution_pending_reconciliation",
            entity_type: "distribution_job",
            entity_id: existingJob.id,
            metadata: {
              episodeId,
              channel: pkg.channel,
              idempotencyKey,
              attemptCount: nextAttempt,
              error: recMsg,
            },
          });

          results.push({
            channel: pkg.channel,
            deliveryMode: "operational",
            jobId: existingJob.id,
            idempotencyKey,
            status: "pending_reconciliation",
            remotePostId: null,
            receipt: null,
            reused: false,
            reconciled: false,
            attemptCount: nextAttempt,
            error: recMsg,
          });
          continue;
        }
        if (reconciledReceipt) {
          receipt = reconciledReceipt;
          reconciled = true;
        }
      }

      if (!receipt) {
        receipt = await adapter.deliver({ episodeId, pkg, idempotencyKey });
      }

      assertVerifiableReceipt(pkg.channel, receipt);

      const { error: updErr } = await db
        .from("distribution_jobs")
        .update({
          status: "published",
          delivery_mode: "operational",
          remote_post_id: receipt.externalId,
          provider_receipt: receipt,
          attempt_count: nextAttempt,
          last_error: null,
          updated_at: new Date().toISOString(),
        })
        .eq("id", existingJob.id);

      if (updErr) {
        throw new Error(
          `DISTRIBUTION_UPDATE_FAILED (${pkg.channel}): ${updErr.message}`,
        );
      }

      await db.from("audit_logs").insert({
        request_id: requestId,
        action: reconciled
          ? "distribution_reconciled_published"
          : "distribution_published",
        entity_type: "distribution_job",
        entity_id: existingJob.id,
        metadata: {
          episodeId,
          channel: pkg.channel,
          idempotencyKey,
          externalId: receipt.externalId,
          receiptHash: receipt.receiptHash,
          reconciled,
          attemptCount: nextAttempt,
        },
      });

      results.push({
        channel: pkg.channel,
        deliveryMode: "operational",
        jobId: existingJob.id,
        idempotencyKey,
        status: "published",
        remotePostId: receipt.externalId,
        receipt,
        reused: false,
        reconciled,
        attemptCount: nextAttempt,
      });
    } catch (error: unknown) {
      const errorMessage = error instanceof Error ? error.message : String(error);

      await db
        .from("distribution_jobs")
        .update({
          status: "failed",
          attempt_count: nextAttempt,
          last_error: errorMessage,
          updated_at: new Date().toISOString(),
        })
        .eq("id", existingJob.id);

      await db.from("audit_logs").insert({
        request_id: requestId,
        action: "distribution_failed",
        entity_type: "distribution_job",
        entity_id: existingJob.id,
        metadata: {
          episodeId,
          channel: pkg.channel,
          idempotencyKey,
          attemptCount: nextAttempt,
          error: errorMessage,
        },
      });

      results.push({
        channel: pkg.channel,
        deliveryMode: "operational",
        jobId: existingJob.id,
        idempotencyKey,
        status: "failed",
        remotePostId: null,
        receipt: null,
        reused: false,
        reconciled: false,
        attemptCount: nextAttempt,
        error: errorMessage,
      });
    }
  }

  return results;
}
