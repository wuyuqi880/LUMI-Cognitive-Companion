import {useEffect,useState} from 'react'
import {whileVisible} from './while-visible'
import {makeDailyPlan,PLAN_PREFIX,type DailyTask,type DailyBlock,type PlanWindow} from '../../../shared/daily-plan'
import {activityDay,type Activity} from '../../../shared/activity'
import {growthLedger,growthAccessories,historyCSV,readGrowth,summarizeHistory,type GrowthPreference,type HistoryData} from '../../../shared/history'
import type {PlanItem} from '../../../shared/planner'
import type {JournalEntry} from '../../../shared/life'
import './daily-tools.css'

const time=(n:number)=>new Date(n).toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit'})
const minutes=(n:number)=>Math.round(n)+' min'
const duration=(n:number)=>n<60?minutes(n):Math.floor(n/60)+' h '+Math.round(n%60)+' m'
const errorText=(e:unknown)=>e instanceof Error?e.message:'Unable to complete this action.'

export function useHistoryDetails(active:boolean){
 const [habits,setHabits]=useState<PlanItem[]>([]),[journals,setJournals]=useState<JournalEntry[]>([]),[error,setError]=useState(''),[ready,setReady]=useState(false)
 useEffect(()=>{
  if(!active)return
  let live=true
  const load=()=>Promise.all([window.api.plannerList(),window.api.journalList()]).then(([h,j])=>{if(live){setHabits(h);setJournals(j);setError('');setReady(true)}}).catch(()=>{if(live)setError('Could not refresh history.')})
  void load();const stop=whileVisible(load,15000)
  window.addEventListener('lumi-sync-complete',load);window.addEventListener('lumi-history-changed',load)
  return()=>{live=false;stop();window.removeEventListener('lumi-sync-complete',load);window.removeEventListener('lumi-history-changed',load)}
 },[active])
 return {habits,journals,error,ready}
}
export function useGrowth(){
 const [value,setValue]=useState<GrowthPreference>(()=>readGrowth(localStorage.getItem('lumi-growth-v1')))
 function update(next:GrowthPreference){localStorage.setItem('lumi-growth-v1',JSON.stringify(next));setValue(next)}
 return {value,update}
}
type GrowthState=ReturnType<typeof useGrowth>
type GrowthScore=ReturnType<typeof growthLedger>
export function GrowthPanel({growth,score,today,celebrate}:{growth:GrowthState;score:GrowthScore;today:string;celebrate:()=>void}){
 const {value,update}=growth
 const accessory=growthAccessories.find(a=>a.id===value.accessory&&score.points>=a.points)
 return <section className="daily-tool growth-tool"><header><h3>Companion growth</h3><label className="growth-toggle"><input type="checkbox" checked={value.enabled} onChange={e=>update({...value,enabled:e.target.checked})}/> On</label></header>
  {value.enabled&&<><div className="growth-progress"><div><b>Level {score.level}</b><small>{score.points} stars · +{score.todayPoints} today</small></div><span aria-hidden="true">{accessory?.symbol||'\u2726'}</span></div><progress max={100} value={score.progress} aria-label="Progress to next level"/><small>{100-score.progress} stars to next level</small>
   <div className="growth-actions"><button disabled={value.checkins.includes(today)} onClick={()=>{update({...value,checkins:[...value.checkins,today]});if(value.animate)celebrate()}}>{value.checkins.includes(today)?'Checked in today':'Daily check-in +3'}</button>{value.checkins.includes(today)&&<button onClick={()=>update({...value,checkins:value.checkins.filter(d=>d!==today)})}>Undo</button>}</div>
   <label>Accessory<select value={accessory?.id??'none'} onChange={e=>update({...value,accessory:e.target.value})}>{growthAccessories.map(a=><option key={a.id} value={a.id} disabled={score.points<a.points}>{a.symbol} {a.label}{score.points<a.points?' ('+a.points+' stars)':''}</option>)}</select></label>
   <label className="growth-toggle"><input type="checkbox" checked={value.animate} onChange={e=>update({...value,animate:e.target.checked})}/> Celebration animations</label>
   <details><summary>How stars are earned</summary><p>10 per completed task · 5 per habit day · 2 per full 10 min of focus · 3 per check-in. Undo or deletion adjusts stars. No streak penalties.</p></details></>}
 </section>
}
export function SmartPlan({tasks,activities,today,now,quietStart,quietEnd,focusUntil,openTimeline}:{tasks:DailyTask[];activities:Activity[];today:string;now:number;quietStart?:string;quietEnd?:string;focusUntil?:string|null;openTimeline:()=>void}){
 const [from,setFrom]=useState('09:00'),[to,setTo]=useState('22:00'),[breakMinutes,setBreak]=useState(10)
 const [draft,setDraft]=useState<ReturnType<typeof makeDailyPlan>|null>(null),[blocks,setBlocks]=useState<DailyBlock[]>([]),[baseline,setBaseline]=useState(0),[error,setError]=useState(''),[message,setMessage]=useState(''),[busy,setBusy]=useState(false)
 const window:PlanWindow={day:today,from,to,breakMinutes,quietStart,quietEnd,focusUntil}
 const saved=activities.filter(a=>a.id.startsWith(PLAN_PREFIX)&&activityDay(a.start)===today).sort((a,b)=>a.start-b.start)
 function invalidate(){setDraft(null);setBlocks([]);setError('');setMessage('')}
 function generate(){try{const current=Date.now(),d=makeDailyPlan(tasks,activities,window,current);setDraft(d);setBlocks(d.blocks);setBaseline(makeDailyPlan(tasks,activities,window,current,true).minutes);setError('');setMessage('')}catch(e){setError(errorText(e))}}
 function adjust(i:number,key:'start'|'end',value:string){setBlocks(old=>old.map((b,j)=>j===i?{...b,[key]:Date.parse(today+'T'+value)}:b))}
 async function save(){if(busy)return;setBusy(true);setError('');try{await globalThis.window.api.dailyPlanConfirm(window,blocks);globalThis.window.dispatchEvent(new Event('lumi-history-changed'));setMessage('Plan saved to your timeline. Existing tasks and deadlines are unchanged.');setDraft(null);setBlocks([])}catch(e){setError(errorText(e))}finally{setBusy(false)}}
 useEffect(()=>{invalidate()},[today])
 return <section className="daily-tool smart-plan"><header><div><h2>Smart daily plan</h2><small>{new Date(now).toLocaleDateString('en-US',{weekday:'long',month:'short',day:'numeric'})} · Fuzzy priority + available time</small></div><button onClick={openTimeline}>Open timeline</button></header>
  <div className="daily-window"><label>From<input type="time" value={from} onChange={e=>{setFrom(e.target.value);invalidate()}}/></label><label>Until<input type="time" value={to} onChange={e=>{setTo(e.target.value);invalidate()}}/></label><label>Break (min)<input type="number" min="0" max="30" value={breakMinutes} onChange={e=>{setBreak(Number(e.target.value));invalidate()}}/></label><button className="daily-primary" disabled={busy} onClick={generate}>Generate plan</button></div>
  <small>Timed activities and focus sessions reserve time. Quiet hours are respected. Task deadlines are not moved.</small>
  {!!saved.length&&<details><summary>{saved.length} saved blocks today</summary>{saved.map(a=><div className="daily-plan-row" key={a.id}><span>{time(a.start)}–{time(a.end)}</span><strong>{a.title}</strong></div>)}</details>}
  {draft&&<><h3>Top priorities</h3>{draft.ranked.slice(0,3).map(r=><div className="daily-rank" key={r.task.id}><strong>{r.task.title}</strong><span>{r.overdue?'Overdue':r.priority} · {r.score.toFixed(1)}/100</span><small>{r.reason} · {r.rule}</small></div>)}{!draft.ranked.length&&<p>No pending tasks to plan.</p>}
   <h3>Proposed schedule</h3>{!blocks.length&&<p>No available time blocks. Try a different time window or review your tasks.</p>}{blocks.map((b,i)=><div key={i} className="daily-plan-row"><strong>{tasks.find(t=>t.id===b.taskId)?.title??'Task removed'}</strong><label><span className="daily-sr">Start</span><input aria-label={'Block '+(i+1)+' start'} type="time" value={Number.isFinite(b.start)?time(b.start):''} onChange={e=>adjust(i,'start',e.target.value)}/></label><label><span className="daily-sr">End</span><input aria-label={'Block '+(i+1)+' end'} type="time" value={Number.isFinite(b.end)?time(b.end):''} onChange={e=>adjust(i,'end',e.target.value)}/></label><button aria-label={'Remove block '+(i+1)} onClick={()=>setBlocks(old=>old.filter((_,j)=>i!==j))}>×</button></div>)}
   {!!draft.remaining.length&&<details><summary>Unscheduled work ({draft.remaining.reduce((n,r)=>n+r.minutes,0)} min at generation)</summary>{draft.remaining.map(r=><p key={r.taskId}>{tasks.find(t=>t.id===r.taskId)?.title}: {r.minutes} min remaining</p>)}</details>}
   <small>At generation: fuzzy plan {draft.minutes} min vs earliest-deadline baseline {baseline} min. This is a local comparison, not a performance study.</small><div className="daily-actions"><button className="daily-primary" disabled={busy||!blocks.length} onClick={()=>void save()}>Confirm selected blocks</button><button onClick={invalidate} disabled={busy}>Discard preview</button></div></>}
  {message&&<p role="status">{message}</p>}{error&&<p role="alert">{error}</p>}
 </section>
}
export function Insights({data,now,ready,error}:{data:HistoryData;now:number;ready:boolean;error:string}){
 const [period,setPeriod]=useState<'week'|'month'>('week')
 const summary=summarizeHistory(data,now,period),{total,days,moods}=summary
 const max=Math.max(1,...days.map(d=>d.focusMinutes))
 function download(){const url=URL.createObjectURL(new Blob([historyCSV(days)],{type:'text/csv;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download='LUMI-insights-'+summary.today+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
 return <section className="daily-tool insights-tool"><header><h2>My insights</h2><div className="daily-segment"><button aria-pressed={period==='week'} onClick={()=>setPeriod('week')}>7 days</button><button aria-pressed={period==='month'} onClick={()=>setPeriod('month')}>This month</button></div></header>
  <small>{summary.first} – {summary.today}</small>{error&&<p role="alert">{error}</p>}{!ready&&<small>Loading local history…</small>}
  <div className="daily-kpis"><div><b>{total.completed}</b><small>Tasks completed</small></div><div><b>{total.due?Math.round(total.dueDone/total.due*100)+'%':'—'}</b><small>Due tasks completed</small></div><div><b>{duration(total.focusMinutes)}</b><small>Focus time</small></div><div><b>{total.habits}</b><small>Habit check-offs</small></div><div><b>{total.water} mL</b><small>Water logged</small></div><div><b>{Object.values(moods).reduce((a,b)=>a+b,0)}</b><small>Mood days</small></div></div>
  <h3>Focus by day</h3><div className="daily-chart" role="group" aria-label="Daily focus minutes">{days.map(d=><div key={d.day} title={d.day+': '+minutes(d.focusMinutes)} aria-label={d.day+': '+minutes(d.focusMinutes)}><span style={{height:(100*d.focusMinutes/max)+'%'}}/><small>{d.day.slice(-2)}</small></div>)}</div>
  <details><summary>Daily breakdown</summary>{days.map(d=><div className="daily-breakdown" key={d.day}><span>{d.day}</span><small>{d.completed} done · {minutes(d.focusMinutes)} · {d.habits} habits · {d.water} mL</small></div>)}</details>
  <h3>Recorded moods</h3><div className="daily-moods">{Object.entries(moods).map(([m,n])=><span key={m}>{m} <b>{n}</b></span>)}{!Object.keys(moods).length&&<small>No mood entries in this period.</small>}</div>
  <small>Based on current saved records. Missing completion dates are excluded from daily completions{summary.missingCompletion?' ('+summary.missingCompletion+' older records)':''}. Mood history is not a medical assessment.</small><button onClick={download} disabled={!ready}>Export aggregate CSV</button>
 </section>
}
