const { call, assert, fs, sql, crypto, calls } = require("./f4-check.cjs");
async function run() {
  const episode = crypto.randomUUID(),
    news = crypto.randomUUID(),
    s = crypto.randomUUID(),
    seg = crypto.randomUUID();
  const stamp = crypto.randomUUID();
  const v = sql(`begin;
 insert into episodes(id,episode_date,status) values('${episode}',(select coalesce(max(episode_date),current_date)+1 from episodes),'researching');
 insert into news_items(id,episode_id,source_url,headline,content_hash) values('${news}','${episode}','https://example.org/a','Ensayo local','${stamp}');
 insert into episode_scripts(id,episode_id,content,prompt_version) values('${s}','${episode}','{}','test');
 insert into script_segments(id,script_id,episode_id,segment_number,title,primary_character,characters,tone,duration_seconds,text) values('${seg}','${s}','${episode}',1,'Prueba','anchor_01','{anchor_01}','informativo',6,'Ensayo');
 select panel_version from episodes where id='${episode}';commit;`).trim();
  const b = { version_id: v },
    ep = "episodes/" + episode + "/";
  await call("episodes", undefined, -1, 401);
  const nn = "news/" + news + "/";
  await call(nn + "verify", {
    ...b,
    status: "verified",
    independent_sources: ["https://example.org/b"],
  });
  await call(nn + "approve", b, 1);
  assert.ok((await call("news?status=approved")).some((n) => n.id === news));
  await call(ep + "select-news", { ...b, news_item_ids: [news] }, 1);
  let j = await call(ep + "generate", b, 0, 202);
  const callback = (event, props = {}) =>
    call(
      "webhooks/worker",
      {
        ...b,
        event_id: crypto.randomUUID(),
        episode_id: episode,
        job_id: j.job_id,
        event,
        ...props,
      },
      -2,
    );
  await callback("job.failed", { error: "Prueba de reintento" });
  await call("jobs/" + j.job_id + "/retry", b, 1);
  await callback("qa.completed", { passed: true, segment_id: seg });
  await callback("job.completed");
  assert.equal(
    (await call(ep + "jobs")).find((x) => x.id === j.job_id).attempt,
    2,
  );
  sql("update episodes set status='scripted' where id='" + episode + "'");
  await call(ep + "assemble", b, 0, 202);
  await call(
    "webhooks/providers/test",
    { ...b, event: "test.completed", episode_id: episode, event_id: stamp },
    -2,
  );
  assert.equal(
    sql(
      "select count(*) from panel_requests where episode_id='" +
        episode +
        "' and operation='provider' and payload->>'verified'='true'",
    ).trim(),
    "1",
  );
  assert.equal(
    (await call(ep + "jobs")).find((x) => x.operation === "assemble").state,
    "queued",
  );
}
run()
  .catch((e) => {
    console.log(e.message);
    process.exitCode = 1;
  })
  .finally(() =>
    fs.writeFileSync("docs/f4/editorial.json", JSON.stringify(calls, null, 2)),
  );
