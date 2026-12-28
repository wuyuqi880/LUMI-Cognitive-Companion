// Settings on Windows: first steps, unsaved preferences, private sync setup and its explanations.
// Uses an empty profile and synthetic sign-in values. Port 1 is on the list that fetch refuses by itself,
// so the unreachable project is tested without any network traffic.
import {spawn} from 'node:child_process'
import {mkdir,writeFile} from 'node:fs/promises'
import {join,resolve} from 'node:path'
import assert from 'node:assert/strict'
const cwd=process.cwd(),root=resolve(cwd,'.lumi-test-temp','settings-ui-'+Date.now())
await mkdir(root,{recursive:true})
const port=41100+Math.floor(Math.random()*200)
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
 const label=(txt,scope='document')=>run('Array.from('+scope+'.querySelectorAll("button")).find(b=>b.textContent.trim()==='+JSON.stringify(txt)+').click()')
 const fill=(txt,value)=>run('(()=>{const l=[...document.querySelectorAll(".l3-sync label")].find(l=>l.textContent.startsWith('+JSON.stringify(txt)+')),i=l.querySelector("input");Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set.call(i,'+JSON.stringify(value)+');i.dispatchEvent(new Event("input",{bubbles:true}))})()')
 const text=selector=>run('document.querySelector('+JSON.stringify(selector)+')?.textContent??""')
 const shot=async name=>{const s=await cdp('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});await writeFile(join(root,name+'.png'),Buffer.from(s.data,'base64'))}
 const settings=async()=>{await click('.l3-nav-btn[title=Settings]');await wait('!!document.querySelector(".l3-steps")','Settings ready')}
 await wait('!!document.querySelector(".l3-nav-btn[title=Settings]")','Workbench ready')

 // First steps show their real state, and a page always opens at its top.
 await settings();assert.match(await text('.l3-settings-grid .l3-state'),/^0 of 4$/)
 await run('document.querySelector(".l3-main").scrollTop=400');await label('Choose')
 await wait('!!document.querySelector(".l3-main.l3-page-characters")','Characters opened');assert.equal(await run('document.querySelector(".l3-main").scrollTop'),0)
 await settings();assert.match(await text('.l3-settings-grid .l3-state'),/^1 of 4$/)

 // Preferences say whether they are saved.
 const preferences='document.querySelector("#section-reminders form")'
 assert.match(await run(preferences+'.textContent'),/Everything here is saved/)
 await run('[...'+preferences+'.querySelectorAll(".l3-pref-toggle")].find(l=>l.textContent.includes("Quiet hours")).querySelector("input").click()')
 await wait(preferences+'.textContent.includes("You have unsaved changes")','Unsaved changes are shown')
 await label('Save preferences');await wait(preferences+'.textContent.includes("Everything here is saved")','Saved')
 assert.equal((await run('window.api.cognitiveGetPreferences()')).quietHoursEnabled,true)

 // Sync: three steps, two different secrets, and errors that say what to do next.
 assert.equal(await run('document.querySelectorAll(".l3-sync .l3-step").length'),3)
 for(const [name,value] of [['Project URL','https://synthetic.supabase.co:1'],['Public (anon) key','synthetic-public-key'],['Email','nobody@example.test'],['Account password','synthetic-password'],['Encryption passphrase','short']])await fill(name,value)
 await label('Connect & sync');await wait('!!document.querySelector(".l3-sync .l3-notice.warn")','Advice shown')
 assert.match(await text('.l3-sync .l3-notice'),/passphrase is too short/)
 await run('[...document.querySelectorAll(".l3-sync .l3-tick")].find(l=>l.textContent.includes("Remember")).querySelector("input").click()')
 await fill('Encryption passphrase','synthetic passphrase only');await label('Connect & sync')
 await wait('document.querySelector(".l3-sync .l3-notice")?.textContent.includes("could not be reached")','Unreachable project explained')
 await run('document.querySelector("#section-sync").scrollIntoView()');await shot('sync-advice')
 const stored=await run('JSON.stringify({...localStorage})')
 assert.ok(stored.includes('nobody@example.test'),'Project and email are remembered')
 assert.ok(!stored.includes('synthetic-password')&&!stored.includes('synthetic passphrase only'),'Secrets are never stored')
 assert.match(await run('document.querySelector(".l3-places").textContent'),/Nothing has been uploaded from this computer/)
 await run('[...document.querySelectorAll(".l3-sync .l3-tick")].find(l=>l.textContent.includes("Remember")).querySelector("input").click()')
 await label('Connect & sync');await wait('!localStorage.getItem("lumi-sync-profile-v1")','Forgetting the project works')

 // One column when narrow, two when wide, nothing wider than the page.
 for(const [width,height,columns] of [[876,595,1],[1120,760,1],[1440,900,2]]){
   await cdp('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false});await pause(300)
   const state=await run('(()=>{const g=document.querySelector(".l3-settings-grid"),m=document.querySelector(".l3-main"),b=g.getBoundingClientRect();return {columns:getComputedStyle(g).gridTemplateColumns.split(" ").length,wide:m.scrollWidth-m.clientWidth,out:[...g.querySelectorAll("*")].filter(e=>{const r=e.getBoundingClientRect();return r.width&&(r.right>b.right+1||r.left<b.left-1)}).map(e=>e.className||e.tagName).slice(0,4)}})()')
   assert.equal(state.columns,columns,width+': '+JSON.stringify(state));assert.ok(state.wide<=3&&!state.out.length,width+': '+JSON.stringify(state));await shot('settings-'+width)
 }
 console.log('PASS settings first steps, saved state, sync steps, plain-language errors, no stored secrets and layout. Evidence: '+root)
} finally {try{socket?.close()}catch{}child.kill()}
