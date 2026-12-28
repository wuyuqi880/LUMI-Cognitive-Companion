import {useState} from 'react'
import {activityDay,dayLog,type Activity} from '../../../shared/activity'
import {allDayActivity,isCalendarId} from '../../../shared/calendar-ics'
import type {JournalEntry,LifePhoto} from '../../../shared/life'
import {WaterGlass,type ActivityLog} from './Activity'
import {usePhotoAdder,type Album} from './Life'
import {TaskCheck,type ProductivityTask} from './Productivity'
import {Card} from './Card'
import {Icon,type IconName} from './Icon'

const clock=(at:number):string=>new Date(at).toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit'})
const minutes=(ms:number):string=>ms<60000?'under a minute':Math.floor(ms/60000)+' min'

/** Water for one day: a glass that fills up, three quick amounts and a way back. */
export function WaterCard({log,day}:{log:ActivityLog;day:string}):React.JSX.Element{
  const {target,water,rows}=dayLog(log.entries,day,log.clock),last=rows.filter(r=>r.kind==='water').at(-1)
  const [editing,setEditing]=useState(false),[goal,setGoal]=useState(''),[other,setOther]=useState('')
  // A glass added to an earlier day belongs to that day, not to this minute.
  const drink=(ml:number):Promise<boolean>=>{const at=day===activityDay(Date.now())?undefined:Date.parse(day+'T12:00');return log.change({kind:'water',ml,...(at?{start:at,end:at}:{})})}
  return <Card icon="droplet" title="Water today" className="lc-water-card" side={<button type="button" onClick={()=>{setGoal(String(target));setEditing(!editing)}}>{editing?'Cancel':'Edit goal'}</button>}>
    {editing&&<form className="lc-inline" onSubmit={e=>{e.preventDefault();void log.change({kind:'target',ml:Number(goal)}).then(ok=>{if(ok)setEditing(false)})}}><input type="number" min="1" max="20000" required aria-label="Daily goal in mL" value={goal} onChange={e=>setGoal(e.target.value)}/><span>mL</span><button className="l3-primary-btn" disabled={log.busy}>Save</button></form>}
    <div className="lc-water"><WaterGlass percent={Math.min(100,100*water/target)}/><div>
      <b>{water} mL</b><small>of {target} mL · {water>=target?'goal reached':(target-water)+' mL to go'}</small>
      <div className="lc-amounts">{[150,250,500].map(ml=><button type="button" key={ml} disabled={log.busy} onClick={()=>void drink(ml)}>+{ml} mL</button>)}</div>
      {last&&<button type="button" className="lc-link" disabled={log.busy} onClick={()=>void log.change(last.id)}><Icon name="undo" size={14}/>Undo last glass ({last.ml} mL)</button>}
    </div></div>
    <details><summary>Other amount</summary><form className="lc-inline" onSubmit={e=>{e.preventDefault();void drink(Number(other)).then(ok=>{if(ok)setOther('')})}}><input type="number" min="1" max="20000" required aria-label="Water in mL" placeholder="330" value={other} onChange={e=>setOther(e.target.value)}/><span>mL</span><button className="l3-outline-action" disabled={log.busy}>Log water</button></form></details>
  </Card>
}

/** The pictures of one day, with the same cut-out and storage as the Life page. */
export function MemoriesCard({album,day,open}:{album:Album;day:string;open:()=>void}):React.JSX.Element{
  const photos=album.photos.filter(p=>p.day===day),adder=usePhotoAdder(album,day)
  return <Card icon="image" title="Memories" side={<span>{photos.length} {photos.length===1?'photo':'photos'}</span>}>
    {adder.picker}
    <div className="lc-pair"><button type="button" className="l3-primary-btn" disabled={!!adder.progress} onClick={adder.choose}>{adder.progress||<><Icon name="plus" size={17}/>Add photos</>}</button><button type="button" className="l3-outline-action" onClick={open}><Icon name="image" size={17}/>Open Life</button></div>
    {(album.error||adder.message)&&<small role="status">{album.error||adder.message}</small>}
    {photos.length?<div className="lc-photos">{photos.map(p=><button type="button" key={p.id} onClick={open} aria-label={'Open '+(p.caption||p.kind+' photo')}><img className={'life-photo '+p.kind} src={p.thumb} alt={p.caption||p.kind}/>{p.caption&&<span>{p.caption}</span>}</button>)}</div>:!adder.progress&&<p className="lc-empty">Photos you add for this day become little stickers on the calendar.</p>}
  </Card>
}

