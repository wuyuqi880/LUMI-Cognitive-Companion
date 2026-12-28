// Reminders shared between devices, plus what is due next from tasks.
import {make,localDay} from '../store.js'
import {mobileReminderCandidates} from '../reminder-schedule.mjs'
import {cheer} from '../companion.js'
import {esc,icon,localInput,prettyDay,prettyTime,toast} from '../ui.js'
import {checkButton} from './home.js'

const when=n=>(localDay(new Date(n))===localDay()?'Today':prettyDay(n))+' · '+prettyTime(n)
const permission=()=>!('Notification'in window)?'none':Notification.permission
export function remindersPage(ctx){
  const rows=ctx.records().filter(r=>r.type==='reminder'&&!r.deleted).sort((a,b)=>Number(a.data.done)-Number(b.data.done)||a.data.dueAt-b.data.dueAt),now=Date.now(),state=permission()
  const tasks=mobileReminderCandidates(ctx.records().filter(r=>r.type==='task')).filter(r=>r.due>now).slice(0,6)
  const open=rows.filter(r=>!r.data.done),done=rows.filter(r=>r.data.done)
  const row=r=>'<article class="task-row'+(r.data.done?' is-done':'')+'" data-key="reminder-'+esc(r.id)+'">'+checkButton('data-done="'+esc(r.id)+'"',r.data.done,r.data.title)+'<div class="task-text"><strong>'+esc(r.data.title)+'</strong><small>'+icon('clock',13)+esc(when(r.data.dueAt))+(r.data.done?' · Done':r.data.dueAt<now?' · Past due':'')+'</small></div><div class="task-meta">'+(r.data.done?'':'<button type="button" class="btn soft small" data-snooze="'+esc(r.id)+'">In 10 min</button>')+'<button type="button" class="icon-btn small danger" data-remove-reminder="'+esc(r.id)+'" aria-label="Delete '+esc(r.data.title)+'">'+icon('trash',15)+'</button></div></article>'
  return '<div class="two-columns"><div><section class="card"><header class="card-head">'+icon('bell',21,1.8)+'<h2>New reminder</h2></header><form id="reminder-form"><input name="title" maxlength="200" required placeholder="Remember to…" aria-label="What to remember"><div class="inline"><input name="due" type="datetime-local" required aria-label="When" value="'+esc(localInput(new Date(Math.ceil((now+1800000)/900000)*900000)))+'"><button class="btn primary">'+icon('plus',16)+'Add</button></div></form></section>'+
    '<section class="card"><header class="card-head">'+icon('flag',21,1.8)+'<h2>Your reminders</h2></header><div class="stack">'+(open.map(row).join('')||'<p class="empty">Nothing waiting. New reminders also appear in LUMI for Windows after a sync.</p>')+'</div>'+(done.length?'<details><summary>'+done.length+' done</summary><div class="stack">'+done.slice(-20).reverse().map(row).join('')+'</div></details>':'')+'</section></div>'+
    '<div><section class="card"><header class="card-head">'+icon('check',21,1.8)+'<h2>Next from your tasks</h2></header>'+(tasks.length?'<div class="stack">'+tasks.map(t=>'<div class="note"><span>'+esc(t.title)+'</span><small>'+esc(when(t.due))+'</small></div>').join('')+'</div>':'<p class="empty">No task reminders ahead.</p>')+'</section>'+
    '<section class="card"><header class="card-head">'+icon('phone',21,1.8)+'<h2>How reminders reach you</h2></header><p class="status-line '+(state==='granted'?'ok':'')+'"><i></i>'+(state==='granted'?'This device may show notifications while LUMI is open.':state==='denied'?'Notifications are blocked. Allow them for this site in your browser settings.':state==='none'?'This browser cannot show notifications.':'Notifications are not turned on yet.')+'</p>'+
      (state==='default'?'<button type="button" class="btn primary" id="notify">Turn on notifications</button>':'')+'<p class="muted">To be reminded while LUMI is closed, set up background reminders.</p><button type="button" class="link" data-tab="settings" data-section="background">Background reminders'+icon('chevron-right',14)+'</button></section></div></div>'
}
export async function remindersClick(b,ctx){
  const d=b.dataset,find=id=>ctx.records().find(x=>x.id===id&&x.type==='reminder'&&!x.deleted)
  const change=async(r,data)=>ctx.save([{...r,updatedAt:Math.max(Date.now(),r.updatedAt+1),data:{...r.data,...data}}])
  if(d.snooze){
    const r=find(d.snooze);if(!r)return true
    const dueAt=Date.now()+600000
    await change(r,{dueAt,day:localDay(new Date(dueAt))});toast('I’ll remind you at '+prettyTime(dueAt));return true
  }
  if(d.done){const r=find(d.done);if(r){await change(r,{done:!r.data.done});if(!r.data.done)cheer()}return true}
  if(d.removeReminder){
    const r=find(d.removeReminder)
    if(r){await ctx.remove([r]);toast('Reminder deleted',{action:'Undo',onAction:()=>void ctx.restore([r])})}
    return true
  }
  if(b.id==='notify'){
    if(!('Notification'in window)){toast('This browser cannot show notifications.',{error:true});return true}
    const result=await Notification.requestPermission()
    toast(result==='granted'?'Notifications are on for this device.':'Notifications were not allowed.',{error:result!=='granted'});ctx.render();return true
  }
  return false
}
export async function remindersSubmit(form,_submitter,ctx){
  if(form.id!=='reminder-form')return false
  const f=Object.fromEntries(new FormData(form)),dueAt=Date.parse(f.due)
  if(!Number.isFinite(dueAt))throw Error('Choose a valid date and time.')
  await ctx.save([make('reminder',{day:localDay(new Date(dueAt)),title:f.title.trim(),dueAt,done:false})])
  form.reset();toast('Reminder set for '+when(dueAt));return true
}
