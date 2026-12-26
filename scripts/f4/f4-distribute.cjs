const { call, assert, fs, sql, crypto, calls } = require("./f4-check.cjs");
const id = crypto.randomUUID(),
  asset = crypto.randomUUID(),
  render = crypto.randomUUID();
const hash = crypto
  .createHash("sha256")
  .update(fs.readFileSync("dist/f4video.mp4"))
  .digest("hex");
async function run() {
  const version_id = sql(`begin;
insert into episodes(id,episode_date,status,master_sha256,title) values('${id}',(select max(episode_date)+1 from episodes),'qa_passed','${hash}','Distribución de prueba');
insert into media_assets(id,episode_id,asset_type,storage_key,sha256) values('${asset}','${id}','master','finales/ensayo.mp4','${hash}');
insert into render_jobs(id,episode_id,status,output_asset_id) values('${render}','${id}','succeeded','${asset}');
insert into qa_results(episode_id,render_job_id,passed) values('${id}','${render}',true);
select panel_version from episodes where id='${id}';commit;`).trim();
  const ep = "episodes/" + id + "/",
    b = { version_id };
  assert.equal((await call(ep + "qa")).passed, true);
  await call(ep + "distribution/prepare", b, 1, 202);
  assert.equal((await call(ep + "jobs"))[0].operation, "prepare");
  await call(ep + "distribution/publish", { ...b, channels: ["web"] }, 0, 409);
  assert.equal((await call(ep + "distribution")).length, 0);
  await call(ep + "approve", b);
  await call(
    ep + "approvals/final",
    { ...b, confirm: true, sha256: hash, scope: ["web"] },
    1,
    201,
  );
  const key = crypto.randomUUID();
  for (let i = 0; i < 2; i++)
    await call(
      ep + "distribution/publish",
      { ...b, channels: ["web"] },
      0,
      200,
      key,
    );
  const jobs = await call(ep + "distribution", undefined, 1);
  assert.equal(jobs.length, 1);
  assert.equal(jobs[0].status, "queued");
  assert.equal(jobs[0].remote_post_id, null);
  console.log("OK");
}
run()
  .catch((e) => {
    console.log(e.message);
    process.exitCode = 1;
  })
  .finally(() =>
    fs.writeFileSync(
      "docs/f4/distribucion.json",
      JSON.stringify(calls, null, 2),
    ),
  );
