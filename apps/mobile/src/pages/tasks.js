// Tasks: list, board, goals, habits and memos, matching the Windows page.
import {plansOf,tasksOf,workflowOf,moveTask,planRecord,toggleHabitDay} from '../task-records.mjs'
import {cheer} from '../companion.js'
import {localDay,shift} from '../store.js'
import {ask,esc,icon,plural,prettyDay,prettyTime,priorityClass,toast} from '../ui.js'
import {checkButton,taskRow} from './home.js'

const views=[['list','List'],['board','Board'],['Goals','Goals'],['Habits','Habits'],['Memos','Memos']]
const lanes=[['todo','To do'],['doing','In progress'],['done','Done']]
const rank={'Very High':4,High:3,Medium:2,Low:1}
let view='list',filter='all',query='',sort='due',editing=null,memoQuery='',dragged=null
export const showsTasks=()=>view==='list'||view==='board'
export const showPlanner=name=>{view=name;editing=null}

function visible(records){
  const text=query.trim().toLocaleLowerCase()
  const rows=tasksOf(records).filter(t=>(filter==='all'||t.status===filter)&&t.title.toLocaleLowerCase().includes(text))
  if(sort==='priority')rows.sort((a,b)=>rank[b.priority]-rank[a.priority]||a.dueAt.localeCompare(b.dueAt))
  if(sort==='created')rows.sort((a,b)=>b.createdAt.localeCompare(a.createdAt))
  return rows
}
function toolbar(){
  return '<div class="task-tools"><div class="filters" role="group" aria-label="Filter tasks">'+['all','pending','completed'].map(f=>'<button type="button" class="filter" data-filter="'+f+'" aria-pressed="'+(filter===f)+'">'+f[0].toUpperCase()+f.slice(1)+'</button>').join('')+'</div>'+
    '<label class="search">'+icon('search',16)+'<input type="search" id="task-search" value="'+esc(query)+'" placeholder="Search tasks" aria-label="Search tasks"></label>'+
    '<label class="sort">Sort by<select id="task-sort">'+[['due','Deadline'],['priority','Priority'],['created','Newest added']].map(([v,l])=>'<option value="'+v+'"'+(sort===v?' selected':'')+'>'+l+'</option>').join('')+'</select></label></div>'
}
function board(rows){
  return '<div class="board">'+lanes.map(([id,label])=>{
    const own=rows.filter(t=>workflowOf(t)===id)
    return '<section class="lane '+id+'" data-lane="'+id+'" data-key="lane-'+id+'"><header><i></i><h3>'+label+'</h3><span>'+own.length+'</span></header>'+
      (own.map(t=>'<article class="board-card" draggable="true" data-drag="'+esc(t.recordId)+'" data-key="card-'+esc(t.id)+'"><button type="button" class="task-name" data-edit-task="'+esc(t.id)+'">'+esc(t.title)+'</button><small>'+esc(prettyDay(t.dueAt,{month:'short',day:'numeric'})+' · '+prettyTime(t.dueAt))+'</small>'+
        '<footer><span class="'+priorityClass(t.priority)+'">'+esc(t.priority)+'</span><select data-move="'+esc(t.recordId)+'" aria-label="Move '+esc(t.title)+'">'+lanes.map(([v,l])=>'<option value="'+v+'"'+(v===id?' selected':'')+'>'+l+'</option>').join('')+'</select></footer></article>').join('')||'<p class="empty">No tasks</p>')+'</section>'
  }).join('')+'</div>'
}

