import {spawn} from 'node:child_process'
import {mkdir,writeFile} from 'node:fs/promises'
import {join,resolve} from 'node:path'
import assert from 'node:assert/strict'
const cwd=process.cwd(),root=resolve(cwd,'.lumi-test-temp','adaptive-ui-'+Date.now())
await mkdir(root,{recursive:true})
const port=39300+Math.floor(Math.random()*300)
const child=spawn(join(cwd,'node_modules','electron','dist','electron.exe'),['.','--disable-gpu','--disable-renderer-backgrounding','--disable-background-timer-throttling','--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--remote-debugging-port='+port,'--remote-debugging-address=127.0.0.1','--user-data-dir='+root],{cwd,windowsHide:true,stdio:'ignore',env:{...process.env,LUMI_LOCAL_MODELS_DIR:join(cwd,'.lumi-local-dev')}})
const pause=ms=>new Promise(r=>setTimeout(r,ms));let socket
try{
 let page;for(let i=0;i<100;i++){try{page=(await(await fetch('http://127.0.0.1:'+port+'/json/list')).json()).find(p=>p.type==='page');if(page)break}catch{}await pause(150)}
 assert.ok(page);socket=new WebSocket(page.webSocketDebuggerUrl);await new Promise((r,j)=>{socket.addEventListener('open',r,{once:true});socket.addEventListener('error',j,{once:true})})
 let id=0;const pending=new Map()
 socket.addEventListener('message',e=>{const m=JSON.parse(e.data);if(pending.has(m.id)){pending.get(m.id)(m);pending.delete(m.id)}})
 const cdp=(method,params={},timeout=12000)=>new Promise((r,j)=>{const n=++id;pending.set(n,m=>m.error?j(new Error(m.error.message)):r(m.result));socket.send(JSON.stringify({id:n,method,params}));setTimeout(()=>{if(pending.delete(n))j(new Error('CDP timeout: '+method))},timeout).unref()})
 const run=async expression=>{const r=await cdp('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});if(r.exceptionDetails)throw new Error(r.exceptionDetails.exception?.description??r.exceptionDetails.text);return r.result.value}
 const wait=async(q,msg)=>{for(let i=0;i<80;i++){if(await run(q))return;await pause(125)}console.log('WAIT FAILURE',msg,await run('({w:innerWidth,h:innerHeight,x:screenX,y:screenY,cls:document.querySelector(".l3-app")?.className,handle:document.querySelector(".l3-dock-handle")?.className,state:localStorage.getItem("lumi-pet-window")})'));assert.fail(msg)}
 const click=selector=>run('document.querySelector('+JSON.stringify(selector)+').click()')
 const shot=async name=>{try{const s=await cdp('Page.captureScreenshot',{format:'png',captureBeyondViewport:false},5000);await writeFile(join(root,name+'.png'),Buffer.from(s.data,'base64'))}catch(e){console.log('Screenshot unavailable:',name,e.message)}}
 await wait('!!document.querySelector(".l3-portrait-action")','Home ready')
 await click('.l3-portrait-action')
 await wait('!!document.querySelector(".l3-app.is-pet") && innerWidth<=300','Portrait enters pet')
 const menu=async()=>{await run('document.querySelector("#livePetCanvas").dispatchEvent(new MouseEvent("contextmenu",{bubbles:true,cancelable:true,button:2}))');await wait('!!document.querySelector(".l3-pet-menu")','Menu opens')}
 const label=async str=>{await run('Array.from(document.querySelectorAll(".l3-pet-menu button")).find(b=>b.textContent.includes('+JSON.stringify(str)+')).click()')}

 const checkPetLayout=async(name)=>{
   const p=await run('(()=>{const a=document.querySelector("#livePetCanvas").getBoundingClientRect(),t=document.querySelector(".l3-pet-tools").getBoundingClientRect();return {a:[a.x,a.y,a.width,a.height],t:[t.x,t.y,t.width,t.height],w:innerWidth,h:innerHeight}})()')
   assert.ok(Math.abs((p.a[0]+p.a[2]/2)-(p.t[0]+p.t[2]/2))<2,JSON.stringify(p))
   assert.ok(p.t[1]+p.t[3]<=p.h-2,JSON.stringify(p))
   assert.ok(p.a[3]<p.h,JSON.stringify(p))
   console.log(name,p)
 }
 await checkPetLayout('pet at 100%')
 await shot('pet-aligned-100')
 await run('window.api.petSize(50)');await wait('innerWidth<=150','Pet 50%');await checkPetLayout('pet at 50%');await shot('pet-aligned-50')
 await run('window.api.petSize(100)');await wait('innerWidth>=260','Pet 100%')
 // Hover only: no root drag, no old engine scruff capture.
 await cdp('Input.dispatchMouseEvent',{type:'mouseMoved',x:100,y:60,buttons:0})
 await pause(100);assert.ok(await run('!document.querySelector(".pet-gesture")&&!document.querySelector("#livePetCanvas.is-dragging")'))
 await run('window.api.petPreferences(false,true)')
 await cdp('Input.dispatchMouseEvent',{type:'mousePressed',x:140,y:100,button:'left',buttons:1,clickCount:1})
 await cdp('Input.dispatchMouseEvent',{type:'mouseMoved',x:150,y:110,button:'left',buttons:1})
 await wait('!!document.querySelector(".pet-gesture")&&!document.querySelector("#livePetCanvas.is-dragging")','Pet drag uses only root capture')
 await cdp('Input.dispatchMouseEvent',{type:'mouseMoved',x:155,y:115,buttons:0})
 await wait('!document.querySelector(".pet-gesture")','Pet drag stops without pointerup')
 await cdp('Input.dispatchMouseEvent',{type:'mouseReleased',x:155,y:115,button:'left',buttons:0,clickCount:1})
 await run('window.api.petPreferences(true,true)')
 await menu();await label('Resize');await wait('!!document.querySelector("input[type=range]")','Resize menu')
 await label('150%');await wait('innerWidth>=410 && innerWidth<=440','Resize 150%')
 await label('Close menu');await checkPetLayout('pet at 150%');await shot('pet-resize')
 await menu();await label('Keyboard & accessories');await label('Matcha Milk');await wait('document.querySelector("#livePetCanvas").dataset.keyboard==="matcha"','Keyboard selection')
 await label('Show keyboard');await wait('document.querySelector("#livePetCanvas").dataset.showKeyboard==="false"','Keyboard removable')
 await label('Show mouse');await wait('document.querySelector("#livePetCanvas").dataset.showMouse==="false"','Mouse removable')
 await label('Close menu');await menu();await label('Quick chat');await wait('!!document.querySelector(".l3-quick-feed") && innerWidth>=390','Quick chat')
 assert.ok(await run('!!document.querySelector(".l3-quick-pet input")'))
 await run('(()=>{const el=document.querySelector(".l3-quick-pet input");el.focus();Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set.call(el,"Show my tasks for today");el.dispatchEvent(new Event("input",{bubbles:true}))})()')
 await click('.l3-quick-pet button[type=submit]')
 await wait('document.querySelector(".l3-quick-feed").innerText.includes("Show my tasks for today")','Quick chat message')
 await wait('document.querySelectorAll(".l3-quick-feed .l3-message.lumi").length>=2','Quick chat local reply')

 // Quick chat is an independent, movable and resizable native window.
 const bounds=()=>run('({x:screenX,y:screenY,w:innerWidth,h:innerHeight})')
 const gesture=async(kind,edge,dx,dy)=>{await run('window.api.petDragStart('+JSON.stringify(kind)+','+JSON.stringify(edge)+',0,0)');await pause(100);await run('window.api.petDragMove('+dx+','+dy+')');await pause(100);await run('window.api.petDragEnd()');await pause(150)}
 const before=await bounds()
 await gesture('move','',-65,-45)
 const moved=await bounds();assert.ok(Math.abs(moved.x-before.x)+Math.abs(moved.y-before.y)>10,JSON.stringify({before,moved}))
 await gesture('resize','se',-40,-40)
 const resized=await bounds();assert.ok(resized.w<before.w-10&&resized.h<before.h-10,JSON.stringify({before,resized}))
 // Verify real renderer hit regions start/end native gestures (CDP does not move the physical OS cursor).
 const pointerGesture=async(selector,offsetX=0,offsetY=0)=>{
   const b=await run('(()=>{const r=document.querySelector('+JSON.stringify(selector)+').getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()')
   const x=b.x+offsetX,y=b.y+offsetY
   await cdp('Input.dispatchMouseEvent',{type:'mousePressed',x,y,button:'left',buttons:1,clickCount:1})
   await cdp('Input.dispatchMouseEvent',{type:'mouseMoved',x:x+8,y:y+7,button:'left',buttons:1})
   await wait('!!document.querySelector(".l3-app.pet-gesture")','Native gesture starts on '+selector)
   await cdp('Input.dispatchMouseEvent',{type:'mouseReleased',x:x+8,y:y+7,button:'left',buttons:0,clickCount:1})
   await wait('!document.querySelector(".l3-app.pet-gesture")','Native gesture ends on '+selector)
 }
 await pointerGesture('.l3-quick-titlebar',-60)
 await pointerGesture('.l3-pet-resize-nw',1,1)
 // A missing pointerup must not leave the window stuck to an unpressed mouse.
 await cdp('Input.dispatchMouseEvent',{type:'mousePressed',x:70,y:20,button:'left',buttons:1,clickCount:1})
 await cdp('Input.dispatchMouseEvent',{type:'mouseMoved',x:85,y:25,button:'left',buttons:1})
 await wait('!!document.querySelector(".pet-gesture")','Held drag')
 await cdp('Input.dispatchMouseEvent',{type:'mouseMoved',x:90,y:28,buttons:0})
 await wait('!document.querySelector(".pet-gesture")','Zero buttons clears stale drag')
 await cdp('Input.dispatchMouseEvent',{type:'mouseReleased',x:90,y:28,button:'left',buttons:0,clickCount:1})
 const heldEnd=await bounds()
 await cdp('Input.dispatchMouseEvent',{type:'mouseMoved',x:140,y:50,buttons:0})
 await pause(150);assert.deepEqual(await bounds(),heldEnd,'Hover after release cannot move window')
 await pointerGesture('.l3-quick-titlebar',-60)
 await shot('quick-chat');await click('[aria-label="Close quick panel"]');await wait('!!document.querySelector(".l3-pet-tools")','Close quick chat')
 await menu();await label('Quick reminder');await wait('!!document.querySelector(".quick-reminder")','Quick task form')

 assert.ok(await run('!document.querySelector(".quick-reminder select")'),'No OS-native dropdown in quick task')
 await click('.l3-auto-estimate button');await wait('!!document.querySelector(".l3-field-row")','Manual estimates open')
 await click('[role="combobox"][aria-label="Importance (1–5)"]')
 await wait('!!document.querySelector(".lumi-choice-popover[role=listbox]")','Themed dropdown')
 await shot('quick-reminder-dropdown')
 await run('Array.from(document.querySelectorAll("[role=option]")).find(e=>e.textContent.includes("4 — High")).click()')
 await wait('document.querySelector("[role=combobox][aria-label=\\\"Importance (1–5)\\\"]").textContent.includes("4 — High")','Dropdown selection')
 const formBefore=await bounds()
 await gesture('move','',-55,-35)
 const formMoved=await bounds();assert.ok(Math.abs(formMoved.x-formBefore.x)+Math.abs(formMoved.y-formBefore.y)>10,JSON.stringify({formBefore,formMoved}))
 await gesture('resize','se',-35,-35)
 const formResized=await bounds();assert.ok(formResized.w<formBefore.w-10&&formResized.h<formBefore.h-10,JSON.stringify({formBefore,formResized}))
 await shot('quick-reminder')
 await run('(()=>{const el=document.querySelector(".l3-modal-form input[required]");el.focus();Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set.call(el,"Adaptive smoke test reminder");el.dispatchEvent(new Event("input",{bubbles:true}));return el.value})()')
 await pause(150)
 console.log('Quick reminder input',await run('document.querySelector(".l3-modal-form input[required]").value'))
 await click('.l3-modal-form button[type=submit]')
 // A clear task is saved at once; only a schedule conflict asks for a review first.
 await wait('!!document.querySelector(".l3-modal-review")||!document.querySelector(".quick-reminder")','Task saved or under review')
 if(await run('!!document.querySelector(".l3-modal-review")'))await click('.l3-modal-actions .l3-primary-btn')
 await wait('!!document.querySelector(".l3-pet-tools")&&!document.querySelector(".quick-reminder")','Saving task returns to pet')
 assert.ok(await run('window.api.cognitiveListTasks().then(t=>t.some(x=>x.title==="Adaptive smoke test reminder"))'))
 await menu();await label('Quick reminder');await wait('!!document.querySelector(".quick-reminder")','Quick form again')
 assert.ok(Math.abs((await bounds()).w-formResized.w)<=2&&Math.abs((await bounds()).h-formResized.h)<=2,'Quick task dimensions restored')
 await click('[aria-label="Close form"]');await wait('!!document.querySelector(".l3-pet-tools")','Closing task returns to pet')
 // Keep one captured gesture alive across dock, undock, and re-dock.
 const startDrag=async()=>{const b=await bounds();await run('window.api.petDragStart("move","",'+(b.x+b.w/2)+','+(b.y+b.h/2)+')');await pause(100);return b}
 const moveTo=async(x,y)=>{await run('window.api.petDragMove('+x+','+y+')');await pause(140)}
 const sw=await run('screen.availWidth'),sh=await run('screen.availHeight'),mid=sh/2
 await startDrag();await moveTo(1,mid)
 await wait('!!document.querySelector(".l3-dock-preview-handle.left")&&innerWidth>300','Preview left while dragging')
 await moveTo(sw/2,mid);await wait('!document.querySelector(".l3-dock-preview-handle")&&innerWidth>300','Pull back during same gesture')
 await moveTo(sw-1,mid);await wait('!!document.querySelector(".l3-dock-preview-handle.right")&&innerWidth>300','Preview right in same gesture')
 await run('window.api.petDragEnd()')
 await wait('!!document.querySelector(".l3-dock-handle.right")&&innerWidth<=34&&innerHeight<=60&&document.querySelector(".l3-dock-handle").getBoundingClientRect().width<=17','Narrow right dock')
 const dockFrame=await run('(()=>{const e=document.querySelector(".l3-dock-handle"),r=e.getBoundingClientRect(),s=getComputedStyle(e),p=document.querySelector(".l3-app").getBoundingClientRect();return {top:r.top,bottom:r.bottom,height:r.height,border:s.borderBottomWidth,innerHeight:innerHeight,root:p.height,rootTop:p.top}})()')
 console.log('dock frame',dockFrame);await shot('dock-border')
 assert.ok(dockFrame.top>=.5&&dockFrame.bottom<=dockFrame.innerHeight-.5&&parseFloat(dockFrame.border)>=.5,'Unclipped bottom border')
 await shot('docked')
 await run('document.querySelector(".l3-dock-handle").dispatchEvent(new PointerEvent("pointerenter",{bubbles:true}))');await pause(350)
 assert.ok(await run('!!document.querySelector(".l3-dock-handle")&&innerWidth<=34'),'Hover must not expand')
 assert.equal(await run('document.querySelector(".l3-dock-handle").textContent'),'','No star')
 await startDrag();await moveTo(sw/2,mid);await wait('!!document.querySelector(".l3-pet-tools")&&!document.querySelector(".l3-dock-preview-handle")','Drag outward restores pet')
 await moveTo(1,mid);await wait('!!document.querySelector(".l3-dock-preview-handle.left")','Re-dock left in same gesture')
 await run('window.api.petDragEnd()')
 await wait('!!document.querySelector(".l3-dock-handle.left")&&innerWidth<=34','Left dock')
 await click('.l3-dock-handle');await wait('!!document.querySelector(".l3-pet-tools")&&innerWidth>=410','Click to expand dock')
 await run('window.api.petPreferences(false,true)')
 await wait('JSON.parse(localStorage.getItem("lumi-pet-window")).edgeDock===false','Dock toggle persisted')
 await run('window.api.petSize(100)');await wait('innerWidth<=300','Restore size')
 await click('.l3-pet-open');await wait('!!document.querySelector(".l3-window")','Return')
 await wait('innerWidth>800&&!!document.querySelector(".lh-who button")','Home after the window has grown back')
 await run('Array.from(document.querySelectorAll(".lh-who>button")).find(b=>b.textContent==="Switch").click()')
 await wait('!!document.querySelector(".lh-picker .l3-keyboard-choices button[aria-pressed=true]")','The picker knows the keyboard')
 assert.equal(await run('document.querySelector(".l3-keyboard-choices button[aria-pressed=true]").getAttribute("aria-label")'),'Choose Matcha Milk')
 await click('.l3-nav-btn[title="Chat"]');await wait('Array.from(document.querySelectorAll(".l3-message.user")).some(x=>x.innerText.includes("Show my tasks for today"))','Quick chat history shared with main')
 await click('.l3-nav-btn[title="Calendar"]')
 await wait('!!document.querySelector(".l3-cal-grid")','Calendar ready')
 const checkCalendar=async(name)=>{
   const layout=await run('(()=>{const g=document.querySelector(".l3-cal-grid"),m=document.querySelector(".l3-main"),d=[...g.querySelectorAll(".l3-day-cell")].map(e=>e.getBoundingClientRect());const b=m.getBoundingClientRect(),r=g.getBoundingClientRect();return {days:d.length,rows:getComputedStyle(g).gridTemplateRows,gridHeight:r.height,gridWidth:r.width,bottom:Math.max(...d.map(x=>x.bottom)),visibleBottom:b.bottom,minHeight:Math.min(...d.map(x=>x.height)),numberFont:getComputedStyle(g.querySelector(".l3-day-number")).fontSize}})()')
   assert.ok(layout.days>=28&&layout.days<=42, layout.days+' days');assert.ok(layout.bottom<=layout.visibleBottom+2,JSON.stringify(layout));assert.ok(layout.minHeight>=24,JSON.stringify(layout));assert.ok(parseFloat(layout.numberFont)>=12,JSON.stringify(layout));console.log(name,layout);await shot(name)
 }
 await checkCalendar('calendar-normal')
 await cdp('Emulation.setDeviceMetricsOverride',{width:876,height:595,deviceScaleFactor:1,mobile:false});await pause(350)
 await checkCalendar('calendar-small')
 for(let i=0;i<12;i++){if(await run('document.querySelectorAll(".l3-day-cell").length===42'))break;await click('[aria-label="Next month"]');await pause(80)}
 assert.equal(await run('document.querySelectorAll(".l3-day-cell").length'),42)
 await checkCalendar('calendar-small-six-rows')
 assert.ok(await run('!document.querySelector(".lh-pet")'),'Calendar has no companion')
 // The companion fits a small window. Settings can take it off Home, and Home keeps its height.
 const companion=async on=>{await click('.l3-nav-btn[title="Settings"]');await wait('!!document.querySelector(".l3-preferences")','Settings');await run('Array.from(document.querySelectorAll(".l3-pref-toggle")).find(e=>e.textContent.includes("Companion on Home")).querySelector("input").click()');await click('.l3-nav-btn[title="Home"]');await wait((on?'!!':'!')+'document.querySelector(".lh-hero .lh-pet")','Companion on Home: '+on);return run('Math.round(document.querySelector(".lh-hero").getBoundingClientRect().height)')}
 await click('.l3-nav-btn[title="Home"]');await wait('document.querySelector(".lh-hero .lh-pet")?.getBoundingClientRect().width>100','Companion on Home')
 const withPet=await run('Math.round(document.querySelector(".lh-hero").getBoundingClientRect().height)')
 assert.equal(await companion(false),withPet,'Home keeps its height without the companion');await shot('home-small-calm')
 assert.equal(await companion(true),withPet)
 await click('.l3-nav-btn[title="Calendar"]')
 await cdp('Emulation.clearDeviceMetricsOverride');await pause(250)
 await click('[aria-label="Maximize window"]');await wait('!!document.querySelector(".is-maximized")','Maximization');await checkCalendar('calendar-max')
 await click('.l3-nav-btn[title="Home"]');await click('.l3-portrait-action');await wait('!!document.querySelector(".l3-pet-tools")','Portrait in maximize');await click('.l3-pet-open');await wait('!!document.querySelector(".is-maximized")','Restore maximized')
 await click('.l3-nav-btn[title="Settings"]');await wait('!!document.querySelector(".l3-preferences")','Settings');assert.ok(await run('!document.body.innerText.includes("Theme color")'))
 console.log('PASS pet size, accessories, quick panels, docking, portrait, calendar and stored settings. Evidence:',root)
}finally{socket?.close();child.kill()}