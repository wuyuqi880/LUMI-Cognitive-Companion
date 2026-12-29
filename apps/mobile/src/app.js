// LUMI for the web: one app that lays itself out for a phone, a tablet or a desktop window.
import {walkDays} from '../../desktop/src/shared/design/walk-days.ts'
import './style.css'
import {all,putMany,localDay,make,tombstone} from './store.js'
import {activityRecord,focusRemaining,readFocus,stepFocus,tasksOf} from './task-records.mjs'
import {drawPortraits,livingPortrait,setMood} from './companion.js'
import {dailyMobileChange,dailyMobileClick,dailyMobileGenerate,showTool} from './daily-tools.js'
import {exchangeClick,exchangeSubmit} from './exchange-mobile.js'
import {dueMobileReminders} from './reminder-schedule.mjs'
import {openTaskDialog} from './task-dialog.js'
import {connectSync,push,stopSync,syncState,wakeSync} from './sync.js'
import {ask,dialogHead,errorText,esc,icon,openDialog,patch,prettyDay,prettyTime,toast} from './ui.js'
import {homeClick,homePage,homeSubmit} from './pages/home.js'
import {calendarClick,calendarPage,viewSwitch} from './pages/calendar.js'
import {lifeClick,lifePage,lifeSubmit} from './pages/life.js'
import {tasksClick,tasksDrag,tasksInput,tasksPage,tasksSubmit,showsTasks} from './pages/tasks.js'
import {focusClick,focusPage,leaveFocus,tickFocus} from './pages/focus.js'
import {journalClick,journalInput,journalMounted,journalPage,journalSubmit,writingLetter} from './pages/journal.js'
import {remindersClick,remindersPage,remindersSubmit} from './pages/reminders.js'
import {reasoningClick,reasoningInput,reasoningPage} from './pages/reasoning.js'
import {charactersChange,charactersClick,charactersPage} from './pages/characters.js'
import {chatClick,chatInput,chatMounted,chatPage,chatSubmit,connectChat,doily,inLive,leaveChat,warmUp} from './pages/chat.js'
import {findKey} from './cloud-key.js'
import {canLeaveBrowser,connectPet,petClick,petPlace,petSays,refreshPet,showPet} from './float-pet.js'
import {applySkin,offerInstall,readStorage,settingsChange,settingsClick,settingsPage,settingsSubmit,whenSynced} from './pages/settings.js'

const pages={
  today:{label:'Home',icon:'home',title:'Today',draw:homePage},
  chat:{label:'Chat',icon:'chat',title:'Chat with LUMI',draw:chatPage},
  calendar:{label:'Calendar',icon:'calendar',title:'My Schedule',draw:calendarPage},
  tasks:{label:'Tasks',icon:'check',title:'My Tasks',draw:tasksPage},
  focus:{label:'Focus',icon:'clock',title:'Focus',draw:focusPage},
  life:{label:'Life',icon:'image',title:'Life album',draw:lifePage},
  journal:{label:'Journal',icon:'letter',title:'My Journal',draw:journalPage},
  reminders:{label:'Reminders',icon:'bell',title:'Reminders',draw:remindersPage,ownHead:true},
  reasoning:{label:'Reasoning',icon:'sparkle',title:'Reasoning',draw:reasoningPage},
  characters:{label:'Characters',icon:'bunny',title:'Companion Collection',draw:charactersPage},
  settings:{label:'Settings',icon:'settings',title:'Settings',draw:settingsPage}
}
// Five real places on a phone. Everything else has its own entry on Home; settings sit in the header.
const phoneTabs=['today','life','chat','journal','reminders']
const fromHome=['calendar','tasks','focus','reasoning','characters','settings']
// The floating button stays off pages that already have their own add button in reach.
const withQuickAdd=['life']

