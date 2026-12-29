import { publicTextEligible } from '../../desktop/src/shared/chat-routing.ts'
import { AI_VOICES, DEFAULT_AI_SETTINGS } from '../../desktop/src/shared/ai-types.ts'
import { personalityPrompt } from '../../desktop/src/main/cognitive/ai-policy.ts'
import { liveSetup } from '../../desktop/src/main/cognitive/gemini-live.ts'
import { TEXT_MODEL } from '../../desktop/src/main/cognitive/gemini.ts'
const json=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}})
const caps={chat:{visitor:20,global:200},live:{visitor:3,global:20}} as const
type Kind=keyof typeof caps
// A single Durable Object per UTC day gives atomic global and visitor limits.
export class QuotaGate {
  private state:any
  constructor(state:any){this.state=state}
  async fetch(req:Request){
    const {kind,id}=await req.json() as {kind:Kind;id:string}
    if(!Object.hasOwn(caps,kind)||!/^[a-f0-9]{64}$/.test(id))return json({},400)
    const storage=this.state.storage
    const ok=await storage.transaction(async(tx:any)=>{
      const g='g:'+kind,u='u:'+kind+':'+id,m='m:'+id+':'+Math.floor(Date.now()/60000)
      const [global,visitor,minute]=await Promise.all([tx.get(g),tx.get(u),tx.get(m)])
      if((global??0)>=caps[kind].global||(visitor??0)>=caps[kind].visitor||(minute??0)>=5)return false
      await tx.put({[g]:(global??0)+1,[u]:(visitor??0)+1,[m]:(minute??0)+1});return true
    })
    if(!await storage.getAlarm())await storage.setAlarm(Date.now()+48*3600000)
    return json({ok},ok?200:429)
  }
  async alarm(){await this.state.storage.deleteAll()}
}
async function boundedJson(req:Request){
  if(!req.body)throw Error('body')
  const reader=req.body.getReader();let size=0;const chunks:Uint8Array[]=[]
  try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>8192)throw Error('size');chunks.push(value)}}finally{await reader.cancel().catch(()=>{})}
  const all=new Uint8Array(size);let at=0;for(const c of chunks){all.set(c,at);at+=c.length}
  return JSON.parse(new TextDecoder().decode(all))
}
async function guestId(ip:string,secret:string,day:string){
  const enc=new TextEncoder(),key=await crypto.subtle.importKey('raw',enc.encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign'])
  return Array.from(new Uint8Array(await crypto.subtle.sign('HMAC',key,enc.encode(day+':'+ip))),v=>v.toString(16).padStart(2,'0')).join('')
}
async function google(env:any,path:string,data:unknown){
  return fetch('https://generativelanguage.googleapis.com/v1beta/'+path,{method:'POST',headers:{'Content-Type':'application/json','x-goog-api-key':env.GEMINI_API_KEY},body:JSON.stringify(data),redirect:'error',signal:AbortSignal.timeout(20000)})
}
export default {
 async fetch(req:Request,env:any){
  const url=new URL(req.url)
  if(!url.pathname.startsWith('/api/'))return env.ASSETS.fetch(req)
  const kind=url.pathname==='/api/ai/chat'?'chat':url.pathname==='/api/ai/live'?'live':null
  if(!kind)return json({error:'Not found'},404)
  if(req.method!=='POST')return json({error:'Method not allowed'},405)
  if(req.headers.get('Origin')&&req.headers.get('Origin')!==url.origin)return json({error:'Origin denied'},403)
  if(!req.headers.get('Content-Type')?.startsWith('application/json'))return json({error:'Invalid content type'},415)
  if(env.AI_ENABLED!=='true'||!env.GEMINI_API_KEY||!env.QUOTA_SECRET||!env.QUOTAS)return json({error:'Online service unavailable'},503)
  let body:any;try{body=await boundedJson(req)}catch{return json({error:'Invalid request'},400)}
  if(!body||typeof body!=='object'||Array.isArray(body)||Object.keys(body).length!==1)return json({error:'Invalid request'},400)
  if(kind==='chat'&&(typeof body.text!=='string'||!publicTextEligible(body.text)))return json({error:'Only general, non-private questions are supported'},403)
  if(kind==='live'&&!AI_VOICES.some(v=>v===body.voice))return json({error:'Invalid voice'},400)
  try{
   const day=new Date().toISOString().slice(0,10),id=await guestId(req.headers.get('CF-Connecting-IP')??'unknown',env.QUOTA_SECRET,day)
   const q=await env.QUOTAS.get(env.QUOTAS.idFromName(day)).fetch('https://quota.internal/',{method:'POST',body:JSON.stringify({kind,id})})
   if(!q.ok)return json({error:'Online limit reached'},q.status===429?429:503)
   if(kind==='chat'){
    const res=await google(env,'models/'+TEXT_MODEL+':generateContent',{systemInstruction:{parts:[{text:personalityPrompt(DEFAULT_AI_SETTINGS)}]},contents:[{role:'user',parts:[{text:body.text}]}],generationConfig:{maxOutputTokens:512,temperature:0.65}})
    if(!res.ok)return json({error:'Online AI unavailable'},res.status===429?429:503)
    const out:any=await res.json(),answer=out.candidates?.[0]?.content?.parts?.filter((p:any)=>!p.thought&&typeof p.text==='string').map((p:any)=>p.text).join('').trim()
    return answer?json({text:answer.slice(0,8000)}):json({error:'No answer'},503)
   }
   const now=Date.now()
   const res=await google(env,'auth_tokens',{uses:1,expireTime:new Date(now+240000).toISOString(),newSessionExpireTime:new Date(now+30000).toISOString(),bidiGenerateContentSetup:liveSetup({...DEFAULT_AI_SETTINGS,voice:body.voice})})
   if(!res.ok)return json({error:'Live unavailable'},res.status===429?429:503)
   const token:any=await res.json()
   return typeof token.name==='string'&&token.name.startsWith('auth_tokens/')?json({token:token.name}):json({error:'Live unavailable'},503)
  }catch{return json({error:'Online service unavailable'},503)}
 }
}
