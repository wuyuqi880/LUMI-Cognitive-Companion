import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { dayLog, activityDay } from '../../src/shared/activity.ts'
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
test('completion time survives backup, suppresses reminders and clears on reopen',()=>{
 const s=new CognitiveService(':memory:')
 try{
  const r=s.preview({title:'Completion history',dueAt:at(7200).toISOString(),importance:3,workloadHours:1},now)
  assert.ok(r.ok)
  const {id}=s.confirm(r.previewId,now)
  const done=s.store.setCompleted(id,true)
  assert.ok(done.completedAt)
  assert.equal(s.store.setWorkflow(id,'done').completedAt,done.completedAt)
  assert.equal(s.store.dueReminders(at(7200)).length,0)
  const backup=s.store.snapshot()
  assert.equal(s.store.setCompleted(id,false).completedAt,undefined)
  s.store.replaceSnapshot(backup)
  assert.equal(s.store.getTask(id).completedAt,done.completedAt)
  delete backup.tasks[0].completed_at
  s.store.replaceSnapshot(backup)
  assert.equal(s.store.getTask(id).status,'completed')
  assert.equal(s.store.getTask(id).completedAt,undefined)
 }finally{s.close()}
})
test('completion day persists across a full database restart',()=>{
 const folder=mkdtempSync(join(tmpdir(),'lumi-completion-'))
 const file=join(folder,'tasks.sqlite')
 try{
  const first=new CognitiveService(file)
  const done=(()=>{
   try{
    const r=first.preview({title:'Restart test',dueAt:at(7200).toISOString(),importance:3,workloadHours:1},now)
    assert.ok(r.ok)
    return first.store.setCompleted(first.confirm(r.previewId,now).id,true)
   }finally{first.close()}
  })()
  const second=new CognitiveService(file)
  try{
   const restored=second.store.getTask(done.id)
   assert.equal(restored.status,'completed')
   assert.ok(restored.completedAt)
   assert.equal(restored.completedAt,done.completedAt)
  }finally{second.close()}
 }finally{rmSync(folder,{recursive:true,force:true})}
})

test('planner persists separately from task reminders, restores history and accepts older backups',()=>{
 const folder=mkdtempSync(join(tmpdir(),'lumi-planner-'))
 const path=join(folder,'planner.sqlite')
 const habit={id:'habit-1',kind:'habit',title:'Read',days:['2026-12-25','2026-12-26'],target:'',done:false,pinned:false}
 try {
  const first=new CognitiveService(path)
  try {
   first.store.savePlan(habit)
   first.store.savePlan({...habit,id:'note',kind:'memo',days:[],pinned:true})
   assert.equal(first.store.listTasks().length,0)
  }finally{first.close()}
  const second=new CognitiveService(path)
  try{
   const snapshot=second.store.snapshot()
   assert.deepEqual(snapshot.planner?.[0],habit)
   assert.equal(snapshot.planner?.[1].pinned,true)
   second.clearTasks()
   assert.deepEqual(second.store.listPlanner(),[])
   second.replaceSnapshot(snapshot)
   assert.deepEqual(second.store.listPlanner(),snapshot.planner)
   assert.equal(second.store.savePlan(habit,true).length,1)
   second.replaceSnapshot({...snapshot,planner:undefined})
   assert.deepEqual(second.store.listPlanner(),[])
  }finally{second.close()}
 }finally{rmSync(folder,{recursive:true,force:true})}
})

test('invalid planner dates cannot overwrite saved data',()=>{
 const s=new CognitiveService(':memory:')
 try {
  const entry={id:'goal',kind:'long',title:'Graduate',days:[],target:'2027-06-01',done:false,pinned:false}
  s.store.savePlan(entry)
  assert.throws(()=>s.replaceSnapshot({...s.store.snapshot(),planner:[{...entry,target:'2027-02-30'}]}))
  assert.deepEqual(s.store.listPlanner(),[entry])
 }finally{s.close()}
})

test('focus counts running time only, including natural end and midnight split',()=>{
 const s=new CognitiveService(':memory:')
 const t=new Date(2026,11,26,23,59,0)
 const after=(seconds:number)=>new Date(t.getTime()+seconds*1000)
 try{
  const db=s.store
  db.controlFocus('start',300,t)
  db.controlFocus('pause',undefined,after(90))
  db.controlFocus('resume',undefined,after(150))
  const log=db.listActivities()
  assert.equal(dayLog(log,'2026-12-26',+after(160)).focus,60000)
  assert.equal(dayLog(log,'2026-12-27',+after(160)).focus,40000)
  assert.equal(dayLog(log,'2026-12-27',+after(700)).focus,240000)
  db.controlFocus('reset',undefined,after(175))
  assert.equal(dayLog(db.listActivities(),'2026-12-27',+after(700)).focus,55000)
 }finally{s.close()}
})
test('water and manual entries round trip, with daily reset, goal history and undo',()=>{
 const s=new CognitiveService(':memory:')
 try{
  const db=s.store,day=activityDay(+now),tomorrow=at(86400)
  db.logActivity({kind:'water',ml:250},now)
  db.logActivity({kind:'target',ml:2000},tomorrow)
  db.logActivity({kind:'activity',title:'Study',start:+now,end:+at(900)})
  const backup=db.snapshot()
  db.clearTasks()
  assert.deepEqual(db.listActivities(),[])
  db.replaceSnapshot(backup)
  const rows=db.listActivities()
  assert.equal(dayLog(rows,day,+tomorrow).target,1800)
  assert.equal(dayLog(rows,day,+tomorrow).water,250)
  assert.equal(dayLog(rows,activityDay(+tomorrow),+tomorrow).water,0)
  assert.equal(dayLog(rows,activityDay(+tomorrow),+tomorrow).target,2000)
  assert.equal(dayLog(db.removeActivity(rows[0].id),day,+tomorrow).rows[0].title,'Study')
  assert.throws(()=>db.logActivity({kind:'water',ml:-1}))
  assert.throws(()=>db.logActivity({kind:'focus'}))
  assert.throws(()=>db.replaceSnapshot({...backup,activities:[{}]}))
 }finally{s.close()}
})
