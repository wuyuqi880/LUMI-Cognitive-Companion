// Task, planner, activity and focus changes for the web app.
// Everything here is pure: it reads sync records and returns the records to write.
// The shapes and rules mirror apps/desktop/src/main/cognitive/store.ts so a record made on
// a phone is accepted unchanged by the Windows app, including its decision trace.
import {previewTask} from '../../desktop/src/main/cognitive/engine.ts'
import {validReminderMinutes} from '../../desktop/src/main/cognitive/preferences.ts'
import {readPlanItem} from '../../desktop/src/shared/planner.ts'
import {readActivity,activityDay,activityRecordDay} from '../../desktop/src/shared/activity.ts'

const list=value=>{try{const v=typeof value==='string'?JSON.parse(value):value;return Array.isArray(v)?v:[]}catch{return []}}
const live=(records,type)=>records.filter(r=>r.type===type&&!r.deleted&&r.data)
const bump=(record,now)=>Math.max(now,(record?.updatedAt??0)+1)
const makeUuid=()=>crypto.randomUUID()

export function reminderOffsets(minutes){
  const offsets=Array.isArray(minutes)?minutes:minutes===0?[]:[minutes]
  if(offsets.length>20||offsets.some(n=>!validReminderMinutes(n)||n===0))throw Error('Unsupported reminder setting.')
  return [...new Set(offsets)].sort((a,b)=>b-a)
}
const offsetsOf=t=>t.reminder_offsets?list(t.reminder_offsets):t.remind_minutes?[t.remind_minutes]:[]
const sentOf=t=>t.sent_offsets?list(t.sent_offsets):t.reminded_at?offsetsOf(t):[]
const fallbackPriority=n=>n>=5?'Very High':n>=4?'High':n>=3?'Medium':'Low'
const latestTrace=data=>[...(data.traces??[])].sort((a,b)=>String(a.created_at).localeCompare(String(b.created_at))).at(-1)

export function viewTask(record){
  const t=record.data.task,trace=latestTrace(record.data)
  let decision=null
  try{decision=trace?JSON.parse(trace.trace_json):null}catch{/* An unreadable trace is shown as unavailable. */}
  return {
    id:t.id,recordId:record.id,title:t.title,dueAt:t.due_at,importance:t.importance,workloadHours:t.workload_hours,
    status:t.status,createdAt:t.created_at,...(t.completed_at?{completedAt:t.completed_at}:{}),
    inProgress:t.in_progress===1&&t.status!=='completed',reminderOffsets:offsetsOf(t),
    priority:trace?.priority??fallbackPriority(t.importance),decision
  }
}
export const tasksOf=records=>live(records,'task').filter(r=>r.data.task).map(viewTask).sort((a,b)=>a.dueAt.localeCompare(b.dueAt))
export const plansOf=records=>live(records,'plan').filter(r=>r.data.item).map(r=>r.data.item)
export const workflowOf=t=>t.status==='completed'?'done':t.inProgress?'doing':'todo'

/** Runs the real validation, conflict check and fuzzy inference. Nothing is saved. */
export function prepareTask(records,draft,{editId,now=new Date()}={}){
  return previewTask(draft,tasksOf(records).filter(t=>t.id!==editId),now)
}
/** Turns an accepted preview into a task record. A changed deadline resets sent reminders. */
export function confirmTask(records,preview,offsets,{editId,now=new Date(),makeId=makeUuid}={}){
  // Records may have changed while the form was open, so the preview is recomputed before saving.
  const checked=prepareTask(records,preview.draft,{editId,now})
  if(!checked.ok)throw Error(checked.issues.map(i=>i.message).join(' '))
  const {draft,decision}=checked.preview,reminders=reminderOffsets(offsets)
  const old=editId?live(records,'task').find(r=>r.data.task?.id===editId):undefined
  if(editId&&!old)throw Error('This task was removed on another device.')
  const id=editId??makeId(),before=old?.data.task
  const sent=before&&before.due_at===draft.dueAt?sentOf(before).filter(n=>reminders.includes(n)):null
  const task={
    ...(before??{status:'pending',completed_at:null,created_at:now.toISOString(),in_progress:0}),
    id,title:draft.title,due_at:draft.dueAt,importance:draft.importance,workload_hours:draft.workloadHours,
    remind_minutes:reminders[0]??0,reminder_offsets:JSON.stringify(reminders),
    sent_offsets:sent?JSON.stringify(sent):null,reminded_at:null
  }
  const trace={id:makeId(),task_id:id,score:decision.score,priority:decision.priority,method:decision.method,trace_json:JSON.stringify(decision),created_at:now.toISOString()}
  return {id:'task:'+id,type:'task',updatedAt:bump(old,now.getTime()),data:{day:activityDay(Date.parse(draft.dueAt)),title:draft.title,task,traces:[...(old?.data.traces??[]),trace],reminders:old?.data.reminders??[]}}
}
export function moveTask(record,workflow,now=Date.now()){
  const t=record.data.task,done=workflow==='done'
  return {...record,updatedAt:bump(record,now),data:{...record.data,task:{...t,
    status:done?'completed':'pending',in_progress:workflow==='doing'?1:0,
    completed_at:done?(t.status==='completed'&&t.completed_at?t.completed_at:new Date(now).toISOString()):null}}}
}

