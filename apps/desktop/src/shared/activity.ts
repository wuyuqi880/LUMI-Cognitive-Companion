export type Activity = {
  id:string
  kind:'water'|'target'|'focus'|'activity'
  start:number
  end:number
  ml:number
  title:string
}
export function readActivity(value:unknown):Activity {
  const a=value as Activity
  if(!a || typeof a.id!=='string' || !/^[a-zA-Z0-9-]{1,64}$/.test(a.id)
    || !['water','target','focus','activity'].includes(a.kind)
    || !Number.isSafeInteger(a.start)||a.start<0||!Number.isSafeInteger(a.end)
    || a.end<a.start || a.end>8640000000000000 || a.end-a.start>(a.kind==='activity'&&a.id.startsWith('icsd-')?90000000:86400000)
    || !Number.isInteger(a.ml)||typeof a.title!=='string'||a.title.length>120
    || (a.kind==='activity'&&!a.title.trim())
    || (a.kind==='water'||a.kind==='target'?a.ml<1||a.ml>20000||a.start!==a.end:a.ml!==0))
    throw new Error('Invalid activity entry.')
  const date=calendarDate(a)
  if(date&&(a.kind!=='activity'||!Number.isFinite(Date.parse(date+'T00:00Z'))||new Date(a.start).toISOString().slice(0,10)!==date||a.start!==Date.parse(date+'T00:00Z')||a.end-a.start!==86400000))throw Error('Invalid all-day date.')
  const {id,kind,start,end,ml,title}=a
  return {id,kind,start,end,ml,title:title.trim()}
}
export function activityDay(time:number):string {
  const d=new Date(time)
  return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')
}
export function shiftDay(day:string,offset:number):string {
  const d=new Date(day+'T12:00')
  return activityDay(d.setDate(d.getDate()+offset))
}
// New all-day calendar records store UTC calendar dates, not the importing device's midnight.
export function calendarDate(a:Activity):string|undefined{
 const m=/^icsd-(\d{4})(\d{2})(\d{2})-[a-f0-9]{40}$/.exec(a.id)
 return m?m[1]+'-'+m[2]+'-'+m[3]:undefined
}
export function activityLocalInterval(a:Activity):Activity{
 const date=calendarDate(a)
 return date?{...a,start:Date.parse(date+'T00:00'),end:Date.parse(shiftDay(date,1)+'T00:00')}:a
}
export function activityRecordDay(a:Activity):string{
 return calendarDate(a)??(a.id.startsWith('icst-')?new Date(a.start).toISOString().slice(0,10):activityDay(a.start))
}
export function dayLog(entries:Activity[],day:string,now:number) {
  const from=Date.parse(day+'T00:00'),until=Date.parse(shiftDay(day,1)+'T00:00')
  let target=1800,latest=-1,water=0,focus=0
  const rows:Activity[]=[]
  for(const record of entries){
    const a=activityLocalInterval(record)
    if(a.start>=until)continue
    if(a.kind==='target'){
      if(a.start>=latest){target=a.ml;latest=a.start}
      continue
    }
    const start=Math.max(from,a.start)
    const end=a.kind==='focus'?Math.min(now,until,a.end):Math.min(until,a.end)
    if(a.kind==='focus'||a.end>a.start){
      if(end<=start)continue
    }else if(a.start<from)continue
    if(a.kind==='water')water+=a.ml
    if(a.kind==='focus')focus+=end-start
    rows.push({...a,start,end})
  }
  return {target,water,focus,rows}
}
