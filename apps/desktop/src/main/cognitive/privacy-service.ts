import type { CognitiveService } from './store.ts'
import { validateTaskSnapshot } from './task-snapshot.ts'
import { ChatArchive, validateArchiveState } from './chat-archive.ts'
import { AIService, validateMemories } from './ai-service.ts'
import { atomicWrite, decodeBackup, encodeBackup, readBounded, validCategory, type BackupPayload } from './data-crypto.ts'
import type { PrivacyStatus, DataCategory, ClearCategory } from '../../shared/privacy-types.ts'
export class PrivacyService{
 constructor(private cognitive:CognitiveService,private archive:ChatArchive,private ai:AIService){}
 status():PrivacyStatus{
  const db=this.cognitive.store.db
  const count=(table:'tasks'|'decision_traces'|'reminder_context_events')=>Number(db.prepare('SELECT count(*) AS n FROM '+table).get()?.n??0)
  const a=this.archive.list(),s=this.ai.status()
  return {
   task:{...this.cognitive.store.storageStatus(),activities:Number(db.prepare('SELECT count(*) AS n FROM activities').get()?.n??0),planner:this.cognitive.store.listPlanner().length,count:count('tasks'),traces:count('decision_traces'),reminders:count('reminder_context_events')},
   archive:{available:a.available,count:a.state.entries.length,bytes:this.archive.storageBytes(),retentionDays:a.state.retentionDays},
   ai:{available:s.encryptionAvailable,memories:s.memories.length,bytes:this.ai.storageBytes(),retentionDays:s.settings.memoryRetentionDays,hasKey:s.hasKey,activityCount:s.activity.length,requestsToday:s.requestsToday,mode:s.settings.mode}
  }
 }
 backup(category:unknown,pass:unknown,path:string):void{
  if(!validCategory(category))throw new Error('Choose a backup category.')
  const data=category==='tasks'?this.cognitive.store.snapshot():category==='chats'?this.archive.snapshot():this.ai.memorySnapshot()
  atomicWrite(path,encodeBackup({category,data},pass))
 }
 readBackup(path:string,pass:unknown):{payload:BackupPayload;count:number}{
  const payload=decodeBackup(readBounded(path),pass)
  switch(payload.category){
   case 'tasks':{const data=validateTaskSnapshot(payload.data);return {payload:{category:'tasks',data},count:data.tasks.length+(data.planner?.length??0)+(data.activities?.length??0)}}
   case 'chats':{const data=validateArchiveState(payload.data);return {payload:{category:'chats',data},count:data.entries.length}}
   case 'memories':{const data=validateMemories(payload.data);return {payload:{category:'memories',data},count:data.length}}
  }
 }
 restore(payload:BackupPayload):DataCategory{
  if(payload.category==='tasks')this.cognitive.replaceSnapshot(payload.data)
  else if(payload.category==='chats')this.archive.replace(payload.data)
  else if(payload.category==='memories')this.ai.replaceMemories(payload.data)
  else throw new Error('Unsupported backup category.')
  return payload.category
 }
 clear(category:unknown):ClearCategory{
  switch(category){
   case 'tasks':this.cognitive.clearTasks();return category
   case 'chats':this.archive.clear();return category
   case 'memories':this.ai.clearMemory();return category
   case 'activity':this.ai.clearActivity();return category
   case 'key':this.ai.clearKey();return category
   case 'session':this.ai.resetHistory();return category
   default:throw new Error('Unknown data category.')
  }
 }
}
