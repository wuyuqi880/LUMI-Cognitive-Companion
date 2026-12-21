import {DEFAULT_PREFERENCES,decideReminder} from './preferences.ts'
export function demoReminder(minutes:unknown,scenario:unknown){
 if(typeof minutes!=='number'||!Number.isInteger(minutes)||minutes<0||minutes>180||!['normal','focus','quiet'].includes(String(scenario)))throw new Error('Invalid demo scenario.')
 const base=new Date(2030,0,15,14),now=new Date(base.getTime()+minutes*60000),dueAt=new Date(base.getTime()+120*60000).toISOString()
 const prefs={...DEFAULT_PREFERENCES,quietHoursEnabled:scenario==='quiet',quietHoursStart:'13:00',quietHoursEnd:'18:00',focusUntil:scenario==='focus'?new Date(base.getTime()+150*60000).toISOString():null}
 const task={title:'Submit sample assignment',dueAt,remindMinutes:60,status:'pending' as const,importance:5,workloadHours:1}
 return {now:now.toISOString(),dueAt,decision:decideReminder(task,prefs,now)}
}
