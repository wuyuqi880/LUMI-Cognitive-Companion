import {writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {DEFAULT_PREFERENCES,decideReminder} from '../../src/main/cognitive/preferences.ts'
const now=new Date(2026,11,20,10)
const scenarios=[
 // Each pair has identical deadline and importance, but different estimated effort.
 // Gold: if delaying until focus ends leaves insufficient work time, silently alert;
 // if work comfortably fits afterward, defer. This is an authored policy scenario, not human labels.
 {due:180,focus:60,importance:4,long:3,short:0.5},
 {due:240,focus:60,importance:3,long:4,short:1},
 {due:300,focus:90,importance:3,long:4,short:1},
 {due:360,focus:90,importance:4,long:5,short:1},
 {due:420,focus:120,importance:5,long:6,short:1},
 {due:480,focus:60,importance:3,long:8,short:2},
 {due:540,focus:90,importance:4,long:8,short:2},
 {due:600,focus:120,importance:5,long:9,short:2},
 {due:720,focus:120,importance:4,long:11,short:3},
 {due:840,focus:180,importance:3,long:12,short:3}
]
const results=scenarios.flatMap((s,i)=>['long','short'].map(kind=>{
 const expected=kind==='long'?'silent':'defer',task={title:'Fictional assignment '+(i+1),dueAt:new Date(+now+s.due*60000).toISOString(),remindMinutes:s.due,status:'pending',importance:s.importance,workloadHours:s[kind]}
 const prefs={...DEFAULT_PREFERENCES,focusUntil:new Date(+now+s.focus*60000).toISOString()}
 const decision=decideReminder(task,prefs,now),threshold=s.due<=s.focus||(s.due<=120&&s.importance>=4)?'silent':'defer'
 return {id:i+'-'+kind,expected,dueMinutes:s.due,focusMinutes:s.focus,importance:s.importance,workloadHours:s[kind],fixed:'notify',threshold,proposed:decision.action,priority:decision.priority,rule:decision.rule,explanation:decision.explanation}
}))
const summary=Object.fromEntries(['fixed','threshold','proposed'].map(k=>[k,{pass:results.filter(r=>r[k]===r.expected).length,total:results.length}]))
writeFileSync(resolve('../../docs/evaluation/phase-c/workload-stress-'+(process.argv[2]??'baseline')+'.json'),JSON.stringify({synthetic:true,policy:'Insufficient time for estimated work after focus warrants silent alert; focus interruption otherwise deferred. All reminders due, common hard gates already satisfied.',summary,results},null,2))
console.log(JSON.stringify(summary))
console.log(JSON.stringify(results.map(({id,expected,proposed,priority})=>({id,expected,proposed,priority}))))
