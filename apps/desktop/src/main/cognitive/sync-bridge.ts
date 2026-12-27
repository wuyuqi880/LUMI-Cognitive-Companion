import {type SyncRecord} from '../../shared/life-sync.ts'
import {activityDay, activityRecordDay, readActivity} from '../../shared/activity.ts'
import {readPlanItem} from '../../shared/planner.ts'
import {validateTaskSnapshot, type TaskSnapshot} from './task-snapshot.ts'
export const cognitiveRecord=(r:SyncRecord)=>['task','plan','activity','water'].includes(r.type)
export function snapshotRecords(s:TaskSnapshot):SyncRecord[]{
 const out:SyncRecord[]=[]
 for(const t of s.tasks)out.push({id:'task:'+t.id,type:'task',updatedAt:0,data:{day:activityDay(Date.parse(t.due_at)),title:t.title,task:t,traces:s.traces.filter(x=>x.task_id===t.id),reminders:s.reminders.filter(x=>x.task_id===t.id)}})
 for(const p of s.planner??[])out.push({id:'plan:'+p.id,type:'plan',updatedAt:0,data:{day:p.target||'1970-01-01',item:p}})
 for(const a of s.activities??[])out.push(a.kind==='water'?{id:a.id,type:'water',updatedAt:0,data:{day:activityDay(a.start),ml:a.ml,start:a.start}}:{id:'activity:'+a.id,type:'activity',updatedAt:0,data:{day:activityRecordDay(a),entry:a}})
 return out
}
export function reviseHeads(current:SyncRecord[],previous:SyncRecord[],now=Date.now()):SyncRecord[]{
 const prior=new Map(previous.map(r=>[r.id,r])),out:SyncRecord[]=[]
 for(const r of current){const old=prior.get(r.id);prior.delete(r.id);out.push(old&&!old.deleted&&JSON.stringify(old.data)===JSON.stringify(r.data)?old:{...r,updatedAt:Math.max(now,(old?.updatedAt??0)+1)})}
 for(const old of prior.values())out.push(old.deleted?old:{...old,updatedAt:Math.max(now,old.updatedAt+1),deleted:true,data:null})
 return out
}
export function applyCognitive(s:TaskSnapshot,records:SyncRecord[]):TaskSnapshot{
 const next=structuredClone(s)
 next.activities??=[];next.planner??=[]
 for(const r of records.filter(cognitiveRecord)){
  const d=r.data, id=r.type==='water'?r.id:r.id.slice(r.id.indexOf(':')+1)
  if(r.type==='task'){
   next.tasks=next.tasks.filter(t=>t.id!==id);next.traces=next.traces.filter(t=>t.task_id!==id);next.reminders=next.reminders.filter(t=>t.task_id!==id)
   if(!r.deleted){const t=d?.task as TaskSnapshot['tasks'][number],tr=d?.traces as TaskSnapshot['traces'],re=d?.reminders as TaskSnapshot['reminders'];if(t?.id!==id||!Array.isArray(tr)||!Array.isArray(re)||tr.some(x=>x.task_id!==id)||re.some(x=>x.task_id!==id))throw Error('Invalid task sync bundle');next.tasks.push(t);next.traces.push(...tr);next.reminders.push(...re)}
  }else if(r.type==='plan'){
   next.planner=next.planner.filter(p=>p.id!==id)
   if(!r.deleted){const p=readPlanItem(d?.item);if(p.id!==id)throw Error('Plan identity mismatch');next.planner.push(p)}
  }else{
   next.activities=next.activities.filter(a=>a.id!==id)
   if(!r.deleted){const start=typeof d?.start==='number'?d.start:Date.parse(String(d?.day)+'T12:00');const a=readActivity(r.type==='water'?{id,kind:'water',start,end:start,ml:d?.ml,title:''}:d?.entry);if(a.id!==id)throw Error('Activity identity mismatch');next.activities.push(a)}
  }
 }
 return validateTaskSnapshot(next)
}
