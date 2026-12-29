// The chat of the web app is the Windows engine over browser records. These tests check the part in
// between: what is handed back to be stored, and that it has the shape Windows reads.
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {openChat} from '../src/chat-engine.mjs'
import {confirmTask,prepareTask,remindTask,tasksOf} from '../src/task-records.mjs'
import {validRecord} from '../../desktop/src/shared/life-sync.ts'
import {applyCognitive} from '../../desktop/src/main/cognitive/sync-bridge.ts'
import {validateTaskSnapshot} from '../../desktop/src/main/cognitive/task-snapshot.ts'

let n=0;const makeId=()=>'id-'+String(++n).padStart(4,'0')
const now=new Date(2026,11,29,14,0),later=minutes=>new Date(now.getTime()+minutes*60000)
const at=(day,hour,minute=0)=>new Date(2026,11,day,hour,minute).toISOString()
const saved=(title,dueAt,offsets=[60],records=[])=>confirmTask(records,prepareTask(records,{title,dueAt,importance:3,workloadHours:1},{now}).preview,offsets,{now,makeId})
/** A chat with storage behind it, the way the page keeps it. */
function talk(...list){
  let records=list;const chat=openChat({makeId})
  const say=async(text,time=now)=>{
    const result=await chat.turn(text,records,time),gone=new Set([...result.changed,...result.removed].map(r=>r.id))
    records=[...records.filter(r=>!gone.has(r.id)),...result.changed,...result.removed.map(r=>({...r,deleted:true,data:null,updatedAt:r.updatedAt+1}))]
    return result
  }
  return {say,chat,tasks:()=>tasksOf(records),records:()=>records,replace(next){records=next}}
}

