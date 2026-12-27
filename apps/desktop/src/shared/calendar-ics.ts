import ICAL from 'ical.js'
import {activityDay,shiftDay,readActivity,activityLocalInterval,calendarDate,type Activity} from './activity.ts'
export type CalendarRange={from:string;to:string}
export type CalendarPreview={rows:Activity[];warnings:string[];duplicates:number}
const dayPattern=/^\d{4}-\d{2}-\d{2}$/
export const isCalendarId=(id:string)=>/^(?:icst-|icsd-(?:\d{8}-)?)[a-f0-9]{40}$/.test(id)
export const allDayActivity=(a:Activity)=>a.id.startsWith('icsd-')
export function calendarRange(range:CalendarRange){
 const {from,to}=range
 if(!dayPattern.test(from)||!dayPattern.test(to)||from>to)throw Error('Choose a valid date range.')
 const a=Date.parse(from+'T00:00'),b=Date.parse(shiftDay(to,1)+'T00:00')
 if(!Number.isFinite(a)||!Number.isFinite(b)||activityDay(a)!==from||activityDay(Date.parse(to+'T00:00'))!==to||b-a>367*86400000)throw Error('Choose up to one year.')
 return {start:a,end:b}
}
export function initialCalendarRange(day:string):CalendarRange{return {from:day.slice(0,7)+'-01',to:shiftDay(day,90)}}
function wall(t:ICAL.Time){return Date.UTC(t.year,t.month-1,t.day,t.hour,t.minute,t.second)}
function instant(t:ICAL.Time,tzid?:string){
 if(t.isDate)return new Date(t.year,t.month-1,t.day).getTime()
 if(t.zone.tzid!=='floating')return t.toUnixTime()*1000
 if(!tzid||tzid==='floating')return new Date(t.year,t.month-1,t.day,t.hour,t.minute,t.second).getTime()
 // IANA zone without embedded VTIMEZONE. Resolve local wall time, never silently use device zone.
 const fmt=new Intl.DateTimeFormat('en-CA',{timeZone:tzid,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'})
 const offset=(ms:number)=>{const parts=Object.fromEntries(fmt.formatToParts(ms).map(p=>[p.type,Number(p.value)]));return Date.UTC(parts.year,parts.month-1,parts.day,parts.hour,parts.minute,parts.second)-ms}
 const val=wall(t),candidates=[...new Set([offset(val-86400000),offset(val),offset(val+86400000)])].map(o=>val-o).filter(ms=>ms+offset(ms)===val).sort((a,b)=>a-b)
 if(!candidates.length)throw Error('Nonexistent local time in '+tzid)
 return candidates[0]
}
async function stableId(uid:string,recurrence:string,part:string,allDay:boolean){const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify([uid,recurrence,part])));return (allDay?'icsd-'+part.replace(/-/g,'')+'-':'icst-')+Array.from(new Uint8Array(bytes)).map(n=>n.toString(16).padStart(2,'0')).join('').slice(0,40)}
export async function parseCalendar(text:string,range:CalendarRange,existing:Activity[]=[]):Promise<CalendarPreview>{
 const win=calendarRange(range)
 if(!text||text.length>2_000_000)throw Error('Choose an ICS file smaller than 2 MB.')
 const root=new ICAL.Component(ICAL.parse(text))
 if(root.name!=='vcalendar')throw Error('Not an iCalendar file.')
 const events=root.getAllSubcomponents('vevent')
 if(events.length>2000)throw Error('Too many calendar entries. Export a smaller calendar.')
 const rows:Activity[]=[],warnings:string[]=[],seen=new Set(existing.map(a=>a.id));let duplicates=0,iterations=0
 const groups=new Map<string,ICAL.Component[]>()
 for(const c of events){const uid=c.getFirstPropertyValue('uid');if(typeof uid!=='string'||!uid.trim()){warnings.push('An event without UID was skipped.');continue}const g=groups.get(uid)??[];g.push(c);groups.set(uid,g)}
 const tz=(c:ICAL.Component,name:string)=>{const v=c.getFirstProperty(name)?.getParameter('tzid');return typeof v==='string'?v:undefined}
 const cancelled=(c:ICAL.Component)=>String(c.getFirstPropertyValue('status')??'').toUpperCase()==='CANCELLED'
 for(const [uid,group] of groups){
  try{
   const base=group.filter(c=>!c.hasProperty('recurrence-id')).sort((a,b)=>Number(b.getFirstPropertyValue('sequence')??0)-Number(a.getFirstPropertyValue('sequence')??0))[0]
   const exceptions=group.filter(c=>c.hasProperty('recurrence-id'))
   if(base&&cancelled(base))continue
   const emitted=new Set<string>()
   async function append(item:ICAL.Event,start:ICAL.Time,end:ICAL.Time,rec:string,recurring:boolean){
    if(cancelled(item.component)||emitted.has(rec))return
    emitted.add(rec)
    const allDay=start.isDate,title=(item.summary||'Calendar event').replace(/[\r\n]/g,' ').trim().slice(0,120)||'Calendar event'
    const startZone=tz(item.component,'dtstart')??(base?tz(base,'dtstart'):undefined)
    const endZone=tz(item.component,'dtend')??startZone
    let a=instant(start,startZone),b=instant(end,endZone)
    if(!Number.isFinite(a)||!Number.isFinite(b)||b<a)throw Error('Invalid event duration')
    if(allDay&&b===a)b=Date.parse(shiftDay(activityDay(a),1)+'T00:00')
    if(b<win.start||a>=win.end||(b===win.start&&b>a))return
    // Canonical occurrence segments do not depend on the importer's timezone or preview range.
    const local=/^([a-zA-Z0-9-]{1,64})@lumi\.local$/.exec(uid)
    if(local&&!recurring&&seen.has(local[1])){duplicates++;return}
    if(allDay){
     const startDate=activityDay(a),endDate=activityDay(b)
     for(let day=startDate;day<endDate;day=shiftDay(day,1)){
      if(day>range.to)break
      if(day<range.from)continue
      const id=local&&!recurring&&isCalendarId(local[1])&&shiftDay(day,1)===endDate&&day===startDate?local[1]:await stableId(uid,rec,day,true)
      if(seen.has(id)||seen.has('icsd-'+id.slice(-40)))duplicates++
      else{
       const startUtc=Date.parse(day+'T00:00Z'),endUtc=startUtc+86400000
       // Imported legacy Lumi exports keep their identifier and original local-midnight representation.
       const legacy=!calendarDate({id} as Activity)
       rows.push(readActivity({id,kind:'activity',title,start:legacy?Date.parse(day+'T00:00'):startUtc,end:legacy?Date.parse(shiftDay(day,1)+'T00:00'):endUtc,ml:0}));seen.add(id)
      }
      if(rows.length>1000)throw Error('Preview exceeds 1,000 activities. Narrow the date range.')
     }
    }else{
     let part=a+Math.max(0,Math.floor((win.start-a)/86400000))*86400000
     do{
      const finish=Math.min(b,part+86400000)
      if(part>=win.end)break
      if(finish>win.start||(finish===part&&part>=win.start)){
       const id=local&&!recurring&&isCalendarId(local[1])&&part===a&&finish===b?local[1]:await stableId(uid,rec,String(part),false)
       const localDay=activityDay(part),legacyId=await stableId(uid,rec,localDay+(part===Date.parse(localDay+'T00:00')?'':':'+part),false)
       if(seen.has(id)||seen.has(legacyId))duplicates++
       else{rows.push(readActivity({id,kind:'activity',title,start:part,end:finish,ml:0}));seen.add(id)}
       if(rows.length>1000)throw Error('Preview exceeds 1,000 activities. Narrow the date range.')
      }
      if(finish<=part)break
      part=finish
     }while(part<b)
    }
   }
   if(base){
    const ev=new ICAL.Event(base,{exceptions,strictExceptions:true})
    if(ev.isRecurring()){
     const it=ev.iterator();let occur
     while((occur=it.next())){
      if(++iterations>50000)throw Error('Recurrence limit reached. Use a smaller source calendar.')
      const startMs=instant(occur,tz(base,'dtstart'))
      if(startMs>=win.end)break
      const detail=ev.getOccurrenceDetails(occur)
      await append(detail.item,detail.startDate,detail.endDate,occur.toString(),true)
     }
    }else await append(ev,ev.startDate,ev.endDate,'single',false)
   }
   for(const c of exceptions){if(cancelled(c))continue;const ev=new ICAL.Event(c,{exceptions:[]});await append(ev,ev.startDate,ev.endDate,ev.recurrenceId.toString(),true)}
  }catch(err){const msg=err instanceof Error?err.message:'Unsupported event';if(msg.includes('limit reached')||msg.includes('exceeds 1,000'))throw err;warnings.push('Skipped unsupported event: '+msg.slice(0,120))}
 }
 return {rows:rows.sort((a,b)=>a.start-b.start||a.id.localeCompare(b.id)),warnings:warnings.slice(0,100),duplicates}
}
const utc=(n:number)=>new Date(n).toISOString().replace(/[-:]/g,'').replace(/\.\d{3}Z$/,'Z')
const date=(n:number)=>activityDay(n).replace(/-/g,'')
const esc=(s:string)=>s.replace(/\\/g,'\\\\').replace(/\r?\n/g,'\\n').replace(/;/g,'\\;').replace(/,/g,'\\,')
function fold(line:string){let out='',count=0;const enc=new TextEncoder();for(const c of line){const n=enc.encode(c).length;if(count+n>75){out+='\r\n ';count=1}out+=c;count+=n}return out}
export function exportCalendar(activities:Activity[],range:CalendarRange,now=Date.now()){
 const {start,end}=calendarRange(range),lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//LUMI//Local Calendar//EN','CALSCALE:GREGORIAN']
 for(const a of activities.map(activityLocalInterval).filter(a=>a.kind==='activity'&&a.start<end&&(a.end>start||a.start>=start))){
  const allDay=allDayActivity(a)
  lines.push('BEGIN:VEVENT','UID:'+a.id+'@lumi.local','DTSTAMP:'+utc(now),allDay?'DTSTART;VALUE=DATE:'+date(a.start):'DTSTART:'+utc(a.start),allDay?'DTEND;VALUE=DATE:'+date(a.end):'DTEND:'+utc(a.end),'SUMMARY:'+esc(a.title),'END:VEVENT')
 }
 return [...lines,'END:VCALENDAR'].map(fold).join('\r\n')+'\r\n'
}
