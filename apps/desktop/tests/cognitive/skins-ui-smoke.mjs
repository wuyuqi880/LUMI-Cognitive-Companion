import {spawn} from 'node:child_process'
import {mkdir,writeFile} from 'node:fs/promises'
import {join,resolve} from 'node:path'
import assert from 'node:assert/strict'
const cwd=process.cwd(),root=resolve(cwd,'.lumi-test-temp','skins-ui-'+Date.now())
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
 const navBounds=()=>run('(()=>{const r=document.querySelector(".l3-sidebar").getBoundingClientRect();const b=document.querySelector(".l3-nav-btn").getBoundingClientRect();return [r.x,r.y,r.width,b.x,b.y,b.width,b.height]})()')
 const navigate=async name=>{await click('.l3-nav-btn[title='+JSON.stringify(name)+']');await pause(100)}
 const quick=async(kind,selector)=>{await label('Desktop pet');await wait('!!document.querySelector(".l3-pet-options")','Pet ready');await click('.l3-pet-options');await label(kind);await wait('!!document.querySelector('+JSON.stringify(selector)+')','Quick panel ready')}
 const check=async (name,size,skin,baseline)=>{
   await navigate(name)
   assert.equal(await run('!!document.querySelector(".l3-modal-backdrop")'),false)
   const state=await run('(()=>{const a=document.querySelector(".l3-app"),m=document.querySelector(".l3-main"),nav=document.querySelector(".l3-nav-btn.active");return {skin:a.className,selected:nav.title,mainScroll:m.scrollWidth,mainClient:m.clientWidth,companion:!!document.querySelector(".l3-companion,.l3-companion-rail")}})()')
   assert.ok(state.skin.includes('skin-'+skin));assert.equal(state.selected,name);assert.equal(state.companion,name==='Home');assert.ok(state.mainScroll<=state.mainClient+3,JSON.stringify(state))
   const current=await navBounds();assert.ok(current.every((v,i)=>Math.abs(v-baseline[i])<1),JSON.stringify({skin,name,size,current,baseline}))
   const geometry=await run(`(()=>{const header=document.querySelector('.l3-header').getBoundingClientRect(),layout=document.querySelector('.l3-layout'),body=layout.getBoundingClientRect(),style=getComputedStyle(layout),rail=document.querySelector('.l3-sidebar').getBoundingClientRect();return {width:rail.width,labels:[...document.querySelectorAll('.l3-nav-btn span')].map(el=>({name:el.textContent,visible:el.getBoundingClientRect().width>0,unclipped:el.scrollWidth<=el.clientWidth+1})),join:Math.max(Math.abs(header.bottom-body.top),Math.abs(header.left-body.left),Math.abs(header.right-body.right)),borderTop:parseFloat(style.borderTopWidth),borderLeft:parseFloat(style.borderLeftWidth),overlay:getComputedStyle(document.querySelector('.l3-window'),'::after').display}})()`)
   assert.ok(geometry.width>=130&&geometry.labels.every(label=>label.visible&&label.unclipped),JSON.stringify(geometry))
   assert.ok(geometry.join<=1&&geometry.borderTop===0&&geometry.borderLeft>0&&geometry.overlay==='none',JSON.stringify(geometry))
   if(name==='Settings')assert.equal(await run('!!document.querySelector(".l3-palette-picker")'),false)
   if(size==='normal'||name==='Settings'||name==='Home')await shot(skin+'-'+size+'-'+name.toLowerCase());console.log(skin,size,name,'OK')
 }
 for(const [skin,display] of [['refined','Soft Minimal'],['stationery','Paper & Lavender']]){
   await navigate('Settings');await click('[aria-label='+JSON.stringify(display)+']');await pause(150)
   assert.equal(await run('localStorage.getItem("lumi-ui-skin")'),skin)
   const baseline=await navBounds()
   for(const name of pages)await check(name,'normal',skin,baseline)
   await cdp('Emulation.setDeviceMetricsOverride',{width:876,height:595,deviceScaleFactor:1,mobile:false});await pause(300)
   const small=await navBounds()
   for(const name of pages)await check(name,'small',skin,small)
   await cdp('Emulation.clearDeviceMetricsOverride');await pause(250)
   await label('Desktop pet');await wait('!!document.querySelector(".l3-pet-options")','Pet ready');await pause(500);
   const petState=await run(`(()=>{const c=document.querySelector('#livePetCanvas'),r=c.getBoundingClientRect(),s=getComputedStyle(c),a=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let count=0;for(let i=3;i<a.length;i+=64)if(a[i]>30)count++;return {count,w:r.width,h:r.height,display:s.display,engine:!!window.KuroWebPet,same:window.KuroWebPet?.canvas===c,data:{...c.dataset}}})()`);console.log(skin,'PET',JSON.stringify(petState));assert.ok(petState.count>100&&petState.w>0&&petState.h>0,'Desktop pet must render visible pixels');await shot(skin+'-desktop-pet');
   await click('.l3-pet-options');await label('Switch companion');
   for(const [idx,char] of ['rabbit','kurocat','cloud'].entries()){
     await run(`document.querySelectorAll('[role=menuitemradio]')[${idx}].click()`);
     await wait(`document.querySelector('#livePetCanvas').dataset.character===${JSON.stringify(char)}`,'Pet character switching');
     await pause(350);const visible=await run(`(()=>{let c=document.querySelector('#livePetCanvas'),a=c.getContext('2d').getImageData(0,0,c.width,c.height*0.68).data,n=0;for(let i=3;i<a.length;i+=64)if(a[i]>30)n++;return n})()`);
     assert.ok(visible>100,'Missing character '+char);console.log(skin,'character',char,visible,'OK');await shot(skin+'-pet-'+char);
   }
   await label('Back');await run(`Array.from(document.querySelectorAll('[role=menuitemcheckbox]')).find(b=>b.textContent.includes('Follow typing')&&b.getAttribute('aria-checked')==='true')?.click()`);await label('Close menu');await pause(300);assert.ok(await run(`(()=>{let c=document.querySelector('#livePetCanvas');return c.dataset.followTyping==='false'&&Number(c.dataset.lastFrame)>0})()`));await click('.l3-pet-open');await wait('!!document.querySelector(".l3-window")','Workbench return');
   await quick('Quick chat','.l3-quick-feed');await pause(150);assert.ok(await run('document.querySelector(".l3-app").classList.contains("skin-'+skin+'")'));await shot(skin+'-quick-chat')
   await click('[aria-label="Open LUMI"]');await wait('!!document.querySelector(".l3-window")','Workbench return')
   await quick('Quick reminder','.quick-reminder');await pause(150);assert.ok(await run('document.querySelector(".l3-app").classList.contains("skin-'+skin+'")'));await shot(skin+'-quick-reminder')
   await click('[aria-label="Close form"]');await wait('!!document.querySelector(".l3-pet-open")','Pet return');await click('.l3-pet-open');await wait('!!document.querySelector(".l3-window")','Workbench return')
 }
 await cdp('Page.reload');await wait('!!document.querySelector(".skin-stationery .l3-nav-btn")','Skin survives reload')
 await navigate('Settings');await click('[aria-label="Soft Minimal"]')
 await navigate('Focus');await label('Immersive');await wait('!!document.querySelector(".lp-focus-wrap.immersive")','Focus immersive')
 assert.ok(await run('(()=>{const b=document.querySelector(".lp-spotlight").getBoundingClientRect();return b.x===0&&b.y===0&&Math.abs(b.width-innerWidth)<1&&Math.abs(b.height-innerHeight)<1})()'))
 await label('Exit immersive')
 console.log('PASS 2 skins, 8 pages x 2 sizes, stable navigation, quick surfaces, persistence and immersive. Evidence:',root)
}finally{socket?.close();child.kill()}
