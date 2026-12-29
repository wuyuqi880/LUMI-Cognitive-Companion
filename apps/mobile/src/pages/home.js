// Home. Same building blocks as the Windows Home page, ordered for the available width in CSS.
import {activityDay,dayLog} from '../../../desktop/src/shared/activity.ts'
import {activitiesOf,plansOf,tasksOf,toggleHabitDay,planRecord,moveTask} from '../task-records.mjs'
import {dailyPanel,mobileGrowth,shownTool} from '../daily-tools.js'
import {cheer,companionNow,livingPortrait} from '../companion.js'
import {petSpot} from '../float-pet.js'
import {make,localDay} from '../store.js'
import {esc,icon,nearDay,plural,prettyDay,prettyTime,priorityClass,toast} from '../ui.js'
import {photosCard,timelineCard} from './life.js'
import {chatField,chatNote,question,sky,suggest} from './chat.js'

const taskIcon=title=>/water|drink|hydrate/i.test(title)?'droplet':/meet|appointment|call|session/i.test(title)?'users':/revise|study|exam|midterm|quiz|read/i.test(title)?'book':'calendar'
const dueLabel=iso=>nearDay(iso)+' · '+prettyTime(iso)
export const checkButton=(attrs,done,label)=>'<button type="button" class="check'+(done?' done':'')+'" '+attrs+' aria-pressed="'+done+'" aria-label="'+esc((done?'Reopen ':'Complete ')+label)+'">'+icon('tick',14,3)+'</button>'
export function taskRow(t,today,{actions=false}={}){
  const done=t.status==='completed',overdue=!done&&activityDay(Date.parse(t.dueAt))<today
  return '<article class="task-row'+(done?' is-done':'')+'" data-key="row-'+esc(t.id)+'" data-open-task="'+esc(t.id)+'">'+checkButton('data-task-done="'+esc(t.recordId)+'"',done,t.title)+
    '<div class="task-text"><button type="button" class="task-name" data-edit-task="'+esc(t.id)+'">'+esc(t.title)+'</button><small>'+icon(taskIcon(t.title),13)+esc(dueLabel(t.dueAt))+(t.inProgress?' · In progress':'')+'</small></div>'+
    '<div class="task-meta">'+(overdue?'<span class="pill overdue">Overdue</span>':'')+'<span class="'+priorityClass(t.priority)+'">'+esc(t.priority)+'</span>'+(actions?'<button type="button" class="icon-btn small wide-only" data-edit-task="'+esc(t.id)+'" aria-label="Edit '+esc(t.title)+'" title="Edit task">'+icon('edit',16)+'</button><button type="button" class="icon-btn small" data-why="'+esc(t.id)+'" aria-label="Explain '+esc(t.title)+'" title="Why this priority?">'+icon('bulb',16)+'</button><button type="button" class="reminder-count wide-only" data-edit-task="'+esc(t.id)+'" aria-label="Reminders for '+esc(t.title)+'">'+icon('bell',15)+(t.reminderOffsets.length?plural(t.reminderOffsets.length,'reminder'):'No reminder')+'</button><button type="button" class="icon-btn small danger" data-delete-task="'+esc(t.id)+'" aria-label="Delete '+esc(t.title)+'" title="Delete">'+icon('trash',16)+'</button>':'')+'</div></article>'
}
const heading=(name,title,side='')=>'<header class="card-head">'+icon(name,22,1.8)+'<h2>'+title+'</h2>'+side+'</header>'
const more=(attrs,label)=>'<button type="button" class="link" '+attrs+'>'+label+icon('chevron-right',14)+'</button>'

