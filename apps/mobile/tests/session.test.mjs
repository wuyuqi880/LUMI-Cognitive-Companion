import {test} from 'node:test';
import assert from 'node:assert/strict';
import {SyncSession} from '../../desktop/src/shared/sync-session.ts';
import {dueMobileReminders} from '../src/reminder-schedule.mjs';
const config={url:'https://example.invalid',anon:'fake',email:'test@example.invalid',password:'fake',passphrase:'test passphrase'};
test('session manual sync is off by default, opt-in wakes, stop aborts',async()=>{
 let runs=0,signal;const session=new SyncSession(async(_c,s)=>{runs++;signal=s},()=>{},60000);
 await session.start(config,false);assert.equal(session.status().enabled,false);session.wake();assert.equal(runs,1);
 await session.start(config,true);assert.equal(session.status().enabled,true);session.wake();await new Promise(r=>setImmediate(r));assert.equal(runs,3);session.stop();assert.equal(session.status().enabled,false);
 const pending=new SyncSession(async(_c,s)=>{signal=s;await new Promise(r=>s.addEventListener('abort',r,{once:true}))});const task=pending.start(config,true);pending.stop();await task;assert.ok(signal.aborted);assert.equal(pending.status().running,false)
});
test('sync conflict pauses automatic retry',async()=>{const session=new SyncSession(async()=>{throw Error('Sync conflict')});await assert.rejects(session.start(config,true),/conflict/);assert.equal(session.status().enabled,false);assert.equal(session.status().running,false)});
test('mobile due tasks and shared reminders respect offsets, sent and completed status',()=>{
 const now=Date.parse('2026-12-27T12:00:00Z');const t={title:'Study',due_at:'2026-12-27T12:10:00Z',status:'pending',reminder_offsets:'[15,10,0,-1]',sent_offsets:'[15]'};
 const records=[{id:'task:1',type:'task',data:{task:t}},{id:'task:2',type:'task',data:{task:{...t,status:'completed'}}},{id:'r1',type:'reminder',data:{title:'Water',dueAt:now-1000,done:false}},{id:'r2',type:'reminder',data:{title:'Old',dueAt:now-50000000,done:false}}];
 assert.deepEqual(dueMobileReminders(records,now).map(r=>r.title),['Water','Study'])
});
