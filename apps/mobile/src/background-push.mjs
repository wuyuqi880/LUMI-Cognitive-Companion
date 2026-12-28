import {mobileReminderCandidates} from './reminder-schedule.mjs'
const STORAGE='lumi-background-push-v1'
export function futurePushTimes(records,now=Date.now()){
 // Timing metadata only. Coalesce notifications that are due at exactly the same time.
 return [...new Set(mobileReminderCandidates(records).map(r=>r.due).filter(d=>Number.isSafeInteger(d)&&d>now&&d<=now+2592000000))].sort((a,b)=>a-b)
}
const scope=c=>new URL(c.url).origin+'\n'+String(c.email).trim().toLowerCase()
const fromB64=s=>Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')+'='.repeat((4-s.length%4)%4)),c=>c.charCodeAt(0))
async function authenticate(c,fetcher=fetch){
 const url=new URL(c.url)
 if(url.protocol!=='https:'||!url.hostname.endsWith('.supabase.co')||url.pathname!=='/'||url.username||url.password||url.search||url.hash)throw Error('Enter the HTTPS Supabase project URL.')
 const res=await fetcher(url.origin+'/auth/v1/token?grant_type=password',{method:'POST',headers:{apikey:c.anon,'Content-Type':'application/json'},body:JSON.stringify({email:c.email,password:c.password})})
 if(!res.ok)throw Error('Background push sign-in failed.')
 const data=await res.json()
 if(!data.access_token)throw Error('Background push sign-in failed.')
 return {url:url.origin,anon:c.anon,token:data.access_token,scope:scope(c),expires:Date.now()+Math.max(0,Number(data.expires_in||3600)-60)*1000}
}
export async function pushRPC(session,name,body,fetcher=fetch){
 const res=await fetcher(session.url+'/rest/v1/rpc/'+name,{method:'POST',headers:{apikey:session.anon,Authorization:'Bearer '+session.token,'Content-Type':'application/json'},body:JSON.stringify(body)})
 if(!res.ok)throw Error('Background push service unavailable. Check setup or reconnect.')
 return res.json()
}
export class BackgroundPush{
 constructor(changed=()=>{}){this.changed=changed;this.session=null;this.queue=Promise.resolve();this.last='';this.message='Background push is off.';this.busy=false
  try{this.device=JSON.parse(localStorage.getItem(STORAGE)||'null')}catch{this.device=null}
  if(this.device)this.message='Background push enabled on this device. Reconnect to update the schedule.'
 }
 note(s){this.message=s;this.changed(s)}
 async enable(c,reg,records){
  if(this.busy)return
  this.busy=true
  try{
   if(!reg?.pushManager||!('Notification'in window))throw Error('Background push requires an installed, supported HTTPS app.')
   if(this.device&&this.device.scope!==scope(c))throw Error('Disable background push with the previous account first.')
   // Request permission from the initiating user gesture before network requests.
   const permission=await Notification.requestPermission()
   if(permission!=='granted')throw Error('Notification permission was not granted.')
   await this.queue
   const session=await authenticate(c)
   const key=await pushRPC(session,'lumi_push_public_key',{})
   if(typeof key!=='string'||!/^[A-Za-z0-9_-]{87}$/.test(key))throw Error('Background push service is not configured.')
   const bytes=fromB64(key)
   let sub=await reg.pushManager.getSubscription()
   if(sub&&sub.options.applicationServerKey){
    const old=new Uint8Array(sub.options.applicationServerKey)
    if(old.length!==bytes.length||old.some((b,i)=>b!==bytes[i]))throw Error('Existing push subscription uses a different key. Disable it first.')
   }
   const created=!sub
   if(!sub)sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:bytes})
   const device={id:this.device?.id||crypto.randomUUID(),scope:session.scope}
   try{
    const times=futurePushTimes(records)
    if(times.length>128)throw Error('Too many reminders in the next 30 days. Reduce the schedule first.')
    const count=await pushRPC(session,'lumi_push_replace',{p_device:device.id,p_endpoint:sub.endpoint,p_due:times})
    this.device=device;localStorage.setItem(STORAGE,JSON.stringify(device));this.session=session;this.endpoint=sub.endpoint;this.last=JSON.stringify(times);this.note('Background push enabled. '+count+' scheduled.')
   }catch(err){if(created)await sub.unsubscribe().catch(()=>{});throw err}
  }finally{this.busy=false}
 }
 async disable(c,reg){
  if(this.busy)return
  this.busy=true
  try{
   await this.queue
   if(this.device){
    if(this.device.scope!==scope(c))throw Error('Use the account originally used for background push.')
    const session=await authenticate(c)
    await pushRPC(session,'lumi_push_replace',{p_device:this.device.id,p_endpoint:null,p_due:[]})
   }
   this.device=null;this.session=null;this.last='';localStorage.removeItem(STORAGE)
   const sub=await reg?.pushManager?.getSubscription()
   if(sub)await sub.unsubscribe()
   this.note('Background push disabled.')
  }finally{this.busy=false}
 }
 pause(){this.session=null;this.last='';if(this.device)this.note('Background push schedule remains registered. Reconnect to update or disable it.')}
 async refresh(c,reg,records){
  if(!this.device||this.busy)return
  if(this.device.scope!==scope(c)){this.pause();return}
  try{
   const sub=await reg?.pushManager?.getSubscription()
   if(!sub){this.note('Push subscription missing. Enable background push again.');return}
   if(!this.session||this.session.scope!==this.device.scope||this.session.expires<=Date.now())this.session=await authenticate(c)
   this.endpoint=sub.endpoint;this.last='';await this.update(records)
  }catch(err){this.note(err.message||'Background push needs reconnection.')}
 }
 update(records){
  if(!this.device||!this.session||this.busy)return Promise.resolve()
  const session=this.session, times=futurePushTimes(records),snapshot=JSON.stringify(times)
  this.queue=this.queue.catch(()=>{}).then(async()=>{
   if(!this.device||this.session!==session||this.busy||this.last===snapshot)return
   if(this.session.expires<=Date.now()){this.note('Background push schedule needs reconnection.');return}
   if(times.length>128){this.note('Too many upcoming reminders; background schedule not updated.');return}
   try{const count=await pushRPC(this.session,'lumi_push_replace',{p_device:this.device.id,p_endpoint:this.endpoint,p_due:times});this.last=snapshot;this.note('Background push enabled. '+count+' scheduled.')}
   catch(err){this.note('Background schedule not updated. Reconnect when online.')}
  })
  return this.queue
 }
}
