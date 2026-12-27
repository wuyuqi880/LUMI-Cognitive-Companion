import {useState,useEffect,useRef} from 'react'
import {allDayActivity,initialCalendarRange,parseCalendar,exportCalendar,type CalendarPreview} from '../../../shared/calendar-ics'
import {activityLocalInterval,type Activity} from '../../../shared/activity'
import {downloadLocal} from './journal-export'
import './exchange.css'
export function CalendarExchange({day,entries}:{day:string;entries:Activity[]}){
 const [open,O]=useState(false),[range,R]=useState(()=>initialCalendarRange(day)),[preview,P]=useState<CalendarPreview>(),[busy,B]=useState(false),[message,M]=useState('')
 const previewEl=useRef<HTMLDivElement>(null)
 useEffect(()=>{R(initialCalendarRange(day));P(undefined);M('')},[day])
 useEffect(()=>{if(preview)previewEl.current?.scrollIntoView({block:'nearest',behavior:'instant'})},[preview])
 async function load(file?:File){if(!file)return;B(true);P(undefined);M('');try{if(file.size>2_000_000)throw Error('Choose an ICS file smaller than 2 MB.');P(await parseCalendar(await file.text(),range,await window.api.activityList()))}catch(err){M(err instanceof Error?err.message:'Unable to read calendar.')}finally{B(false)}}
 async function save(){if(!preview?.rows.length)return;B(true);try{await window.api.calendarImport(preview.rows);window.dispatchEvent(new Event('lumi-history-changed'));M('Calendar imported. Existing entries were kept.');P(undefined)}catch{M('Import could not be saved. No partial import.')}finally{B(false)}}
 const out=()=>{try{downloadLocal(new Blob([exportCalendar(entries,range)],{type:'text/calendar;charset=utf-8'}),'LUMI-calendar.ics');M('Calendar file prepared.')}catch(err){M(err instanceof Error?err.message:'Export failed.')}}
 return <section className="lumi-exchange calendar-exchange">
  <button aria-expanded={open} onClick={()=>O(v=>!v)}>Calendar import / export</button>
  {open&&<div className="exchange-content">
   <div className="exchange-fields"><label>From<input type="date" value={range.from} disabled={busy} onChange={e=>{R({...range,from:e.target.value});P(undefined)}}/></label><label>To<input type="date" value={range.to} disabled={busy} onChange={e=>{R({...range,to:e.target.value});P(undefined)}}/></label></div>
   <small>Local ICS only. Import adds activities in the selected range; repeating events are expanded into individual occurrences. Existing entries are never overwritten.</small>
   <label>Preview ICS<input type="file" accept=".ics,text/calendar" disabled={busy} onChange={e=>{const file=e.target.files?.[0];e.target.value='';void load(file)}}/></label>
   {preview&&<div className="exchange-preview" ref={previewEl}><strong>{preview.rows.length} new · {preview.duplicates} already saved</strong>{preview.warnings.map((w,i)=><small role="status" key={i}>{w}</small>)}<div className="exchange-list">{preview.rows.map(a=><article key={a.id}><strong>{a.title}</strong><small>{new Date(activityLocalInterval(a).start).toLocaleDateString()} · {allDayActivity(a)?'All day':new Date(a.start).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'})+' – '+new Date(a.end).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'})}</small></article>)}</div><div className="exchange-actions"><button disabled={busy||!preview.rows.length} onClick={()=>void save()}>Confirm import</button><button disabled={busy} onClick={()=>P(undefined)}>Discard preview</button></div></div>}
   <button disabled={busy} onClick={out}>Export activities (.ics)</button>
  </div>}
  {message&&<small role="status">{message}</small>}
 </section>
}
