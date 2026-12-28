// Serves the built web app on this computer and drives it like a person would, through the
// browser's own input events. Every run starts with an empty profile and synthetic records.
import {spawn} from 'node:child_process'
import {createReadStream,existsSync,statSync} from 'node:fs'
import {mkdir,writeFile} from 'node:fs/promises'
import http from 'node:http'
import path from 'node:path'
import {fileURLToPath} from 'node:url'

const here=path.dirname(fileURLToPath(import.meta.url)),mobile=path.resolve(here,'../..'),desktop=path.resolve(mobile,'../desktop')
export const pause=ms=>new Promise(ok=>setTimeout(ok,ms))
const types={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json','.webmanifest':'application/manifest+json','.png':'image/png','.svg':'image/svg+xml','.ttf':'font/ttf','.wasm':'application/wasm'}

function serve(root){
  const server=http.createServer((request,answer)=>{
    const name=decodeURIComponent(new URL(request.url,'http://local').pathname),file=path.join(root,name==='/'?'index.html':name)
    if(!file.startsWith(root)||!existsSync(file)||statSync(file).isDirectory()){answer.statusCode=404;answer.end();return}
    answer.setHeader('Content-Type',types[path.extname(file)]??'application/octet-stream');createReadStream(file).pipe(answer)
  })
  return new Promise(ok=>server.listen(0,'127.0.0.1',()=>ok(server)))
}

export async function openLumi(name){
  const dist=process.env.LUMI_DIST??path.join(mobile,'dist'),evidence=path.join(mobile,'.cache',name+'-'+Date.now())
  if(!existsSync(path.join(dist,'index.html')))throw Error('Build the web app first: npm run build')
  await mkdir(evidence,{recursive:true})
  const server=await serve(dist),port=43000+Math.floor(Math.random()*900)
  const child=spawn(path.join(desktop,'node_modules/electron/dist',process.platform==='win32'?'electron.exe':'electron'),
    // Other windows may cover this one and take the focus; the page must not notice.
    [path.join(here,'window.cjs'),'--disable-gpu','--disable-renderer-backgrounding','--disable-background-timer-throttling','--disable-backgrounding-occluded-windows','--disable-features=CalculateNativeWinOcclusion','--force-device-scale-factor=1','--remote-debugging-port='+port,'--remote-debugging-address=127.0.0.1','--user-data-dir='+path.join(evidence,'profile')],
    {windowsHide:true,stdio:'ignore',env:{...process.env,LUMI_WEB_URL:'http://127.0.0.1:'+server.address().port+'/'}})
  let page
  for(let i=0;i<200&&!page;i++){try{page=(await(await fetch('http://127.0.0.1:'+port+'/json/list')).json()).find(p=>p.type==='page'&&p.url.startsWith('http'))}catch{/* Still starting. */}if(!page)await pause(100)}
  if(!page){child.kill();server.close();throw Error('The test browser did not start.')}
  const socket=new WebSocket(page.webSocketDebuggerUrl);await new Promise((ok,no)=>{socket.addEventListener('open',ok,{once:true});socket.addEventListener('error',no,{once:true})})
  let last=0;const waiting=new Map(),errors=[]
  socket.addEventListener('message',event=>{
    const m=JSON.parse(event.data)
    if(waiting.has(m.id)){waiting.get(m.id)(m);waiting.delete(m.id)}
    else if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails.exception?.description??m.params.exceptionDetails.text)
  })
  const cdp=(method,params={})=>new Promise((ok,no)=>{
    const id=++last,timer=setTimeout(()=>{waiting.delete(id);no(Error(method+' timed out'))},20000)
    waiting.set(id,m=>{clearTimeout(timer);if(m.error)no(Error(method+': '+m.error.message));else ok(m.result)});socket.send(JSON.stringify({id,method,params}))
  })
  const run=async expression=>{
    const r=await cdp('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true})
    if(r.exceptionDetails)throw Error((r.exceptionDetails.exception?.description??r.exceptionDetails.text)+'\n  in '+expression.slice(0,160))
    return r.result.value
  }
  const until=async(expression,what=expression)=>{for(let i=0;i<100;i++){if(await run(expression))return;await pause(80)}throw Error('Waited in vain for: '+what)}
  const q=selector=>'document.querySelector('+JSON.stringify(selector)+')'
  const centre=selector=>run('(()=>{const e='+q(selector)+';if(!e)throw Error("missing '+selector.replaceAll('"',"'")+'");const r=e.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2,r.width,r.height]})()')
  const fingers=(type,points)=>cdp('Input.dispatchTouchEvent',{type,touchPoints:points.map((p,i)=>({x:p[0],y:p[1],id:p[2]??i}))})
  const lumi={
    cdp,run,until,centre,fingers,errors,evidence,
    click:selector=>run('(()=>{const e='+q(selector)+';if(!e)throw Error("missing '+selector.replaceAll('"',"'")+'");e.click()})()'),
    text:selector=>run(q(selector)+'?.textContent??""'),
    /** Phone sizes also get touch input, as on a real device. */
    async screen(width,height,touch=width<700||height<500){
      await cdp('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:touch})
      await cdp('Emulation.setTouchEmulationEnabled',{enabled:touch,maxTouchPoints:touch?5:1})
    },
    async reload(){await cdp('Page.reload');await until('!!document.querySelector(".main>.page")','the first page');await run('document.fonts.ready.then(()=>true)')},
    async go(tab){await run('location.hash="#/'+tab+'"');await until('document.querySelector(".main").dataset.key==="main-'+tab+'"');await lumi.rest()},
    /** Waits until entrances have finished, so nothing is measured half-way. */
    rest:()=>run('new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(ok))).then(()=>Promise.all(document.getAnimations().filter(a=>a.effect.getTiming().iterations!==Infinity).map(a=>a.finished.catch(()=>0)))).then(()=>true)'),
    /** Like a person: what is covered or off the screen has to be scrolled into view first. */
    async tap(selector){
      const free='(()=>{const e='+q(selector)+';if(!e)throw Error("missing "+'+JSON.stringify(selector)+');const r=e.getBoundingClientRect(),top=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return e===top||e.contains(top)})()'
      if(!await run(free)){await run(q(selector)+'.scrollIntoView({block:"center"})');await pause(120);if(!await run(free))throw Error(selector+' is covered by something else')}
      await fingers('touchStart',[await centre(selector)]);await pause(30);await fingers('touchEnd',[]);await pause(130)
    },
    async swipe(from,to,steps=8){await fingers('touchStart',[from]);for(let i=1;i<=steps;i++){await fingers('touchMove',[[from[0]+(to[0]-from[0])*i/steps,from[1]+(to[1]-from[1])*i/steps]]);await pause(16)}await fingers('touchEnd',[]);await pause(130)},
    mouse:(type,[x,y],held=type!=='mouseReleased')=>cdp('Input.dispatchMouseEvent',{type,x,y,button:type==='mouseMoved'&&!held?'none':'left',buttons:held?1:0,clickCount:type==='mouseMoved'?0:1}),
    /** Presses at from and carries to every following point; the button stays down until drop(). */
    async carry(from,...points){
      await lumi.mouse('mouseMoved',from,false);await lumi.mouse('mousePressed',from);let last=from
      for(const to of points){for(let i=1;i<=8;i++){await lumi.mouse('mouseMoved',[last[0]+(to[0]-last[0])*i/8,last[1]+(to[1]-last[1])*i/8]);await pause(16)}last=to}
      return {drop:async()=>{await lumi.mouse('mouseReleased',last);await pause(130)}}
    },
    async pinch([x,y],wide){await fingers('touchStart',[[x-25,y,1],[x+25,y,2]]);for(let i=1;i<=8;i++){await fingers('touchMove',[[x-25-wide*i/8,y,1],[x+25+wide*i/8,y,2]]);await pause(16)}await fingers('touchEnd',[]);await pause(300)},
    async press(key,{shift=false,ctrl=false}={}){
      const code=key.length===1?'Key'+key.toUpperCase():key,modifiers=(ctrl?2:0)|(shift?8:0),virtual={Tab:9,Enter:13,Escape:27,' ':32,ArrowLeft:37,ArrowUp:38,ArrowRight:39,ArrowDown:40}[key]??key.toUpperCase().charCodeAt(0),text=key==='Enter'?'\r':key===' '?' ':undefined
      await cdp('Input.dispatchKeyEvent',{type:'keyDown',key,code,modifiers,windowsVirtualKeyCode:virtual,...(text?{text}:{})});await cdp('Input.dispatchKeyEvent',{type:'keyUp',key,code,modifiers,windowsVirtualKeyCode:virtual});await pause(40)
    },
    type:value=>cdp('Input.insertText',{text:value}),
    put:rows=>run('(async()=>{const rows=await '+rows+';await new Promise((ok,no)=>{const open=indexedDB.open("lumi-life-mobile",1);open.onerror=no;open.onsuccess=()=>{const db=open.result,tx=db.transaction("records","readwrite");for(const r of rows)tx.objectStore("records").put(r);tx.oncomplete=()=>{db.close();ok()};tx.onerror=no}});return true})()'),
    get:id=>run('new Promise(ok=>{const open=indexedDB.open("lumi-life-mobile",1);open.onsuccess=()=>{const ask=open.result.transaction("records").objectStore("records").get('+JSON.stringify(id)+');ask.onsuccess=()=>{ok(ask.result??null);open.result.close()}}})'),
    async picture(file){const s=await cdp('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});await writeFile(path.join(evidence,file+'.png'),Buffer.from(s.data,'base64'))},
    close(){try{socket.close()}catch{/* Already gone. */}child.kill();server.close()}
  }
  await cdp('Page.enable');await cdp('Runtime.enable');await cdp('Emulation.setFocusEmulationEnabled',{enabled:true});await until('!!document.querySelector("[data-tab]")','LUMI')
  return lumi
}
