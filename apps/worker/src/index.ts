import { execFile } from "node:child_process";
import {
  createServer,
  type IncomingMessage,
  type ServerResponse,
} from "node:http";
import { promisify } from "node:util";
import { validateEpisode, type QaInput } from "./qa.js";

const execFileAsync = promisify(execFile);
const port = Number(process.env.PORT ?? 4000);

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

async function readJson(request: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];

  for await (const chunk of request) {
    chunks.push(Buffer.from(chunk));
  }

  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}

async function checkFfmpeg() {
  try {
    const { stdout } = await execFileAsync("ffmpeg", ["-version"]);

    return {
      ok: true,
      version: stdout.split(/\r?\n/)[0] ?? "",
    };
  } catch {
    return { ok: false, version: null };
  }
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

      if (request.method === "GET" && request.url === "/health/ffmpeg") {
        const ffmpeg = await checkFfmpeg();

        sendJson(response, ffmpeg.ok ? 200 : 503, {
          ok: ffmpeg.ok,
          service: "el-michinoticiero-worker",
          ffmpeg,
        });
        return;
      }

      if (request.method === "POST" && request.url === "/qa/validate") {
        const input = (await readJson(request)) as QaInput;
        const result = validateEpisode(input);

        sendJson(response, result.passed ? 200 : 422, {
          ok: result.passed,
          qa: result,
        });
        return;
      }

      sendJson(response, 404, { ok: false, error: "not_found" });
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
