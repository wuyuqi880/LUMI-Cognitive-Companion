// Isolated Windows/Electron integration; never opens the real LUMI profile.
import {spawn} from 'node:child_process'
import {mkdir,readFile,readdir,writeFile} from 'node:fs/promises'
import {join,resolve,dirname} from 'node:path'
import assert from 'node:assert/strict'
import ts from 'typescript'
const cwd=process.cwd(),root=resolve(cwd,'.lumi-test-temp','privacy-electron-'+Date.now()),harness=join(root,'harness'),profile=join(root,'profile')
await mkdir(profile,{recursive:true});await mkdir(harness,{recursive:true})
async function compile(dir){
 for(const entry of await readdir(join(cwd,dir),{withFileTypes:true})){
  const p=join(dir,entry.name)
  if(entry.isDirectory())await compile(p)
  else if(entry.name.endsWith('.ts')){
   const dest=join(harness,p.replace(/\.ts$/,'.js'));await mkdir(dirname(dest),{recursive:true})
   const src=await readFile(join(cwd,p),'utf8'),js=ts.transpileModule(src,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText.replace(/require\("([^"]+)\.ts"\)/g,'require("$1.js")')
   await writeFile(dest,js)
  }
 }
}
await compile('src/main/cognitive');await compile('src/shared')
await writeFile(join(harness,'package.json'),JSON.stringify({name:'lumi-d3-test',main:'main.cjs'}))
await writeFile(join(harness,'main.cjs'),`
const {app,safeStorage}=require('electron'),assert=require('node:assert/strict'),fs=require('node:fs'),{join}=require('node:path')
const {CognitiveService}=require('./src/main/cognitive/store.js'),{TaskVault}=require('./src/main/cognitive/task-vault.js'),{ChatArchive}=require('./src/main/cognitive/chat-archive.js'),{AIService}=require('./src/main/cognitive/ai-service.js'),{PrivacyService}=require('./src/main/cognitive/privacy-service.js')
const log=join(app.getPath('userData'),'result.json')
app.whenReady().then(async()=>{
 const root=app.getPath('userData'),path=join(root,'lumi-tasks.sqlite'),pass='Synthetic backup password only!'
 const protector={available:()=>safeStorage.isEncryptionAvailable(),encrypt:t=>safeStorage.encryptString(t),decrypt:b=>safeStorage.decryptString(b)}
 assert.ok(protector.available())
 const old=new CognitiveService(path),draft={title:'D3 fictional migration sentinel',dueAt:'2099-12-21T18:00:00Z',importance:4,workloadHours:2}
 const preview=old.preview(draft,new Date('2099-12-20T10:00:00Z'));assert.ok(preview.ok);const task=old.confirm(preview.previewId,new Date('2099-12-20T10:00:00Z'))
 old.store.markReminded(task.id,new Date('2099-12-21T17:00:00Z'),{action:'notify',rule:'CTX-08',explanation:'Test receipt'});const expected=old.store.snapshot();old.close()
 let s=new CognitiveService(path,new TaskVault(path,protector));assert.deepEqual(s.store.snapshot(),expected);assert.ok(!fs.existsSync(path));assert.ok(!fs.readFileSync(path+'.enc').includes(draft.title));s.close()
 s=new CognitiveService(path,new TaskVault(path,protector));assert.deepEqual(s.store.snapshot(),expected)
 const archive=new ChatArchive(join(root,'lumi-chat-archive-v1.enc')),ai=new AIService(root)
 ai.setKey('fictional-d3-test-key-0000000000')
 ai.addMemory('D3 synthetic private memory');archive.save([{who:'user',text:'D3 synthetic saved conversation'},{who:'lumi',text:'Fictional test reply'}]);archive.retention(90)
 const privacy=new PrivacyService(s,archive,ai);assert.equal(privacy.status().task.count,1);assert.equal(privacy.status().archive.count,1);assert.equal(privacy.status().ai.memories,1)
 const backups={}
 for(const cat of ['tasks','chats','memories']){
  const file=join(root,cat+'.lumibak');privacy.backup(cat,pass,file);backups[cat]=file
  const bytes=fs.readFileSync(file);for(const sentinel of [draft.title,'D3 synthetic private memory','D3 synthetic saved conversation','fictional-d3-test-key'])assert.ok(!bytes.includes(sentinel))
  assert.throws(()=>privacy.readBackup(file,'Incorrect password 1234'))
 }
 for(const cat of ['tasks','chats','memories']){
  privacy.clear(cat);let st=privacy.status()
  if(cat==='tasks'){assert.equal(st.task.count,0);assert.equal(st.task.traces,0);assert.equal(st.archive.count,1);assert.equal(st.ai.memories,1)}
  if(cat==='chats'){assert.equal(st.archive.count,0);assert.equal(st.task.count,1);assert.equal(st.ai.memories,1)}
  if(cat==='memories'){assert.equal(st.ai.memories,0);assert.equal(st.task.count,1);assert.equal(st.archive.count,1)}
  const decoded=privacy.readBackup(backups[cat],pass);assert.equal(decoded.count,1);privacy.restore(decoded.payload);st=privacy.status();assert.equal(st.task.count,1);assert.equal(st.archive.count,1);assert.equal(st.ai.memories,1);assert.ok(st.ai.hasKey)
 }
 assert.deepEqual(s.store.snapshot(),expected)
 ai.saveSettings({...ai.status().settings,mode:'offline'});await assert.rejects(ai.test(),/Offline/)
 // Purely synthetic provider; no network request or real API key.
 ai.saveSettings({...ai.status().settings,mode:'hybrid'});ai.provider.chat=async()=>({text:'Fictional response',usage:{inputTokens:1,outputTokens:1}})
 await ai.test();assert.equal(ai.status().requestsToday,1);privacy.clear('activity');assert.equal(ai.status().requestsToday,1);assert.equal(ai.status().activity.length,0)
 ai.close();const reopen=new AIService(root);assert.equal(reopen.status().requestsToday,1);assert.equal(reopen.status().activity.length,0);assert.ok(reopen.status().hasKey);assert.equal(reopen.status().memories.length,1)
 const p2=new PrivacyService(s,archive,reopen);p2.clear('key');assert.equal(reopen.status().hasKey,false);assert.equal(reopen.status().memories.length,1)
 assert.ok(!fs.readFileSync(join(root,'lumi-ai-v1.json')).includes('D3 synthetic private memory'));assert.ok(!fs.readFileSync(join(root,'lumi-chat-archive-v1.enc')).includes('D3 synthetic saved conversation'))
 reopen.close();s.close();fs.writeFileSync(log,JSON.stringify({ok:true,checks:['Windows OS encryption migration and reopen','Task/archives/memory password backups and independent replacement','Wrong passwords rejected; plaintext and API key absent','Offline policy blocks requests','Synthetic usage log cleared without resetting quota across restart','Scoped key removal; memory preserved']}));app.exit(0)
}).catch(error=>{fs.writeFileSync(log,JSON.stringify({ok:false,error:error.stack}));app.exit(1)})
`)
const exe=join(cwd,'node_modules','electron','dist','electron.exe')
const child=spawn(exe,[harness,'--user-data-dir='+profile],{cwd,windowsHide:true,stdio:'ignore'})
const exit=await new Promise((resolve,reject)=>{child.on('exit',resolve);child.on('error',reject);const timer=setTimeout(()=>{child.kill();reject(new Error('Privacy test timed out'))},90000);timer.unref()})
const result=JSON.parse(await readFile(join(profile,'result.json'),'utf8'));console.log(JSON.stringify(result,null,2));assert.equal(exit,0);assert.equal(result.ok,true);console.log('Evidence:',root)
