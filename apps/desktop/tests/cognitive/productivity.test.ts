import test from 'node:test'
import assert from 'node:assert/strict'
import { CognitiveService } from '../../src/main/cognitive/store.ts'
import { decideReminder } from '../../src/main/cognitive/preferences.ts'
const now=new Date('2026-12-23T08:00:00Z')
const at=(seconds:number)=>new Date(now.getTime()+seconds*1000)
test('workflow integrates with completion and can round trip through task backup',()=>{
 const s=new CognitiveService(':memory:')
 try{
  const r=s.preview({title:'Workflow test task',dueAt:at(7200).toISOString(),importance:3,workloadHours:1},now)
  assert.ok(r.ok);const task=s.confirm(r.previewId,now)
  s.store.setWorkflow(task.id,'doing')
  assert.equal(s.store.getTask(task.id).inProgress,true)
  assert.equal(s.store.getTask(task.id).status,'pending')
  const snap=s.store.snapshot()
  s.store.setWorkflow(task.id,'done')
  assert.equal(s.store.getTask(task.id).status,'completed')
  s.store.replaceSnapshot(snap)
  assert.equal(s.store.getTask(task.id).inProgress,true)
  s.store.setCompleted(task.id,true)
  assert.equal(s.store.getTask(task.id).inProgress,undefined)
  s.store.setCompleted(task.id,false)
  assert.equal(s.store.getTask(task.id).status,'pending')
 }finally{s.close()}
})
test('focus pause releases reminder deferral and resume retains remaining duration',()=>{
 const s=new CognitiveService(':memory:')
 try{
  const start=s.store.controlFocus('start',1500,now)
  assert.equal(start.focusUntil,at(1500).toISOString())
  const pause=s.store.controlFocus('pause',undefined,at(90))
  assert.equal(pause.focusUntil,null)
  assert.equal(pause.focusPausedSeconds,1410)
  const resumed=s.store.controlFocus('resume',undefined,at(200))
  assert.equal(resumed.focusUntil,at(1610).toISOString())
  assert.equal(resumed.focusPausedSeconds,null)
  const task={dueAt:at(3600).toISOString(),remindMinutes:60,status:'pending' as const}
  assert.equal(decideReminder(task,pause,at(90)).action,'notify')
  assert.equal(decideReminder(task,resumed,at(200)).action,'defer')
  const snapshot=s.store.snapshot()
  s.store.controlFocus('reset')
  s.store.replaceSnapshot(snapshot)
  assert.equal(s.store.getPreferences().focusUntil,at(1610).toISOString())
  assert.throws(()=>s.store.controlFocus('start',-1),/Choose/)
 }finally{s.close()}
})

test('multiple custom reminders persist and each fires once across backup restore',()=>{
 const s=new CognitiveService(':memory:')
 try{
  const r=s.preview({title:'Multi reminder test',dueAt:at(7200).toISOString(),importance:3,workloadHours:1},now)
  assert.ok(r.ok);const t=s.confirm(r.previewId,now,[90,17,-1])
  assert.deepEqual(s.store.getTask(t.id).reminderOffsets,[90,17,-1])
  assert.equal(s.store.dueReminders(at(1799)).length,0)
  assert.equal(s.store.dueReminders(at(1800))[0].remindMinutes,90)
  s.store.markReminded(t.id,at(1800),undefined,90)
  const snap=s.store.snapshot();s.store.replaceSnapshot(snap)
  assert.equal(s.store.dueReminders(at(1801)).length,0)
  assert.equal(s.store.dueReminders(at(6180))[0].remindMinutes,17)
  s.store.markReminded(t.id,at(6180),undefined,17)
  assert.equal(s.store.dueReminders(at(7199)).length,0)
  assert.equal(s.store.dueReminders(at(7200))[0].remindMinutes,-1)
  s.store.markReminded(t.id,at(7200),undefined,-1)
  assert.equal(s.store.dueReminders(at(7201)).length,0)
 }finally{s.close()}
})

test('finish preserves completed focus state while cancellation clears it',()=>{
 const s=new CognitiveService(':memory:')
 try{s.store.controlFocus('start',1500,now);const finished=s.store.controlFocus('finish',undefined,at(90));assert.equal(finished.focusUntil,at(90).toISOString());assert.equal(finished.focusPausedSeconds,null);assert.equal(s.store.controlFocus('reset').focusUntil,null)}finally{s.close()}
})
