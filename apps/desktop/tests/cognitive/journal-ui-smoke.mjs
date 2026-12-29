import {spawn} from 'node:child_process'
import {mkdir,writeFile} from 'node:fs/promises'
import {join,resolve} from 'node:path'
import assert from 'node:assert/strict'
const cwd=process.cwd(),root=resolve(cwd,'.lumi-test-temp','journal-ui-'+Date.now())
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
 const ready=s=>wait('!!document.querySelector('+JSON.stringify(s)+')',s)
 const picture=async name=>writeFile(join(root,name+'.png'),Buffer.from((await cdp('Page.captureScreenshot')).data,'base64'))
 console.log(root)
 const openLife=async()=>{
   await ready('.l3-nav-btn[title=Calendar]')
   await click('.l3-nav-btn[title=Calendar]')
   await click('.l3-segments button:last-child')
   await ready('.life-panel')
 }
 const fixture=async (count,sticker)=>{
   const dt=new DataTransfer()
   for(let i=0;i<count;i++){
     const c=document.createElement('canvas')
     c.width=400;c.height=520
     const ctx=c.getContext('2d')
     ctx.fillStyle=['#89cdeb','#f7b399','#8a9dda'][i%3];ctx.fillRect(0,0,400,520)
     ctx.fillStyle='#fff5c5';ctx.beginPath();ctx.arc(280,132,65,0,Math.PI*2);ctx.fill()
     ctx.fillStyle='#539a80';ctx.beginPath();ctx.moveTo(0,330);ctx.lineTo(135,163);ctx.lineTo(400,370);ctx.lineTo(400,520);ctx.lineTo(0,520);ctx.fill()
     if(sticker){
       ctx.fillStyle='#e0e4e9';ctx.fillRect(0,0,400,520)
       ctx.fillStyle='#b13330';ctx.beginPath();ctx.arc(200,270,134,0,Math.PI*2);ctx.fill()
       ctx.fillStyle='#326845';ctx.beginPath();ctx.ellipse(239,108,62,20,-.6,0,Math.PI*2);ctx.fill()
     }
     const blob=await new Promise(r=>c.toBlob(r))
     dt.items.add(new File([blob],'fixture.png',{type:'image/png'}))
   }
   const input=document.querySelector('.life-panel input[type=file]')
   input.files=dt.files
   input.dispatchEvent(new Event('change',{bubbles:true}))
 }
 const select=day=>run('Array.from(document.querySelectorAll(".life-grid .l3-day-cell:not(.outside)")).find(b=>b.firstElementChild.textContent==="'+day+'").click()')
 const add=async(day,count,kind)=>{
   await select(day)
   assert.equal(await run('!!document.querySelector(".life-kinds")'),false)
   await run('('+fixture.toString()+')('+count+','+(kind!==1)+')')
   await wait('document.querySelectorAll(".life-gallery img").length==='+count+'||document.querySelector(".life-panel [role=status]")?.textContent.includes("could not")','photo import')
   assert.equal(await run('document.querySelectorAll(".life-gallery img").length'),count,await run('document.querySelector(".life-panel").innerText'))
 }
 await openLife()
 await ready('.journal-open:enabled')
 await select(21)
 assert.ok(await run('!document.querySelector(".life-kinds") && !!document.querySelector(".life-add")'))
 await run('('+fixture.toString()+')(1,true)')
 await ready('.life-gallery img')
 console.log('Auto:',await run('document.querySelector(".life-panel").innerText'))
 await click('.life-gallery button')
 const draw=async()=>{await ready('.lasso-stage svg');const b=await run('(()=>{const r=document.querySelector(".lasso-stage svg").getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height}})()');const points=[[.5,.12],[.87,.5],[.5,.9],[.13,.5],[.5,.12]];for(let i=0;i<points.length;i++){const [x,y]=points[i];await cdp('Input.dispatchMouseEvent',{type:i?'mouseMoved':'mousePressed',x:b.x+x*b.w,y:b.y+y*b.h,button:i?'none':'left',buttons:1,clickCount:i?0:1})}await cdp('Input.dispatchMouseEvent',{type:'mouseReleased',x:b.x+.5*b.w,y:b.y+.12*b.h,button:'left',buttons:0,clickCount:1});console.log('outline',await run('document.querySelector(".lasso-stage polygon")?.getAttribute("points")'));await click('.life-correct button:last-child');await pause(500);console.log('editor',await run('document.querySelector(".life-view")?.innerText'));await wait('!document.querySelector(".life-view")','manual cutout saved')}
 await ready('.life-correct button')
 await run('Array.from(document.querySelectorAll(".life-correct button")).find(b=>b.textContent==="Edit cutout").click()')
 await draw()
 await ready('.life-gallery button')
 await click('.life-gallery button')
 await ready('.life-caption input')
 await run('document.querySelector(".life-caption input").focus()')
 await cdp('Input.insertText',{text:'Garden photo'})
 await click('.life-caption button')
 await wait('!document.querySelector(".life-view") && document.querySelector(".life-gallery span")?.textContent==="Garden photo"','caption saved')
 await click('.journal-open')
 await ready('.journal-title')
 assert.ok(await run('!!document.querySelector(".journal-paper.landscape")'))
 assert.ok(await run('document.querySelector(".l3-nav-btn[title=Journal]").classList.contains("active")'),'the letter opens on the Journal page')
 // The page is drawn in its own units, so type has the size the exported letter uses.
 assert.deepEqual(await run('(()=>{const s=getComputedStyle(document.querySelector(".journal-body"));return [s.fontSize,s.lineHeight]})()'),['15px','21px'])
 const fill=async(s,text)=>{
   await run('document.querySelector('+JSON.stringify(s)+').focus()')
   await cdp('Input.insertText',{text})
 }
 await fill('.journal-title','A good day')
 await fill('.journal-body','I ate an apple in the garden.')
 await click('.journal-add-text');await run('Array.from(document.querySelectorAll(".journal-body")).at(-1).focus()');await cdp('Input.insertText',{text:'A second memory.'})
 assert.equal(await run('document.querySelectorAll(".journal-text-box").length'),3)
 await run('Array.from(document.querySelectorAll(".journal-body")).at(-1).scrollIntoView({block:"center"})')
 const textPos=await run('(()=>{const b=Array.from(document.querySelectorAll(".journal-text-box")).at(-1),r=document.querySelector(".paper-grips .journal-text-move").getBoundingClientRect(),p=document.querySelector(".journal-paper").getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2,dx:p.width*.12,dy:p.height*.16,before:b.style.left}})()')
 await cdp('Input.dispatchMouseEvent',{type:'mousePressed',x:textPos.x,y:textPos.y,button:'left',buttons:1,clickCount:1});await cdp('Input.dispatchMouseEvent',{type:'mouseMoved',x:textPos.x+textPos.dx,y:textPos.y+textPos.dy,button:'none',buttons:1});await cdp('Input.dispatchMouseEvent',{type:'mouseReleased',x:textPos.x+textPos.dx,y:textPos.y+textPos.dy,button:'left',clickCount:1})
 const movedText=await run('Array.from(document.querySelectorAll(".journal-text-box")).at(-1).style.left');assert.notEqual(movedText,textPos.before)
 // Unsaved words stay when another day is asked for, or another page is opened for a moment.
 await click('.journal-day button[aria-label="Previous day"]')
 await ready('.journal-notice')
 await click('.journal-notice button')
 await click('.l3-nav-btn[title=Tasks]');await ready('.l3-page-tasks');assert.equal(await run('document.querySelector(".journal-title").checkVisibility()'),false,'An unsaved letter waits out of sight');await click('.l3-nav-btn[title=Journal]');assert.ok(await run('document.querySelector(".journal-title").checkVisibility()'));assert.equal(await run('document.querySelector(".journal-title").value'),'A good day')
 await click('.paper-option.lace')
 await run('Array.from(document.querySelectorAll(".journal-format button")).find(b=>b.textContent==="Landscape").click()')
 await run('Array.from(document.querySelectorAll(".journal-format button")).find(b=>b.textContent==="Blank").click()')
 // The page may still be gliding closer to the text; measure only once it rests.
 await run('Promise.all(document.querySelector(".lumi-journal").getAnimations({subtree:true}).map(a=>a.finished.catch(()=>0))).then(()=>true)')
 await run('document.querySelector(".journal-photo").scrollIntoView({block:"center"})')
 // The page hears of the scroll with its next picture, however long a slow computer takes for one.
 await run('new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(true))))');await pause(100)
 assert.equal(await run('document.querySelector(".paper-frame").scrollTop'),0,'A scroll by the browser becomes a pan of the page')
 const pos=await run('(()=>{const p=document.querySelector(".journal-paper").getBoundingClientRect(),i=document.querySelector(".journal-photo"),r=i.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2,tx:p.x+p.width*.72,ty:p.y+p.height*.40,before:i.style.left}})()')
 console.log('drag',pos,await run('(()=>{const i=document.querySelector(".journal-photo"),r=i.getBoundingClientRect(),el=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return {hit:el?.outerHTML.slice(0,130),style:getComputedStyle(i).pointerEvents,rect:[r.x,r.y,r.width,r.height],viewport:[innerWidth,innerHeight]}})()'))
 await run('(()=>{window.__dragEvents=[];for(const e of ["pointerdown","pointermove","pointerup","pointercancel"])document.addEventListener(e,x=>window.__dragEvents.push([e,x.target.className?.baseVal||x.target.className,x.clientX,x.clientY,x.buttons]),true)})()')
 await cdp('Input.dispatchMouseEvent',{type:'mousePressed',x:pos.x,y:pos.y,button:'left',buttons:1,clickCount:1})
 await cdp('Input.dispatchMouseEvent',{type:'mouseMoved',x:pos.tx,y:pos.ty,button:'none',buttons:1})
 await cdp('Input.dispatchMouseEvent',{type:'mouseReleased',x:pos.tx,y:pos.ty,button:'left',clickCount:1})
 await pause(150)
 console.log('events',await run('window.__dragEvents'))
 const moved=await run('document.querySelector(".journal-photo").style.left')
 assert.notEqual(moved,pos.before)
 await click('.journal-save')
 await ready('.journal-saved-toast')
 const reopen=async()=>{await openLife();await select(21);await ready('.has-entry');await click('.journal-open');await ready('.journal-photo img')}
 await reopen()
 await cdp('Emulation.setDeviceMetricsOverride',{width:950,height:670,deviceScaleFactor:1,mobile:false})
 await pause(400);assert.ok(await run('(()=>{const r=document.querySelector(".journal-actions .journal-save").getBoundingClientRect();return r.top>=0&&r.bottom<=innerHeight})()'));await picture('journal')
 await cdp('Page.reload');await openLife();await ready('.has-entry')
 await select(21);assert.equal(await run('!!document.querySelector(".life-fan[open]")'),false);await click('.life-grid .l3-day-cell.chosen .life-stack img');await ready('.life-fan-card.current img[src^="data:image/png"]');await click('.life-fan .lumi-dialog-close');await click('.journal-open')
 await ready('.journal-photo img')
 assert.equal(await run('document.querySelector(".journal-title").value'),'A good day')
 assert.equal(await run('Array.from(document.querySelectorAll(".journal-body")).at(-1).value'),'A second memory.')
 assert.equal(await run('Array.from(document.querySelectorAll(".journal-text-box")).at(-1).style.left'),movedText)
 assert.ok(await run('!!document.querySelector(".journal-paper.lace.landscape.plain")'))
 assert.equal(await run('document.querySelector(".journal-photo").style.left'),moved)
 // Size, angle, layer, keyboard and undo: arranged with keys, saved, and the same after reopening.
 const keys=async(key,times=1,modifiers=0)=>{for(let i=0;i<times;i++){await cdp('Input.dispatchKeyEvent',{type:'keyDown',key,modifiers});await cdp('Input.dispatchKeyEvent',{type:'keyUp',key,modifiers})}await pause(60)}
 const photo=()=>run('(()=>{const s=document.querySelector(".journal-photo").style;return {left:s.left,width:parseFloat(s.width),turn:s.rotate,z:Number(s.zIndex),top:Math.max(...[...document.querySelectorAll(".journal-text-box")].map(b=>Number(b.style.zIndex)))}})()')
 const first=await photo()
 await run('document.querySelector(".journal-photo").focus()');await keys('+',4);await keys('.',3);const sized=await photo()
 assert.ok(sized.width>first.width*1.4&&sized.turn==='15deg',JSON.stringify(sized))
 await keys('PageUp',4);assert.ok((await photo()).z>(await photo()).top,'photo lies over the text')
 await keys('ArrowLeft',2,8);const placed=await photo();assert.notEqual(placed.left,sized.left)
 await keys('z',1,2);assert.equal((await photo()).left,sized.left);await keys('z',1,10);assert.equal((await photo()).left,placed.left)
 // Zoom keeps the page inside its frame and does not change the letter.
 const scale=()=>run('Number(document.querySelector(".journal-paper").style.transform.match(/scale\\(([\\d.]+)/)[1])'),fit=await scale()
 await click('.paper-zoom [data-do=in]');await pause(300);assert.ok(await scale()>fit*1.2);assert.deepEqual(await photo(),placed);await click('.paper-zoom [data-do=fit]');await pause(300);assert.equal(await scale(),fit)
 await picture('arranged')
 await click('.journal-actions .journal-save');await wait('document.querySelector(".journal-actions [role=status]").textContent===""','arranged letter saved');await reopen();await pause(200);assert.deepEqual(await photo(),placed)
 await fill('.lumi-journal input[type=search]','garden')
 await wait('document.querySelectorAll(".journal-letters button").length===1','search finds the letter')
 assert.equal(await run('document.querySelector(".lumi-journal").textContent.includes("Daily recap")'),false)
 await click('.l3-nav-btn[title=Calendar]');await click('.l3-segments button:nth-last-child(2)');await ready('.lp-time-events');await wait('document.querySelector(".lp-time-events").textContent.includes("A good day")','journal in timeline');await run('Array.from(document.querySelectorAll(".lp-time-events .lp-task-name")).find(b=>b.textContent==="A good day").click()');await ready('.journal-delete');await click('.journal-delete')
 await click('.lumi-journal .journal-actions button:last-of-type');await wait('!document.querySelector(".journal-delete")','letter deleted');await openLife();await pause(300)
 await wait('!document.querySelector(".has-entry")','delete')
 console.log('PASS U5')
}finally{socket?.close();child.kill()}
