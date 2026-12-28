const hosts=new Set(['web.push.apple.com','fcm.googleapis.com','updates.push.services.mozilla.com'])
const b64=a=>btoa(String.fromCharCode(...new Uint8Array(a))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'')
const enc=new TextEncoder()
export function endpointURL(value){
 if(typeof value!=='string'||value.length>2048||!/^https:\/\/(web\.push\.apple\.com|fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com)\/[^\s#]+$/.test(value))throw Error('Unsupported push endpoint')
 const u=new URL(value)
 if(!hosts.has(u.hostname)||u.username||u.password||u.port||u.hash||u.protocol!=='https:'||u.pathname==='/')throw Error('Unsupported push endpoint')
 return u
}
export async function vapidHeader(endpoint,jwk,publicKey,subject,now=Date.now()){
 const origin=endpointURL(endpoint).origin
 if(!/^mailto:[^\s@]+@[^\s@]+$/.test(subject)||!/^[A-Za-z0-9_-]{87}$/.test(publicKey))throw Error('Invalid VAPID config')
 const key=await crypto.subtle.importKey('jwk',jwk,{name:'ECDSA',namedCurve:'P-256'},false,['sign'])
 const data=b64(enc.encode(JSON.stringify({typ:'JWT',alg:'ES256'})))+'.'+b64(enc.encode(JSON.stringify({aud:origin,exp:Math.floor(now/1000)+43200,sub:subject})))
 const sig=await crypto.subtle.sign({name:'ECDSA',hash:'SHA-256'},key,enc.encode(data))
 return 'vapid t='+data+'.'+b64(sig)+', k='+publicKey
}
const tokenCache=new Map()
async function cachedAuthorization(endpoint,config){
 const id=endpoint.origin+'\n'+config.publicKey+'\n'+config.subject
 const now=Date.now(),cached=tokenCache.get(id)
 if(cached&&cached.until>now)return cached.value
 if(tokenCache.size>=32)tokenCache.clear()
 const value=vapidHeader(endpoint.href,config.jwk,config.publicKey,config.subject,now)
 tokenCache.set(id,{until:now+3600000,value})
 try{return await value}catch(err){tokenCache.delete(id);throw err}
}
export async function sendPush(job,config,fetcher=fetch){
 let endpoint,authorization
 try{endpoint=endpointURL(job.endpoint)}catch{return 'dead'}
 try{authorization=await cachedAuthorization(endpoint,config)}catch{ return 'retry' }
 try{
  const res=await fetcher(endpoint.href,{method:'POST',redirect:'error',headers:{Authorization:authorization,TTL:'3600',Urgency:'normal'},signal:AbortSignal.timeout(8000)})
  if(res.ok)return 'sent'
  if(res.status===404||res.status===410)return 'expired'
  return res.status===429||res.status>=500||res.status===401||res.status===403?'retry':'dead'
 }catch{return 'retry'}
}
export async function dispatch(rpc,config,fetcher=fetch){
 const jobs=await rpc('lumi_push_claim',{})
 if(!Array.isArray(jobs)||jobs.length>20)throw Error('Invalid job response')
 const outcomes=await Promise.all(jobs.map(async job=>{
  const outcome=await sendPush(job,config,fetcher)
  await rpc('lumi_push_finish',{p_owner:job.owner,p_device:job.device,p_due:job.due,p_attempt:job.attempt,p_endpoint:job.endpoint,p_outcome:outcome})
  return outcome
 }))
 return {claimed:jobs.length,sent:outcomes.filter(x=>x==='sent').length,retry:outcomes.filter(x=>x==='retry').length,expired:outcomes.filter(x=>x==='expired').length,dead:outcomes.filter(x=>x==='dead').length}
}
