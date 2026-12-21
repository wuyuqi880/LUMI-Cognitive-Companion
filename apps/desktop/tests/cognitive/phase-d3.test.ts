import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync,readFileSync,writeFileSync,existsSync,rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { randomBytes, createCipheriv,createDecipheriv } from 'node:crypto'
import { CognitiveService } from '../../src/main/cognitive/store.ts'
import { TaskVault, type Protector } from '../../src/main/cognitive/task-vault.ts'
import { encodeBackup,decodeBackup } from '../../src/main/cognitive/data-crypto.ts'
const now=new Date('2026-12-20T10:00:00Z'),draft={title:'Private fictional data sentinel D3',dueAt:'2026-12-21T18:00:00Z',importance:4,workloadHours:2}
const pass='Fictional password 2026!'
function protector(){
 const key=randomBytes(32)
 return {available:()=>true,encrypt(text:string){const iv=randomBytes(12),c=createCipheriv('aes-256-gcm',key,iv);return Buffer.concat([iv,c.update(text),c.final(),c.getAuthTag()])},decrypt(data:Buffer){const d=createDecipheriv('aes-256-gcm',key,data.subarray(0,12));d.setAuthTag(data.subarray(-16));return Buffer.concat([d.update(data.subarray(12,-16)),d.final()]).toString()}} satisfies Protector
}
function fixture(run:(path:string,p:Protector)=>void){const root=mkdtempSync(join(tmpdir(),'lumi-d3-'));try{run(join(root,'tasks.sqlite'),protector())}finally{rmSync(root,{recursive:true,force:true})}}
function add(s:CognitiveService,title=draft.title){const p=s.preview({...draft,title},now);assert.ok(p.ok);return s.confirm(p.previewId,now)}
test('D3 encrypted snapshot survives reopen with decisions and reminder receipts',()=>fixture((path,p)=>{
 const s=new CognitiveService(path,new TaskVault(path,p));const t=add(s);s.store.markReminded(t.id,now,{action:'notify',rule:'CTX-08',explanation:'fictional'});s.store.savePreferences({...s.store.getPreferences(),notificationsEnabled:false},now)
 const expected=s.store.snapshot();s.close()
 assert.ok(!existsSync(path));const disk=readFileSync(path+'.enc');assert.ok(!disk.includes(draft.title));assert.ok(!disk.includes('SQLite format 3'))
 const reopened=new CognitiveService(path,new TaskVault(path,p));assert.deepEqual(reopened.store.snapshot(),expected);reopened.close()
}))
test('D3 legacy database migration retains all rows and removes plaintext only after verification',()=>fixture((path,p)=>{
 const old=new CognitiveService(path);add(old);const expected=old.store.snapshot();old.close();assert.ok(existsSync(path))
 const s=new CognitiveService(path,new TaskVault(path,p));assert.deepEqual(s.store.snapshot(),expected);assert.ok(!existsSync(path));assert.ok(existsSync(path+'.enc'));s.close()
}))
test('D3 unavailable OS encryption leaves legacy data untouched',()=>fixture((path,p)=>{
 const old=new CognitiveService(path);add(old);old.close();const before=readFileSync(path)
 assert.throws(()=>new CognitiveService(path,new TaskVault(path,{...p,available:()=>false})),/encryption/)
 assert.deepEqual(readFileSync(path),before);assert.ok(!existsSync(path+'.enc'))
}))
test('D3 encryption failure during migration leaves original intact',()=>fixture((path,p)=>{
 const old=new CognitiveService(path);add(old);old.close();const before=readFileSync(path)
 assert.throws(()=>new CognitiveService(path,new TaskVault(path,{...p,encrypt:()=>{throw new Error('Injected failure')}})),/Injected/)
 assert.deepEqual(readFileSync(path),before);assert.ok(!existsSync(path+'.enc'))
}))
test('D3 persisted write failure rolls back in-memory mutation and file',()=>fixture((path,p)=>{
 let fail=false;const vault=new TaskVault(path,{...p,encrypt:text=>{if(fail)throw new Error('Injected write failure');return p.encrypt(text)}})
 const s=new CognitiveService(path,vault);const t=add(s);const before=s.store.snapshot(),disk=readFileSync(path+'.enc');fail=true
 assert.throws(()=>s.store.setCompleted(t.id,true),/Injected/)
 assert.deepEqual(s.store.snapshot(),before);assert.deepEqual(readFileSync(path+'.enc'),disk);s.close()
}))
test('D3 corrupt encrypted data is not replaced with an empty database',()=>fixture((path,p)=>{
 const s=new CognitiveService(path,new TaskVault(path,p));add(s);s.close();const bad=Buffer.from('damaged vault');writeFileSync(path+'.enc',bad)
 assert.throws(()=>new CognitiveService(path,new TaskVault(path,p)));assert.deepEqual(readFileSync(path+'.enc'),bad)
}))
test('D3 differing legacy and encrypted versions are not silently overwritten',()=>fixture((path,p)=>{
 const s=new CognitiveService(path,new TaskVault(path,p));add(s);s.close();const disk=readFileSync(path+'.enc')
 const old=new CognitiveService(path);add(old,'Different legacy task');old.close();const before=readFileSync(path)
 assert.throws(()=>new CognitiveService(path,new TaskVault(path,p)),/differ/);assert.deepEqual(readFileSync(path),before);assert.deepEqual(readFileSync(path+'.enc'),disk)
}))
test('D3 encrypted portable backup round trip, wrong password and tamper rejection',()=>{
 const payload={category:'tasks' as const,data:{title:draft.title}},a=encodeBackup(payload,pass),b=encodeBackup(payload,pass)
 assert.ok(!a.includes(draft.title));assert.notDeepEqual(a,b);assert.deepEqual(decodeBackup(a,pass),payload)
 assert.throws(()=>decodeBackup(a,'Wrong password 1234'),/Incorrect password/)
 const bad=Buffer.from(a);bad[bad.length-1]^=1;assert.throws(()=>decodeBackup(bad,pass),/damaged/)
 assert.throws(()=>encodeBackup(payload,'short'),/12/)
})
test('D3 restore preserves task history and preferences, invalid restore is atomic',()=>fixture((path,p)=>{
 const s=new CognitiveService(path,new TaskVault(path,p));const task=add(s);s.store.markReminded(task.id,now,{action:'notify',rule:'CTX-08',explanation:'fictional'});const expected=s.store.snapshot()
 const backup=encodeBackup({category:'tasks',data:expected},pass);s.clearTasks();assert.equal(s.store.listTasks().length,0);s.replaceSnapshot(decodeBackup(backup,pass).data)
 assert.deepEqual(s.store.snapshot(),expected);const invalid=structuredClone(expected);invalid.traces[0].task_id='unmatched'
 assert.throws(()=>s.replaceSnapshot(invalid),/Invalid task backup/);assert.deepEqual(s.store.snapshot(),expected)
 s.clearTasks();assert.equal(s.store.snapshot().traces.length,0);assert.equal(s.store.snapshot().reminders.length,0);s.close()
}))
test('D3 restore invalidates unsaved confirmation tokens',()=>fixture((path,p)=>{
 const s=new CognitiveService(path,new TaskVault(path,p)), preview=s.preview(draft,now);assert.ok(preview.ok);s.replaceSnapshot(s.store.snapshot());assert.throws(()=>s.confirm(preview.previewId,now),/Unknown/);s.close()
}))
