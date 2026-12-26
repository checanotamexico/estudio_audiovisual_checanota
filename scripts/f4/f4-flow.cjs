const { call, assert, fs, sql, crypto, calls } = require("./f4-check.cjs");
fs.mkdirSync("docs/f4", { recursive: true });
const save = () =>
  fs.writeFileSync("docs/f4/acciones.json", JSON.stringify(calls, null, 2));
async function run() {
  const [e] = await call("episodes");
  const ep = "episodes/" + e.id,
    read = (who) => call(ep, undefined, who),
    op = (action, who, extra = {}, status = 200) =>
      call(
        ep + "/" + action,
        { version_id: e.panel_version, ...extra },
        who,
        status,
      );
  let d = await read(1);
  const details = {
    render_id: d.render.id,
    sha256: d.master.sha256,
    confirm: true,
    scope: ["web"],
  };
  if (d.episode.status === "qa_passed")
    await op("approve", 0, { render_id: d.render.id });
  d = await read(1);
  if (!d.signature) {
    const both = await Promise.all([
      op("approvals/final", 0, details, 0),
      op("approvals/final", 1, details, 0),
    ]);
    assert.equal(both.filter((x) => x.signed_at).length, 1);
    assert.equal(both.find((x) => x.error)?.error.code, "ALREADY_SIGNED");
  }
  const a = await read(0),
    b = await read(1);
  assert.deepEqual(a.signature, b.signature);
  assert.ok(a.signature);
  console.log("one signature", a.signature.id);
  save();
}
run().catch((err) => {
  console.log(err.message);
  save();
  process.exitCode = 1;
});
