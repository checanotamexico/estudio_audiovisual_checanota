import {execFileSync} from 'node:child_process'
import assert from 'node:assert/strict'
import {writeFileSync} from 'node:fs'
const box='checa-f1-verify'+(process.argv[2]==='pil'?'-pil':'')
const docker=(input,...args)=>execFileSync('docker',['exec','-i',box,...args],{input,encoding:'utf8'})
const sql=q=>docker(q,'psql','-U','postgres','-XAtq','-v','ON_ERROR_STOP=1').trim()
const id=sql("insert into episodes(episode_date,status,master_sha256) values('2100-01-01','qa_passed',repeat('a',64)) returning id;")
assert.match(id,/^[0-9a-f-]{36}$/)
try{
 sql(`with asset as (
 insert into media_assets(episode_id,asset_type,storage_key,sha256)
 values('${id}','master','finales/pil-01.mp4',repeat('a',64)) returning id
 ), render as (
 insert into render_jobs(episode_id,status,output_asset_id)
 select '${id}','succeeded',id from asset returning id)
 insert into qa_results(episode_id,render_job_id,passed) select '${id}',id,true from render;`)
 const state=()=>sql(`select status,
 (select count(*) from episode_approvals where episode_id=c.id),
 (select count(*) from publication_signatures where episode_id=c.id),
 (select count(*) from distribution_jobs where episode_id=c.id),
 (select count(remote_post_id) from distribution_jobs where episode_id=c.id),
 (select count(*) from audit_logs where entity_id=c.id::text)
 from release_candidate c where id='${id}'`)
 assert.equal(state(),'qa_passed|0|0|0|0|0')
 const body=JSON.stringify({p_episode_id:id,p_channel:'web',p_artifact_sha256:'a'.repeat(64),p_idempotency_key:'blocked-http'})
 const request=['POST /rpc/queue_distribution HTTP/1.1','Host: localhost','Connection: close','Content-Type: application/json','Content-Length: '+body.length,'',body].join('\r\n')
 const response=docker(request,'busybox','nc','-w','8','127.0.0.1','3000')
 assert.match(response,/HTTP\/1\.1 409 /)
 assert.match(response,/"message"\s*:\s*"PUBLISH_BLOCKED"/)
 assert.match(response,/"code"\s*:\s*"PT409"/)
 assert.equal(state(),'qa_passed|0|0|0|0|0')
 writeFileSync('docs/f1/http.json',JSON.stringify({test:'PIL-01',environment:'local isolated',endpoint:'POST /rpc/queue_distribution',role:'service_role',statusBeforeAndAfter:'qa_passed',approvals:0,signatures:0,http:409,error:'PUBLISH_BLOCKED',jobs:0,remotePostIds:0,auditRows:0},null,2))
} finally {
 sql("delete from episodes where id='"+id+"'")
}