const planKind=()=>view==='Habits'?'habit':view==='Memos'?'memo':editing?.kind??'short'
function planForm(){
  const kind=planKind(),goal=view==='Goals',value=editing?.title??''
  return '<form id="plan-form" class="card plan-form" data-key="plan-form-'+view+'-'+esc(editing?.id??'new')+'">'+
    (goal?'<select name="kind" aria-label="Goal type">'+[['short','Short-term'],['long','Long-term']].map(([v,l])=>'<option value="'+v+'"'+(kind===v?' selected':'')+'>'+l+'</option>').join('')+'</select>':'')+
    (kind==='memo'?'<textarea name="title" rows="2" maxlength="500" required aria-label="Memo" placeholder="Remember to bring my library card">'+esc(value)+'</textarea>'
      :'<input name="title" maxlength="120" required value="'+esc(value)+'" aria-label="'+(goal?'Goal':'Habit')+'" placeholder="'+(goal?'What do you want to achieve?':'A daily habit, like reading for 20 minutes')+'">')+
    (goal?'<label class="inline">Target date<input name="target" type="date" max="9999-12-31" value="'+esc(editing?.target??'')+'"></label>':'')+
    (kind==='memo'?'<label class="tick"><input name="pinned" type="checkbox"'+(editing?.pinned??true?' checked':'')+'>Pin to Home</label>':'')+
    '<button class="btn primary">'+(editing?'Save changes':'Add '+(goal?'goal':kind))+'</button>'+(editing?'<button type="button" class="btn" data-plan-cancel>Cancel</button>':'')+'</form>'
}
function planRow(i,kind,today,week){
  const finished=i.kind==='habit'?i.days.includes(today):i.done
  return '<article class="plan'+(i.pinned?' pinned':'')+'" data-key="plan-'+esc(i.id)+'">'+(kind==='memo'?'':checkButton('data-plan-check="'+esc(i.id)+'"',finished,i.title))+
    '<div class="task-text"><strong'+(finished?' class="struck"':'')+'>'+esc(i.title)+'</strong>'+
    (kind!=='habit'&&i.target?'<small>'+(!i.done&&i.target<today?'Overdue · ':'Target · ')+esc(prettyDay(i.target,{month:'short',day:'numeric',year:'numeric'}))+'</small>':'')+
    (kind==='habit'?'<div class="habit-week">'+week.map(d=>'<span class="'+(i.days.includes(d)?'marked':'')+'" title="'+d+(i.days.includes(d)?' done':'')+'">'+d.slice(8)+'</span>').join('')+'<small>'+plural(i.days.length,'day')+' in total</small></div>':'')+'</div>'+
    '<div class="task-meta">'+(kind==='memo'?'<button type="button" class="link" data-plan-pin="'+esc(i.id)+'">'+(i.pinned?'Unpin':'Pin to Home')+'</button>':'')+
    '<button type="button" class="icon-btn small" data-plan-edit="'+esc(i.id)+'" aria-label="Edit '+esc(i.title)+'">'+icon('edit',15)+'</button><button type="button" class="icon-btn small danger" data-plan-delete="'+esc(i.id)+'" aria-label="Delete '+esc(i.title)+'">'+icon('trash',15)+'</button></div></article>'
}
function planGroup(records,kind,title){
  const today=localDay(),week=Array.from({length:7},(_,i)=>shift(today,i-6)),finished=i=>i.kind==='habit'?i.days.includes(today):i.done
  let rows=plansOf(records).filter(i=>i.kind===kind)
  if(kind==='memo')rows=rows.filter(i=>i.title.toLowerCase().includes(memoQuery.trim().toLowerCase())).reverse().sort((a,b)=>Number(b.pinned)-Number(a.pinned))
  return '<section class="card" data-key="group-'+kind+'"><header class="card-head">'+icon(kind==='memo'?'flag':kind==='habit'?'repeat':'target',22,1.8)+'<h2>'+title+'</h2><span class="tag">'+(kind==='memo'?rows.length:rows.filter(finished).length+' / '+rows.length)+'</span></header>'+
    (rows.map(i=>planRow(i,kind,today,week)).join('')||'<p class="empty">'+(memoQuery&&kind==='memo'?'No matching memos.':'Nothing here yet.')+'</p>')+'</section>'
}
export function tasksPage(ctx){
  const records=ctx.records(),rows=visible(records)
  let switcher='<div class="segments wide" role="group" aria-label="Task view">'+views.map(([id,label])=>'<button type="button" data-task-view="'+id+'" aria-pressed="'+(view===id)+'">'+label+'</button>').join('')+'</div>'
  if(view==='board')return switcher+toolbar()+board(rows)
  if(view==='list')return switcher+toolbar()+'<div class="task-list">'+(rows.map(t=>taskRow(t,localDay(),{actions:true})).join('')||
    '<p class="empty large">'+(tasksOf(records).length?'No tasks match this view.':'No tasks yet. Add the first one and LUMI will suggest a priority.')+'</p>')+'</div>'
  switcher+='<p class="muted">'+{Goals:'Set a target date or leave it open. Goals stay here until you remove them.',Habits:'Check in each day. The last seven days are shown below.',Memos:'Pin important notes to Home.'}[view]+'</p>'
  if(view==='Goals')return switcher+planForm()+planGroup(records,'short','Short-term goals')+planGroup(records,'long','Long-term goals')
  if(view==='Habits')return switcher+planForm()+planGroup(records,'habit','Daily habits')
  return switcher+planForm()+(plansOf(records).some(i=>i.kind==='memo')?'<label class="search">'+icon('search',16)+'<input type="search" id="memo-search" value="'+esc(memoQuery)+'" placeholder="Search memos" aria-label="Search memos"></label>':'')+planGroup(records,'memo','My memos')
}

