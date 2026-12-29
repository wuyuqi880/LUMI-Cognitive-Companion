// Chat with LUMI on the phone and the web: the same engine, bubbles, slip, message bar and Live as on
// Windows. What you write is answered on this device. Only a Live talk goes to the cloud, after a yes.
import {homeSky,SKY_BOX} from '../../../desktop/src/shared/design/home-sky.ts'
import {startOrb} from '../../../desktop/src/shared/design/live-orb.ts'
import {LIVE_LIMIT} from '../../../desktop/src/shared/live-talk.ts'
import {routeLiveTranscript} from '../../../desktop/src/renderer/src/live-transcript.ts'
import {managedChat} from '../../../desktop/src/shared/managed-cloud.ts'
import {publicTextEligible} from '../../../desktop/src/shared/chat-routing.ts'
import {cheer,livingPortrait,setMood} from '../companion.js'
import {canDictate,dictate,dictating,dropDictation,stopDictation} from '../dictation.js'
import {petPlace} from '../float-pet.js'
import {talk} from '../live.js'
import {tombstone} from '../store.js'
import {tasksOf} from '../task-records.mjs'
import {ask,dialogHead,errorText,esc,icon,minutesText,nearDay,openDialog,prettyTime,priorityClass} from '../ui.js'
import {leadLabel} from '../task-dialog.js'

/** What the button says on a phone and on a wide screen; the wide one is also what it asks. */
export const suggestions=[['What is due?','What is due today?'],['Tomorrow','Show my schedule for tomorrow'],['Why this first?','Why is this my priority?']]
export const suggest=()=>'<div class="suggest">'+suggestions.map(([short,ask])=>'<button type="button" data-ask="'+esc(ask)+'"><span class="phone-only">'+esc(short)+'</span><span class="wide-only">'+esc(ask)+'</span></button>').join('')+'</div>'
export const question='<h2 class="lh-ask">What would you like to work on today?</h2>'
export const sky=()=>'<div class="lh-sky" aria-hidden="true">'+homeSky.map(side=>'<svg viewBox="'+SKY_BOX+'">'+side.map(s=>'<path class="'+s.name+'" d="'+s.d+'" transform="'+s.at+'"/>').join('')+'</svg>').join('')+'</div>'
/** A small scalloped mat, the round version of the lace trim, under LUMI's face in the tab bar. */
const lace=(n,r,hole,mid)=>{
  const at=i=>{const a=i*2*Math.PI/n-Math.PI/2;return (30+r*Math.cos(a)).toFixed(2)+' '+(30+r*Math.sin(a)).toFixed(2)},s=(r*Math.sin(Math.PI/n)*1.04).toFixed(2)
  let edge='M'+at(0);for(let i=1;i<=n;i++)edge+='A'+s+' '+s+' 0 0 1 '+at(i)
  let holes='';for(let i=0;i<n;i++){const a=(i+.5)*2*Math.PI/n-Math.PI/2;holes+='<circle cx="'+(30+(r+1.2)*Math.cos(a)).toFixed(2)+'" cy="'+(30+(r+1.2)*Math.sin(a)).toFixed(2)+'" r="'+hole+'"/>'}
  return '<svg class="doily" viewBox="0 0 60 60" aria-hidden="true"><path d="'+edge+'Z"/><g>'+holes+'</g><circle class="mat" cx="30" cy="30" r="'+mid+'"/></svg>'
}
export const doily=lace(14,25.4,1.15,22.6)

// ---- The conversation ---------------------------------------------------------------------
// Messages live as long as this page. The engine is loaded with the first one, or when the page is idle.
let engine,ctx,turns=[],count=0,busy=false,draft='',notice='',cloudApproved=false
const chat=()=>engine??=import('../chat-engine.mjs').then(m=>m.openChat({cloud:(text)=>managedChat(text)})).catch(err=>{engine=undefined;throw err})
export const warmUp=()=>void chat().catch(()=>{})
const add=message=>{turns=[...turns,{id:++count,...message}]}
const written=()=>turns.findLast(m=>m.model!=='gemini-live')

