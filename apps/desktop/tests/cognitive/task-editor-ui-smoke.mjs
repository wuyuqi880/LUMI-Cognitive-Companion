import {spawn} from 'node:child_process'
import {mkdir,writeFile} from 'node:fs/promises'
import {join,resolve} from 'node:path'
import assert from 'node:assert/strict'
const cwd=process.cwd(),root=resolve(cwd,'.lumi-test-temp','task-editor-ui-'+Date.now())
await mkdir(root,{recursive:true})
const port=40500+Math.floor(Math.random()*200)
const child=spawn(join(cwd,'node_modules','electron','dist','electron.exe'),['.','--disable-gpu','--disable-renderer-backgrounding','--disable-background-timer-throttling','--remote-debugging-port='+port,'--remote-debugging-address=127.0.0.1','--user-data-dir='+root],{cwd,windowsHide:true,stdio:'ignore',env:{...process.env,LUMI_LOCAL_MODELS_DIR:join(cwd,'.lumi-local-dev')}})
const pause=ms=>new Promise(r=>setTimeout(r,ms));let socket
try {
 let page;for(let i=0;i<100;i++){try{page=(await(await fetch('http://127.0.0.1:'+port+'/json/list')).json()).find(p=>p.type==='page');if(page)break}catch{}await pause(150)}
 assert.ok(page);socket=new WebSocket(page.webSocketDebuggerUrl);await new Promise((r,j)=>{socket.addEventListener('open',r,{once:true});socket.addEventListener('error',j,{once:true})})
 let id=0;const pending=new Map()
 socket.addEventListener('message',e=>{const m=JSON.parse(e.data);if(pending.has(m.id)){pending.get(m.id)(m);pending.delete(m.id)}})
 const cdp=(method,params={},timeout=10000)=>new Promise((r,j)=>{const n=++id;pending.set(n,m=>m.error?j(new Error(m.error.message)):r(m.result));socket.send(JSON.stringify({id:n,method,params}));setTimeout(()=>{if(pending.delete(n))j(new Error('CDP timeout: '+method))},timeout).unref()})
 const run=async expression=>{const r=await cdp('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});if(r.exceptionDetails)throw new Error(r.exceptionDetails.exception?.description??r.exceptionDetails.text);return r.result.value}
 const wait=async(q,msg)=>{for(let i=0;i<80;i++){if(await run(q))return;await pause(125)}assert.fail(msg)}
 const click=selector=>run('document.querySelector('+JSON.stringify(selector)+').click()')
 const label=txt=>run('Array.from(document.querySelectorAll("button")).find(b=>b.textContent.trim()==='+JSON.stringify(txt)+').click()')
 const shot=async name=>{const s=await cdp('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});await writeFile(join(root,name+'.png'),Buffer.from(s.data,'base64'))}
 await wait('!!document.querySelector(".l3-nav-btn[title=Focus]")','Home ready')

 const set=async (selector,value)=>run('(()=>{const i=document.querySelector('+JSON.stringify(selector)+');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set.call(i,'+JSON.stringify(value)+');i.dispatchEvent(new Event("input",{bubbles:true}));i.dispatchEvent(new Event("change",{bubbles:true}))})()')
 const pick=async (selector,option)=>{await click(selector);await wait('!!document.querySelector("[role=listbox]")','Select opens');await run('Array.from(document.querySelectorAll("[role=option]")).find(b=>b.textContent.trim()==='+JSON.stringify(option)+').click()')}
 for(const [skin,name] of [['classic','Classic LUMI'],['refined','Soft Minimal'],['stationery','Paper & Lavender']]){
   await click('.l3-nav-btn[title=Settings]');await click('[aria-label='+JSON.stringify(name)+']')
   await click('.l3-nav-btn[title=Tasks]');await label('New Task');await wait('!!document.querySelector(".l3-modal-form")','Editor opens')
   assert.ok(await run('!document.querySelector(".l3-field-row")'))
   await set('.l3-modal-form input',skin+' custom reminder test')
   const date=new Date(Date.now()+24*3600000);date.setMinutes(date.getMinutes()-date.getTimezoneOffset())
   await set('.l3-modal-form input[type=datetime-local]',date.toISOString().slice(0,16))
   await pick('[aria-label="Add reminder"][role=combobox]','Custom time before deadline')
   await set('[aria-label="Custom reminder amount"]','17')
   await click('button[aria-label="Add reminder"]:not([role=combobox])')
   await wait('document.querySelector(".l3-reminder-chips").innerText.includes("17 min")','Custom chip')
   await pick('[aria-label="Add reminder"][role=combobox]','At scheduled time')
   await click('button[aria-label="Add reminder"]:not([role=combobox])')
   await shot(skin+'-editor')
   await label('Create task')
   // Different titles share the same deadline, so the second and third may request conflict review.
   await wait('!document.querySelector(".l3-modal-form")','Editor submits')
   if(await run('!!document.querySelector(".l3-modal-review")'))await label('Confirm & save')
   await wait('!document.querySelector(".l3-modal-backdrop")','Editor closes')
   const saved=await run('window.api.cognitiveListTasks().then(a=>a.find(t=>t.title==='+JSON.stringify(skin+' custom reminder test')+'))')
   assert.deepEqual(saved.reminderOffsets,[60,17,-1]);console.log(skin,'saved reminders',saved.reminderOffsets)
   await run('Array.from(document.querySelectorAll(".l3-task-row")).find(e=>e.innerText.includes('+JSON.stringify(skin+' custom reminder test')+')).click()')
   await wait('!!document.querySelector(".l3-modal-form")','Card opens editor')
   await click('[aria-label="Remove 17 min"]');await label('Save changes')
   await wait('!document.querySelector(".l3-modal-form")','Edit submits')
   if(await run('!!document.querySelector(".l3-modal-review")'))await label('Confirm update')
   await wait('!document.querySelector(".l3-modal-backdrop")','Edit closes')
   const edited=await run('window.api.cognitiveListTasks().then(a=>a.find(t=>t.title==='+JSON.stringify(skin+' custom reminder test')+'))')
   assert.deepEqual(edited.reminderOffsets,[60,-1])
   await run('Array.from(document.querySelectorAll(".l3-task-row")).find(e=>e.innerText.includes('+JSON.stringify(skin+' custom reminder test')+')).querySelector(".l3-check").click()')
   await wait('window.api.cognitiveListTasks().then(a=>a.find(t=>t.title==='+JSON.stringify(skin+' custom reminder test')+').status==="completed")','Checkbox completes')
   assert.ok(await run('!document.querySelector(".l3-modal-backdrop")'))
 }
 console.log('PASS three skins, manual task creation, custom/multiple reminders, full card edit and completion. Evidence:',root)
}finally{socket?.close();child.kill()}
