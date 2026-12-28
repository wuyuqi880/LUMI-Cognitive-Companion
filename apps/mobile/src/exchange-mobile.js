// Letter export, calendar files and "On this day". Rendering, parsing and identities are shared
// with Windows; files are created and read on this device only.
import {parseCalendar,exportCalendar,initialCalendarRange,allDayActivity} from '../../desktop/src/shared/calendar-ics.ts'
import {downloadLocal,exportOriginalPhotos,exportLetters,letterRange,memoryDays} from '../../desktop/src/renderer/src/components/journal-export.ts'
import {activityRecordDay,activityLocalInterval} from '../../desktop/src/shared/activity.ts'
import {applySync,make} from './store.js'
import {errorText,esc,icon,plural,prettyDay} from './ui.js'

let open='',currentDay='',range,from,to,format='pdf',metadata=false,preview=null,message='',busy=false,memories=null
function followDay(day){if(currentDay!==day){currentDay=day;range=initialCalendarRange(day);from=to=day;preview=null;message='';memories=null;if(open==='memories')open=''}}
const dates=(a,b)=>'<div class="two"><label class="field">From<input name="from" type="date" required value="'+esc(a)+'"></label><label class="field">To<input name="to" type="date" required value="'+esc(b)+'"></label></div>'
const activities=records=>records.filter(r=>!r.deleted&&r.type==='activity'&&r.data.entry).map(r=>r.data.entry)
const option=(value,label)=>'<option value="'+value+'"'+(format===value?' selected':'')+'>'+label+'</option>'