test('a reminder said in the chat is shown first and stored only after a yes',async()=>{
  const t=talk(),asked=await t.say('Remind me to study tomorrow at 5 PM')
  assert.equal(asked.changed.length,0);assert.equal(asked.reply.confirmable,true)
  const [a]=asked.reply.analysis;assert.equal(a.title,'study');assert.equal(a.dueAt,at(30,17));assert.ok(a.priority)
  const yes=await t.say('Confirm');assert.equal(yes.changed.length,1);assert.equal(yes.reply.undoAvailable,true)
  assert.ok(validRecord(yes.changed[0]))
  const [task]=t.tasks();assert.equal(task.title,'study');assert.equal(task.dueAt,at(30,17));assert.equal(task.status,'pending');assert.ok(task.decision.explanation)
  // The Windows app takes the record as it is.
  const desktop=validateTaskSnapshot(applyCognitive({tasks:[],traces:[],reminders:[],preferences:[]},yes.changed))
  assert.equal(desktop.tasks[0].title,'study');assert.equal(desktop.traces.length,1)
  const undone=await t.say('Undo');assert.equal(undone.removed.length,1);assert.equal(t.tasks().length,0)
})
test('“Not now” stores nothing, and a yes after it finds nothing to save',async()=>{
  const t=talk();await t.say('Remind me to call home tomorrow at 9 AM')
  assert.equal((await t.say('Cancel')).changed.length,0)
  const late=await t.say('Confirm');assert.equal(late.changed.length,0);assert.ok(!late.reply.confirmable);assert.equal(t.tasks().length,0)
})
test('a missing time is asked for before anything can be saved',async()=>{
  const t=talk(),half=await t.say('Remind me to water the plants tomorrow')
  assert.ok(half.reply.pending&&!half.reply.confirmable);assert.ok(half.reply.analysis[0].missing.length)
  const whole=await t.say('at 8 PM');assert.equal(whole.reply.confirmable,true);assert.equal(whole.reply.analysis[0].dueAt,at(30,20))
})
test('questions are answered from the tasks of this device',async()=>{
  const t=talk(saved('Finish the report',at(29,18)),saved('Buy apples',at(30,10)))
  const today=await t.say('What is due today?');assert.match(today.reply.text,/Finish the report/);assert.doesNotMatch(today.reply.text,/Buy apples/)
  assert.equal(today.reply.summary,'One task is due today.');assert.deepEqual(today.reply.tasks.map(x=>[x.title,x.dueAt]),[['Finish the report',at(29,18)]]);assert.ok(today.reply.tasks[0].priority)
  const tomorrow=await t.say('Show my schedule for tomorrow');assert.match(tomorrow.reply.text,/Buy apples/);assert.doesNotMatch(tomorrow.reply.text,/Finish the report/)
  const why=await t.say('Why is this my priority?');assert.match(why.reply.text,/Buy apples: /);assert.equal(why.changed.length,0)
  assert.match(why.reply.summary,/^Buy apples: \w+ priority\. /)
  assert.equal((await t.say('Show my tasks')).reply.summary,'2 tasks are open.')
  const nothing=await talk().say('What is due today?');assert.match(nothing.reply.text,/no matching/);assert.equal(nothing.reply.summary,'Nothing is due today.');assert.deepEqual(nothing.reply.tasks,[])
})
test('“why this first” names the most urgent task first and gives its reason in plain words',async()=>{
  const t=talk(saved('Buy apples',at(30,10)),saved('Finish the report',at(31,18)))
  t.records()[1].data.traces[0].trace_json=JSON.stringify({...JSON.parse(t.records()[1].data.traces[0].trace_json),score:99})
  const {reply}=await t.say('Why is this my priority?');assert.deepEqual(reply.tasks.map(x=>x.title),['Finish the report','Buy apples'])
  assert.match(reply.summary,/^Finish the report comes first\. .*deadline.*, .+ importance, .+ effort\.$/i);assert.doesNotMatch(reply.summary+reply.tasks.map(x=>x.why),/FZ-|activation/)
  // “The first task” is now the one on top of the list.
  assert.equal((await t.say('Move the first task to December 31 at 8 PM')).reply.analysis[0].title,'Finish the report')
})
test('a task can be moved, finished and deleted by its name',async()=>{
  const t=talk(saved('Finish the report',at(30,18),[1440,60]))
  await t.say('Reschedule Finish the report to December 31 at 3 PM');await t.say('Confirm')
  let [task]=t.tasks();assert.equal(task.dueAt,at(31,15));assert.deepEqual(task.reminderOffsets,[1440,60],'its reminders stay')
  assert.equal(t.records()[0].data.traces.length,2,'the first decision stays in its history')
  await t.say('Mark Finish the report as done');assert.equal(t.tasks()[0].status,'pending');await t.say('Confirm');assert.equal(t.tasks()[0].status,'completed')
  await t.say('Delete Finish the report');assert.equal(t.tasks().length,1);const gone=await t.say('Confirm');assert.equal(gone.removed.length,1);assert.equal(t.tasks().length,0)
})
test('a change made elsewhere since the question wins, and LUMI says so',async()=>{
  const first=saved('Finish the report',at(30,18)),t=talk(first)
  await t.say('Reschedule Finish the report to December 31 at 3 PM')
  t.replace([{...first,updatedAt:first.updatedAt+5,data:{...first.data,task:{...first.data.task,title:'Finish the long report'}}}])
  const answer=await t.say('Confirm');assert.equal(answer.changed.length,0);assert.match(answer.reply.text,/changed since preview/);assert.equal(t.tasks()[0].title,'Finish the long report')
})
test('a question older than fifteen minutes has to be asked again',async()=>{
  const t=talk();await t.say('Remind me to study tomorrow at 5 PM')
  const answer=await t.say('Confirm',later(16));assert.equal(answer.changed.length,0);assert.match(answer.reply.text,/expired/);assert.equal(t.tasks().length,0)
})
test('a focus session is handed to the page, without a promise this device cannot keep',async()=>{
  const t=talk(),start=await t.say('Start focus for 25 minutes');assert.equal(start.focus,1500);assert.equal(start.reply.text,'Focus started for 25 minutes.')
  assert.equal((await t.say('Stop focus')).focus,0);assert.equal((await t.say('Hello')).focus,null)
})
test('reminders of a saved task change without touching anything else',()=>{
  const record=saved('Finish the report',at(30,18),[1440,60]);record.data.task.sent_offsets='[1440]'
  const next=remindTask(record,[1440,30]);assert.equal(next.data.task.reminder_offsets,'[1440,30]');assert.equal(next.data.task.sent_offsets,'[1440]','what has rung does not ring again')
  assert.equal(next.data.task.remind_minutes,1440);assert.equal(next.data.traces,record.data.traces);assert.ok(next.updatedAt>record.updatedAt)
  assert.equal(remindTask(record,0).data.task.reminder_offsets,'[]');assert.throws(()=>remindTask(record,99999))
})
test('a new chat forgets the open question',async()=>{
  const t=talk();await t.say('Remind me to study tomorrow at 5 PM');t.chat.reset()
  const answer=await t.say('Confirm');assert.equal(answer.changed.length,0);assert.ok(!answer.reply.confirmable)
})
