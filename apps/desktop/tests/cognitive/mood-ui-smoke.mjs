import {spawn} from 'node:child_process'
import {mkdir,writeFile} from 'node:fs/promises'
import {join,resolve} from 'node:path'
import assert from 'node:assert/strict'
const cwd=process.cwd(),root=resolve(cwd,'.lumi-test-temp','mood-ui-'+Date.now())
await mkdir(root,{recursive:true})
const port=40700+Math.floor(Math.random()*200)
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
 await ready('.l3-nav-btn[title=Calendar]')
 const nav=name=>click('.l3-nav-btn[title='+JSON.stringify(name)+']')
 const insert=async(s,value)=>{await run('document.querySelector('+JSON.stringify(s)+').focus()');await cdp('Input.insertText',{text:value})}
 await nav('Settings');await click('[aria-label="Paper & Lavender"]')
 await nav('Calendar');await click('.l3-segments button:last-child');await ready('.journal-open:enabled')
 await click('.journal-open');await ready('.journal-mood-trigger')
 await click('.journal-mood-trigger');await ready('.journal-mood-options')
 await picture('mood-presets')
 await click('.journal-mood-options button[aria-label=Happy]')
 assert.ok(await run('document.querySelector(".journal-save").disabled===false'))
 const life=async()=>{await nav('Life');await ready('.journal-open:enabled')}
 await click('.journal-save');await ready('.journal-saved-toast');await life();await ready('.has-mood')
 await click('.journal-open');await ready('.journal-mood-trigger');await click('.journal-mood-trigger')
 await run('Array.from(document.querySelectorAll(".journal-mood-actions button")).find(b=>b.textContent.includes("Custom")).click()')
 await ready('.journal-custom-mood')
 await run('document.querySelectorAll(".journal-custom-mood input")[0].select()')
 await insert('[aria-label="Custom mood name"]','Peaceful')
 await run('document.querySelectorAll(".journal-custom-mood input")[1].select()')
 await insert('[aria-label="Custom emoji"]','\u{1F338}')
 await picture('custom-mood')
 await click('.journal-custom-mood .journal-save')
 await click('.journal-actions .journal-save');await wait('document.querySelector(".journal-actions [role=status]").textContent===""','custom mood saved');await life()
 await wait('document.querySelector(".l3-day-mood")?.textContent==="\u{1F338}"','calendar emotional icon saved')
 await picture('life-mood')
 await click('.l3-segments button:first-child')
 await wait('document.querySelector(".l3-day-mood")?.textContent==="\u{1F338}"','month mood')
 await cdp('Page.reload');await ready('.l3-nav-btn[title=Calendar]')
 await nav('Calendar');await click('.l3-segments button:last-child')
 await wait('document.querySelector(".l3-day-mood")?.textContent==="\u{1F338}"','persisted custom mood')
 await click('.journal-open');await ready('.journal-mood-trigger')
 assert.ok(await run('document.querySelector(".journal-mood-trigger").textContent.includes("Peaceful")'))
 await click('.journal-mood-trigger');await ready('.journal-mood-options')
 assert.ok(await run('!!document.querySelector(".journal-mood-options button[aria-label=Peaceful]")'))
 console.log('PASS journal mood-only entry, custom emoji, reuse, calendar and persistence')
}finally{socket?.close();child.kill()}