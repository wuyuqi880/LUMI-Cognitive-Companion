import {useEffect,useState} from 'react'
import type {SyncRecord} from '../../../shared/life-sync'
import {useSyncStatus} from './SyncPanel'
import {Icon} from './Icon'

/** What Life shares with the phone: the sync state in one line, and reminders that appear on both. */
export function LifeSync({refresh,setup}:{refresh:()=>void;setup:()=>void}):React.JSX.Element{
  const {status,last}=useSyncStatus()
  const [open,setOpen]=useState(false)
  const [title,setTitle]=useState(''),[due,setDue]=useState(''),[message,setMessage]=useState('')
  const [extras,setExtras]=useState<SyncRecord[]>([])
  const load=()=>window.api.lifeSyncExtras().then(setExtras).catch(()=>{})
  useEffect(()=>{void load()},[])
  useEffect(()=>{if(status.lastSuccess){void load();refresh()}},[status.lastSuccess]) // eslint-disable-line react-hooks/exhaustive-deps
  const waiting=extras.filter(r=>!r.deleted&&r.type==='reminder'&&!r.data?.done)
  return <div className="life-sync">
    <div className="life-sync-state"><Icon name="phone" size={17}/><span>{status.running?'Syncing with your phone…':status.enabled?'Syncing with your phone':last?'Phone not connected now':'Phone not connected'}</span><button type="button" onClick={setup}>{status.enabled?'Settings':'Connect'}</button></div>
    {waiting.map(r=><div className="life-sync-reminder" key={r.id}><button type="button" className="task-check" aria-label={'Complete '+String(r.data?.title)} onClick={()=>void window.api.lifeSyncDone(r.id).then(load)}/><span>{String(r.data?.title)}</span></div>)}
    <button type="button" aria-expanded={open} onClick={()=>setOpen(!open)}><Icon name={open?'minus':'plus'} size={15}/>Shared reminder</button>
    {open&&<form onSubmit={e=>{e.preventDefault();void window.api.lifeSyncReminder(title,Date.parse(due)).then(()=>{setTitle('');setDue('');setOpen(false);setMessage('');return load()}).catch(()=>setMessage('The reminder could not be saved.'))}}>
      <input required maxLength={200} aria-label="What to remember" value={title} onChange={e=>setTitle(e.target.value)} placeholder="Remember to…"/><input type="datetime-local" aria-label="When" required value={due} onChange={e=>setDue(e.target.value)}/><button className="life-add">Add</button></form>}
    {message&&<small role="alert">{message}</small>}
  </div>
}