/** Says something to LUMI. `shown` is what your bubble says when a button spoke for you. */
async function say(text,shown=text){
  if(busy||!text||talk.state!=='idle')return
  dropDictation();busy=true;draft=notice='';add({who:'user',text:shown})
  ctx.go('chat');setMood('thinking')
  try{
    if(publicTextEligible(text)&&!cloudApproved)cloudApproved=await ask({title:'Use online AI?',text:'General questions can be sent to Google for an AI answer. Tasks, schedules and private records stay on your device. Do not share personal information.',confirm:'Use online AI'})
    const {reply,changed,removed,focus}=await (await chat()).turn(text,ctx.records(),new Date(),cloudApproved)
    if(reply.cloudNotice)notice=reply.cloudNotice
    let problem=''
    try{await ctx.save([...changed,...removed.map(tombstone)])}catch(err){problem=('That could not be stored on this device, so nothing was changed. '+(err?.message??'')).trim()}
    if(focus!==null&&!problem)await ctx.controlFocus(focus?'start':'reset',focus)
    if(problem)add({who:'lumi',text:problem})
    else{add({who:'lumi',text:reply.summary??reply.text,tasks:reply.tasks,analysis:reply.analysis,pending:reply.pending,ready:reply.confirmable,undo:reply.undoAvailable});if(changed.length||removed.length)cheer()}
  }catch(err){add({who:'lumi',text:'I could not complete that request. '+errorText(err)})}
  finally{busy=false;setMood('idle');ctx.render()}
}
async function newChat(){
  if(busy)return;turns=[];notice='';cloudApproved=false;ctx.render()
  if(engine)(await engine).reset()
}

// ---- What the page shows ------------------------------------------------------------------
const telling=a=>a.intent!=='conversation'&&(a.title||a.reason||a.missing?.length||a.conflicts?.length)
const same=(a,b)=>['title','dueAt','priority','remindMinutes','workloadHours'].every(k=>a[k]===b[k])
/** The answer to “Save task” brings the same analysis once more. It is already on the page, so it is not drawn twice. */
function slipsOf(message){
  const list=(message.analysis??[]).filter(telling),above=turns.slice(0,turns.indexOf(message)).findLast(m=>m.analysis?.some(telling))?.analysis.filter(telling)
  return above?.length===list.length&&list.every((a,i)=>same(a,above[i]))?[]:list
}
const early=n=>n===0?'No reminder':'I will remind you '+(n===-1?'at that time':leadLabel(n)+' before')
function slip(a,actions){
  const when=[a.dueAt&&nearDay(a.dueAt),a.dueAt?.includes('T')&&prettyTime(a.dueAt),a.workloadHours!==undefined&&!a.missing?.length&&'about '+minutesText(a.workloadHours*60)].filter(Boolean).join(' · ')
  const line=(name,text,kind='')=>'<p'+(kind?' class="'+kind+'"':'')+'>'+icon(name,14)+'<span>'+esc(text)+'</span></p>'
  const why=[a.reason,...(a.assumptions??[])].filter(Boolean)
  return '<div class="slip">'+(a.title?'<div><strong>'+esc(a.title)+'</strong>'+(a.priority?'<span class="'+priorityClass(a.priority)+'">'+esc(a.priority)+'</span>':'')+'</div>':'')+
    (when?line('calendar',when):'')+(a.remindMinutes!==undefined?line('bell',early(a.remindMinutes)):'')+(a.missing?.length?line('edit','Still needed: '+a.missing.join(', ')):'')+
    (a.conflicts??[]).map(c=>line('bulb',c.message,'why')).join('')+
    (why.length?'<details data-persist-open><summary>Why this suggestion?</summary><p>'+esc(why.join(' · '))+'</p></details>':'')+actions+'</div>'
}
/** An answer about tasks is a short list. A press opens the task, or its reasoning when the question was why. */
function listOf(tasks){
  if(!tasks?.length)return ''
  const known=new Set(tasksOf(ctx.records()).map(t=>t.id))
  return '<div class="slip tasks">'+tasks.map(t=>'<button type="button" data-'+(t.why?'why':'edit-task')+'="'+esc(t.id)+'"'+(known.has(t.id)?'':' disabled')+'><span><strong>'+esc(t.title)+'</strong><small>'+esc(t.why??nearDay(t.dueAt)+' · '+prettyTime(t.dueAt))+'</small></span>'+(t.priority?'<span class="'+priorityClass(t.priority)+'">'+esc(t.priority)+'</span>':'')+'</button>').join('')+'</div>'
}
const yesOf={create:'Save task',edit:'Save change',delete:'Delete',complete:'Mark done'}
function buttons(message){
  const intent=message.analysis?.find(a=>a.intent!=='conversation')?.intent,yes=intent==='create'&&message.analysis.length>1?'Save tasks':yesOf[intent]??'Yes'
  const key=(kind,command,label,name='')=>'<button type="button" class="'+kind+'" data-command="'+command+'" data-shown="'+label+'">'+(name?icon(name,16,2.6):'')+label+'</button>'
  const keys=message.pending?(message.ready?key('yes','Confirm',yes,'tick'):'')+key('no','Cancel',intent==='create'?'Not now':'Cancel'):message.undo?key('no','Undo','Undo','undo'):''
  return keys&&'<div class="slip-actions">'+keys+'</div>'
}
function bubble(message){
  if(message.who==='user')return '<p class="say me" data-key="say-'+message.id+'">'+esc(message.text)+'</p>'
  const slips=slipsOf(message),actions=!busy&&message===written()?buttons(message):''
  return '<div class="say-group" data-key="say-'+message.id+'"><p class="say">'+esc(message.text)+(message.liveInterrupted?'<small>Interrupted</small>':'')+'</p>'+listOf(message.tasks)+slips.map((a,i)=>slip(a,i===slips.length-1?actions:'')).join('')+(slips.length?'':actions)+'</div>'
}
const feed=()=>'<div class="talk-feed" role="log" aria-label="Your conversation">'+turns.map(bubble).join('')+(busy?'<p class="say thinking" data-key="thinking" role="status" aria-label="LUMI is thinking"><i></i><i></i><i></i></p>':'')+'</div>'

