const { fs, sql, crypto } = require("./f4-check.cjs");
const id = crypto.randomUUID(),
  asset = crypto.randomUUID(),
  r = crypto.randomUUID();
const hash = crypto
  .createHash("sha256")
  .update(fs.readFileSync("dist/f4video.mp4"))
  .digest("hex");
const date = sql(`begin;
insert into episodes(id,episode_date,status,master_sha256,title) values('${id}',(select max(episode_date)+1 from episodes),'qa_failed','${hash}','Prueba de QA · Ensayo local');
insert into media_assets(id,episode_id,asset_type,storage_key,sha256) values('${asset}','${id}','master','finales/ensayo.mp4','${hash}');
insert into render_jobs(id,episode_id,status,output_asset_id) values('${r}','${id}','succeeded','${asset}');
insert into qa_results(episode_id,render_job_id,passed,blocking_failures,metrics) values('${id}','${r}',false,'["silence_over_3_seconds"]','{"silenceEvents":[{"startSeconds":2,"durationSeconds":4}]}');
select episode_date from episodes where id='${id}';commit;`).trim();
require("child_process").execFileSync(
  process.execPath,
  ["dist/f4-browser.cjs", "guardia", date],
  { stdio: "inherit" },
);
