import {useEffect,useRef,useState} from 'react'
import {dayLog,activityDay,shiftDay,type Activity} from '../../../shared/activity'
import {moodEmoji,type JournalEntry,type LifePhoto} from '../../../shared/life'
import {closeLetter,openLetter} from '../../../shared/journal-layout'
import {MoodPicker} from './MoodPicker'
import {Icon} from './Icon'
import {PaperEditor,type PaperValue} from './paper-editor'
import './journal.css'

type Task={title:string;completedAt?:string;demo?:boolean}
type Details=Pick<JournalEntry,'mood'|'moodEmoji'|'book'>
// Very early entries could contain pasted image data; it was never meant to be text.
const clean=(entry?:JournalEntry)=>entry&&({...entry,body:entry.body.replace(/data:image\/[a-z0-9.+-]+;base64,[A-Za-z0-9+/=]+/gi,'')})
const detailsOf=(entry?:JournalEntry):Details=>({mood:entry?.mood??'',moodEmoji:entry?.moodEmoji,book:entry?.book??'Daily life'})
const mark=(page:PaperValue,d:Details)=>JSON.stringify([page.layout,page.texts,d.mood,d.moodEmoji??'',d.book])

export function Journal({day,photos,entries,close,go,tasks,activities,changed,onSaved}:{
  day:string;photos:LifePhoto[];entries:JournalEntry[];close:()=>void;go:(date:string)=>void
  tasks:Task[];activities:Activity[];changed:(day:string,entry?:JournalEntry)=>void;onSaved:()=>void
}):React.JSX.Element{
  const dialog=useRef<HTMLDialogElement>(null)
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
  const [expanded,expand]=useState(false)
  const dirty=mark(page,details)!==baseline
  const written=page.texts.some(t=>t.text.trim())

  const open=(entry?:JournalEntry):void=>{
    const next=openLetter(clean(entry),day,photos.length),d=detailsOf(entry)
    setPage(next);setDetails(d);setBaseline(mark(next,d));notify({text:''});ask(false);leave(undefined)
    editor.current?.load(next,photos.map(p=>({...p,src:p.thumb})))
  }
  useEffect(()=>{
    const d=dialog.current!
    d.showModal()
    d.focus()
    const paper=new PaperEditor(host.current!,{onChange:value=>{setPage(value);notify({text:''});ask(false)},sharp:id=>window.api.lifeGet(id)})
    editor.current=paper
    return ()=>{paper.destroy();editor.current=null;d.close()}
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
  function move(to:string,force=false):void{
    if(dirty&&!force){leave(to);return}
    if(to)go(to)
    else close()
  }
  const matches=entries.filter(e=>[e.title,e.day,e.book,e.body,e.mood].join(' ').toLowerCase().includes(query.trim().toLowerCase()))
  return <dialog ref={dialog} tabIndex={-1} className={'lumi-journal'+(expanded?' expanded':'')} aria-label="Journal" onCancel={e=>{e.preventDefault();move('')}}>
    <header><strong><Icon name="letter" size={21}/>My Journal</strong>
      <div className="journal-day"><button className="quiet" aria-label="Previous day" onClick={()=>move(shiftDay(day,-1))}><Icon name="chevron-left" size={17}/></button><span>{new Date(day+'T12:00').toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric',year:'numeric'})}</span><button className="quiet" aria-label="Next day" onClick={()=>move(shiftDay(day,1))}><Icon name="chevron-right" size={17}/></button></div>
      <div className="journal-header-actions"><button className="quiet lumi-dialog-close" aria-label="Close journal" title="Close" onClick={()=>move('')}><Icon name="close" size={18}/></button><button className="quiet journal-expand" aria-label={expanded?'Restore journal':'Expand journal'} title={expanded?'Restore':'Expand'} onClick={()=>expand(v=>!v)}><Icon name={expanded?'shrink':'expand'} size={17}/></button></div></header>
    {leaving!==undefined&&<p className="journal-notice" role="alert"><span>This letter has unsaved changes.</span><button onClick={()=>leave(undefined)}>Keep writing</button><button className="journal-discard" onClick={()=>move(leaving,true)}>Discard</button><button className="journal-save" disabled={busy} onClick={()=>void save().then(ok=>{if(ok){if(leaving)go(leaving);else onSaved()}})}>Save</button></p>}
    <div className="journal-spread">
      <aside>
        <input type="search" aria-label="Search journal" placeholder="Search entries" value={query} onChange={e=>search(e.target.value)}/>
        {matches.map(entry=><button key={entry.day} aria-pressed={entry.day===day} onClick={()=>{if(entry.day!==day)move(entry.day)}}>
          <small>{entry.day}{entry.mood&&<> &middot; {moodEmoji(entry)} {entry.mood}</>}</small>
          <strong>{entry.title||clean(entry)!.body.slice(0,36)||entry.mood}</strong><small>{entry.book}</small>
        </button>)}
        {!matches.length&&<p>{query?'No matching entries':'Your saved letters will appear here.'}</p>}
      </aside>
      <section className="journal-letter">
        <div className="journal-fields">
          <input list="journal-books" aria-label="Notebook" placeholder="Notebook" maxLength={60} value={details.book} onChange={e=>setDetails(d=>({...d,book:e.target.value}))}/>
          <datalist id="journal-books">{[...new Set(['Daily life','Food notes','Little trips',...entries.map(e=>e.book)])].map(b=><option key={b} value={b}/>)}</datalist>
          <MoodPicker item={details} entries={entries} onChange={mood=>setDetails(d=>({...d,...mood}))}/>
        </div>
        <div className="paper-host" ref={host}/>
        <div className="journal-facts"><small>{facts.join('  ·  ')}</small>
          {!!notes.length&&<details><summary>Moments from this day</summary>{notes.map((text,i)=><p key={i}>{text}</p>)}</details>}</div>
      </section>
    </div>
    <div className="journal-actions">
      {remove?<><span role="status">Delete this entry?</span><button onClick={()=>ask(false)}>Cancel</button><button disabled={busy} onClick={()=>void erase()}>Confirm delete</button></>:<>
        {saved&&<button onClick={()=>ask(true)}><Icon name="trash" size={16}/>Delete</button>}
        <small role="status" className={status.failed?'failed':''}>{status.text||(dirty?'Unsaved changes':'')}</small>
        <button className="journal-save" disabled={busy||!(written||details.mood.trim()||photos.length||dirty)} onClick={()=>void save().then(ok=>{if(ok)onSaved()})}><Icon name="tick" size={16}/>Save entry</button>
      </>}
    </div>
  </dialog>
}