/** Speak or type. The round button is Live while the bar is empty and Send once there are words; in Live the bar shows the talk. */
export function chatField(){
  if(talk.state!=='idle')return callBar()
  const listening=dictating()
  return '<form id="chat-form" class="lv-row">'+(canDictate()?'<button type="button" class="lv-mic" data-speak aria-pressed="'+listening+'" aria-label="'+(listening?'Finish speaking':'Speak instead of typing')+'">'+icon(listening?'stop':'mic',20,1.8)+'</button>':'')+
    '<input name="text" maxlength="2000" autocomplete="off" enterkeyhint="send" aria-label="Message LUMI" placeholder="'+(listening?'Listening…':'Message LUMI…')+'" value="'+esc(draft)+'"><button type="button" class="lv-live" data-call aria-label="Live" title="Live: talk with LUMI in real time">'+icon('live',21,2.2)+'</button><button class="lv-send" aria-label="Send">'+icon('send',18,1.9)+'</button></form>'
}
/** One line under the bar, only when there is something to say. */
export const chatNote=()=>notice?'<p class="lh-note" data-key="note" role="alert">'+esc(notice)+'</p>':''
export function chatPage(){
  // While LUMI walks beside you, there is no second one on the page.
  const live=talk.state!=='idle',rest=!live&&!turns.length&&!busy,portrait=petPlace()==='home'?livingPortrait():''
  return '<section class="talk-page">'+(rest||live?sky():'')+(live?stage():rest?'<div class="talk-rest">'+(portrait&&'<div class="lh-pet">'+portrait+'</div>')+question+suggest()+'</div>':'<button type="button" class="link talk-new" data-new-chat>'+icon('plus',15)+'New chat</button>'+feed())+
    '<div class="talk-dock">'+(live&&portrait?'<div class="lo-pet">'+portrait+'</div>':'')+chatField()+(live?'<p class="lh-note">'+icon('cloud',14)+'Your voice goes to the cloud · 3 minutes at most</p>':chatNote())+'</div></section>'
}

