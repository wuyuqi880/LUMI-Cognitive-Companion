// Create/edit form for tasks. Same fields, estimates, conflict review and reminder options as Windows.
import {estimateTask} from '../../desktop/src/shared/task-estimates.ts'
import {confirmTask,prepareTask,tasksOf} from './task-records.mjs'
import {dialogHead,errorText,esc,icon,localInput,openDialog,toast} from './ui.js'

export const leadLabel=n=>n===-1?'At scheduled time':n%1440===0?(n/1440)+(n===1440?' day':' days'):n%60===0?(n/60)+(n===60?' hour':' hours'):n+' min'
const leads=[-1,10,30,60,120,180,1440]
const option=(value,label,selected)=>'<option value="'+esc(value)+'"'+(String(value)===String(selected)?' selected':'')+'>'+esc(label)+'</option>'

/** @param ctx {records, all, save} */
export function openTaskDialog(ctx,{task,day,title=''}={}){
  const start=()=>{
    const chosen=day?new Date(day+'T18:00'):new Date(Date.now()+3*3600000)
    // Past times cannot be saved, so a day that is already over starts from tomorrow.
    return chosen.getTime()<Date.now()+60000?new Date(Date.now()+86400000):chosen
  }
  const form=task?{title:task.title,due:localInput(new Date(task.dueAt)),importance:String(task.importance),workload:String(task.workloadHours),offsets:[...task.reminderOffsets],manual:true}
    :{title,due:localInput(start()),importance:'3',workload:'2',offsets:[60],manual:false}
  let lead='60',amount='45',unit='1',exact='',error='',review=null,busy=false
  const original=JSON.stringify(form)

  const reminderEditor=()=>'<div class="field"><span>Reminders</span><div class="chips">'+(form.offsets.length?form.offsets.map(n=>'<button type="button" class="chip" data-remove-lead="'+n+'" aria-label="Remove '+esc(leadLabel(n))+'">'+esc(leadLabel(n))+(n>0?' before':'')+icon('close',12,2.4)+'</button>').join(''):'<small>No reminders</small>')+'</div>'+
    '<div class="inline"><select name="lead" aria-label="Reminder time">'+leads.map(n=>option(n,leadLabel(n)+(n>0?' before':''),lead)).join('')+option('custom','Custom time before',lead)+option('exact','Choose date and time',lead)+'</select><button type="button" class="btn" data-add-lead>'+icon('plus',15)+'Add</button></div>'+
    (lead==='custom'?'<div class="inline"><input name="amount" type="number" min="1" step="1" inputmode="numeric" aria-label="Amount" value="'+esc(amount)+'"><select name="unit" aria-label="Unit">'+option('1','Minutes before',unit)+option('60','Hours before',unit)+option('1440','Days before',unit)+'</select></div>':'')+
    (lead==='exact'?'<input name="exact" type="datetime-local" aria-label="Reminder date and time" max="'+esc(form.due)+'" value="'+esc(exact)+'"><small>Up to 7 days before the deadline. It moves with the deadline if you change it.</small>':'')+'</div>'
  const editor=()=>dialogHead(task?'Edit task':'New task',task?'edit':'star','Close form')+
    '<form id="task-form" class="dialog-body"><label class="field">Task name<input name="title" required minlength="3" maxlength="120" value="'+esc(form.title)+'" placeholder="Finish the reading reflection"'+(task?'':' autofocus')+'></label>'+
    '<label class="field">Deadline<input name="due" type="datetime-local" required value="'+esc(form.due)+'"></label>'+
    '<div class="estimate"><span>'+(form.manual?'Your own estimates':'LUMI estimates importance and effort from the name')+'</span><button type="button" class="link" data-manual>'+(form.manual?'Use automatic':'Adjust')+'</button></div>'+
    (form.manual?'<div class="two"><label class="field">Importance<select name="importance">'+['Low','Low to medium','Medium','High','Very important'].map((l,i)=>option(i+1,(i+1)+' · '+l,form.importance)).join('')+'</select></label><label class="field">Effort (hours)<input name="workload" type="number" min=".5" max="40" step=".5" inputmode="decimal" required value="'+esc(form.workload)+'"></label></div>':'')+
    reminderEditor()+(error?'<p class="notice error" role="alert">'+esc(error)+'</p>':'')+'</form>'+
    '<footer class="dialog-foot"><button type="button" class="btn" data-close>Cancel</button><button type="submit" form="task-form" class="btn primary"'+(busy?' disabled':'')+'>'+(busy?'Saving…':task?'Save changes':'Create task')+'</button></footer>'
  const reviewer=()=>{
    const {decision,conflicts}=review
    return dialogHead('Check before saving','bulb')+'<div class="dialog-body"><div class="score"><div><small>Suggested priority</small><strong>'+esc(decision.priority)+'</strong></div><b>'+decision.score.toFixed(1)+'<small>/100</small></b></div>'+
      '<div class="notice warn"><strong>Possible schedule conflict</strong>'+conflicts.map(c=>'<small>'+esc(c.message)+'</small>').join('')+'</div><p class="muted">'+esc(decision.explanation)+'</p>'+(error?'<p class="notice error" role="alert">'+esc(error)+'</p>':'')+'</div>'+
      '<footer class="dialog-foot"><button type="button" class="btn" data-back>Back</button><button type="button" class="btn primary" data-confirm'+(busy?' disabled':'')+'>'+(busy?'Saving…':'Save anyway')+'</button></footer>'
  }
  async function save(preview){
    busy=true;error='';d.update()
    try{
      const records=await ctx.all(),record=confirmTask(records,preview,form.offsets,{editId:task?.id})
      await ctx.save([record]);d.finish()
      const saved=tasksOf([record])[0]
      toast(task?'Task updated':'Task created · '+saved.priority+' priority')
    }catch(err){error=errorText(err);busy=false;d.update()}
  }
  const d=openDialog({
    className:'task-dialog',label:task?'Edit task':'New task',
    draw:()=>review?reviewer():editor(),
    canClose:()=>review||JSON.stringify(form)===original||window.confirm('Close without saving this task?'),
    onInput:target=>{
      if(['title','due','importance','workload'].includes(target.name))form[target.name]=target.value
      if(target.name==='lead'){lead=target.value;d.update()}
      if(target.name==='amount')amount=target.value
      if(target.name==='unit')unit=target.value
      if(target.name==='exact')exact=target.value
    },
    onClick:async button=>{
      const data=button.dataset
      if('manual'in data){
        if(!form.manual){const guess=estimateTask(form.title);form.importance=String(guess.importance);form.workload=String(guess.workloadHours)}
        form.manual=!form.manual;d.update()
      }else if('removeLead'in data){form.offsets=form.offsets.filter(n=>n!==Number(data.removeLead));d.update()}
      else if('addLead'in data){
        const n=lead==='exact'?(Math.round((Date.parse(form.due)-Date.parse(exact))/60000)||-1):lead==='custom'?Number(amount)*Number(unit):Number(lead)
        if(!Number.isInteger(n)||n<-1||n===0||n>10080||(lead==='exact'&&Date.parse(exact)<Date.now()))error='Choose a reminder between now and 7 days before the deadline.'
        else if(form.offsets.length>=20)error='A task can have up to 20 reminders.'
        else{error='';form.offsets=[...new Set([...form.offsets,n])].sort((a,b)=>b-a)}
        d.update()
      }else if('back'in data){review=null;error='';d.update()}
      else if('confirm'in data)await save(review)
    },
    onSubmit:async()=>{
      if(busy)return
      const due=new Date(form.due),guess=form.manual?{importance:Number(form.importance),workloadHours:Number(form.workload)}:estimateTask(form.title)
      if(!Number.isFinite(due.getTime())){error='Choose a valid date and time.';d.update();return}
      const result=prepareTask(ctx.records(),{title:form.title,dueAt:due.toISOString(),...guess},{editId:task?.id})
      if(!result.ok){error=result.issues.map(i=>i.message).join(' ');d.update();return}
      // Only a real conflict needs a second look; everything else saves straight away.
      if(result.preview.conflicts?.length){review=result.preview;error='';d.update();return}
      await save(result.preview)
    }
  })
  return d
}
