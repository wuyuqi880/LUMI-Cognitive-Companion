const HOST='https://muddy-pine-fbde.wuyuqi880.workers.dev'
async function request(path:string,body:unknown,signal?:AbortSignal):Promise<any>{
  const origin=typeof location!=='undefined'&&location.protocol==='https:'?location.origin:HOST
  const res=await fetch(origin+'/api/ai/'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),cache:'no-store',signal:signal?AbortSignal.any([signal,AbortSignal.timeout(25000)]):AbortSignal.timeout(25000)})
  if(!res.ok)throw Error(res.status===429?'Online AI limit reached. Local task tools still work.':res.status===403?'This message cannot be sent to online AI.':'Online AI is temporarily unavailable. Local tools still work.')
  return res.json()
}
export async function managedChat(text:string,signal?:AbortSignal):Promise<{text:string;usage:{};proposal?:unknown}>{
  const result=await request('chat',{text},signal)
  if(typeof result.text!=='string'||!result.text.trim())throw Error('Online AI returned no answer.')
  return {text:result.text,usage:{}}
}
export async function managedLiveToken(voice:string,signal?:AbortSignal):Promise<string>{
  const result=await request('live',{voice},signal)
  if(typeof result.token!=='string'||!result.token.startsWith('auth_tokens/'))throw Error('Live is temporarily unavailable.')
  return result.token
}
