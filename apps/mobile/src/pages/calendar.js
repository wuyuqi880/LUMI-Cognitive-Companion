// Month, week, agenda and timeline views over the same records the Windows calendar uses.
import {activityDay} from '../../../desktop/src/shared/activity.ts'
import {tasksOf} from '../task-records.mjs'
import {exchangeMarkup} from '../exchange-mobile.js'
import {localDay,shift} from '../store.js'
import {leadLabel} from '../task-dialog.js'
import {esc,icon,minutesText,plural,prettyDay,prettyTime} from '../ui.js'
import {monthBar,monthGrid,monthTitle,photosOn,journalOn,timelineCard,timelineRows} from './life.js'
import {taskRow,waterCard} from './home.js'

const views=[['month','Month'],['week','Week'],['agenda','Agenda'],['timeline','Timeline'],['life','Life']]
let view=views.some(v=>v[0]===localStorage.getItem('lumi-calendar-view'))?localStorage.getItem('lumi-calendar-view'):'month'
let weekly=false

export const viewSwitch=current=>'<div class="segments" role="group" aria-label="Calendar view">'+views.map(([id,label])=>'<button type="button" data-view="'+id+'" aria-pressed="'+(current===id)+'">'+label+'</button>').join('')+'</div>'
export const weekOf=day=>{const first=shift(day,-new Date(day+'T12:00').getDay());return Array.from({length:7},(_,i)=>shift(first,i))}

function upcomingReminders(records){
  return tasksOf(records).filter(t=>t.status==='pending')
    .flatMap(t=>t.reminderOffsets.map(n=>({t,n,at:Date.parse(t.dueAt)-Math.max(n,0)*60000})))
    .filter(r=>r.at>=Date.now()).sort((a,b)=>a.at-b.at).slice(0,5)
}
function daySide(ctx){
  const day=ctx.day(),today=localDay(),due=tasksOf(ctx.records()).filter(t=>activityDay(Date.parse(t.dueAt))===day),soon=upcomingReminders(ctx.records())
  return '<section class="card"><header class="card-head">'+icon('calendar',21,1.8)+'<h2>'+esc(prettyDay(day))+'</h2><span class="tag">'+plural(due.length,'task')+'</span></header>'+
    '<div class="stack">'+(due.map(t=>taskRow(t,today)).join('')||'<p class="empty">No tasks for this day.</p>')+'</div>'+
    '<button type="button" class="btn soft wide" data-new-task="'+day+'">'+icon('plus',16)+'Add to this day</button></section>'+
    '<section class="card"><header class="card-head">'+icon('bell',21,1.8)+'<h2>Upcoming reminders</h2></header>'+
    (soon.length?'<div class="stack">'+soon.map(({t,n,at})=>'<button type="button" class="note" data-edit-task="'+esc(t.id)+'"><span>'+esc(t.title)+'</span><small>'+esc(prettyDay(at)+' · '+prettyTime(at)+(n>0?' · '+leadLabel(n)+' before':''))+'</small></button>').join('')+'</div>':'<p class="empty">No upcoming reminders.</p>')+'</section>'
}
function agenda(ctx){
  const month=ctx.day().slice(0,7),today=localDay(),groups=new Map()
  for(const t of tasksOf(ctx.records())){
    const d=activityDay(Date.parse(t.dueAt))
    if(d.startsWith(month))groups.set(d,[...(groups.get(d)??[]),t])
  }
  return '<div class="agenda">'+([...groups].map(([d,rows])=>'<section data-key="agenda-'+d+'"><h3'+(d===today?' class="now"':'')+'>'+esc(d===today?'Today':prettyDay(d))+'</h3>'+rows.map(t=>taskRow(t,today,{actions:true})).join('')+'</section>').join('')||
    '<p class="empty">No tasks in '+esc(monthTitle(ctx.day()))+'.</p>')+'</div>'
}
function weekStrip(ctx){
  const day=ctx.day(),today=localDay(),week=weekOf(day).map(d=>({d,...timelineRows(ctx,d)})),picked=weekly?week:week.filter(w=>w.d===day)
  const sum=f=>picked.reduce((n,w)=>n+f(w),0)
  return '<div class="week-strip">'+week.map(({d,log,rows})=>{
    const has=(...kinds)=>rows.some(r=>kinds.includes(r.kind))
    return '<button type="button" data-day="'+d+'" aria-pressed="'+(d===day)+'" class="'+(d===today?'today':'')+'" aria-label="'+esc(prettyDay(d,{weekday:'long',month:'long',day:'numeric'}))+'"><small>'+esc(prettyDay(d,{weekday:'short'}))+'</small><b>'+Number(d.slice(8))+'</b><span>'+
      (has('due','done')?'<i></i>':'')+(journalOn(ctx,d)||photosOn(ctx,d).length?'<i class="pink"></i>':'')+(log.water?'<i class="blue"></i>':'')+(log.focus?'<i class="green"></i>':'')+(has('activity')?'<i class="gold"></i>':'')+'</span></button>'
  }).join('')+'</div>'+
    '<div class="week-totals"><div class="segments small" role="group" aria-label="Totals"><button type="button" data-totals="day" aria-pressed="'+!weekly+'">Day</button><button type="button" data-totals="week" aria-pressed="'+weekly+'">Week</button></div><span>'+sum(w=>w.rows.filter(r=>r.kind==='done').length)+' done</span><span>'+minutesText(sum(w=>w.log.focus)/60000)+' focus</span><span>'+sum(w=>w.log.water)+' mL</span></div>'
}
export function calendarPage(ctx){
  const day=ctx.day(),records=ctx.records()
  const body=view==='month'?monthGrid(ctx,'tasks'):view==='week'?monthGrid(ctx,'tasks',weekOf(day)):view==='agenda'?agenda(ctx):weekStrip(ctx)+timelineCard(ctx,'plain')
  return '<div class="calendar-layout view-'+view+'"><section class="card cal-card">'+monthBar(ctx,viewSwitch(view))+body+
    '<footer class="card-foot"><button type="button" class="link" data-today>'+icon('calendar',14)+'Back to today</button><button type="button" class="btn primary" data-new-task="'+day+'">'+icon('plus',16)+'New task</button></footer></section>'+
    '<div class="cal-side">'+(view==='timeline'?waterCard(records,day)+exchangeMarkup(records,day):daySide(ctx))+'</div></div>'
}
export function calendarClick(b,ctx){
  const d=b.dataset
  if(d.view){
    if(d.view==='life'){ctx.go('life');return true}
    view=d.view;localStorage.setItem('lumi-calendar-view',view);ctx.go('calendar');return true
  }
  if(d.month){
    if(ctx.tab()==='calendar'&&(view==='week'||view==='timeline'))ctx.setDay(shift(ctx.day(),7*Number(d.month)))
    else{
      // Keep the day of the month when possible, so moving back and forth returns to the same day.
      const old=new Date(ctx.day()+'T12:00'),last=new Date(old.getFullYear(),old.getMonth()+Number(d.month)+1,0)
      ctx.setDay(localDay(new Date(last.getFullYear(),last.getMonth(),Math.min(old.getDate(),last.getDate()),12)))
    }
    return true
  }
  if('today'in d){ctx.setDay(localDay());return true}
  if(d.totals){weekly=d.totals==='week';ctx.render();return true}
  if(d.day){ctx.setDay(d.day);return true}
  return false
}
