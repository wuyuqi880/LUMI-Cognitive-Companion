// Why LUMI suggests a priority or a reminder. Everything shown comes from the saved decision
// trace or from the same pure policy functions the Windows app runs; nothing is made up here.
import {demoReminder} from '../../../desktop/src/main/cognitive/demo-reminder.ts'
import {tasksOf} from '../task-records.mjs'
import {setMood} from '../companion.js'
import {esc,icon,prettyDay,prettyTime,priorityClass} from '../ui.js'

const words={far:'Far deadline',soon:'Deadline soon',near:'Near deadline',low:'low importance',medium:'medium importance',high:'high importance'}
const effort={small:'small effort',medium:'medium effort',large:'large effort'}
const outcome={wait:'Not time yet',notify:'Send the reminder',silent:'Show it silently',defer:'Wait until allowed',off:'Reminder off',expired:'Too late to remind'}
const situations=[['normal','Normal','Reminders can arrive as usual.'],['focus','Focus session','Interruptions wait unless the deadline is close.'],['quiet','Quiet hours','Notifications wait until quiet hours end.']]
let tab='task',chosen='',minutes=0,situation='normal'

export const ruleText=r=>[words[r.deadline]??r.deadline,words[r.importance]??r.importance,effort[r.workload]??r.workload].join(', ')
const bar=(label,value,text=Math.round(value*100)+'%')=>'<div class="meter"><span>'+esc(label)+'</span><i><b style="width:'+Math.round(value*100)+'%"></b></i><em>'+esc(text)+'</em></div>'
const inputs=(title,values,names)=>'<div class="fuzzy"><h4>'+title+'</h4>'+Object.entries(values).map(([k,v])=>bar(names[k]??k,v)).join('')+'</div>'

function decision(task){
  const d=task?.decision
  if(!task)return '<p class="empty large">'+icon('bulb',34,1.6)+'<span>Choose a task to see how its priority was worked out.</span></p>'
  if(!d)return '<p class="empty large">This task has no saved decision. Edit and save it once to create one.</p>'
  const rules=[...d.activatedRules].sort((a,b)=>b.strength-a.strength)
  return '<div class="score"><div><small>Suggested priority</small><strong class="'+priorityClass(d.priority)+'">'+esc(d.priority)+'</strong></div><b>'+d.score.toFixed(1)+'<small>/100</small></b></div>'+
    '<div class="score-line" aria-hidden="true"><i style="left:'+d.score+'%"></i><span>Low</span><span>Medium</span><span>High</span><span>Very High</span></div>'+
    '<p>'+esc(task.title)+' is due '+esc(prettyDay(task.dueAt)+' at '+prettyTime(task.dueAt))+', with importance '+task.importance+'/5 and about '+task.workloadHours+' h of work.</p>'+
    '<h3>What LUMI saw</h3><div class="fuzzy-row">'+inputs('Deadline',d.inputs.deadline,{far:'Far',soon:'Soon',near:'Near'})+inputs('Importance',d.inputs.importance,{low:'Low',medium:'Medium',high:'High'})+inputs('Effort',d.inputs.workload,{small:'Small',medium:'Medium',large:'Large'})+'</div>'+
    '<h3>Rules that fired</h3><ol class="rules">'+rules.slice(0,5).map(r=>'<li><div><strong>'+esc(ruleText(r))+'</strong><code>'+esc(r.ruleId)+'</code></div>'+bar(r.consequent,r.strength)+'</li>').join('')+'</ol>'+
    '<details><summary>Full explanation</summary><p>'+esc(d.explanation)+'</p></details><p class="muted">Calculated when the task was saved. A suggestion only: LUMI never moves your deadline.</p>'
}
function demo(){
  const {now,decision:d}=demoReminder(minutes,situation),picked=situations.find(s=>s[0]===situation)
  return '<section class="card demo"><header class="card-head">'+icon('bell',21,1.8)+'<h2>How LUMI decides to remind you</h2><span class="tag sim">Simulation</span></header>'+
    '<div class="demo-grid"><div class="stack"><p class="note plain"><strong>Submit sample assignment</strong><small>Due 4:00 PM · reminder set for 3:00 PM</small></p>'+
    '<h3>1. Your situation</h3><div class="filters">'+situations.map(([id,label])=>'<button type="button" class="filter" data-situation="'+id+'" aria-pressed="'+(situation===id)+'">'+label+'</button>').join('')+'</div><p class="muted">'+picked[2]+'</p>'+
    '<h3>2. The time <b class="demo-time">'+esc(prettyTime(now))+'</b></h3><input type="range" id="demo-minutes" min="0" max="180" step="5" value="'+minutes+'" aria-label="Simulated time"><div class="demo-scale" aria-hidden="true"><span>2 PM</span><span>3 PM</span><span>4 PM</span><span>5 PM</span></div></div>'+
    '<div class="demo-result '+d.action+'" aria-live="polite"><h3>3. LUMI’s decision</h3><strong>'+(outcome[d.action]??d.action)+'</strong><p>'+esc(d.explanation)+'</p><code>'+esc(d.rule)+'</code></div></div><p class="muted">A made-up task and clock. No real reminder is sent or changed.</p></section>'
}
export function reasoningPage(ctx){
  const tasks=tasksOf(ctx.records()),task=tasks.find(t=>t.id===chosen)
  setMood('idle')
  return '<div class="segments wide" role="group" aria-label="Reasoning view"><button type="button" data-reason-tab="task" aria-pressed="'+(tab==='task')+'">Task priorities</button><button type="button" data-reason-tab="demo" aria-pressed="'+(tab==='demo')+'">Reminder demo</button></div>'+
    (tab==='demo'?demo():!tasks.length?'<section class="card"><p class="empty large">'+icon('bulb',34,1.6)+'<span>Create a task and LUMI will show the real calculation behind its priority here.</span><button type="button" class="btn primary" data-new-task="">'+icon('plus',16)+'New task</button></p></section>':
      '<div class="reason"><section class="card reason-list"><header class="card-head">'+icon('list',20)+'<h2>Your tasks</h2></header>'+tasks.map(t=>'<button type="button" class="pick" data-reason="'+esc(t.id)+'" data-key="pick-'+esc(t.id)+'" aria-pressed="'+(t.id===chosen)+'"><span>'+esc(t.title)+'</span><span class="'+priorityClass(t.priority)+'">'+esc(t.priority)+'</span></button>').join('')+'</section><section class="card decision" data-key="decision-'+esc(chosen)+'">'+decision(task)+'</section></div>')
}
export const explainTask=id=>{tab='task';chosen=id}
export function reasoningClick(b,ctx){
  const d=b.dataset
  if(d.why){explainTask(d.why);ctx.go('reasoning');return true}
  if(d.reasonTab){tab=d.reasonTab;ctx.render();return true}
  if(d.reason){chosen=chosen===d.reason&&!ctx.wide()?'':d.reason;ctx.render();if(chosen&&!ctx.wide())document.querySelector('.decision')?.scrollIntoView({behavior:'smooth',block:'start'});return true}
  if(d.situation){situation=d.situation;ctx.render();return true}
  return false
}
export function reasoningInput(target,ctx){
  if(target.id!=='demo-minutes')return false
  minutes=Number(target.value);ctx.render();return true
}
