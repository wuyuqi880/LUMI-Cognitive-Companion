// The person's own Gemini key, for Live. It stays in this browser: it is in no sync, no backup and
// no log, and no page shows it again. It has a store of its own, so clearing it touches no record.
import {AI_VOICES,DEFAULT_AI_SETTINGS} from '../../desktop/src/shared/ai-types.ts'
import {localDay} from './store.js'

export const voices=AI_VOICES
export const dailyTalks=DEFAULT_AI_SETTINGS.dailyLimit
const cipher={name:'AES-GCM',length:256}
let kept=false
export const hasKey=()=>kept

const openDb=()=>new Promise((resolve,reject)=>{const r=indexedDB.open('lumi-cloud-key',1);r.onupgradeneeded=()=>r.result.createObjectStore('kept');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)})
async function store(mode,work){
  const db=await openDb()
  try{return await new Promise((resolve,reject)=>{const tx=db.transaction('kept',mode),request=work(tx.objectStore('kept'));tx.oncomplete=()=>resolve(request.result);tx.onerror=tx.onabort=()=>reject(tx.error)})}
  finally{db.close()}
}
/** Looks once at the start whether a key is there. The key itself is read only for a talk. */
export async function findKey(){kept=!!await store('readonly',s=>s.count('gemini'));return kept}
export async function saveKey(raw){
  const key=String(raw??'').trim()
  if(key.length<20||key.length>250||!/^[\w.-]+$/.test(key))throw Error('Enter a valid Gemini API key.')
  // The lock cannot be taken out of the browser, not even by LUMI, so the stored text is of no use elsewhere.
  const lock=await crypto.subtle.generateKey(cipher,false,['encrypt','decrypt']),iv=crypto.getRandomValues(new Uint8Array(12))
  const text=await crypto.subtle.encrypt({name:cipher.name,iv},lock,new TextEncoder().encode(key))
  await store('readwrite',s=>s.put({lock,iv,text},'gemini'));kept=true
}
export async function readKey(){
  const held=await store('readonly',s=>s.get('gemini'));if(!held)throw Error('Live needs your cloud key first.')
  try{return new TextDecoder().decode(await crypto.subtle.decrypt({name:cipher.name,iv:held.iv},held.lock,held.text))}
  catch{throw Error('Your cloud key could not be read. Save it again in Settings.')}
}
export async function removeKey(){await store('readwrite',s=>s.delete('gemini'));kept=false}

export const voice=()=>voices.find(v=>v===localStorage.getItem('lumi-live-voice'))??DEFAULT_AI_SETTINGS.voice
export const chooseVoice=name=>{if(voices.includes(name))localStorage.setItem('lumi-live-voice',name)}
/** Talks begun today. LUMI stops at the same number a day as on Windows, so a mistake cannot become a bill. */
export function talksToday(){
  try{const [day,count]=JSON.parse(localStorage.getItem('lumi-live-day')??'[]');return day===localDay()&&Number.isInteger(count)&&count>0?count:0}catch{return 0}
}
export function countTalk(){
  if(talksToday()>=dailyTalks)throw Error('That is the most Live talks for one day ('+dailyTalks+'). They start again tomorrow.')
  localStorage.setItem('lumi-live-day',JSON.stringify([localDay(),talksToday()+1]))
}
