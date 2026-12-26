const { assert, sql, crypto, fs } = require("./f4-check.cjs");
const env = require("./f4env.json");
async function run() {
  const { id, version } = JSON.parse(
    sql(
      "select json_build_object('id',id,'version',panel_version) from episodes where status='scripted' limit 1",
    ),
  );
  const stamp = crypto.randomUUID(),
    url = "http://127.0.0.1:46104/api/v1/webhooks/providers/test";
  const ts = Math.floor(Date.now() / 1000).toString();
  const body = JSON.stringify({
    episode_id: id,
    version_id: version,
    event_id: stamp,
    event: "test.completed",
  });
  const hmac = crypto
    .createHmac("sha256", env.F4_TEST_SECRET)
    .update(ts + "." + body)
    .digest("hex");
  const statuses = [];
  for (const signature of ["bad", hmac, hmac]) {
    const response = await fetch(url, {
      method: "POST",
      body,
      headers: {
        "content-type": "application/json",
        "x-timestamp": ts,
        "x-signature": signature,
      },
    });
    statuses.push(response.status);
  }
  assert.deepEqual(statuses, [401, 200, 200]);
  const rows = sql(
    "select count(*) from panel_requests where episode_id='" +
      id +
      "' and operation='provider' and payload->>'verified'='true' and payload->>'event_id'='" +
      stamp +
      "'",
  ).trim();
  assert.equal(rows, "1");
  fs.writeFileSync(
    "docs/f4/proveedor.json",
    JSON.stringify(
      { path: "webhooks/providers/test", statuses, rows: 1, verified: true },
      null,
      2,
    ),
  );
  console.log("OK");
}
run().catch((e) => {
  console.log(e.message);
  process.exitCode = 1;
});
