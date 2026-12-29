import { useEffect, useState } from 'react'
import {whileVisible} from './while-visible'
import type { SyncRecord } from '../../../shared/life-sync'
import type { PlanItem } from '../../../shared/planner'
import { Icon } from './Icon'
import { Card } from './Card'
import { nearDay, prettyDay, prettyTime } from '../../../shared/design/dates'
import './planner.css'

export type PlanView = 'Goals' | 'Habits' | 'Memos'
type Props = { today:string; view?:PlanView; remind?:()=>void; open?:(view:PlanView)=>void }

function lastWeek(today:string): string[] {
  return Array.from({length:7},(_,i)=>{
    const day = new Date(today)
    day.setUTCDate(day.getUTCDate()+i-6)
    return day.toISOString().slice(0,10)
  })
}

export function Planner({today,view,open,remind}:Props): React.JSX.Element {
  const [items,setItems] = useState<PlanItem[]>([])
  const [shared,setShared]=useState<SyncRecord[]>([])
  const [editing,setEditing] = useState<PlanItem|null>(null)
  const [deleting,setDeleting] = useState('')
  const [busy,setBusy] = useState(false)
  const [error,setError] = useState('')
  const [query,setQuery] = useState('')
  const kind = view==='Habits'?'habit':view==='Memos'?'memo':'short'
  const blank:PlanItem = {id:'',title:'',kind,pinned:kind==='memo',target:'',days:[],done:false}
  const draft = editing ?? blank
  const goal = view==='Goals'
  useEffect(()=>{
    let active=true
    window.api.plannerList().then(data=>{if(active)setItems(data)})
      .catch(()=>{if(active)setError('Unable to load planner entries.')})
    const read=()=>window.api.lifeSyncExtras().then(rows=>{if(active)setShared(rows)}).catch(()=>{})
    if(!view)void read()
    const refresh=()=>{void window.api.plannerList().then(data=>{if(active)setItems(data)}).catch(()=>{});void read()}
    window.addEventListener('lumi-sync-complete',refresh)
    const stop=!view?whileVisible(read,15000):undefined
    return ()=>{active=false;window.removeEventListener('lumi-sync-complete',refresh);stop?.()}
  },[])
  async function save(item:PlanItem,remove=false,reset=false):Promise<void>{
    if(busy)return
    setBusy(true)
    setError('')
    try {
      setItems(await window.api.plannerSave({...item,id:item.id||crypto.randomUUID()},remove))
      window.dispatchEvent(new Event('lumi-history-changed'))
      if(reset || (remove && editing?.id===item.id))setEditing(null)
      else if(editing?.id===item.id)setEditing({...editing,days:item.days,done:item.done,pinned:item.pinned})
      setDeleting('')
      if(reset)setQuery('')
    } catch { setError('Could not save changes. Please try again.') }
    finally { setBusy(false) }
  }
  const habits = items.filter(i=>i.kind==='habit')
  const memos = items.filter(i=>i.kind==='memo' && i.pinned).reverse()
  const done = (i:PlanItem):boolean => i.kind==='habit'?i.days.includes(today):i.done
  function check(i:PlanItem):React.JSX.Element {
    const checked=done(i)
    return <button type="button" disabled={busy} className={'task-check'+(checked?' checked':'')}
      aria-pressed={checked} aria-label={(checked?'Undo ':'Complete ')+i.title}
      onClick={()=>void save(i.kind==='habit'
        ? {...i,days:checked?i.days.filter(d=>d!==today):[...i.days,today]}
        : {...i,done:!checked})}>
      {checked&&<svg width="15" height="15" viewBox="0 0 16 16" fill="none"><path d="M3 8l3 3 7-7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/></svg>}
    </button>
  }
  const alert = error && <small role="alert">{error}</small>
  const reminders=shared.filter(r=>!r.deleted&&r.type==='reminder'&&!r.data?.done)
  if(!view)return <div className="u2 u2-home">
    <Card icon="repeat" title="Daily habits" className="u2-strip" side={<>{!!habits.length&&<span className="u2-count">{habits.filter(done).length}/{habits.length}</span>}<button type="button" className="u2-link" title="Manage habits" aria-label="Manage habits" onClick={()=>open?.('Habits')}>{habits.length?'':'Add habit'}<Icon name="chevron-right" size={14}/></button></>}>
      <div className="u2-scroll">{habits.map(i=><span className="u2-chip" key={i.id}>{check(i)}<span title={i.title} className={done(i)?'u2-done':''}>{i.title}</span></span>)}{!habits.length&&<p className="lc-empty">Small things you want to do each day live here.</p>}</div>
    </Card>
    <Card icon="flag" title="Remember" className="u2-strip u2-memo-home" side={<button type="button" onClick={()=>open?.('Memos')}>Memos<Icon name="chevron-right" size={14}/></button>}>
      <div className="lc-stack u2-memo-list">
        {reminders.map(r=><div key={r.id} className="lc-note lc-check-note"><button className="task-check" aria-label={'Complete '+String(r.data?.title)} onClick={()=>void window.api.lifeSyncDone(r.id).then(()=>window.api.lifeSyncExtras()).then(setShared)}/><button type="button" className="lc-name" onClick={remind}><span>{String(r.data?.title)}</span><small>{nearDay(Number(r.data?.dueAt))} · {prettyTime(Number(r.data?.dueAt))}</small></button></div>)}
        {memos.map(i=><button type="button" className="lc-note u2-note" title={i.title} key={i.id} onClick={()=>open?.('Memos')}>{i.title}</button>)}
        {!memos.length&&!reminders.length&&<p className="lc-empty">Pinned memos and shared reminders appear here.</p>}
      </div>
    </Card>{alert}
  </div>
  const week=lastWeek(today)
  function group(type:PlanItem['kind'],heading:string):React.JSX.Element {
    const entries=items.filter(i=>i.kind===type && i.title.toLowerCase().includes(query.trim().toLowerCase()))
    if(type==='memo')entries.reverse().sort((a,b)=>Number(b.pinned)-Number(a.pinned))
    return <Card icon={type==='memo'?'flag':type==='habit'?'repeat':'target'} title={heading} className="u2-group" side={<span>{type==='memo'?entries.length:entries.filter(done).length+' / '+entries.length}</span>}>
      {!entries.length && <p className="lc-empty">{query?'No matching memos.':'Nothing here yet.'}</p>}
      {entries.map(i=><article key={i.id} className={i.pinned?'u2-paper':''}>
        {type!=='memo'&&check(i)}
        <div className="u2-copy">
          <strong className={done(i)?'u2-done':''}>{i.title}</strong>
          {goal && i.target && <small>{!i.done && i.target<today?'Overdue':'Target'} &middot; {prettyDay(i.target,{month:'short',day:'numeric',year:'numeric'})}</small>}
          {type==='habit'&&<div className="u2-week">{week.map(d=><span key={d} title={d+(i.days.includes(d)?' completed':'')} className={i.days.includes(d)?'marked':''}>{d.slice(-2)}</span>)}<small>{i.days.length} {i.days.length===1?'day':'days'} total</small></div>}
        </div>
        <div className="u2-actions">
          {deleting===i.id?<><button disabled={busy} onClick={()=>void save(i,true)}>Confirm delete</button><button onClick={()=>setDeleting('')}>Cancel</button></>:<>
            {type==='memo'&&<button disabled={busy} onClick={()=>void save({...i,pinned:!i.pinned})}>{i.pinned?'Unpin':'Pin to Home'}</button>}
            <button aria-label={'Edit '+i.title} title="Edit" disabled={busy} onClick={()=>{setEditing(i);setDeleting('');document.querySelector<HTMLElement>('.u2-entry')?.focus()}}><Icon name="edit" size={15}/></button>
            <button aria-label={'Delete '+i.title} title="Delete" onClick={()=>setDeleting(i.id)}><Icon name="trash" size={15}/></button>
          </>}
        </div>
      </article>)}
    </Card>
  }
  return <div className="u2 u2-manager">
    <form onSubmit={e=>{e.preventDefault();if(draft.title.trim())void save(draft,false,true)}}>
      {goal&&<select aria-label="Goal type" value={draft.kind} onChange={e=>setEditing({...draft,kind:e.target.value as PlanItem['kind']})}><option value="short">Short-term</option><option value="long">Long-term</option></select>}
      {kind==='memo'?<textarea className="u2-entry" aria-label="Memo" rows={2} maxLength={500} value={draft.title} placeholder="Remember to bring my library card" onChange={e=>setEditing({...draft,title:e.target.value})}/>:
      <input className="u2-entry" aria-label={goal?'Goal':'Habit'} maxLength={120} value={draft.title} placeholder={goal?'What do you want to achieve?':'A daily habit, like drinking water'} onChange={e=>setEditing({...draft,title:e.target.value})}/>}
      {goal&&<label>Target date <input type="date" max="9999-12-31" value={draft.target} onChange={e=>setEditing({...draft,target:e.target.value})}/></label>}
      {kind==='memo'&&<label><input type="checkbox" checked={draft.pinned} onChange={e=>setEditing({...draft,pinned:e.target.checked})}/> Pin to Home</label>}
      <button className="u2-add" disabled={busy||!draft.title.trim()}>{draft.id?'Save changes':'Add '+(goal?'goal':kind)}</button>
      {editing&&<button type="button" onClick={()=>setEditing(null)}>Cancel</button>}
    </form>
    {alert}
    {goal?<>{group('short','Short-term goals')}{group('long','Long-term goals')}</>:kind==='habit'?group('habit','Daily habits'):<>
      {!!items.some(i=>i.kind==='memo')&&<input type="search" placeholder="Search memos" value={query} onChange={e=>setQuery(e.target.value)}/>}
      {group('memo','My memos')}
    </>}
  </div>
}
