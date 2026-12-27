import {useEffect,useState} from 'react'
import {downloadLocal,exportOriginalPhotos,exportLetters,letterRange,memoryDays,type ExportPhoto} from './journal-export'
import './exchange.css'
export function LetterTools({day,go}:{day:string;go:(day:string)=>void}){
 const [from,F]=useState(day),[to,T]=useState(day),[metadata,M]=useState(false),[format,S]=useState<'pdf'|'png'|'originals'>('pdf'),[busy,B]=useState(false),[message,N]=useState(''),[memories,D]=useState<string[]>([]),[opened,O]=useState(false)
 useEffect(()=>{F(day);T(day);D([]);O(false);N('')},[day])
 async function exportNow(){
  B(true);N('Preparing letters...')
  try{
   letterRange(from,to);const [entries,photos]=await Promise.all([window.api.journalList(),window.api.lifeList(from,to)])
   const days=[...new Set([...entries.filter(j=>j.day>=from&&j.day<=to).map(j=>j.day),...photos.map(p=>p.day)])].sort()
   if(format==='originals'){const result=await exportOriginalPhotos(days,async key=>Promise.all(photos.filter(p=>p.day===key).map(async p=>{const original=p.hasOriginal?await window.api.lifeOriginal(p.id):null;return {source:original||await window.api.lifeGet(p.id),original:!!original}})),N);downloadLocal(result.blob,result.name);N(result.count+' photo(s) prepared; '+result.stored+' stored copy/copies without original.');return}
   const result=await exportLetters(days,async key=>{
    const list:ExportPhoto[]=[]
    for(const p of photos.filter(p=>p.day===key)){const source=(p.kind==='scenery'&&p.hasOriginal?await window.api.lifeOriginal(p.id):null)||await window.api.lifeGet(p.id);list.push({...p,source})}
    return {entry:entries.find(j=>j.day===key)??{day:key,book:'Daily life',title:'',body:'',mood:''},photos:list}
   },format,metadata,N)
   downloadLocal(result.blob,result.name);N(result.pages+' page(s) prepared. Check your downloads.')
  }catch(err){N(err instanceof Error?err.message:'Export could not be prepared.')}finally{B(false)}
 }
 async function find(){try{D(memoryDays(await window.api.memoryDays(),day));O(true)}catch{N('Could not read local memory dates.')}}
 return <section className="lumi-exchange letter-exchange">
  <details><summary>Export letters</summary>
   <div className="exchange-fields"><label>From<input type="date" value={from} onChange={e=>F(e.target.value)} disabled={busy}/></label><label>To<input type="date" value={to} onChange={e=>T(e.target.value)} disabled={busy}/></label></div>
   <div className="exchange-actions"><label>Format<select value={format} onChange={e=>S(e.target.value as 'pdf'|'png'|'originals')} disabled={busy}><option value="pdf">Printable PDF</option><option value="png">PNG / ZIP</option><option value="originals">Original photos ZIP</option></select></label><label className="exchange-check"><input type="checkbox" checked={metadata} onChange={e=>M(e.target.checked)} disabled={busy||format==='originals'}/> Include date, mood & notebook</label></div>
   {format==='originals'&&<small>Original files may include location or camera metadata. Older photos without originals are marked as stored copies.</small>}
   <small>Saved letters and photos only. Private text and images remain in the exported file; keep it somewhere safe.</small>
   <button disabled={busy} onClick={()=>void exportNow()}>{busy?'Preparing...':'Export locally'}</button>
  </details>
  <button disabled={busy} onClick={()=>void find()}>On this day</button>
  {opened&&<div className="exchange-memories">{memories.length?memories.map(d=><button key={d} onClick={()=>go(d)}>{new Date(d+'T12:00').toLocaleDateString(undefined,{year:'numeric',month:'long',day:'numeric'})}</button>):<small>No earlier memories for this day.</small>}</div>}
  {message&&<small role="status">{message}</small>}
 </section>
}
