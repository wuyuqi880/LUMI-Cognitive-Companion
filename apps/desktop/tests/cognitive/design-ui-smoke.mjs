// The shared design on Windows: each skin keeps to its own colours, very long titles fit, the
// date follows midnight, nothing keeps moving at rest, and reduced motion is respected.
// Runs on an empty profile with synthetic tasks.
import {spawn} from 'node:child_process'
import {mkdir,writeFile} from 'node:fs/promises'
import {join,resolve} from 'node:path'
import assert from 'node:assert/strict'
const cwd=process.cwd(),root=resolve(cwd,'.lumi-test-temp','design-ui-'+Date.now())
await mkdir(root,{recursive:true})
const port=41400+Math.floor(Math.random()*200)
const child=spawn(join(cwd,'node_modules','electron','dist','electron.exe'),['.','--disable-gpu','--disable-renderer-backgrounding','--disable-background-timer-throttling','--remote-debugging-port='+port,'--remote-debugging-address=127.0.0.1','--user-data-dir='+root],{cwd,windowsHide:true,stdio:'ignore',env:{...process.env,LUMI_LOCAL_MODELS_DIR:join(cwd,'.lumi-local-dev')}})
const pause=ms=>new Promise(r=>setTimeout(r,ms));let socket

/** Runs in the page. Lists visible colours that belong to the other skin; pictures and status colours are left out. */
const strangers=skin=>{
  const hue=value=>{
    const m=value?.match(/^rgba?\(([\d.]+), ([\d.]+), ([\d.]+)(?:, ([\d.]+))?\)$/);if(!m||(m[4]!==undefined&&+m[4]<.08))return null
    const [r,g,b]=m.slice(1,4).map(n=>n/255),high=Math.max(r,g,b),low=Math.min(r,g,b),strength=high-low;if(strength<.035)return null
    return {angle:(((high===r?((g-b)/strength)%6:high===g?(b-r)/strength+2:(r-g)/strength+4)*60)+360)%360,strength}
  }
  const own='.l3-priority,.l3-event-chip,.u3-shortcut,.l3-day-mood,.water,.u3-water,.focus .u3-symbol,.lp-focus-wrap,.l3-insight-art,.life-stack,.l3-side-cloud,.daily-charm,.l3-preview,[data-skin],.u3-week i,.lc-water-card,.lh-quick,.lc-mark,.l3-env-status.sim,.task-overdue,.l3-message.user,.l3-voice-error,.lumi-keyboard-preview,.l3-window-small'
  const found=new Set()
  for(const e of document.querySelectorAll('.l3-app,.l3-app *')){
    if(!e.getClientRects().length||e.closest(own)||e.closest('svg:not(.l3-icon)'))continue
    const s=getComputedStyle(e),colours=[['background',s.backgroundColor]]
    if(e.matches('svg.l3-icon,input,select,textarea')||[...e.childNodes].some(n=>n.nodeType===3&&n.data.trim()))colours.push(['text',s.color])
    if(parseFloat(s.borderTopWidth))colours.push(['border',s.borderTopColor])
    for(const part of ['::before','::after']){const p=getComputedStyle(e,part);if(!['none','normal'].includes(p.content)&&p.display!=='none')colours.push([part,p.backgroundColor])}
    for(const [where,value] of colours){const c=hue(value);if(c&&(skin==='stationery'?c.angle>=246&&c.angle<=340&&c.strength>.04:c.angle>=185&&c.angle<=246&&c.strength>.06))found.add((e.className?.baseVal??(e.className||e.localName))+' '+where+' '+value)}
  }
  return [...found].slice(0,8)
}
try {
 let page;for(let i=0;i<100;i++){try{page=(await(await fetch('http://127.0.0.1:'+port+'/json/list')).json()).find(p=>p.type==='page');if(page)break}catch{}await pause(150)}
 assert.ok(page);socket=new WebSocket(page.webSocketDebuggerUrl);await new Promise((r,j)=>{socket.addEventListener('open',r,{once:true});socket.addEventListener('error',j,{once:true})})
 let id=0;const pending=new Map(),errors=[]
 socket.addEventListener('message',e=>{const m=JSON.parse(e.data);if(pending.has(m.id)){pending.get(m.id)(m);pending.delete(m.id)}else if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails.exception?.description??m.params.exceptionDetails.text)})
 const cdp=(method,params={},timeout=15000)=>new Promise((r,j)=>{const n=++id;pending.set(n,m=>m.error?j(new Error(m.error.message)):r(m.result));socket.send(JSON.stringify({id:n,method,params}));setTimeout(()=>{if(pending.delete(n))j(new Error('CDP timeout: '+method))},timeout).unref()})
 const run=async expression=>{const r=await cdp('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});if(r.exceptionDetails)throw new Error(r.exceptionDetails.exception?.description??r.exceptionDetails.text);return r.result.value}
 const wait=async(q,msg)=>{for(let i=0;i<80;i++){if(await run(q))return;await pause(125)}assert.fail(msg)}
 const shot=async name=>{const s=await cdp('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});await writeFile(join(root,name+'.png'),Buffer.from(s.data,'base64'))}
 const rest=()=>run('new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))).then(()=>Promise.all(document.getAnimations().filter(a=>a.effect.getTiming().iterations!==Infinity).map(a=>a.finished.catch(()=>0)))).then(()=>true)')
 const ready=()=>wait('!!document.querySelector(".l3-nav-btn[title=Home]")','Workbench ready'),reload=async()=>{await cdp('Page.reload');await ready();await run('document.fonts.ready.then(()=>true)')}
 const go=async name=>{await run('document.querySelector(".l3-nav-btn[title='+name+']").click()');await rest()}
 const pages=['Home','Calendar','Tasks','Focus','Reasoning','Chat','Characters','Settings']
 await cdp('Runtime.enable');await cdp('Page.enable');await ready()
 await run(`(async()=>{const at=(d,h)=>{const x=new Date();x.setDate(x.getDate()+d);x.setHours(h,0,0,0);return x.toISOString()};localStorage.setItem('lumi-intro-dismissed','1')
  for(const [title,due,importance] of [['Prepare the final presentation, check every slide twice and ask each member of the team to read the notes',at(1,18),5],['準備期末報告的投影片並確認每一位組員都已經看過最新的版本以及附錄裡面的所有參考資料',at(2,10),3],['Unbreakabletitle'.repeat(7),at(3,9),2]]){const p=await window.api.cognitivePreview({title,dueAt:due,importance,workloadHours:2});if(!p.ok)throw Error(JSON.stringify(p));await window.api.cognitiveConfirm(p.previewId,[60])}})()`)

 for(const skin of ['refined','stationery']){
   await run('localStorage.setItem("lumi-ui-skin",'+JSON.stringify(skin)+')');await reload()
   for(const [width,height] of [[1120,760],[876,595]]){
     await cdp('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false})
     for(const name of pages){
       await go(name);const where=skin+' '+width+' '+name
       const wide=await run('(()=>{const m=document.querySelector(".l3-main"),b=m.getBoundingClientRect();return {sideways:m.scrollWidth-m.clientWidth,out:[...m.querySelectorAll("*")].filter(e=>{const r=e.getBoundingClientRect();return r.width&&r.right>b.right+2&&getComputedStyle(e).position!=="absolute"&&!e.closest(".lp-board,.lp-timeline,.l3-week,.lp-focus-wrap")}).slice(0,4).map(e=>e.className||e.localName)}})()')
       assert.ok(wide.sideways<=3&&!wide.out.length,where+' '+JSON.stringify(wide))
       if(width===1120)assert.deepEqual(await run('('+strangers+')('+JSON.stringify(skin)+')'),[],where+' keeps to its own colours')
       assert.equal(await run('document.getAnimations().filter(a=>a.playState==="running").length'),0,where+' comes to rest')
     }
   }
   await go('Tasks');await shot('long-titles-'+skin)
 }

 // Keyboard: the task form takes the focus, keeps it, closes with Escape and gives it back; arrows walk the month.
 const press=async key=>{const code={Tab:9,Enter:13,Escape:27,ArrowUp:38,ArrowRight:39}[key];await cdp('Input.dispatchKeyEvent',{type:'keyDown',key,code:key,windowsVirtualKeyCode:code,...(key==='Enter'?{text:'\r'}:{})});await cdp('Input.dispatchKeyEvent',{type:'keyUp',key,code:key,windowsVirtualKeyCode:code});await pause(40)}
 await cdp('Emulation.setDeviceMetricsOverride',{width:1120,height:760,deviceScaleFactor:1,mobile:false});await go('Tasks')
 await run('[...document.querySelectorAll(".l3-main button")].find(b=>b.textContent.includes("New task")).focus()');await press('Enter');await wait('document.activeElement.matches(".l3-modal input")','The form takes the focus')
 for(let i=0;i<14;i++){await press('Tab');assert.ok(await run('document.activeElement===document.body||!!document.activeElement.closest(".l3-modal")'),'Focus stays in the form')}
 await press('Escape');await wait('!document.querySelector(".l3-modal")','Escape closes the untouched form');assert.ok(await run('document.activeElement.textContent.includes("New task")'),'Focus returns to the button')
 await go('Calendar');const cell='[...document.querySelectorAll(".l3-day-cell")].indexOf(document.activeElement)';await run('document.querySelectorAll(".l3-day-cell")[16].focus()');await press('ArrowRight');assert.equal(await run(cell),17);await press('ArrowUp');assert.equal(await run(cell),10)

 // The date on Home and in the calendar follows midnight while LUMI stays open.
 const {identifier}=await cdp('Page.addScriptToEvaluateOnNewDocument',{source:'(()=>{const Real=Date;let ahead=0;window.__later=ms=>{ahead=ms};window.Date=class extends Real{constructor(...a){if(a.length)super(...a);else super(Real.now()+ahead)}static now(){return Real.now()+ahead}}})()'})
 await cdp('Emulation.setDeviceMetricsOverride',{width:1120,height:760,deviceScaleFactor:1,mobile:false});await reload();await go('Home')
 const label=d=>d.toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric'}),now=new Date(),next=new Date(now.getFullYear(),now.getMonth(),now.getDate()+1,0,1)
 assert.ok((await run('document.querySelector(".l3-focus").textContent')).includes(label(now)))
 await run('window.__later('+(+next-Date.now())+');window.dispatchEvent(new Event("focus"))')
 await wait('document.querySelector(".l3-focus").textContent.includes('+JSON.stringify(label(next))+')','Home shows the new day')
 await cdp('Page.removeScriptToEvaluateOnNewDocument',{identifier})

 // Reduced motion: the desktop pet rests, but still answers typing.
 await cdp('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});await cdp('Emulation.clearDeviceMetricsOverride');await reload();await wait('!!window.KuroWebPet','Pet engine')
 await run('[...document.querySelectorAll(".l3-header-actions button")].find(b=>b.textContent.includes("Desktop pet")).click()');await wait('!!document.querySelector(".l3-pet-options")','Pet ready');await pause(2500)
 const picture=()=>run('(()=>{const c=document.querySelector("#livePetCanvas"),a=c.getContext("2d").getImageData(0,0,c.width,c.height).data;let h=0;for(let i=0;i<a.length;i+=5)h=(h*31+a[i])|0;return h})()')
 const still=await picture();await pause(1200);assert.equal(await picture(),still,'The pet rests')
 await run('window.KuroWebPet.keyDown("KeyF")');await pause(150);assert.notEqual(await picture(),still,'Typing is still answered');await run('window.KuroWebPet.keyUp("KeyF")')
 assert.deepEqual(errors,[])
 console.log('PASS both skins keep their colours, long titles fit, keyboard use, the date follows midnight, pages come to rest, reduced motion. Evidence: '+root)
} finally {try{socket?.close()}catch{}child.kill()}
