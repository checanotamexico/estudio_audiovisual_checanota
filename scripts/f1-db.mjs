import {execFileSync} from 'node:child_process'
import {readFileSync,readdirSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const box='checa-f1-verify'+(process.argv[2]==='pil'?'-pil':'')
const env=[]
const run=(...args)=>execFileSync('docker',['exec',...env,box,...args],{encoding:'utf8'})
const sql=(input,db='postgres')=>execFileSync('docker',['exec','-i',...env,box,'psql','-XAtq','-U','postgres','-v','ON_ERROR_STOP=1',db],{input,encoding:'utf8'})
const read=p=>readFileSync(p,'utf8').trimStart()
let init=`begin; create role anon; create role authenticated; create role service_role bypassrls;
create schema auth; create table auth.users(id uuid primary key);
create function auth.uid() returns uuid language sql as 'select null::uuid';\n`
const dir='supabase/migrations/'
const target='20261226193015_enforce_release.sql'
const migrations=readdirSync(dir).filter(f=>f.endsWith('.sql')).sort()
assert.ok(migrations.includes(target))
for(const file of migrations.slice(0,migrations.indexOf(target)+1)){
 console.log(file)
 if(file===target){
 const local=JSON.parse(sql(init+read('scripts/f1-catalog.sql')+'\ncommit;'))
 init=''
 const remote=JSON.parse(read('docs/f1/remote.json'))
 const diff=(a,b)=>a.filter(x=>!b.some(y=>JSON.stringify(x)===JSON.stringify(y)))
 writeFileSync('docs/f1/diff.json',JSON.stringify({remoteOnly:diff(remote,local),localOnly:diff(local,remote)},null,2))
 }
 init+=read(dir+file)+'\n'
}
sql(init+read('scripts/f1-negative.sql'))
// Run again in the isolated database to include the signed control in the dump.
sql('\\set retain_fixtures 1\n'+read('scripts/f1-negative.sql'))
const grants=JSON.parse(sql(read('scripts/f1-catalog.sql'))).filter(r=>r.kind==='grant')
assert.ok(!grants.some(g=>g.name.endsWith(':anon') || g.name.endsWith(':PUBLIC')))
writeFileSync('docs/f1/target-grants.json',JSON.stringify(grants,null,2))
const start=Date.now()
run('pg_dump','-U','postgres','-Fc','-f','/tmp/f1.dump','postgres')
const dumpMs=Date.now()-start
run('createdb','-U','postgres','restored')
run('pg_restore','-U','postgres','-e','-d','restored','/tmp/f1.dump')
const elapsed=Date.now()-start
const query=String.raw`select format('select %L,count(*),encode(sha256(convert_to(coalesce(string_agg(to_jsonb(t)::text, '''' order by to_jsonb(t)::text),''''),''UTF8'')),''hex'') from public.%I t',tablename,tablename) from pg_tables where schemaname='public' order by 1 \gexec`
const counts=sql(query).trim().split('\n')
assert.deepEqual(sql(query,'restored').trim().split('\n'),counts)
writeFileSync('docs/f1/restore.json',JSON.stringify({elapsed,dumpMs,restoreMs:elapsed-dumpMs,counts},null,2))
