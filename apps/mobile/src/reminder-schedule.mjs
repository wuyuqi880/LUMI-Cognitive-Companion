const parseList=value=>{try{const v=typeof value==='string'?JSON.parse(value):value;return Array.isArray(v)?v:[]}catch{return []}}
export function mobileReminderCandidates(records){
 const result=[]
 const add=(key,title,due)=>{if(Number.isFinite(due)&&typeof title==='string'&&title.trim())result.push({key,title,due})}
 for(const r of records){
  if(r.deleted||!r.data)continue
  if(r.type==='reminder'&&!r.data.done)add(r.id+':'+r.data.dueAt,r.data.title,r.data.dueAt)
  if(r.type!=='task')continue
  const t=r.data.task
  if(!t||t.status==='completed'||!t.due_at)continue
  const due=Date.parse(t.due_at),offsets=t.reminder_offsets==null?[t.remind_minutes]:parseList(t.reminder_offsets),sent=t.sent_offsets==null?(t.reminded_at?offsets:[]):parseList(t.sent_offsets)
  for(const offset of new Set(offsets)){
   if(!Number.isFinite(offset)||offset===0||sent.includes(offset))continue
   add(r.id+':'+due+':'+offset,t.title,due-Math.max(0,offset)*60000)
  }
 }
 return result.sort((a,b)=>a.due-b.due)
}

export function dueMobileReminders(records,now){return mobileReminderCandidates(records).filter(r=>r.due<=now&&now-r.due<43200000)}
