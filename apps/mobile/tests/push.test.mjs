import {test} from 'node:test'
import assert from 'node:assert/strict'
import {futurePushTimes,pushRPC,BackgroundPush} from '../src/background-push.mjs'
import {dueMobileReminders} from '../src/reminder-schedule.mjs'
import {endpointURL,vapidHeader,sendPush,dispatch} from '../supabase/functions/lumi-push/dispatch.mjs'
const now=1700000000000
const reminder=(id,dueAt,done=false)=>({id,type:'reminder',data:{title:'Private title',dueAt,done}})
test('future push schedule contains only deduplicated due times; excludes deleted, completed and distant records',()=>{
 const list=[reminder('a',now+1000),reminder('b',now+1000),reminder('c',now+2000,true),reminder('d',now-1000),reminder('e',now+2592000001),{...reminder('f',now+3000),deleted:true},{type:'task',id:'task:x',data:{task:{due_at:new Date(now+3600000).toISOString(),status:'pending',title:'Private task',reminder_offsets:'[10,30]',sent_offsets:'[30]'}}}]
 assert.deepEqual(futurePushTimes(list,now),[now+1000,now+3000000])
 assert.equal(dueMobileReminders(list,now).length,1)
 assert.equal(JSON.stringify(futurePushTimes(list,now)).includes('Private'),false)
})
test('push RPC only transmits the requested schedule using the authenticated session',async()=>{
 const calls=[]
 await pushRPC({url:'https://test.supabase.co',anon:'public',token:'user'},'lumi_push_replace',{p_device:'test',p_endpoint:'https://web.push.apple.com/test',p_due:[now]},async(u,o)=>{calls.push({u,o});return Response.json(1)})
 assert.equal(calls[0].o.headers.Authorization,'Bearer user')
 assert.deepEqual(JSON.parse(calls[0].o.body),{p_device:'test',p_endpoint:'https://web.push.apple.com/test',p_due:[now]})
})
async function keys(){
 const pair=await crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},true,['sign','verify'])
 return {pair,jwk:await crypto.subtle.exportKey('jwk',pair.privateKey),publicKey:Buffer.from(await crypto.subtle.exportKey('raw',pair.publicKey)).toString('base64url'),subject:'mailto:test@example.invalid'}
}
test('VAPID signature verifies and binds to allowed origin; rejects SSRF and redirect formats',async()=>{
 const c=await keys()
 for(const url of ['http://web.push.apple.com/a','https://web.push.apple.com.evil/a','https://web.push.apple.com@localhost/a','https://127.0.0.1/a','https://web.push.apple.com:444/a','https://web.push.apple.com/a#fragment'])assert.throws(()=>endpointURL(url))
 const header=await vapidHeader('https://web.push.apple.com/test',c.jwk,c.publicKey,c.subject,now)
 const token=header.split('t=')[1].split(',')[0], [a,b,sig]=token.split('.')
 assert.deepEqual(JSON.parse(Buffer.from(b,'base64url')),{aud:'https://web.push.apple.com',exp:Math.floor(now/1000)+43200,sub:c.subject})
 assert.equal(await crypto.subtle.verify({name:'ECDSA',hash:'SHA-256'},c.pair.publicKey,Buffer.from(sig,'base64url'),new TextEncoder().encode(a+'.'+b)),true)
})
test('generic no-payload push, expired endpoint and transient failure handling',async()=>{
 const c=await keys(),job={endpoint:'https://web.push.apple.com/test'}
 assert.equal(await sendPush(job,c,async(u,o)=>{assert.equal(o.redirect,'error');assert.equal(o.body,undefined);assert.equal(o.method,'POST');return new Response(null,{status:201})}),'sent')
 assert.equal(await sendPush(job,c,async()=>new Response(null,{status:410})),'expired')
 assert.equal(await sendPush(job,c,async()=>new Response(null,{status:429})),'retry')
 assert.equal(await sendPush({endpoint:'https://example.com/'},c,async()=>assert.fail('unexpected request')),'dead')
})
test('dispatcher claims and acknowledges isolated queued jobs without reading encrypted records',async()=>{
 const c=await keys(),captured=[],jobs=[{owner:'o',device:'d',due:now,attempt:1,endpoint:'https://web.push.apple.com/test'}]
 const res=await dispatch(async(name,body)=>{captured.push({name,body});return name==='lumi_push_claim'?jobs:null},c,async()=>new Response(null,{status:201}))
 assert.deepEqual(res,{claimed:1,sent:1,retry:0,expired:0,dead:0})
 assert.equal(captured[1].body.p_outcome,'sent')
 assert.equal(captured[1].body.p_attempt,1)
})

test('background subscription opt-in, update, pause and disable with mocked browser and RPC',async t=>{
 const c=await keys(), store=new Map(), calls=[]
 const globals={localStorage:{getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)},window:{Notification:true},Notification:{requestPermission:async()=> 'granted'},fetch:async(u,o)=>{
   calls.push({u,body:JSON.parse(o.body)})
   if(u.includes('/auth/'))return Response.json({access_token:'mock',expires_in:3600})
   if(u.endsWith('lumi_push_public_key'))return Response.json(c.publicKey)
   return Response.json(JSON.parse(o.body).p_due.length)
 }}
 for(const [key,value] of Object.entries(globals)){
   const old=Object.getOwnPropertyDescriptor(globalThis,key)
   Object.defineProperty(globalThis,key,{value,configurable:true,writable:true})
   t.after(()=>old?Object.defineProperty(globalThis,key,old):delete globalThis[key])
 }
 let subscription=null
 const reg={pushManager:{getSubscription:async()=>subscription,subscribe:async options=>subscription={endpoint:'https://web.push.apple.com/test',options,unsubscribe:async()=>{subscription=null;return true}}}}
 const push=new BackgroundPush(), creds={url:'https://test.supabase.co',anon:'public',email:'test@example.invalid',password:'fake'}
 const due=Date.now()+600000
 await push.enable(creds,reg,[reminder('a',due)])
 assert.equal(store.size,1); assert.equal(subscription.endpoint,'https://web.push.apple.com/test')
 assert.deepEqual(calls.at(-1).body.p_due,[due])
 await push.update([]);assert.deepEqual(calls.at(-1).body.p_due,[])
 push.pause();const count=calls.length;await push.update([reminder('b',due)]);assert.equal(calls.length,count)
 await push.refresh({...creds,email:'other@example.invalid'},reg,[reminder('b',due)]);assert.equal(calls.length,count)
 await push.disable(creds,reg);assert.equal(store.size,0);assert.equal(subscription,null);assert.equal(calls.at(-1).body.p_endpoint,null)
})
