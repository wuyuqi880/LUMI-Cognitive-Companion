import {spawn} from 'node:child_process'
import {mkdir,writeFile} from 'node:fs/promises'
import {join,resolve} from 'node:path'
import assert from 'node:assert/strict'
const cwd=process.cwd(),root=resolve(cwd,'.lumi-test-temp','refined-ui-'+Date.now())
await mkdir(root,{recursive:true})
const port=40100+Math.floor(Math.random()*200)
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
 await wait('!!document.querySelector(".l3-nav-btn[title=Focus]")','Workbench ready')
 const pages=['Home','Calendar','Tasks','Focus','Reasoning','Chat','Characters','Settings']
 const check=async (name,size)=>{
   await click('.l3-nav-btn[title='+JSON.stringify(name)+']');await pause(200)
   const state=await run('(()=>{const a=document.querySelector(".l3-app"),m=document.querySelector(".l3-main"),h=document.querySelector(".l3-cloud-title"),nav=document.querySelector(".l3-nav-btn.active");const r=m.getBoundingClientRect();return {width:innerWidth,height:innerHeight,mainWidth:r.width,mainRight:r.right,mainScroll:m.scrollWidth,mainClient:m.clientWidth,heading:h?getComputedStyle(h).backgroundImage:null,selected:nav.title,companion:!!document.querySelector(".l3-companion,.l3-companion-rail")}})()')
   assert.equal(state.selected,name);assert.equal(state.companion,name==='Home');assert.ok(state.mainScroll<=state.mainClient+3,JSON.stringify(state));assert.ok(state.mainRight<=state.width+1,JSON.stringify(state))
   if(state.heading!==null)assert.equal(state.heading,'none')
   await shot(size+'-'+name.toLowerCase());console.log(size,name,state.mainWidth)
 }
 for(const name of pages)await check(name,'normal')
 await cdp('Emulation.setDeviceMetricsOverride',{width:876,height:595,deviceScaleFactor:1,mobile:false});await pause(400)
 for(const name of pages)await check(name,'small')
 await cdp('Emulation.clearDeviceMetricsOverride');await pause(220)
 await click('.l3-nav-btn[title=Characters]')
 const characters=await run('Array.from(document.querySelectorAll(".l3-character-card strong")).map(e=>e.textContent)')
 assert.equal(characters.length,3);assert.equal(await run('document.querySelectorAll(".lumi-keyboard-card").length'),3)
 await click('.l3-character-card:nth-child(2)');assert.ok(await run('document.querySelector(".l3-character-card:nth-child(2)").classList.contains("selected")'))
 await click('.l3-nav-btn[title=Home]');await wait('!!document.querySelector(".l3-companion")','Home companion')
 await click('[aria-label="Maximize window"]');await wait('!!document.querySelector(".is-maximized")','Maximized')
 await check('Calendar','maximized');await check('Home','maximized')
 await click('.l3-nav-btn[title=Focus]');await label('Immersive');await wait('!!document.querySelector(".lp-focus-wrap.immersive")','Focus immersive')
 assert.ok(await run('(()=>{const b=document.querySelector(".lp-spotlight").getBoundingClientRect();return b.x===0&&b.y===0&&Math.abs(b.width-innerWidth)<1&&Math.abs(b.height-innerHeight)<1})()'));await shot('immersive')
 await label('Exit immersive')
 console.log('PASS refined 8-page layout, normal/small/maximized, companion and character selection, full-bleed focus. Evidence:',root)
}finally{socket?.close();child.kill()}