type TimedTask=ProductivityTask&{completedAt?:string}
type Moment<T>={at:number;end?:number;kind:string;icon:IconName;title:string;detail?:string;allDay?:boolean;key:string;task?:T;activity?:Activity;journal?:boolean}
/** Everything that belongs to one day, in the order it happened. */
export function TimelineCard<T extends TimedTask>({log,day,tasks,journals,photos,onTask,onCheck,onJournal,onPhotos}:{
  log:ActivityLog;day:string;tasks:T[];journals:JournalEntry[];photos:LifePhoto[];onTask:(task:T)=>void;onCheck:(task:T)=>void;onJournal:()=>void;onPhotos:()=>void
}):React.JSX.Element{
  const [adding,setAdding]=useState(false),[title,setTitle]=useState(''),[start,setStart]=useState(''),[end,setEnd]=useState('')
  const rows:Moment<T>[]=dayLog(log.entries,day,log.clock).rows.map(a=>a.kind==='water'
    ?{at:a.start,kind:'water',icon:'droplet',title:a.ml+' mL water',key:a.id}
    :{at:a.start,end:a.end,kind:a.kind,icon:a.kind==='focus'?'clock':'sparkle',allDay:allDayActivity(a),title:a.title,detail:a.end>a.start&&!allDayActivity(a)?minutes(a.end-a.start):'',key:a.id,activity:a})
  for(const t of tasks){
    const finished=t.completedAt?activityDay(Date.parse(t.completedAt)):''
    if(finished===day)rows.push({at:Date.parse(t.completedAt!),kind:'done',icon:'tick',title:t.title,detail:'Completed',key:'t'+t.id,task:t})
    else if(t.status!=='completed'&&activityDay(Date.parse(t.dueAt))===day)rows.push({at:Date.parse(t.dueAt),kind:'due',icon:'flag',title:t.title,detail:t.inProgress?'In progress':'Due',key:'t'+t.id,task:t})
  }
  const entry=journals.find(j=>j.day===day)
  if(entry)rows.push({at:entry.updatedAt&&activityDay(entry.updatedAt)===day?entry.updatedAt:Date.parse(day+'T20:00'),kind:'journal',icon:'letter',title:entry.title||entry.mood||'Journal entry',detail:entry.body.trim().slice(0,120),key:'journal',journal:true})
  if(photos.length)rows.push({at:Date.parse(day+'T12:00'),kind:'photo',icon:'image',title:photos.length+(photos.length===1?' photo':' photos')+' added',key:'photos'})
  rows.sort((a,b)=>Number(!!b.allDay)-Number(!!a.allDay)||a.at-b.at)
  return <Card icon="clock" title="Timeline" className="lc-timeline-card" side={<button type="button" aria-expanded={adding} onClick={()=>{setStart(clock(Date.now()));setAdding(!adding)}}>{adding?'Cancel':<><Icon name="plus" size={14}/>Add activity</>}</button>}>
    {adding&&<form className="lc-activity" onSubmit={e=>{
      e.preventDefault();const from=Date.parse(day+'T'+start),to=end?Date.parse(day+'T'+end):from
      void log.change({kind:'activity',start:from,end:Math.max(from,to),title}).then(ok=>{if(ok){setTitle('');setEnd('');setAdding(false)}})
    }}><input aria-label="Activity name" placeholder="Walk, study, lunch…" required maxLength={120} value={title} onChange={e=>setTitle(e.target.value)}/><label>Start<input type="time" required value={start} onChange={e=>setStart(e.target.value)}/></label><label>End<input type="time" min={start} value={end} onChange={e=>setEnd(e.target.value)}/></label><button className="l3-primary-btn" disabled={log.busy||!title.trim()}>Save</button></form>}
    {log.error&&<p role="alert">{log.error}</p>}
    <div className="lc-timeline">{rows.map(r=><article key={r.key} className={r.kind}>
      <time>{r.allDay?'All day':clock(r.at)}{!!r.end&&r.end>r.at&&!r.allDay&&<small>{clock(r.end)}</small>}</time>
      {r.task?<TaskCheck task={r.task} className="lp-check" onCheck={()=>onCheck(r.task!)}/>:<span className="lc-mark"><Icon name={r.icon} size={15}/></span>}
      <div>{r.task||r.journal||r.kind==='photo'?<button type="button" className="lc-name" onClick={()=>r.task?onTask(r.task):r.journal?onJournal():onPhotos()}>{r.title}</button>:<strong>{r.title}</strong>}{r.detail&&<small>{r.detail}</small>}</div>
      {r.activity?.kind==='activity'&&!isCalendarId(r.activity.id)&&<button type="button" className="l3-mini-icon" disabled={log.busy} aria-label={'Remove '+r.title} onClick={()=>void log.change(r.key)}><Icon name="close" size={14}/></button>}
    </article>)}{!rows.length&&<p className="lc-empty">No moments yet.</p>}</div>
  </Card>
}
