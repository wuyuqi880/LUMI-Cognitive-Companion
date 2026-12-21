import {safeStorage} from 'electron'
import {existsSync,readFileSync,statSync} from 'node:fs'
import {atomicWrite} from './data-crypto.ts'
import {randomUUID} from 'node:crypto'
import type {ArchiveEntry,ArchiveMessage,ArchiveState,ArchiveStatus} from '../../shared/archive-types'
const empty=():ArchiveState=>({retentionDays:0,entries:[]})
function messages(value:unknown):ArchiveMessage[]{
 if(!Array.isArray(value)||!value.length||value.length>200)throw new Error('Save between 1 and 200 messages.')
 return value.map(v=>{if(!v||!['user','lumi'].includes(v.who)||typeof v.text!=='string'||!v.text.trim()||v.text.length>10000)throw new Error('Invalid conversation message.');return {who:v.who,text:v.text}})
}
export function validateArchiveState(value:unknown):ArchiveState{
 if(!value||typeof value!=='object')throw new Error('Invalid archive.')
 const state=value as ArchiveState
 if(![0,30,90].includes(state.retentionDays)||!Array.isArray(state.entries)||state.entries.length>20)throw new Error('Invalid archive.')
 const ids=new Set<string>()
 const entries=state.entries.map(e=>{
  if(!e||typeof e.id!=='string'||!e.id||e.id.length>128||ids.has(e.id)||typeof e.title!=='string'||e.title.length>80||typeof e.createdAt!=='string'||!Number.isFinite(Date.parse(e.createdAt)))throw new Error('Invalid archive.')
  ids.add(e.id)
  return {id:e.id,title:e.title,createdAt:e.createdAt,messages:messages(e.messages)}
 })
 return {retentionDays:state.retentionDays,entries}
}
export class ChatArchive{
 constructor(private readonly filename:string){}
 private enabled():boolean{return safeStorage.isEncryptionAvailable()&&(process.platform!=='linux'||safeStorage.getSelectedStorageBackend()!=='basic_text')}
 private read():ArchiveState{
  if(!this.enabled())throw new Error('Secure OS storage is unavailable. Conversation saving is disabled.')
  if(!existsSync(this.filename))return empty()
  if(statSync(this.filename).size>50_000_000)throw new Error('Archive is too large.')
  return validateArchiveState(JSON.parse(safeStorage.decryptString(readFileSync(this.filename))))
 }
 private write(state:ArchiveState):void{
  atomicWrite(this.filename,safeStorage.encryptString(JSON.stringify(state)))
 }
 private prune(s:ArchiveState):ArchiveState{if(s.retentionDays){const before=s.entries.length;s.entries=s.entries.filter(e=>Date.parse(e.createdAt)>=Date.now()-s.retentionDays*86400000);if(s.entries.length!==before)this.write(s)}return s}
 snapshot():ArchiveState{return this.prune(this.read())}
 replace(value:unknown):ArchiveStatus{
  this.read();const next=validateArchiveState(value)
  if(next.retentionDays)next.entries=next.entries.filter(e=>Date.parse(e.createdAt)>=Date.now()-next.retentionDays*86400000)
  this.write(next);return {available:true,state:next}
 }
 clear():ArchiveStatus{const s=this.read();return this.replace({retentionDays:s.retentionDays,entries:[]})}
 storageBytes():number{return existsSync(this.filename)?statSync(this.filename).size:0}
 list():ArchiveStatus{try{return {available:true,state:this.prune(this.read())}}catch{return {available:false,state:empty(),error:'Secure archive unavailable or unreadable. Existing data was not overwritten.'}}}
 save(value:unknown):ArchiveStatus{
  const s=this.prune(this.read());const m=messages(value);if(s.entries.length>=20)throw new Error('Delete an older saved chat first (20 maximum).')
  const entry:ArchiveEntry={id:randomUUID(),createdAt:new Date().toISOString(),title:(m.find(x=>x.who==='user')?.text||'Conversation').slice(0,80),messages:m}
  s.entries.unshift(entry);this.write(s);return {available:true,state:s}
 }
 delete(id:unknown):ArchiveStatus{const s=this.read();if(typeof id!=='string'||!s.entries.some(e=>e.id===id))throw new Error('Saved chat not found.');s.entries=s.entries.filter(e=>e.id!==id);this.write(s);return {available:true,state:s}}
 retention(days:unknown):ArchiveStatus{if(days!==0&&days!==30&&days!==90)throw new Error('Unsupported retention policy.');const s=this.read();s.retentionDays=days;s.entries=s.entries.filter(e=>!days||Date.parse(e.createdAt)>=Date.now()-days*86400000);this.write(s);return {available:true,state:s}}
}