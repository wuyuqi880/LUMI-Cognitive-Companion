import { useEffect, useState } from 'react'
import {whileVisible} from './while-visible'
import { activityDay, dayLog, shiftDay, type Activity } from '../../../shared/activity'
import { moodEmoji, type JournalEntry } from '../../../shared/life'
import { TaskCheck, workflowOf, type ProductivityTask } from './Productivity'
import { Icon } from './Icon'
import './activity.css'
import {CalendarExchange} from './CalendarExchange'
import {allDayActivity} from '../../../shared/calendar-ics'

export function useActivities(active:boolean){
  const [entries,setEntries]=useState<Activity[]>([])
  const [error,setError]=useState('')
  const [busy,setBusy]=useState(false)
  const [clock,setClock]=useState(Date.now)
  useEffect(()=>{
    if(!active)return
    let live=true
    setClock(Date.now())
    setBusy(true)
    window.api.activityList().then(rows=>{if(live){setEntries(rows);setError('')}})
      .catch(()=>{if(live)setError('Unable to read activity history.')})
      .finally(()=>{if(live)setBusy(false)})
    const refresh=()=>{void window.api.activityList().then(rows=>{if(live)setEntries(rows)}).catch(()=>{if(live)setError('Unable to refresh activity history.')})}
    window.addEventListener('lumi-sync-complete',refresh)
    window.addEventListener('lumi-history-changed',refresh)
    const stop=whileVisible(()=>setClock(Date.now()),10000)
    return ()=>{live=false;stop();window.removeEventListener('lumi-sync-complete',refresh);window.removeEventListener('lumi-history-changed',refresh)}
  },[active])
  async function change(value:Partial<Activity>|string):Promise<boolean>{
    if(busy)return false
    setBusy(true)
    try{
      setEntries(await (typeof value==='string'?window.api.activityRemove(value):window.api.activityAdd(value)))
      setClock(Date.now())
      setError('')
      return true
    }catch{setError('Could not update your log. Please try again.');return false}
    finally{setBusy(false)}
  }
  return {entries,clock,busy,error,change}
}
export type ActivityLog=ReturnType<typeof useActivities>
type Log=ActivityLog
const time=(t:number)=>new Date(t).toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit'})
const duration=(ms:number)=>ms===0?'0 min':ms<60000?Math.floor(ms/1000)+' sec':Math.floor(ms/60000)+' min'

/** The glass that fills with the day's water; shared by Home and the calendar. */
export function WaterGlass({percent}:{percent:number}):React.JSX.Element {
  return <svg className="lc-glass" width="92" height="104" viewBox="0 0 100 110" aria-label={Math.round(percent)+'% of daily goal'} role="img">
      <defs><clipPath id="cup"><path d="M15 17 Q50 28 85 17 L75 91 Q50 104 25 91Z"/></clipPath></defs>
      <ellipse cx="50" cy="98" rx="32" ry="5" fill="#e8e3f3"/>
      <path d="M12 13 L23 93 Q50 106 77 93 L88 13" stroke="var(--u6-accent, #998bbd)" fill="#f6fbff" strokeWidth="2"/>
      <g clipPath="url(#cup)"><g className="u3-fill" style={{transform:'translateY('+(103-percent*.8)+'px)'}}>
        <path fill="#9ed6ee" d="M0 0Q25 -8 50 0T100 0V100H0Z"/>
        <path fill="#64add7" opacity=".5" d="M0 4Q25 12 50 4T100 4V100H0Z"/>
        <circle cx="41" cy="17" r="3" fill="white"/><circle cx="58" cy="30" r="2" fill="white"/>
      </g></g>
      <ellipse cx="50" cy="13" rx="38" ry="8" fill="#eef5ff" stroke="var(--u6-accent, #998bbd)" strokeWidth="2"/>
      <path d="M25 27L30 63" stroke="white" strokeWidth="5" strokeLinecap="round"/>

  </svg>
}

