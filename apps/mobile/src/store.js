import {sameSnapshot} from '../../desktop/src/shared/life-sync.ts'
const openDb=()=>new Promise((resolve,reject)=>{const r=indexedDB.open('lumi-life-mobile',1);r.onupgradeneeded=()=>r.result.createObjectStore('records',{keyPath:'id'});r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)})
export async function all(){const db=await openDb();try{return await new Promise((resolve,reject)=>{const r=db.transaction('records').objectStore('records').getAll();r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)})}finally{db.close()}}
export async function putMany(records){const db=await openDb();try{await new Promise((resolve,reject)=>{const tx=db.transaction('records','readwrite');for(const r of records){const store=tx.objectStore('records'),get=store.get(r.id);get.onsuccess=()=>{const old=get.result;if(!old||r.updatedAt>old.updatedAt||r.updatedAt===old.updatedAt&&r.deleted&&!old.deleted)store.put(r)}};tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error)})}finally{db.close()}}
export const put=record=>putMany([record])
export const make=(type,data,id=crypto.randomUUID())=>({id,type,updatedAt:Date.now(),data})
export const tombstone=record=>({...record,updatedAt:Math.max(Date.now(),record.updatedAt+1),deleted:true,data:null})
export const localDay=(date=new Date())=>[date.getFullYear(),String(date.getMonth()+1).padStart(2,'0'),String(date.getDate()).padStart(2,'0')].join('-')
export const shift=(day,n)=>{const d=new Date(day+'T12:00');d.setDate(d.getDate()+n);return localDay(d)}

export async function applySync(before,records){
 const db=await openDb()
 try{await new Promise((resolve,reject)=>{
  const tx=db.transaction('records','readwrite'),store=tx.objectStore('records'),request=store.getAll()
  let changed=false
  request.onsuccess=()=>{
   if(!sameSnapshot(before,request.result)){changed=true;tx.abort();return}
   // Unchanged records keep their object identity, so only real changes are written.
   const known=new Map(before.map(r=>[r.id,r]))
   for(const r of records)if(known.get(r.id)!==r)store.put(r)
  }
  tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(changed?Error('Local records changed during sync. Local changes kept; retry.'):tx.error)
 })}finally{db.close()}
}
