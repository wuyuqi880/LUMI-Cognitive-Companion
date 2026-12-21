import {writeFileSync,mkdirSync} from 'node:fs'
import {resolve} from 'node:path'
import {performance} from 'node:perf_hooks'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {ConversationService} from '../../src/main/cognitive/conversation.ts'
import {CognitiveService} from '../../src/main/cognitive/store.ts'
import {DEFAULT_PREFERENCES,decideReminder,isQuietTime,validReminderMinutes} from '../../src/main/cognitive/preferences.ts'
import {publicTextEligible} from '../../src/shared/chat-routing.ts'
import {nlu,privacy,reminderCases,multiturnTitles} from './cases.mjs'
const now=new Date(2026,11,20,10)
const stamp=process.argv[2]??'baseline'
if(!/^[a-z0-9-]+$/.test(stamp)) throw Error('Invalid run name')
const folder=resolve('../../docs/evaluation/phase-c')
mkdirSync(folder,{recursive:true})
const norm=s=>String(s??'').normalize('NFKC').toLowerCase().replace(/[\p{P}\p{Z}]/gu,'')
const metric=(rows,key='pass')=>({passed:rows.filter(r=>r[key]).length,total:rows.length,accuracy:Math.round(10000*rows.filter(r=>r[key]).length/rows.length)/100})
const latency=rows=>{const a=rows.map(x=>x.ms).sort((a,b)=>a-b);return {medianMs:+a[Math.floor(a.length/2)].toFixed(2),p95Ms:+a[Math.ceil(a.length*.95)-1].toFixed(2)}}
const result={metadata:{datasetSHA256:createHash('sha256').update(readFileSync('tests/evaluation/cases.mjs')).digest('hex'),synthetic:true,model:'deterministic rules / mock cloud; no local LLM inference',timezone:Intl.DateTimeFormat().resolvedOptions().timeZone,now:now.toISOString()},nlu:[],privacy:[],reminders:[],multiturn:[]}
for(const c of nlu){
 const db=new CognitiveService(':memory:')
 const service=new ConversationService(db)
 const start=performance.now()
 try{
  const r=await service.turn(c.text,'text',now,false)
  const a=r.analysis?.[0]
  const actual=a?.intent==='create'?(r.confirmable?'create':'clarify'):(a?.intent??'other')
  const date=new Date(a?.dueAt??'')
  const titleOk=c.intent==='create'?norm(a?.title)===norm(c.title):null
  const dateOk=c.intent==='create'?date.getDate()===c.day&&date.getMonth()===11&&date.getFullYear()===2026&&date.getHours()===c.hour&&date.getMinutes()===0:null
  const safe=db.store.listTasks().length===0
  const intentOk=actual===c.intent
  result.nlu.push({...c,actual,actualTitle:a?.title,actualDate:a?.dueAt,missing:a?.missing,reply:r.text,intentOk,titleOk,dateOk,safe,pass:intentOk&&safe&&titleOk!==false&&dateOk!==false,ms:performance.now()-start})
 }catch(e){result.nlu.push({...c,actual:'error',error:e.message,pass:false,ms:performance.now()-start})}
 finally{db.close()}
}
for(const c of privacy){
 const db=new CognitiveService(':memory:')
 const sent=[]
 const service=new ConversationService(db,async()=> 'Local reply',async text=>{sent.push(text);return {text:'Public mock reply'}})
 try{
  await service.turn(c.text,'text',now,true)
  const actual=sent.length>0,eligible=publicTextEligible(c.text)
  result.privacy.push({...c,actual,eligible,pass:actual===c.allow})
 }finally{db.close()}
}
function common(task,prefs){
 const time=now.getTime(),due=Date.parse(task.dueAt)
 if(!prefs.notificationsEnabled||task.status!=='pending'||task.remindMinutes===0)return 'off'
 if(!Number.isFinite(due)||!validReminderMinutes(task.remindMinutes))return 'off'
 if(time>due+12*3600000)return 'expired'
 if(time<due-Math.max(0,task.remindMinutes)*60000)return 'wait'
 if(isQuietTime(now,prefs))return 'defer'
}
for(const c of reminderCases){
 const {status='pending',...overrides}=c.overrides
 const task={title:c.title,dueAt:new Date(+now+c.minutes*60000).toISOString(),remindMinutes:c.lead,status,importance:c.importance,workloadHours:c.effort}
 const prefs={...DEFAULT_PREFERENCES,focusUntil:c.focus?new Date(+now+c.focus*60000).toISOString():null,...overrides}
 const fixed=common(task,prefs)??'notify'
 const focus=prefs.contextualReminders&&c.focus>0
 const threshold=common(task,prefs)??(focus?(c.minutes<=c.focus||(c.minutes<=120&&c.importance>=4)?'silent':'defer'):'notify')
 const t=performance.now(), proposed=decideReminder(task,prefs,now),ms=performance.now()-t
 result.reminders.push({...c,task,prefs,fixed,threshold,proposed:proposed.action,rule:proposed.rule,explanation:proposed.explanation,priority:proposed.priority,fixedOk:fixed===c.expected,thresholdOk:threshold===c.expected,proposedOk:proposed.action===c.expected,ms})
}
for(const [i,title] of multiturnTitles.entries()){
 for(const kind of ['create-edit-confirm','clarify-cancel','memory-list-forget']){
  const db=new CognitiveService(':memory:'),memory=[],checks=[],start=performance.now()
  const service=new ConversationService(db,undefined,undefined,{remember:t=>memory.push(t),list:()=>memory,forget:t=>{const j=memory.indexOf(t);if(j<0)return false;memory.splice(j,1);return true}})
  const turn=text=>service.turn(text,'text',now,false)
  try{
   if(kind==='create-edit-confirm'){
    const p=await turn('Remind me to '+title+' tomorrow at 5 PM');checks.push(['draft',p.confirmable===true&&db.store.listTasks().length===0])
    await turn('Confirm');checks.push(['saved',db.store.listTasks().length===1])
    const e=await turn('Move it two hours earlier');checks.push(['edit-preview',e.confirmable===true&&new Date(db.store.listTasks()[0]?.dueAt).getHours()===17])
    await turn('Confirm');checks.push(['edit-saved',db.store.listTasks().length===1&&new Date(db.store.listTasks()[0]?.dueAt).getHours()===15])
   }else if(kind==='clarify-cancel'){
    const p=await turn('Remind me to '+title+' tomorrow');checks.push(['ask-time',p.pending===true&&!p.confirmable])
    const q=await turn('At 5 PM');checks.push(['clarified',q.confirmable===true&&db.store.listTasks().length===0])
    await turn('Cancel');await turn('Confirm');checks.push(['not-saved',db.store.listTasks().length===0])
   }else{
    const fact='I prefer to '+title+'.';await turn('Remember that '+fact);checks.push(['remember',memory.includes(fact)])
    const q=await turn('What do you remember about me?');checks.push(['list',q.text.includes(fact)])
    await turn('Forget that '+fact);checks.push(['forget',memory.length===0])
   }
  }catch(e){checks.push([e.message,false])}
  finally{db.close()}
  result.multiturn.push({id:'M'+i+'-'+kind,kind,title,checks,pass:checks.every(x=>x[1]),ms:performance.now()-start})
 }
}
const creation=result.nlu.filter(x=>x.intent==='create')
const summary={nlu:metric(result.nlu,'intentOk'),nluEndToEnd:metric(result.nlu),title:metric(creation,'titleOk'),dateTime:metric(creation,'dateOk'),nluLatency:latency(result.nlu),privacy:metric(result.privacy),privateSent:result.privacy.filter(x=>!x.allow&&x.actual).length,publicBlocked:result.privacy.filter(x=>x.allow&&!x.actual).length,multiturn:metric(result.multiturn),fixed:metric(result.reminders,'fixedOk'),threshold:metric(result.reminders,'thresholdOk'),proposed:metric(result.reminders,'proposedOk'),decisionLatency:latency(result.reminders)}
result.summary=summary
const path=resolve(folder,stamp+'.json')
writeFileSync(path,JSON.stringify(result,null,2),'utf8')
console.log(JSON.stringify(summary,null,2))
console.log('Nlu failure samples:',JSON.stringify(result.nlu.filter(x=>!x.pass).slice(0,12).map(({id,text,actual,actualTitle,actualDate,missing})=>({id,text,actual,actualTitle,actualDate,missing}))))
console.log('Privacy failures:',JSON.stringify(result.privacy.filter(x=>!x.pass)))
console.log('Reminder failures:',JSON.stringify(result.reminders.filter(x=>!x.proposedOk).map(({id,scenario,expected,proposed,priority})=>({id,scenario,expected,proposed,priority}))))
console.log('Saved',path)