// ---- Live ---------------------------------------------------------------------------------
let activity='Idle',began=0,from=0,cursor={},ticker,awake,orb,stopOrb,seen=0
export const inLive=()=>talk.state!=='idle'
const clock=seconds=>Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0')
const said=()=>talk.state==='connecting'?'Connecting…':activity==='Speaking'?'LUMI is speaking':talk.muted?'You are muted':activity==='Thinking'?'Thinking…':'Listening…'
function callBar(){
  const {muted,state}=talk,time=Math.min(LIVE_LIMIT,Math.floor((Date.now()-began)/1000))
  return '<div class="lv-row calling"><button type="button" class="lv-mute" data-mute aria-pressed="'+muted+'" aria-label="'+(muted?'Unmute':'Mute')+'"'+(state==='connecting'?' disabled':'')+'>'+icon(muted?'mic-off':'mic',20)+'</button><span class="lv-state" role="status">'+said()+'</span>'+(state==='open'?'<span class="lv-time" aria-label="Live for '+clock(time)+' of '+clock(LIVE_LIMIT)+'">'+clock(time)+'</span>':'')+'<button type="button" class="lv-end" data-hang-up aria-label="End Live">'+icon('close',19,2.1)+'</button></div>'
}
/** The ball in the middle, your last words, and LUMI's answer to them. */
function stage(){
  const heard=turns.filter(m=>m.id>from),at=heard.findLastIndex(m=>m.who==='user'),answer=heard.slice(at+1).findLast(m=>m.who==='lumi')
  const words=m=>m?'<span>'+esc(m.text)+'</span>':''
  return '<div class="lo-stage"><canvas class="lo-ball" aria-hidden="true"></canvas><div class="lo-words" aria-live="polite"><p class="lo-you">'+words(heard[at])+'</p><p class="lo-lumi">'+words(answer)+'</p></div></div>'
}
/** Asks before every talk. The talk starts inside the click, because a phone lets no page open sound on its own. */
function askForLive(){
  if(busy)return;dropDictation();notice=''
  const d=openDialog({
    className:'ask',label:'Start live conversation?',
    draw:()=>dialogHead('Start live conversation?','live')+'<div class="dialog-body"><p>Your microphone audio will be sent to Google in real time. Only discuss non-private topics.</p><p class="muted">Use the chat for reminders or personal information. The talk ends after 3 minutes or when you end it.</p></div><footer class="dialog-foot"><button type="button" class="btn" data-close autofocus>Cancel</button><button type="button" class="btn primary" data-start>Start Live</button></footer>',
    onClick:button=>{if('start'in button.dataset){d.finish();from=count;ctx.go('chat');void talk.start()}}
  })
}
async function stayAwake(){
  try{awake=await navigator.wakeLock?.request('screen');if(talk.state==='idle')sleep()}catch{/* The screen may go dark; the talk goes on. */}
}
const sleep=()=>{void awake?.release().catch(()=>{});awake=undefined}

