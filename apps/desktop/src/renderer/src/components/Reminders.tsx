import {useEffect,useState} from 'react'
import type {SyncRecord} from '../../../shared/life-sync'
import {activityDay} from '../../../shared/activity'
import {prettyDay,prettyTime} from '../../../shared/design/dates'
import {Card} from './Card'
import {Icon} from './Icon'
import {TrayToggle} from './GettingStarted'

type Next={id:string;title:string;at:string;due:string;early:string;open:()=>void}
const local=(at:number):string=>{const d=new Date(at),two=(n:number):string=>String(n).padStart(2,'0');return [d.getFullYear(),two(d.getMonth()+1),two(d.getDate())].join('-')+'T'+two(d.getHours())+':'+two(d.getMinutes())}
const soon=():string=>local(Math.ceil((Date.now()+1800000)/900000)*900000)
const dayName=(day:string):string=>{const next=new Date();next.setDate(next.getDate()+1);return day===activityDay(Date.now())?'Today':day===activityDay(next.getTime())?'Tomorrow':prettyDay(day,{weekday:'long'})}
/** “10:30” and “PM” are set apart, so that the hour is what the eye finds first. */
const Hour=({at}:{at:number}):React.JSX.Element=>{const [hour,half]=prettyTime(at).split(/\s/);return <time dateTime={new Date(at).toISOString()}><b>{hour}</b>{half}</time>}

/** One place to write a reminder, then everything that will ring, day by day. The same page as on the web. */
export function RemindersPage({next,notifications,settings,onDone,companion}:{companion?:React.ReactNode;next:Next[];notifications:boolean;settings:()=>void;onDone:()=>void}):React.JSX.Element{
  const [rows,setRows]=useState<SyncRecord[]>([]),[title,setTitle]=useState(''),[due,setDue]=useState(soon),[error,setError]=useState('')
  const load=()=>window.api.lifeSyncExtras().then(list=>setRows(list.filter(r=>r.type==='reminder'&&!r.deleted).sort((a,b)=>Number(a.data?.dueAt)-Number(b.data?.dueAt))))
  useEffect(()=>{void load().catch(()=>setError('Your reminders could not be read.'));const again=():void=>{void load().catch(()=>undefined)};window.addEventListener('lumi-sync-complete',again);return()=>window.removeEventListener('lumi-sync-complete',again)},[])
  const act=async(work:Promise<void>):Promise<boolean>=>{try{await work;await load();setError('');return true}catch{setError('That did not work. Please try again.');return false}}
  const own=(r:SyncRecord):React.JSX.Element=>{
    const done=!!r.data?.done,at=Number(r.data?.dueAt),name=String(r.data?.title)
    return <article key={r.id} className={'lr-row'+(done?' is-done':'')}><Hour at={at}/>
      <div><strong>{name}</strong><small>{done?'Done':at<Date.now()?'Past due, written by you':'Written by you'}</small></div>
      {!done&&<button type="button" className="lc-soft" title="Ring again in 10 minutes" onClick={()=>void act(window.api.lifeSyncChange(r.id,Date.now()+600000))}>In 10 min</button>}
      <button type="button" className="lc-soft" onClick={()=>void act(window.api.lifeSyncDone(r.id,!done)).then(ok=>{if(ok&&!done)onDone()})}><Icon name={done?'undo':'tick'} size={14} strokeWidth={2.6}/>{done?'Bring back':'Done'}</button>
      <button type="button" className="l3-mini-icon" aria-label={'Delete '+name} title="Delete" onClick={()=>void act(window.api.lifeSyncChange(r.id,null))}><Icon name="trash" size={16}/></button>
    </article>
  }
  const open=rows.filter(r=>!r.data?.done),done=rows.filter(r=>r.data?.done)
  const coming=[...open.map(r=>({at:Number(r.data?.dueAt),node:own(r)})),...next.map(n=>({at:Date.parse(n.at),node:<article key={n.id} className="lr-row"><Hour at={Date.parse(n.at)}/>
    <div><strong>{n.title}</strong><small>{n.early?'Due '+(activityDay(Date.parse(n.due))===activityDay(Date.parse(n.at))?'':dayName(activityDay(Date.parse(n.due)))+' ')+'at '+prettyTime(n.due)+', rings '+n.early+' before':'Due now, from your tasks'}</small></div>
    <button type="button" className="lc-link" onClick={n.open}>Open task<Icon name="chevron-right" size={14}/></button></article>}))].sort((a,b)=>a.at-b.at)
  const days=[...new Set(coming.map(c=>activityDay(c.at)))]
  return <div className="lr">
    <Card icon="bell" title="Reminders" className="lr-new"><form className="lr-form" onSubmit={e=>{e.preventDefault();void act(window.api.lifeSyncReminder(title,Date.parse(due))).then(ok=>{if(ok){setTitle('');setDue(soon())}})}}>
      <input required maxLength={200} aria-label="What to remember" placeholder="What should I remind you about?" value={title} onChange={e=>setTitle(e.target.value)}/><input type="datetime-local" required aria-label="When" value={due} onChange={e=>setDue(e.target.value)}/><button className="l3-primary-btn"><Icon name="plus" size={16}/>Add</button></form>{error&&<small role="alert">{error}</small>}</Card>
    <div className="lr-columns">
      <section className="l3-card lr-days" aria-label="Coming up">{days.map(day=><div className="lr-day" key={day}><h2>{dayName(day)}<span>{prettyDay(day,{month:'long',day:'numeric'})}</span></h2>{coming.filter(c=>activityDay(c.at)===day).map(c=>c.node)}</div>)}
        {!coming.length&&<p className="lc-empty">No reminders ahead. New ones also appear on your phone after a sync.</p>}
        {!!done.length&&<details><summary>{done.length} done</summary>{done.slice(-20).reverse().map(own)}</details>}</section>
      <aside className="lr-side"><h2>How reminders reach you</h2><p className={'lc-status'+(notifications?' ok':'')}><i/>{notifications?'Windows may show notifications while LUMI is running.':'Desktop notifications are switched off in Settings.'}</p><TrayToggle/><button type="button" className="lc-link" onClick={settings}>Quiet hours and default reminder<Icon name="chevron-right" size={14}/></button>
        {companion&&<div className="lr-post">{companion}<p>I bring you a letter when it is time.</p></div>}</aside>
    </div>
  </div>
}