type TimedTask=ProductivityTask & {completedAt?:string}
type Props<T>={tasks:T[];log:Log;day:string;today:string;select:(date:Date)=>void;onCheck:(t:T)=>void;onOpen:(t:T)=>void;journals?:JournalEntry[];onJournal?:()=>void}
export function DailyTimeline<T extends TimedTask>({tasks,log,day,today,select,onCheck,onOpen,journals=[],onJournal}:Props<T>):React.JSX.Element {
  const [weekly,setWeekly]=useState(false)
  const [adding,setAdding]=useState(false)
  const [title,setTitle]=useState('')
  const [start,setStart]=useState('09:00')
  const [end,setEnd]=useState('')
  const first=shiftDay(day,-new Date(day+'T12:00').getDay())
  const week=Array.from({length:7},(_,i)=>{
    const key=shiftDay(first,i)
    const daily=dayLog(log.entries,key,log.clock)
    const due=tasks.filter(t=>activityDay(Date.parse(t.dueAt))===key)
    const completed=tasks.filter(t=>t.status==='completed'&&activityDay(Date.parse(t.completedAt??t.dueAt))===key)
    return {...daily,key,due,completed,journal:journals.find(j=>j.day===key)}
  })
  const selected=week.find(d=>d.key===day)!
  const stats=weekly?week:[selected]
  const jump=(key:string)=>select(new Date(key+'T12:00'))
  const rows:{at:number;task?:T;entry?:Activity;journal?:JournalEntry}[]=[
    ...selected.rows.map(entry=>({entry,at:entry.start})),
    ...(selected.journal?[{journal:selected.journal,at:selected.journal.updatedAt&&activityDay(selected.journal.updatedAt)===day?selected.journal.updatedAt:Date.parse(day+"T20:00")}]:[]),
    ...selected.due.filter(t=>!t.completedAt||activityDay(Date.parse(t.completedAt))!==day).map(task=>({task,at:Date.parse(task.dueAt)})),
    ...selected.completed.filter(t=>!!t.completedAt).map(task=>({task,at:Date.parse(task.completedAt!)}))
  ]
  const begin=Date.parse(day+'T'+start),finish=end?Date.parse(day+'T'+end):begin
  return <div className="u3 lp-timeline">
    <header><strong>{new Date(day+'T12:00').toLocaleDateString('en-US',{weekday:'long',month:'short',day:'numeric'})}</strong>
      <button onClick={()=>jump(shiftDay(day,-7))} aria-label="Previous week"><Icon name="chevron-left" size={16}/></button>
      <button onClick={()=>jump(today)}>Today</button>
      <button onClick={()=>jump(shiftDay(day,7))} aria-label="Next week"><Icon name="chevron-right" size={16}/></button>
    </header>
    <div className="u3-week">{week.map(d=><button key={d.key} aria-label={d.key} aria-pressed={day===d.key} onClick={()=>jump(d.key)}>
      <small>{new Date(d.key+'T12:00').toLocaleDateString('en-US',{weekday:'short'})}</small>
      <b>{Number(d.key.slice(-2))}</b>
      <span>{!!(d.due.length+d.completed.length)&&<i/>}{d.journal&&<i className="journal-dot"/>}{d.water>0&&<i className="blue"/>}{d.focus>0&&<i className="green"/>}{d.rows.some(r=>r.kind==='activity')&&<i className="gold"/>}</span>
    </button>)}</div>
    <div className="u3-stats">
      <button aria-pressed={!weekly} onClick={()=>setWeekly(false)}>Day</button>
      <button aria-pressed={weekly} onClick={()=>setWeekly(true)}>Week</button>
      <span>{stats.reduce((n,d)=>n+d.completed.length,0)} done</span>
      <span>{duration(stats.reduce((n,d)=>n+d.focus,0))} focus</span>
      <span>{stats.reduce((n,d)=>n+d.water,0)} mL</span>
    </div>
    <CalendarExchange key={day} day={day} entries={log.entries}/><header><strong>Activity</strong><button onClick={()=>setAdding(!adding)}>{adding?'Cancel':<><Icon name="plus" size={14}/> Add activity</>}</button></header>
    {adding&&<form onSubmit={e=>{
      e.preventDefault()
      void log.change({kind:'activity',start:begin,end:finish,title}).then(ok=>{if(ok){setTitle('');setAdding(false)}})
    }}>
      <input aria-label="Activity name" placeholder="Walk, study, lunch..." maxLength={120} value={title} onChange={e=>setTitle(e.target.value)}/>
      <input aria-label="Start time" required type="time" value={start} onChange={e=>setStart(e.target.value)}/>
      <input aria-label="End time" type="time" min={start} value={end} onChange={e=>setEnd(e.target.value)}/>
      <button disabled={log.busy||!title.trim()}>Save</button>
    </form>}
    {log.error&&<p role="alert">{log.error}</p>}
    <div className="lp-time-events">
      {rows.sort((a,b)=>a.at-b.at).map(({at,task,entry,journal})=><article key={journal?'journal'+journal.day:task?'task'+task.id:entry!.id}
        className={task?.status==='completed'?'done':entry?.kind??'pending'}
        onClick={e=>{if(task&&!(e.target as Element).closest('button'))onOpen(task)}}>
        <time>{entry&&allDayActivity(entry)?'All day':time(at)}{entry&&!allDayActivity(entry)&&entry.end>at&&<small>{time(entry.end)}</small>}</time>
        {journal?<><span className="u3-symbol journal-symbol">{moodEmoji(journal)||<Icon name="letter" size={16}/>}</span><div><button className="lp-task-name" onClick={onJournal}>{journal.title||"Journal entry"}</button><small>{journal.body.trim().slice(0,100)||journal.mood||"Daily life"}</small></div></>:task?<><TaskCheck task={task} className="lp-check" onCheck={()=>onCheck(task)}/>
          <div><button className="lp-task-name" onClick={()=>onOpen(task)}>{task.title}</button>
          <small>{workflowOf(task)==='doing'?'In progress':task.status==='completed'?(task.completedAt&&activityDay(Date.parse(task.completedAt))!==day?'Scheduled time':'Done'):'Due'}</small></div></>:
          entry&&<><span className="u3-symbol"><Icon name={entry.kind==='water'?'droplet':entry.kind==='focus'?'clock':'sparkle'} size={16}/></span>
            <div><strong>{entry.kind==='water'?'Water':entry.title}</strong>
            <small>{entry.kind==='water'?entry.ml+' mL':entry.end>at?duration(entry.end-at):'Activity'}</small></div>
            {entry.kind==='activity'&&<button aria-label={'Remove '+entry.title} disabled={log.busy} onClick={()=>void log.change(entry.id)}><Icon name="close" size={14}/></button>}</>}
      </article>)}
    </div>
    {!rows.length&&<div className="l3-empty">No activities for this day.</div>}
  </div>
}
