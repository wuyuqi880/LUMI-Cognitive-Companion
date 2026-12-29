import {spawn} from 'node:child_process'
import {mkdir,writeFile} from 'node:fs/promises'
import {join,resolve} from 'node:path'
import assert from 'node:assert/strict'
const cwd=process.cwd(),root=resolve(cwd,'.lumi-test-temp','life-ui-'+Date.now())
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
     c.width=i%2===0?400:720;c.height=i%2===0?520:300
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
 await ready('.l3-nav-btn[title=Calendar]')
 await run('(async()=>{const p=await window.api.cognitivePreview({title:"Theme fixture",dueAt:new Date(Date.now()+3600000).toISOString(),importance:3,workloadHours:1});if(!p.ok)throw Error(JSON.stringify(p));await window.api.cognitiveConfirm(p.previewId);localStorage.setItem("lumi-ui-skin","stationery")})()')
 await cdp('Page.reload');await ready('.skin-stationery .l3-nav-btn[title=Reasoning]');await click('.l3-nav-btn[title=Reasoning]');await ready('.l3-reason-pick');await click('.l3-reason-pick');await ready('.l3-decision-score')
 await wait('getComputedStyle(document.querySelector(".l3-reason-pick.active")).backgroundColor==="rgb(220, 235, 253)"','blue selection settles');await pause(250)
 const colors=await run('(()=>{const bg=s=>getComputedStyle(document.querySelector(s)).backgroundColor;return [bg(".l3-decision-box"),bg(".l3-reason-pick.active"),bg(".l3-decision-score"),bg(".l3-rule-list>div")]})()');assert.deepEqual(colors,['rgb(255, 255, 255)','rgb(220, 235, 253)','rgb(234, 243, 249)','rgb(241, 246, 250)']);await picture('blue-reasoning')
 await openLife()
 await add(21,1,1)
 await add(22,2,1)
 await add(23,3,1)
 await add(14,1,2)
 await add(15,1,3)
 await click('.life-gallery button')
 const draw=async()=>{await ready('.lasso-stage svg');const b=await run('(()=>{const r=document.querySelector(".lasso-stage svg").getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height}})()');const points=[[.5,.12],[.87,.5],[.5,.9],[.13,.5],[.5,.12]];for(let i=0;i<points.length;i++){const [x,y]=points[i];await cdp('Input.dispatchMouseEvent',{type:i?'mouseMoved':'mousePressed',x:b.x+x*b.w,y:b.y+y*b.h,button:i?'none':'left',buttons:1,clickCount:i?0:1})}await cdp('Input.dispatchMouseEvent',{type:'mouseReleased',x:b.x+.5*b.w,y:b.y+.12*b.h,button:'left',buttons:0,clickCount:1});console.log('outline',await run('document.querySelector(".lasso-stage polygon")?.getAttribute("points")'));await click('.life-correct button:last-child');await pause(500);console.log('editor',await run('document.querySelector(".life-view")?.innerText'));await wait('!document.querySelector(".life-view")','manual cutout saved')}
 await run('Array.from(document.querySelectorAll(".life-correct button")).find(b=>b.textContent==="Edit cutout").click()')
 await draw()
 await wait('!!document.querySelector(".life-gallery img:not(.scenery)")','sticker')
 await ready('.life-stack.n3')
 await cdp('Emulation.setDeviceMetricsOverride',{width:1160,height:820,deviceScaleFactor:1,mobile:false})
 await pause(400)
 await picture('life')
 const check=async()=>{
   const img=document.querySelector('.life-gallery img')
   await img.decode()
   const c=document.createElement('canvas');c.width=img.naturalWidth;c.height=img.naturalHeight
   const ctx=c.getContext('2d');ctx.drawImage(img,0,0)
   const data=ctx.getImageData(0,0,c.width,c.height).data
   let clear=0,white=0,red=0
   for(let i=0;i<data.length;i+=4){
     if(data[i+3]===0)clear++
     else if(data[i]>235&&data[i+1]>235&&data[i+2]>235)white++
     else if(data[i]>140&&data[i+1]<100)red++
   }
   return {clear,white,red}
 }
 const mask=await run('('+check.toString()+')()')
 console.log(mask)
 assert.ok(mask.clear>500&&mask.white>500&&mask.red>500)
 await click('.life-gallery button')
 await ready('.life-correct button')
 await run('Array.from(document.querySelectorAll(".life-correct button")).find(b=>b.textContent==="Use full photo").click()')
 await wait('!document.querySelector(".life-view") && !!document.querySelector(".life-gallery img.scenery")','full photo saved')
 await click('.life-gallery button');await ready('.life-view')
 assert.equal(await run('Array.from(document.querySelectorAll(".life-correct button")).some(b=>b.textContent==="Show original")'),false)
 await click('.life-view .lumi-dialog-close')
 await cdp('Page.reload');await openLife()
 await ready('.life-stack.n3')
 await select(23)
 const gridCheck=async()=>{await run('Promise.all(Array.from(document.querySelectorAll(".life-gallery img")).map(i=>i.decode())).then(()=>true)');return run('Array.from(document.querySelectorAll(".life-gallery button")).every(b=>{const r=b.getBoundingClientRect(),i=b.querySelector("img").getBoundingClientRect();return i.left>=r.left-1&&i.right<=r.right+1&&i.top>=r.top-1&&i.bottom<=r.bottom+1})')}
 assert.ok(await gridCheck(),'Every photo fits its own card')
 await cdp('Emulation.setDeviceMetricsOverride',{width:876,height:595,deviceScaleFactor:1,mobile:false});await pause(200);assert.ok(await gridCheck(),'Small photo grid fits')
 await cdp('Emulation.setDeviceMetricsOverride',{width:1160,height:820,deviceScaleFactor:1,mobile:false});await pause(200)
 assert.equal(await run('!!document.querySelector(".life-fan[open]")'),false)
 await click('.life-grid .l3-day-cell.chosen .life-stack img')
 await ready('.life-fan[open]')
 await ready('.life-fan-card.current img')
 await wait('document.querySelector(".life-fan-card.current img").naturalWidth>0','original decoded')
 const geometry=await run('(()=>{const b=document.querySelector(".life-fan-card.current"),i=b.querySelector("img");return {ratio:i.clientWidth/i.clientHeight,source:i.naturalWidth/i.naturalHeight,gapX:b.offsetWidth-i.clientWidth,gapY:b.offsetHeight-i.clientHeight}})()')
 assert.ok(Math.abs(geometry.ratio-geometry.source)<.025,JSON.stringify(geometry))
 assert.ok(geometry.gapX<=10&&geometry.gapY<=10,JSON.stringify(geometry))
 const original=await run('document.querySelector(".life-fan-card.current").getAttribute("aria-label")')
 await click('.life-fan-play');await pause(1650)
 assert.notEqual(await run('document.querySelector(".life-fan-card.current").getAttribute("aria-label")'),original)
 await click('.life-fan-play');await picture('fan')
 await click('.life-fan .lumi-dialog-close')
 await click('.life-gallery button')
 await ready('.life-view[open] img')
 await cdp('Emulation.setDeviceMetricsOverride',{width:876,height:595,deviceScaleFactor:1,mobile:false})
 assert.ok(await run('(()=>{const b=document.querySelector(".life-view-actions button").getBoundingClientRect();return b.top>=0&&b.bottom<=innerHeight})()'))
 await click('.life-view-actions button:first-child')
 await click('.life-view footer button:last-child')
 await wait('document.querySelectorAll(".life-gallery button").length===2','Remove')
 await cdp('Emulation.setDeviceMetricsOverride',{width:876,height:595,deviceScaleFactor:1,mobile:false})
 await pause(300);await picture('small')
 console.log('PASS Life stacks, local cutouts, white edges, reload, review, removal')
}finally{socket?.close();child.kill()}
