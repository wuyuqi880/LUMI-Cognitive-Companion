import {test} from 'node:test'
import assert from 'node:assert/strict'
import worker,{QuotaGate} from '../worker/index.mts'
import {openChat} from '../src/chat-engine.mjs'
const request=(path,body,headers={})=>new Request('https://lumi.test/api/ai/'+path,{method:'POST',headers:{'Content-Type':'application/json','CF-Connecting-IP':'192.0.2.1',...headers},body:JSON.stringify(body)})
function environment(){
 const map=new Map();let alarm=null,queue=Promise.resolve()
 const storage={get:async k=>map.get(k),put:async vals=>{for(const [k,v] of Object.entries(vals))map.set(k,v)},getAlarm:async()=>alarm,setAlarm:async t=>{alarm=t},deleteAll:async()=>map.clear(),transaction(fn){const next=queue.then(()=>fn(storage));queue=next.catch(()=>{});return next}}
 const gate=new QuotaGate({storage})
 return {AI_ENABLED:'true',GEMINI_API_KEY:'fake-test-only',QUOTA_SECRET:'fake-test-only',QUOTAS:{idFromName:x=>x,get:()=>({fetch:(url,opts)=>gate.fetch(new Request(url,opts))})}}
}
test('local chat only sends approved general text; task draft stays local',async()=>{
 let count=0;const chat=openChat({cloud:async()=>{count++;return {text:'Public answer'}}})
 await chat.turn('Hello',[]);assert.equal(count,0)
 const publicTurn=await chat.turn('Explain photosynthesis',[],new Date(),true);assert.equal(count,1);assert.equal(publicTurn.reply.text,'Public answer')
 await chat.turn('Remind me to study tomorrow at 5 PM',[],new Date(),true);assert.equal(count,1)
})
test('managed endpoint rejects invalid or private traffic and fails closed',async()=>{
 const env=environment();env.AI_ENABLED='false'
 assert.equal((await worker.fetch(request('chat',{text:'Hello'}),env)).status,503)
 env.AI_ENABLED='true'
 assert.equal((await worker.fetch(request('chat',{text:'My phone is 1234567890'}),env)).status,403)
 assert.equal((await worker.fetch(request('chat',{text:'Hello',model:'other'}),env)).status,400)
 assert.equal((await worker.fetch(request('chat',{text:'Hello'},{Origin:'https://other.test'}),env)).status,403)
 assert.equal((await worker.fetch(request('live',{voice:'invalid'}),env)).status,400)
})
test('text and single-use Live token; atomic minute limit and sanitized failure',async(t)=>{
 const env=environment(),calls=[]
 t.mock.method(globalThis,'fetch',async(url,opts)=>{
  calls.push({url,body:JSON.parse(opts.body)})
  assert.equal(opts.headers['x-goog-api-key'],'fake-test-only')
  return Response.json(url.endsWith('auth_tokens')?{name:'auth_tokens/fake'}:{candidates:[{content:{parts:[{text:'A study answer'}]}}]})
 })
 const chat=await worker.fetch(request('chat',{text:'Explain gravity'}),env)
 assert.deepEqual(await chat.json(),{text:'A study answer'})
 const live=await worker.fetch(request('live',{voice:'Kore'}),env)
 assert.deepEqual(await live.json(),{token:'auth_tokens/fake'})
 assert.equal(calls[1].body.uses,1);assert.equal(calls[1].body.bidiGenerateContentSetup.model,'models/gemini-live-1')
 const results=await Promise.all(Array.from({length:10},()=>worker.fetch(request('chat',{text:'Hello'}),env)))
 assert.equal(results.filter(r=>r.status===200).length,3);assert.equal(results.filter(r=>r.status===429).length,7)
 assert.equal(calls.length,5)
})
