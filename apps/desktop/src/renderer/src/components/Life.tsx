import { useEffect, useRef, useState } from 'react'
import type { JournalEntry, LifePhoto, PhotoKind } from '../../../shared/life'
import { preparePhoto, originalFile, manualCutout, type CutPoint } from './photo'
import {LifeSync} from './LifeSync'
import './life.css'
import {LetterTools} from './LetterTools'
import {Card} from './Card'
import {prettyDay} from '../../../shared/design/dates'
import {Icon} from './Icon'
import {PhotoZoom} from './photo-zoom'

const labels={auto:'Auto',scenery:'Scenery',food:'Food',drink:'Drink'}
export function useAlbum(active:boolean,first:string,last:string,showPhotos=true){
  const [entries,setEntries]=useState<JournalEntry[]>([])
  const [ready,setReady]=useState(false)
  const [photos,setPhotos]=useState<LifePhoto[]>([])
  const [version,setVersion]=useState(0)
  const [error,setError]=useState('')
  useEffect(()=>{
    if(!active)return
    let live=true
    Promise.all([showPhotos?window.api.lifeList(first,last):Promise.resolve([] as LifePhoto[]),window.api.journalList()]).then(([rows,journal])=>{
      if(live){setEntries(journal);setReady(true);setPhotos(rows);setError('')}
    }).catch(()=>{if(live)setError('Could not open the local album.')})
    return ()=>{live=false}
  },[active,first,last,version,showPhotos])
  const reload=():void=>setVersion(v=>v+1)
  // Reading a large album takes a moment. A letter that was just saved or deleted is shown at once,
  // so opening it again can never bring back the older text.
  const letterChanged=(day:string,entry?:JournalEntry):void=>{setEntries(list=>[...list.filter(e=>e.day!==day),...(entry?[entry]:[])].sort((a,b)=>b.day.localeCompare(a.day)));reload()}
  return {entries,ready,photos,error,reload,letterChanged}
}
export type Album=ReturnType<typeof useAlbum>

/** Adds pictures to one day and says how it went. Used by the Life page and by Home. */
export function usePhotoAdder(album:Album,day:string){
  const [progress,setProgress]=useState('')
  const [message,setMessage]=useState('')
  const input=useRef<HTMLInputElement>(null)
  useEffect(()=>setMessage(''),[day])
  async function add(files:File[]):Promise<void>{
    let failed=0,kept=0
    setMessage('')
    for(const [i,file] of files.entries()){
      setProgress('Preparing '+(i+1)+' / '+files.length+' for '+day)
      try{
        const data=await preparePhoto(file,'auto')
        await window.api.lifeAdd({day,original:await originalFile(file),caption:'',...data})
        if(data.fallback)kept++
      }catch{failed++}
    }
    setProgress('')
    album.reload()
    setMessage(failed?failed+' could not be added. Try a clearer picture.':files.length+' saved for '+day+(kept?' ('+kept+' kept in full)':''))
  }
  const picker=<input hidden ref={input} type="file" multiple accept="image/jpeg,image/png,image/webp,image/avif" onChange={e=>{
    const files=Array.from(e.target.files??[])
    e.target.value=''
    if(files.length)void add(files)
  }}/>
  return {progress,message,picker,choose:()=>input.current?.click()}
}

export function PhotoStack({photos}:{photos:LifePhoto[]}):React.JSX.Element {
  const top=photos.slice(-3)
  return <span className={'life-stack n'+top.length}>
    {top.map(photo=><img key={photo.id} className={'life-photo '+photo.kind} alt={photo.caption||labels[photo.kind]} src={photo.thumb}/>)}
    {photos.length>3&&<small>+{photos.length-3}</small>}
  </span>
}

