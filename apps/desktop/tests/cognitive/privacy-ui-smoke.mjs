import {spawn} from 'node:child_process'
import {mkdir,readFile,writeFile} from 'node:fs/promises'
import {join,resolve} from 'node:path'
import assert from 'node:assert/strict'
const cwd=process.cwd(),root=resolve(cwd,'.lumi-test-temp','privacy-ui-'+Date.now())
await mkdir(root,{recursive:true})
const port=38000+Math.floor(Math.random()*1000),packaged=process.env.LUMI_PACKAGED_EXE
const exe=packaged||join(cwd,'node_modules','electron','dist','electron.exe')
const child=spawn(exe,[...(packaged?[]:['.']),'--disable-gpu','--disable-renderer-backgrounding','--disable-background-timer-throttling','--remote-debugging-port='+port,'--remote-debugging-address=127.0.0.1','--user-data-dir='+root],{cwd,windowsHide:true,stdio:'ignore',env:{...process.env,LUMI_LOCAL_MODELS_DIR:join(cwd,'.lumi-local-dev')}})
const pause=ms=>new Promise(r=>setTimeout(r,ms));let socket
try{
 let page;for(let i=0;i<100;i++){try{page=(await (await fetch('http://127.0.0.1:'+port+'/json/list')).json()).find(p=>p.type==='page');if(page)break}catch{}await pause(150)}
 assert.ok(page,'Isolated Electron launched');socket=new WebSocket(page.webSocketDebuggerUrl);await new Promise((r,j)=>{socket.addEventListener('open',r,{once:true});socket.addEventListener('error',j,{once:true})})
 let id=0;const pending=new Map()
 socket.addEventListener('message',e=>{const m=JSON.parse(e.data);if(pending.has(m.id)){pending.get(m.id)(m);pending.delete(m.id)}})
 const cdp=(method,params={},timeout=12000)=>new Promise((r,j)=>{const n=++id;pending.set(n,m=>m.error?j(new Error(m.error.message)):r(m.result));socket.send(JSON.stringify({id:n,method,params}));setTimeout(()=>{if(pending.delete(n))j(new Error('CDP timeout: '+method))},timeout).unref()})
 const run=async expression=>{const r=await cdp('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});if(r.exceptionDetails)throw new Error(r.exceptionDetails.exception?.description??r.exceptionDetails.text);return r.result.value}
 const wait=async (query,label)=>{for(let i=0;i<80;i++){if(await run(query))return;await pause(150)}assert.fail(label)}
 const click=async(text,selector='button')=>run('Array.from(document.querySelectorAll('+JSON.stringify(selector)+')).find(b=>b.textContent.trim()==='+JSON.stringify(text)+').click()')
 const shot=async name=>{try{const s=await cdp('Page.captureScreenshot',{format:'png',captureBeyondViewport:false},8000);await writeFile(join(root,name+'.png'),Buffer.from(s.data,'base64'));console.log('Screenshot:',name)}catch(e){console.log('Screenshot unavailable:',name,e.message)}}
 await wait('!!window.api?.privacyStatus && !!document.querySelector(".l3-nav-btn")','Privacy bridge ready')
 const init=await run('window.api.privacyStatus()');assert.equal(init.task.encrypted,true);assert.equal(init.task.count,0);assert.equal(init.ai.hasKey,false)
 await run('(async()=>{const p=await window.api.cognitivePreview({title:"D3 fictional UI task",dueAt:new Date(Date.now()+86400000).toISOString(),importance:4,workloadHours:2});return window.api.cognitiveConfirm(p.previewId)})()')
 await run('window.api.aiAddMemory("D3 fictional UI memory")');await run('window.api.archiveSave([{who:"user",text:"D3 fictional UI chat"}])')
 const status=await run('window.api.privacyStatus()');assert.equal(status.task.count,1);assert.equal(status.archive.count,1);assert.equal(status.ai.memories,1)
 assert.ok(!(await readFile(join(root,'lumi-tasks.sqlite.enc'))).includes('D3 fictional UI task'));await assert.rejects(readFile(join(root,'lumi-tasks.sqlite')))
 await click('Settings','.l3-nav-btn');await click('Privacy & Data','.l3-settings-tabs button')
 await wait('document.querySelector(".l3-privacy-status")?.textContent.includes("OS encryption active")','Privacy UI loaded')
 assert.ok(await run('document.querySelector(".l3-privacy-grid").innerText.includes("1 tasks")'))
 await shot('privacy')
 await click('Private Mode','.l3-privacy-modes button');await wait('document.querySelector(".l3-privacy-modes button:first-child").getAttribute("aria-pressed")==="true"','Private mode toggled')
 assert.equal((await run('window.api.privacyStatus()')).ai.mode,'offline')
 assert.ok(await run('Array.from(document.querySelectorAll(".l3-privacy button")).find(b=>b.textContent==="Create encrypted backup").disabled'))
 await run('(()=>{const fields=document.querySelectorAll(".l3-privacy-passwords input");for(const el of fields){Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set.call(el,"fictional sample password");el.dispatchEvent(new Event("input",{bubbles:true}))}return true})()')
 await wait('!Array.from(document.querySelectorAll(".l3-privacy button")).find(b=>b.textContent==="Create encrypted backup").disabled','Backup password controls')
 await run('document.querySelector(".l3-privacy-passwords").scrollIntoView({block:"center"})');await shot('privacy-backup')
 await cdp('Emulation.setDeviceMetricsOverride',{width:876,height:595,deviceScaleFactor:1,mobile:false});await pause(250)
 assert.ok(await run('(()=>{const p=document.querySelector(".l3-privacy");return p.scrollWidth<=p.clientWidth+2&&Array.from(p.querySelectorAll("input,select,button")).every(e=>e.getBoundingClientRect().right<=p.getBoundingClientRect().right+2)})()'),'No horizontal overflow at compact size')
 await shot('privacy-small');await cdp('Emulation.clearDeviceMetricsOverride')
 await click('Manage chats','.l3-privacy button');await wait('!!document.querySelector("dialog[open] .l3-archive-list button")','Saved chats reachable')
 await run('window.api.archiveDelete((document.querySelector("dialog[open] .l3-archive-list button"),undefined)).catch(()=>true)') // invalid ID must not clear data
 const archived=await run('window.api.archiveList()');assert.equal(archived.state.entries.length,1)
 await run('window.api.archiveDelete('+JSON.stringify(archived.state.entries[0].id)+')')
 await run('document.querySelector("dialog[open] [aria-label=\\"Close saved chats\\"]").click()');await wait('document.querySelector(".l3-privacy-grid")?.innerText.includes("Saved chats\\n0")','Archive count refresh')
 await click('General settings','.l3-settings-tabs button');assert.ok(await run('!!document.querySelector(".l3-ai-settings")'))
 assert.equal((await run('window.api.privacyStatus()')).task.count,1)
 console.log('D3 UI passed: secure status, privacy mode, password controls, compact view, archive navigation and refreshed count. No native write dialogs invoked.');console.log('Evidence:',root)
}finally{socket?.close();child.kill()}