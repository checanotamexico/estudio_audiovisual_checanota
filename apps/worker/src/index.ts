import { execFile } from "node:child_process";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { promisify } from "node:util";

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

async function checkFfmpeg() {
  try {
    const { stdout } = await execFileAsync("ffmpeg", ["-version"]);

    const firstLine = stdout.split(/\r?\n/)[0] ?? "";

    return {
      ok: true,
      version: firstLine,
    };
  } catch {
    return {
      ok: false,
      version: null,
    };
  }
}

const server = createServer(
  async (request: IncomingMessage, response: ServerResponse) => {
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

    sendJson(response, 404, {
      ok: false,
      error: "not_found",
    });
  },
);

server.listen(port, () => {
  console.log(`Worker escuchando en http://localhost:${port}`);
});
