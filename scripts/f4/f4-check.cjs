const fs = require("fs"),
  assert = require("node:assert/strict"),
  crypto = require("crypto"),
  sql = require("./f4-db.cjs");
const tokens = ["guardia", "respaldo"].map(
  (name) => require("./f4-" + name + ".json").token,
);
const base = "http://127.0.0.1:46103/api/v1/";
const calls = [];
async function call(
  path,
  body,
  who = 0,
  code = 200,
  key = crypto.randomUUID(),
) {
  const raw = JSON.stringify(body),
    headers = { "content-type": "application/json", "Idempotency-Key": key };
  if (who >= 0) headers.authorization = "Bearer " + tokens[who];
  if (who === -2) {
    const ts = Math.floor(Date.now() / 1000).toString();
    const env = require("./f4env.json");
    headers["x-timestamp"] = ts;
    headers["x-signature"] = crypto
      .createHmac(
        "sha256",
        path.startsWith("webhooks/providers/")
          ? env.F4_TEST_SECRET
          : env.F4_WORKER_SECRET,
      )
      .update(ts + "." + raw)
      .digest("hex");
  }
  const res = await fetch(base + path, {
    headers,
    method: body ? "POST" : "GET",
    body: raw,
  });
  const x = await res
    .json()
    .catch(() => ({ error: { code: "invalid response" } }));
  console.log(path, res.status, x.error?.code || "");
  calls.push({
    path,
    status: res.status,
    actor: ["guardia", "respaldo"][who] || "internal",
    code: x.error?.code,
  });
  if (code) assert.equal(res.status, code);
  return x.data ?? x;
}
module.exports = { call, sql, calls, assert, crypto, fs };
if (require.main === module)
  (async () => {
    let [e] = await call("episodes");
    let d = await call("episodes/" + e.id, undefined, 1);
    console.log(d.episode.status, !!d.preview);
  })();