export function focusToday(records,today){
  return tasksOf(records).filter(t=>t.status==='pending'?activityDay(Date.parse(t.dueAt))<=today:activityDay(Date.parse(t.completedAt??t.dueAt))===today)
}
function focusCard(records,today){
  const rows=focusToday(records,today),late=rows.filter(t=>t.status==='pending'&&activityDay(Date.parse(t.dueAt))<today),now=rows.filter(t=>!late.includes(t))
  return '<section class="card area-focus lace-small">'+heading('star','Today’s Focus','<span class="tag wide-only">'+esc(prettyDay(today))+'</span>'+more('data-tab="tasks"','All tasks'))+
    '<div class="rows">'+(now.map(t=>taskRow(t,today)).join('')||'<p class="empty">Nothing due today. Enjoy a little breathing room.</p>')+'</div>'+
    (late.length?'<details class="earlier" data-persist-open><summary>'+icon('clock',16)+'<span>'+plural(late.length,'earlier task is still waiting','earlier tasks are still waiting')+'</span><b></b></summary><div class="rows">'+late.map(t=>taskRow(t,today)).join('')+'</div></details>':'')+'</section>'
}
function upcomingCard(records,today){
  const rows=tasksOf(records).filter(t=>t.status==='pending'&&activityDay(Date.parse(t.dueAt))>today).slice(0,3)
  return '<section class="card area-upcoming">'+heading('bell','Upcoming',more('data-tab="calendar"','Calendar'))+(rows.length?'<ol class="rail-list">'+rows.map(t=>'<li><button type="button" data-edit-task="'+esc(t.id)+'"><strong>'+esc(t.title)+'</strong><small>'+esc(dueLabel(t.dueAt))+'</small></button></li>').join('')+'</ol>':'<p class="empty">Nothing coming up yet.</p>')+'</section>'
}
function habitsCard(records,day){
  const habits=plansOf(records).filter(i=>i.kind==='habit'),done=habits.filter(i=>i.days.includes(day)).length
  return '<section class="card area-habits">'+heading('repeat','Daily habits','<button type="button" class="link" data-planner="Habits" aria-label="Manage habits">'+(habits.length?done+'/'+habits.length:icon('chevron-right',14))+'</button>')+
    '<div class="habit-list">'+(habits.map(i=>'<div class="habit" data-key="habit-'+esc(i.id)+'">'+checkButton('data-habit-done="plan:'+esc(i.id)+'"',i.days.includes(day),i.title)+'<span'+(i.days.includes(day)?' class="struck"':'')+'>'+esc(i.title)+'</span></div>').join('')||'<p class="empty">Small things you want to do each day live here.</p>')+'</div></section>'
}
function memosCard(records){
  const memos=plansOf(records).filter(i=>i.kind==='memo'&&i.pinned).reverse()
  const reminders=records.filter(r=>r.type==='reminder'&&!r.deleted&&!r.data.done).sort((a,b)=>a.data.dueAt-b.data.dueAt)
  return '<section class="card area-memos">'+heading('flag','Remember','<button type="button" class="link" data-planner="Memos" aria-label="Open memos">'+icon('chevron-right',14)+'</button>')+
    '<div class="stack">'+reminders.slice(0,4).map(r=>'<div class="note reminder" data-key="rem-'+esc(r.id)+'">'+checkButton('data-done="'+esc(r.id)+'"',false,r.data.title)+'<button type="button" class="note-text" data-tab="reminders"><span>'+esc(r.data.title)+'</span><small>'+esc(dueLabel(r.data.dueAt))+'</small></button></div>').join('')+
    memos.map(i=>'<button type="button" class="note" data-key="memo-'+esc(i.id)+'" data-planner="Memos">'+esc(i.title)+'</button>').join('')+(!memos.length&&!reminders.length?'<p class="empty">Pinned memos and shared reminders appear here.</p>':'')+'</div></section>'
}
export function cup(percent){
  return '<svg class="cup" viewBox="0 0 100 110" role="img" aria-label="'+Math.round(percent)+'% of today’s water goal"><defs><clipPath id="cup-shape"><path d="M15 17 Q50 28 85 17 L75 91 Q50 104 25 91Z"/></clipPath></defs><ellipse cx="50" cy="99" rx="31" ry="5" fill="var(--lumi-line)"/><path d="M12 13 L23 93 Q50 106 77 93 L88 13" fill="#f6fbff" stroke="var(--lumi-accent)" stroke-width="2"/><g clip-path="url(#cup-shape)"><g class="cup-fill" style="transform:translateY('+(103-percent*.8)+'px)"><path fill="#9ed6ee" d="M0 0Q25 -8 50 0T100 0V100H0Z"/><path fill="#64add7" opacity=".5" d="M0 4Q25 12 50 4T100 4V100H0Z"/><circle cx="41" cy="17" r="3" fill="white"/><circle cx="58" cy="30" r="2" fill="white"/></g></g><ellipse cx="50" cy="13" rx="38" ry="8" fill="#eef5ff" stroke="var(--lumi-accent)" stroke-width="2"/><path d="M25 27L30 63" stroke="white" stroke-width="5" stroke-linecap="round"/></svg>'
}
export function waterCard(records,day,editing=false){
  const {water,target,rows}=dayLog(activitiesOf(records),day,Date.now()),last=rows.filter(r=>r.kind==='water').at(-1),percent=Math.min(100,100*water/target)
  return '<section class="card area-water">'+heading('droplet','Water today','<button type="button" class="link" data-water-goal>'+(editing?'Cancel':'Edit goal')+'</button>')+
    (editing?'<form id="water-goal-form" class="inline"><input name="goal" type="number" min="1" max="20000" inputmode="numeric" required aria-label="Daily goal in mL" value="'+target+'"><span>mL</span><button class="btn primary">Save</button></form>':'')+
    '<div class="water">'+cup(percent)+'<div><b>'+water+' mL</b><small>of '+target+' mL · '+(water>=target?'goal reached':(target-water)+' mL to go')+'</small><div class="water-buttons">'+[150,250,500].map(n=>'<button type="button" class="btn soft" data-water="'+n+'">+'+n+' mL</button>').join('')+'</div>'+(last?'<button type="button" class="link" data-water-undo="'+esc(last.id)+'">'+icon('undo',14)+'Undo last glass ('+last.ml+' mL)</button>':'')+'</div></div>'+
    '<details data-persist-open><summary>Other amount</summary><form id="water-other-form" class="inline"><input name="ml" type="number" min="1" max="20000" inputmode="numeric" required aria-label="Water in mL" placeholder="330"><span>mL</span><button class="btn">Log water</button></form></details></section>'
}
/** Chat with the companion: the first thing on Home, on every screen size. No box around it, everything on one middle line. */
function heroCard(records,today){
  const rows=focusToday(records,today),left=rows.filter(t=>t.status==='pending'&&activityDay(Date.parse(t.dueAt))===today).length,growth=mobileGrowth(records),name=companionNow()
  return '<section class="lh-hero" aria-label="Chat with LUMI">'+sky()+more('data-tab="chat"','Open chat').replace('class="link"','class="link lh-open wide-only"')+
    '<p class="lh-day phone-only">'+esc(prettyDay(today))+' · '+(left?left+' left for today':rows.some(t=>t.status==='completed')?'all done for today':'nothing due today')+'</p>'+
    '<div class="lh-pet">'+petSpot(livingPortrait(),growth.charm)+'</div>'+
    '<div class="lh-who"><strong>'+esc(name.name)+'</strong>'+'<button type="button" data-daily-tool="growth" aria-expanded="'+(shownTool()==='growth')+'">'+icon('star',14)+(growth.enabled?'Level '+growth.level:'Growth')+'</button>'+'<button type="button" data-tab="characters">'+icon('palette',14)+'Switch</button></div>'+
    question+'<div class="lh-talk">'+chatField()+(chatNote()||suggest())+'</div></section>'
}
/** The functions themselves, not a door to a list of functions. */
function quickEntries(ctx,records,today){
  const {water,target}=dayLog(activitiesOf(records),today,Date.now()),focus=ctx.focus()
  const entry=(tone,name,label,attrs,ring='')=>'<button type="button" class="q-'+tone+'" '+attrs+'><i'+ring+'>'+icon(name,21,1.9)+'</i>'+label+'</button>'
  const tool=(id,tone,name,label)=>entry(tone,name,label,'data-daily-tool="'+id+'" aria-expanded="'+(shownTool()===id)+'"')
  return '<section class="area-quick quick" aria-label="Quick entries">'+
    entry('blue','plus','New task','data-new-task="'+today+'"')+
    entry('pink phone-only','calendar','Calendar','data-tab="calendar"')+
    entry('green','clock',focus.running?'Focusing':focus.paused?'Paused':'Focus','data-tab="focus"')+
    entry('water','droplet','Water +250','data-water="250"',' style="--done:'+Math.min(100,100*water/target)+'%"')+
    entry('pink wide-only','letter','Journal','data-tab="journal"')+
    entry('pink','camera','Photo','id="camera"')+
    entry('gold wide-only','bell','Reminder','data-tab="reminders"')+
    tool('plan','blue','list','Smart plan')+
    tool('insights','green','chart','My insights')+
    entry('gold phone-only','sparkle','Reasoning','data-tab="reasoning"')+'</section>'
}
let editingGoal=false
export function homePage(ctx){
  const today=localDay(),records=ctx.records()
  const panel=dailyPanel(records,today)
  return '<div class="home">'+heroCard(records,today)+quickEntries(ctx,records,today)+(panel?'<div class="area-tools">'+panel+'</div>':'')+focusCard(records,today)+upcomingCard(records,today)+
    '<div class="area-pair">'+habitsCard(records,today)+memosCard(records)+'</div>'+waterCard(records,today,editingGoal)+photosCard(ctx,'area-photos')+timelineCard(ctx,'area-timeline')+'</div>'
}
export async function homeClick(b,ctx){
  const d=b.dataset,records=ctx.records()
  if(d.taskDone){
    const r=records.find(x=>x.id===d.taskDone);if(!r||r.deleted)return true
    const done=r.data.task.status!=='completed'
    await ctx.save([moveTask(r,done?'done':'todo')]);if(done)cheer()
    return true
  }
  if(d.habitDone){
    const r=records.find(x=>x.id===d.habitDone);if(!r||r.deleted)return true
    const today=localDay(),done=!r.data.item.days.includes(today)
    await ctx.save([planRecord(records,toggleHabitDay(r.data.item,today))]);if(done)cheer()
    return true
  }
  if('waterGoal'in d){editingGoal=!editingGoal;ctx.render();return true}
  if(d.waterUndo){
    const r=records.find(x=>x.id===d.waterUndo&&x.type==='water'&&!x.deleted)
    if(r){await ctx.remove([r]);toast('Removed '+r.data.ml+' mL')}
    return true
  }
  if(d.water){
    await drink(ctx,Number(d.water));return true
  }
  return false
}
/** A glass added to an earlier day belongs to that day, not to this minute. */
async function drink(ctx,ml){
  const day=ctx.day(),record=make('water',{day,ml,start:day===localDay()?Date.now():Date.parse(day+'T12:00')})
  await ctx.save([record]);toast(ml+' mL logged',{action:'Undo',onAction:()=>void ctx.remove([record])})
}
export async function homeSubmit(form,_submitter,ctx){
  if(form.id==='water-other-form'){await drink(ctx,Number(new FormData(form).get('ml')));form.reset();return true}
  if(form.id!=='water-goal-form')return false
  const ml=Number(new FormData(form).get('goal')),now=Date.now()
  await ctx.saveActivity({kind:'target',start:now,end:now,ml});editingGoal=false;ctx.render();toast('Water goal set to '+ml+' mL')
  return true
}
