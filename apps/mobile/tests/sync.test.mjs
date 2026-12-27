import {test} from 'node:test';import assert from 'node:assert/strict';import {encryptRecord,decryptRecord,mergeRecords,syncRecords} from '../../desktop/src/shared/life-sync.ts'
const a={id:'journal:2026-12-27',type:'journal',updatedAt:1,data:{day:'2026-12-27',title:'Private',body:'secret',book:'Daily life',mood:'Happy'}}
test('encrypted record round trip, wrong passphrase and tamper',async()=>{const encrypted=await encryptRecord(a,'very long passphrase');assert.ok(!encrypted.ciphertext.includes('secret'));assert.deepEqual(await decryptRecord(encrypted,'very long passphrase'),a);await assert.rejects(decryptRecord(encrypted,'another passphrase'));await assert.rejects(decryptRecord({...encrypted,version:2},'very long passphrase'))})
test('latest record and deletion merge',()=>{const tomb={...a,updatedAt:2,deleted:true,data:null};assert.deepEqual(mergeRecords([a],[tomb]),[tomb]);assert.deepEqual(mergeRecords([tomb],[a]),[tomb])})
test('two clients sync via simulated REST, wrong secret cannot write',async(t)=>{
 const rows=new Map();let writes=0;
 t.mock.method(globalThis,'fetch',async(url,options)=>{
  if(url.includes('/auth/'))return Response.json({access_token:'test'});
  if(url.includes('/rpc/')){const r=JSON.parse(options.body);const old=rows.get(r.p_record_id);if(!old||old.version<r.p_version){rows.set(r.p_record_id,{record_id:r.p_record_id,version:r.p_version,ciphertext:r.p_ciphertext});writes++}return Response.json(null)}
  return Response.json([...rows.values()]);
 });
 const c={url:'https://test.supabase.co',anon:'mock',email:'test@example.invalid',password:'fake',passphrase:'very long passphrase'};
 const reminder={id:'reminder-1',type:'reminder',updatedAt:4,data:{day:'2026-12-27',title:'test reminder',dueAt:100,done:false}};
 await syncRecords(c,[a]);const second=await syncRecords(c,[reminder]);assert.equal(second.length,2);assert.equal(rows.size,2);assert.ok([...rows.values()].every(r=>!r.ciphertext.includes('test reminder')&&!r.ciphertext.includes('secret')));
 const updated={...reminder,updatedAt:5,data:{...reminder.data,done:true}};await syncRecords(c,[updated]);const first=await syncRecords(c,[a]);assert.deepEqual(first.find(r=>r.id===reminder.id),updated);
 const before=writes;await assert.rejects(syncRecords({...c,passphrase:'incorrect passphrase'},[a]),/nothing uploaded/);assert.equal(writes,before);
 const tomb={...a,updatedAt:1,deleted:true,data:null};await syncRecords(c,[tomb]);const after=await syncRecords(c,[]);assert.equal(after.find(r=>r.id===a.id).deleted,true);
});

test('two offline edits stop sync until explicit conflict choice',async(t)=>{
 const rows=new Map();let writes=0;
 t.mock.method(globalThis,'fetch',async(url,options)=>{
  if(url.includes('/auth/'))return Response.json({access_token:'test'});
  if(url.includes('/rpc/')){const r=JSON.parse(options.body);rows.set(r.p_record_id,{record_id:r.p_record_id,version:r.p_version,ciphertext:r.p_ciphertext});writes++;return Response.json(null)}
  return Response.json([...rows.values()]);
 });
 const c={url:'https://test.supabase.co',anon:'mock',email:'test@example.invalid',password:'fake',passphrase:'very long passphrase'};
 await syncRecords(c,[a]);const known={[a.id]:a.updatedAt};
 const remote={...a,updatedAt:2,data:{...a.data,body:'remote edit'}};
 await syncRecords(c,[remote],undefined,known);
 const local={...a,updatedAt:3,data:{...a.data,body:'local edit'}};
 const before=writes;await assert.rejects(syncRecords(c,[local],undefined,known),/Sync conflict/);assert.equal(writes,before);
 const result=await syncRecords({...c,conflict:'local'},[local],undefined,known);assert.equal(result[0].data.body,'local edit');assert.ok(result[0].updatedAt>3);
});
