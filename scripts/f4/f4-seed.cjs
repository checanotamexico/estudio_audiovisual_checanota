const fs = require("fs"),
  crypto = require("crypto"),
  sql = require("./f4-db.cjs"),
  master = process.argv.includes("--master"),
  env = require(master ? "../../dist/f4-master/env.json" : "./f4env.json");
async function run() {
  for (const name of ["guardia", "respaldo"]) {
    const dest = (master ? "dist/f4-master/" : "dist/f4-") + name + ".json";
    if (master && fs.existsSync(dest)) continue;
    const email = name + "@example.org",
      password = crypto.randomUUID();
    let res = await fetch(env.NEXT_PUBLIC_SUPABASE_URL + "/auth/v1/signup", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email, password }),
    });
    const data = await res.json();
    if (!data.user) throw Error(JSON.stringify([res.status, data.msg]));
    fs.writeFileSync(
      dest,
      JSON.stringify({ email, password, token: data.access_token }),
    );
    sql(
      "insert into profiles(id,role,full_name) values('" +
        data.user.id +
        "','admin','" +
        name +
        "');",
    );
  }
  if (master) return;
  const sha = crypto.createHash("sha256").update(fs.readFileSync("dist/f4video.mp4")).digest("hex");
  const date = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "America/Mexico_City",
  }).format();
  const e = crypto.randomUUID(),
    s = crypto.randomUUID(),
    r = crypto.randomUUID(),
    a = crypto.randomUUID();
  sql(`begin;
 insert into episodes(id,episode_date,status,title,master_sha256) values('${e}','${date}','qa_passed','La ciudad y el agua · Ensayo local','${sha}');
 insert into news_items(episode_id,source_url,headline,content_hash,metadata) values('${e}','https://example.org/agua','Recuperación de agua de lluvia en escuelas','demo','{"status":"approved"}');
 insert into episode_scripts(id,episode_id,content,prompt_version) values('${s}','${e}','{}','local');
 insert into script_segments(script_id,episode_id,segment_number,title,primary_character,characters,tone,duration_seconds,text) values('${s}','${e}',1,'Agua en las aulas','anchor_01','{anchor_01}','informativo',6,'Hoy visitamos una escuela que aprovecha la lluvia para regar su huerto.');
 insert into media_assets(id,episode_id,asset_type,storage_key,sha256) values('${a}','${e}','master','finales/ensayo.mp4','${sha}');
 insert into render_jobs(id,episode_id,status,output_asset_id) values('${r}','${e}','succeeded','${a}');
 insert into qa_results(episode_id,render_job_id,passed,metrics) values('${e}','${r}',true,'{"durationSeconds":6,"silenceEvents":[]}');
 insert into cost_ledger(episode_id,provider,operation,request_id,idempotency_key,estimated_cost) values('${e}','Ensayo','Render','demo','demo',0.21);commit;`);
}
run().catch((e) => { console.error(e.message); process.exitCode=1; });
