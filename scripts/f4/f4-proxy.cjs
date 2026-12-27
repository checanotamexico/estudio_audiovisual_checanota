const http = require("node:http"),
  fs = require("fs"),
  { spawn } = require("child_process"),
  { Duplex } = require("stream");
const master = process.argv.includes("--master");
const media = master ? require("./real-media.cjs") : null;
http
  .createServer(async (req, res) => {
    const auth = req.url.startsWith("/auth/v1/");
    if (!auth && !req.url.startsWith("/rest/v1/")) {
      const realFile = master ? await media(req).catch(() => null) : null;
      if (master && !realFile) {
        res.writeHead(403);
        return res.end();
      }
      if (realFile || (
        req.url.startsWith("/f4-local/") &&
        (req.url.includes("X-Amz-Signature=") ||
          req.headers.authorization?.startsWith("AWS4-HMAC-SHA256"))
      )) {
        const file = realFile || (req.url.startsWith("/f4-local/finales/v2.mp4")
          ? "dist/f4v2.mp4"
          : "dist/f4video.mp4");
        const size = fs.statSync(file).size;
        const match = req.headers.range?.match(/^bytes=(\d+)-(\d*)$/);
        const start = match ? Number(match[1]) : 0,
          end = match?.[2] ? Math.min(size - 1, Number(match[2])) : size - 1;
        if (start > end) {
          res.writeHead(416);
          return res.end();
        }
        res.setHeader("Accept-Ranges", "bytes");
        if (match) {
          res.statusCode = 206;
          res.setHeader(
            "Content-Range",
            "bytes " + start + "-" + end + "/" + size,
          );
        }
        res.setHeader("Content-Length", end - start + 1);
        res.setHeader("content-type", "video/mp4");
        return fs.createReadStream(file, { start, end }).pipe(res);
      }
      res.writeHead(404);
      return res.end();
    }
    const client = http.request(
      {
        method: req.method,
        path: req.url.replace(/^\/(auth|rest)\/v1/, "") || "/",
        headers: { ...req.headers, connection: "close" },
        createConnection() {
          const p = spawn(
            "docker",
            [
              "exec",
              "-i",
              master ? "checa-master-db" : "checa-f4-db",
              "busybox",
              "nc",
              (master ? "checa-master-" : "checa-f4-") + (auth ? "auth" : "rest"),
              auth ? "9999" : "3000",
            ],
            { windowsHide: true },
          );
          const stream = Duplex.from({ readable: p.stdout, writable: p.stdin });
          stream.setTimeout =
            stream.setNoDelay =
            stream.setKeepAlive =
              () => stream;
          return stream;
        },
      },
      (response) => {
        res.writeHead(response.statusCode, response.headers);
        response.pipe(res);
      },
    );
    client.on("error", (e) => {
      console.log(e.message);
      res.writeHead(502);
      res.end();
    });
    req.pipe(client);
  })
  .listen(master ? 46200 : 46100, "127.0.0.1");
