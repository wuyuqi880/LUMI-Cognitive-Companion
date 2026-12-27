import {spawn} from 'node:child_process'
import {mkdir,writeFile} from 'node:fs/promises'
import {join,resolve} from 'node:path'
import assert from 'node:assert/strict'
const cwd=process.cwd(),root=resolve(cwd,'.lumi-test-temp','exchange-ui-'+Date.now())
await mkdir(root,{recursive:true})
const port=39700+Math.floor(Math.random()*200)
const packaged=process.env.LUMI_PACKAGED_EXE
const child=spawn(packaged||join(cwd,'node_modules','electron','dist','electron.exe'),[...(packaged?[]:['.']),'--disable-gpu','--disable-renderer-backgrounding','--disable-background-timer-throttling','--remote-debugging-port='+port,'--remote-debugging-address=127.0.0.1','--user-data-dir='+root],{cwd,windowsHide:true,stdio:'ignore',env:{...process.env,LUMI_LOCAL_MODELS_DIR:join(cwd,'.lumi-local-dev')}})
const pause=ms=>new Promise(r=>setTimeout(r,ms));let socket
try {
 let page;for(let i=0;i<200;i++){try{page=(await(await fetch('http://127.0.0.1:'+port+'/json/list')).json()).find(p=>p.type==='page');if(page)break}catch{}await pause(150)}
 assert.ok(page, 'Electron debug page not ready; child exit code '+child.exitCode);socket=new WebSocket(page.webSocketDebuggerUrl);await new Promise((r,j)=>{socket.addEventListener('open',r,{once:true});socket.addEventListener('error',j,{once:true})})
 let id=0;const pending=new Map()
 socket.addEventListener('message',e=>{const m=JSON.parse(e.data);if(pending.has(m.id)){pending.get(m.id)(m);pending.delete(m.id)}})
 const cdp=(method,params={},timeout=10000)=>new Promise((r,j)=>{const n=++id;pending.set(n,m=>m.error?j(new Error(m.error.message)):r(m.result));socket.send(JSON.stringify({id:n,method,params}));setTimeout(()=>{if(pending.delete(n))j(new Error('CDP timeout: '+method))},timeout).unref()})
 const run=async expression=>{const r=await cdp('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});if(r.exceptionDetails)throw new Error(r.exceptionDetails.exception?.description??r.exceptionDetails.text);return r.result.value}
 const wait=async(q,msg)=>{for(let i=0;i<80;i++){if(await run(q))return;await pause(125)}assert.fail(msg)}
 const click=selector=>run('document.querySelector('+JSON.stringify(selector)+').click()')
 const label=txt=>run('Array.from(document.querySelectorAll("button")).find(b=>b.textContent.trim()==='+JSON.stringify(txt)+').click()')
 const shot=async name=>{const s=await cdp('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});await writeFile(join(root,name+'.png'),Buffer.from(s.data,'base64'))}
 await wait('!!document.querySelector(".l3-nav-btn[title=Calendar]")','Home')
 const day=await run('new Date().toLocaleDateString("en-CA")')
 const previous=String(Number(day.slice(0,4))-1)+day.slice(4)
 const fixture={day,title:'A letter for today',book:'Fixture notebook',mood:'Happy',body:'Long letter '.repeat(180),layout:{orientation:'landscape',style:'lace',ruled:true,photos:{},texts:[{id:'title',kind:'title',text:'A letter for today',x:.06,y:.07,w:.88,h:.12},{id:'body',kind:'body',text:'Long letter '.repeat(180),x:.06,y:.23,w:.45,h:.12}]}}
 await run('window.api.journalSave('+JSON.stringify(fixture)+')')
 await run('window.api.journalSave('+JSON.stringify({...fixture,day:previous,body:'Earlier memory',layout:{...fixture.layout,orientation:'portrait',texts:[{id:'body',kind:'body',text:'Earlier memory',x:.08,y:.13,w:.8,h:.3}]}})+')')
 await run('(async()=>{const c=document.createElement("canvas");c.width=350;c.height=200;const x=c.getContext("2d");x.fillStyle="#9fc5e8";x.fillRect(0,0,350,200);x.fillStyle="#fefefe";x.fillRect(20,20,150,80);const picture=c.toDataURL("image/webp");await window.api.lifeAdd({day:'+JSON.stringify(day)+',kind:"scenery",caption:"Fixture",picture,thumb:picture,original:c.toDataURL("image/png")})})()')
 await click('.l3-nav-btn[title=Calendar]');await click('.l3-segments button:last-child');await wait('!!document.querySelector(".letter-exchange")','Life export controls')
 await run('(()=>{window.__downloads=[];const orig=URL.createObjectURL.bind(URL);URL.createObjectURL=b=>{window.__downloads.push(b);return orig(b)};const click=HTMLAnchorElement.prototype.click;HTMLAnchorElement.prototype.click=function(){if(this.href.startsWith("blob:")){window.__file=this.download;return}return click.call(this)}})()')
 await click('.letter-exchange summary');
 await cdp('Emulation.setDeviceMetricsOverride',{width:876,height:595,deviceScaleFactor:1,mobile:false});await pause(300)
 await shot('letter-compact');const geom=await run('(()=>{const el=document.querySelector(".letter-exchange"),r=el.getBoundingClientRect();return {scroll:el.scrollWidth,client:el.clientWidth,right:r.right,viewport:innerWidth,controls:[...el.querySelectorAll("input,select,button")].map(x=>({type:x.type,right:x.getBoundingClientRect().right,width:x.getBoundingClientRect().width}))}})()');assert.ok(geom.scroll<=geom.client+3&&geom.right<=geom.viewport&&geom.controls.every(x=>x.right<=geom.right+3),JSON.stringify(geom));await cdp('Emulation.clearDeviceMetricsOverride');await pause(200)
 await label('Export locally');await wait('window.__downloads.length===1','PDF created')
 const payload=await run('(async()=>{const blob=window.__downloads[0];const u=new Uint8Array(await blob.arrayBuffer());let s="";for(let i=0;i<u.length;i+=8192)s+=String.fromCharCode(...u.slice(i,i+8192));return {name:window.__file,type:blob.type,base64:btoa(s)}})()')
 const pdf=Buffer.from(payload.base64,'base64');assert.equal(payload.type,'application/pdf');assert.ok(pdf.toString('latin1').startsWith('%PDF-1.4'));assert.ok(Number(/\/Count (\d+)/.exec(pdf.toString('latin1'))[1])>1);await writeFile(join(root,'landscape.pdf'),pdf)
 await run('const sel=document.querySelector(".letter-exchange select");sel.value="originals";sel.dispatchEvent(new Event("change",{bubbles:true}))')
 await label('Export locally');await wait('window.__downloads.length===2','Original photo archive')
 const archive=await run('(async()=>{const b=window.__downloads[1];const u=new Uint8Array(await b.arrayBuffer());return btoa(String.fromCharCode(...u))})()')
 const zip=Buffer.from(archive,'base64');assert.equal(zip.readUInt32LE(0),0x04034b50);const nameLen=zip.readUInt16LE(26);const name=zip.subarray(30,30+nameLen).toString();assert.ok(name.endsWith('.png'));const raw=zip.subarray(30+nameLen,30+nameLen+zip.readUInt32LE(18));const expected=await run('window.api.lifeList('+JSON.stringify(day)+','+JSON.stringify(day)+').then(a=>window.api.lifeOriginal(a[0].id))');assert.deepEqual(raw,Buffer.from(expected.split(',')[1],'base64'));await writeFile(join(root,'originals.zip'),zip)
 await label('On this day');await wait('document.querySelector(".exchange-memories button")?.textContent.includes('+JSON.stringify(previous.slice(0,4))+')','Earlier memory');await click('.exchange-memories button');await wait('document.querySelector(".letter-exchange input[type=date]")?.value==='+JSON.stringify(previous),'Earlier date')
 await run('document.querySelector(".letter-exchange details").open=true;{const sel=document.querySelector(".letter-exchange select");sel.value="png";sel.dispatchEvent(new Event("change",{bubbles:true}))}')
 await label('Export locally');await wait('window.__downloads.length===3','PNG created')
 const png=await run('(async()=>{const b=window.__downloads[2];const u=new Uint8Array(await b.arrayBuffer());let s="";for(let i=0;i<u.length;i+=8192)s+=String.fromCharCode(...u.slice(i,i+8192));return btoa(s)})()');const img=Buffer.from(png,'base64');assert.equal(img.readUInt32BE(16),1800);assert.equal(img.readUInt32BE(20),2400);await writeFile(join(root,'portrait.png'),img)
 await click('.l3-segments button:nth-last-child(2)');await wait('!!document.querySelector(".calendar-exchange")','Timeline import');await label('Calendar import / export')
 const ics='BEGIN:VCALENDAR\r\nVERSION:2.0\r\nBEGIN:VEVENT\r\nUID:fixture-event\r\nDTSTART;VALUE=DATE:'+previous.replaceAll('-','')+'\r\nSUMMARY:Imported holiday\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n'
 const upload='(()=>{const dt=new DataTransfer();dt.items.add(new File(['+JSON.stringify(ics)+'],"fixture.ics",{type:"text/calendar"}));const input=document.querySelector(".calendar-exchange input[type=file]");input.files=dt.files;input.dispatchEvent(new Event("change",{bubbles:true}))})()'
 await run(upload);await wait('document.querySelector(".exchange-preview")?.innerText.includes("1 new")','Preview ready')
 assert.equal(await run('window.api.activityList().then(a=>a.filter(x=>x.title==="Imported holiday").length)'),0)
 await shot('calendar-preview');await label('Confirm import');await wait('document.querySelector(".lp-time-events")?.textContent.includes("Imported holiday")','Timeline updated')
 await run(upload);await wait('document.querySelector(".exchange-preview")?.innerText.includes("0 new")','No duplicate')
 assert.equal(await run('window.api.activityList().then(a=>a.filter(x=>x.title==="Imported holiday").length)'),1)
 await label('Export activities (.ics)');await wait('window.__downloads.length===4','Calendar export')
 assert.ok(await run('window.__downloads[3].text().then(s=>s.includes("DTSTART;VALUE=DATE:")&&s.includes("Imported holiday"))'))
 console.log('PASS B7 portrait PNG, landscape multi-page PDF, On this day, byte-identical original ZIP; B8 preview, confirm, timeline, duplicate and ICS export. Evidence:',root)
}finally{socket?.close();child.kill()}
