import {makeDailyPlan,dailyActivities,PLAN_PREFIX} from '../../desktop/src/shared/daily-plan.ts'
import {activityDay} from '../../desktop/src/shared/activity.ts'
import {growthLedger,growthAccessories,historyCSV,readGrowth,summarizeHistory} from '../../desktop/src/shared/history.ts'
const e=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const t=n=>new Date(n).toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit'})
const min=n=>Math.round(n)+' min'
export function mobileHistory(records){
 const active=records.filter(r=>!r.deleted&&r.data)
 return {
 tasks:active.filter(r=>r.type==='task'&&r.data.task).map(r=>{const t=r.data.task;return {id:t.id,title:t.title,dueAt:t.due_at,importance:t.importance,workloadHours:t.workload_hours,status:t.status,completedAt:t.completed_at}}),
 activities:active.flatMap(r=>r.type==='activity'&&r.data.entry?[r.data.entry]:r.type==='water'?[{id:r.id,kind:'water',start:r.data.start??Date.parse(r.data.day+'T12:00'),end:r.data.start??Date.parse(r.data.day+'T12:00'),ml:r.data.ml,title:''}]:[]),
 habits:active.filter(r=>r.type==='plan'&&r.data.item).map(r=>r.data.item),
 journals:active.filter(r=>r.type==='journal').map(r=>({day:r.data.day,mood:r.data.mood||''}))
 }
}
let tool='',period='week',preview=null,blocks=[],planWindow=null,baseline=0,notice=''
let growth=readGrowth(localStorage.getItem('lumi-growth-v1'))
function setGrowth(v){growth=v;localStorage.setItem('lumi-growth-v1',JSON.stringify(v))}
function planPanel(data,day){
 const saved=data.activities.filter(a=>a.id.startsWith(PLAN_PREFIX)&&activityDay(a.start)===day).sort((a,b)=>a.start-b.start)
 return '<section class="card daily-mobile"><h2>Smart daily plan</h2><form id="smart-plan-form"><div class="daily-mobile-grid"><label>From<input type="time" name="from" value="'+e(planWindow?.from||'09:00')+'" required></label><label>Until<input type="time" name="to" value="'+e(planWindow?.to||'22:00')+'" required></label><label>Break (min)<input type="number" name="breakMinutes" min="0" max="30" value="'+(planWindow?.breakMinutes??10)+'" required></label><button class="primary">Generate plan</button></div></form><small>Uses saved tasks and timed activities; desktop-only quiet hours are not imported.</small>'+saved.map(a=>'<div class="row memo"><span>'+e(t(a.start)+'–'+t(a.end)+' '+a.title)+'</span><button data-daily-remove-saved="'+e(a.id)+'" aria-label="Remove saved plan block">×</button></div>').join('')+(preview?'<h3>Top priorities</h3>'+preview.ranked.slice(0,3).map(r=>'<div class="memo"><strong>'+e(r.task.title)+'</strong><small>'+e(r.reason+' · '+r.score.toFixed(1)+'/100 · '+r.rule)+'</small></div>').join('')+'<h3>Proposed schedule</h3>'+(!blocks.length?'<p>No available time blocks.</p>':'')+blocks.map((b,i)=>'<div class="daily-mobile-block"><strong>'+e(data.tasks.find(t=>t.id===b.taskId)?.title||'Task removed')+'</strong><input type="time" aria-label="Start time" data-block-start="'+i+'" value="'+t(b.start)+'"><input type="time" aria-label="End time" data-block-end="'+i+'" value="'+t(b.end)+'"><button data-daily-remove="'+i+'" aria-label="Remove proposal">×</button></div>').join('')+'<small>Unscheduled at generation: '+preview.remaining.reduce((n,r)=>n+r.minutes,0)+' min. Fuzzy plan '+preview.minutes+' min; earliest-deadline baseline '+baseline+' min.</small><div class="row"><button class="primary" data-daily-confirm '+(!blocks.length?'disabled':'')+'>Confirm blocks</button><button data-daily-discard>Discard</button></div>':'')+'<p role="status">'+e(notice)+'</p></section>'
}
function growthPanel(data,day,now){
 const score=growthLedger(data,growth.checkins,now)
 const accessory=growthAccessories.find(a=>a.id===growth.accessory&&score.points>=a.points)
 return '<section class="card daily-mobile"><div class="row"><h2>Companion growth</h2><button data-growth-toggle>'+ (growth.enabled?'Turn off':'Turn on')+'</button></div>'+(growth.enabled?'<div class="daily-growth-head '+(growth.animate?'daily-growth-animate':'')+'"><strong>Level '+score.level+'</strong><span>'+e(accessory?.symbol||'\u2726')+'</span></div><small>'+score.points+' stars · +'+score.todayPoints+' today</small><progress max="100" value="'+score.progress+'" aria-label="Level progress"></progress><div class="row"><button data-growth-checkin '+(growth.checkins.includes(day)?'disabled':'')+'>'+(growth.checkins.includes(day)?'Checked in today':'Check in +3')+'</button>'+(growth.checkins.includes(day)?'<button data-growth-undo>Undo</button>':'')+'</div><label>Accessory<select id="growth-accessory">'+growthAccessories.map(a=>'<option value="'+a.id+'" '+(a.id===(accessory?.id||'none')?'selected':'')+' '+(score.points<a.points?'disabled':'')+'>'+e(a.symbol+' '+a.label+(score.points<a.points?' ('+a.points+' stars)':''))+'</option>').join('')+'</select></label><button data-growth-animate>Celebrations: '+(growth.animate?'On':'Off')+'</button><small>10 stars per task, 5 per habit day, 2 per 10 min focus, 3 per check-in. Undo adjusts stars. Check-ins and accessory choices are device-local.</small>':'')+'</section>'
}
function insightPanel(data,now){
 const s=summarizeHistory(data,now,period),v=s.total,max=Math.max(1,...s.days.map(d=>d.focusMinutes))
 return '<section class="card daily-mobile"><div class="row"><h2>My insights</h2><button data-insight-period="'+(period==='week'?'month':'week')+'">'+(period==='week'?'7 days':'This month')+'</button></div><small>'+s.first+' – '+s.today+'</small><div class="daily-mobile-kpis">'+[[v.completed,'Tasks completed'],[v.due?Math.round(v.dueDone/v.due*100)+'%':'—','Due tasks completed'],[min(v.focusMinutes),'Focus time'],[v.habits,'Habit check-offs'],[v.water+' mL','Water logged'],[Object.values(s.moods).reduce((a,b)=>a+b,0),'Mood days']].map(([n,label])=>'<div><strong>'+e(n)+'</strong><small>'+label+'</small></div>').join('')+'</div><h3>Focus by day</h3><div class="daily-mobile-chart">'+s.days.map(d=>'<div aria-label="'+d.day+' '+min(d.focusMinutes)+'"><span style="height:'+100*d.focusMinutes/max+'%"></span><small>'+d.day.slice(-2)+'</small></div>').join('')+'</div><details><summary>Daily breakdown</summary>'+s.days.map(d=>'<small>'+d.day+' · '+d.completed+' done · '+min(d.focusMinutes)+' · '+d.habits+' habits · '+d.water+' mL</small>').join('')+'</details><h3>Recorded moods</h3><div class="row">'+(Object.entries(s.moods).map(([m,n])=>'<span class="memo">'+e(m)+' '+n+'</span>').join('')||'<small>No mood entries.</small>')+'</div><small>Current local records only. Missing completion dates are excluded from daily completions. Not a medical assessment.</small><button data-insight-export>Export aggregate CSV</button></section>'
}
export function dailyMobileMarkup(records,day){
 const now=Date.now(),data=mobileHistory(records),score=growthLedger(data,growth.checkins,now)
 return '<section class="card daily-mobile-shortcuts"><div class="row">'+[['plan','Smart plan'],['growth',growth.enabled?'Companion · Lv '+score.level:'Growth'],['insights','My insights']].map(([key,label])=>'<button data-daily-tool="'+key+'" aria-expanded="'+(tool===key)+'">'+label+'</button>').join('')+'</div></section>'+(tool==='plan'?planPanel(data,day):tool==='growth'?growthPanel(data,day,now):tool==='insights'?insightPanel(data,now):'')
}
function readBlocks(day){return blocks.map((b,i)=>({...b,start:Date.parse(day+'T'+(document.querySelector('[data-block-start="'+i+'"]')?.value||t(b.start))),end:Date.parse(day+'T'+(document.querySelector('[data-block-end="'+i+'"]')?.value||t(b.end)))}))}
export function dailyMobileGenerate(form,records,day){try{const f=Object.fromEntries(new FormData(form));planWindow={day,from:f.from,to:f.to,breakMinutes:Number(f.breakMinutes)};const data=mobileHistory(records),now=Date.now();preview=makeDailyPlan(data.tasks,data.activities,planWindow,now);blocks=preview.blocks;baseline=makeDailyPlan(data.tasks,data.activities,planWindow,now,true).minutes;notice=''}catch(err){notice=err.message;preview=null;blocks=[]}}
export async function dailyMobileClick(b,{records,day,all,applySync,make,tombstone,reload,render}){
 const d=b.dataset,data=mobileHistory(records)
 if(d.dailyTool){tool=tool===d.dailyTool?'':d.dailyTool;render();return true}
 if('dailyRemove'in d){blocks=readBlocks(day).filter((_,i)=>i!==Number(d.dailyRemove));render();return true}
 if('dailyDiscard'in d){preview=null;blocks=[];notice='';render();return true}
 if('dailyConfirm'in d){b.disabled=true;try{const edited=readBlocks(day),fresh=await all(),h=mobileHistory(fresh),rows=dailyActivities(h.tasks,h.activities,planWindow,edited,Date.now(),()=>crypto.randomUUID().slice(0,8));await applySync(fresh,[...fresh,...rows.map(a=>make('activity',{day:activityDay(a.start),entry:a},'activity:'+a.id))]);preview=null;blocks=[];notice='Plan saved.';await reload()}catch(err){notice=err.message;render()}return true}
 if(d.dailyRemoveSaved){const r=records.find(r=>r.id==='activity:'+d.dailyRemoveSaved);if(r&&confirm('Remove this planned block?')){try{const fresh=await all(),current=fresh.find(x=>x.id===r.id);if(current&&!current.deleted)await applySync(fresh,fresh.map(x=>x.id===current.id?tombstone(x):x));await reload()}catch(err){notice=err.message;render()}}return true}
 if('growthToggle'in d){setGrowth({...growth,enabled:!growth.enabled});render();return true}
 if('growthCheckin'in d||'growthUndo'in d){setGrowth({...growth,checkins:'growthUndo'in d?growth.checkins.filter(x=>x!==day):[...new Set([...growth.checkins,day])]});render();return true}
 if('growthAnimate'in d){setGrowth({...growth,animate:!growth.animate});render();return true}
 if(d.insightPeriod){period=d.insightPeriod;render();return true}
 if('insightExport'in d){const s=summarizeHistory(data,Date.now(),period),url=URL.createObjectURL(new Blob([historyCSV(s.days)],{type:'text/csv;charset=utf-8'})),a=document.createElement('a');a.href=url;a.download='LUMI-insights-'+s.today+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);return true}
 return false
}
export function dailyMobileChange(target,records){if(target.id!=='growth-accessory')return false;const score=growthLedger(mobileHistory(records),growth.checkins,Date.now());if(growthAccessories.some(a=>a.id===target.value&&a.points<=score.points))setGrowth({...growth,accessory:target.value});return true}
