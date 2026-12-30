import { createClient } from "@supabase/supabase-js";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { randomUUID } from "node:crypto";
import { loadOperationalSchedule } from "./pipeline/editorial-schedule.js";
import {
  loadAllProvidersStatus,
  loadOperationalLimits,
} from "./pipeline/runtime-config.js";

const port = Number(process.env.PORT ?? 4000);
const workerSecret = process.env.WORKER_SECRET;
const supabaseUrl = process.env.SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

const supabase =
  supabaseUrl && serviceRoleKey
    ? createClient(supabaseUrl, serviceRoleKey, {
        auth: { autoRefreshToken: false, persistSession: false },
      })
    : null;

function sendJson(
  response: ServerResponse,
  statusCode: number,
  body: Record<string, unknown>,
) {
  response.writeHead(statusCode, {
    "content-type": "application/json; charset=utf-8",
  });
  response.end(JSON.stringify(body));
}

async function readJson(request: IncomingMessage): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = [];

  for await (const chunk of request) {
    chunks.push(Buffer.from(chunk));
  }

  const body = JSON.parse(Buffer.concat(chunks).toString("utf8"));

  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw new Error("invalid_json_body");
  }

  return body as Record<string, unknown>;
}

const server = createServer(
  async (request: IncomingMessage, response: ServerResponse) => {
    try {
      if (request.method === "GET" && request.url === "/health") {
        sendJson(response, 200, {
          ok: true,
          service: "el-michinoticiero-worker",
          status: "ready",
        });
        return;
      }

      if (request.method === "GET" && request.url === "/schedule") {
        const result = await loadOperationalSchedule(supabase);
        sendJson(response, 200, {
          ok: true,
          source: result.source,
          schedule: result.schedule,
          ...(result.error ? { fallbackReason: result.error } : {}),
        });
        return;
      }

      if (request.method === "GET" && request.url === "/runtime-config") {
        const [limitsRes, providers] = await Promise.all([
          loadOperationalLimits(supabase),
          loadAllProvidersStatus(supabase),
        ]);
        sendJson(response, 200, {
          ok: true,
          limitsSource: limitsRes.source,
          limits: limitsRes.limits,
          providers,
        });
        return;
      }

      if (request.method === "POST" && request.url === "/jobs/start") {
        if (!workerSecret || request.headers["x-worker-secret"] !== workerSecret) {
          sendJson(response, 401, {
            ok: false,
            error: "unauthorized",
          });
          return;
        }

        if (!supabase) {
          sendJson(response, 500, {
            ok: false,
            error: "missing_supabase_configuration",
          });
          return;
        }

        const body = await readJson(request);
        const jobType = body.jobType;
        const idempotencyKey = body.idempotencyKey;
        const provider = body.provider;
        const operation = body.operation;

        if (
          typeof jobType !== "string" ||
          typeof idempotencyKey !== "string" ||
          typeof provider !== "string" ||
          typeof operation !== "string"
        ) {
          sendJson(response, 400, {
            ok: false,
            error: "jobType, idempotencyKey, provider and operation are required",
          });
          return;
        }

        const requestId =
          typeof body.requestId === "string" ? body.requestId : randomUUID();

        const { data, error } = await supabase.rpc("start_job", {
          p_job_type: jobType,
          p_idempotency_key: idempotencyKey,
          p_request_id: requestId,
          p_provider: provider,
          p_operation: operation,
          p_model: typeof body.model === "string" ? body.model : null,
          p_episode_id:
            typeof body.episodeId === "string" ? body.episodeId : null,
        });

        if (error) {
          sendJson(response, 500, {
            ok: false,
            requestId,
            error: error.message,
          });
          return;
        }

        sendJson(response, 200, {
          ok: true,
          requestId,
          job: Array.isArray(data) ? data[0] : data,
        });
        return;
      }

      sendJson(response, 404, {
        ok: false,
        error: "not_found",
      });
    } catch {
      sendJson(response, 400, {
        ok: false,
        error: "invalid_request",
      });
    }
  },
);

server.listen(port, () => {
  console.log(`Worker escuchando en http://localhost:${port}`);
});
