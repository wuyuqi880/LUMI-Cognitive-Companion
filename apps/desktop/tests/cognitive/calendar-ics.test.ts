import {test} from 'node:test'
import assert from 'node:assert/strict'
import {parseCalendar,exportCalendar,allDayActivity} from '../../src/shared/calendar-ics.ts'
import {activityRecordDay,dayLog,readActivity} from '../../src/shared/activity.ts'
import {makeDailyPlan} from '../../src/shared/daily-plan.ts'
import {CognitiveStore} from '../../src/main/cognitive/store.ts'
const file=(events:string)=>'BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//Test//EN\r\n'+events.trim().replace(/\r?\n/g,'\r\n')+'\r\nEND:VCALENDAR\r\n'
const range={from:'2026-03-01',to:'2026-03-31'}
test('ICS imports UTC, all-day, recurrence, excluded and moved occurrences without duplicates',async()=>{
 const data=file(`BEGIN:VEVENT
UID:weekly
DTSTART:20260301T090000Z
DTEND:20260301T100000Z
RRULE:FREQ=WEEKLY;COUNT=4
EXDATE:20260308T090000Z
SUMMARY:Study
END:VEVENT
BEGIN:VEVENT
UID:weekly
RECURRENCE-ID:20260315T090000Z
DTSTART:20260316T100000Z
DTEND:20260316T110000Z
SUMMARY:Moved study
END:VEVENT
BEGIN:VEVENT
UID:holiday
DTSTART;VALUE=DATE:20260314
DTEND;VALUE=DATE:20260316
SUMMARY:Holiday
END:VEVENT`)
 const p=await parseCalendar(data,range);assert.deepEqual(p.warnings,[]);assert.equal(p.rows.length,5);assert.equal(p.rows.filter(allDayActivity).length,2);assert.equal(p.rows.filter(a=>a.title==='Moved study').length,1);assert.equal(p.rows.find(a=>a.title==='Moved study')!.start,Date.parse('2026-03-16T10:00:00Z'))
 const again=await parseCalendar(data,range,p.rows);assert.equal(again.rows.length,0);assert.equal(again.duplicates,5)
 const output=exportCalendar(p.rows,range,0);assert.match(output,/DTSTART;VALUE=DATE:20260314/);const re=await parseCalendar(output,range,p.rows);assert.equal(re.rows.length,0)
})
test('IANA TZID recurrence crosses DST and invalid zones are reported',async()=>{
 const data=file(`BEGIN:VEVENT
UID:dst
DTSTART;TZID=America/New_York:20260301T090000
DTEND;TZID=America/New_York:20260301T100000
RRULE:FREQ=WEEKLY;COUNT=3
SUMMARY:Lecture
END:VEVENT
BEGIN:VEVENT
UID:invalid
DTSTART;TZID=Unknown/Zone:20260304T090000
DTEND;TZID=Unknown/Zone:20260304T100000
SUMMARY:Invalid zone
END:VEVENT`)
 const p=await parseCalendar(data,range);assert.equal(p.rows.length,3);assert.equal(p.warnings.length,1);assert.deepEqual(p.rows.map(a=>new Date(a.start).toISOString()),['2026-03-01T14:00:00.000Z','2026-03-08T13:00:00.000Z','2026-03-15T13:00:00.000Z'])
})
test('cancelled recurrence and malformed calendar do not produce phantom events',async()=>{
 const data=file(`BEGIN:VEVENT
UID:cancel
DTSTART:20260301T090000Z
DTEND:20260301T100000Z
RRULE:FREQ=DAILY;COUNT=3
SUMMARY:Lecture
END:VEVENT
BEGIN:VEVENT
UID:cancel
RECURRENCE-ID:20260302T090000Z
DTSTART:20260302T090000Z
STATUS:CANCELLED
SUMMARY:Lecture
END:VEVENT`)
 const p=await parseCalendar(data,range);assert.equal(p.rows.length,2);assert.equal(p.rows.some(a=>a.start===Date.parse('2026-03-02T09:00Z')),false)
 await assert.rejects(parseCalendar('not a calendar',range))
 await assert.rejects(parseCalendar(data,{from:'2026-03-30',to:'2026-03-01'}))
})
test('ICS store import is atomic, additive and idempotent',async()=>{
 const p=await parseCalendar(file(`BEGIN:VEVENT
UID:one
DTSTART:20260302T090000Z
DTEND:20260302T100000Z
SUMMARY:Meeting
END:VEVENT`),range)
 const store=new CognitiveStore(':memory:');const original=store.logActivity({kind:'activity',title:'Local',start:0,end:0})
 assert.throws(()=>store.importCalendarActivities([...p.rows,{...p.rows[0],id:'bad'}]))
 assert.equal(store.listActivities().length,original.length);store.importCalendarActivities(p.rows);store.importCalendarActivities(p.rows);assert.equal(store.listActivities().length,original.length+1);store.close()
})

test('calendar dates and timed source identities survive timezone changes and different preview ranges',async()=>{
 const original=process.env.TZ
 const data=file('BEGIN:VEVENT\nUID:day\nDTSTART;VALUE=DATE:20260308\nSUMMARY:Holiday\nEND:VEVENT\nBEGIN:VEVENT\nUID:long\nDTSTART:20260307T220000Z\nDTEND:20260309T040000Z\nSUMMARY:Travel\nEND:VEVENT')
 try{
  process.env.TZ='America/New_York';const ny=await parseCalendar(data,range)
  process.env.TZ='Asia/Shanghai';const sh=await parseCalendar(data,range)
  assert.deepEqual(ny.rows,sh.rows)
  const holiday=sh.rows.find(allDayActivity)!
  assert.equal(activityRecordDay(holiday),'2026-03-08')
  assert.equal(dayLog([holiday],'2026-03-07',Date.now()).rows.length,0)
  assert.equal(dayLog([holiday],'2026-03-08',Date.now()).rows.length,1)
  assert.equal(dayLog([holiday],'2026-03-09',Date.now()).rows.length,0)
  assert.equal((await parseCalendar(data,{from:'2026-03-08',to:'2026-03-08'},ny.rows)).rows.length,0)
  assert.match(exportCalendar(sh.rows,range,0),/DTSTART;VALUE=DATE:20260308/)
  process.env.TZ='America/New_York'
  const row=dayLog([holiday],'2026-03-08',Date.now()).rows[0]
  assert.equal(row.end-row.start,23*3600000)
  assert.equal(activityRecordDay(holiday),'2026-03-08')
  const now=Date.parse('2026-03-08T08:00')
  assert.equal(makeDailyPlan([{id:'t',title:'Study',status:'pending',dueAt:'2026-03-09T20:00',importance:4,workloadHours:1}],[holiday],{day:'2026-03-08',from:'09:00',to:'12:00',breakMinutes:5},now).blocks.length,0)
  assert.throws(()=>readActivity({...holiday,start:holiday.start+1000}))
 }finally{if(original===undefined)delete process.env.TZ;else process.env.TZ=original}
})
