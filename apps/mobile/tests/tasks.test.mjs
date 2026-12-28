import {test} from 'node:test'
import assert from 'node:assert/strict'
import {tasksOf,prepareTask,confirmTask,moveTask,planRecord,toggleHabitDay,stepFocus,noFocus,focusRemaining,readFocus,workflowOf} from '../src/task-records.mjs'
import {validRecord} from '../../desktop/src/shared/life-sync.ts'
import {applyCognitive,snapshotRecords} from '../../desktop/src/main/cognitive/sync-bridge.ts'
import {validateTaskSnapshot} from '../../desktop/src/main/cognitive/task-snapshot.ts'
import {inferPriority} from '../../desktop/src/main/cognitive/engine.ts'

const now=new Date('2026-12-28T04:00:00Z'),empty={tasks:[],traces:[],reminders:[],preferences:[]}
let n=0;const makeId=()=>'id-'+String(++n).padStart(4,'0')
const draft=(over={})=>({title:'Finish the report',dueAt:'2026-12-30T10:00:00.000Z',importance:4,workloadHours:6,...over})
const create=(records=[],over={},offsets=[60])=>{const p=prepareTask(records,draft(over),{now});assert.ok(p.ok,JSON.stringify(p));return confirmTask(records,p.preview,offsets,{now,makeId})}

test('a task made on the web carries the real decision and is accepted by the Windows store format',()=>{
  const record=create([],{},[1440,60,60])
  assert.ok(validRecord(record))
  const view=tasksOf([record])[0],expected=inferPriority(draft(),now)
  assert.equal(view.priority,expected.priority);assert.equal(view.decision.score,expected.score);assert.deepEqual(view.reminderOffsets,[1440,60])
  const desktop=validateTaskSnapshot(applyCognitive(empty,[record]))
  assert.equal(desktop.tasks[0].title,'Finish the report');assert.equal(desktop.tasks[0].remind_minutes,1440);assert.equal(desktop.traces.length,1)
  // Round trip: the Windows app exports the same record content it received.
  const back=snapshotRecords(desktop).find(r=>r.id===record.id)
  assert.deepEqual(JSON.parse(JSON.stringify(back.data)),JSON.parse(JSON.stringify(record.data)))
})
test('validation and duplicate rules match the engine, and conflicts are reported before saving',()=>{
  const first=create()
  assert.equal(prepareTask([first],draft(),{now}).ok,false)
  assert.equal(prepareTask([],draft({dueAt:'2026-12-01T10:00:00.000Z'}),{now}).ok,false)
  const conflict=prepareTask([first],draft({title:'Another task'}),{now})
  assert.ok(conflict.ok);assert.equal(conflict.preview.conflicts[0].kind,'same-deadline')
  assert.throws(()=>confirmTask([first],{draft:draft()},[60],{now,makeId}),/identical task/)
  assert.throws(()=>create([],{},[0]),/Unsupported reminder/)
})
test('editing keeps identity and history; a new deadline clears sent reminders, the same one keeps them',()=>{
  const first=create([],{},[60,10])
  first.data.task.sent_offsets='[60]'
  const same=prepareTask([first],draft({title:'Finish the final report'}),{editId:first.data.task.id,now})
  const kept=confirmTask([first],same.preview,[60,10],{editId:first.data.task.id,now,makeId})
  assert.equal(kept.id,first.id);assert.equal(kept.data.task.sent_offsets,'[60]');assert.equal(kept.data.traces.length,2);assert.ok(kept.updatedAt>first.updatedAt)
  const later=prepareTask([first],draft({dueAt:'2027-01-02T10:00:00.000Z'}),{editId:first.data.task.id,now})
  assert.equal(confirmTask([first],later.preview,[60],{editId:first.data.task.id,now,makeId}).data.task.sent_offsets,null)
  assert.throws(()=>confirmTask([],same.preview,[60],{editId:first.data.task.id,now,makeId}),/removed on another device/)
})
test('board moves set and clear completion the way Windows does',()=>{
  const first=create(),doing=moveTask(first,'doing',+now+1),done=moveTask(doing,'done',+now+2),again=moveTask(done,'done',+now+9000),open=moveTask(again,'todo',+now+9001)
  assert.equal(workflowOf(tasksOf([doing])[0]),'doing');assert.equal(workflowOf(tasksOf([done])[0]),'done')
  assert.equal(again.data.task.completed_at,done.data.task.completed_at);assert.equal(open.data.task.completed_at,null);assert.equal(open.data.task.in_progress,0)
  assert.doesNotThrow(()=>validateTaskSnapshot(applyCognitive(empty,[open])))
})
test('goals, habits and memos use the shared planner format',()=>{
  const item={id:'habit-1',kind:'habit',title:' Read ',target:'',pinned:false,done:false,days:[]}
  const saved=planRecord([],toggleHabitDay(item,'2026-12-28'),1000)
  assert.ok(validRecord(saved));assert.deepEqual(saved.data.item.days,['2026-12-28']);assert.equal(saved.data.item.title,'Read')
  const undone=planRecord([saved],toggleHabitDay(saved.data.item,'2026-12-28'),1000)
  assert.deepEqual(undone.data.item.days,[]);assert.ok(undone.updatedAt>saved.updatedAt)
  assert.throws(()=>planRecord([],{...item,title:' '}),/Invalid planner entry/)
})
test('focus records only elapsed time through pause, resume, finish and cancel',()=>{
  const start=+now,records=new Map(),apply=r=>{for(const x of r.changes)records.set(x.id,x);return r.state},rows=()=>[...records.values()]
  const total=at=>rows().reduce((sum,r)=>sum+Math.max(0,Math.min(at,r.data.entry.end)-r.data.entry.start),0)
  let state=apply(stepFocus(noFocus,'start',1500,rows(),{now:start,makeId}))
  assert.equal(focusRemaining(state,start+60000),1440)
  state=apply(stepFocus(state,'pause',undefined,rows(),{now:start+600000,makeId}))
  assert.equal(state.until,null);assert.equal(state.paused,900);assert.equal(total(start+3600000),600000)
  state=apply(stepFocus(state,'resume',undefined,rows(),{now:start+1200000,makeId}))
  state=apply(stepFocus(state,'finish',undefined,rows(),{now:start+1500000,makeId}))
  assert.equal(focusRemaining(state,start+1500000),0);assert.equal(total(start+9e6),900000);assert.ok(rows().every(validRecord))
  state=apply(stepFocus(noFocus,'start',600,rows(),{now:start+2e6,makeId}))
  state=apply(stepFocus(state,'reset',undefined,rows(),{now:start+2e6+60000,makeId}))
  assert.deepEqual(state,noFocus);assert.equal(total(start+9e6),960000)
  assert.throws(()=>stepFocus(noFocus,'start',10,[]),/1 to 180/)
  assert.deepEqual(readFocus('{"until":"nope","seconds":-1}'),noFocus);assert.deepEqual(readFocus('broken'),noFocus)
})