const letterForm=()=>'<form id="letter-export-form">'+dates(from,to)+'<label class="field">Format<select name="format">'+option('pdf','Printable PDF')+option('png','PNG / ZIP')+option('originals','Original photos ZIP')+'</select></label><label class="tick"><input type="checkbox" name="metadata"'+(metadata?' checked':'')+'>Include date, mood and notebook</label><small>The file holds your private text and photos and is not encrypted. Original photos can contain where and when they were taken.</small><button type="submit" class="btn primary"'+(busy?' disabled':'')+'>'+(busy?'Preparing…':'Export')+'</button></form>'
const calendarForm=()=>'<form id="ics-form">'+dates(range.from,range.to)+'<label class="field">Calendar file (.ics)<input type="file" name="file" accept=".ics,text/calendar"></label><div class="inline"><button value="preview" class="btn primary"'+(busy?' disabled':'')+'>Preview import</button><button value="export" class="btn"'+(busy?' disabled':'')+'>Export activities</button></div></form><small>Repeating events are added for the chosen dates. Nothing you already have is changed.</small>'+
  (preview?'<div class="exchange-preview"><strong>'+preview.rows.length+' new · '+preview.duplicates+' already saved</strong>'+preview.warnings.map(w=>'<small class="notice warn">'+esc(w)+'</small>').join('')+'<div class="exchange-list">'+preview.rows.map(a=>'<article><strong>'+esc(a.title)+'</strong><small>'+esc(prettyDay(activityLocalInterval(a).start)+' · '+(allDayActivity(a)?'All day':new Date(a.start).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'})))+'</small></article>').join('')+'</div><div class="inline"><button type="button" class="btn primary" data-exchange="confirm"'+(!preview.rows.length||busy?' disabled':'')+'>Add '+plural(preview.rows.length,'event')+'</button><button type="button" class="btn" data-exchange="discard">Discard</button></div></div>':'')
const memoryList=()=>'<div class="chips">'+(memories?.length?memories.map(d=>'<button type="button" class="chip" data-day="'+esc(d)+'">'+esc(prettyDay(d,{year:'numeric',month:'long',day:'numeric'}))+'</button>').join(''):'<small>No memories from earlier years on this date yet.</small>')+'</div>'

export function exchangeMarkup(_records,day){
  followDay(day)
  const tab=(id,name,label)=>'<button type="button" class="btn" data-exchange="'+id+'" aria-expanded="'+(open===id)+'">'+icon(name,16,1.8)+'<span>'+label+'</span></button>'
  return '<section class="card mobile-exchange" data-key="exchange"><div class="shortcuts">'+tab('letter','download','Export letters')+tab('calendar','calendar','Calendar file')+tab('memories','star','On this day')+'</div>'+
    (open==='letter'?letterForm():open==='calendar'?calendarForm():open==='memories'?memoryList():'')+'<small role="status" id="exchange-state"'+(message?'':' hidden')+'>'+esc(message)+'</small></section>'
}
export async function exchangeClick(button,{records,day,all,reload,render}){
  const action=button.dataset.exchange;if(!action||busy)return
  if(action==='confirm'){
    if(!preview?.rows.length)return
    busy=true
    try{
      const fresh=await all(),known=new Set(fresh.filter(r=>!r.deleted).map(r=>r.id))
      const add=preview.rows.filter(a=>!known.has('activity:'+a.id)).map(a=>{
        const r=make('activity',{day:activityRecordDay(a),entry:a},'activity:'+a.id),previous=fresh.find(x=>x.id===r.id)
        return {...r,updatedAt:Math.max(r.updatedAt,(previous?.updatedAt??0)+1)}
      })
      const replaced=new Set(add.map(r=>r.id))
      await applySync(fresh,[...fresh.filter(r=>!replaced.has(r.id)),...add]);message=plural(add.length,'event')+' added.';preview=null;await reload()
    }catch(err){message=errorText(err)}
    finally{busy=false;render()}
    return
  }
  if(action==='discard'){preview=null;render();return}
  open=open===action?'':action;message=''
  if(action==='memories')memories=memoryDays(records.filter(r=>!r.deleted&&['photo','journal'].includes(r.type)).map(r=>r.data.day),day)
  render()
}
export async function exchangeSubmit(form,submitter,{records,all,render}){
  if(busy)return
  const data=Object.fromEntries(new FormData(form));busy=true;message='';render()
  try{
    if(form.id==='letter-export-form'){
      from=data.from;to=data.to;format=data.format;metadata=data.metadata==='on';letterRange(from,to)
      const live=(await all()).filter(r=>!r.deleted&&['photo','journal'].includes(r.type)&&r.data.day>=from&&r.data.day<=to),days=[...new Set(live.map(r=>r.data.day))].sort()
      if(format==='originals'){
        const result=await exportOriginalPhotos(days,async day=>live.filter(r=>r.type==='photo'&&r.data.day===day).map(r=>({source:r.data.original||r.data.picture||r.data.thumb,original:!!r.data.original})))
        downloadLocal(result.blob,result.name);message=plural(result.count,'photo')+' prepared'+(result.stored?'; '+result.stored+' without an original.':'.');return
      }
      const result=await exportLetters(days,async day=>{
        const items=live.filter(r=>r.data.day===day)
        return {entry:items.find(r=>r.type==='journal')?.data??{day,title:'',body:'',book:'Daily life',mood:''},photos:items.filter(r=>r.type==='photo').map(r=>({...r.data,id:r.id,source:(r.data.kind==='scenery'?r.data.original:null)||r.data.picture||r.data.thumb}))}
      },format,metadata,s=>{const el=document.getElementById('exchange-state');if(el){el.hidden=false;el.textContent=s}})
      downloadLocal(result.blob,result.name);message=plural(result.pages,'page')+' prepared.'
    }else{
      range={from:data.from,to:data.to};preview=null
      if(submitter?.value==='export'){downloadLocal(new Blob([exportCalendar(activities(records),range)],{type:'text/calendar;charset=utf-8'}),'LUMI-calendar.ics');message='Calendar file prepared.'}
      else{
        if(!data.file?.size||data.file.size>2_000_000)throw Error('Choose a calendar file smaller than 2 MB.')
        preview=await parseCalendar(await data.file.text(),range,activities(await all()))
      }
    }
  }catch(err){message=errorText(err)}
  finally{busy=false;render()}
}
