import {useEffect,useState} from 'react'
import type {SyncRecord} from '../../../shared/life-sync'
import {prettyDay,prettyTime} from '../../../shared/design/dates'
import {Card} from './Card'
import {Icon} from './Icon'
import {TrayToggle} from './GettingStarted'

type Next={id:string;title:string;at:string;note:string;open:()=>void}
const local=(at:number):string=>{const d=new Date(at),two=(n:number):string=>String(n).padStart(2,'0');return [d.getFullYear(),two(d.getMonth()+1),two(d.getDate())].join('-')+'T'+two(d.getHours())+':'+two(d.getMinutes())}
const soon=():string=>local(Math.ceil((Date.now()+1800000)/900000)*900000)
const when=(at:number):string=>(new Date(at).toDateString()===new Date().toDateString()?'Today':prettyDay(at))+' · '+prettyTime(at)

/** Reminders that also appear on the phone, and what comes next from the tasks. The same page as on the web. */
export function RemindersPage({next,notifications,settings,onDone}:{next:Next[];notifications:boolean;settings:()=>void;onDone:()=>void}):React.JSX.Element{
  const [rows,setRows]=useState<SyncRecord[]>([]),[title,setTitle]=useState(''),[due,setDue]=useState(soon),[error,setError]=useState('')
  const load=()=>window.api.lifeSyncExtras().then(list=>setRows(list.filter(r=>r.type==='reminder'&&!r.deleted).sort((a,b)=>Number(a.data?.dueAt)-Number(b.data?.dueAt))))
  useEffect(()=>{void load().catch(()=>setError('Your reminders could not be read.'));const again=():void=>{void load().catch(()=>undefined)};window.addEventListener('lumi-sync-complete',again);return()=>window.removeEventListener('lumi-sync-complete',again)},[])
  const act=async(work:Promise<void>):Promise<boolean>=>{try{await work;await load();setError('');return true}catch{setError('That did not work. Please try again.');return false}}
  const row=(r:SyncRecord):React.JSX.Element=>{
    const done=!!r.data?.done,at=Number(r.data?.dueAt),name=String(r.data?.title)
    return <article key={r.id} className={'l3-task-row lc-reminder'+(done?' is-done':'')}>
      <button type="button" className={'task-check'+(done?' checked':'')} aria-pressed={done} aria-label={(done?'Reopen ':'Complete ')+name} onClick={()=>void act(window.api.lifeSyncDone(r.id,!done)).then(ok=>{if(ok&&!done)onDone()})}>{done&&<Icon name="tick" size={14} strokeWidth={3}/>}</button>
      <div className="l3-task-info"><strong>{name}</strong><small><Icon name="clock" size={13}/>{when(at)}{done?' · Done':at<Date.now()?' · Past due':''}</small></div>
      {!done&&<button type="button" className="lc-soft" onClick={()=>void act(window.api.lifeSyncChange(r.id,Date.now()+600000))}>In 10 min</button>}
      <button type="button" className="l3-mini-icon" aria-label={'Delete '+name} title="Delete" onClick={()=>void act(window.api.lifeSyncChange(r.id,null))}><Icon name="trash" size={15}/></button>
    </article>
  }
  const open=rows.filter(r=>!r.data?.done),done=rows.filter(r=>r.data?.done)
  return <div className="lc-two"><div>
    <Card icon="bell" title="New reminder"><form className="lc-new-reminder" onSubmit={e=>{e.preventDefault();void act(window.api.lifeSyncReminder(title,Date.parse(due))).then(ok=>{if(ok){setTitle('');setDue(soon())}})}}>
      <input required maxLength={200} aria-label="What to remember" placeholder="Remember to…" value={title} onChange={e=>setTitle(e.target.value)}/><div className="lc-inline"><input type="datetime-local" required aria-label="When" value={due} onChange={e=>setDue(e.target.value)}/><button className="l3-primary-btn"><Icon name="plus" size={16}/>Add</button></div></form>{error&&<small role="alert">{error}</small>}</Card>
    <Card icon="flag" title="Your reminders"><div className="lc-stack">{open.map(row)}{!open.length&&<p className="lc-empty">Nothing waiting. New reminders also appear on your phone after a sync.</p>}</div>{!!done.length&&<details><summary>{done.length} done</summary><div className="lc-stack">{done.slice(-20).reverse().map(row)}</div></details>}</Card>
  </div><div>
    <Card icon="check" title="Next from your tasks"><div className="lc-stack">{next.map(n=><button type="button" key={n.id} className="lc-note" onClick={n.open}><span>{n.title}</span><small>{when(Date.parse(n.at))}{n.note}</small></button>)}{!next.length&&<p className="lc-empty">No task reminders ahead.</p>}</div></Card>
    <Card icon="monitor" title="How reminders reach you"><p className={'lc-status'+(notifications?' ok':'')}><i/>{notifications?'Windows may show notifications while LUMI is running.':'Desktop notifications are switched off in Settings.'}</p><TrayToggle/><button type="button" className="lc-link" onClick={settings}>Quiet hours and default reminder<Icon name="chevron-right" size={14}/></button></Card>
  </div></div>
}
