// Shared reminders as the desktop window uses them: life:sync-reminder, life:sync-done and
// life:sync-change from the real src/main/life.ts, with a real SQLite file in a temporary folder.
// Only Electron itself is replaced. The "phone" is the shared sync code against a simulated project.
import test,{type TestContext} from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {mkdtempSync,readFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {CognitiveStore} from '../../src/main/cognitive/store.ts'
import {syncRecords,validRecord,type SyncConfig,type SyncRecord} from '../../src/shared/life-sync.ts'

type Handler=(event:null,...args:unknown[])=>unknown
const handlers=new Map<string,Handler>(),notices:string[]=[]
let quit:(()=>void)[]=[],profile=''
// Not real encryption, only unreadable enough to notice text that was stored without it.
const hide=(text:string)=>Buffer.from(text,'utf8').map(b=>b^90),show=(data:Uint8Array)=>Buffer.from(data).map(b=>b^90).toString('utf8')
class Notification{
  static isSupported(){return true}
  private options:{body:string}
  constructor(options:{body:string}){this.options=options}
  on(){}
  show(){notices.push(this.options.body)}
}
;(globalThis as Record<string,unknown>).__lumiElectron={
  app:{isPackaged:false,getPath:()=>profile,getAppPath:()=>process.cwd(),once:(_:string,work:()=>void)=>quit.push(work)},
  ipcMain:{handle:(name:string,work:Handler)=>handlers.set(name,work)},
  safeStorage:{isEncryptionAvailable:()=>true,getSelectedStorageBackend:()=>'gnome_libsecret',encryptString:hide,decryptString:show},
  BrowserWindow:{getAllWindows:()=>[]},powerMonitor:{on:()=>{}},Notification
}
const stand='data:text/javascript,'+encodeURIComponent('export const {app,ipcMain,safeStorage,BrowserWindow,powerMonitor,Notification}=globalThis.__lumiElectron')
registerHooks({resolve:(name,context,next)=>name==='electron'?{url:stand,format:'module',shortCircuit:true}:next(name,context)})
const {registerLife}=await import('../../src/main/life.ts')

const noon=new Date(2026,11,28,12).getTime(),minute=60000
const call=<T=void>(name:string,...args:unknown[])=>handlers.get(name)!(null,...args) as T
const reminders=()=>call<SyncRecord[]>('life:sync-extras').filter(r=>r.type==='reminder')
const only=()=>{const list=reminders();assert.equal(list.length,1);assert.ok(validRecord(list[0]));return list[0]}

/** A fresh LUMI at noon with one reminder due at five past. */
function desktop(t:TestContext){
  profile=mkdtempSync(join(tmpdir(),'lumi-reminders-'));handlers.clear();notices.length=0;quit=[]
  t.mock.timers.enable({apis:['Date','setInterval'],now:noon})
  const store=new CognitiveStore(':memory:')
  registerLife(store);call('life:sync-reminder','  Bring the blue folder  ',noon+5*minute)
  t.after(()=>{for(const work of quit)work();store.db.close();rmSync(profile,{recursive:true,force:true})})
  return only()
}

test('done and reopen change only that, and every change is newer than the last',t=>{
  const made=desktop(t)
  assert.deepEqual(made.data,{title:'Bring the blue folder',dueAt:noon+5*minute,day:'2026-12-28',done:false})
  // The clock stands still here, as it nearly does for two quick clicks.
  call('life:sync-done',made.id);const done=only();assert.deepEqual(done.data,{...made.data,done:true});assert.ok(done.updatedAt>made.updatedAt)
  call('life:sync-done',made.id,false);const open=only();assert.deepEqual(open.data,made.data);assert.ok(open.updatedAt>done.updatedAt)
  call('life:sync-done',made.id,true);assert.equal(only().data?.done,true)
})
test('a new time moves the reminder and its day, and keeps the rest',t=>{
  const made=desktop(t),tomorrow=new Date(2026,11,29,0,5).getTime()
  call('life:sync-change',made.id,tomorrow);const moved=only()
  assert.deepEqual(moved.data,{...made.data,dueAt:tomorrow,day:'2026-12-29'});assert.equal(moved.id,made.id);assert.ok(moved.updatedAt>made.updatedAt)
})
test('null deletes, nothing brings a deleted reminder back',t=>{
  const made=desktop(t);call('life:sync-change',made.id,null)
  const gone=only();assert.equal(gone.deleted,true);assert.equal(gone.data,null);assert.ok(gone.updatedAt>made.updatedAt)
  call('life:sync-done',made.id,false);call('life:sync-change',made.id,noon+minute);call('life:sync-change',made.id,null)
  assert.deepEqual(only(),gone)
})
test('a wrong time or an unknown reminder changes nothing',t=>{
  const made=desktop(t)
  for(const wrong of [NaN,Infinity,-Infinity,'2026-12-29',undefined,{}])assert.throws(()=>call('life:sync-change',made.id,wrong),/Invalid reminder/)
  call('life:sync-done','unknown');call('life:sync-change','unknown',noon);call('life:sync-change','unknown',null)
  assert.deepEqual(only(),made)
})
test('the title is never stored as readable text',t=>{
  const made=desktop(t);call('life:sync-done',made.id);call('life:sync-change',made.id,noon+minute)
  for(const work of quit.splice(0))work()
  assert.ok(!readFileSync(join(profile,'life-v1.sqlite')).includes('blue folder'))
})
test('a postponed reminder speaks again at its new time, a finished or deleted one stays silent',t=>{
  const made=desktop(t),wait=(minutes:number)=>t.mock.timers.tick(minutes*minute)
  wait(4);assert.equal(notices.length,0);wait(2);assert.deepEqual(notices,['Bring the blue folder']);wait(5);assert.equal(notices.length,1,'once for each time')
  call('life:sync-change',made.id,Date.now()+10*minute);wait(9);assert.equal(notices.length,1);wait(2);assert.equal(notices.length,2)
  call('life:sync-change',made.id,Date.now()+10*minute);call('life:sync-done',made.id);wait(12);assert.equal(notices.length,2)
  call('life:sync-reminder','Water the plant',Date.now()+minute);const plant=reminders().find(r=>r.id!==made.id)!
  call('life:sync-change',plant.id,null);wait(3);assert.equal(notices.length,2)
})
test('done, a new time and a deletion reach the phone with the next sync, and come back from it',async t=>{
  const made=desktop(t),rows=new Map<string,{record_id:string;version:number;ciphertext:string}>()
  t.mock.method(globalThis,'fetch',async(url:string,options:{body:string})=>{
    if(url.includes('/auth/'))return Response.json({access_token:'test'})
    if(!url.includes('/rpc/'))return Response.json([...rows.values()])
    const r=JSON.parse(options.body);if((rows.get(r.p_record_id)?.version??null)!==r.p_expected_version)return Response.json(false)
    rows.set(r.p_record_id,{record_id:r.p_record_id,version:r.p_version,ciphertext:r.p_ciphertext});return Response.json(true)
  })
  const config:SyncConfig={url:'https://test.supabase.co',anon:'mock',email:'test@example.invalid',password:'fake',passphrase:'very long passphrase'}
  let phone:SyncRecord[]=[]
  /** The phone sends what it has and takes what is newer, as its own sync does. */
  const onPhone=async()=>{phone=await syncRecords(config,phone,undefined,Object.fromEntries(phone.map(r=>[r.id,r.updatedAt])));return phone.find(r=>r.id===made.id)!}
  const both=async()=>{await call<Promise<void>>('life:sync',config);const there=await onPhone();assert.deepEqual(there,only());return there}
  assert.equal((await both()).data?.done,false)
  call('life:sync-done',made.id);assert.equal((await both()).data?.done,true)
  call('life:sync-done',made.id,false);call('life:sync-change',made.id,noon+60*minute)
  const later=await both();assert.equal(later.data?.done,false);assert.equal(later.data?.dueAt,noon+60*minute)
  // Finished on the phone, so finished here.
  phone=phone.map(r=>r.id===made.id?{...r,updatedAt:r.updatedAt+1,data:{...r.data,done:true}}:r)
  phone=await syncRecords(config,phone,undefined,{[made.id]:later.updatedAt});await call<Promise<void>>('life:sync',config);assert.equal(only().data?.done,true)
  call('life:sync-change',made.id,null);assert.equal((await both()).deleted,true)
})
