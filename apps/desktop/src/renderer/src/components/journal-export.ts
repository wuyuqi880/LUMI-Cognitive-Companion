import {normalizeJournalLayout,journalTextBlocks,type JournalEntry,type LifePhoto} from '../../../shared/life.ts'
import fiber from '../assets/lumi-paper-fiber.png'
import linen from '../assets/lumi-linen-weave.png'
import lace from '../assets/lumi-lace-trim.png'
export type ExportPhoto=Pick<LifePhoto,'id'|'day'|'kind'|'caption'> & {source:string}
export type LetterPage={day:string;index:number;canvas:HTMLCanvasElement}
export function memoryDays(days:string[],selected:string){return [...new Set(days)].filter(d=>/^\d{4}-\d{2}-\d{2}$/.test(d)&&d<selected&&d.slice(5)===selected.slice(5)).sort().reverse()}
export function letterRange(from:string,to:string){const a=Date.parse(from+'T00:00Z'),b=Date.parse(to+'T00:00Z');if(!/^\d{4}-\d{2}-\d{2}$/.test(from)||!/^\d{4}-\d{2}-\d{2}$/.test(to)||!Number.isFinite(a)||!Number.isFinite(b)||new Date(a).toISOString().slice(0,10)!==from||new Date(b).toISOString().slice(0,10)!==to||b<a||b-a>30*86400000)throw Error('Choose a date range of up to 31 days.')}
function loadImage(src:string){return new Promise<HTMLImageElement>((resolve,reject)=>{const img=new Image();img.onload=()=>resolve(img);img.onerror=()=>reject(Error('A saved image could not be opened.'));img.src=src})}
export function wrapLetter(text:string,measure:(s:string)=>number,max:number){
 const lines:string[]=[]
 for(const paragraph of text.replace(/\r\n/g,'\n').split('\n')){
  if(!paragraph){lines.push('');continue}
  let line=''
  // Segment grapheme clusters and words so CJK and long strings can wrap without broken emoji.
  const tokens=paragraph.match(/\s+|[^\s]+/gu)??[]
  for(const token of tokens){
   if(measure(line+token)<=max){line+=token;continue}
   if(line.trim()){lines.push(line.trimEnd());line=''}
   if(!token.trim())continue
   if(measure(token)<=max){line=token;continue}
   for(const g of new Intl.Segmenter(undefined,{granularity:'grapheme'}).segment(token)){if(line&&measure(line+g.segment)>max){lines.push(line);line=''}line+=g.segment}
  }
  lines.push(line.trimEnd())
 }
 return lines
}
const bgCache=new Map<string,Promise<HTMLImageElement>>()
function decoration(src:string){if(!bgCache.has(src))bgCache.set(src,loadImage(src));return bgCache.get(src)!}
async function paper(entry:JournalEntry){
 const l=normalizeJournalLayout(entry.layout),w=l.orientation==='landscape'?800:600,h=l.orientation==='landscape'?600:800
 const canvas=document.createElement('canvas');canvas.width=w*3;canvas.height=h*3
 const ctx=canvas.getContext('2d')!;ctx.scale(3,3)
 ctx.fillStyle=l.style==='lace'?'#f9fcff':l.style==='linen'?'#f9faf5':'#fffaf1';ctx.fillRect(0,0,w,h)
 const texture=await decoration(l.style==='linen'?linen:fiber)
 ctx.save();ctx.globalAlpha=.44;const pattern=ctx.createPattern(texture,'repeat');if(pattern){ctx.fillStyle=pattern;ctx.fillRect(0,0,w,h)}ctx.restore()
 ctx.strokeStyle=l.style==='lace'?'#c9e0ed':l.style==='linen'?'#a5bdb2':'#e1d8c9';ctx.lineWidth=l.style==='cotton'?9:15;ctx.strokeRect(8,8,w-16,h-16)
 ctx.strokeStyle=l.style==='lace'?'#f8fcff':'#d8d6c8';ctx.lineWidth=1;ctx.strokeRect(18,18,w-36,h-36)
 if(l.style==='lace'){const trim=await decoration(lace);for(let x=10;x<w-10;x+=120){ctx.drawImage(trim,x,9,120,18);ctx.drawImage(trim,x,h-27,120,18)}}
 if(l.ruled){ctx.strokeStyle='#a5aeb844';ctx.lineWidth=.7;for(let y=54;y<h-28;y+=28){ctx.beginPath();ctx.moveTo(26,y);ctx.lineTo(w-26,y);ctx.stroke()}}
 return {canvas,ctx,w,h,l}
}
export async function renderLetter(entry:JournalEntry,photos:ExportPhoto[],includeMetadata:boolean,progress?:(page:LetterPage)=>Promise<void>|void){
 if(photos.length>200)throw Error('Too many photos for one letter. Choose a smaller range.')
 const first=await paper(entry),{ctx,w,h,l}=first,overflow:{heading:string;lines:string[]}[]=[]
 const metadata=()=>{if(!includeMetadata)return;ctx.fillStyle='#506778';ctx.font='11px sans-serif';ctx.textAlign='right';ctx.fillText([entry.day,entry.mood,entry.book].filter(Boolean).join(' · ').slice(0,110),w-30,h-17);ctx.textAlign='left'}
 const overflowPhotos:ExportPhoto[]=[];const placed=photos.filter(p=>Boolean(l.photos[p.id]));const unplaced=photos.filter(p=>!l.photos[p.id]);const photoOnly=!journalTextBlocks(entry).some(t=>t.text.trim())&&!placed.length
 for(const [i,p] of photos.entries()){
  if(photoOnly||(!l.photos[p.id]&&unplaced.indexOf(p)>=8)){overflowPhotos.push(p);continue}
  const img=await loadImage(p.source),pos=l.photos[p.id]??{x:.15+(i%4)*.23,y:Math.min(.9,.64+Math.floor(i/4)*.13)}
  const scale=Math.min(w*.20/img.naturalWidth,h*.19/img.naturalHeight)
  const iw=img.naturalWidth*scale,ih=img.naturalHeight*scale,x=Math.max(20,Math.min(w-20-iw,pos.x*w-iw/2)),y=Math.max(24,Math.min(h-24-ih,pos.y*h-ih/2))
  ctx.save();ctx.shadowColor='#43566a38';ctx.shadowBlur=5;ctx.shadowOffsetY=2
  if(p.kind==='scenery'){ctx.fillStyle='#fff';ctx.fillRect(x-3,y-3,iw+6,ih+6)}
  ctx.drawImage(img,x,y,iw,ih);ctx.restore()
 }
 for(const t of journalTextBlocks(entry)){
  if(!t.text.trim())continue
  const size=t.kind==='title'?22:15,lh=t.kind==='title'?26:21
  ctx.font=(t.kind==='title'?'700 ':'400 ')+size+'px sans-serif';ctx.fillStyle='#354554'
  const x=t.x*w+3,y=t.y*h+3,bw=t.w*w-6,bh=t.h*h-6
  const lines=wrapLetter(t.text,s=>ctx.measureText(s).width,bw),fit=Math.max(0,Math.floor(bh/lh))
  // Follow saved layout; overflowing text is continued on extra pages.
  for(let i=0;i<Math.min(fit,lines.length);i++)ctx.fillText(lines[i],x,y+size+i*lh)
  if(lines.length>fit)overflow.push({heading:t.kind==='title'?'Title continued':'Letter continued',lines:lines.slice(fit)})
 }
 metadata();let index=0;if(!photoOnly||!overflowPhotos.length)await progress?.({day:entry.day,index:++index,canvas:first.canvas});else{first.canvas.width=0;first.canvas.height=0}
 // Explicit continuation pages, not silently clipped. Reflow remaining text for full width.
 for(const item of overflow){
  const pending=item.lines.join('\n');let remaining:string[]|undefined
  do{
   if(index>=100)throw Error('Letter requires too many pages.')
   const p=await paper(entry),c=p.ctx;c.fillStyle='#354554';c.font='700 17px sans-serif';c.fillText(item.heading,36,47);c.font='15px sans-serif'
   remaining??=wrapLetter(pending,s=>c.measureText(s).width,p.w-72)
   const visible=remaining.splice(0,Math.floor((p.h-105)/21))
   visible.forEach((s,i)=>c.fillText(s,36,78+i*21))
   if(includeMetadata){c.font='11px sans-serif';c.fillText(entry.day,36,p.h-17)}
   await progress?.({day:entry.day,index:++index,canvas:p.canvas})
  }while(remaining.length)
 }
 for(let i=0;i<overflowPhotos.length;i+=9){
  const p=await paper(entry),c=p.ctx,group=overflowPhotos.slice(i,i+9),cellW=(p.w-60)/3,cellH=(p.h-65)/3
  for(const [n,photo] of group.entries()){const img=await loadImage(photo.source),scale=Math.min((cellW-14)/img.naturalWidth,(cellH-14)/img.naturalHeight),iw=img.naturalWidth*scale,ih=img.naturalHeight*scale,x=30+(n%3)*cellW+(cellW-iw)/2,y=28+Math.floor(n/3)*cellH+(cellH-ih)/2;if(photo.kind==='scenery'){c.fillStyle='#fff';c.fillRect(x-3,y-3,iw+6,ih+6)}c.drawImage(img,x,y,iw,ih)}
  if(includeMetadata){c.font='11px sans-serif';c.fillStyle='#506778';c.fillText(entry.day,36,p.h-17)}
  await progress?.({day:entry.day,index:++index,canvas:p.canvas})
 }
 return index
}
export function canvasBlob(c:HTMLCanvasElement,mime='image/png'){return new Promise<Blob>((resolve,reject)=>c.toBlob(b=>b?resolve(b):reject(Error('Could not render page.')),mime,.94))}
const enc=new TextEncoder(),bytes=(s:string)=>enc.encode(s)
const concat=(parts:Uint8Array[])=>{const n=parts.reduce((sum,p)=>sum+p.length,0),out=new Uint8Array(n);let offset=0;for(const p of parts){out.set(p,offset);offset+=p.length}return out}
export function makeLetterPDF(pages:{width:number;height:number;jpeg:Uint8Array}[]){
 if(!pages.length)throw Error('No pages to export.')
 const parts:Uint8Array[]=[bytes('%PDF-1.4\n%LUMI\n')],offsets=[0];let pos=parts[0].length
 const add=(b:Uint8Array)=>{parts.push(b);pos+=b.length}
 const obj=(id:number,data:Uint8Array[])=>{offsets[id]=pos;add(bytes(id+' 0 obj\n'));data.forEach(add);add(bytes('\nendobj\n'))}
 obj(1,[bytes('<< /Type /Catalog /Pages 2 0 R >>')]);obj(2,[bytes('<< /Type /Pages /Count '+pages.length+' /Kids ['+pages.map((_,i)=>(3+i*3)+' 0 R').join(' ')+'] >>')])
 pages.forEach((p,i)=>{const id=3+i*3,land=p.width>p.height,w=land?792:594,h=land?594:792,draw='q\n'+w+' 0 0 '+h+' 0 0 cm\n/Im0 Do\nQ\n'
  obj(id,[bytes('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 '+w+' '+h+'] /Resources << /XObject << /Im0 '+(id+1)+' 0 R >> >> /Contents '+(id+2)+' 0 R >>')])
  obj(id+1,[bytes('<< /Type /XObject /Subtype /Image /Width '+p.width+' /Height '+p.height+' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length '+p.jpeg.length+' >>\nstream\n'),p.jpeg,bytes('\nendstream')])
  obj(id+2,[bytes('<< /Length '+bytes(draw).length+' >>\nstream\n'+draw+'endstream')])
 })
 const at=pos;add(bytes('xref\n0 '+offsets.length+'\n0000000000 65535 f \n'+offsets.slice(1).map(x=>String(x).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size '+offsets.length+' /Root 1 0 R >>\nstartxref\n'+at+'\n%%EOF\n'))
 return new Blob([concat(parts)],{type:'application/pdf'})
}
function crc32(data:Uint8Array){let crc=0xffffffff;for(const v of data){crc^=v;for(let k=0;k<8;k++)crc=(crc>>>1)^((crc&1)?0xedb88320:0)}return (crc^0xffffffff)>>>0}
export function makePNGZip(files:{name:string;data:Uint8Array}[]){
 const chunks:Uint8Array[]=[],dir:Uint8Array[]=[];let pos=0,total=0
 for(const f of files){const name=bytes(f.name),crc=crc32(f.data),n=f.data.length,local=new Uint8Array(30+name.length),l=new DataView(local.buffer);l.setUint32(0,0x04034b50,true);l.setUint16(4,20,true);l.setUint32(14,crc,true);l.setUint32(18,n,true);l.setUint32(22,n,true);l.setUint16(26,name.length,true);local.set(name,30)
 const central=new Uint8Array(46+name.length),c=new DataView(central.buffer);c.setUint32(0,0x02014b50,true);c.setUint16(4,20,true);c.setUint16(6,20,true);c.setUint32(16,crc,true);c.setUint32(20,n,true);c.setUint32(24,n,true);c.setUint16(28,name.length,true);c.setUint32(42,pos,true);central.set(name,46)
 chunks.push(local,f.data);dir.push(central);pos+=local.length+n;total+=central.length}
 const end=new Uint8Array(22),e=new DataView(end.buffer);e.setUint32(0,0x06054b50,true);e.setUint16(8,files.length,true);e.setUint16(10,files.length,true);e.setUint32(12,total,true);e.setUint32(16,pos,true)
 return new Blob([concat([...chunks,...dir,end])],{type:'application/zip'})
}
export function downloadLocal(blob:Blob,name:string){const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000)}
export async function exportLetters(days:string[],get:(day:string)=>Promise<{entry:JournalEntry;photos:ExportPhoto[]}>,format:'pdf'|'png',metadata:boolean,onProgress?:(s:string)=>void){
 if(!days.length)throw Error('No saved memories in this range.')
 const pdf:{width:number;height:number;jpeg:Uint8Array}[]=[],png:{name:string;data:Uint8Array}[]=[];let total=0
 for(const day of days){onProgress?.('Preparing '+day);const {entry,photos}=await get(day);await renderLetter(entry,photos,metadata,async p=>{
  if(pdf.length+png.length>=100)throw Error('Export exceeds 100 pages. Select a smaller range.')
  const b=await canvasBlob(p.canvas,format==='pdf'?'image/jpeg':'image/png'),data=new Uint8Array(await b.arrayBuffer());total+=data.length;if(total>150_000_000)throw Error('Export too large. Select a shorter range.')
  if(format==='pdf')pdf.push({width:p.canvas.width,height:p.canvas.height,jpeg:data});else png.push({name:'LUMI-'+day+'-'+p.index+'.png',data});p.canvas.width=0;p.canvas.height=0
 })}
 const name='LUMI-letters-'+days[0]+(days.length>1?'--'+days.at(-1):'')
 return format==='pdf'?{blob:makeLetterPDF(pdf),name:name+'.pdf',pages:pdf.length}:png.length===1?{blob:new Blob([Uint8Array.from(png[0].data)],{type:'image/png'}),name:png[0].name,pages:1}:{blob:makePNGZip(png),name:name+'.zip',pages:png.length}
}

export async function exportOriginalPhotos(days:string[],get:(day:string)=>Promise<{source:string;original:boolean}[]>,onProgress?:(s:string)=>void){
 const files:{name:string;data:Uint8Array}[]=[];let total=0,stored=0
 for(const day of days){
  onProgress?.('Preparing photos '+day)
  const photos=await get(day)
  for(const [index,photo] of photos.entries()){
   const match=/^data:image\/(jpeg|png|webp|avif|gif);base64,([A-Za-z0-9+/]+=*)$/.exec(photo.source)
   if(!match)throw Error('A saved photo has an unsupported format.')
   if(files.length>=1000||total+match[2].length*.75>150_000_000)throw Error('Photo archive too large. Select a shorter range.')
   const binary=atob(match[2]),data=Uint8Array.from(binary,c=>c.charCodeAt(0));total+=data.length
   if(!photo.original)stored++
   files.push({name:'LUMI-'+day+'-'+(index+1)+(photo.original?'':'-stored')+'.'+(match[1]==='jpeg'?'jpg':match[1]),data})
  }
 }
 if(!files.length)throw Error('No saved photos in this range.')
 return {blob:makePNGZip(files),name:'LUMI-photos-'+days[0]+(days.length>1?'--'+days.at(-1):'')+'.zip',count:files.length,stored}
}