const app=document.getElementById('app'),wideQuery=matchMedia('(min-width: 1000px)')
const routeTab=()=>{const name=location.hash.replace(/^#\/?/,'');return pages[name]?name:null}
const asked=new URLSearchParams(location.search).get('tab')
let records=[],day=localDay(),tab=routeTab()??(pages[asked]?asked:'today'),work='',registration,focus=readFocus(localStorage.getItem('lumi-focus-v1'))

// ---- Shared page context ---------------------------------------------------------------
const channel='BroadcastChannel'in window?new BroadcastChannel('lumi-records'):null
/** Writes only what changed, then updates the copy in memory, so large albums stay quick. */
async function save(changed){
  if(!changed.length)return
  await putMany(changed)
  const map=new Map(records.map(r=>[r.id,r]))
  for(const r of changed){const old=map.get(r.id);if(!old||r.updatedAt>old.updatedAt||(r.updatedAt===old.updatedAt&&r.deleted&&!old.deleted))map.set(r.id,r)}
  use([...map.values()]);channel?.postMessage('changed')
}
function use(next){records=next;render();void push.update(records)}
const reload=async()=>use(await all())
const ctx={
  records:()=>records,day:()=>day,tab:()=>tab,wide:()=>wideQuery.matches,photoWork:()=>work,
  render,reload,all,save,viewSwitch,
  setDay(next){day=next;render()},
  go(name,section){
    if(name!==tab){
      if(tab==='focus')leaveFocus()
      leaveChat()
      if(name==='today')day=localDay()
      tab=name;history.pushState(null,'','#/'+name);setMood('idle')
      // Up first, then draw: Chat goes down to its newest message by itself.
      document.querySelector('.main')?.scrollTo(0,0);scrollTo(0,0);render()
    }else render()
    if(section)document.getElementById('section-'+section)?.scrollIntoView({block:'start'})
    if(name==='settings')void readStorage(ctx)
  },
  remove:list=>save(list.map(tombstone)),
  /** Undo: writes the earlier content back as a newer version so the deletion does not win a sync. */
  restore:list=>save(list.map(r=>({...r,deleted:undefined,updatedAt:Math.max(Date.now(),(records.find(x=>x.id===r.id)?.updatedAt??0)+1)}))),
  saveActivity:value=>save([activityRecord(value)]),
  focusState:()=>focus,
  focus:()=>({running:!!focus.until&&focusRemaining(focus)>0,paused:!focus.until&&!!focus.paused}),
  async controlFocus(action,seconds){
    const next=stepFocus(focus,action,seconds,records)
    focus=next.state;localStorage.setItem('lumi-focus-v1',JSON.stringify(focus))
    if(next.changes.length)await save(next.changes);else render()
  },
  openTool(name){showTool(name);this.go('today');document.querySelector('.area-tools')?.scrollIntoView({block:'start',behavior:'smooth'})}
}

// ---- Shell -----------------------------------------------------------------------------
function statusChip(){
  const s=syncState(),state=!navigator.onLine?['offline','Offline']:s.running?['busy','Syncing…']:s.conflict?['warn','Needs a choice']:s.enabled?['ok','Synced']:['','On this device']
  return '<button type="button" class="chip-status '+state[0]+'" data-tab="settings" data-section="sync" title="'+esc(s.last?'Last synced '+whenSynced(s.last):'Not synced yet')+'"><i></i>'+state[1]+'</button>'
}
function render(){
  const page=pages[tab],home=tab==='today'
  const nav=Object.entries(pages).map(([id,p])=>'<button type="button" data-tab="'+id+'" data-key="nav-'+id+'"'+(id===tab?' class="active" aria-current="page"':'')+'>'+icon(p.icon,20,1.8)+'<span>'+p.label+'</span></button>').join('')
  const side=tab==='tasks'&&showsTasks()?'<button type="button" class="btn primary" data-new-task="">'+icon('plus',17)+'New task</button>':tab==='reasoning'?'<span class="tag">Rule-Based + Fuzzy Logic</span>':''
  patch(app,'<div class="shell page-'+tab+(tab==='chat'&&inLive()?' on-live':'')+'"><header class="topbar"><div class="brand"><span class="brand-mark">'+icon('sparkle',24,1.9)+'</span><b>LUMI</b><small>cognitive companion</small><i aria-hidden="true">✦</i></div><div class="top-actions"><button type="button" class="chip-status pet-button" data-pet-desk aria-pressed="'+(petPlace()!=='home')+'">'+icon('monitor',16)+(petPlace()==='window'||(petPlace()==='page'&&!canLeaveBrowser())?'Call LUMI back':'Desktop pet')+'</button>'+statusChip()+'<button type="button" class="icon-btn to-settings" data-tab="settings" aria-label="Settings">'+icon('settings',21,1.7)+'</button></div></header>'+
    '<div class="body"><nav class="sidebar" aria-label="Main navigation"><div>'+nav+'</div><div class="side-art" aria-hidden="true"></div></nav>'+
    '<main class="main" data-key="main-'+tab+'"><div class="page">'+(page.ownHead?'':tab==='focus'||tab==='chat'?'<h1 class="sr">'+page.title+'</h1>':'<div class="page-head'+(home?' home-head':'')+'"><span class="page-icon">'+icon(page.icon,22,1.8)+'</span><div><h1>'+page.title+'</h1>'+(['today','life','journal','calendar'].includes(tab)?'<small>'+esc(prettyDay(home?localDay():day,{weekday:'long',month:'long',day:'numeric'}))+'</small>':'')+'</div>'+side+'</div>')+page.draw(ctx)+'</div></main>'+
    '</div>'+
    '<nav class="tabs" aria-label="Navigation">'+phoneTabs.map(id=>{const on=id===tab||(id==='today'&&fromHome.includes(tab));return '<button type="button" data-tab="'+id+'" class="tab-'+id+(on?' active':'')+'"'+(on?' aria-current="page"':'')+'>'+(id==='chat'?'<i>'+doily+livingPortrait('face')+'</i>':icon(pages[id].icon,22,1.8))+'<span>'+pages[id].label+'</span></button>'}).join('')+'</nav>'+
    (withQuickAdd.includes(tab)?'<button type="button" class="fab" data-quick aria-label="Add something">'+icon('plus',26,2.2)+'</button>':'')+
    '<input hidden id="photo-file" type="file" accept="image/*" multiple><input hidden id="camera-file" type="file" accept="image/*" capture="environment"></div>')
  document.title=(home?'':page.title+' · ')+'LUMI'
  drawPortraits(app);chatMounted(app);journalMounted(ctx);refreshPet()
}
function openQuickAdd(){
  const target=['life','journal','calendar'].includes(tab)?day:localDay()
  const items=[['camera','camera','Take photo'],['upload','image','Add photos'],['task','check','New task'],['reminder','bell','Reminder'],['water','droplet','250 mL water'],['letter','letter','Write a letter']]
  const d=openDialog({
    className:'sheet',label:'Add something',
    draw:()=>dialogHead('Add to '+(target===localDay()?'today':prettyDay(target)))+'<div class="quick-grid">'+items.map(([id,name,label])=>'<button type="button" data-add="'+id+'"><span>'+icon(name,24,1.7)+'</span>'+label+'</button>').join('')+'</div>',
    onClick:async b=>{
      const kind=b.dataset.add;if(!kind)return
      d.finish();day=target
      if(kind==='camera')document.querySelector('#camera-file').click()
      if(kind==='upload')document.querySelector('#photo-file').click()
      if(kind==='task')openTaskDialog(ctx,{day:target})
      if(kind==='reminder'){ctx.go('reminders');document.querySelector('#reminder-form [name=title]')?.focus()}
      if(kind==='letter')ctx.go('journal')
      if(kind==='water'){const record=make('water',{day:localDay(),ml:250,start:Date.now()});await save([record]);toast('250 mL logged',{action:'Undo',onAction:()=>void ctx.remove([record])})}
    }
  })
}
async function addPhotos(files){
  if(work||!files.length)return
  // Remember the day now: the person may browse to another day while a photo is processed.
  const photoDay=day;let saved=0,kept=0,failed=0
  try{
    const ai=await import('./ai.js')
    for(const file of files){
      work='Preparing photo '+(saved+failed+1)+' of '+files.length+'…';render()
      try{const p=await ai.capture(file);await save([make('photo',{...p,day:photoDay,caption:''})]);saved++;if(p.fallback)kept++}catch{failed++}
    }
  }catch{failed=files.length-saved}
  finally{work='';render()}
  toast(saved?saved+' saved for '+prettyDay(photoDay)+(kept?' ('+kept+' kept as the full photo)':'')+(failed?', '+failed+' could not be read':''):'These pictures could not be added. Try a JPEG or PNG.',{error:!saved})
}

// ---- Events ----------------------------------------------------------------------------
const report=err=>toast(errorText(err),{error:true,time:5000})
app.addEventListener('click',async event=>{
  const chip=event.target.closest('[data-edit-task]'),b=chip??event.target.closest('button')
  try{
    if(!b){
      // The whole task row opens the editor, like the Windows list.
      const row=event.target.closest('[data-open-task]'),task=row&&tasksOf(records).find(t=>t.id===row.dataset.openTask)
      if(task)openTaskDialog(ctx,{task});return
    }
    const d=b.dataset
    if(petClick(d))return
    if(d.tab){ctx.go(d.tab,d.section);return}
    if('quick'in d){openQuickAdd();return}
    if('newTask'in d){openTaskDialog(ctx,{day:d.newTask||undefined});return}
    if(d.editTask){const task=tasksOf(records).find(t=>t.id===d.editTask);if(task)openTaskDialog(ctx,{task});return}
    if(d.deleteTask){
      const r=records.find(x=>x.type==='task'&&!x.deleted&&x.data.task?.id===d.deleteTask);if(!r)return
      if(await ask({title:'Delete this task?',text:'“'+r.data.title+'” and the record of how its priority was decided are removed.',confirm:'Delete task',danger:true})){await ctx.remove([r]);toast('Task deleted',{action:'Undo',onAction:()=>void ctx.restore([r])})}
      return
    }
    if(b.id==='camera'){document.querySelector('#camera-file').click();return}
    if(b.id==='upload'){document.querySelector('#photo-file').click();return}
    if(d.exchange){await exchangeClick(b,{records,day,all,reload,render});return}
    if(Object.keys(d).some(k=>/^(daily|growth|insight)/.test(k))&&await dailyMobileClick(b,ctx))return
    for(const handle of [chatClick,homeClick,lifeClick,tasksClick,focusClick,remindersClick,reasoningClick,charactersClick,settingsClick,journalClick,calendarClick])if(await handle(b,ctx,event))return
  }catch(err){report(err)}
})
app.addEventListener('submit',async event=>{
  event.preventDefault()
  const form=event.target
  try{
    if(['letter-export-form','ics-form'].includes(form.id)){await exchangeSubmit(form,event.submitter,{records,all,render});return}
    if(form.id==='smart-plan-form'){dailyMobileGenerate(form,records,localDay());render();return}
    for(const handle of [chatSubmit,homeSubmit,lifeSubmit,tasksSubmit,journalSubmit,remindersSubmit,settingsSubmit])if(await handle(form,event.submitter,ctx))return
  }catch(err){report(err);render()}
})
app.addEventListener('keydown',event=>{const grid=event.target.closest?.('.daygrid');if(grid)walkDays(event,grid.querySelectorAll('.day'))})
const input=event=>{const target=event.target;if(chatInput(target)||reasoningInput(target,ctx)||journalInput(target,ctx,event))return;void tasksInput(target,ctx,event).catch(report)}
app.addEventListener('input',input)
app.addEventListener('change',event=>{
  const target=event.target
  if(dailyMobileChange(target,records)){render();return}
  if(charactersChange(target,ctx)||settingsChange(target))return
  if(target.id==='photo-file'||target.id==='camera-file'){const files=[...target.files];target.value='';void addPhotos(files);return}
  if(target.localName==='select'||target.type==='date')input(event)
})
for(const type of ['dragstart','dragover','drop','dragend'])app.addEventListener(type,event=>tasksDrag(event,ctx))
addEventListener('popstate',()=>{if(tab==='focus')leaveFocus();leaveChat();tab=routeTab()??'today';render()})
addEventListener('lumi-render',render)
wideQuery.addEventListener('change',render)
addEventListener('beforeinstallprompt',event=>{event.preventDefault();offerInstall(event)})
channel?.addEventListener('message',()=>void reload())

// ---- Reminders while LUMI is open ------------------------------------------------------
let ticking=false
async function tick(){
  if(ticking)return
  ticking=true
  try{
    if(!registration||!('Notification'in window)||Notification.permission!=='granted')return
    const deliver=async()=>{
      for(const r of dueMobileReminders(await all(),Date.now())){
        const key='notified:'+r.key;if(localStorage.getItem(key))continue
        try{await registration.showNotification('LUMI reminder',{body:r.title,tag:r.key,icon:'/icon-192.png'});localStorage.setItem(key,'1');petSays(r.title)}catch{/* Left unmarked, so the next check tries again. */}
      }
    }
    if(navigator.locks)await navigator.locks.request('lumi-reminders',deliver);else await deliver()
  }finally{ticking=false}
}
connectSync({busy:()=>!!work,synced:use,changed:render,registration:()=>registration})
/** What LUMI says in its small window: the running session, or the next thing due today. */
function petLine(){
  const left=focusRemaining(focus);if(focus.until&&left>0)return 'Focus · '+String(Math.floor(left/60)).padStart(2,'0')+':'+String(left%60).padStart(2,'0')
  const due=tasksOf(records).find(t=>t.status==='pending'&&Date.parse(t.dueAt)>=Date.now()&&localDay(new Date(t.dueAt))===localDay())
  return due?prettyTime(due.dueAt)+' · '+due.title:'Nothing more due today'
}
connectPet({render,line:petLine});showPet()
connectChat(ctx)
addEventListener('online',()=>{render();void tick();wakeSync()})
addEventListener('offline',render)
// Dates, "today" labels and overdue marks follow the clock even if LUMI stays open overnight.
let shownDay=localDay()
function clock(){
  const now=localDay()
  if(now===shownDay)return
  // A letter begun before midnight stays on its own day until it is saved.
  if(day===shownDay&&!(tab==='journal'&&writingLetter(day)))day=now
  shownDay=now;render()
}
document.addEventListener('visibilitychange',()=>{if(!document.hidden){clock();void tick();wakeSync()}})
setInterval(()=>{clock();void tick()},30000)
setInterval(()=>{if(tab==='focus'&&!document.hidden)tickFocus(ctx)},250)
addEventListener('pagehide',stopSync)

applySkin()
if('serviceWorker'in navigator)navigator.serviceWorker.register('/sw.js').then(r=>{registration=r;void tick()}).catch(()=>{})
void findKey().then(found=>{if(found)render()}).catch(()=>{/* No storage: the message below says so. */})
reload().then(()=>{if(tab==='settings')void readStorage(ctx);warmUp()}).catch(()=>{render();toast('This browser is not letting LUMI store data. Check private browsing or site settings.',{error:true,time:8000})})
