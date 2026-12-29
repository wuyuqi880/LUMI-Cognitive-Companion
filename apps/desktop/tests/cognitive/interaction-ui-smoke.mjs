import {spawn} from 'node:child_process'
import {mkdir,writeFile} from 'node:fs/promises'
import {join,resolve} from 'node:path'
import assert from 'node:assert/strict'
const cwd=process.cwd(),root=resolve(cwd,'.lumi-test-temp','interaction-ui-'+Date.now())
await mkdir(root,{recursive:true})
const port=38500+Math.floor(Math.random()*500)
const child=spawn(join(cwd,'node_modules','electron','dist','electron.exe'),['.','--disable-gpu','--disable-renderer-backgrounding','--disable-background-timer-throttling','--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--remote-debugging-port='+port,'--remote-debugging-address=127.0.0.1','--user-data-dir='+root],{cwd,windowsHide:true,stdio:'ignore',env:{...process.env,LUMI_LOCAL_MODELS_DIR:join(cwd,'.lumi-local-dev')}})
const pause=ms=>new Promise(r=>setTimeout(r,ms));let socket
try{
 let page;for(let i=0;i<100;i++){try{page=(await(await fetch('http://127.0.0.1:'+port+'/json/list')).json()).find(p=>p.type==='page');if(page)break}catch{}await pause(150)}
 assert.ok(page);socket=new WebSocket(page.webSocketDebuggerUrl);await new Promise((r,j)=>{socket.addEventListener('open',r,{once:true});socket.addEventListener('error',j,{once:true})})
 let id=0;const pending=new Map()
 socket.addEventListener('message',e=>{const m=JSON.parse(e.data);if(pending.has(m.id)){pending.get(m.id)(m);pending.delete(m.id)}})
 const cdp=(method,params={},timeout=12000)=>new Promise((r,j)=>{const n=++id;pending.set(n,m=>m.error?j(new Error(m.error.message)):r(m.result));socket.send(JSON.stringify({id:n,method,params}));setTimeout(()=>{if(pending.delete(n))j(new Error('CDP timeout: '+method))},timeout).unref()})
 const run=async expression=>{const r=await cdp('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});if(r.exceptionDetails)throw new Error(r.exceptionDetails.exception?.description??r.exceptionDetails.text);return r.result.value}
 const wait=async(q,msg)=>{for(let i=0;i<80;i++){if(await run(q))return;await pause(125)}assert.fail(msg)}
 const click=selector=>run('document.querySelector('+JSON.stringify(selector)+').click()')
 const shot=async name=>{try{const s=await cdp('Page.captureScreenshot',{format:'png',captureBeyondViewport:false},5000);await writeFile(join(root,name+'.png'),Buffer.from(s.data,'base64'))}catch(e){console.log('Screenshot unavailable:',name,e.message)}}
 await wait('!!document.querySelector(".l3-home-environment")','Home ready')
 await run('document.querySelector(".lh-hero button[aria-label=\\"Start voice input\\"]").scrollIntoView()')
 const height=()=>run('document.querySelector(".l3-home-environment").getBoundingClientRect().height')
 const initial=await height();assert.ok(initial<180,'Compact initial environment card '+initial)
 await click('.lh-hero button[aria-label="Start voice input"]')
 await wait('!!document.querySelector(".lh-hero .l3-voice-status") || !!document.querySelector(".lh-hero .l3-voice-error")','Voice feedback visible')
 const active=await height();assert.ok(active<180 && Math.abs(active-initial)<20,'Environment height after voice: '+active)
 const state=await run('document.querySelector(".lh-hero .l3-voice-status")?.innerText ?? document.querySelector(".lh-hero .l3-voice-error")?.innerText')
 await shot('home-voice')
 await run('document.querySelector(".l3-voice-status button")?.click()');await wait('!document.querySelector(".l3-voice-status")','Voice cancelled')
 console.log('Home voice feedback layout', {initial,active,state})
 const panelSize=await run('[innerWidth,innerHeight]')
 const choose=async char=>{
   await run('Array.from(document.querySelectorAll(".lh-who>button")).find(b=>b.textContent==="Switch").click()')
   await wait('!!document.querySelector(".lh-picker")','Companion picker')
   await run('document.querySelectorAll(".lh-picker .l3-character-choice")['+char+'].click()')
   await run('document.dispatchEvent(new KeyboardEvent("keydown",{key:"Escape"}))')
   await wait('!document.querySelector(".lh-picker")','Escape closes the picker')
 }
 for(const [i,selector] of ['#livePetCanvas','#livePetCanvas','#livePetCanvas'].entries()){
   const char=[2,0,1][i]
   await choose(char)
   await run('Array.from(document.querySelectorAll(".l3-header-actions button")).find(b=>b.textContent.includes("Desktop pet")).click()')
   await wait('!!document.querySelector(".l3-app.is-pet") && innerWidth<=300','Entered pet mode')
   await run('document.querySelector('+JSON.stringify(selector)+').dispatchEvent(new MouseEvent("contextmenu",{bubbles:true,cancelable:true,button:2}))')
   await wait('!!document.querySelector(".l3-pet-menu")','Context menu')
   if(i===0)await shot('pet-menu')
   await click('.l3-pet-menu button[role="menuitem"]')
   await wait('!!document.querySelector(".l3-window")&&innerWidth>800','Returned via menu')
   await pause(350); const restored=await run('[innerWidth,innerHeight]'); assert.ok(restored.every((v,i)=>Math.abs(v-panelSize[i])<=12),'Previous panel geometry restored within Windows DPI rounding: '+restored)
   await run('Array.from(document.querySelectorAll(".l3-header-actions button")).find(b=>b.textContent.includes("Desktop pet")).click()')
   await wait('!!document.querySelector(".l3-app.is-pet") && innerWidth<=300','Entered pet mode again')
   // One click opens the small chat box, two clicks open the whole window.
   await pause(450); await click(selector)
   await wait('!!document.querySelector(".l3-quick-pet.quick-chat")','Small chat box via pet click')
   await click('.l3-quick-pet [aria-label="Close quick panel"]');await wait('!!document.querySelector(".l3-pet-viewport")&&innerWidth<=300','Back to the pet')
   await pause(300); await click(selector); await click(selector)
   await wait('!!document.querySelector(".l3-window")&&innerWidth>800','Returned via two clicks on the pet')
 }
 await cdp('Emulation.setDeviceMetricsOverride',{width:876,height:595,deviceScaleFactor:1,mobile:false})
 await pause(300)
 assert.ok(await height()<180,'Compact environment card at minimum window width')
 await cdp('Emulation.clearDeviceMetricsOverride')
 await run('Array.from(document.querySelectorAll(".l3-header-actions button")).find(b=>b.textContent.includes("Desktop pet")).click()')
 await wait('!!document.querySelector(".l3-pet-open")','Persistent return button present')
 await click('.l3-pet-open');await wait('!!document.querySelector(".l3-window")','Returned via persistent button')
 console.log('PASS all three pet characters: context menu, click, persistent return and geometry; home layout and compact size. Evidence:',root)
}finally{socket?.close();child.kill()}
