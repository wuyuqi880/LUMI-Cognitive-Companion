// Chat in the browser: the conversation engine of LUMI for Windows, over the records of this device.
// The engine works on a copy. What a message changed is handed back, and the page stores it.
import {ConversationService} from '../../desktop/src/main/cognitive/conversation.ts'
import {DEFAULT_PREFERENCES} from '../../desktop/src/main/cognitive/preferences.ts'
import {confirmTask,moveTask,prepareTask,remindTask,tasksOf,viewTask} from './task-records.mjs'

const draftLife=15*60000
const asTask=view=>({...view,remindMinutes:view.reminderOffsets[0]??0})
const printOf=t=>JSON.stringify([t.title,t.dueAt,t.importance,t.workloadHours,t.status,t.reminderOffsets])

export function openChat({makeId=()=>crypto.randomUUID(),cloud}={}){
  let records=[],changed=[],removed=[],focus=null
  const drafts=new Map()
  function recordOf(id){
    const record=records.find(r=>r.type==='task'&&!r.deleted&&r.data?.task?.id===id)
    if(!record)throw Error('Task not found.')
    return record
  }
  const getTask=id=>asTask(viewTask(recordOf(id)))
  function write(next){
    records=[...records.filter(r=>r.id!==next.id),next];changed.push(next)
    return asTask(viewTask(next))
  }
  function draft(input,now,editId){
    const result=prepareTask(records,input,{editId,now});if(!result.ok)return result
    const previewId=makeId()
    drafts.set(previewId,{preview:result.preview,time:now.getTime(),editId,before:editId&&printOf(getTask(editId))})
    return {...result,previewId}
  }
  // The same promises as on Windows: nothing is written without a preview that was confirmed, is
  // younger than fifteen minutes, and still describes the task as it is now.
  function confirm(previewId,now,minutes=DEFAULT_PREFERENCES.defaultReminderMinutes){
    const held=drafts.get(previewId);if(!held)throw Error('Unknown or already-used preview. Preview the task first.')
    drafts.delete(previewId)
    if(now.getTime()-held.time>draftLife)throw Error('Preview expired. Please preview again.')
    const before=held.editId&&getTask(held.editId)
    if(before&&printOf(before)!==held.before)throw Error('Task changed since preview. Review the updated task first.')
    return write(confirmTask(records,held.preview,before?before.reminderOffsets:minutes,{editId:held.editId,now,makeId}))
  }
  const service=new ConversationService({
    preview:(input,now)=>draft(input,now),previewEdit:(id,input,now)=>draft(input,now,id),confirm,cancel:id=>drafts.delete(id),
    store:{
      getTask,
      getPreferences:()=>({...DEFAULT_PREFERENCES}),
      // The engine changes one preference in a chat, the focus session. The page owns that timer.
      savePreferences:next=>{focus=next.focusSeconds??0},
      listTasks:()=>tasksOf(records).map(asTask),
      listDecisionTraces:id=>[...(recordOf(id).data.traces??[])].sort((a,b)=>String(a.created_at).localeCompare(String(b.created_at))).map(t=>({id:t.id,taskId:t.task_id,createdAt:t.created_at,decision:JSON.parse(t.trace_json)})),
      setCompleted:(id,done)=>write(moveTask(recordOf(id),done?'done':'todo')),
      setReminder:(id,minutes)=>write(remindTask(recordOf(id),minutes)),
      removeTask(id){const record=recordOf(id);records=records.filter(r=>r!==record);removed.push(record)}
    }
  },undefined,cloud)
  return {
    reset(){service.reset();drafts.clear()},
    /** Answers one message. `changed` and `removed` are the records to store, `focus` is a session in seconds, 0 to end it. */
    async turn(text,list,now=new Date(),cloudApproved=false){
      records=list;changed=[];removed=[];focus=null
      const reply=await service.turn(text,'text',now,cloudApproved)
      // On this device a focus session holds no reminder back, so LUMI does not say that it would.
      if(focus!==null)reply.text=focus?'Focus started for '+focus/60+' minutes.':'Focus ended.'
      return {reply,changed,removed,focus}
    }
  }
}
