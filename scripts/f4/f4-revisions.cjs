const { call, assert, fs, sql, crypto, calls } = require("./f4-check.cjs");
async function run() {
  const [e] = await call("episodes"),
    id = e.id,
    path = "episodes/" + id,
    read = (who) => call(path, undefined, who);
  let d = await read(0);
  const baseline = d.master.sha256;
  const act = (action, who, extra = {}, code = 200) =>
    call(
      path + "/" + action,
      { version_id: d.episode.panel_version, ...extra },
      who,
      code,
    );
  const versions = [];
  const record = () => {
    versions.push({
      revision: d.episode.panel_revision,
      status: d.episode.status,
      hash: d.master?.sha256 || null,
      qa: d.qa?.passed ?? null,
      signed: !!d.signature,
    });
  };
  record();
  for (const who of [0, 1]) {
    await act("hold", who, {
      reason: "Revisión de la fuente por " + (who ? "respaldo" : "guardia"),
    });
    d = await read(1 - who);
    assert.equal(d.episode.status, "held");
    assert.ok(!d.signature);
    record();
    await act("release", who, { reason: "Fuente comprobada" });
    await act("approve", who);
    await act(
      "approvals/final",
      who,
      { confirm: true, scope: ["web"], sha256: baseline },
      201,
    );
    d = await read(1 - who);
    assert.ok(d.signature);
    record();
  }
  for (const scope of ["segment", "full"]) {
    const old = d.episode.panel_version;
    await act(
      "regenerate",
      scope === "full" ? 1 : 0,
      {
        scope,
        segment_id: scope === "segment" ? d.segments[0].id : null,
        reason:
          scope === "segment"
            ? "Ajustar la primera cápsula"
            : "Rehacer la edición completa",
      },
      202,
    );
    d = await read(1);
    assert.notEqual(d.episode.panel_version, old);
    assert.ok(!d.qa && !d.master && !d.signature);
    record();
    await act("approve", 0, {}, 409);
    await act("distribution/publish", 1, { channels: ["web"] }, 409);
    await act(
      "approvals/final",
      0,
      { version_id: old, confirm: true, scope: ["web"], sha256: baseline },
      409,
    );
    if (scope === "full") break;
    const r = crypto.randomUUID(),
      asset = crypto.randomUUID(),
      v = d.episode.panel_version;
    const hash = crypto
      .createHash("sha256")
      .update(fs.readFileSync("dist/f4v2.mp4"))
      .digest("hex");
    sql(`begin;
  insert into media_assets(id,episode_id,asset_type,storage_key,sha256) values('${asset}','${id}','master','finales/v2.mp4','${hash}');
  insert into render_jobs(id,episode_id,status,output_asset_id,panel_version) values('${r}','${id}','succeeded','${asset}','${v}');
  insert into qa_results(episode_id,render_job_id,passed,blocking_failures,metrics) values('${id}','${r}',false,'["silence_over_3_seconds"]','{"silenceEvents":[{"startSeconds":2,"durationSeconds":4}]}');
  update episodes set status='qa_failed',master_sha256='${hash}' where id='${id}';commit;`);
    d = await read(0);
    assert.equal(d.qa.passed, false);
    record();
  }
  const last = await read(0);
  assert.deepEqual(d.episode, last.episode);
  fs.writeFileSync("docs/f4/versiones.json", JSON.stringify(versions, null, 2));
  const audit = sql(
    `select json_agg(row_to_json(a)) from (select l.action,l.created_at,p.full_name actor,l.metadata->>'reason' reason,l.metadata->>'revision' previous_revision,l.request_id from audit_logs l left join profiles p on p.id=l.actor_id where l.entity_id='${id}' order by l.created_at) a`,
  );
  fs.writeFileSync(
    "docs/f4/auditoria.json",
    JSON.stringify(JSON.parse(audit), null, 2),
  );
}
run()
  .catch((e) => {
    console.log(e.message);
    process.exitCode = 1;
  })
  .finally(() =>
    fs.writeFileSync("docs/f4/revision.json", JSON.stringify(calls, null, 2)),
  );
