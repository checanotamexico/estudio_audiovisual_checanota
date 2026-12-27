const assert=require('node:assert/strict'),fs=require('node:fs'),crypto=require('node:crypto')
const {chromium}=require('../../dist/f4-tools/node_modules/playwright')
const env=require('../../dist/f4-master/env.json')
const {createServerClient}=require('../../apps/web/node_modules/@supabase/ssr')
const user=require('../../dist/f4-master/guardia.json')
const link=require('../../docs/f3/master-linkage.json')
const base='http://127.0.0.1:46203/'
const out='docs/f4/maestro'
const open=process.argv.includes('--open')
async function run(){
 assert.equal(env.NEXT_PUBLIC_SUPABASE_URL,'http://127.0.0.1:46200')
 const cookies=[]
 const client=createServerClient(env.NEXT_PUBLIC_SUPABASE_URL,env.NEXT_PUBLIC_SUPABASE_ANON_KEY,{cookies:{getAll:()=>[],setAll:cs=>cookies.push(...cs)}})
 const {error}=await client.auth.signInWithPassword({email:user.email,password:user.password})
 if(error)throw error
 const browser=await chromium.launch({channel:'chrome',headless:!open})
 try{
 const page=await browser.newPage({viewport:{width:1440,height:1060}})
 page.setDefaultTimeout(210000)
 await page.context().addCookies(cookies.map(({name,value})=>({name,value,url:base})))
 const shot=async(name)=>page.screenshot({path:out+'/'+name+'.png'})
 fs.mkdirSync(out,{recursive:true})
 const response=page.waitForResponse(r=>r.url()===base+'api/v1/episodes/'+link.sourceF2EpisodeId)
 page.on('response',r=>{if(r.status()>=400)console.log('HTTP',r.status(),new URL(r.url()).pathname)})
 await page.goto(base,{waitUntil:'domcontentloaded'})
 if(open){await page.waitForEvent('close',{timeout:0});return}
 const {data:d}=await (await response).json()
 assert.equal(d.master.sha256,link.independentSha256)
 assert.equal(d.render.id,link.renderJobId)
 assert.equal(d.qa.id,link.qaResultId)
 assert.equal(d.qa.passed,true)
 assert.equal(d.episode.episode_date,link.episodeDate)
 assert.equal(d.segments.length,5)
 assert.equal(d.news.length,4)
 assert.equal(d.scripts[0].id,require('../../docs/f2/corrida-gemini-real.json').dossier.currentScriptId)
 console.log('Snapshot OK')
 const video=page.locator('video')
 await video.waitFor()
 const url=await video.getAttribute('src')
 assert.equal(new URL(url).origin,env.R2_ENDPOINT)
 const download=await fetch(url)
 assert.equal(download.status,200)
 const hash=crypto.createHash('sha256')
 let bytes=0
 for await(const chunk of download.body){hash.update(chunk);bytes+=chunk.length}
 const digest=hash.digest('hex')
 assert.equal(digest,link.independentSha256)
 const unsigned=await fetch(url.split('?')[0])
 assert.equal(unsigned.status,403)
 console.log('SHA-256 OK',bytes)
 await page.addStyleTag({content:'nextjs-portal{display:none}'})
 await page.waitForFunction(()=>document.querySelector('video')?.readyState>=1)
 const media=await video.evaluate(v=>({duration:v.duration,width:v.videoWidth,height:v.videoHeight,cues:v.textTracks[0]?.cues?.length}))
 console.log(media)
 assert.ok(Math.abs(media.duration-900)<0.2)
 assert.equal(media.width,1280);assert.equal(media.height,720)
 await page.waitForFunction(()=>document.querySelector('video').textTracks[0]?.cues?.length===193)
 media.cues=193
 const jumps=[]
 for(let i=0;i<5;i++){
  await page.locator('article button').nth(i).click()
  await page.waitForFunction(t=>{const v=document.querySelector('video');return !v.seeking&&v.readyState>=2&&Math.abs(v.currentTime-t)<0.15},i*180)
  jumps.push(await video.evaluate(v=>v.currentTime))
  if(!i){
   await video.evaluate(v=>{v.currentTime=10})
   await page.waitForFunction(()=>{const v=document.querySelector('video');return !v.seeking&&v.readyState>=2})
   await page.evaluate(()=>scrollTo(0,0));await page.waitForTimeout(1800);await shot('panel')
  }
 }
 console.log('Jumps OK')
 await page.locator('article details summary').first().click()
 await page.locator('article').first().scrollIntoViewIfNeeded()
 await shot('guion')
 for(const [name,key] of [['Fuentes','fuentes'],['Costos','costos']]){
  await page.getByRole('button',{name,exact:true}).click()
  await page.locator('nav').evaluate(n=>n.scrollIntoView())
  await shot(key)
 }
 fs.writeFileSync(out+'/verificacion.json',JSON.stringify({episode:d.episode.episode_date,episodeF2:d.episode.id,scriptId:d.scripts[0].id,episodeF3:d.master.metadata.episodeF3,render:d.render.id,qa:d.qa.id,passed:d.qa.passed,sha256:digest,bytes,media,segments:d.segments.length,jumps,news:d.news.length,words:d.master.metadata.words,costs:d.costs,unsignedHTTP:unsigned.status,signed:!!d.signature},null,2))
 }finally{await browser.close()}
}
run().catch(e=>{console.error(e.message.replace(/\?[^\s]+/g,'').slice(0,350));process.exitCode=1})
