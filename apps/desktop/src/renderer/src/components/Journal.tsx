import {useEffect,useMemo,useRef,useState} from 'react'
import {dayLog,activityDay,shiftDay,type Activity} from '../../../shared/activity'
import {moodEmoji,type JournalEntry} from '../../../shared/life'
import {closeLetter,openLetter} from '../../../shared/journal-layout'
import {walkDays} from '../../../shared/design/walk-days'
import {prettyDay} from '../../../shared/design/dates'
import {MoodPicker} from './MoodPicker'
import {LetterTools} from './LetterTools'
import {usePhotoAdder,type Album} from './Life'
import {Card} from './Card'
import {Icon} from './Icon'
import {PaperEditor,type PaperValue} from './paper-editor'
import './journal.css'

type Task={title:string;completedAt?:string;demo?:boolean}
type Details=Pick<JournalEntry,'mood'|'moodEmoji'|'book'>
// Very early entries could contain pasted image data; it was never meant to be text.
const clean=(entry?:JournalEntry)=>entry&&({...entry,body:entry.body.replace(/data:image\/[a-z0-9.+-]+;base64,[A-Za-z0-9+/=]+/gi,'')})
const detailsOf=(entry?:JournalEntry):Details=>({mood:entry?.mood??'',moodEmoji:entry?.moodEmoji,book:entry?.book??'Daily life'})
const mark=(page:PaperValue,d:Details)=>JSON.stringify([page.layout,page.texts,d.mood,d.moodEmoji??'',d.book])

