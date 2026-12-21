import {spawn} from 'node:child_process'
import {mkdir,writeFile} from 'node:fs/promises'
import {join,resolve} from 'node:path'
import assert from 'node:assert/strict'
const cwd=process.cwd(),root=resolve(cwd,'.lumi-test-temp','pet-art-'+Date.now())
await mkdir(root,{recursive:true})
const port=39200+Math.floor(Math.random()*500)
const child=spawn(join(cwd,'node_modules','electron','dist','electron.exe'),['.','--disable-gpu','--disable-renderer-backgrounding','--disable-background-timer-throttling','--remote-debugging-port='+port,'--remote-debugging-address=127.0.0.1','--user-data-dir='+root],{cwd,windowsHide:true,stdio:['ignore','pipe','pipe'],env:{...process.env,LUMI_LOCAL_MODELS_DIR:join(cwd,'.lumi-local-dev')}})
let hookReady=false,hookFailed=false
for(const stream of [child.stdout,child.stderr])stream.on('data',data=>{
 const log=String(data)
 if(log.includes('global keyboard activity hook ready'))hookReady=true
 if(log.includes('global keyboard activity hook failed')||log.includes('global keyboard activity process exited'))hookFailed=true
 if(log.includes('global keyboard activity hook error'))console.log('Hook startup diagnostic:',log.slice(0,1500))
})
const pause=ms=>new Promise(r=>setTimeout(r,ms));let socket
try{
 let page;for(let i=0;i<100;i++){try{page=(await(await fetch('http://127.0.0.1:'+port+'/json/list')).json()).find(p=>p.type==='page');if(page)break}catch{}await pause(150)}
 assert.ok(page);socket=new WebSocket(page.webSocketDebuggerUrl);await new Promise((r,j)=>{socket.addEventListener('open',r,{once:true});socket.addEventListener('error',j,{once:true})})
 let id=0;const pending=new Map()
 socket.addEventListener('message',e=>{const m=JSON.parse(e.data);if(pending.has(m.id)){pending.get(m.id)(m);pending.delete(m.id)}})
 const cdp=(method,params={},timeout=12000)=>new Promise((r,j)=>{const n=++id;pending.set(n,m=>m.error?j(new Error(m.error.message)):r(m.result));socket.send(JSON.stringify({id:n,method,params}));setTimeout(()=>{if(pending.delete(n))j(new Error('CDP timeout: '+method))},timeout).unref()})
 const run=async expression=>{const r=await cdp('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});if(r.exceptionDetails)throw new Error(r.exceptionDetails.exception?.description??r.exceptionDetails.text);return r.result.value}
 const wait=async(q,msg)=>{for(let i=0;i<80;i++){if(await run(q))return;await pause(125)}assert.fail(msg)}
 const shot=async name=>{const s=await cdp('Page.captureScreenshot',{format:'png',captureBeyondViewport:false},5000);await writeFile(join(root,name+'.png'),Buffer.from(s.data,'base64'))}
 await wait('!!window.KuroWebPet && !!window.LumiPetArt && !!document.querySelector(".l3-window")','Engine ready')
 const enterGallery=()=>run('Array.from(document.querySelectorAll(".l3-nav-btn")).find(b=>b.textContent.includes("Characters")).click()')
 const enterPet=()=>run('Array.from(document.querySelectorAll(".l3-header-actions button")).find(b=>b.textContent.includes("Desktop pet")).click()')
 const canvas='document.querySelector("#livePetCanvas")'
 await enterGallery()
 await wait('document.querySelectorAll(".lumi-keyboard-card").length===3 && document.querySelectorAll(".l3-character-card").length===3','Gallery ready')
 await pause(300);await shot('collection')
 for(const [i,character] of ['rabbit','kurocat','cloud'].entries()){
   for(const [j,keyboard] of ['lavender','matcha','midnight'].entries()){
     await enterGallery()
     await wait('document.querySelectorAll(".lumi-keyboard-card").length===3','Gallery visible')
     await run('document.querySelectorAll(".l3-character-card")['+i+'].click(); document.querySelectorAll(".lumi-keyboard-card")['+j+'].click()')
     await wait('localStorage.getItem("lumi-character")==='+JSON.stringify(character)+' && localStorage.getItem("lumi-keyboard")==='+JSON.stringify(keyboard),'Independent preferences')
     await enterPet()
     await wait('!!document.querySelector(".l3-app.is-pet")&& '+canvas+'.dataset.character==='+JSON.stringify(character)+' && '+canvas+'.dataset.keyboard==='+JSON.stringify(keyboard),'Pet appearance')
     if(i===0&&j===0){
       for(let k=0;k<80&&!hookReady&&!hookFailed;k++)await pause(125)
       assert.ok(hookReady&&!hookFailed,'Windows physical-key hook initialized')
       console.log('PASS native keyboard hook started (physical keystrokes not injected)')
     }
     await pause(250)
     const pixels=await run('(()=>{const c='+canvas+';const d=c.getContext("2d").getImageData(0,0,c.width,c.height).data;let p=0;for(let i=3;i<d.length;i+=4)if(d[i]>80)p++;return p/(d.length/4)})()')
     assert.ok(pixels>.12,'Nonblank pet artwork '+pixels)
     const count=await run('window.KuroWebPet.getKeyCount()')
     await run('window.KuroWebPet.keyDown("KeyA");window.KuroWebPet.keyDown("KeyA");window.KuroWebPet.keyDown("KeyL")')
     await wait(canvas+'.dataset.pawActive==="true" && Number('+canvas+'.dataset.activeCaps)>=2','Paw and keycap reaction')
     assert.equal(await run('window.KuroWebPet.getKeyCount()'),count+2,'Duplicate physical keydown ignored')
     if(i===j)await shot(character+'-'+keyboard+'-typing')
     await run('window.KuroWebPet.keyUp("KeyA");window.KuroWebPet.keyUp("KeyL")')
     await wait(canvas+'.dataset.activeCaps==="0"','Keycaps release')
     if(i===j)await shot(character+'-'+keyboard+'-idle')
     await run('document.querySelector(".l3-pet-open").click()')
     await wait('!!document.querySelector(".l3-window")','Return to panel')
     console.log('PASS',character,keyboard)
   }
 }
 await enterGallery()
 await wait('!!document.querySelector(".lumi-follow-control input")','Follow typing preference present')
 await run('document.querySelector(".lumi-follow-control input").click()')
 await wait('localStorage.getItem("lumi-follow-typing")==="false"','Disabled preference persisted')
 await enterPet()
 await wait('!!document.querySelector(".l3-app.is-pet") && '+canvas+'.dataset.followTyping==="false"','Follow typing disabled')
 const disabledCount=await run('window.KuroWebPet.getKeyCount()')
 await run('window.KuroWebPet.keyDown("KeyB"); window.dispatchEvent(new KeyboardEvent("keydown",{code:"KeyB",key:"b",bubbles:true}))')
 await pause(200)
 assert.equal(await run('window.KuroWebPet.getKeyCount()'),disabledCount,'Disabled input is ignored')
 assert.equal(await run(canvas+'.dataset.activeCaps'),'0','No active keycaps while disabled')
 await run(canvas+'.dispatchEvent(new MouseEvent("contextmenu",{bubbles:true,cancelable:true,button:2}))')
 await wait('!!document.querySelector(".l3-pet-menu button[role=menuitemcheckbox]")','Menu contains follow typing control')
 await run('document.querySelector(".l3-pet-menu button[role=menuitemcheckbox]").click()')
 await wait(canvas+'.dataset.followTyping==="true" && localStorage.getItem("lumi-follow-typing")==="true"','Follow typing enabled from pet')
 await run('window.dispatchEvent(new KeyboardEvent("keydown",{code:"KeyB",key:"b",bubbles:true}));window.dispatchEvent(new KeyboardEvent("keydown",{code:"KeyB",key:"b",bubbles:true,repeat:true}))')
 await wait(canvas+'.dataset.pawActive==="true" && Number('+canvas+'.dataset.activeCaps)===1','Focused DOM input reacts')
 assert.equal(await run('window.KuroWebPet.getKeyCount()'),disabledCount+1,'Focused input counted once')
 await run('window.dispatchEvent(new KeyboardEvent("keyup",{code:"KeyB",key:"b",bubbles:true}))')
 await wait(canvas+'.dataset.activeCaps==="0"','Focused key released')
 await run('document.querySelector(".l3-pet-menu button[role=menuitem]").click()')
 await wait('!!document.querySelector(".l3-window")','Return after changing follow mode')
 console.log('PASS follow typing privacy toggle, focused key input, repeat filtering, persistence and menu return')
 await enterGallery()
 await run('Array.from(document.querySelectorAll(".l3-header-actions button")).find(b=>b.textContent.includes("Movie mode")).click()')
 await enterPet()
 await wait('!!document.querySelector(".l3-app.is-pet") && !!document.querySelector(".kurocat-stage.movie-mode")','Movie mode enabled')
 await pause(300);await shot('movie-cloud')
 await run('document.querySelector(".l3-pet-open").click()')
 await wait('!!document.querySelector(".l3-window")','Movie return')
 await run('Array.from(document.querySelectorAll(".l3-header-actions button")).find(b=>b.textContent.includes("Movie mode")).click()')
 console.log('PASS movie mode toggle and return')
 await enterGallery(); await pause(250); await shot('collection-final')
 console.log('PASS all 9 combinations and synthetic input, key release, deduplication, persisted choices, window return. Evidence:',root)
}finally{socket?.close();child.kill()}