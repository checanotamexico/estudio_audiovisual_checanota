import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import ts from 'typescript'
import { createHash } from 'node:crypto'
import { Readable } from 'node:stream'

test('R2 hashes all chunks and rejects an altered object', async()=>{
  const source = readFileSync('src/lib/master.ts','utf8')
  const {outputText} = ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}})
  const exports = {}
  let destroyed = 0
  const sdk = {
    S3Client: class {
      send(command) {
        assert.equal(command.Key,'finales/test')
        return {Body:Readable.from([Buffer.from('ab'),Buffer.from('c')])}
      }
      destroy(){destroyed++}
    },
    GetObjectCommand: class {constructor({Key}){this.Key=Key}}
  }
  Function('exports','require','process',outputText)(exports,key=>key==='node:crypto'?{createHash}:sdk,
    {env:{R2_ENDPOINT:'local',R2_ACCESS_KEY_ID:'fixture',R2_SECRET_ACCESS_KEY:'fixture',R2_BUCKET_NAME:'test'}})
  assert.equal(await exports.verifyMaster('finales/test',createHash('sha256').update('abc').digest('hex')),true)
  assert.equal(await exports.verifyMaster('finales/test','a'.repeat(64)),false)
  assert.equal(destroyed,2)
})

function route(action, user, role, candidate, verified) {
  const source = readFileSync('src/app/api/episodes/[id]/'+action+'/route.ts','utf8')
  const { outputText } = ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}})
  const exports = {}
  const calls = []
  const chain = data=>({select(){return this},eq(){return this},single(){return {data}}})
  const mocks = {
    'next/server':{NextResponse:Response},
    '@/lib/supabase-server':{createSupabaseServerClient:()=>({
      auth:{getUser:()=>({data:{user}})},from:()=>chain({role,is_active:true})
    })},
    '@/lib/master':{verifyMaster:()=>verified},
    '@supabase/supabase-js':{createClient:()=>({
      from:()=>chain(candidate),rpc:name=>{calls.push(name);return {data:{}}}
    })}
  }
  Function('exports','require','process',outputText)(exports,key=>mocks[key],{env:{NEXT_PUBLIC_SUPABASE_URL:'local',SUPABASE_SERVICE_ROLE_KEY:'fixture'}})
  return {calls,post:()=>exports.POST({json:async()=>({artifactSha256:'a'.repeat(64)})},{params:{id:'fixture'}})}
}
for(const action of ['approve','hold','sign']){
  for(const [user,status] of [[null,401],[{id:'ordinary'},403]]) test(action+' '+status,async()=>{
    const r=route(action,user,'viewer')
    assert.equal((await r.post()).status,status)
    assert.deepEqual(r.calls,[])
  })
}
const valid={status:'approved',sha256:'a'.repeat(64),render_id:'r',storage_key:'finales/test'}
for(const [label,candidate,verified] of [['missing',null,true],['unapproved',{...valid,status:'pending_approval'},true],['hash',{...valid,sha256:'b'.repeat(64)},true],['R2 mismatch',valid,false],['valid',valid,true]]){
 test(label,async()=>{
   const r=route('sign',{id:'admin'},'admin',candidate,verified)
   assert.equal((await r.post()).status,label==='valid'?200:422)
   assert.deepEqual(r.calls,label==='valid'?['sign_episode']:[])
 })
}