/** A small month: which days have a letter, and a quick way to another one. */
function MiniMonth({day,entries,go}:{day:string;entries:JournalEntry[];go:(day:string)=>void}):React.JSX.Element{
  const [month,setMonth]=useState(day.slice(0,7))
  useEffect(()=>setMonth(day.slice(0,7)),[day])
  const first=month+'-01',lead=new Date(first+'T12:00').getDay(),length=new Date(Number(month.slice(0,4)),Number(month.slice(5)),0).getDate(),today=activityDay(Date.now())
  const days=Array.from({length:Math.ceil((lead+length)/7)*7},(_,n)=>shiftDay(first,n-lead)),turn=(n:number):void=>setMonth(shiftDay(first,n<0?-1:length).slice(0,7))
  return <section className="l3-card lc lc-month"><div className="lc-body">
    <header><button type="button" className="quiet" aria-label="Previous month" onClick={()=>turn(-1)}><Icon name="chevron-left" size={17}/></button><strong>{prettyDay(first,{month:'long',year:'numeric'})}</strong><button type="button" className="quiet" aria-label="Next month" onClick={()=>turn(1)}><Icon name="chevron-right" size={17}/></button></header>
    <div className="lc-weekdays" aria-hidden="true">{['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].map(d=><span key={d}>{d}</span>)}</div>
    <div className="lc-month-grid" onKeyDown={e=>walkDays(e,e.currentTarget.querySelectorAll('button'))}>{days.map(d=>{
      const entry=entries.find(e=>e.day===d),face=moodEmoji(entry)
      return <button type="button" key={d} aria-label={prettyDay(d,{weekday:'long',month:'long',day:'numeric'})+(entry?', letter written':'')} aria-pressed={d===day} className={(d===today?'today ':'')+(d.slice(0,7)!==month?'other ':'')+(entry?'written':'')} onClick={()=>{if(d!==day)go(d)}}><span>{Number(d.slice(8))}</span>{face&&<i>{face}</i>}</button>
    })}</div></div></section>
}

/** The letter of one day, as a page of its own: the same layout as in the web app. */
export function Journal({day,album,entries,go,tasks,activities,changed,onSaved,onDirty}:{
  day:string;album:Album;entries:JournalEntry[];go:(date:string)=>void
  tasks:Task[];activities:Activity[];changed:(day:string,entry?:JournalEntry)=>void;onSaved:()=>void;onDirty:(dirty:boolean)=>void
}):React.JSX.Element{
  const photos=useMemo(()=>album.photos.filter(p=>p.day===day),[album.photos,day]),adder=usePhotoAdder(album,day)
  const host=useRef<HTMLDivElement>(null)
  const editor=useRef<PaperEditor|null>(null)
  const saved=entries.find(e=>e.day===day)
  const [page,setPage]=useState<PaperValue>(()=>openLetter(clean(saved),day,photos.length))
  const [details,setDetails]=useState<Details>(()=>detailsOf(saved))
  const [baseline,setBaseline]=useState(()=>mark(page,details))
  const [query,search]=useState('')
  const [status,notify]=useState<{text:string;failed?:boolean}>({text:''})
  const [busy,wait]=useState(false)
  const [remove,ask]=useState(false)
  const [leaving,leave]=useState<string>()
  const dirty=mark(page,details)!==baseline
  const written=page.texts.some(t=>t.text.trim())

  const open=(entry?:JournalEntry):void=>{
    const next=openLetter(clean(entry),day,photos.length),d=detailsOf(entry)
    setPage(next);setDetails(d);setBaseline(mark(next,d));notify({text:''});ask(false);leave(undefined)
    editor.current?.load(next,photos.map(p=>({...p,src:p.thumb})))
  }
  useEffect(()=>onDirty(dirty),[dirty]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(()=>{
    const paper=new PaperEditor(host.current!,{onChange:value=>{setPage(value);notify({text:''});ask(false)},sharp:id=>window.api.lifeGet(id)})
    editor.current=paper
    return ()=>{paper.destroy();editor.current=null}
  },[])
  // Another day is another letter in the same window. The same letter can also change underneath, by a sync.
  const shown=useRef(day)
  useEffect(()=>{
    if(shown.current!==day||!dirty){shown.current=day;open(saved)}
    else notify({text:'This letter also changed on another device. Saving keeps your version.'})
  },[day,saved?.updatedAt]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(()=>editor.current?.setPhotos(photos.map(p=>({...p,src:p.thumb}))),[photos])

  const {rows,focus,water}=dayLog(activities,day,Date.now())
  const done=tasks.filter(t=>!t.demo&&t.completedAt&&activityDay(Date.parse(t.completedAt))===day)
  const facts=[done.length+(done.length===1?' task':' tasks')+' completed',Math.floor(focus/60000)+' min focus',water+' mL water',photos.length+(photos.length===1?' photo':' photos')]
  const notes=[...done.map(t=>'Finished '+t.title),...rows.filter(a=>a.kind==='activity').map(a=>a.title),...photos.map(p=>p.caption).filter(Boolean)]
  async function save():Promise<boolean>{
    wait(true)
    try{
      const entry={day,...details,...closeLetter(page,photos),updatedAt:Date.now()}
      await window.api.journalSave(entry)
      setBaseline(mark(page,details));changed(day,entry);return true
    }catch{notify({text:'Not saved. Your letter is still here, so you can try again.',failed:true});return false}
    finally{wait(false)}
  }
  async function erase():Promise<void>{
    wait(true)
    try{await window.api.journalDelete(day);changed(day);open(undefined);notify({text:'Entry deleted'})}
    catch{notify({text:'The entry could not be deleted. Please try again.',failed:true})}
    finally{wait(false)}
  }
  // Unsaved words are never dropped by a look at another day.
  function move(to:string,force=false):void{if(dirty&&!force)leave(to);else go(to)}
  const matches=entries.filter(e=>[e.title,e.day,e.book,e.body,e.mood].join(' ').toLowerCase().includes(query.trim().toLowerCase()))
  return <div className="lumi-journal"><section className="l3-card lc journal-letter"><div className="lc-body">
      <header><div className="journal-day"><button type="button" className="quiet" aria-label="Previous day" onClick={()=>move(shiftDay(day,-1))}><Icon name="chevron-left" size={18}/></button><label><strong>{prettyDay(day)}</strong><input type="date" required aria-label="Go to a day" value={day} onChange={e=>{if(e.target.value)move(e.target.value)}}/></label><button type="button" className="quiet" aria-label="Next day" onClick={()=>move(shiftDay(day,1))}><Icon name="chevron-right" size={18}/></button></div>
        <MoodPicker item={details} entries={entries} onChange={mood=>setDetails(d=>({...d,...mood}))}/></header>
      {leaving!==undefined&&<p className="journal-notice" role="alert"><span>This letter has unsaved changes.</span><button type="button" onClick={()=>leave(undefined)}>Keep writing</button><button type="button" className="journal-discard" onClick={()=>move(leaving,true)}>Discard</button><button type="button" className="journal-save" disabled={busy} onClick={()=>void save().then(ok=>{if(ok){onSaved();go(leaving)}})}>Save</button></p>}
      <div className="paper-host" ref={host}/>
      {adder.picker}
      <div className="journal-actions">
        {remove?<><span role="status">Delete this letter?</span><button type="button" onClick={()=>ask(false)}>Cancel</button><button type="button" disabled={busy} onClick={()=>void erase()}>Confirm delete</button></>:<>
          <button type="button" disabled={!!adder.progress} onClick={adder.choose}><Icon name="image" size={17}/>{adder.progress||'Add photos'}</button>
          <small role="status" className={status.failed?'failed':''}>{status.text||adder.message||(dirty?'Unsaved changes':'')}</small>
          {saved&&<button type="button" className="quiet journal-delete" aria-label="Delete this letter" title="Delete" onClick={()=>ask(true)}><Icon name="trash" size={16}/></button>}
          <button type="button" className="journal-save" disabled={busy||!(written||details.mood.trim()||photos.length||dirty)} onClick={()=>void save().then(ok=>{if(ok)onSaved()})}><Icon name="tick" size={16}/>Save journal</button>
        </>}
      </div>
    </div></section>
    <aside className="journal-side"><MiniMonth day={day} entries={entries} go={move}/>
      <Card icon="book" title="Letters" side={<span>{entries.length}</span>}>
        <label className="lc-field">Notebook<input list="journal-books" maxLength={60} value={details.book} onChange={e=>setDetails(d=>({...d,book:e.target.value}))}/></label>
        <datalist id="journal-books">{[...new Set(['Daily life','Food notes','Little trips',...entries.map(e=>e.book)])].map(b=><option key={b} value={b}/>)}</datalist>
        <label className="lc-search"><Icon name="search" size={16}/><input type="search" aria-label="Search letters" placeholder="Search letters" value={query} onChange={e=>search(e.target.value)}/></label>
        <div className="lc-stack journal-letters">{matches.slice(0,60).map(entry=><button type="button" className="lc-note" key={entry.day} aria-pressed={entry.day===day} onClick={()=>{if(entry.day!==day)move(entry.day)}}>
          <strong>{moodEmoji(entry)} {entry.title||clean(entry)!.body.slice(0,40)||entry.mood||'Letter'}</strong><small>{prettyDay(entry.day,{month:'short',day:'numeric',year:'numeric'})} · {entry.book}</small></button>)}
          {!matches.length&&<p className="lc-empty">{query?'No matching letters.':'Letters you save appear here.'}</p>}</div>
      </Card>
      <Card icon="star" title="This day" className="journal-facts"><small>{facts.join('  ·  ')}</small>{notes.map((text,i)=><p key={i}>{text}</p>)}</Card>
      <LetterTools day={day} go={move}/>
    </aside>
  </div>
}