/** Only the reminders change: deadline, priority and history stay, and so does what has already rung. */
export function remindTask(record,minutes,now=Date.now()){
  const t=record.data.task,offsets=reminderOffsets(minutes)
  return {...record,updatedAt:bump(record,now),data:{...record.data,task:{...t,
    remind_minutes:offsets[0]??0,reminder_offsets:JSON.stringify(offsets),
    sent_offsets:JSON.stringify(sentOf(t).filter(n=>offsets.includes(n))),reminded_at:null}}}
}

export function planRecord(records,item,now=Date.now()){
  const clean=readPlanItem(item),id='plan:'+clean.id
  return {id,type:'plan',updatedAt:bump(records.find(r=>r.id===id),now),data:{day:clean.target||'1970-01-01',item:clean}}
}
export function toggleHabitDay(item,day){return {...item,days:item.days.includes(day)?item.days.filter(d=>d!==day):[...item.days,day].sort()}}

export function activityRecord(value,{now=Date.now(),makeId=makeUuid,previous}={}){
  const entry=readActivity({id:previous?.data.entry.id??makeId(),ml:0,title:'',...value})
  return {id:'activity:'+entry.id,type:'activity',updatedAt:bump(previous,now),data:{day:activityRecordDay(entry),entry}}
}

// ---- Focus -------------------------------------------------------------------------
// The timer itself stays on the device that started it; only elapsed focus time is a record.
export const noFocus={until:null,seconds:null,paused:null}
export function readFocus(raw){
  try{
    const f=JSON.parse(raw??'null'),good=n=>Number.isInteger(n)&&n>0&&n<=10800
    if(!f||typeof f!=='object')return {...noFocus}
    return {until:typeof f.until==='string'&&Number.isFinite(Date.parse(f.until))?f.until:null,seconds:good(f.seconds)?f.seconds:null,paused:good(f.paused)?f.paused:null}
  }catch{return {...noFocus}}
}
export const focusRemaining=(f,now=Date.now())=>f.until?Math.max(0,Math.ceil((Date.parse(f.until)-now)/1000)):f.paused??0
export function stepFocus(state,action,seconds,records,{now=Date.now(),makeId=makeUuid}={}){
  const remaining=focusRemaining(state,now)
  // Close whatever segment is still running, then open a new one if the next state is running.
  const change=next=>{
    const changes=live(records,'activity').filter(r=>r.data.entry?.kind==='focus'&&r.data.entry.end>now&&r.data.entry.start<=now)
      .map(r=>activityRecord({...r.data.entry,end:Math.max(r.data.entry.start,now)},{now,previous:r}))
    if(next.until&&Date.parse(next.until)>now)changes.push(activityRecord({kind:'focus',start:now,end:Date.parse(next.until),title:'Focus'},{now,makeId}))
    return {state:next,changes}
  }
  if(action==='start'){
    if(!Number.isInteger(seconds)||seconds<60||seconds>10800)throw Error('Choose 1 to 180 minutes.')
    return change({until:new Date(now+seconds*1000).toISOString(),seconds,paused:null})
  }
  if(action==='pause'&&state.until&&remaining>0)return change({until:null,seconds:state.seconds??remaining,paused:remaining})
  if(action==='resume'&&!state.until&&remaining>0)return change({...state,until:new Date(now+remaining*1000).toISOString(),paused:null})
  if(action==='finish'&&remaining>0)return change({...state,until:new Date(now).toISOString(),paused:null})
  if(action==='reset')return change({...noFocus})
  return {state,changes:[]}
}

/** All activity entries, with water records in the shape the shared day log expects. */
export function activitiesOf(records){
  return records.filter(r=>!r.deleted&&r.data).flatMap(r=>r.type==='activity'&&r.data.entry?[r.data.entry]:r.type==='water'?[{id:r.id,kind:'water',start:r.data.start??Date.parse(r.data.day+'T12:00'),end:r.data.start??Date.parse(r.data.day+'T12:00'),ml:r.data.ml,title:''}]:[])
}
