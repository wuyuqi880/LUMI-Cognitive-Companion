import {test} from 'node:test';import assert from 'node:assert/strict';import {validRecord,encryptRecord,decryptRecord,mergeRecords,syncRecords,encryptBackup,decryptBackup,planBackupRestore} from '../../desktop/src/shared/life-sync.ts'
const a={id:'journal:2026-12-27',type:'journal',updatedAt:1,data:{day:'2026-12-27',title:'Private',body:'secret',book:'Daily life',mood:'Happy'}}
test('encrypted record round trip, wrong passphrase and tamper',async()=>{const encrypted=await encryptRecord(a,'very long passphrase');assert.ok(!encrypted.ciphertext.includes('secret'));assert.deepEqual(await decryptRecord(encrypted,'very long passphrase'),a);await assert.rejects(decryptRecord(encrypted,'another passphrase'));await assert.rejects(decryptRecord({...encrypted,version:2},'very long passphrase'))})
test('latest record and deletion merge',()=>{const tomb={...a,updatedAt:2,deleted:true,data:null};assert.deepEqual(mergeRecords([a],[tomb]),[tomb]);assert.deepEqual(mergeRecords([tomb],[a]),[tomb])})
test('two clients sync via simulated REST, wrong secret cannot write',async(t)=>{
 const rows=new Map();let writes=0;
 t.mock.method(globalThis,'fetch',async(url,options)=>{
  if(url.includes('/auth/'))return Response.json({access_token:'test'});
  if(url.includes('/rpc/')){const r=JSON.parse(options.body);const old=rows.get(r.p_record_id);if((old?.version??null)!==r.p_expected_version)return Response.json(false);rows.set(r.p_record_id,{record_id:r.p_record_id,version:r.p_version,ciphertext:r.p_ciphertext});writes++;return Response.json(true)}
  return Response.json([...rows.values()]);
 });
 const c={url:'https://test.supabase.co',anon:'mock',email:'test@example.invalid',password:'fake',passphrase:'very long passphrase'};
 const reminder={id:'reminder-1',type:'reminder',updatedAt:4,data:{day:'2026-12-27',title:'test reminder',dueAt:100,done:false}};
 await syncRecords(c,[a]);const second=await syncRecords(c,[reminder]);assert.equal(second.length,2);assert.equal(rows.size,2);assert.ok([...rows.values()].every(r=>!r.ciphertext.includes('test reminder')&&!r.ciphertext.includes('secret')));
 const updated={...reminder,updatedAt:5,data:{...reminder.data,done:true}};await syncRecords(c,[updated],undefined,{[reminder.id]:4});const first=await syncRecords(c,[a]);assert.deepEqual(first.find(r=>r.id===reminder.id),updated);
 const before=writes;await assert.rejects(syncRecords({...c,passphrase:'incorrect passphrase'},[a]),/nothing uploaded/);assert.equal(writes,before);
 const tomb={...a,updatedAt:1,deleted:true,data:null};await syncRecords({...c,conflict:'local'},[tomb]);const after=await syncRecords(c,[]);assert.equal(after.find(r=>r.id===a.id).deleted,true);
});

test('two offline edits stop sync until explicit conflict choice',async(t)=>{
 const rows=new Map();let writes=0;
 t.mock.method(globalThis,'fetch',async(url,options)=>{
  if(url.includes('/auth/'))return Response.json({access_token:'test'});
  if(url.includes('/rpc/')){const r=JSON.parse(options.body);if((rows.get(r.p_record_id)?.version??null)!==r.p_expected_version)return Response.json(false);rows.set(r.p_record_id,{record_id:r.p_record_id,version:r.p_version,ciphertext:r.p_ciphertext});writes++;return Response.json(true)}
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

test('stale CAS write is rejected; first connection never silently overwrites',async(t)=>{
 let row=await encryptRecord(a,'very long passphrase'),writes=0,simulateRace=false
 t.mock.method(globalThis,'fetch',async(url,options)=>{
  if(url.includes('/auth/'))return Response.json({access_token:'test'});
  if(url.includes('/rpc/')){writes++;const r=JSON.parse(options.body);if(simulateRace||r.p_expected_version!==row.version)return Response.json(false);row={record_id:r.p_record_id,version:r.p_version,ciphertext:r.p_ciphertext};return Response.json(true)}
  return Response.json([row])
 });
 const c={url:'https://test.supabase.co',anon:'mock',email:'test@example.invalid',password:'fake',passphrase:'very long passphrase'};
 const local={...a,updatedAt:5,data:{...a.data,body:'local edit'}}
 await assert.rejects(syncRecords(c,[local]),/Sync conflict/);assert.equal(writes,0)
 simulateRace=true;await assert.rejects(syncRecords(c,[local],undefined,{[a.id]:1}),/during upload/);assert.equal(row.version,1)
});

test('encrypted offline backup round trip, wrong passphrase, keep existing conflicts',async()=>{
 const text=await encryptBackup([a],'local backup passphrase')
 assert.ok(!text.includes('secret'));assert.deepEqual(await decryptBackup(text,'local backup passphrase'),[a])
 await assert.rejects(decryptBackup(text,'incorrect passphrase'),/No records changed/)
 const other={...a,id:'journal:2026-12-28',data:{...a.data,day:'2026-12-28'}}
 const plan=planBackupRestore([{...a,data:{...a.data,body:'keep this'}}],[a,other])
 assert.equal(plan.skipped,1);assert.deepEqual(plan.add,[other])
});

test('malformed imported activities and record identity mismatch are rejected before any network request',async(t)=>{
 const start=Date.parse('2026-03-08T00:00Z'),id='icsd-20260308-'+'a'.repeat(40)
 const record={id:'activity:'+id,type:'activity',updatedAt:1,data:{day:'2026-03-08',entry:{id,kind:'activity',title:'Holiday',start,end:start+86400000,ml:0}}}
 assert.ok(validRecord(record))
 const invalid={...record,data:{...record.data,entry:{...record.data.entry,start:start+1000}}}
 assert.equal(validRecord(invalid),false);assert.equal(validRecord({...record,id:'activity:bad'}),false)
 let calls=0;t.mock.method(globalThis,'fetch',async()=>{calls++;throw Error('Unexpected request')})
 await assert.rejects(syncRecords({url:'https://test.supabase.co',passphrase:'very long passphrase'},[invalid]),/Invalid local sync records/)
 assert.equal(calls,0)
})
