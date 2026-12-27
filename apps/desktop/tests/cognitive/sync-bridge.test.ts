import test from 'node:test'
import assert from 'node:assert/strict'
import {CognitiveService,CognitiveStore} from '../../src/main/cognitive/store.ts'
import {applyCognitive,reviseHeads} from '../../src/main/cognitive/sync-bridge.ts'
import {mergeRecords} from '../../src/shared/life-sync.ts'
test('mobile water reaches real desktop database; deletion stays deleted',()=>{
 const store=new CognitiveStore(':memory:')
 const day='2026-12-27', start=Date.parse(day+'T12:00')
 store.applySyncRecords([{id:'water-test',type:'water',updatedAt:100,data:{day,ml:250,start}}])
 assert.equal(store.listActivities().find(a=>a.id==='water-test')?.ml,250)
 const local=store.collectSyncRecords().find(r=>r.id==='water-test')!
 store.removeActivity('water-test')
 const deleted=store.collectSyncRecords().find(r=>r.id==='water-test')!
 assert.equal(deleted.deleted,true);assert.ok(deleted.updatedAt>local.updatedAt)
 store.applySyncRecords([local]);assert.equal(store.listActivities().length,0)
 store.db.close()
})
test('habit changes and tombstones round trip, private preferences excluded',()=>{
 const a=new CognitiveStore(':memory:'),b=new CognitiveStore(':memory:')
 a.savePlan({id:'habit-test',kind:'habit',title:'Read',target:'',pinned:false,done:false,days:[]})
 const records=a.collectSyncRecords()
 b.applySyncRecords(records)
 const habit=b.listPlanner()[0];assert.equal(habit.title,'Read')
 b.savePlan({...habit,days:['2026-12-27']})
 a.applySyncRecords(mergeRecords(records,b.collectSyncRecords()))
 assert.deepEqual(a.listPlanner()[0].days,['2026-12-27'])
 assert.ok(a.collectSyncRecords().every(r=>r.type==='plan'))
 a.db.close();b.db.close()
})
test('invalid inbound records fail before state replacement',()=>{
 const a=new CognitiveStore(':memory:')
 assert.throws(()=>applyCognitive(a.snapshot(),[{id:'plan:bad',type:'plan',updatedAt:1,data:{day:'2026-12-27',item:{id:'different'}}}]))
 assert.equal(a.listPlanner().length,0);a.db.close()
})
test('unchanged heads retain revision, deletions are monotonic',()=>{
 const r={id:'w',type:'water' as const,updatedAt:0,data:{day:'2026-12-27',ml:250}}
 const first=reviseHeads([r],[],10);assert.equal(first[0].updatedAt,10)
 assert.equal(reviseHeads([r],first,20)[0].updatedAt,10)
 assert.equal(reviseHeads([],first,20)[0].deleted,true)
})
test('task completion from mobile preserves fuzzy trace and reminder configuration',()=>{
 const a=new CognitiveService(':memory:'),b=new CognitiveStore(':memory:')
 const now=new Date('2026-12-27T08:00:00Z')
 try{
 const draft=a.preview({title:'Synced task',dueAt:'2026-12-27T14:00:00Z',importance:4,workloadHours:2},now)
 assert.ok(draft.ok);const task=a.confirm(draft.previewId,now,[30,60])
 b.applySyncRecords(a.store.collectSyncRecords())
 assert.equal(b.getTask(task.id).title,task.title)
 b.setCompleted(task.id,true);a.store.applySyncRecords(b.collectSyncRecords())
 assert.equal(a.store.getTask(task.id).status,'completed')
 assert.equal(a.store.snapshot().traces.length,1)
 assert.deepEqual(a.store.getTask(task.id).reminderOffsets,[60,30])
 }finally{a.close();b.db.close()}
})
