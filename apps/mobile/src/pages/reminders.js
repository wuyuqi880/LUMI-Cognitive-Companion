// Reminders shared between devices, plus what is due next from tasks.
import {make,localDay} from '../store.js'
import {mobileReminderCandidates} from '../reminder-schedule.mjs'
import {cheer,livingPortrait} from '../companion.js'
import {esc,icon,localInput,prettyDay,prettyTime,toast} from '../ui.js'

const when=n=>(localDay(new Date(n))===localDay()?'Today':prettyDay(n))+' · '+prettyTime(n)
const permission=()=>!('Notification'in window)?'none':Notification.permission
const dayName=day=>{const next=new Date();next.setDate(next.getDate()+1);return day===localDay()?'Today':day===localDay(next)?'Tomorrow':prettyDay(day,{weekday:'long'})}
/** “10:30” and “PM” are set apart, so that the hour is what the eye finds first. */
const hour=at=>{const [time,half]=prettyTime(at).split(/\s/);return '<time><b>'+time+'</b>'+(half??'')+'</time>'}
/** One place to write a reminder, then everything that will ring, day by day. The same page as on Windows. */
export function remindersPage(ctx){
  const now=Date.now(),state=permission(),tasks=ctx.records().filter(r=>r.type==='task'),taskOf=key=>{const [,due,...id]=String(key).split(':').reverse();return {due:+due,id:tasks.find(r=>r.id===id.reverse().join(':'))?.data.task?.id}}
  const rows=ctx.records().filter(r=>r.type==='reminder'&&!r.deleted).sort((a,b)=>a.data.dueAt-b.data.dueAt),done=rows.filter(r=>r.data.done)
  const own=r=>'<article class="ring'+(r.data.done?' is-done':'')+'" data-key="reminder-'+esc(r.id)+'">'+hour(r.data.dueAt)+'<div><strong>'+esc(r.data.title)+'</strong><small>'+(r.data.done?'Done':r.data.dueAt<now?'Past due, written by you':'Written by you')+'</small></div>'+
    '<div class="ring-keys">'+(r.data.done?'':'<button type="button" class="btn soft small" data-snooze="'+esc(r.id)+'">In 10 min</button>')+'<button type="button" class="btn soft small" data-done="'+esc(r.id)+'">'+icon(r.data.done?'undo':'tick',15,2.6)+(r.data.done?'Bring back':'Done')+'</button><button type="button" class="icon-btn small danger" data-remove-reminder="'+esc(r.id)+'" aria-label="Delete '+esc(r.data.title)+'">'+icon('trash',16)+'</button></div></article>'
  const early=(due,at)=>{const m=Math.round((due-at)/60000);return m<60?m+' min':m<1440?m/60+(m===60?' hour':' hours'):m/1440+(m===1440?' day':' days')}
  const task=t=>{const {id,due}=taskOf(t.key);return '<article class="ring" data-key="next-'+esc(t.key)+'">'+hour(t.due)+'<div><strong>'+esc(t.title)+'</strong><small>'+(due>t.due?'Due '+(localDay(new Date(due))===localDay(new Date(t.due))?'':dayName(localDay(new Date(due)))+' ')+'at '+prettyTime(due)+', rings '+early(due,t.due)+' before':'Due now, from your tasks')+'</small></div><div class="ring-keys"><button type="button" class="link open-task" data-edit-task="'+esc(id)+'" aria-label="Open '+esc(t.title)+'"><span class="wide-only">Open task</span>'+icon('chevron-right',15)+'</button></div></article>'}
  const coming=[...rows.filter(r=>!r.data.done).map(r=>({at:r.data.dueAt,html:own(r)})),...mobileReminderCandidates(tasks).filter(r=>r.due>now).slice(0,8).map(t=>({at:t.due,html:task(t)}))].sort((a,b)=>a.at-b.at)
  const dates=[...new Set(coming.map(c=>localDay(new Date(c.at))))]
  return '<div class="rings-page"><section class="card new-ring"><header class="card-head">'+icon('bell',24,1.8)+'<h1>Reminders</h1></header><form id="reminder-form"><input name="title" maxlength="200" required placeholder="What should I remind you about?" aria-label="What to remember"><input name="due" type="datetime-local" required aria-label="When" value="'+esc(localInput(new Date(Math.ceil((now+1800000)/900000)*900000)))+'"><button class="btn primary">'+icon('plus',17)+'Add</button></form></section>'+
    '<div class="ring-columns"><section class="card ring-days" aria-label="Coming up">'+dates.map(d=>'<div class="ring-day" data-key="day-'+d+'"><h2>'+dayName(d)+'<span>'+prettyDay(d,{month:'long',day:'numeric'})+'</span></h2>'+coming.filter(c=>localDay(new Date(c.at))===d).map(c=>c.html).join('')+'</div>').join('')+(coming.length?'':'<p class="empty">Nothing waiting. New reminders also appear in LUMI for Windows after a sync.</p>')+
      (done.length?'<details><summary>'+done.length+' done</summary>'+done.slice(-20).reverse().map(own).join('')+'</details>':'')+'</section>'+
    '<aside class="ring-side"><h2>How reminders reach you</h2><p class="status-line '+(state==='granted'?'ok':'')+'"><i></i>'+(state==='granted'?'This device may show notifications while LUMI is open.':state==='denied'?'Notifications are blocked. Allow them for this site in your browser settings.':state==='none'?'This browser cannot show notifications.':'Notifications are not turned on yet.')+'</p>'+
      (state==='default'?'<button type="button" class="btn primary" id="notify">Turn on notifications</button>':'')+'<button type="button" class="link" data-tab="settings" data-section="background">Reminders while LUMI is closed'+icon('chevron-right',14)+'</button><div class="post">'+livingPortrait()+'<p class="say">I bring you a letter when it is time.</p></div></aside></div></div>'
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
