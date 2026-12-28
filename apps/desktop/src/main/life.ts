import { readFileSync, existsSync } from 'node:fs'
import { normalizeJournalLayout, validMoodEmoji, type PhotoKind, type JournalEntry } from '../shared/life.ts'
import { DatabaseSync } from 'node:sqlite'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'
import { app, ipcMain, safeStorage, Notification, BrowserWindow, powerMonitor } from 'electron'
import type { LifePhoto, LifeUpload } from '../shared/life.ts'
import {syncScope, syncRecords, sameSnapshot, validRecord, type SyncRecord, type SyncConfig, type SyncType } from '../shared/life-sync.ts'
import {SyncSession} from '../shared/sync-session.ts'
import type { InferenceSession } from 'onnxruntime-node'

let session:Promise<InferenceSession>|undefined
async function segment(input:Float32Array):Promise<Float32Array>{
  if (!(input instanceof Float32Array) || input.length!==3*320*320) throw Error('Invalid image dimensions.')
  const ort=await import('onnxruntime-node')
  const path=app.isPackaged?join(process.resourcesPath,'u2netp.onnx'):join(app.getAppPath(),'resources','u2netp.onnx')
  session??=ort.InferenceSession.create(path,{intraOpNumThreads:2,interOpNumThreads:1})
    .catch(e=>{session=undefined;throw e})
  const model=await session
  const name=model.outputNames[0]
  const result=await model.run({[model.inputNames[0]]:new ort.Tensor('float32',input,[1,3,320,320])},[name])
  return result[name].data as Float32Array
}
function validateDay(day:string):void {
  if(typeof day!=='string'||!/^\d{4}-\d\d-\d\d$/.test(day)||new Date(day).toISOString().slice(0,10)!==day)throw Error('Invalid photo date.')
}
function image(value:string,max:number):string {
  if(typeof value!=='string'||value.length>max||!/^data:image\/webp;base64,UklGR[A-Za-z0-9+/]+=*$/.test(value))throw Error('Invalid photo.')
  return value
}
import {decideReminder} from './cognitive/preferences.ts'
import {type CognitiveStore} from './cognitive/store.ts'
import {applyCognitive,cognitiveRecord} from './cognitive/sync-bridge.ts'
export function registerLife(store:CognitiveStore):void {
  let db:DatabaseSync|undefined
  function album():DatabaseSync{
    if(!safeStorage.isEncryptionAvailable()||(process.platform==='linux'&&safeStorage.getSelectedStorageBackend()==='basic_text'))throw Error('Local encryption unavailable.')
    if(!db){
      db=new DatabaseSync(join(app.getPath('userData'),'life-v1.sqlite'))
      db.exec('PRAGMA secure_delete=ON; CREATE TABLE IF NOT EXISTS photos(id TEXT PRIMARY KEY, day TEXT NOT NULL, preview BLOB NOT NULL, picture BLOB NOT NULL); CREATE INDEX IF NOT EXISTS photo_day ON photos(day)')
      if(!db.prepare('PRAGMA table_info(photos)').all().some(c=>c.name==='original'))db.exec('ALTER TABLE photos ADD COLUMN original BLOB')
      db.exec('CREATE TABLE IF NOT EXISTS journal(day TEXT PRIMARY KEY,content BLOB NOT NULL); CREATE TABLE IF NOT EXISTS life_sync_meta(id TEXT PRIMARY KEY,type TEXT NOT NULL,version INTEGER NOT NULL,deleted INTEGER NOT NULL,extra BLOB); CREATE TABLE IF NOT EXISTS life_sync_receipts(id TEXT PRIMARY KEY)')
    }
    return db
  }
  const decrypt=(blob:unknown)=>safeStorage.decryptString(Buffer.from(blob as Uint8Array))
  function mark(id:string,type:SyncType,deleted=false,version?:number,extra?:Record<string,unknown>|null){
    version??=Math.max(Date.now(),Number(album().prepare('SELECT version FROM life_sync_meta WHERE id=?').get(id)?.version??-1)+1)
    album().prepare('INSERT OR REPLACE INTO life_sync_meta(id,type,version,deleted,extra) VALUES(?,?,?,?,?)').run(id,type,version,Number(deleted),extra?safeStorage.encryptString(JSON.stringify(extra)):null)
  }
  function extraRecords():SyncRecord[]{
    return album().prepare("SELECT * FROM life_sync_meta WHERE type IN ('water','reminder')").all().map(r=>({id:String(r.id),type:r.type as SyncType,updatedAt:Number(r.version),deleted:!!r.deleted,data:r.extra?JSON.parse(decrypt(r.extra)):null})).filter(validRecord)
  }
  function localRecords():SyncRecord[]{
    const database=album()
    const meta=new Map(database.prepare('SELECT * FROM life_sync_meta').all().map(r=>[String(r.id),r]))
    const photos:SyncRecord[]=database.prepare('SELECT * FROM photos').all().map(r=>({id:String(r.id),type:'photo',updatedAt:Number(meta.get(String(r.id))?.version??0),data:{day:r.day,...JSON.parse(decrypt(r.preview)),picture:decrypt(r.picture),...(r.original?{original:decrypt(r.original)}:{})}}))
    const journals:SyncRecord[]=database.prepare('SELECT * FROM journal').all().map(r=>{const id='journal:'+r.day,d=JSON.parse(decrypt(r.content));return {id,type:'journal',updatedAt:Number(meta.get(id)?.version??d.updatedAt??0),data:{day:r.day,...d}}})
    const tombstones:SyncRecord[]=[]
    for(const [id,row] of meta)if(row.deleted&&row.type!=='water'&&row.type!=='reminder')tombstones.push({id,type:row.type as SyncType,updatedAt:Number(row.version),deleted:true,data:null})
    return [...photos,...journals,...tombstones,...extraRecords().filter(r=>r.type!=='water')].filter(validRecord)
  }
  function applyRecords(records:SyncRecord[]){
    const database=album(),current=new Map(localRecords().map(r=>[r.id,r]))
    database.exec('BEGIN IMMEDIATE')
    try{for(const r of records){
      if(!validRecord(r))throw Error('Invalid sync record.')
      const old=current.get(r.id)
      if(old&&old.type!==r.type)throw Error('Record type conflict.')
      if(old&&old.updatedAt>=r.updatedAt)continue
      const d=r.data
      if(r.type==='photo'){
        if(r.deleted)database.prepare('DELETE FROM photos WHERE id=?').run(r.id)
        else if(d){
          validateDay(String(d.day))
          const preview=safeStorage.encryptString(JSON.stringify({kind:d.kind,caption:String(d.caption).slice(0,120),thumb:image(String(d.thumb),250000)}))
          const picture=safeStorage.encryptString(image(String(d.picture),6000000))
          const original=typeof d.original==='string'&&d.original.length<=45000000?safeStorage.encryptString(d.original):null
          database.prepare('INSERT INTO photos(id,day,preview,picture,original) VALUES(?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET day=excluded.day,preview=excluded.preview,picture=excluded.picture,original=COALESCE(excluded.original,photos.original)').run(r.id,String(d.day),preview,picture,original)
        }
      }else if(r.type==='journal'){
        const day=r.id.replace(/^journal:/,'');validateDay(day)
        if(r.deleted)database.prepare('DELETE FROM journal WHERE day=?').run(day)
        else if(d){if(d.day!==day)throw Error('Journal date mismatch');const content=safeStorage.encryptString(JSON.stringify({title:d.title,body:d.body,mood:String(d.mood).slice(0,60),moodEmoji:validMoodEmoji(d.moodEmoji)?d.moodEmoji:undefined,book:String(d.book).slice(0,60),layout:normalizeJournalLayout(d.layout),updatedAt:r.updatedAt}));database.prepare('INSERT OR REPLACE INTO journal(day,content) VALUES(?,?)').run(day,content)}
      }
      mark(r.id,r.type,!!r.deleted,r.updatedAt,r.type==='water'||r.type==='reminder'?d:undefined)
    }database.exec('COMMIT')}catch(e){database.exec('ROLLBACK');throw e}
  }
  const currentRecords=()=>[...localRecords(),...store.collectSyncRecords()]
  const syncSession=new SyncSession(async(config,signal)=>{
    store.applySyncRecords(extraRecords().filter(r=>r.type==='water'))
    const before=currentRecords(),scope=await syncScope(config)
    const assertUnchanged=()=>{signal.throwIfAborted();if(!sameSnapshot(before,currentRecords()))throw Error('Local records changed during sync. Local changes kept; retry.')}
    const remote=await syncRecords(config,before,records=>{
      assertUnchanged()
      const versions=new Map(before.map(r=>[r.id,r.updatedAt]))
      applyCognitive(store.snapshot(),records.filter(r=>cognitiveRecord(r)&&r.updatedAt>(versions.get(r.id)??-1)))
    },store.syncBase(scope),signal)
    assertUnchanged()
    store.applySyncRecords(remote)
    applyRecords(remote.filter(r=>!cognitiveRecord(r)))
    store.saveSyncBase(scope,remote)
  },status=>{for(const window of BrowserWindow.getAllWindows())if(!window.isDestroyed())window.webContents.send('life:sync-status',status)})
  ipcMain.handle('life:sync',(_,config:SyncConfig,auto=false)=>syncSession.start(config,auto===true))
  ipcMain.handle('life:sync-status',()=>syncSession.status())
  ipcMain.handle('life:sync-stop',()=>syncSession.stop())
  powerMonitor.on('resume',()=>syncSession.wake())
  app.once('will-quit',()=>syncSession.stop())
  ipcMain.handle('life:sync-extras',()=>extraRecords())
  ipcMain.handle('life:sync-reminder',(_,title:string,dueAt:number)=>{
    if(typeof title!=='string'||!title.trim()||title.length>200||!Number.isFinite(dueAt))throw Error('Invalid reminder.')
    const d=new Date(dueAt),day=[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')
    mark(randomUUID(),'reminder',false,Date.now(),{title:title.trim(),dueAt,day,done:false})
  })
  const reminder=(id:string)=>extraRecords().find(r=>r.id===id&&r.type==='reminder'&&!r.deleted)
  ipcMain.handle('life:sync-done',(_,id:string,done=true)=>{
    const r=reminder(id)
    if(r?.data)mark(id,'reminder',false,undefined,{...r.data,done:done!==false})
  })
  // A new time postpones a reminder, null deletes it. Both reach the phone with the next sync.
  ipcMain.handle('life:sync-change',(_,id:string,dueAt:number|null)=>{
    const r=reminder(id)
    if(!r?.data)return
    if(dueAt===null){mark(id,'reminder',true);return}
    if(typeof dueAt!=='number'||!Number.isFinite(dueAt))throw Error('Invalid reminder.')
    const d=new Date(dueAt),day=[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')
    mark(id,'reminder',false,undefined,{...r.data,dueAt,day})
  })
  const reminderTimer=setInterval(()=>{
    if(!Notification.isSupported()||(!db&&!existsSync(join(app.getPath('userData'),'life-v1.sqlite'))))return
    try{for(const r of extraRecords()){const d=r.data;if(r.type!=='reminder'||r.deleted||!d||d.done||Number(d.dueAt)>Date.now()||Date.now()-Number(d.dueAt)>86400000)continue
      const context=decideReminder({dueAt:new Date(Number(d.dueAt)).toISOString(),status:'pending',remindMinutes:1},store.getPreferences(),new Date());if(!['notify','silent'].includes(context.action))continue
      const receipt=r.id+':'+d.dueAt;if(!album().prepare('INSERT OR IGNORE INTO life_sync_receipts(id) VALUES(?)').run(receipt).changes)continue
      const notice=new Notification({title:'LUMI reminder',body:String(d.title),silent:context.action==='silent'});notice.on('failed',()=>{album().prepare('DELETE FROM life_sync_receipts WHERE id=?').run(receipt)});notice.show()
    }}catch{}
  },30000)
  app.once('will-quit',()=>clearInterval(reminderTimer))
  let vision:Promise<InferenceSession>|undefined
  const labels=JSON.parse(readFileSync(join(app.getAppPath(),'resources','clip-labels.json'),'utf8')) as {kind:PhotoKind;v:number[]}[]
  ipcMain.handle('life:detect',async(_,pixels:Float32Array)=>{
    if(!(pixels instanceof Float32Array)||pixels.length!==224*224*3)throw Error('Invalid image.')
    const ort=await import('onnxruntime-node')
    vision??=ort.InferenceSession.create(join(app.isPackaged?process.resourcesPath:join(app.getAppPath(),'resources'),'clip-vision.onnx'),{intraOpNumThreads:2})
      .catch(e=>{vision=undefined;throw e})
    const result=await (await vision).run({pixel_values:new ort.Tensor('float32',pixels,[1,3,224,224])})
    const values=result.image_embeds.data as Float32Array
    const norm=Math.hypot(...values)
    const scores={food:-1,drink:-1,scenery:-1}
    for(const {kind,v} of labels)scores[kind]=Math.max(scores[kind],v.reduce((n,x,i)=>n+x*values[i],0)/norm)
    const choice=scores.food>scores.drink?'food':'drink'
    return scores[choice]>scores.scenery+.008?choice:'scenery'
  })
  ipcMain.handle('life:original',(_,id:string)=>{
    const row=album().prepare('SELECT original FROM photos WHERE id=?').get(id)
    return row?.original?safeStorage.decryptString(Buffer.from(row.original as Uint8Array)):null
  })
  ipcMain.handle('journal:list',()=>{
    return album().prepare('SELECT day,content FROM journal ORDER BY day DESC').all().map(row=>({
      day:row.day,...JSON.parse(safeStorage.decryptString(Buffer.from(row.content as Uint8Array)))
    }))
  })
  ipcMain.handle('journal:save',(_,item:JournalEntry)=>{
    validateDay(item.day)
    const {title,body,mood,moodEmoji,book}=item
    if([title,body,mood,book].some(s=>typeof s!=='string')||title.length>120||body.length>30000||mood.length>60||book.length>60||(moodEmoji!==undefined&&moodEmoji!==''&&!validMoodEmoji(moodEmoji)))throw Error('Invalid journal.')
    const content=safeStorage.encryptString(JSON.stringify({title,body,mood,moodEmoji:mood?moodEmoji:undefined,book,layout:normalizeJournalLayout(item.layout),updatedAt:Number.isFinite(item.updatedAt)?item.updatedAt:Date.now()}))
    album().prepare('INSERT OR REPLACE INTO journal(day,content) VALUES(?,?)').run(item.day,content)
    mark('journal:'+item.day,'journal')
  })
  ipcMain.handle('journal:delete',(_,day:string)=>{
    validateDay(day)
    album().prepare('DELETE FROM journal WHERE day=?').run(day)
    mark('journal:'+day,'journal',true)
  })
  app.once('will-quit',()=>db?.close())
  ipcMain.handle('life:segment',(_,input:Float32Array)=>segment(input))
  ipcMain.handle('life:add',(_,a:LifeUpload)=>{
    validateDay(a.day)
    if(!['food','drink','scenery'].includes(a.kind)||typeof a.caption!=='string'||a.caption.length>120)throw Error('Invalid photo information.')
    const id=randomUUID()
    const preview=safeStorage.encryptString(JSON.stringify({kind:a.kind,caption:a.caption,thumb:image(a.thumb,250000)}))
    const picture=safeStorage.encryptString(image(a.picture,6000000))
    if(a.replaceId){
      const result=album().prepare('UPDATE photos SET preview=?,picture=? WHERE id=? AND day=? AND original IS NOT NULL').run(preview,picture,a.replaceId,a.day)
      if(!result.changes)throw Error('Original unavailable.')
      mark(a.replaceId,'photo')
      return a.replaceId
    }
    if(!a.original||a.original.length>45000000||!/^data:image\/(jpeg|png|webp|avif);base64,/.test(a.original))throw Error('Unsupported original.')
    album().prepare('INSERT INTO photos(id,day,preview,picture,original) VALUES(?,?,?,?,?)').run(id,a.day,preview,picture,safeStorage.encryptString(a.original))
    mark(id,'photo')
    return id
  })
  ipcMain.handle('life:memory-days',()=>album().prepare('SELECT DISTINCT day FROM photos UNION SELECT day FROM journal ORDER BY day DESC').all().map(row=>String(row.day)))
  ipcMain.handle('life:list',(_,first:string,last:string):LifePhoto[]=>{
    validateDay(first);validateDay(last)
    if(Date.parse(last)-Date.parse(first)>42*86400000)throw Error('Choose a calendar month.')
    return album().prepare('SELECT id,day,preview,original IS NOT NULL AS available FROM photos WHERE day BETWEEN ? AND ? ORDER BY rowid').all(first,last)
      .map(row=>({...JSON.parse(safeStorage.decryptString(Buffer.from(row.preview as Uint8Array))),id:row.id,day:row.day,hasOriginal:!!row.available}))
  })
  ipcMain.handle('life:get',(_,id:string)=>{
    const row=album().prepare('SELECT picture FROM photos WHERE id=?').get(id)
    if(!row)throw Error('Photo unavailable.')
    return safeStorage.decryptString(Buffer.from(row.picture as Uint8Array))
  })
  ipcMain.handle('life:caption',(_,id:string,caption:string)=>{
    if(typeof caption!=='string'||caption.length>120)throw Error('Invalid caption.')
    const row=album().prepare('SELECT preview FROM photos WHERE id=?').get(id)
    if(!row)throw Error('Photo unavailable.')
    const preview=JSON.parse(safeStorage.decryptString(Buffer.from(row.preview as Uint8Array)))
    album().prepare('UPDATE photos SET preview=? WHERE id=?').run(safeStorage.encryptString(JSON.stringify({...preview,caption})),id)
    mark(id,'photo')
  })
  ipcMain.handle('life:remove',(_,id:string)=>{const removed=album().prepare('DELETE FROM photos WHERE id=?').run(id).changes===1;if(removed)mark(id,'photo',true);return removed})
}
