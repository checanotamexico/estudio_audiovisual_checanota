import { test } from 'node:test'
import assert from 'node:assert/strict'
import { productionPlan, castForScript } from './cast.js'
import { ALL_CHARACTER_KEYS } from '../audio/voices.js'
const asset = (kind:string)=>({kind,key:kind,sha:'fixture'})
const rows=ALL_CHARACTER_KEYS.map((key,i)=>({
 cat:'CAT-0'+(i+1),revision:1,payload:{key,name:key,voice:'private-id',bio:'bio',direction:'voice',role:'role',assets:[asset('referencia')]}
}))
test('editorial receives identities without voice identifiers or storage keys',()=>{
 const cast=castForScript(rows)
 assert.equal(cast.length,9)
 assert.ok(cast.every(c=>!('voice' in c)&&!('assets' in c)))
})
test('references cannot replace loops and all five scenes are required',()=>{
 const copy=structuredClone(rows)
 assert.throws(()=>productionPlan(copy),/CAST_LOOP_MISSING/)
 for(const row of copy)row.payload.assets.push(asset('loop'))
 assert.throws(()=>productionPlan(copy),/CAST_SCENE_MISSING/)
 for(let i=1;i<=5;i++)copy[0].payload.assets.push(asset('scene'+i))
 assert.equal(productionPlan(copy).size,13)
})
