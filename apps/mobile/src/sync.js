// Private sync and background push for this device. The protocol, encryption and conflict rules
// live in the shared desktop module and are unchanged; this file only runs them and reports state.
import {SyncSession} from '../../desktop/src/shared/sync-session.ts'
import {sameSnapshot,syncRecords,syncScope} from '../../desktop/src/shared/life-sync.ts'
import {BackgroundPush} from './background-push.mjs'
import {all,applySync} from './store.js'

const PROFILE='lumi-sync-profile-v1',LAST='lumi-last-sync'
const read=key=>{try{return JSON.parse(localStorage.getItem(key)??'null')}catch{return null}}
let hooks={busy:()=>false,synced:()=>{},changed:()=>{},registration:()=>undefined}
let profile=read(PROFILE)??{},live=null,conflict=false
export const connectSync=next=>{hooks={...hooks,...next}}

export const push=new BackgroundPush(()=>hooks.changed())
const session=new SyncSession(async(config,signal)=>{
  if(hooks.busy())throw Error('LUMI is still preparing a photo. Try again in a moment.')
  const before=await all(),scope=await syncScope(config),key='sync-base:'+scope,known=read(key)??{}
  const result=await syncRecords(config,before,undefined,known,signal)
  signal.throwIfAborted()
  if(!sameSnapshot(before,await all()))throw Error('Local records changed during sync. Local changes kept; retry.')
  await applySync(before,result)
  localStorage.setItem(key,JSON.stringify(Object.fromEntries(result.map(r=>[r.id,r.updatedAt]))))
  localStorage.setItem(LAST,String(Date.now()))
  const records=await all()
  hooks.synced(records)
  await push.refresh(config,hooks.registration(),records)
},state=>{
  if(state.message.includes('Sync conflict'))conflict=true
  if(state.lastSuccess)conflict=false
  hooks.changed()
})
export const syncState=()=>{
  const s=session.status(),last=Number(localStorage.getItem(LAST))||null
  return {...s,last,conflict,connected:s.enabled,profile:{url:'',anon:'',email:'',...profile,...live},remembered:!!read(PROFILE)}
}
export const wakeSync=()=>session.wake()
export const stopSync=()=>session.stop()
export function disconnect(){session.stop();push.pause();live=null;conflict=false;hooks.changed()}

/** Only the project address, its public key and the email can be remembered. Never a password. */
function remember(fields,keep){
  live={url:fields.url,anon:fields.anon,email:fields.email}
  if(keep){profile=live;localStorage.setItem(PROFILE,JSON.stringify(live))}
  else{profile={};localStorage.removeItem(PROFILE)}
}
export async function submitSync(fields,action){
  if(session.status().running)return ''
  if(action==='push-enable'||action==='push-disable'){
    if(!fields.url||!fields.anon||!fields.email||!fields.password)throw Error('Fill in the project, email and account password above first.')
    remember(fields,fields.remember==='on')
    if(action==='push-enable')await push.enable(fields,hooks.registration(),await all())
    else await push.disable(fields,hooks.registration())
    return push.message
  }
  push.pause();remember(fields,fields.remember==='on')
  await session.start(fields,fields.auto==='on')
  return session.status().lastSuccess?'Sync complete.':''
}
