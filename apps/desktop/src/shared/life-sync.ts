export type SyncType='photo'|'journal'|'water'|'reminder'
export type SyncRecord={id:string;type:SyncType;updatedAt:number;deleted?:boolean;data:Record<string,unknown>|null}
export type SyncConfig={url:string;anon:string;email:string;password:string;passphrase:string}
type CloudRow={record_id:string;version:number;ciphertext:string}
const encoder=new TextEncoder(),decoder=new TextDecoder()
const b64=(a:Uint8Array)=>{let s='';for(let i=0;i<a.length;i+=32768)s+=String.fromCharCode(...a.subarray(i,i+32768));return btoa(s)}
const bytes=(s:string)=>Uint8Array.from(atob(s),c=>c.charCodeAt(0))
async function key(passphrase:string,salt:Uint8Array<ArrayBuffer>){const material=await crypto.subtle.importKey('raw',encoder.encode(passphrase),'PBKDF2',false,['deriveKey']);return crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',salt,iterations:250000},material,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])}
export function validRecord(r:unknown):r is SyncRecord{
 if(!r||typeof r!=='object')return false
 const a=r as SyncRecord
 if(typeof a.id!=='string'||a.id.length<1||a.id.length>120||!['photo','journal','water','reminder'].includes(a.type)||!Number.isSafeInteger(a.updatedAt)||a.updatedAt<0)return false
 if(a.deleted)return a.data===null
 const d=a.data
 if(!d||typeof d!=='object'||typeof d.day!=='string'||!/^\d{4}-\d\d-\d\d$/.test(d.day))return false
 if(a.type==='journal')return ['title','body','book','mood'].every(k=>typeof d[k]==='string')&&String(d.body).length<=30000&&String(d.title).length<=120
 if(a.type==='photo')return ['food','drink','scenery'].includes(String(d.kind))&&['thumb','picture'].every(k=>typeof d[k]==='string'&&String(d[k]).startsWith('data:image/webp;base64,'))&&typeof d.caption==='string'&&(d.original===undefined||d.original===null||typeof d.original==='string'&&/^data:image\/(jpeg|png|webp|avif);base64,/.test(d.original))
 if(a.type==='water')return typeof d.ml==='number'&&d.ml>0&&d.ml<=20000
 return typeof d.title==='string'&&d.title.length<=200&&typeof d.dueAt==='number'&&Number.isFinite(d.dueAt)&&typeof d.done==='boolean'
}
export async function encryptRecord(r:SyncRecord,passphrase:string):Promise<CloudRow>{
 if(!validRecord(r)||passphrase.length<12)throw Error('Invalid sync record or passphrase')
 const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12))
 const k=await key(passphrase,salt),aad=encoder.encode(r.id+':'+r.updatedAt)
 const encrypted=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:aad},k,encoder.encode(JSON.stringify(r)))
 return {record_id:r.id,version:r.updatedAt,ciphertext:[b64(salt),b64(iv),b64(new Uint8Array(encrypted))].join('.')}
}
export async function decryptRecord(row:CloudRow,passphrase:string):Promise<SyncRecord>{
 const parts=row.ciphertext.split('.');if(parts.length!==3)throw Error('Invalid encrypted record')
 const [salt,iv,cipher]=parts.map(bytes)
 const k=await key(passphrase,salt),aad=encoder.encode(row.record_id+':'+row.version)
 const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv,additionalData:aad},k,cipher)
 const r=JSON.parse(decoder.decode(plain))
 if(!validRecord(r)||r.id!==row.record_id||r.updatedAt!==row.version)throw Error('Invalid record')
 return r
}
export function mergeRecords(local:SyncRecord[],remote:SyncRecord[]):SyncRecord[]{
 const map=new Map(local.map(r=>[r.id,r]))
 for(const r of remote){const old=map.get(r.id);if(!old||r.updatedAt>old.updatedAt||r.updatedAt===old.updatedAt&&r.deleted&&!old.deleted)map.set(r.id,r)}
 return [...map.values()]
}
export async function syncRecords(config:SyncConfig,local:SyncRecord[]):Promise<SyncRecord[]>{
 const url=new URL(config.url)
 if(url.protocol!=='https:'||!url.hostname.endsWith('.supabase.co')||url.pathname!=='/'||url.username||url.password||url.search||url.hash)throw Error('Enter the HTTPS Supabase project URL.')
 if(config.passphrase.length<12)throw Error('Use a shared passphrase with at least 12 characters.')
 const base=url.origin,auth=await fetch(base+'/auth/v1/token?grant_type=password',{method:'POST',headers:{apikey:config.anon,'Content-Type':'application/json'},body:JSON.stringify({email:config.email,password:config.password})})
 if(!auth.ok)throw Error('Could not sign in to the sync project.')
 const {access_token}=await auth.json();if(!access_token)throw Error('Sign-in failed.')
 const headers={apikey:config.anon,Authorization:'Bearer '+access_token,'Content-Type':'application/json'}
 const rows:CloudRow[]=[]
 for(let offset=0;;offset+=100){const res=await fetch(base+'/rest/v1/lumi_sync?select=record_id,version,ciphertext&order=record_id',{headers:{...headers,Range:offset+'-'+(offset+99)}});if(!res.ok)throw Error('Sync table unavailable. Check setup.');const page=await res.json() as CloudRow[];rows.push(...page);if(page.length<100)break}
 let remote:SyncRecord[]
 try{remote=await Promise.all(rows.map(row=>decryptRecord(row,config.passphrase)))}catch{throw Error('Could not decrypt existing sync records. Check passphrase; nothing uploaded.')}
 const merged=mergeRecords(local,remote),versions=new Map(remote.map(r=>[r.id,r]))
 for(const r of merged){const previous=versions.get(r.id);if(previous&&previous.updatedAt>=r.updatedAt){if(previous.updatedAt===r.updatedAt&&r.deleted&&!previous.deleted)r.updatedAt++;else continue}const row=await encryptRecord(r,config.passphrase);const res=await fetch(base+'/rest/v1/rpc/lumi_sync_put',{method:'POST',headers,body:JSON.stringify({p_record_id:row.record_id,p_version:row.version,p_ciphertext:row.ciphertext})});if(!res.ok)throw Error('Sync upload stopped. Local records kept; retry to resume.')}
 return merged
}
