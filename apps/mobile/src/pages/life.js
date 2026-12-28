// Photos, the shared month grid and the day timeline.
import {activityDay,dayLog} from '../../../desktop/src/shared/activity.ts'
import {allDayActivity,isCalendarId} from '../../../desktop/src/shared/calendar-ics.ts'
import {moodEmoji} from '../../../desktop/src/shared/life.ts'
import {activitiesOf,tasksOf} from '../task-records.mjs'
import {exchangeMarkup} from '../exchange-mobile.js'
import {showGallery} from '../gallery.js'
import {localDay,shift} from '../store.js'
import {ask,esc,icon,minutesText,plural,prettyDay,toast} from '../ui.js'

const clock=n=>new Date(n).toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit'})
export const photosOn=(ctx,day)=>ctx.records().filter(r=>r.type==='photo'&&!r.deleted&&r.data.day===day)
export const journalOn=(ctx,day)=>ctx.records().find(r=>r.type==='journal'&&!r.deleted&&r.data.day===day)

/** Up to three stickers, overlapped the way the Windows Life calendar shows them. */
export function photoStack(photos){
  const top=photos.slice(-3)
  return '<span class="stack-photos n'+top.length+'">'+top.map(p=>'<img class="'+esc(p.data.kind)+'" src="'+esc(p.data.thumb)+'" alt="">').join('')+(photos.length>3?'<em>+'+(photos.length-3)+'</em>':'')+'</span>'
}
export function monthDays(day){
  const first=day.slice(0,7)+'-01',lead=new Date(first+'T12:00').getDay(),start=shift(first,-lead)
  const length=new Date(Number(day.slice(0,4)),Number(day.slice(5,7)),0).getDate()
  return Array.from({length:Math.ceil((lead+length)/7)*7},(_,i)=>shift(start,i))
}
/** mode "life" shows photos, "tasks" shows task chips, "journal" only marks written days. */
export function monthGrid(ctx,mode,days=monthDays(ctx.day())){
  const day=ctx.day(),today=localDay(),tasks=mode==='tasks'?tasksOf(ctx.records()):[]
  const cells=days.map(d=>{
    const photos=mode==='life'?photosOn(ctx,d):[],journal=journalOn(ctx,d),mood=journal?moodEmoji(journal.data):''
    const due=tasks.filter(t=>activityDay(Date.parse(t.dueAt))===d)
    const label=prettyDay(d,{weekday:'long',month:'long',day:'numeric'})+(mode==='life'?', '+plural(photos.length,'photo'):mode==='tasks'?', '+plural(due.length,'task'):'')+(journal?', journal written'+(journal.data.mood?', '+journal.data.mood:''):'')
    return '<button type="button" class="day'+(d===day?' chosen':'')+(d===today?' today':'')+(d.slice(0,7)!==day.slice(0,7)&&days.length>7?' other':'')+(journal?' written':'')+'" data-day="'+d+'" data-key="cell-'+d+'" aria-label="'+esc(label)+'"'+(d===day?' aria-current="date"':'')+'><span class="num">'+Number(d.slice(8))+'</span>'+(mood?'<span class="mood" aria-hidden="true">'+esc(mood)+'</span>':'')+
      (photos.length?photoStack(photos):'')+(due.length?'<span class="day-chips">'+due.slice(0,days.length>7?3:7).map(t=>'<span class="day-chip p-'+t.priority.toLowerCase().replace(' ','-')+(t.status==='completed'?' done':'')+'" data-edit-task="'+esc(t.id)+'">'+esc(t.title)+'</span>').join('')+(due.length>(days.length>7?3:7)?'<span class="more">+'+(due.length-(days.length>7?3:7))+' more</span>':'')+'</span><span class="count">'+due.length+'<i> '+(due.length===1?'task':'tasks')+'</i></span>':'')+'</button>'
  }).join('')
  return '<div class="weekdays" aria-hidden="true">'+['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].map(d=>'<span>'+d+'</span>').join('')+'</div><div class="daygrid '+mode+(days.length===7?' week':'')+'" style="--rows:'+days.length/7+'">'+cells+'</div>'
}
export const monthTitle=day=>prettyDay(day,{month:'long',year:'numeric'})
export function monthBar(ctx,side=''){
  return '<div class="cal-bar"><div class="cal-move"><button type="button" class="icon-btn" data-month="-1" aria-label="Previous month">'+icon('chevron-left',18)+'</button><h2>'+esc(monthTitle(ctx.day()))+'</h2><button type="button" class="icon-btn" data-month="1" aria-label="Next month">'+icon('chevron-right',18)+'</button></div>'+side+'</div>'
}

export function photosCard(ctx,area=''){
  const photos=photosOn(ctx,ctx.day()),working=ctx.photoWork()
  return '<section class="card '+area+'"><header class="card-head">'+icon('image',22,1.8)+'<h2>Memories</h2><span class="tag">'+plural(photos.length,'photo')+'</span></header>'+
    '<div class="photo-actions"><button type="button" class="btn primary" id="camera"'+(working?' disabled':'')+'>'+icon('camera',18)+'Take photo</button><button type="button" class="btn" id="upload"'+(working?' disabled':'')+'>'+icon('plus',17)+'Add photos</button></div>'+
    (working?'<p class="working" role="status"><i></i>'+esc(working)+'</p>':'')+
    (photos.length?'<div class="photo-grid">'+photos.map(p=>'<button type="button" data-photo="'+esc(p.id)+'" data-key="photo-'+esc(p.id)+'" aria-label="Open '+esc(p.data.caption||p.data.kind+' photo')+'"><img class="'+esc(p.data.kind)+'" src="'+esc(p.data.thumb)+'" alt="'+esc(p.data.caption||p.data.kind)+'">'+(p.data.caption?'<span>'+esc(p.data.caption)+'</span>':'')+'</button>').join('')+'</div>':working?'':'<p class="empty">Photos you add for this day become little stickers on the calendar.</p>')+'</section>'
}

let adding=false
export function timelineRows(ctx,day){
  const records=ctx.records(),log=dayLog(activitiesOf(records),day,Date.now()),rows=[]
  for(const a of log.rows){
    if(a.kind==='water')rows.push({at:a.start,kind:'water',icon:'droplet',title:a.ml+' mL water',key:a.id})
    else rows.push({at:a.start,end:a.end,kind:a.kind,icon:a.kind==='focus'?'clock':'sparkle',allDay:allDayActivity(a),title:a.title,detail:a.end>a.start&&!allDayActivity(a)?minutesText((a.end-a.start)/60000):'',key:a.id,activity:a})
  }
  for(const t of tasksOf(records)){
    const finished=t.completedAt?activityDay(Date.parse(t.completedAt)):''
    if(finished===day)rows.push({at:Date.parse(t.completedAt),kind:'done',icon:'tick',title:t.title,detail:'Completed',key:'t'+t.id,task:t})
    else if(activityDay(Date.parse(t.dueAt))===day&&t.status==='pending')rows.push({at:Date.parse(t.dueAt),kind:'due',icon:'flag',title:t.title,detail:t.inProgress?'In progress':'Due',key:'t'+t.id,task:t})
  }
  for(const r of records)if(r.type==='reminder'&&!r.deleted&&r.data.day===day)rows.push({at:r.data.dueAt,kind:r.data.done?'done':'due',icon:'bell',title:r.data.title,detail:r.data.done?'Reminder · done':'Reminder',key:r.id})
  const journal=journalOn(ctx,day)
  if(journal)rows.push({at:activityDay(journal.updatedAt)===day?journal.updatedAt:Date.parse(day+'T20:00'),kind:'journal',icon:'letter',title:journal.data.title||journal.data.mood||'Journal entry',detail:journal.data.body.trim().slice(0,120),key:journal.id})
  const photos=photosOn(ctx,day)
  if(photos.length){const added=photos.map(p=>p.updatedAt).filter(t=>activityDay(t)===day);rows.push({at:added.length?Math.min(...added):Date.parse(day+'T12:00'),kind:'photo',icon:'image',title:plural(photos.length,'photo')+' added',thumbs:photos.slice(0,5),key:'photos'})}
  return {log,rows:rows.sort((a,b)=>Number(!!b.allDay)-Number(!!a.allDay)||a.at-b.at)}
}
export function timelineCard(ctx,area='',day=ctx.day()){
  const {rows}=timelineRows(ctx,day)
  return '<section class="card '+area+'"><header class="card-head">'+icon('clock',22,1.8)+'<h2>Timeline</h2><button type="button" class="link" data-add-activity aria-expanded="'+adding+'">'+(adding?'Cancel':icon('plus',14)+'Add activity')+'</button></header>'+
    (adding?'<form id="activity-form" class="activity-form"><input name="title" maxlength="120" required placeholder="Walk, study, lunch…" aria-label="Activity name"><label>Start<input name="start" type="time" required value="'+esc(clock(Date.now()))+'"></label><label>End<input name="end" type="time"></label><button class="btn primary">Save</button></form>':'')+
    '<div class="timeline">'+(rows.map(r=>'<article class="'+r.kind+'" data-key="time-'+esc(r.key)+'"><time>'+(r.allDay?'All day':esc(clock(r.at)))+(r.end>r.at&&!r.allDay?'<small>'+esc(clock(r.end))+'</small>':'')+'</time><span class="mark">'+icon(r.icon,15,2.2)+'</span><div>'+(r.task?'<button type="button" class="task-name" data-edit-task="'+esc(r.task.id)+'">'+esc(r.title)+'</button>':'<strong>'+esc(r.title)+'</strong>')+(r.detail?'<small>'+esc(r.detail)+'</small>':'')+(r.thumbs?'<span class="thumbs">'+r.thumbs.map(p=>'<button type="button" data-photo="'+esc(p.id)+'" aria-label="Open photo"><img src="'+esc(p.data.thumb)+'" alt=""></button>').join('')+'</span>':'')+'</div>'+
      (r.activity&&r.activity.kind==='activity'?'<button type="button" class="icon-btn small" '+(isCalendarId(r.activity.id)?'data-remove-calendar':'data-remove-activity')+'="activity:'+esc(r.activity.id)+'" aria-label="Remove '+esc(r.title)+'">'+icon('close',14)+'</button>':'')+'</article>').join('')||'<p class="empty">No moments yet.</p>')+'</div></section>'
}

export function lifePage(ctx){
  const day=ctx.day(),journal=journalOn(ctx,day)
  return '<div class="calendar-layout view-life"><section class="card cal-card">'+monthBar(ctx,ctx.wide()?ctx.viewSwitch('life'):'')+monthGrid(ctx,'life')+'</section>'+
    '<div class="cal-side"><section class="card day-head"><header class="card-head">'+icon('calendar',21,1.8)+'<h2>'+esc(prettyDay(day))+'</h2></header><button type="button" class="btn soft wide" data-tab="journal">'+icon('letter',17)+(journal?'Open this day’s letter':'Write a letter for this day')+'</button></section>'+photosCard(ctx)+timelineCard(ctx)+exchangeMarkup(ctx.records(),day)+'</div></div>'
}

export async function lifeClick(b,ctx,event){
  const d=b.dataset
  if(d.photo){
    const chosen=ctx.records().find(r=>r.id===d.photo&&!r.deleted);if(!chosen)return true
    const photos=photosOn(ctx,chosen.data.day)
    showGallery(ctx,photos,photos.findIndex(r=>r.id===d.photo),b.getBoundingClientRect());return true
  }
  if(d.day&&ctx.tab()==='life'){
    const again=event.target.closest('.stack-photos img,.stack-photos em');ctx.setDay(d.day)
    const photos=photosOn(ctx,d.day);if(again&&photos.length)showGallery(ctx,photos,0,b.getBoundingClientRect())
    return true
  }
  if('addActivity'in d){adding=!adding;ctx.render();if(adding)document.querySelector('#activity-form [name=title]')?.focus();return true}
  if(d.removeActivity||d.removeCalendar){
    const r=ctx.records().find(x=>x.id===(d.removeActivity||d.removeCalendar)&&x.type==='activity'&&!x.deleted);if(!r)return true
    if(d.removeCalendar&&!await ask({title:'Remove this event?',text:'“'+r.data.entry.title+'” was imported from a calendar file. It is removed from LUMI only and can be imported again.',confirm:'Remove event',danger:true}))return true
    await ctx.remove([r])
    toast('Removed “'+r.data.entry.title+'”',{action:'Undo',onAction:()=>void ctx.restore([r])})
    return true
  }
  return false
}
export async function lifeSubmit(form,_submitter,ctx){
  if(form.id!=='activity-form')return false
  const f=Object.fromEntries(new FormData(form)),day=ctx.day(),start=Date.parse(day+'T'+f.start),end=f.end?Date.parse(day+'T'+f.end):start
  if(end<start)throw Error('The end time is before the start time.')
  await ctx.saveActivity({kind:'activity',start,end,title:f.title.trim()});adding=false;ctx.render();toast('Added to '+prettyDay(day))
  return true
}
