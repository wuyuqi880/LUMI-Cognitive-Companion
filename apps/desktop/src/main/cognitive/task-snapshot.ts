import { readActivity, type Activity } from '../../shared/activity.ts'
import { readPlanItem, type PlanItem } from '../../shared/planner.ts'
import { validReminderMinutes, validatePreferences } from './preferences.ts'
type TaskRow={id:string;title:string;due_at:string;importance:number;workload_hours:number;status:string;completed_at?:string|null;created_at:string;remind_minutes:number;reminded_at:string|null;in_progress?:number;reminder_offsets?:string|null;sent_offsets?:string|null}
type TraceRow={id:string;task_id:string;score:number;priority:string;method:string;trace_json:string;created_at:string}
type ReminderRow={id:string;task_id:string;decision_json:string;delivered_at:string}
type PrefRow={id:1;data_json:string;updated_at:string}
export type TaskSnapshot={activities?:Activity[];planner?:PlanItem[];tasks:TaskRow[];traces:TraceRow[];reminders:ReminderRow[];preferences:PrefRow[]}
const invalid=():never=>{throw new Error('Invalid task backup; no current data changed.')}
const record=(v:unknown):Record<string,unknown>=>v&&typeof v==='object'&&!Array.isArray(v)?v as Record<string,unknown>:invalid()
const arr=(v:unknown,max:number):unknown[]=>Array.isArray(v)&&v.length<=max?v:invalid()
const str=(v:unknown,max:number,min=1):string=>typeof v==='string'&&v.length>=min&&v.length<=max?v:invalid()
const num=(v:unknown,min:number,max:number):number=>typeof v==='number'&&Number.isFinite(v)&&v>=min&&v<=max?v:invalid()
const date=(v:unknown):string=>{const s=str(v,64);if(!Number.isFinite(Date.parse(s)))invalid();return s}
const id=(v:unknown):string=>str(v,128)
const choice=(v:unknown,values:string[]):string=>typeof v==='string'&&values.includes(v)?v:invalid()
const priority=(v:unknown):string=>choice(v,['Low','Medium','High','Very High'])
const json=(v:unknown):Record<string,unknown>=>{try{return record(JSON.parse(str(v,200000)))}catch{return invalid()}}
function validTrace(value:unknown,score:number,p:string,method:string):string{
  const t=json(value)
  if(t.score!==score||t.priority!==p||t.method!==method)invalid()
  num(t.hoursRemaining,0,1e9);str(t.explanation,10000)
  const inputs=record(t.inputs)
  for(const key of ['deadline','importance','workload']){
    const weights=record(inputs[key]);if(!Object.keys(weights).length||Object.keys(weights).length>6)invalid()
    for(const val of Object.values(weights))num(val,0,1)
  }
  for(const item of arr(t.activatedRules,100)){
    const r=record(item);str(r.ruleId,100);str(r.deadline,100);str(r.importance,100);str(r.workload,100);priority(r.consequent);num(r.strength,0,1)
  }
  return JSON.stringify(t)
}
function validContext(value:unknown):string{
  const c=json(value);choice(c.action,['wait','defer','silent','notify','off','expired']);str(c.rule,100);str(c.explanation,10000)
  if(c.priority!==undefined)priority(c.priority)
  return JSON.stringify(c)
}
const validOffsets=(v:unknown):string|null=>{if(v===null||v===undefined)return null;try{const a=JSON.parse(str(v,1000));if(!Array.isArray(a)||a.length>20||a.some(n=>!validReminderMinutes(n)||n===0)||new Set(a).size!==a.length)return invalid();return JSON.stringify(a)}catch{return invalid()}}
export function validateTaskSnapshot(value:unknown):TaskSnapshot{
  const s=record(value), ids=new Set<string>(), keys=new Set<string>(), traceIds=new Set<string>(), reminderIds=new Set<string>()
  const tasks=arr(s.tasks,20000).map(item=>{
    const r=record(item),taskId=id(r.id),title=str(r.title,120,3),due=date(r.due_at),importance=num(r.importance,1,5)
    if(ids.has(taskId)||keys.has(title.toLowerCase()+'\0'+due)||!Number.isInteger(importance)||!validReminderMinutes(r.remind_minutes))invalid()
    const completedAt = r.completed_at == null ? null : date(r.completed_at)
    if (completedAt && r.status !== 'completed') invalid()
    ids.add(taskId);keys.add(title.toLowerCase()+'\0'+due)
    return {id:taskId,title,completed_at:completedAt,due_at:due,importance,workload_hours:num(r.workload_hours,.5,40),status:choice(r.status,['pending','completed']),created_at:date(r.created_at),remind_minutes:r.remind_minutes as number,reminded_at:r.reminded_at===null?null:date(r.reminded_at),...(r.reminder_offsets===undefined?{}:{reminder_offsets:validOffsets(r.reminder_offsets)}),...(r.sent_offsets===undefined?{}:{sent_offsets:validOffsets(r.sent_offsets)}),...(r.in_progress===undefined?{}:{in_progress:r.in_progress===0||r.in_progress===1?r.in_progress:invalid()})}
  })
  const traces=arr(s.traces,100000).map(item=>{
    const r=record(item),traceId=id(r.id),taskId=id(r.task_id),score=num(r.score,0,100),p=priority(r.priority),method=choice(r.method,['mamdani-centroid-v1'])
    if(!ids.has(taskId)||traceIds.has(traceId))invalid();traceIds.add(traceId)
    return {id:traceId,task_id:taskId,score,priority:p,method,trace_json:validTrace(r.trace_json,score,p,method),created_at:date(r.created_at)}
  })
  const reminders=arr(s.reminders,100000).map(item=>{
    const r=record(item),eventId=id(r.id),taskId=id(r.task_id)
    if(!ids.has(taskId)||reminderIds.has(eventId))invalid();reminderIds.add(eventId)
    return {id:eventId,task_id:taskId,decision_json:validContext(r.decision_json),delivered_at:date(r.delivered_at)}
  })
  const preferences=arr(s.preferences,1).map(item=>{
    const r=record(item);if(r.id!==1)invalid()
    return {id:1 as const,data_json:JSON.stringify(validatePreferences(json(r.data_json))),updated_at:date(r.updated_at)}
  })
  const planner = s.planner === undefined ? [] : arr(s.planner,20000).map(readPlanItem)
  if (new Set(planner.map(item=>item.id)).size !== planner.length) invalid()
  const activities = s.activities === undefined ? [] : arr(s.activities,200000).map(readActivity)
  if (new Set(activities.map(item=>item.id)).size !== activities.length) invalid()
  return {tasks,traces,reminders,preferences,...(activities.length?{activities}:{}),...(planner.length ? {planner} : {})}
}
