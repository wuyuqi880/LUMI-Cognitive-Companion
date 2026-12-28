// Synthetic records in the real sync format. Nothing here comes from a person's data.
import {inferPriority} from '../../../desktop/src/main/cognitive/engine.ts'

const two=n=>String(n).padStart(2,'0')
export const dayKey=d=>[d.getFullYear(),two(d.getMonth()+1),two(d.getDate())].join('-')
export const daysFromNow=(days,hour=12,minute=0)=>{const d=new Date();d.setDate(d.getDate()+days);d.setHours(hour,minute,0,0);return d}
let count=0
const id=kind=>'test-'+kind+'-'+two(++count)
const record=(key,type,data)=>({id:key,type,updatedAt:Date.now(),data})

export function task(title,due,importance,workloadHours,{done=false,doing=false,offsets=[60]}={}){
  const key=id('task'),now=new Date(),decision=inferPriority({title,dueAt:due.toISOString(),importance,workloadHours},now)
  return record('task:'+key,'task',{day:dayKey(due),title,task:{id:key,title,due_at:due.toISOString(),importance,workload_hours:workloadHours,
    status:done?'completed':'pending',completed_at:done?now.toISOString():null,created_at:now.toISOString(),remind_minutes:offsets[0]??0,reminded_at:null,
    in_progress:doing?1:0,reminder_offsets:JSON.stringify(offsets),sent_offsets:null},
    traces:[{id:id('trace'),task_id:key,score:decision.score,priority:decision.priority,method:decision.method,trace_json:JSON.stringify(decision),created_at:now.toISOString()}],reminders:[]})
}
const plan=(kind,title,extra={})=>{const key=id('plan');return record('plan:'+key,'plan',{day:extra.target||'1970-01-01',item:{id:key,kind,title,target:'',pinned:kind==='memo',done:false,days:[],...extra}})}
const activity=(title,start,minutes,kind='activity')=>{const key=id('activity');return record('activity:'+key,'activity',{day:dayKey(start),entry:{id:key,kind,start:+start,end:+start+minutes*60000,ml:0,title}})}

export function everydayRecords(){
  const soon=new Date(Date.now()+4*3600000),yesterday=dayKey(daysFromNow(-1))
  return [
    task('Submit the reading reflection',soon,4,2),
    task('Call the dormitory office',daysFromNow(0,23,50),2,.5,{done:true,offsets:[10]}),
    task('Finish the report draft, including the part about reminders that nobody has written yet and a title that is far too long',daysFromNow(2,18),4,6,{doing:true,offsets:[1440,60]}),
    task('準備期末報告的投影片，並確認每一位組員都已經看過最新的版本',daysFromNow(5,15),5,5,{offsets:[180]}),
    task('Buy groceries',daysFromNow(12,19),1,1,{offsets:[]}),
    plan('habit','Read for 20 minutes',{days:[-3,-1,0].map(n=>dayKey(daysFromNow(n)))}),plan('memo','Library card is in the blue pencil case'),
    plan('short','Finish the prototype demo script',{target:dayKey(daysFromNow(10))}),plan('long','Pass the language exam',{target:dayKey(daysFromNow(160))}),
    activity('Morning walk',daysFromNow(0,9),35),activity('Focus',daysFromNow(-1,15),50,'focus'),
    record(id('water'),'water',{day:dayKey(new Date()),ml:500,start:Date.now()-500000}),
    record(id('reminder'),'reminder',{day:dayKey(daysFromNow(1)),title:'Bring the signed form',dueAt:+daysFromNow(1,10),done:false}),
    record('journal:'+yesterday,'journal',{day:yesterday,title:'A quiet day',body:'Cooked noodles and finished two chapters.',mood:'Calm',moodEmoji:'\u{1F60C}',book:'Daily life'})
  ]
}
/** Runs inside the page: draws simple pictures and returns them as photo records. */
export const drawnPhotos=(today,earlier)=>`(()=>{
  const draw=(w,h,paint)=>{const c=document.createElement('canvas');c.width=w;c.height=h;paint(c.getContext('2d'),w,h);return c}
  const small=c=>{const s=360/Math.max(c.width,c.height),t=document.createElement('canvas');t.width=Math.round(c.width*s);t.height=Math.round(c.height*s);t.getContext('2d').drawImage(c,0,0,t.width,t.height);return t.toDataURL('image/webp',.86)}
  const lake=draw(1200,800,(x,w,h)=>{const g=x.createLinearGradient(0,0,0,h);g.addColorStop(0,'#f9c7a7');g.addColorStop(1,'#7fa9c4');x.fillStyle=g;x.fillRect(0,0,w,h)})
  const tower=draw(700,1100,(x,w,h)=>{x.fillStyle='#cfe3ef';x.fillRect(0,0,w,h);x.fillStyle='#e8b98f';x.fillRect(w*.3,h*.22,w*.4,h*.78)})
  const bowl=draw(900,640,x=>{x.fillStyle='#35506b';x.beginPath();x.ellipse(450,330,400,270,0,0,7);x.fill();x.fillStyle='#f3e2b8';x.beginPath();x.ellipse(450,315,330,205,0,0,7);x.fill()})
  return [[${JSON.stringify(today)},lake,'scenery','Lake'],[${JSON.stringify(today)},tower,'scenery',''],[${JSON.stringify(today)},bowl,'food','Noodles'],[${JSON.stringify(earlier)},tower,'scenery','']]
    .map(([day,c,kind,caption],i)=>({id:'test-photo-'+i,type:'photo',updatedAt:Date.now(),data:{day,kind,caption,thumb:small(c),picture:c.toDataURL('image/webp',.9),original:c.toDataURL('image/png')}}))
})()`
