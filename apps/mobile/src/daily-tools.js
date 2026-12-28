// Smart daily plan, companion growth and insights. The planning, scoring and history rules are
// the shared desktop modules; this file only presents them.
import {makeDailyPlan,dailyActivities,PLAN_PREFIX} from '../../desktop/src/shared/daily-plan.ts'
import {activityDay} from '../../desktop/src/shared/activity.ts'
import {growthLedger,growthAccessories,historyCSV,readGrowth,summarizeHistory} from '../../desktop/src/shared/history.ts'
import {activitiesOf,plansOf,tasksOf} from './task-records.mjs'
import {applySync,make,tombstone} from './store.js'
import {cheer} from './companion.js'
import {ask,errorText,esc,icon,minutesText,prettyDay,priorityClass,toast} from './ui.js'

const clock=n=>new Date(n).toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit'})
export function mobileHistory(records){
  return {
    tasks:tasksOf(records),activities:activitiesOf(records),habits:plansOf(records),
    journals:records.filter(r=>r.type==='journal'&&!r.deleted&&r.data).map(r=>({day:r.data.day,mood:r.data.mood||''}))
  }
}
let tool='',period='week',preview=null,blocks=[],planWindow=null,baseline=0,notice=''
let growth=readGrowth(localStorage.getItem('lumi-growth-v1'))
function setGrowth(next){growth=next;localStorage.setItem('lumi-growth-v1',JSON.stringify(next))}
export const showTool=name=>{tool=name}
export function mobileGrowth(records){
  const score=growthLedger(mobileHistory(records),growth.checkins,Date.now())
  return {
    ...score,enabled:growth.enabled,next:growthAccessories.find(a=>a.points>score.points)?.points,
    charm:growth.enabled?growthAccessories.find(a=>a.id===growth.accessory&&a.points<=score.points)?.symbol:''
  }
}
const head=(name,title,side='')=>'<header class="card-head">'+icon(name,21,1.8)+'<h2>'+title+'</h2>'+side+'</header>'

