import {spawn} from 'node:child_process'
import {mkdir,writeFile} from 'node:fs/promises'
import {join,resolve} from 'node:path'
import assert from 'node:assert/strict'
const cwd=process.cwd(),root=resolve(cwd,'.lumi-test-temp','daily-tools-ui-'+Date.now())
await mkdir(root,{recursive:true})
const port=39700+Math.floor(Math.random()*200)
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

 await run('(async()=>{const p=await window.api.cognitivePreview({title:"Daily plan test task",dueAt:new Date(Date.now()+86400000).toISOString(),importance:5,workloadHours:0.5});if(!p.ok)throw Error(JSON.stringify(p));return window.api.cognitiveConfirm(p.previewId)})()')
 await cdp('Page.reload');await wait('!!document.querySelector(".daily-shortcuts")','Daily tools visible')
 await label('Smart plan');await wait('!!document.querySelector(".smart-plan")','Plan panel')
 const input=(selector,value)=>run('(()=>{const el=document.querySelector('+JSON.stringify(selector)+');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set.call(el,'+JSON.stringify(value)+');el.dispatchEvent(new Event("input",{bubbles:true}));el.dispatchEvent(new Event("change",{bubbles:true}))})()')
 await input('.daily-window input[type=time]:last-of-type','00:00')
 await run('(()=>{const el=document.querySelectorAll(".daily-window input[type=time]")[1];Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set.call(el,"23:59");el.dispatchEvent(new Event("input",{bubbles:true}));el.dispatchEvent(new Event("change",{bubbles:true}))})()')
 await label('Generate plan');await wait('!!document.querySelector(".daily-plan-row input")','Proposed time blocks')
 assert.ok(await run('document.querySelector(".smart-plan").innerText.includes("Daily plan test task")'))
 assert.equal(await run('window.api.activityList().then(a=>a.filter(x=>x.id.startsWith("dp-")).length)'),0)
 await shot('smart-plan')
 await label('Confirm selected blocks');await wait('document.querySelector(".smart-plan [role=status]")?.textContent.includes("Plan saved")','Saved atomically')
 assert.ok(await run('window.api.activityList().then(a=>a.some(x=>x.id.startsWith("dp-")))'))
 await label('Open timeline');await wait('document.querySelector(".lp-time-events")?.innerText.includes("Plan: Daily plan test task")','Plan in timeline')
 await click('.l3-nav-btn[title=Home]');await run('Array.from(document.querySelectorAll(".daily-shortcuts button")).find(b=>b.textContent.startsWith("Companion")).click()')
 await wait('!!document.querySelector(".growth-tool")','Growth panel')
 await label('Daily check-in +3');await wait('document.querySelector(".growth-progress").innerText.includes("3 stars")','Check-in stars')
 await label('Undo');await wait('document.querySelector(".growth-progress").innerText.includes("0 stars")','Undo stars')
 await run('window.api.cognitiveListTasks().then(t=>window.api.cognitiveComplete(t[0].id,true))')
 await cdp('Page.reload');await wait('!!document.querySelector(".daily-shortcuts")','Reload')
 await run('Array.from(document.querySelectorAll(".daily-shortcuts button")).find(b=>b.textContent.startsWith("Companion")).click()')
 await wait('document.querySelector(".growth-progress")?.innerText.includes("10 stars")','Completion earned stars')
 await shot('growth')
 await label('My insights');await wait('!!document.querySelector(".daily-kpis")','Insights panel')
 await wait('document.querySelector(".daily-kpis").innerText.includes("1")','Completion reflected')
 await label('This month');await wait('document.querySelectorAll(".daily-chart>div").length>7','Month chart')
 await shot('insights')
 await cdp('Emulation.setDeviceMetricsOverride',{width:900,height:700,deviceScaleFactor:1,mobile:false});await pause(250)
 assert.ok(await run('document.querySelector(".insights-tool").scrollWidth<=document.querySelector(".insights-tool").clientWidth+2'))
 await shot('insights-small')
 console.log('PASS B4 daily plan preview/atomic confirm/timeline, B5 check-in/undo/completion/restart, B6 weekly/monthly insights. Evidence:',root)
}finally{socket?.close();child.kill()}
