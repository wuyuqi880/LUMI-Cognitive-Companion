import test from 'node:test'
import assert from 'node:assert/strict'
import {makeDailyPlan,validateDailyBlocks,rankDaily,type DailyTask} from '../../src/shared/daily-plan.ts'
import {activityDay,dayLog} from '../../src/shared/activity.ts'
import {growthLedger,summarizeHistory,historyCSV,type HistoryData} from '../../src/shared/history.ts'
import {CognitiveService} from '../../src/main/cognitive/store.ts'
const ms=(h:string)=>Date.parse('2026-12-27T'+h)
const now=ms('08:00'),day=activityDay(now)
const task=(id:string,h:string,importance:number,workloadHours=1):DailyTask=>({id,title:id,dueAt:new Date(ms(h)).toISOString(),importance,workloadHours,status:'pending'})
const window={day,from:'09:00',to:'13:00',breakMinutes:10}
const fixed={id:'fixed',kind:'activity' as const,start:ms('10:00'),end:ms('11:00'),ml:0,title:'Appointment'}
test('fuzzy plans reserve appointments, breaks and deadlines; baseline is deterministic',()=>{
 const tasks=[task('urgent','12:00',5),task('later','17:00',3,2),{...task('sample','11:00',5),demo:true}]
 const r=makeDailyPlan(tasks,[fixed],window,now)
 assert.equal(r.ranked[0].task.id,'urgent');assert.equal(r.ranked.length,2)
 assert.ok(r.blocks.length>0);assert.ok(r.blocks.every(b=>b.end<=ms('10:00')||b.start>=ms('11:00')))
 assert.ok(r.blocks.every(b=>b.taskId!=='urgent'||b.end<=ms('12:00')))
 assert.deepEqual(validateDailyBlocks(tasks,[fixed],window,r.blocks,now),r.blocks)
 assert.deepEqual(makeDailyPlan(tasks,[fixed],window,now,true),makeDailyPlan(tasks,[fixed],window,now,true))
})
test('overdue recovery, impossible deadlines and quiet hours',()=>{
 const overdue=task('old','07:00',5),impossible=task('soon','08:01',5),future=task('future','17:00',3)
 const w={...window,quietStart:'10:00',quietEnd:'12:00',focusUntil:new Date(ms('09:30')).toISOString()}
 const r=makeDailyPlan([overdue,impossible,future],[],w,now)
 assert.equal(rankDaily([overdue,future],now)[0].overdue,true)
 assert.ok(r.blocks.every(b=>b.start>=ms('09:30')&&(b.end<=ms('10:00')||b.start>=ms('12:00'))))
 assert.ok(r.remaining.some(x=>x.taskId==='soon'))
 assert.throws(()=>validateDailyBlocks([future],[],w,[{taskId:'future',start:ms('10:30'),end:ms('11:00')}],now),/overlap/)
})
test('store confirms all blocks atomically, preserves task, and rejects duplicate/conflicting plan',()=>{
 const s=new CognitiveService(':memory:');try{
  const p=s.preview({title:'Study',dueAt:new Date(ms('17:00')).toISOString(),importance:4,workloadHours:1},new Date(now));assert.ok(p.ok)
  const original=s.confirm(p.previewId,new Date(now))
  const plan=makeDailyPlan(s.store.listTasks(),[],window,now)
  const bad=[...plan.blocks,{taskId:original.id,start:ms('12:00'),end:ms('12:30')}]
  assert.throws(()=>s.store.confirmDailyPlan(window,bad,new Date(now)),/workload/);assert.equal(s.store.listActivities().length,0)
  const rows=s.store.confirmDailyPlan(window,plan.blocks,new Date(now));assert.equal(rows.length,plan.blocks.length)
  assert.deepEqual(s.store.getTask(original.id),original)
  assert.throws(()=>s.store.confirmDailyPlan(window,plan.blocks,new Date(now)),/overlap|workload/)
  assert.equal(s.store.listActivities().length,rows.length)
  assert.ok(makeDailyPlan(s.store.listTasks(),rows,window,now).blocks.length===0)
  const snapshot=s.store.snapshot();s.store.replaceSnapshot(snapshot);assert.deepEqual(s.store.listActivities(),rows)
  assert.equal(s.store.collectSyncRecords().filter(r=>r.type==='activity').length,rows.length)
 }finally{s.close()}
})
const yesterday='2026-12-26'
const focus={id:'f',kind:'focus' as const,start:Date.parse(yesterday+'T23:50'),end:ms('00:20'),title:'Focus',ml:0}
const habit={id:'h',kind:'habit' as const,title:'Read',days:[yesterday,day,day],done:false,pinned:false,target:''}
const done={id:'done',status:'completed',dueAt:new Date(ms('08:00')).toISOString(),completedAt:new Date(ms('00:01')).toISOString()}
const data:HistoryData={tasks:[done,{...done,id:'old',completedAt:undefined},{...done,id:'demo',demo:true}],activities:[focus,{...focus,id:'overlap',start:ms('00:00'),end:ms('00:15')},{id:'water',kind:'water',start:ms('01:00'),end:ms('01:00'),ml:250,title:''}],habits:[habit],journals:[{day,mood:'Happy'}]}
test('history counts real completion dates, midnight focus, overlap, habits and empty periods',()=>{
 const s=summarizeHistory(data,now,'week')
 assert.equal(s.days.length,7);assert.equal(s.total.completed,1);assert.equal(s.total.due,2)
 assert.equal(s.total.focusMinutes,30);assert.equal(s.days.at(-1)?.focusMinutes,20);assert.equal(s.total.habits,2);assert.equal(s.total.water,250);assert.equal(s.moods.Happy,1);assert.equal(s.missingCompletion,1)
 assert.equal(dayLog([focus],day,now).focus/60000,20)
 const csv=historyCSV(s.days);assert.ok(csv.includes('2026-12-27,1,2,2,20.00,250,1,1'));assert.ok(!csv.includes('Happy'))
 const empty=summarizeHistory({tasks:[],habits:[],activities:[],journals:[]},now,'month');assert.equal(empty.days.length,27);assert.equal(empty.total.completed,0)
})
test('growth is a reconciled idempotent ledger; undo and delete adjust points',()=>{
 const first=growthLedger(data,[day,day],now)
 assert.equal(first.points,10+10+6+3);assert.equal(new Set(first.entries.map(e=>e.id)).size,first.entries.length)
 assert.deepEqual(growthLedger(data,[day,day],now),first)
 const second=growthLedger({...data,tasks:[{...done,status:'pending'}],habits:[],activities:[]},[],now)
 assert.equal(second.points,0)
})
test('focus during DST local midnight boundaries uses elapsed time, not assumed 24 hours',()=>{
 const d='2026-03-08',start=Date.parse(d+'T00:00'),end=Date.parse('2026-03-09T00:00')
 const entry={id:'dst',kind:'focus' as const,start,end,title:'Focus',ml:0}
 const result=summarizeHistory({tasks:[],habits:[],journals:[],activities:[entry]},end-1,'week')
 assert.ok(Math.abs(result.days.at(-1)!.focusMinutes-(end-start)/60000)<.001)
})
