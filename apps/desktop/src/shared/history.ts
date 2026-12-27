import {activityDay, shiftDay, type Activity} from './activity.ts'
import type {PlanItem} from './planner.ts'
import type {JournalEntry} from './life.ts'
import type {DailyTask} from './daily-plan.ts'

export type HistoryTask=Pick<DailyTask,'id'|'status'|'dueAt'|'completedAt'|'demo'>
export type HistoryData={tasks:HistoryTask[];activities:Activity[];habits:PlanItem[];journals:Pick<JournalEntry,'day'|'mood'>[]}
export type HistoryDay={day:string;completed:number;due:number;dueDone:number;focusMinutes:number;water:number;habits:number;mood:string}
const validTime=(value?:string)=>value?Date.parse(value):NaN
const dayAt=(value?:string)=>Number.isFinite(validTime(value))?activityDay(validTime(value)):''
const unique=<T extends {id:string}>(data:T[])=>[...new Map(data.map(x=>[x.id,x])).values()]
function focusDuration(entries:Activity[],start:number,end:number){
 const ranges=unique(entries).filter(a=>a.kind==='focus'&&a.end>a.start&&a.start<end&&a.end>start).map(a=>[Math.max(start,a.start),Math.min(end,a.end)]).sort((a,b)=>a[0]-b[0])
 let total=0,last=start
 for(const [s,e] of ranges){if(e>last){total+=e-Math.max(s,last);last=e}}
 return total
}
export function summarizeHistory(data:HistoryData,now:number,period:'week'|'month'){
 const today=activityDay(now),first=period==='week'?shiftDay(today,-6):today.slice(0,7)+'-01'
 const tasks=unique(data.tasks).filter(t=>!t.demo),activities=unique(data.activities),habits=unique(data.habits).filter(h=>h.kind==='habit')
 const days:HistoryDay[]=[]
 for(let day=first;day<=today;day=shiftDay(day,1)){
  const start=Date.parse(day+'T00:00'),end=Math.min(now,Date.parse(shiftDay(day,1)+'T00:00'))
  const due=tasks.filter(t=>dayAt(t.dueAt)===day)
  days.push({day,completed:tasks.filter(t=>t.status==='completed'&&dayAt(t.completedAt)===day&&validTime(t.completedAt)<=now).length,due:due.length,dueDone:due.filter(t=>t.status==='completed'&&(!t.completedAt||validTime(t.completedAt)<=now)).length,focusMinutes:focusDuration(activities,start,end)/60000,water:activities.filter(a=>a.kind==='water'&&a.start>=start&&a.start<=end&&activityDay(a.start)===day).reduce((n,a)=>n+a.ml,0),habits:habits.filter(h=>h.days.includes(day)).length,mood:data.journals.find(j=>j.day===day)?.mood?.trim()||''})
 }
 const total=days.reduce((a,d)=>({completed:a.completed+d.completed,due:a.due+d.due,dueDone:a.dueDone+d.dueDone,focusMinutes:a.focusMinutes+d.focusMinutes,water:a.water+d.water,habits:a.habits+d.habits}),{completed:0,due:0,dueDone:0,focusMinutes:0,water:0,habits:0})
 const moods=days.reduce<Record<string,number>>((a,d)=>{if(d.mood)a[d.mood]=(a[d.mood]??0)+1;return a},Object.create(null))
 return {days,total,moods,first,today,missingCompletion:tasks.filter(t=>t.status==='completed'&&!dayAt(t.completedAt)).length}
}
export function historyCSV(days:HistoryDay[]){
 return ['date,completed_tasks,tasks_due,due_tasks_completed,focus_minutes,water_ml,habit_completions,journal_mood_recorded',...days.map(d=>[d.day,d.completed,d.due,d.dueDone,d.focusMinutes.toFixed(2),d.water,d.habits,Number(!!d.mood)].join(','))].join('\r\n')
}
export type GrowthEntry={id:string;day:string;kind:'task'|'focus'|'habit'|'checkin';points:number}
export function growthLedger(data:HistoryData,checkins:string[],now:number){
 const today=activityDay(now),entries:GrowthEntry[]=[]
 for(const t of unique(data.tasks))if(!t.demo&&t.status==='completed'&&Number.isFinite(validTime(t.completedAt))&&validTime(t.completedAt)<=now)entries.push({id:'task:'+t.id,day:dayAt(t.completedAt),kind:'task',points:10})
 for(const h of unique(data.habits))if(h.kind==='habit')for(const day of new Set(h.days))if(day<=today)entries.push({id:'habit:'+h.id+':'+day,day,kind:'habit',points:5})
 const focusDays=new Set<string>()
 for(const a of unique(data.activities))if(a.kind==='focus'&&a.end>a.start&&a.start<now){
  for(let day=activityDay(a.start),last=activityDay(Math.min(a.end,now)-1);day<=last;day=shiftDay(day,1))focusDays.add(day)
 }
 for(const day of focusDays){const points=Math.floor(focusDuration(data.activities,Date.parse(day+'T00:00'),Math.min(now,Date.parse(shiftDay(day,1)+'T00:00')))/600000)*2;if(points>0)entries.push({id:'focus:'+day,day,kind:'focus',points})}
 for(const day of new Set(checkins))if(/^\d{4}-\d{2}-\d{2}$/.test(day)&&day<=today&&Number.isFinite(Date.parse(day+'T00:00')))entries.push({id:'checkin:'+day,day,kind:'checkin',points:3})
 const points=entries.reduce((n,e)=>n+e.points,0)
 return {entries,points,level:1+Math.floor(points/100),progress:points%100,todayPoints:entries.filter(e=>e.day===today).reduce((n,e)=>n+e.points,0)}
}
export const growthAccessories=[{id:'none',label:'None',symbol:'',points:0},{id:'sparkle',label:'Starlight',symbol:'\u2726',points:30},{id:'ribbon',label:'Ribbon',symbol:'\u{1F380}',points:100},{id:'crown',label:'Little crown',symbol:'\u{1F451}',points:250}] as const
export type GrowthPreference={enabled:boolean;animate:boolean;accessory:string;checkins:string[]}
export const defaultGrowth:GrowthPreference={enabled:true,animate:true,accessory:'none',checkins:[]}
export function readGrowth(raw:string|null):GrowthPreference{
 try{const p=JSON.parse(raw??'null');if(!p)return {...defaultGrowth};return {enabled:p.enabled!==false,animate:p.animate!==false,accessory:growthAccessories.some(a=>a.id===p.accessory)?p.accessory:'none',checkins:Array.isArray(p.checkins)?p.checkins.filter((d:unknown)=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)).slice(-36500):[]}}catch{return {...defaultGrowth}}
}