function Viewer({photo,close,remove}:{photo:LifePhoto;close:()=>void;remove:()=>void}):React.JSX.Element {
  const dialog=useRef<HTMLDialogElement>(null)
  const [picture,setPicture]=useState('')
  const [busy,setBusy]=useState(false)
  const [original,setOriginal]=useState('')
  const [show,setShow]=useState(false)
  const [drawing,setDrawing]=useState(false)
  const [points,setPoints]=useState<CutPoint[]>([])
  const path=useRef<CutPoint[]>([])
  const dragging=useRef(false)
  const loadOriginal=async()=>{const url=original||await window.api.lifeOriginal(photo.id);if(!url)throw Error();setOriginal(url);return url}
  async function startEdit(){try{await loadOriginal();setPoints([]);path.current=[];setDrawing(true);setError('')}catch{setError('Original unavailable.')}}
  async function apply(){setBusy(true);try{const [prefix,encoded]=original.split(',');const blob=new Blob([Uint8Array.from(atob(encoded),c=>c.charCodeAt(0))],{type:prefix.slice(5,-7)});const data=await manualCutout(blob,points,photo.kind);await window.api.lifeAdd({...data,caption:photo.caption,day:photo.day,replaceId:photo.id});remove()}catch{setError('Could not save outline. The saved photo is unchanged.')}finally{setBusy(false)}}
  function point(e:React.PointerEvent<SVGSVGElement>){const b=e.currentTarget.getBoundingClientRect();return {x:Math.max(0,Math.min(1,(e.clientX-b.left)/b.width)),y:Math.max(0,Math.min(1,(e.clientY-b.top)/b.height))}}
  async function change(mode:PhotoKind|'auto'|'original'){
    setBusy(true)
    setError('')
    try{
      const url=original||await window.api.lifeOriginal(photo.id)
      if(!url)throw Error()
      setOriginal(url)
      if(mode==='original'){setShow(!show);return}
      const [prefix,encoded]=url.split(',')
      const blob=new Blob([Uint8Array.from(atob(encoded),c=>c.charCodeAt(0))],{type:prefix.slice(5,-7)})
      const data=await preparePhoto(blob,mode)
      await window.api.lifeAdd({...data,caption:photo.caption,day:photo.day,replaceId:photo.id})
      remove()
    }catch{setError('Could not process this photo. The saved version is unchanged.')}
    finally{setBusy(false)}
  }
  const [caption,setCaption]=useState(photo.caption)
  async function saveCaption(){
    setBusy(true);setError('')
    try{await window.api.lifeCaption(photo.id,caption.trim());remove()}catch{setError('Could not save caption.')}finally{setBusy(false)}
  }
  const [confirm,setConfirm]=useState(false)
  const [error,setError]=useState('')
  useEffect(()=>{
    const modal=dialog.current!
    modal.showModal()
    window.api.lifeGet(photo.id).then(setPicture).catch(()=>setError('Photo unavailable.'))
    return ()=>modal.close()
  },[photo.id])
  return <dialog className="life-view" ref={dialog} onCancel={close} onClick={e=>{if(e.target===e.currentTarget)close()}}>
    <section>
      <header><strong>{photo.day}</strong><div className="life-view-actions"><button disabled={busy} onClick={()=>setConfirm(true)}>Delete photo</button><button className="lumi-dialog-close" aria-label="Close photo" title="Close" onClick={close}><Icon name="close" size={18}/></button></div></header>
      {drawing?<><p className="lasso-hint">Draw around the subject, including the bowl. Release to close the outline.</p><div className="lasso-stage"><img src={original} draggable={false} alt="Original for editing"/><svg viewBox="0 0 1000 1000" preserveAspectRatio="none" aria-label="Draw photo outline" onPointerDown={e=>{if(busy)return;e.currentTarget.setPointerCapture(e.pointerId);dragging.current=true;path.current=[point(e)];setPoints(path.current)}} onPointerMove={e=>{if(!dragging.current||path.current.length>=10000)return;path.current=[...path.current,point(e)];setPoints(path.current)}} onPointerUp={()=>{dragging.current=false}} onPointerCancel={()=>{dragging.current=false}}><polygon points={points.map(p=>p.x*1000+','+p.y*1000).join(' ')} fill="#86bbd44d" stroke="#fff" strokeWidth="2" vectorEffect="non-scaling-stroke"/><polyline points={points.map(p=>p.x*1000+','+p.y*1000).join(' ')} fill="none" stroke="#245c82" strokeWidth="1.5" vectorEffect="non-scaling-stroke" strokeDasharray="5 3"/></svg></div><div className="life-correct"><button disabled={busy} onClick={()=>{setDrawing(false);setPoints([])}}>Cancel</button><button disabled={busy} onClick={()=>{setPoints([]);path.current=[]}}>Redraw</button><button disabled={busy||points.length<3} onClick={()=>void apply()}>Apply cutout</button></div></>:<>
      <img className={'life-photo '+photo.kind} src={show?original:picture||photo.thumb} alt={photo.caption||'Photo'}/>
      {photo.hasOriginal?<div className="life-correct">
        {photo.kind!=='scenery'&&<button disabled={busy} onClick={()=>void change('original')}>{show?'Show cutout':'Show original'}</button>}
        <button disabled={busy} onClick={()=>void startEdit()}>Edit cutout</button>
        {photo.kind!=='scenery'&&<button disabled={busy} onClick={()=>void change('scenery')}>Use full photo</button>}
        {photo.kind!=='scenery'&&<button disabled={busy} onClick={()=>void change(photo.kind)}>Retry cutout</button>}
        {busy&&<small>Processing...</small>}
      </div>:<small>Original unavailable for this older photo.</small>}
      </>}
      <form className="life-caption" onSubmit={e=>{e.preventDefault();void saveCaption()}}><input aria-label="Photo caption" placeholder="Add a caption (optional)" maxLength={120} value={caption} onChange={e=>setCaption(e.target.value)} disabled={busy}/><button disabled={busy||caption.trim()===photo.caption}>Save caption</button></form>
      {error&&<p role="alert">{error}</p>}
      {confirm?<footer>Remove from Life?
        <button onClick={()=>setConfirm(false)}>Cancel</button>
        <button onClick={()=>void window.api.lifeRemove(photo.id).then(remove).catch(()=>setError('Unable to remove photo.'))}>Remove</button>
      </footer>:null}
    </section>
  </dialog>
}