export async function tasksClick(b,ctx){
  const d=b.dataset,records=ctx.records(),item=id=>plansOf(records).find(i=>i.id===id)
  if(d.planner){showPlanner(d.planner);ctx.go('tasks');return true}
  if(d.taskView){view=d.taskView;editing=null;filter='all';ctx.render();return true}
  if(d.filter){filter=d.filter;ctx.render();return true}
  if('planCancel'in d){editing=null;ctx.render();return true}
  if(d.planEdit){editing=item(d.planEdit)??null;ctx.render();document.querySelector('#plan-form [name=title]')?.focus();return true}
  if(d.planPin){const i=item(d.planPin);if(i)await ctx.save([planRecord(records,{...i,pinned:!i.pinned})]);return true}
  if(d.planCheck){
    const i=item(d.planCheck);if(!i)return true
    const next=i.kind==='habit'?toggleHabitDay(i,localDay()):{...i,done:!i.done}
    await ctx.save([planRecord(records,next)])
    if(next.done||next.days.length>i.days.length)cheer()
    return true
  }
  if(d.planDelete){
    const i=item(d.planDelete),r=records.find(x=>x.id==='plan:'+d.planDelete);if(!i||!r)return true
    if(i.kind==='habit'&&i.days.length&&!await ask({title:'Delete this habit?',text:'“'+i.title+'” and its '+plural(i.days.length,'check-in')+' are removed.',confirm:'Delete habit',danger:true}))return true
    if(editing?.id===i.id)editing=null
    await ctx.remove([r])
    toast('Deleted “'+i.title.slice(0,40)+'”',{action:'Undo',onAction:()=>void ctx.restore([r])})
    return true
  }
  return false
}
export async function tasksSubmit(form,_submitter,ctx){
  if(form.id!=='plan-form')return false
  const f=Object.fromEntries(new FormData(form)),old=editing
  const item={id:old?.id??crypto.randomUUID(),kind:view==='Goals'?f.kind:planKind(),title:f.title,target:f.target??'',pinned:view==='Memos'&&f.pinned==='on',done:old?.done??false,days:old?.days??[]}
  await ctx.save([planRecord(ctx.records(),item)])
  editing=null;form.reset();ctx.render();toast(old?'Changes saved':'Added')
  return true
}
async function move(ctx,id,lane){
  const r=ctx.records().find(x=>x.id===id&&!x.deleted);if(!r)return
  await ctx.save([moveTask(r,lane)]);if(lane==='done')cheer()
}
export async function tasksInput(target,ctx,event){
  if(target.id==='task-search'){query=target.value;ctx.render();return true}
  if(target.id==='memo-search'){memoQuery=target.value;ctx.render();return true}
  if(target.id==='task-sort'){sort=target.value;ctx.render();return true}
  if(target.dataset?.move&&event.type==='change'){await move(ctx,target.dataset.move,target.value);return true}
  return false
}
/** Mouse drag between lanes. On touch screens each card has a select instead. */
export function tasksDrag(event,ctx){
  const lane=event.target.closest?.('[data-lane]')
  if(event.type==='dragstart'){
    const card=event.target.closest?.('[data-drag]');if(!card)return
    dragged=card.dataset.drag;event.dataTransfer.effectAllowed='move';event.dataTransfer.setData('text/plain',dragged);card.classList.add('dragging')
  }
  if(event.type==='dragover'&&dragged&&lane){event.preventDefault();for(const l of document.querySelectorAll('.lane'))l.classList.toggle('drop',l===lane)}
  if(event.type==='drop'&&dragged&&lane){event.preventDefault();void move(ctx,dragged,lane.dataset.lane)}
  if(event.type==='drop'||event.type==='dragend'){dragged=null;for(const el of document.querySelectorAll('.lane.drop,.board-card.dragging'))el.classList.remove('drop','dragging')}
}
