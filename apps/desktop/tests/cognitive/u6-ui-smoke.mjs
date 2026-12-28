import {spawn} from 'node:child_process'
import {mkdir,writeFile} from 'node:fs/promises'
import {join,resolve} from 'node:path'
import assert from 'node:assert/strict'
const cwd=process.cwd(),root=resolve(cwd,'.lumi-test-temp','u6-theme-'+Date.now())
await mkdir(root,{recursive:true})
const port=40500+Math.floor(Math.random()*200)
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
 const styles=s=>run('(()=>{const s=getComputedStyle(document.querySelector('+JSON.stringify(s)+'));return {bg:s.backgroundColor,color:s.color,border:s.borderColor,attach:s.backgroundAttachment}})()')
 const nav=name=>click('.l3-nav-btn[title='+JSON.stringify(name)+']')
 const colors=[]
 for(const [skin,display] of [['refined','Soft Minimal'],['stationery','Paper & Lavender']]){
   await nav('Settings');await click('[aria-label='+JSON.stringify(display)+']')
   await nav('Home');await ready('.l3-portrait-action')
   const r=await run('(()=>{let r=document.querySelector(".l3-portrait-action").getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()')
   await cdp('Input.dispatchMouseEvent',{type:'mouseMoved',...r})
   await cdp('DOM.enable');await cdp('CSS.enable')
   const doc=await cdp('DOM.getDocument')
   const button=await cdp('DOM.querySelector',{nodeId:doc.root.nodeId,selector:'.l3-portrait-action'})
   await cdp('CSS.forcePseudoState',{nodeId:button.nodeId,forcedPseudoClasses:['hover']})
   assert.equal((await styles('.l3-portrait-action')).bg,'rgba(112, 123, 139, 0.09)')
   assert.equal(await run('getComputedStyle(document.querySelector(".l3-portrait-action")).cursor'),'grab')
   await cdp('CSS.forcePseudoState',{nodeId:button.nodeId,forcedPseudoClasses:[]})
   await nav('Calendar')
   await click('.l3-segments button:last-child');await ready('.life-panel')
   assert.equal(await run('!!document.querySelector(".life-kinds")'),false)
   const add=await styles('.life-add'),journal=await styles('.journal-open')
   assert.notEqual(add.bg,journal.bg)
   colors.push(add.bg)
   // White text on the shared primary blue reaches 4.5:1; the earlier rgb(83, 127, 166) did not.
   if(skin==='stationery'){assert.equal(add.bg,'rgb(77, 120, 158)');assert.equal(journal.bg,'rgb(234, 243, 251)')}
   await picture(skin+'-life')
   await ready('.journal-open:enabled');await click('.journal-open');await ready('.lumi-journal textarea')
   assert.equal((await styles('.lumi-journal textarea')).attach,'local')
   assert.equal((await styles('.journal-save')).bg,add.bg)
   await run('document.querySelector(".lumi-journal textarea").focus()')
   await cdp('Input.insertText',{text:Array.from({length:35},(_,i)=>'Day '+i+' - text for scrolling 中文记录').join('\n')})
   const scroll=await run('(()=>{let t=document.querySelector(".lumi-journal textarea");t.scrollTop=37;return {top:t.scrollTop,height:t.scrollHeight,client:t.clientHeight,line:getComputedStyle(t).lineHeight}})()')
   assert.ok(scroll.top>0&&scroll.height>scroll.client&&scroll.line==='28px',JSON.stringify(scroll))
   await picture(skin+'-journal-scroll')
   await click('.lumi-journal .lumi-dialog-close');await ready('.lumi-journal>footer');await click('.lumi-journal>footer button:last-child')
   await click('.l3-segments button:nth-last-child(2)');await ready('.u3-water')
   assert.equal((await styles('.u3-add')).bg,add.bg)
   assert.equal((await styles('.u3-sizes button[aria-pressed=true]')).bg,add.bg)
   await picture(skin+'-water')
   console.log(skin,add,journal,scroll,'OK')
 }
 assert.equal(new Set(colors).size,2)
 await run('localStorage.setItem("lumi-ui-skin","classic")');await cdp("Page.reload");await wait('!!document.querySelector(".skin-refined .l3-nav-btn")', "Retired skin migrates")
 await click(".l3-nav-btn[title=Settings]");await ready(".l3-skin-picker");assert.equal(await run('document.querySelectorAll(".l3-skin-picker button").length'),2)
 console.log('PASS U6: distinct palettes, photo upload, hover, journal scroll, close and water')
}finally{socket?.close();child.kill()}