export function LifePanel({album,day,open,go,setupSync,children}:{album:Album;day:string;open:()=>void;go:(day:string)=>void;setupSync:()=>void;children?:React.ReactNode}):React.JSX.Element {
  const [selected,setSelected]=useState<LifePhoto>()
  const photos=album.photos.filter(p=>p.day===day),{progress,message,picker,choose}=usePhotoAdder(album,day)
  useEffect(()=>setSelected(undefined),[day])
  return <div className="life-panel">
    <Card icon="calendar" title={prettyDay(day)}><button type="button" disabled={!album.ready} className="journal-open l3-outline-action" onClick={open}><Icon name="letter" size={17}/>{album.entries.some(e=>e.day===day)?'Open this day’s letter':'Write a letter for this day'}</button></Card>
    <Card icon="image" title="Memories" side={<span>{photos.length} {photos.length===1?'photo':'photos'}</span>}>
      {picker}
      <button type="button" className="life-add l3-primary-btn" disabled={!!progress} onClick={choose}>{progress||<><Icon name="plus" size={17}/>Add photos</>}</button>
      {(album.error||message)&&<small role="status">{album.error||message}</small>}
      {photos.length?<div className="life-gallery lc-photos">{photos.map(photo=><button type="button" key={photo.id} onClick={()=>setSelected(photo)}>
        <img className={'life-photo '+photo.kind} src={photo.thumb} alt={photo.caption||labels[photo.kind]}/>
        {photo.caption&&<span>{photo.caption}</span>}
      </button>)}</div>:!progress&&<p className="lc-empty">Photos you add for this day become little stickers on the calendar.</p>}
      <LifeSync refresh={album.reload} setup={setupSync}/>
    </Card>
    {children}
    <LetterTools day={day} go={go}/>
    {selected&&<Viewer photo={selected} close={()=>setSelected(undefined)} remove={()=>{setSelected(undefined);album.reload()}}/>}
  </div>
}