/** The microphone never outlives the page it was opened on. */
export function leaveChat(){dropDictation();talk.stop();notice='';cloudApproved=false}
export function connectChat(context){
  ctx=context
  talk.listen({
    onState(state){
      if(state==='open'){began=Date.now();ticker=setInterval(ctx.render,1000);void stayAwake();if(document.hidden)putAway()}
      if(state==='idle'){clearInterval(ticker);sleep();activity='Idle';setMood('idle')}
      ctx.render()
    },
    onActivity(next){activity=next;setMood(next.toLowerCase());ctx.render()},
    onWords(event){const next=routeLiveTranscript(cursor,event,()=>++count);cursor=next.cursor;turns=next.update(turns);ctx.render()},
    onNotice(text){notice=text;ctx.render()}
  })
  // On a phone LUMI in the background would keep listening unseen, so the talk ends there.
  const putAway=()=>{if(talk.state==='open'&&!ctx.wide()){notice='Live ended when you left LUMI.';talk.stop()}}
  document.addEventListener('visibilitychange',()=>{if(document.hidden)putAway()})
  addEventListener('pagehide',()=>talk.stop())
  followKeyboard()
}
/** A phone's keyboard lies over the page. The message bar stands on top of it, and the tabs make room. */
function followKeyboard(){
  const seen=window.visualViewport,page=document.documentElement;if(!seen)return
  let open=false
  const measure=()=>{
    // Zoomed in with two fingers is not a keyboard, and the browser's own bars are lower than one.
    const covered=seen.scale>1.05?0:page.clientHeight-seen.height-seen.offsetTop,was=open
    open=covered>120;if(!open&&!was)return
    page.classList.toggle('keys-up',open);page.style.setProperty('--keys',(open?Math.round(covered):0)+'px')
    if(open&&!was&&document.querySelector('.talk-feed'))scrollTo(0,1e6)
  }
  for(const type of ['resize','scroll'])seen.addEventListener(type,measure)
}
const calm=matchMedia('(prefers-reduced-motion: reduce)')
/** After every refresh: the ball keeps its canvas, and the newest message is in view. */
export function chatMounted(root){
  const canvas=root.querySelector('canvas.lo-ball')
  if(canvas!==orb){stopOrb?.();orb=canvas;stopOrb=canvas&&startOrb(canvas,document.documentElement.dataset.skin==='refined'?'refined':'stationery',()=>({level:talk.level,thinking:activity==='Thinking'||talk.state==='connecting'}))}
  const latest=root.querySelector('.talk-feed')?count*4+Number(busy)*2+Number(!!chatNote()):0;if(latest===seen)return
  const end={top:1e6,behavior:seen&&!calm.matches?'smooth':'auto'};seen=latest
  if(latest)for(const view of [root.querySelector('.talk-feed'),window])view.scrollTo(end)
}

// ---- Events -------------------------------------------------------------------------------
function speak(){
  if(dictating()){stopDictation();return}
  const listen=()=>{
    const start=draft&&draft.trimEnd()+' '
    dictate({
      onText(text){draft=(start+text).slice(0,2000);const field=document.querySelector('#chat-form [name=text]');if(field)field.value=draft},
      onEnd(problem){notice=problem;setMood('idle');ctx.render()}
    })
    notice='';setMood('listening');ctx.render()
  }
  if(localStorage.getItem('lumi-voice-typing')==='yes'){listen();return}
  const d=openDialog({
    className:'ask',label:'Speak instead of typing?',
    draw:()=>dialogHead('Speak instead of typing?','mic')+'<div class="dialog-body"><p>Your browser writes down what you say, and you can read it before you send it.</p><p class="muted">Some browsers send the sound to their maker for this, for example Google or Apple. LUMI does not keep it. The microphone on your keyboard works too.</p></div><footer class="dialog-foot"><button type="button" class="btn" data-close autofocus>Cancel</button><button type="button" class="btn primary" data-start>Use voice typing</button></footer>',
    onClick:button=>{if('start'in button.dataset){localStorage.setItem('lumi-voice-typing','yes');d.finish();listen()}}
  })
}
export function chatClick(b){
  const d=b.dataset
  if(d.ask)void say(d.ask)
  else if(d.command)void say(d.command,d.shown)
  else if('newChat'in d)void newChat()
  else if('call'in d)askForLive()
  else if('mute'in d){talk.mute();ctx.render()}
  else if('hangUp'in d)talk.stop()
  else if('speak'in d)speak()
  else return false
  return true
}
export function chatInput(target){
  if(target.form?.id!=='chat-form')return false
  draft=target.value;if(notice){notice='';ctx.render()}
  return true
}
export function chatSubmit(form){
  if(form.id!=='chat-form')return false
  const field=form.elements.text,text=field.value.trim()
  if(text&&!busy){field.value='';void say(text)}
  return true
}
