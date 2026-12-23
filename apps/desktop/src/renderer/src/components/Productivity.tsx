import { useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import './productivity.css'

export type Workflow = 'todo' | 'doing' | 'done'
export type ProductivityTask = { id:string; title:string; dueAt:string; status:'pending'|'completed'; inProgress?:boolean; importance:number; priority?:string; demo?:boolean }
export type FocusState = { focusUntil:string|null; focusSeconds?:number; focusPausedSeconds?:number|null }
export type FocusAction = 'start'|'pause'|'resume'|'reset'|'finish'
export const workflowOf = (t:ProductivityTask):Workflow => t.status==='completed'?'done':t.inProgress?'doing':'todo'
const lanes: {id:Workflow;label:string}[] = [{id:'todo',label:'To do'},{id:'doing',label:'In progress'},{id:'done',label:'Done'}]
const dateLabel = (iso:string) => new Date(iso).toLocaleDateString('en-US',{month:'short',day:'numeric'})
const timeLabel = (iso:string) => new Date(iso).toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit'})
const localDay=(iso:string)=>new Date(iso).toDateString()

export function TaskBoard<T extends ProductivityTask>({tasks,onMove,onOpen}:{tasks:T[];onMove:(t:T,lane:Workflow)=>Promise<void>;onOpen:(t:T)=>void}):React.JSX.Element {
  const [drag,setDrag]=useState<string|null>(null)
  const [target,setTarget]=useState<Workflow|null>(null)
  const [busy,setBusy]=useState(false)
  const move=async(t:T,lane:Workflow)=>{if(busy||t.demo||workflowOf(t)===lane)return;setBusy(true);try{await onMove(t,lane)}finally{setBusy(false);setDrag(null);setTarget(null)}}
  return <div className="lp-board">{lanes.map(lane=>{
    const rows=tasks.filter(t=>workflowOf(t)===lane.id)
    return <section key={lane.id} className={'lp-lane '+lane.id+(target===lane.id?' drop':'')} onDragOver={e=>{if(drag&&!busy){e.preventDefault();setTarget(lane.id)}}} onDrop={e=>{e.preventDefault();const t=tasks.find(t=>t.id===drag);if(t)void move(t,lane.id);setTarget(null);setDrag(null)}}>
      <header><span className="lp-dot"/><h3>{lane.label}</h3><span>{rows.length}</span></header>
      {rows.map(t=><article key={t.id} className="lp-board-card" onClick={e=>{if(!(e.target as HTMLElement).closest("button,select"))onOpen(t)}} draggable={!t.demo&&!busy} onDragStart={e=>{setDrag(t.id);e.dataTransfer.setData('text/plain',t.id);e.dataTransfer.effectAllowed='move'}} onDragEnd={()=>{setDrag(null);setTarget(null)}}>
        <button className="lp-task-name" onClick={()=>onOpen(t)}>{t.title}</button>
        <small>{dateLabel(t.dueAt)} · {timeLabel(t.dueAt)}</small>
        <div className="lp-card-footer"><span className={'lp-priority p'+t.importance}>{t.priority??['','Low','Low','Medium','High','Very High'][t.importance]}</span>
          {!t.demo&&<select aria-label={'Move '+t.title} disabled={busy} value={lane.id} onChange={e=>void move(t,e.target.value as Workflow)}>{lanes.map(l=><option key={l.id} value={l.id}>{l.label}</option>)}</select>}</div>
      </article>)}
      {!rows.length&&<div className="lp-lane-empty">No tasks</div>}
    </section>
  })}</div>
}

export function ScheduleTimeline<T extends ProductivityTask>({tasks,onCheck,onOpen}:{tasks:T[];onCheck:(t:T)=>void;onOpen:(t:T)=>void}):React.JSX.Element {
  const groups=new Map<string,T[]>()
  for(const t of [...tasks].sort((a,b)=>a.dueAt.localeCompare(b.dueAt))){const key=localDay(t.dueAt);groups.set(key,[...(groups.get(key)??[]),t])}
  return <div className="lp-timeline">{groups.size===0&&<div className="l3-empty">Nothing scheduled yet.</div>}{[...groups].map(([day,rows])=>{
    const date=new Date(rows[0].dueAt),today=day===new Date().toDateString()
    return <section className={'lp-time-day'+(today?' today':'')} key={day}><div className="lp-date"><span>{date.toLocaleDateString('en-US',{month:'short'})}</span><strong>{date.getDate()}</strong><small>{today?'Today':date.toLocaleDateString('en-US',{weekday:'short'})}</small></div><div className="lp-time-events">{rows.map(t=><article key={t.id} className={t.status==='completed'?'done':''} onClick={e=>{if(!(e.target as HTMLElement).closest('button'))onOpen(t)}}><div className="lp-time-meta"><span>{timeLabel(t.dueAt)}</span><span>{workflowOf(t)==='doing'?'In progress':t.status==='completed'?'Done':'Due'}</span></div><div className="lp-time-title"><button className="lp-check" aria-label={(t.status==='completed'?'Reopen ':'Complete ')+t.title} onClick={()=>onCheck(t)}>{t.status==='completed'?'✓':''}</button><button className="lp-task-name" onClick={()=>onOpen(t)}>{t.title}</button></div></article>)}</div></section>
  })}</div>
}

export function remainingSeconds(focus:FocusState,now=Date.now()):number {
  return focus.focusUntil?Math.max(0,Math.ceil((Date.parse(focus.focusUntil)-now)/1000)):focus.focusPausedSeconds??0
}
const lighting = [{id:'studio',label:'Soft white'},{id:'amber',label:'Warm amber'},{id:'moon',label:'Moonlight'},{id:'off',label:'Lights off'}] as const
type Lighting = typeof lighting[number]['id']
function DurationWheel({value,onConfirm,onClose}:{value:number;onConfirm:(n:number)=>void;onClose:()=>void}):React.JSX.Element {
  const wheel=useRef<HTMLDivElement>(null)
  const drag=useRef<{y:number;top:number;lastY:number;lastTime:number;velocity:number}|null>(null)
  const [selected,setSelected]=useState(value)
  const [position,setPosition]=useState(value)
  const [dragging,setDragging]=useState(false)
  const row=42
  useEffect(()=>{const el=wheel.current;if(el){el.scrollTop=(value-1)*row;el.focus()}},[value])
  const scrollTo=(n:number)=>wheel.current?.scrollTo({top:(Math.max(1,Math.min(180,n))-1)*row,behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'})
  return <div className="lp-wheel-backdrop" onClick={onClose}><section role="dialog" aria-modal="true" aria-label="Set focus duration" className="lp-wheel-panel" onClick={e=>e.stopPropagation()}>
    <header><button className="lp-round" onClick={onClose} aria-label="Close duration picker"><FocusGlyph kind="cancel"/></button><strong>Focus duration</strong><button className="lp-round confirm" onClick={()=>onConfirm(selected)} aria-label="Set duration"><FocusGlyph kind="check"/></button></header>
    <div className="lp-wheel-shell"><div className="lp-wheel-highlight"/><div className="lp-wheel" ref={wheel} tabIndex={0} role="spinbutton" aria-label="Minutes" aria-valuemin={1} aria-valuemax={180} aria-valuenow={selected} style={{scrollSnapType:dragging?'none':undefined}}
      onScroll={e=>{const p=e.currentTarget.scrollTop/row+1;setPosition(p);setSelected(Math.min(180,Math.max(1,Math.round(p))))}}
      onKeyDown={e=>{if(e.key==='ArrowUp'||e.key==='ArrowDown'||e.key==='PageUp'||e.key==='PageDown'||e.key==='Home'||e.key==='End'){e.preventDefault();scrollTo(e.key==='Home'?1:e.key==='End'?180:selected+(e.key==='ArrowUp'?-1:e.key==='ArrowDown'?1:e.key==='PageUp'?-10:10))}else if(e.key==='Enter'){e.preventDefault();onConfirm(selected)}}}
      onPointerDown={e=>{if(e.pointerType!=='mouse'||e.button!==0)return;const t=e.currentTarget;drag.current={y:e.clientY,top:t.scrollTop,lastY:e.clientY,lastTime:performance.now(),velocity:0};setDragging(true);t.setPointerCapture(e.pointerId)}}
      onPointerMove={e=>{const d=drag.current;if(!d)return;const t=performance.now();d.velocity=(d.lastY-e.clientY)/Math.max(1,t-d.lastTime);d.lastTime=t;d.lastY=e.clientY;e.currentTarget.scrollTop=d.top+d.y-e.clientY}}
      onPointerUp={e=>{const d=drag.current;if(!d)return;drag.current=null;setDragging(false);const t=e.currentTarget;const inertia=performance.now()-d.lastTime<90?Math.max(-250,Math.min(250,d.velocity*125)):0;const moved=Math.abs(e.clientY-d.y)>4;const rect=t.getBoundingClientRect();const offset=moved?inertia:e.clientY-(rect.top+rect.height/2);scrollTo(Math.round((t.scrollTop+offset)/row)+1)}}
      onPointerCancel={()=>{drag.current=null;setDragging(false);scrollTo(selected)}}>
      {Array.from({length:180},(_,i)=>i+1).map(n=><div key={n} className={'lp-wheel-item'+(selected===n?' selected':'')} style={{opacity:Math.max(.13,1-Math.abs(n-position)*.23),transform:'perspective(280px) rotateX('+Math.max(-48,Math.min(48,(position-n)*19))+'deg) scale('+(Math.max(.78,1-Math.abs(n-position)*.055))+')'}}>{n}</div>)}
    </div><span className="lp-wheel-unit">min</span></div>
  </section></div>
}
function FocusGlyph({kind}:{kind:'play'|'pause'|'cancel'|'check'}):React.JSX.Element {
  return <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">{kind==='play'?<path d="M9 5.5 19 12 9 18.5Z" fill="currentColor" stroke="none"/>:kind==='pause'?<><path d="M9 6v12M15 6v12" strokeWidth="3.4"/></>:kind==='cancel'?<path d="m7 7 10 10M17 7 7 17"/>:<path d="m5.5 12 4 4 9-9"/>}</svg>
}
export function FocusClock({focus,onAction,pet}:{focus:FocusState;onAction:(action:FocusAction,seconds?:number)=>Promise<void>;pet:ReactNode}):React.JSX.Element {
  const [now,setNow]=useState(Date.now)
  const [minutes,setMinutes]=useState(25)
  const [busy,setBusy]=useState(false)
  const [immersive,setImmersive]=useState(false)
  const [picker,setPicker]=useState(false)
  const [menu,setMenu]=useState(false)
  const [light,setLight]=useState<Lighting>(()=>{try{const v=localStorage.getItem('lumi.focusLighting');return lighting.some(l=>l.id===v)?v as Lighting:'studio'}catch{return 'studio'}})
  useEffect(()=>{const timer=window.setInterval(()=>setNow(Date.now()),250);return()=>window.clearInterval(timer)},[])
  useEffect(()=>{const key=(e:KeyboardEvent)=>{if(e.key==='Escape'){if(picker)setPicker(false);else if(menu)setMenu(false);else if(immersive)setImmersive(false)}};window.addEventListener('keydown',key);return()=>window.removeEventListener('keydown',key)},[immersive,picker,menu])
  useEffect(()=>{if(!immersive)return;document.body.classList.add('lp-immersive-active');return()=>document.body.classList.remove('lp-immersive-active')},[immersive])
  const remaining=remainingSeconds(focus,now),running=!!focus.focusUntil&&remaining>0,paused=!focus.focusUntil&&!!focus.focusPausedSeconds,ended=!!focus.focusUntil&&remaining===0
  const shown=running||paused||ended?remaining:minutes*60
  const clock=String(Math.floor(shown/60)).padStart(2,'0')+':'+String(shown%60).padStart(2,'0')
  const perform=async(action:FocusAction,seconds?:number)=>{if(busy)return;setBusy(true);try{await onAction(action,seconds);setNow(Date.now())}finally{setBusy(false)}}
  const scene=<div className={'lp-focus-wrap'+(immersive?' immersive':'')}>
    <section className={'lp-spotlight light-'+light+(running?' running':'')} aria-label="Spotlight focus timer" onClick={()=>{if(menu)setMenu(false)}}>
      <div className="lp-light" aria-hidden="true"/><div className="lp-beam" aria-hidden="true"/>
      <header><span className="lp-light-status"><i/>{running?'Focusing':paused?'Paused':ended?'Session complete':'Focus room'}</span><button className="lp-ghost" onClick={()=>setImmersive(!immersive)}>{immersive?'Exit immersive':'Immersive'}</button></header>
      <div className="lp-clock-core"><div className="lp-clock" role="timer" aria-label={clock}>{clock}</div><p>{ended?'Time for a little break.':paused?'Take your time.':running?'One thing at a time.':'Ready when you are.'}</p>
      </div>
      <div className="lp-focus-controls">
        {!running&&!paused&&<div className="lp-presets">{[15,25,50].map(m=><button key={m} aria-pressed={minutes===m} disabled={busy} onClick={()=>setMinutes(m)}>{m} min</button>)}<button className="lp-custom" aria-label="Custom minutes" aria-haspopup="dialog" disabled={busy} onClick={()=>setPicker(true)}>{minutes} min <span aria-hidden="true">⌄</span></button></div>}
        <div className="lp-focus-actions">{running||paused?<><button className="lp-round cancel" aria-label="Cancel focus" title="Cancel focus" disabled={busy} onClick={()=>void perform('reset')}><FocusGlyph kind="cancel"/></button><button className="lp-round" aria-label={running?'Pause':'Resume'} title={running?'Pause':'Resume'} disabled={busy} onClick={()=>void perform(running?'pause':'resume')}><FocusGlyph kind={running?'pause':'play'}/></button><button className="lp-round confirm" aria-label="Complete focus" title="Complete focus" disabled={busy} onClick={()=>void perform('finish')}><FocusGlyph kind="check"/></button></>:<button className="lp-round" aria-label="Start focus" title="Start focus" disabled={busy} onClick={()=>void perform('start',minutes*60)}><FocusGlyph kind="play"/></button>}</div>
      </div>
      <div className="lp-focus-pet"><button className="lp-pet-light-button" aria-label="LUMI lighting settings" aria-haspopup="menu" aria-expanded={menu} title="Right-click LUMI to change lighting" onContextMenu={e=>{e.preventDefault();e.stopPropagation();setMenu(v=>!v)}} onClick={e=>{e.stopPropagation();setMenu(v=>!v)}}>{pet}</button><span>LUMI is here with you.</span>
        {menu&&<div className="lp-light-menu" role="menu" onClick={e=>e.stopPropagation()}><strong>Lighting</strong>{lighting.map(l=><button key={l.id} role="menuitemradio" aria-checked={light===l.id} onClick={()=>{setLight(l.id);try{localStorage.setItem('lumi.focusLighting',l.id)}catch{}setMenu(false)}}><i className={'lp-swatch '+l.id}/>{l.label}{light===l.id&&<span>✓</span>}</button>)}</div>}
      </div>
      {picker&&<DurationWheel value={minutes} onConfirm={n=>{setMinutes(n);setPicker(false)}} onClose={()=>setPicker(false)}/>}
    </section>
  </div>
  return immersive?createPortal(scene,document.body):scene
}
