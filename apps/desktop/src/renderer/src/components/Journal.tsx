import {useEffect,useRef,useState} from 'react'
import {dayLog,activityDay,type Activity} from '../../../shared/activity'
import {moodEmoji,normalizeJournalLayout,type JournalEntry,type LifePhoto,type JournalLayout,type JournalText,journalTextBlocks} from '../../../shared/life'
import {MoodPicker} from './MoodPicker'
import './journal.css'

type Task={title:string;completedAt?:string;demo?:boolean}
const blank=(day:string):JournalEntry=>({day,title:'',book:'Daily life',body:'',mood:''})
export function Journal({day,photos,entries,close,go,tasks,activities,refresh,onSaved}:{
  day:string;photos:LifePhoto[];entries:JournalEntry[];close:()=>void;go:(date:string)=>void
  tasks:Task[];activities:Activity[];refresh:()=>void;onSaved:()=>void
}):React.JSX.Element{
  const dialog=useRef<HTMLDialogElement>(null)
  const saved=entries.find(e=>e.day===day)
  const clean=(entry:JournalEntry)=>({...entry,body:entry.body.replace(/data:image\/[a-z0-9.+-]+;base64,[A-Za-z0-9+/=]+/gi,'')})
  const [item,set]=useState(()=>saved?clean(saved):blank(day))
  const [baseline,setBaseline]=useState(()=>saved?clean(saved):blank(day))
  const [query,search]=useState('')
  const [status,notify]=useState('')
  const [busy,wait]=useState(false)
  const [remove,ask]=useState(false)
  const [discard,leave]=useState<string>()
  const layout=normalizeJournalLayout(item.layout)
  const paper=useRef<HTMLDivElement>(null)
  const dragging=useRef<{id:string;mode:'photo'|'move'|'resize';startX:number;startY:number;block?:JournalText}|null>(null)
  const [expanded,expand]=useState(false)
  const texts=journalTextBlocks(item)
  const updateTexts=(next:JournalText[])=>edit({layout:{...layout,texts:next},title:next.find(t=>t.kind==='title')?.text??'',body:next.filter(t=>t.kind==='body').map(t=>t.text).join('\n')})
  const addText=(x=.34+(texts.length%3)*.12,y=.48+(texts.length%4)*.065)=>{if(texts.length>=40)return;updateTexts([...texts,{id:crypto.randomUUID(),kind:'body',text:'',x:Math.min(.70,Math.max(.03,x)),y:Math.min(.76,Math.max(.04,y)),w:.27,h:.18}])}
  const updateText=(id:string,text:string)=>updateTexts(texts.map(t=>t.id===id?{...t,text}:t))
  const dirty=JSON.stringify(layout)!==JSON.stringify(normalizeJournalLayout(baseline.layout))||item.title!==baseline.title||item.body!==baseline.body||item.book!==baseline.book||item.mood!==baseline.mood||(item.moodEmoji??'')!==(baseline.moodEmoji??'')
  useEffect(()=>{
    const d=dialog.current!
    d.showModal()
    return ()=>d.close()
  },[])
  const {rows,focus,water}=dayLog(activities,day,Date.now())
  const done=tasks.filter(t=>!t.demo&&t.completedAt&&activityDay(Date.parse(t.completedAt))===day)
  const facts=[done.length+' tasks completed',Math.floor(focus/60000)+' min focus',water+' mL water',photos.length+(photos.length===1?' photo':' photos')]
  const notes=[...done.map(t=>'Finished '+t.title),...rows.filter(a=>a.kind==='activity').map(a=>a.title),...photos.map(p=>p.caption).filter(Boolean)]
  const edit=(change:Partial<JournalEntry>)=>{set(prev=>({...prev,...change}));notify('');ask(false)}
  const changeLayout=(change:Partial<JournalLayout>)=>edit({layout:{...layout,...change}})
  useEffect(()=>{
    const start=(e:PointerEvent)=>{
      const target=e.target
      if(!(target instanceof HTMLElement)||!paper.current?.contains(target)||e.button!==0)return
      const photo=target.dataset.journalPhoto
      const handle=target.closest<HTMLElement>('[data-journal-handle]')
      if(photo){dragging.current={id:photo,mode:'photo',startX:e.clientX,startY:e.clientY};e.preventDefault();return}
      if(handle){const id=handle.dataset.journalHandle!,box=handle.closest<HTMLElement>('.journal-text-box')
        if(!box)return
        dragging.current={id,mode:handle.dataset.mode==='resize'?'resize':'move',startX:e.clientX,startY:e.clientY,block:{id,kind:'body',text:'',x:parseFloat(box.style.left)/100,y:parseFloat(box.style.top)/100,w:parseFloat(box.style.width)/100,h:parseFloat(box.style.height)/100}}
        e.preventDefault()
      }
    }
    const move=(e:PointerEvent)=>{
      const drag=dragging.current
      if(!drag||!paper.current)return
      const box=paper.current.getBoundingClientRect()
      if(drag.mode==='photo'){
        const x=Math.max(.08,Math.min(.92,(e.clientX-box.left)/box.width)),y=Math.max(.08,Math.min(.92,(e.clientY-box.top)/box.height))
        set(prev=>{const l=normalizeJournalLayout(prev.layout);return {...prev,layout:{...l,photos:{...l.photos,[drag.id]:{x,y}}}}})
      }else{
        const t=drag.block!,dx=(e.clientX-drag.startX)/box.width,dy=(e.clientY-drag.startY)/box.height
        const geometry=drag.mode==='resize'?{w:Math.max(.20,Math.min(.97-t.x,t.w+dx)),h:Math.max(.10,Math.min(.96-t.y,t.h+dy))}:{x:Math.max(.03,Math.min(.97-t.w,t.x+dx)),y:Math.max(.04,Math.min(.96-t.h,t.y+dy))}
        set(prev=>{const l=normalizeJournalLayout(prev.layout);return {...prev,layout:{...l,texts:journalTextBlocks(prev).map(b=>b.id===drag.id?{...b,...geometry}:b)}}})
      }
    }
    const end=(e:PointerEvent)=>{if(dragging.current)move(e);dragging.current=null}
    const cancel=()=>{dragging.current=null}
    window.addEventListener('pointerdown',start,true);window.addEventListener('pointermove',move,true);window.addEventListener('pointerup',end,true);window.addEventListener('pointercancel',cancel,true)
    return ()=>{window.removeEventListener('pointerdown',start,true);window.removeEventListener('pointermove',move,true);window.removeEventListener('pointerup',end,true);window.removeEventListener('pointercancel',cancel,true)}
  },[])
  async function save(deleting=false){
    wait(true)
    try{
      if(deleting){await window.api.journalDelete(day);set(blank(day));setBaseline(blank(day))}
      else {const next={...item,layout:{...layout,texts},updatedAt:Date.now()};await window.api.journalSave(next);set(next);setBaseline(next)}
      refresh()
      ask(false)
      if(deleting)notify('Entry deleted');else onSaved()
    }catch{notify('Changes could not be saved. Please try again.')}
    finally{wait(false)}
  }
  function move(to:string,force=false){
    if(dirty&&!force){leave(to);return}
    if(to)go(to)
    else close()
  }
  const matches=entries.filter(e=>[e.title,e.day,e.book,e.body,e.mood].join(' ').toLowerCase().includes(query.trim().toLowerCase()))
  return <dialog ref={dialog} className={"lumi-journal"+(expanded?" expanded":"")} onCancel={e=>{e.preventDefault();move('')}}>
    <header><strong>My Journal</strong><span>{day}</span><div className="journal-header-actions"><button className="lumi-dialog-close" aria-label="Close journal" title="Close" onClick={()=>move('')}>&times;</button><button className="journal-expand" aria-label={expanded?"Restore journal":"Expand journal"} title={expanded?"Restore":"Expand editor"} onClick={()=>expand(v=>!v)}>{expanded?"Restore":"Expand"}</button></div></header>
    {discard!==undefined&&<footer>Discard unsaved changes?<button onClick={()=>leave(undefined)}>Keep writing</button><button onClick={()=>move(discard,true)}>Discard</button></footer>}
    <div className="journal-spread">
      <aside>
        <input type="search" aria-label="Search journal" placeholder="Search entries" value={query} onChange={e=>search(e.target.value)}/>
        {matches.map(entry=><button key={entry.day} aria-pressed={entry.day===day} onClick={()=>{if(entry.day!==day)move(entry.day)}}>
          <small>{entry.day}{entry.mood&&<> &middot; {moodEmoji(entry)} {entry.mood}</>}</small>
          <strong>{entry.title||clean(entry).body.slice(0,36)||entry.mood}</strong><small>{entry.book}</small>
        </button>)}
        {!matches.length&&<p>{query?'No matching entries':'Your saved pages will appear here.'}</p>}
      </aside>
      <section className="journal-letter">
        <div className="journal-fields">
          <input list="journal-books" aria-label="Notebook" placeholder="Notebook" maxLength={60} value={item.book} onChange={e=>edit({book:e.target.value})}/>
          <datalist id="journal-books">{[...new Set(['Daily life','Food notes','Little trips',...entries.map(e=>e.book)])].map(b=><option key={b} value={b}/>)}</datalist>
          <MoodPicker item={item} entries={entries} onChange={edit}/>
        </div>
        <div className="journal-tools" aria-label="Letter design">
          <div className="journal-style-picker">{(['cotton','lace','linen'] as const).map(style=><button key={style} className={'paper-option '+style} aria-pressed={layout.style===style} onClick={()=>changeLayout({style})}>{style==='cotton'?'Cotton':style==='lace'?'Blue lace':'Linen'}</button>)}</div>
          <div className="journal-format"><button aria-pressed={layout.orientation==='portrait'} onClick={()=>changeLayout({orientation:'portrait'})}>Portrait</button><button aria-pressed={layout.orientation==='landscape'} onClick={()=>changeLayout({orientation:'landscape'})}>Landscape</button><button aria-pressed={layout.ruled} onClick={()=>changeLayout({ruled:true})}>Ruled</button><button aria-pressed={!layout.ruled} onClick={()=>changeLayout({ruled:false})}>Blank</button><button className="journal-add-text" disabled={texts.length>=40} onClick={()=>addText()}>+ Text</button></div>
        </div>
        <div ref={paper} className={'journal-paper '+layout.style+' '+layout.orientation+(layout.ruled?' ruled':' plain')} onDoubleClick={e=>{if(e.target===paper.current){const r=paper.current.getBoundingClientRect();addText((e.clientX-r.left)/r.width,(e.clientY-r.top)/r.height)}}}>
          {layout.ruled&&<div className="journal-rules" aria-hidden="true"/>}
          {texts.map(t=><div key={t.id} className="journal-text-box" style={{left:t.x*100+'%',top:t.y*100+'%',width:t.w*100+'%',height:t.h*100+'%'}}>
            <div className="journal-text-actions"><button type="button" className="journal-text-move" data-journal-handle={t.id} title="Drag text" aria-label="Move text box">::</button><button type="button" title="Remove text box" aria-label="Remove text box" onClick={()=>updateTexts(texts.filter(b=>b.id!==t.id))}>&times;</button></div>
            {t.kind==='title'?<input className="journal-title" placeholder="Title" aria-label="Journal title" maxLength={120} value={t.text} onChange={e=>updateText(t.id,e.target.value)}/>:<textarea className="journal-body" spellCheck={false} aria-label="Journal text" placeholder="Write here..." maxLength={Math.max(t.text.length,30000-texts.filter(b=>b.kind==='body'&&b.id!==t.id).reduce((n,b)=>n+b.text.length+1,0))} value={t.text} onChange={e=>updateText(t.id,e.target.value)}/>}
            <button type="button" className="journal-text-resize" data-journal-handle={t.id} data-mode="resize" aria-label="Resize text box" title="Drag to resize">&#x2921;</button>
          </div>)}
          {!!photos.length&&<div className="journal-photos">{photos.map((p,i)=>{const pos=layout.photos[p.id]??{x:.15+(i%4)*.23,y:Math.min(.9,.64+Math.floor(i/4)*.13)};return <img draggable={false} className={'life-photo '+p.kind} key={p.id} alt={p.caption||'Journal photo'} title="Drag to position" src={p.thumb} style={{left:pos.x*100+'%',top:pos.y*100+'%'}} data-journal-photo={p.id}/>})}</div>}
        </div>
        <small>{facts.join('  /  ')}</small>
        {!!notes.length&&<details><summary>Moments from this day</summary>{notes.map((text,i)=><p key={i}>{text}</p>)}</details>}
      </section>
    </div>
    <div className="journal-actions">
          {remove?<><span>Delete this entry?</span><button onClick={()=>ask(false)}>Cancel</button><button onClick={()=>void save(true)}>Confirm delete</button></>:<>
            {saved&&<button onClick={()=>ask(true)}>Delete</button>}
            <button className="journal-save" disabled={busy||!(item.title.trim()||item.body.trim()||item.mood.trim()||photos.length||item.layout)} onClick={()=>void save()}>Save entry</button>
          </>}
        <small role="status">{status}</small>
    </div>
  </dialog>
}