export function DayGallery({photos,day,origin,close}:{photos:LifePhoto[];day:string;origin:{x:number;y:number};close:()=>void}):React.JSX.Element{
  const dialog=useRef<HTMLDialogElement>(null)
  const stage=useRef<HTMLDivElement>(null)
  const zoom=useRef<PhotoZoom|null>(null)
  const [zoomed,setZoomed]=useState(false)
  const [index,setIndex]=useState(0)
  const [images,setImages]=useState<Record<string,string>>({})
  const [playing,play]=useState(false)
  const [failure,setFailure]=useState<string[]>([])
  const count=photos.length,now=photos[index]
  const show=(i:number):void=>{zoom.current?.reset();setIndex((i+count)%count)}
  useEffect(()=>{const d=dialog.current!;d.showModal();return()=>d.close()},[])
  useEffect(()=>{
    const el=stage.current!,z=new PhotoZoom(el,()=>el.querySelector('.current'),setZoomed)
    zoom.current=z
    return()=>{z.destroy();zoom.current=null}
  },[])
  useEffect(()=>{
    let active=true
    const nearby=photos.filter((_,i)=>Math.min(Math.abs(i-index),count-Math.abs(i-index))<=2)
    for(const p of nearby)if(!images[p.id]&&!failure.includes(p.id)){
      window.api.lifeOriginal(p.id).then(url=>{if(!active)return;if(url)setImages(prev=>({...prev,[p.id]:url}));else setFailure(prev=>[...prev,p.id])}).catch(()=>{if(active)setFailure(prev=>[...prev,p.id])})
    }
    return()=>{active=false}
  },[index,photos,images,failure,count])
  // Looking closely at one picture pauses the slideshow.
  useEffect(()=>{if(!playing||zoomed||count<2)return;const t=setInterval(()=>setIndex(i=>(i+1)%count),1400);return()=>clearInterval(t)},[playing,zoomed,count])
  return <dialog ref={dialog} className="life-fan" aria-label={"Photos for "+day} onCancel={close} onClick={e=>{if(e.target===e.currentTarget)close()}}
    onKeyDown={e=>{
      if(e.key==='ArrowLeft'){e.preventDefault();show(index-1)}
      if(e.key==='ArrowRight'){e.preventDefault();show(index+1)}
      if(e.key==='+'||e.key==='=')zoom.current?.by(1.4)
      if(e.key==='-')zoom.current?.by(1/1.4)
      if(e.key==='0')zoom.current?.reset()
    }}
    style={{'--fan-dx':origin.x+'px','--fan-dy':origin.y+'px'} as React.CSSProperties}>
    <section className="life-fan-sheet">
      <header><strong>{now?.caption}</strong><button className="lumi-dialog-close" aria-label="Close gallery" title="Close" onClick={close}><Icon name="close" size={18}/></button></header>
      <div ref={stage} className="life-fan-stage" onWheel={e=>{if(Math.abs(e.deltaX)>8||Math.abs(e.deltaY)>8){const t=Date.now();if(t-Number(e.currentTarget.dataset.lastWheel||0)>140){e.currentTarget.dataset.lastWheel=String(t);show(index+((e.deltaX||e.deltaY)>0?1:-1))}}}}>
        {photos.map((p,i)=>{let offset=(i-index+count)%count;if(offset>count/2)offset-=count;if(Math.abs(offset)>2)return null;return <button key={p.id} className={'life-fan-card'+(offset===0?' current':'')} aria-label={'Photo '+(i+1)} onClick={()=>{if(offset&&!zoom.current?.moved)show(i)}} style={{'--offset':offset,zIndex:5-Math.abs(offset)} as React.CSSProperties}>
          {images[p.id]?<img src={images[p.id]} draggable={false} alt={p.caption||'Original photo'}/>:<span>{failure.includes(p.id)?'Original not available':'Opening photo…'}</span>}
        </button>})}
      </div>
      <footer>{count>1&&<><button aria-label="Previous photo" title="Previous" onClick={()=>show(index-1)}><Icon name="chevron-left"/></button><button className="life-fan-play" aria-pressed={playing} aria-label={playing?"Pause memories":"Play memories"} title={playing?"Pause":"Play"} onClick={()=>{zoom.current?.reset();play(!playing)}}><Icon name={playing?'stop':'play'} size={17}/></button><button aria-label="Next photo" title="Next" onClick={()=>show(index+1)}><Icon name="chevron-right"/></button><i/></>}
        <button aria-label="Zoom out" title="Zoom out" disabled={!zoomed} onClick={()=>zoom.current?.by(1/1.6)}><Icon name="minus" size={17}/></button><button aria-label="Zoom in" title="Zoom in (or double-click)" onClick={()=>zoom.current?.by(1.6)}><Icon name="plus" size={17}/></button></footer>
    </section>
  </dialog>
}
