import {dispatch} from './dispatch.mjs'
const env=(name:string)=>Deno.env.get(name)||''
const json=(data:unknown,status=200)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}})
const enc=new TextEncoder()
async function safeEqual(a:string,b:string){
 const [x,y]=await Promise.all([a,b].map(v=>crypto.subtle.digest('SHA-256',enc.encode(v))))
 const ax=new Uint8Array(x),ay=new Uint8Array(y);let diff=0
 for(let i=0;i<ax.length;i++)diff|=ax[i]^ay[i]
 return diff===0
}
Deno.serve(async req=>{
 if(req.method!=='POST')return json({error:'Method not allowed'},405)
 const token=env('LUMI_PUSH_CRON_TOKEN')
 if(token.length<32||!await safeEqual(req.headers.get('Authorization')||'','Bearer '+token))return json({error:'Unauthorized'},401)
 try{
  const config={jwk:JSON.parse(env('LUMI_VAPID_PRIVATE_JWK')),publicKey:env('LUMI_VAPID_PUBLIC_KEY'),subject:env('LUMI_VAPID_SUBJECT')}
  if(!config.jwk.d||!config.publicKey||!config.subject)throw Error('Missing VAPID configuration')
  const keys=JSON.parse(env('SUPABASE_SECRET_KEYS')||'{}')
  const key=keys.default||env('SUPABASE_SERVICE_ROLE_KEY')
  if(!key)throw Error('Missing API credentials')
  const headers:Record<string,string>={apikey:key,'Content-Type':'application/json'}
  if(!key.startsWith('sb_secret_'))headers.Authorization='Bearer '+key
  const rpc=async(name:string,body:unknown)=>{
   const res=await fetch(env('SUPABASE_URL')+'/rest/v1/rpc/'+name,{method:'POST',headers,body:JSON.stringify(body),signal:AbortSignal.timeout(10000)})
   if(!res.ok)throw Error('Push queue unavailable')
   return res.status===204?null:await res.json()
  }
  return json(await dispatch(rpc,config))
 }catch{ return json({error:'Push dispatcher failed'},503) }
})
