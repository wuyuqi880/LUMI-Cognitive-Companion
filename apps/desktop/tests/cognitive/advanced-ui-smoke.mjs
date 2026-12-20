import {spawn} from 'node:child_process'
import {mkdir,readFile,writeFile,rm} from 'node:fs/promises'
import {join,resolve} from 'node:path'
import assert from 'node:assert/strict'
const cwd=process.cwd()
const root=resolve(cwd,'.lumi-test-temp','advanced-ui-'+Date.now())
await mkdir(root,{recursive:true})
const port=36500+Math.floor(Math.random()*1000)
const exe=join(cwd,'node_modules','electron','dist','electron.exe')
const child=spawn(exe,['.','--remote-debugging-port='+port,'--remote-debugging-address=127.0.0.1','--user-data-dir='+root],{cwd,windowsHide:true,stdio:'ignore',env:{...process.env,LUMI_LOCAL_MODELS_DIR:join(cwd,'.lumi-local-dev')}})
let socket
const pause=ms=>new Promise(r=>setTimeout(r,ms))
try{
  let page
  for(let i=0;i<80;i++){try{const pages=await (await fetch('http://127.0.0.1:'+port+'/json/list')).json();page=pages.find(p=>p.type==='page');if(page)break}catch{}await pause(250)}
  assert.ok(page,'Electron renderer launched')
  socket=new WebSocket(page.webSocketDebuggerUrl)
  await new Promise((res,rej)=>{socket.addEventListener('open',res,{once:true});socket.addEventListener('error',rej,{once:true})})
  let id=0;const pending=new Map()
  socket.addEventListener('message',e=>{const m=JSON.parse(e.data);if(m.id&&pending.has(m.id)){pending.get(m.id)(m);pending.delete(m.id)}})
  const cdp=(method,params={})=>new Promise((res,rej)=>{const n=++id;pending.set(n,m=>m.error?rej(new Error(m.error.message)):res(m.result));socket.send(JSON.stringify({id:n,method,params}));setTimeout(()=>{if(pending.delete(n))rej(new Error('CDP timeout: '+method))},30000).unref()})
  const run=async expression=>{const r=await cdp('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});if(r.exceptionDetails)throw new Error(r.exceptionDetails.exception?.description??r.exceptionDetails.text);return r.result.value}
  for(let i=0;i<50;i++){if(await run('!!window.api && !!document.querySelector("button")'))break;await pause(200)}
  assert.ok(await run('!!window.api.aiStatus'))
  // Verify the isolated Electron profile BEFORE touching the fake vault.
  const initial=await run('window.api.aiStatus()');assert.equal(initial.hasKey,false);assert.equal(initial.memories.length,0)
  // Check that the isolated database exists in the test path (never touch a real-user profile).
  await readFile(join(root,'lumi-tasks.sqlite'))
  assert.ok(await run('Array.from(document.querySelectorAll("button")).some(b=>b.textContent.trim()==="Style")'))
  await run('Array.from(document.querySelectorAll("button")).find(b=>b.textContent.trim()==="Style").click()')
  await pause(300)
  assert.ok(await run('document.body.innerText.includes("AI & Privacy") && document.body.innerText.includes("Gemini connection")'))
  const image=await cdp('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});await writeFile(join(root,'settings.png'),Buffer.from(image.data,'base64'))
  await run("window.api.aiSaveSettings({...("+JSON.stringify(initial.settings)+"),mode:'offline'})")
  const fake='fictional-test-key-only-00000000'
  await run('window.api.aiSetKey('+JSON.stringify(fake)+')')
  const text=await readFile(join(root,'lumi-ai-v1.json'),'utf8');assert.ok(!text.includes(fake));assert.ok(JSON.parse(text).encrypted)
  await run('window.api.aiAddMemory("Fictional preference: study in short sessions")')
  assert.ok(!(await readFile(join(root,'lumi-ai-v1.json'),'utf8')).includes('Fictional preference'))
  assert.ok(await run('window.api.aiTest().then(()=>false,()=>true)'))
  assert.ok(await run('window.api.aiPublicSession(true).then(()=>false,()=>true)'))
  await run("window.api.aiSaveSettings({...("+JSON.stringify(initial.settings)+"),mode:'hybrid'})")
  assert.equal((await run('window.api.aiPublicSession(true)')).publicSession,true)
  await run('window.api.aiPublicSession(false)')
  assert.equal((await run('window.api.aiStatus()')).publicSession,false)
  await run("window.api.aiSaveSettings({...("+JSON.stringify(initial.settings)+"),mode:'offline'})")
  const v1=await run('window.api.aiPreviewLocal('+JSON.stringify({...{mode:'offline',voiceStyle:'playful',localVoice:1,speed:1}})+').then(b=>b?.length??0)')
  const v2=await run('window.api.aiPreviewLocal('+JSON.stringify({...{mode:'offline',voiceStyle:'calm',localVoice:2,speed:1.2}})+').then(b=>b?.length??0)')
  assert.ok(v1>44&&v2>44&&v1!==v2,'local voice preview uses actual selected voice/pace')
  const speech=await run('window.api.synthesizeLocalVoice("A fictional local voice test.").then(b=>b?.length??0)')
  assert.ok(speech>44,'local Kokoro IPC')
  // Exercise the exact browser media path, not only the synthesis IPC.
  const playback=await run(`(async()=>{
    const bytes=await window.api.synthesizeLocalVoice('Hello there. This is a local playback regression test.')
    const url=URL.createObjectURL(new Blob([new Uint8Array(bytes)],{type:'audio/wav'}))
    const audio=new Audio(url);audio.muted=true
    try{await audio.play();await new Promise(r=>setTimeout(r,300));return {time:audio.currentTime,ready:audio.readyState,error:audio.error?.code??null}}
    finally{audio.pause();URL.revokeObjectURL(url)}
  })()`)
  assert.ok(playback.time>0&&playback.ready>=2&&playback.error===null,'Chromium actually decoded and played the local WAV')
  const result=await run('window.api.chatTurn("Remind me to review example notes tomorrow at 5 PM","voice",true)')
  assert.equal(result.confirmable,true);assert.equal((await run('window.api.cognitiveListTasks()')).length,0)
  await run('window.api.chatTurn("Confirm","voice",false)')
  assert.equal((await run('window.api.cognitiveListTasks()')).length,1)
  await run('window.api.aiClearMemory()');await run('window.api.aiClearKey()')
  await run('window.api.aiResetChat()')
  await run('Array.from(document.querySelectorAll("button")).find(b=>b.textContent.trim()==="Chat").click()')
  await pause(300)
  // Smart Mode uses one selector and only prompts for eligible public text.
  await run('window.api.aiSetKey("fictional-smart-mode-test-key-000000")')
  const modeSelect='select[aria-label="Chat mode"]'
  const choose=async value=>{await run('(()=>{const s=document.querySelector('+JSON.stringify(modeSelect)+');s.value='+JSON.stringify(value)+';s.dispatchEvent(new Event("change",{bubbles:true}));return true})()');await pause(350)}
  const send=async value=>{await run('(()=>{const i=document.querySelector('+JSON.stringify('input[aria-label="Message LUMI"]')+');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set.call(i,'+JSON.stringify(value)+');i.dispatchEvent(new Event("input",{bubbles:true}));return true})()');await pause(100);await run('document.querySelector(".l3-chat-form").requestSubmit()');await pause(250)}
  assert.ok(await run('document.querySelectorAll(".l3-chat-routing select").length===1'))
  await choose('offline')
  await choose('hybrid')
  assert.equal((await run('window.api.aiStatus()')).settings.mode,'hybrid')
  assert.equal((await run('window.api.aiStatus()')).publicSession,false)
  await send('Hello.')
  assert.ok(await run('document.querySelector("dialog[open]")?.innerText.includes("Enable Smart Mode cloud chat?")'))
  assert.equal((await run('window.api.aiStatus()')).publicSession,false)
  await run('document.querySelector("dialog[open] button").click()')
  await pause(500)
  assert.equal((await run('window.api.aiStatus()')).settings.mode,'offline')
  assert.equal((await run('window.api.aiStatus()')).publicSession,false)
  assert.ok(await run('document.querySelector(".l3-chat-feed").textContent.includes("Hello.")'))
  assert.ok(await run('document.querySelector(".l3-live-quick-button").disabled'))
  await choose('hybrid')
  assert.ok(await run('!document.querySelector(".l3-live-quick-button").disabled'))
  await send('Remind me to read a fictional chapter tomorrow at 6 PM')
  await pause(400)
  assert.ok(await run('!document.querySelector("dialog[open]") && document.querySelector(".l3-chat-feed").textContent.includes("Task analysis")'))
  assert.equal((await run('window.api.cognitiveListTasks()')).length,1)
  await run('Array.from(document.querySelectorAll(".l3-chat-actions button")).find(b=>b.textContent==="Cancel").click()')
  await pause(300)
  await run('document.querySelector(".l3-live-quick-button").click()')
  assert.ok(await run('document.querySelector("dialog[open]")?.innerText.includes("microphone audio")'))
  await run('document.querySelector("dialog[open] button").click()')
  // Use synthetic renderer events only; never open a mic or make a new cloud call.
  assert.ok(await run(`(()=>{const el=document.querySelector('.l3-live-quick');const key=Object.keys(el).find(k=>k.startsWith('__reactFiber'));let f=el[key];while(f&&!f.memoizedProps?.onTranscript)f=f.return;if(!f)return false;const cb=f.memoizedProps.onTranscript;cb({type:'ready'});cb({type:'transcript',role:'user',text:'Synthetic live '});cb({type:'transcript',role:'user',text:'question'});cb({type:'transcript',role:'assistant',text:'Synthetic live reply'});cb({type:'turn-complete'});cb({type:'closed'});return true})()`))
  await pause(200)
  assert.ok(await run('document.querySelector(".l3-chat-feed").textContent.includes("Synthetic live question") && document.querySelector(".l3-chat-feed").textContent.includes("Synthetic live reply") && !document.querySelector(".l3-live-transcript") && !document.querySelector(".l3-chat-feed .l3-model-label")'))
  await choose('offline')
  assert.equal((await run('window.api.aiStatus()')).settings.mode,'offline')
  assert.equal((await run('window.api.aiStatus()')).publicSession,false)
  assert.ok(await run('document.querySelector(".l3-live-quick-button").disabled && document.querySelector(".l3-chat-feed").textContent.includes("Synthetic live reply")'))
  await choose('hybrid')
  assert.equal((await run('window.api.aiStatus()')).settings.mode,'hybrid')
  assert.ok(await run('!document.querySelector(".l3-live-quick-button").disabled'))
  const small=await cdp('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});await writeFile(join(root,'smart-chat.png'),Buffer.from(small.data,'base64'))
  await cdp('Emulation.setDeviceMetricsOverride',{width:876,height:595,deviceScaleFactor:1,mobile:false})
  await pause(250)
  assert.ok(await run('(()=>{const f=document.querySelector(".l3-chat-form").getBoundingClientRect(),h=document.querySelector(".l3-chat-routing").getBoundingClientRect(),v=document.querySelector(".l3-chat-feed").getBoundingClientRect(),l=document.querySelector(".l3-live-quick-button").getBoundingClientRect();return f.bottom<=innerHeight&&h.right<=innerWidth&&v.height>30&&l.right<=innerWidth})()'))
  const compact=await cdp('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});await writeFile(join(root,'smart-chat-small.png'),Buffer.from(compact.data,'base64'))
  await cdp('Emulation.clearDeviceMetricsOverride')
  await run('window.api.aiClearKey()')
  console.log('Smart Mode, local task routing, first-use consent, independent Live, timeline, no provider labels and small layout passed.')
  const shot=await cdp('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});await writeFile(join(root,'chat.png'),Buffer.from(shot.data,'base64'))
  console.log('UI smoke passed: isolated profile; settings; encrypted key & memory; offline block; local TTS; voice draft & confirm; chat controls.')
  console.log('Screenshots:',root)
}finally{socket?.close();child.kill()}