function planPanel(data,day){
  const saved=data.activities.filter(a=>a.id.startsWith(PLAN_PREFIX)&&activityDay(a.start)===day).sort((a,b)=>a.start-b.start)
  const time=(name,label,value)=>'<label class="field">'+label+'<input type="time" name="'+name+'" value="'+esc(value)+'" required></label>'
  return '<section class="card tool" data-key="tool-plan">'+head('list','Smart daily plan')+'<form id="smart-plan-form"><div class="plan-window">'+time('from','From',planWindow?.from||'09:00')+time('to','Until',planWindow?.to||'22:00')+'<label class="field">Break (min)<input type="number" name="breakMinutes" min="0" max="30" inputmode="numeric" value="'+(planWindow?.breakMinutes??10)+'" required></label><button class="btn primary">Generate plan</button></div></form>'+
    '<small>Fits your pending tasks around timed activities and focus. Deadlines are never moved.</small>'+
    (saved.length?'<h3>Planned today</h3><div class="stack">'+saved.map(a=>'<div class="note split" data-key="saved-'+esc(a.id)+'"><span>'+esc(a.title.replace(/^Plan: /,''))+'</span><small>'+clock(a.start)+' – '+clock(a.end)+'</small><button type="button" class="icon-btn small" data-daily-remove-saved="'+esc(a.id)+'" aria-label="Remove planned block">'+icon('close',14)+'</button></div>').join('')+'</div>':'')+
    (preview?'<h3>Top priorities</h3><ol class="ranked">'+preview.ranked.slice(0,3).map(r=>'<li><strong>'+esc(r.task.title)+'</strong><span class="'+(r.overdue?'pill overdue':priorityClass(r.priority))+'">'+esc(r.overdue?'Overdue':r.priority)+'</span><small>'+r.score.toFixed(1)+'/100 · '+esc(r.reason)+'</small></li>').join('')+'</ol>'+(preview.ranked.length?'':'<p class="empty">No pending tasks to plan.</p>')+
      '<h3>Proposed schedule</h3>'+(blocks.map((b,i)=>'<div class="plan-block" data-key="block-'+i+'-'+esc(b.taskId)+'"><strong>'+esc(data.tasks.find(t=>t.id===b.taskId)?.title||'Task removed')+'</strong><input type="time" aria-label="Start time" data-block-start="'+i+'" value="'+clock(b.start)+'"><input type="time" aria-label="End time" data-block-end="'+i+'" value="'+clock(b.end)+'"><button type="button" class="icon-btn small" data-daily-remove="'+i+'" aria-label="Remove proposal">'+icon('close',14)+'</button></div>').join('')||'<p class="empty">No free time in this window. Try a longer one.</p>')+
      '<small>Left over: '+preview.remaining.reduce((n,r)=>n+r.minutes,0)+' min. This plan places '+preview.minutes+' min; going by earliest deadline would place '+baseline+' min.</small><div class="inline"><button type="button" class="btn primary" data-daily-confirm'+(blocks.length?'':' disabled')+'>Add to timeline</button><button type="button" class="btn" data-daily-discard>Discard</button></div>':'')+
    '<p class="notice'+(/saved/i.test(notice)?' ok':' warn')+'" role="status"'+(notice?'':' hidden')+'>'+esc(notice)+'</p></section>'
}
function growthPanel(records,day){
  const score=mobileGrowth(records),accessory=growthAccessories.find(a=>a.id===growth.accessory&&score.points>=a.points),checked=growth.checkins.includes(day)
  const toggle=(name,on,label)=>'<button type="button" class="toggle" role="switch" aria-checked="'+on+'" data-growth-'+name+'><span>'+label+'</span><i></i></button>'
  return '<section class="card tool" data-key="tool-growth">'+head('star','Companion growth')+toggle('toggle',growth.enabled,'Collect stars')+
    (growth.enabled?'<div class="growth"><strong>Level '+score.level+'</strong><span aria-hidden="true">'+esc(accessory?.symbol||'✦')+'</span></div><progress max="100" value="'+score.progress+'" aria-label="Progress to the next level"></progress><small>'+score.points+' stars · +'+score.todayPoints+' today · '+(100-score.progress)+' to the next level</small>'+
      '<div class="inline"><button type="button" class="btn primary" data-growth-checkin'+(checked?' disabled':'')+'>'+(checked?'Checked in today':'Check in +3')+'</button>'+(checked?'<button type="button" class="btn" data-growth-undo>Undo</button>':'')+'</div>'+
      '<label class="field">Accessory<select id="growth-accessory">'+growthAccessories.map(a=>'<option value="'+a.id+'"'+(a.id===(accessory?.id||'none')?' selected':'')+(score.points<a.points?' disabled':'')+'>'+esc((a.symbol+' '+a.label).trim()+(score.points<a.points?' ('+a.points+' stars)':''))+'</option>').join('')+'</select></label>'+toggle('animate',growth.animate,'Celebration animations')+
      '<details><summary>How stars are earned</summary><p class="muted">10 for a finished task, 5 for a habit day, 2 for every 10 minutes of focus, 3 for a check-in. Undoing takes them back. Missing a day costs nothing. Check-ins and the accessory stay on this device.</p></details>':'')+'</section>'
}
function insightPanel(data){
  const s=summarizeHistory(data,Date.now(),period),v=s.total,max=Math.max(1,...s.days.map(d=>d.focusMinutes))
  const facts=[[v.completed,'Tasks completed'],[v.due?Math.round(v.dueDone/v.due*100)+'%':'—','Due tasks completed'],[minutesText(v.focusMinutes),'Focus time'],[v.habits,'Habit check-offs'],[v.water+' mL','Water logged'],[Object.values(s.moods).reduce((a,b)=>a+b,0),'Mood days']]
  return '<section class="card tool" data-key="tool-insights">'+head('chart','My insights','<div class="segments small" role="group" aria-label="Period">'+[['week','7 days'],['month','This month']].map(([id,label])=>'<button type="button" data-insight-period="'+id+'" aria-pressed="'+(period===id)+'">'+label+'</button>').join('')+'</div>')+
    '<small>'+esc(prettyDay(s.first,{month:'short',day:'numeric'})+' – '+prettyDay(s.today,{month:'short',day:'numeric'}))+'</small><div class="facts">'+facts.map(([n,label])=>'<div><strong>'+esc(n)+'</strong><small>'+label+'</small></div>').join('')+'</div>'+
    '<h3>Focus by day</h3><div class="focus-chart'+(s.days.length>14?' dense':'')+'" role="img" aria-label="'+esc(s.days.map(d=>prettyDay(d.day,{month:'short',day:'numeric'})+' '+minutesText(d.focusMinutes)).join(', '))+'">'+s.days.map(d=>'<div title="'+esc(prettyDay(d.day)+': '+minutesText(d.focusMinutes))+'"><span style="height:'+100*d.focusMinutes/max+'%"></span><small>'+d.day.slice(-2)+'</small></div>').join('')+'</div>'+
    '<details><summary>Daily breakdown</summary><div class="breakdown">'+s.days.map(d=>'<div><span>'+esc(prettyDay(d.day))+'</span><small>'+d.completed+' done · '+minutesText(d.focusMinutes)+' · '+d.habits+' habits · '+d.water+' mL</small></div>').join('')+'</div></details>'+
    '<h3>Recorded moods</h3><div class="chips">'+(Object.entries(s.moods).map(([m,n])=>'<span class="chip">'+esc(m)+' '+n+'</span>').join('')||'<small>No mood entries in this period.</small>')+'</div><button type="button" class="btn" data-insight-export>'+icon('download',15)+'Export totals (CSV)</button><small>From the records on this device. Not a medical assessment.</small></section>'
}
export function dailyMobileMarkup(records,day){
  const data=mobileHistory(records),score=mobileGrowth(records)
  return '<div class="shortcuts">'+[['plan','list','Smart plan'],['growth','star',growth.enabled?'Companion · Lv '+score.level:'Companion growth'],['insights','chart','My insights']].map(([key,name,label])=>'<button type="button" class="btn" data-daily-tool="'+key+'" aria-expanded="'+(tool===key)+'">'+icon(name,17,1.8)+'<span>'+label+'</span></button>').join('')+'</div>'+
    (tool==='plan'?planPanel(data,day):tool==='growth'?growthPanel(records,day):tool==='insights'?insightPanel(data):'')
}
const field=(name,i,fallback)=>document.querySelector('[data-block-'+name+'="'+i+'"]')?.value||clock(fallback)
const readBlocks=day=>blocks.map((b,i)=>({...b,start:Date.parse(day+'T'+field('start',i,b.start)),end:Date.parse(day+'T'+field('end',i,b.end))}))
export function dailyMobileGenerate(form,records,day){
  try{
    const f=Object.fromEntries(new FormData(form)),data=mobileHistory(records),now=Date.now()
    planWindow={day,from:f.from,to:f.to,breakMinutes:Number(f.breakMinutes)}
    preview=makeDailyPlan(data.tasks,data.activities,planWindow,now);blocks=preview.blocks
    baseline=makeDailyPlan(data.tasks,data.activities,planWindow,now,true).minutes;notice=''
  }catch(err){notice=errorText(err);preview=null;blocks=[]}
}
export async function dailyMobileClick(b,ctx){
  const d=b.dataset,records=ctx.records(),day=activityDay(Date.now())
  if(d.dailyTool){tool=tool===d.dailyTool?'':d.dailyTool;ctx.render();return true}
  if('dailyRemove'in d){blocks=readBlocks(day).filter((_,i)=>i!==Number(d.dailyRemove));ctx.render();return true}
  if('dailyDiscard'in d){preview=null;blocks=[];notice='';ctx.render();return true}
  if('dailyConfirm'in d){
    b.disabled=true
    try{
      // Checked again against what is stored now, then written in one guarded transaction.
      const fresh=await ctx.all(),h=mobileHistory(fresh)
      const rows=dailyActivities(h.tasks,h.activities,planWindow,readBlocks(day),Date.now(),()=>crypto.randomUUID().slice(0,8))
      await applySync(fresh,[...fresh,...rows.map(a=>make('activity',{day:activityDay(a.start),entry:a},'activity:'+a.id))])
      preview=null;blocks=[];notice='Plan saved.';await ctx.reload()
    }catch(err){notice=errorText(err);ctx.render()}
    b.disabled=false
    return true
  }
  if(d.dailyRemoveSaved){
    const r=records.find(x=>x.id==='activity:'+d.dailyRemoveSaved&&!x.deleted)
    if(r&&await ask({title:'Remove this planned block?',text:'The task itself and its deadline stay as they are.',confirm:'Remove block'})){await ctx.save([tombstone(r)]);notice='';ctx.render()}
    return true
  }
  if('growthToggle'in d){setGrowth({...growth,enabled:!growth.enabled});ctx.render();return true}
  if('growthCheckin'in d||'growthUndo'in d){
    const undo='growthUndo'in d
    setGrowth({...growth,checkins:undo?growth.checkins.filter(x=>x!==day):[...new Set([...growth.checkins,day])]})
    if(!undo&&growth.animate)cheer()
    ctx.render();return true
  }
  if('growthAnimate'in d){setGrowth({...growth,animate:!growth.animate});ctx.render();return true}
  if(d.insightPeriod){period=d.insightPeriod;ctx.render();return true}
  if('insightExport'in d){
    const s=summarizeHistory(mobileHistory(records),Date.now(),period),url=URL.createObjectURL(new Blob([historyCSV(s.days)],{type:'text/csv;charset=utf-8'})),a=document.createElement('a')
    a.href=url;a.download='LUMI-insights-'+s.today+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);toast('Totals exported. No private text is included.');return true
  }
  return false
}
export function dailyMobileChange(target,records){
  if(target.id!=='growth-accessory')return false
  const {points}=mobileGrowth(records)
  if(growthAccessories.some(a=>a.id===target.value&&a.points<=points)){setGrowth({...growth,accessory:target.value});cheer()}
  return true
}
