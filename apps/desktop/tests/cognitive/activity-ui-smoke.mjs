import {spawn} from 'node:child_process'
import {mkdir,writeFile} from 'node:fs/promises'
import {join,resolve} from 'node:path'
import assert from 'node:assert/strict'
const cwd=process.cwd(),root=resolve(cwd,'.lumi-test-temp','activity-ui-'+Date.now())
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
 const timeline=async()=>{await ready('.l3-nav-btn[title=Calendar]');await click('.l3-nav-btn[title=Calendar]');await click('.l3-segments button:nth-last-child(2)');await ready('.lc-amounts button:enabled')}
 await timeline()
 await click('.lc-water-card .l3-card-heading button')
 const fill=async(selector,text)=>{
   await run('document.querySelector('+JSON.stringify(selector)+').select()')
   await cdp('Input.insertText',{text})
 }
 await fill('[aria-label="Daily goal in mL"]','2200')
 await click('.lc-water-card form button')
 await wait('document.querySelector(".lc-water").innerText.includes("2200")','target')
 await click('.lc-amounts button:last-child')
 await ready('.lc-water .lc-link:enabled')
 await click('.lc-water-card summary')
 await fill('[aria-label="Water in mL"]','320')
 await click('.lc-water-card details button')
 await wait('document.querySelector(".lc-water b").textContent==="820 mL"','water')
 await click('.lp-timeline header:nth-of-type(2) button')
 await fill('.lp-timeline input','Morning walk')
 await click('.lp-timeline form button')
 await ready('article.activity')
 await cdp('Emulation.setDeviceMetricsOverride',{width:1160,height:780,deviceScaleFactor:1,mobile:false})
 await pause(800)
 assert.ok(await run('(()=>{const b=document.querySelector(".u3-week button[aria-pressed=true]"),s=getComputedStyle(b);return s.backgroundColor!=="rgba(0, 0, 0, 0)"&&s.backgroundColor!==s.color})()'))
 await picture('day')
 await click('.u3-week button[aria-pressed=false]')
 await click('.u3-stats button:nth-child(2)')
 await wait('document.querySelector(".u3-stats").innerText.includes("820 mL")','week total')
 await click('.l3-cal-foot .quiet');await wait('document.querySelector(".lc-water b").textContent==="820 mL"','back to today')
 await click('.lc-water .lc-link')
 await wait('document.querySelector(".lc-water b").textContent==="500 mL"','undo')
 await cdp('Page.reload')
 await timeline()
 await ready('article.activity')
 await cdp('Emulation.setDeviceMetricsOverride',{width:876,height:595,deviceScaleFactor:1,mobile:false})
 await pause(400)
 await picture('small')
 assert.equal(await run('document.querySelector(".lc-water b").textContent'),'500 mL')
 await click('article.activity button')
 await wait('!document.querySelector("article.activity")','remove activity')
 console.log('PASS activity timeline, weekly stats, goal, undo, reload')
}finally{socket?.close();child.kill()}
