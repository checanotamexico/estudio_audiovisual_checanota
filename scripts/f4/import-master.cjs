const fs=require("node:fs"),crypto=require("node:crypto"),assert=require("node:assert/strict")
const {execFileSync}=require("node:child_process")
assert.ok(process.argv.includes("--master"),"Use --master with the isolated database")
const sql=require("./f4-db.cjs")
const link=require("../../docs/f3/master-linkage.json")
const {dossier:d,model}=require("../../docs/f2/corrida-gemini-real.json")
const qa=require("../../dist/f3-master-2026-12-30/qa-report.json")
const env=require("../../dist/f4-master/env.json")
const files=link.conservedFiles
const id=d.episode.id
const quote=s=>"'"+String(s).replaceAll("'","''")+"'"
const json=value=>quote(JSON.stringify(value))+"::jsonb"
async function run(){
 assert.equal(env.NEXT_PUBLIC_SUPABASE_URL,"http://127.0.0.1:46200")
 assert.equal(link.sourceF2EpisodeId,id)
 assert.equal(link.sourceF2Model,model)
 assert.equal(link.episodeDate,d.episode.episode_date)
 assert.equal(link.scriptVersion,d.scripts.find(s=>s.id===d.currentScriptId&&s.is_current).version)
 assert.equal(d.currentSegments.length,5)
 assert.ok(d.currentSegments.every(s=>s.script_id===d.currentScriptId&&s.episode_id===id&&s.source_news_ids.every(n=>d.newsItems.some(item=>item.id===n))))
 const words=d.currentSegments.flatMap(s=>s.dialogue).map(line=>line.text).join(" ").trim().split(/\s+/).length
 assert.equal(words,link.sourceF2Words)
 const hash=crypto.createHash("sha256")
 for await(const chunk of fs.createReadStream(files.masterMp4))hash.update(chunk)
 const digest=hash.digest("hex")
 assert.equal(digest,link.independentSha256)
 assert.ok(fs.readFileSync(files.sha256File,"utf8").includes(digest))
 const srt=fs.readFileSync(files.subtitlesSrt,"utf8").replace(/^\uFEFF/,"").replaceAll("\r\n","\n")
 const cues=srt.match(/ --> /g).length
 const captionsVtt="WEBVTT\n\n"+srt.replace(/(\d\d:\d\d:\d\d),(\d{3})/g,"$1.$2")
 assert.equal(cues,link.srtCueCount)
 const probe=JSON.parse(execFileSync("ffprobe",["-v","error","-show_entries","stream=codec_type,width,height,avg_frame_rate:format=duration","-of","json",files.masterMp4]))
 const video=probe.streams.find(v=>v.codec_type==="video")
 assert.equal(video.width,qa.metrics.width)
 assert.equal(video.height,qa.metrics.height)
 assert.equal(video.avg_frame_rate,"30/1")
 assert.ok(probe.streams.some(v=>v.codec_type==="audio"))
 assert.ok(Math.abs(Number(probe.format.duration)-qa.metrics.durationSeconds)<0.01)
 assert.ok(qa.passed&&qa.blockingFailures.length===0)
 const found=sql("select id||':'||coalesce(master_sha256,'') from episodes where episode_date="+quote(link.episodeDate)).trim()
 if(found){
   assert.equal(found,id+":"+digest)
   const asset=sql(`update media_assets set metadata=metadata||${json({captionsVtt})}
     where episode_id=${quote(id)} and sha256=${quote(digest)} and storage_key=${quote(link.storageKeys.maestro)} returning id;`).trim()
   assert.match(asset,/^[a-f0-9-]{36}$/)
   console.log("Already linked",found);return
 }
 const rows={episodes:[d.episode],news_items:d.newsItems,editorial_selections:d.editorialSelections,episode_scripts:d.scripts,script_segments:d.segments,script_claims:d.claims,job_runs:d.jobRuns,cost_ledger:d.costLedger,audit_logs:d.auditLogs}
 const inserts=Object.entries(rows).map(([table,values])=>"insert into "+table+" select * from jsonb_populate_recordset(null::"+table+","+json(values)+");").join("\n")
 const asset=crypto.randomUUID()
 const origin={episodeF2:id,episodeF3:link.episodeId,model,scriptVersion:link.scriptVersion,sha256:digest,words,cues,renderJob:link.renderJobId,qaResult:link.qaResultId}
 const Q=quote
 sql(`begin;
 set local standard_conforming_strings=on;
 ${inserts}
 update episodes set status='rendering' where id=${Q(id)};
 insert into media_assets(id,episode_id,asset_type,storage_key,sha256,duration_seconds,metadata)
 values(${Q(asset)},${Q(id)},'master',${Q(link.storageKeys.maestro)},${Q(digest)},${Number(probe.format.duration)},${json({...origin,captionsVtt})});
 insert into render_jobs(id,episode_id,status,output_asset_id,panel_version,resolution)
 values(${Q(link.renderJobId)},${Q(id)},'succeeded',${Q(asset)},${Q(d.episode.panel_version)},'1280x720');
 insert into qa_results(id,episode_id,render_job_id,passed,blocking_failures,metrics)
 values(${Q(link.qaResultId)},${Q(id)},${Q(link.renderJobId)},true,'[]',${json(qa.metrics)});
 update episodes set status='qa_passed',master_sha256=${Q(digest)} where id=${Q(id)};
 insert into audit_logs(request_id,action,entity_type,entity_id,metadata)
 values(${Q(crypto.randomUUID())},'master_linked','episode',${Q(id)},${json(origin)});
 commit;`)
 console.log("Linked",origin)
}
run().catch(e=>{console.error(e.message.slice(0,350));process.exitCode=1})
