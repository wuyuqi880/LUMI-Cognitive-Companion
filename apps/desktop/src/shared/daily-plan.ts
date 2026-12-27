import { inferPriority, type TaskDraft } from '../main/cognitive/engine.ts'
import { activityDay, shiftDay, activityLocalInterval, type Activity } from './activity.ts'

export type DailyTask=TaskDraft & {id:string;status:string;demo?:boolean;completedAt?:string}
export type PlanWindow={day:string;from:string;to:string;breakMinutes:number;quietStart?:string;quietEnd?:string;focusUntil?:string|null}
export type DailyBlock={taskId:string;start:number;end:number}
export const PLAN_PREFIX='dp-'
const minute=60000
const timePattern=/^(?:[01]\d|2[0-3]):[0-5]\d$/
export function bounds(w:PlanWindow,now:number){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(w.day)||!timePattern.test(w.from)||!timePattern.test(w.to)||!Number.isInteger(w.breakMinutes)||w.breakMinutes<0||w.breakMinutes>30)throw Error('Choose a valid time window and break (0–30 minutes).')
 const start=Date.parse(w.day+'T'+w.from),end=Date.parse(w.day+'T'+w.to)
 if(!Number.isFinite(start)||!Number.isFinite(end)||activityDay(start)!==w.day||end<=start)throw Error('End time must be later than start time.')
 if(w.day!==activityDay(now))throw Error('Plans can only be saved for today.')
 return {start:Math.max(start,Math.ceil((now+1000)/minute)*minute),end}
}
const overlap=(a:{start:number;end:number},b:{start:number;end:number})=>a.start<b.end&&b.start<a.end
function busySlots(w:PlanWindow,activities:Activity[],now:number){
 const busy=activities.map(activityLocalInterval).filter(a=>a.kind==='activity'||a.kind==='focus').filter(a=>a.end>a.start).map(a=>({start:a.start-(a.id.startsWith(PLAN_PREFIX)?w.breakMinutes*minute:0),end:a.end+(a.id.startsWith(PLAN_PREFIX)?w.breakMinutes*minute:0)}))
 if(w.focusUntil&&Date.parse(w.focusUntil)>now)busy.push({start:now,end:Date.parse(w.focusUntil)})
 if(w.quietStart&&w.quietEnd&&w.quietStart!==w.quietEnd&&timePattern.test(w.quietStart)&&timePattern.test(w.quietEnd)){
  const s=w.quietStart,e=w.quietEnd
  for(const day of [shiftDay(w.day,-1),w.day])busy.push({start:Date.parse(day+'T'+s),end:Date.parse((e<s?shiftDay(day,1):day)+'T'+e)})
 }
 return busy.sort((a,b)=>a.start-b.start)
}
function minutesAlready(t:DailyTask,activities:Activity[],day:string){
 return activities.filter(a=>a.id.startsWith(PLAN_PREFIX+t.id+'-')&&activityDay(a.start)===day).reduce((n,a)=>n+(a.end-a.start)/minute,0)
}
export function rankDaily(tasks:DailyTask[],now:number,baseline=false){
 return tasks.filter(t=>t.status==='pending'&&!t.demo&&Number.isFinite(Date.parse(t.dueAt))).map(t=>{
  const overdue=Date.parse(t.dueAt)<=now
  const decision=inferPriority({...t,dueAt:overdue?new Date(now+minute).toISOString():t.dueAt},new Date(now))
  return {task:t,score:decision.score,priority:decision.priority,overdue,rule:decision.activatedRules.slice().sort((a,b)=>b.strength-a.strength)[0]?.ruleId??'',reason:overdue?'Past due · overdue recovery':decision.priority+' · importance '+t.importance+'/5 · '+t.workloadHours+' h estimated'}
 }).sort((a,b)=>baseline?Date.parse(a.task.dueAt)-Date.parse(b.task.dueAt)||a.task.id.localeCompare(b.task.id):Number(b.overdue)-Number(a.overdue)||b.score-a.score||Date.parse(a.task.dueAt)-Date.parse(b.task.dueAt)||a.task.id.localeCompare(b.task.id))
}
export function makeDailyPlan(tasks:DailyTask[],activities:Activity[],w:PlanWindow,now:number,baseline=false){
 const ranked=rankDaily(tasks,now,baseline),window=bounds(w,now),busy=busySlots(w,activities,now),blocks:DailyBlock[]=[],remaining:{taskId:string;minutes:number}[]=[]
 for(const item of ranked){
  const t=item.task
  let left=Math.max(0,Math.round(t.workloadHours*60)-minutesAlready(t,activities,w.day))
  let cursor=window.start
  const deadline=item.overdue?window.end:Math.min(window.end,Date.parse(t.dueAt))
  while(left>=5&&cursor+5*minute<=deadline&&blocks.length<40){
   const occupied=[...busy,...blocks.map(b=>({start:b.start-w.breakMinutes*minute,end:b.end+w.breakMinutes*minute}))].sort((a,b)=>a.start-b.start)
   const inside=occupied.find(b=>b.start<=cursor&&b.end>cursor)
   if(inside){cursor=Math.ceil(inside.end/minute)*minute;continue}
   const next=occupied.find(b=>b.start>cursor)
   const limit=Math.min(deadline,next?.start??deadline)
   const take=Math.floor(Math.min(left,50,(limit-cursor)/minute))
   if(take>=5){blocks.push({taskId:t.id,start:cursor,end:cursor+take*minute});left-=take;cursor+= (take+w.breakMinutes)*minute}
   else cursor=Math.max(cursor+minute,next?.end??deadline)
  }
  if(left>0)remaining.push({taskId:t.id,minutes:left})
 }
 return {ranked,blocks:blocks.sort((a,b)=>a.start-b.start),remaining,minutes:blocks.reduce((n,b)=>n+(b.end-b.start)/minute,0)}
}
export function validateDailyBlocks(taskList:DailyTask[],activities:Activity[],w:PlanWindow,blocks:DailyBlock[],now:number){
 const limit=bounds(w,now),busy=busySlots(w,activities,now)
 if(!Array.isArray(blocks)||!blocks.length||blocks.length>40)throw Error('Select at least one valid block.')
 const tasks=new Map(taskList.filter(t=>t.status==='pending'&&!t.demo).map(t=>[t.id,t]))
 const used=new Map<string,number>(),accepted:DailyBlock[]=[]
 for(const b of [...blocks].sort((a,b)=>a.start-b.start)){
  const t=tasks.get(b.taskId)
  if(!t||!Number.isFinite(Date.parse(t.dueAt))||!Number.isSafeInteger(b.start)||!Number.isSafeInteger(b.end)||b.start%minute||b.end%minute||b.end-b.start<5*minute||b.start<limit.start||b.end>limit.end)throw Error('Task or time window changed. Review your plan.')
  if(Date.parse(t.dueAt)>now&&b.end>Date.parse(t.dueAt))throw Error('A block ends after its deadline.')
  if(busy.some(a=>overlap(a,b))||accepted.some(a=>overlap({start:a.start-w.breakMinutes*minute,end:a.end+w.breakMinutes*minute},b)))throw Error('Blocks overlap existing activities or scheduled breaks.')
  const total=(used.get(t.id)??minutesAlready(t,activities,w.day))+(b.end-b.start)/minute
  if(total>Math.round(t.workloadHours*60))throw Error('Planned time exceeds the task workload.')
  used.set(t.id,total);accepted.push({taskId:t.id,start:b.start,end:b.end})
 }
 return accepted
}
export function dailyActivities(tasks:DailyTask[],activities:Activity[],w:PlanWindow,blocks:DailyBlock[],now:number,makeId:()=>string):Activity[]{
 return validateDailyBlocks(tasks,activities,w,blocks,now).map(b=>({id:PLAN_PREFIX+b.taskId+'-'+makeId(),kind:'activity',start:b.start,end:b.end,ml:0,title:('Plan: '+tasks.find(t=>t.id===b.taskId)!.title).slice(0,120)}))
}
