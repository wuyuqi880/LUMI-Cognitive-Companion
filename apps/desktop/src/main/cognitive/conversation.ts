import * as chrono from 'chrono-node'
import { type TaskDraft } from './engine.ts'
import { CognitiveService, type PreparedPreview, type TaskRecord } from './store.ts'
import { decideReminder, suggestReminder, validReminderMinutes } from './preferences.ts'

export type ChatSource = 'text' | 'voice'
import type { ChatAnalysis, ChatReply } from '../../shared/chat-types.ts'
type Candidate = { title: string; day?: string; clock?: string; importance: number; workloadHours: number; explicitImportance: boolean; explicitWorkload: boolean; remindMinutes?: number; reminderOnly: boolean; ambiguous: boolean }
type Ready = { prepared: Extract<PreparedPreview, {ok: true}>; minutes: number; analysis: ChatAnalysis }
const EN_CREATE = /^(?:please\s+)?(?:remind me(?: to| about)?|(?:create|add|make|set)(?: me)?(?: a| an| my)?(?: task| reminder| appointment)(?: to| for| called)?|schedule(?: a| an| my)?(?: task| reminder| appointment)?(?: to| for| called)?|i (?:need|have|want) to|i have|i must|i've got|remember to)\b/i
const ZH_CREATE = /^(?:请|帮我|麻烦)?(?:提醒我|添加|创建|安排|我需要|我要|我有)/
const CANCEL = /^(?:cancel|never mind|no|do not|don't save|取消|不用了|不要保存)[.!。！ ]*$/i
const CONFIRM = /^(?:yes(?:[, ]+confirm)?|confirm(?: it)?|save(?: it| all)?|go ahead|okay|ok|确认|保存|好的|可以)[.!。！ ]*$/i
const numberValue = (s: string): number => ({a:1, an:1, one:1,two:2,three:3,four:4,five:5,six:6,seven:7,eight:8,nine:9,ten:10,half:0.5, 一:1,二:2,两:2,三:3,四:4,五:5,六:6,七:7,八:8,九:9,十:10,半:0.5})[s.toLowerCase()] ?? Number(s)
const duration = /(?:remind(?: me)?\s+)?(\d+(?:\.\d+)?|one|two|three|four|five|six|ten|half|an?)\s*(minutes?|mins?|hours?|hrs?|days?)\s*(?:before(?:hand)?|early|in advance)(?:\s+(?:the )?(?:deadline|due time))?/i
const zhDuration = /(?:提前|截止前)\s*(\d+|[一二两三四五六七八九十半])\s*(分钟|小时|天)(?:提醒我?)?/
const effort = /(?:takes?|need(?:s)?|spend|estimate(?:d)?(?: effort| workload)?(?: is| of)?|workload(?: is| of)?|for|about)\s+(\d+(?:\.\d+)?|one|two|three|four|five|six|ten|half|an?)\s*(hours?|hrs?|minutes?|mins?)\s*(?:of work|to (?:finish|complete))?/i
const zhEffort = /(?:预计|大约|需要|耗时)\s*(\d+(?:\.\d+)?|[一二两三四五六七八九十半])\s*(小时|分钟)/
const importancePattern = /(?:\b(?:very|really|extremely)\s+important\b|\b(?:urgent|critical|high priority|important|low priority|not important|medium priority|normal priority)\b|\bimportance\s*(?:is|:|=)?\s*[1-5](?:\/5)?\b|非常重要|很重要|紧急|不重要|低优先级|高优先级|重要)/i
const china = (s: string): boolean => /[\u3400-\u9fff]/.test(s)
const dateKey = (d: Date): string => [d.getFullYear(), String(d.getMonth()+1).padStart(2,'0'), String(d.getDate()).padStart(2,'0')].join('-')
const timeKey = (d: Date): string => String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0')
const dateLabel = (iso: string): string => new Date(iso).toLocaleString('en-MY', {dateStyle:'medium', timeStyle:'short'})
const leadLabel = (minutes: number): string => minutes === -1 ? 'at the scheduled time' : minutes === 0 ? 'off' : minutes + ' minutes before'
function parseDateParts(input: string, now: Date): {day?: string; clock?: string; ambiguous: boolean; fragments: string[]} {
  const results = (china(input) ? chrono.zh : chrono).parse(input, now, {forwardDate: true})
  const fragments: string[] = []
  let day: string | undefined, clock: string | undefined, ambiguous = false
  for (const r of results) {
    const d = r.start.date()
    if (!Number.isFinite(d.getTime()) || r.end || /\b(?:after|before)\s+class\b/i.test(r.text)) { ambiguous = true; continue }
    fragments.push(r.text)
    const hasDay = r.start.isCertain('day') || r.start.isCertain('weekday') || /\b(?:today|tomorrow|tonight|next|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b|今天|明天|后天|星期|周[一二三四五六日天]/i.test(r.text)
    const hour = r.start.get('hour') ?? -1
    const hasClock = r.start.isCertain('hour') && (r.start.isCertain('meridiem') || hour >= 13 || /\b(?:noon|midnight)\b|上午|下午|晚上|中午|凌晨|早上/i.test(r.text) || /(?:^|\D)(?:0\d|1\d|2[0-3]):[0-5]\d/.test(r.text) || /\bin\s+\w+\s+(?:hours?|minutes?)\b/i.test(r.text))
    if (hasDay) { const v = dateKey(d); if (day && day !== v) ambiguous = true; day = v }
    if (hasClock) { const v = timeKey(d); if (clock && clock !== v) ambiguous = true; clock = v }
  }
  if (/\b(?:after class|later sometime|next time|sometime)\b|下课后|有空时/.test(input)) ambiguous = true
  if (/\b\d{1,2}\/\d{1,2}(?:\/\d{2,4})?\b/.test(input)) ambiguous = true // ambiguous day/month order
  return {day, clock, ambiguous, fragments}
}
export function extractCandidate(input: string, now: Date): Candidate {
  let text = input.trim()
  const reminderOnly = /^(?:please\s+)?remind me\b|^(?:请|帮我)?提醒我/i.test(text)
  const rem = text.match(duration) ?? text.match(zhDuration)
  let remindMinutes: number | undefined = reminderOnly ? -1 : undefined
  if (rem) {
    const n = numberValue(rem[1]), unit = rem[2].toLowerCase()
    const value = Math.round(n * (/^d|天/.test(unit) ? 1440 : /^h|小时/.test(unit) ? 60 : 1))
    remindMinutes = validReminderMinutes(value) && value > 0 ? value : undefined
    text = text.replace(rem[0], ' ')
  }
  if (/\b(?:no reminder|don.t remind me)\b|不要提醒/.test(text)) { remindMinutes = 0; text = text.replace(/\b(?:no reminder|don.t remind me)\b|不要提醒/gi,' ') }
  const em = text.match(effort) ?? text.match(zhEffort)
  let workloadHours = 2, explicitWorkload = false
  if (em) {
    const amount = numberValue(em[1]) / (/min|分钟/i.test(em[2]) ? 60 : 1)
    workloadHours = amount; explicitWorkload = true; text = text.replace(em[0], ' ')
  }
  const im = text.match(importancePattern)
  let importance = 3
  if (im) {
    const n = im[0].match(/[1-5]/)
    importance = n ? Number(n[0]) : /not important|low priority|不重要|低优先级/i.test(im[0]) ? 1 : /very|really|extremely|urgent|critical|非常|很重要|紧急/i.test(im[0]) ? 5 : /high|important|重要|高优先级/i.test(im[0]) ? 4 : 3
    text = text.replace(im[0], ' ')
  }
  const parts = parseDateParts(text, now)
  for (const f of parts.fragments) text = text.replace(f, ' ')
  text = text.replace(EN_CREATE,'').replace(ZH_CREATE,'').replace(/\b(?:it(?:'s| is) |this is |due(?: on| by| at)?|by|on|at|for|before|and remind me|remind me|please)\s*(?=[.,;!?\s]*$)/gi,'')
    .replace(/(?:截止|到期|之前|前|的时候|时)\s*$/g,'')
    .replace(/(?:[.,;!?。；，！]+\s*|\s+)(?:(?:it(?:'s| is)|this is|it's|and|please|due|at|by|on|for|remind me)\s*)+$/gi,'')
    .replace(/^[\s.,;:!?。；，！-]+|[\s.,;:!?。；，！-]+$/g,'').replace(/\s+/g,' ').trim()
  text = text.replace(/(?:\s|[.,;])+(?:due|deadline|it is|it's|remind me)\s*$/i,'').replace(/^(?:a[n]?|to|about)\s+/i,'').replace(/\s+after class$/i,'').trim()
  return {title:text, day:parts.day, clock:parts.clock, importance, workloadHours, explicitImportance:!!im, explicitWorkload, remindMinutes, reminderOnly, ambiguous:parts.ambiguous || (!!rem && remindMinutes === undefined)}
}
const splitCommands = (text: string): string[] => text.split(/(?:[;\n；]+\s*|[.!。！]\s+|,\s*|\s+and\s+(?:also\s+)?)(?=(?:please\s+)?(?:create|add|schedule|remind me to|i need to|i have|i must|帮我|提醒我|创建|添加|安排))/i).map(x=>x.trim()).filter(Boolean)
function missingFor(candidate: Candidate, now: Date): string[] {
  const missing: string[] = []
  if (candidate.title.length<3) missing.push('task name')
  if (candidate.title.length>120) missing.push('shorter task name')
  if (!candidate.day || candidate.ambiguous) missing.push('clear date')
  if (!candidate.clock || candidate.ambiguous) missing.push('exact time (AM/PM or 24-hour)')
  if (candidate.day && candidate.clock && new Date(candidate.day+'T'+candidate.clock).getTime() <= now.getTime()) missing.push('future deadline')
  if (!Number.isFinite(candidate.workloadHours) || candidate.workloadHours<0.5 || candidate.workloadHours>40) missing.push('workload (0.5–40 hours)')
  return missing
}
function asDraft(candidate: Candidate): TaskDraft {
  return {title:candidate.title, dueAt:new Date(candidate.day+'T'+candidate.clock).toISOString(), importance:candidate.importance, workloadHours:candidate.workloadHours}
}
function partialAnalysis(c: Candidate, now: Date): ChatAnalysis {
  return {intent:'create',title:c.title, dueAt:c.day && c.clock ? new Date(c.day+'T'+c.clock).toISOString() : c.day, importance:c.importance, workloadHours:c.workloadHours, remindMinutes:c.remindMinutes, assumptions:[...(!c.explicitImportance?['Importance defaults to 3/5']:[]),...(!c.explicitWorkload?['Estimated effort defaults to 2 hours']:[])],missing:missingFor(c,now)}
}
const greeting = /^(?:hi|hello|hey|good (?:morning|evening|afternoon)|你好|早上好)[.!。！ ]*$/i
type ChatModel = (messages: {role:'user'|'assistant';content:string}[]) => Promise<string>
export class ConversationService {
  private candidates: Candidate[] = []
  private ready: Ready[] = []
  private lastCreated: {task: TaskRecord; time: number}[] = []
  private completion: TaskRecord | null = null
  private editReady: Extract<PreparedPreview,{ok:true}> | null = null
  private clarificationSource: ChatSource = 'text'
  private history: {role:'user'|'assistant';content:string}[] = []
  private cognitive: CognitiveService
  private model?: ChatModel
  constructor(cognitive: CognitiveService, model?: ChatModel) {this.cognitive=cognitive;this.model=model}
  private clearPending(): void {
    this.ready.forEach(x=>this.cognitive.cancel(x.prepared.previewId))
    if(this.editReady)this.cognitive.cancel(this.editReady.previewId)
    this.ready=[];this.candidates=[];this.completion=null;this.editReady=null
  }
  private saveReady(now: Date, auto: boolean): ChatReply {
    const ready = this.ready; this.ready=[]; this.candidates=[]
    const created: TaskRecord[] = [], failures: string[] = []
    for(const item of ready) {
      try { created.push(this.cognitive.confirm(item.prepared.previewId,now,item.minutes)) }
      catch(e) { failures.push(e instanceof Error ? e.message : 'Task was not saved.') }
    }
    this.lastCreated = created.map(task=>({task,time:now.getTime()}))
    return {text: (created.length ? (auto?'Created automatically from your voice command. ':'Saved. ')+created.map(t=>t.title+' — '+dateLabel(t.dueAt)+' ('+leadLabel(t.remindMinutes)+')').join('; ')+'. You can undo this in Chat.' : 'No task was saved.')+(failures.length?' '+failures.join(' '):''),analysis:ready.map(x=>x.analysis),created,changed:created.length>0,undoAvailable:created.length>0,model:'local-rules'}
  }
  private prepare(now: Date, source: ChatSource): ChatReply {
    const missing = this.candidates.map(c=>partialAnalysis(c,now))
    const index = missing.findIndex(c=>c.missing?.length)
    if(index>=0) return {text:'For '+(this.candidates[index].title || 'your task')+', please tell me the '+missing[index].missing!.join(' and ')+'. Nothing has been saved yet.',analysis:missing,pending:true,model:'local-rules'}
    const seen = new Set<string>()
    for (const candidate of this.candidates) {
      const draft=asDraft(candidate), key=draft.title.toLowerCase()+'|'+draft.dueAt
      if (seen.has(key)) { this.clearPending(); return {text:'The same task appeared twice. Nothing was saved. Please send the unique tasks again.',model:'local-rules'} }
      seen.add(key)
      const prepared=this.cognitive.preview(draft,now)
      if(!prepared.ok) { const text=prepared.issues.map(i=>i.message).join(' ');this.clearPending();return {text:'I could not prepare this task. '+text,model:'local-rules'} }
      const suggested=suggestReminder(draft,this.cognitive.store.getPreferences(),now)
      const minutes=candidate.remindMinutes ?? suggested.minutes
      const analysis={...partialAnalysis(candidate,now),remindMinutes:minutes,priority:prepared.preview.decision.priority,score:prepared.preview.decision.score,reason:(candidate.remindMinutes===undefined?suggested.reason:'Explicit reminder requested.')+' '+prepared.preview.decision.explanation}
      this.ready.push({prepared,minutes,analysis})
    }
    if(source==='voice' && this.cognitive.store.getPreferences().autoCreateVoice) return this.saveReady(now,true)
    return {text:'I have prepared '+this.ready.length+' task(s). Review the details, then say or select Confirm to save.',analysis:this.ready.map(x=>x.analysis),pending:true,confirmable:true,model:'local-rules'}
  }
  async turn(input: unknown, source: ChatSource, now=new Date()): Promise<ChatReply> {
    if(typeof input!=='string' || input.trim().length===0 || input.length>2000) throw new Error('Enter a message of up to 2000 characters.')
    const text=input.trim()
    if(CANCEL.test(text)) { this.clearPending();return {text:'Cancelled. No pending changes were saved.',model:'local-rules'} }
    if(CONFIRM.test(text)) {
      if(this.ready.length) return this.saveReady(now,false)
      if(this.editReady){const ready=this.editReady;this.editReady=null;try{const task=this.cognitive.confirm(ready.previewId,now);return {text:'Updated '+task.title+' — '+dateLabel(task.dueAt)+'.',changed:true,model:'local-rules'}}catch(error){return {text:'The update was not saved. '+(error instanceof Error?error.message:''),model:'local-rules'}}}
      if(this.completion) { const task=this.completion;this.clearPending();this.cognitive.store.setCompleted(task.id,true);return {text:'Completed '+task.title+'.',changed:true,model:'local-rules'} }
      return {text:'There is no prepared action to confirm. Tell me what you want to do.',pending:this.candidates.length>0,model:'local-rules'}
    }
    if(/^(?:undo(?: last(?: task| creation)?)?|撤销)[.!。 ]*$/i.test(text)) {
      const list=this.lastCreated; this.lastCreated=[]
      const removed:string[]=[]
      for(const record of list) {
        if(now.getTime()-record.time>10*60_000) continue
        try { const current=this.cognitive.store.getTask(record.task.id); if(current.title===record.task.title && current.dueAt===record.task.dueAt && current.status==='pending' && current.remindMinutes===record.task.remindMinutes && current.importance===record.task.importance && current.workloadHours===record.task.workloadHours && this.cognitive.store.listDecisionTraces(current.id).length===1) {this.cognitive.store.removeTask(current.id);removed.push(current.title)} } catch { /* Already removed. */ }
      }
      return {text:removed.length?'Undid '+removed.join(', ')+'.':'No unchanged recent creation is available to undo.',changed:removed.length>0,model:'local-rules'}
    }
    const edit=text.match(/^(?:reschedule|move|change(?: the deadline of)?)\s+(?:task\s+)?(.+?)\s+to\s+(.+)$/i)
    if(edit){
      const matches=this.cognitive.store.listTasks().filter(t=>t.status==='pending'&&t.title.toLowerCase()===edit[1].trim().replace(/^["']|["']$/g,'').toLowerCase())
      if(matches.length!==1)return {text:'Please use the exact name of one pending task, for example: Reschedule review notes to tomorrow at 3 PM.',model:'local-rules'}
      this.clearPending()
      const parts=parseDateParts(edit[2],now)
      if(!parts.day||!parts.clock||parts.ambiguous||new Date(parts.day+'T'+parts.clock).getTime()<=now.getTime()){return {text:'Please include a clear future date and time in the reschedule command.',model:'local-rules'}}
      const task=matches[0],draft={title:task.title,dueAt:new Date(parts.day+'T'+parts.clock).toISOString(),importance:task.importance,workloadHours:task.workloadHours}
      const ready=this.cognitive.previewEdit(task.id,draft,now)
      if(!ready.ok){return {text:ready.issues.map(i=>i.message).join(' '),model:'local-rules'}}
      this.editReady=ready
      return {text:'Review the new deadline. Say Confirm to update this task, preserving its status and reminder setting.',analysis:[{intent:'edit',title:task.title,dueAt:draft.dueAt,importance:task.importance,workloadHours:task.workloadHours,remindMinutes:task.remindMinutes,priority:ready.preview.decision.priority,score:ready.preview.decision.score,reason:ready.preview.decision.explanation}],pending:true,confirmable:true,model:'local-rules'}
    }
    const focus=text.match(/^(?:start|begin)\s+(?:a\s+)?focus(?: mode| session)?(?:\s+for)?\s+(\d+)\s*(?:minutes?|mins?)$/i)
    if(focus || /^(?:stop|end|cancel)\s+focus(?: mode| session)?$/i.test(text)) {
      const minutes=focus?Number(focus[1]):0
      if(minutes<0||minutes>180||focus&&minutes<1) return {text:'Choose a focus session between 1 and 180 minutes.',model:'local-rules'}
      this.cognitive.store.savePreferences({...this.cognitive.store.getPreferences(),focusUntil:minutes?new Date(now.getTime()+minutes*60_000).toISOString():null},now)
      return {text:minutes?'Focus started for '+minutes+' minutes. Nonurgent reminders will wait.':'Focus ended. Eligible reminders can resume.',analysis:[{intent:'focus'}],changed:true,model:'local-rules'}
    }
    const complete=text.match(/^(?:mark |complete |finish )(?:task )?(.+?)(?: as (?:done|complete|completed))?[.!]?$/i)
    if(complete && !/\b(?:today|tomorrow|by|at)\b/i.test(text)) {
      const matches=this.cognitive.store.listTasks().filter(t=>t.status==='pending'&&t.title.toLowerCase()===complete[1].trim().toLowerCase())
      if(matches.length!==1) return {text:'I need the exact name of one pending task to mark it completed.',model:'local-rules'}
      this.clearPending();this.completion=matches[0]
      return {text:'Mark "'+matches[0].title+'" completed? Say Confirm or Cancel.',analysis:[{intent:'complete',title:matches[0].title}],pending:true,confirmable:true,model:'local-rules'}
    }
    if(/^(?:what(?:'s| is| are)?|show|list|tell me|do i have|which|how many|when|why)\b.*\b(?:tasks?|schedule|deadlines?|reminders?|priority|due|calendar)\b|^(?:任务|我的任务|查看任务|今天有什么任务|有什么提醒)/i.test(text)) {
      const tasks=this.cognitive.store.listTasks().filter(t=>t.status==='pending')
      const today=/\btoday\b|今天/.test(text)
      const filtered=today?tasks.filter(t=>dateKey(new Date(t.dueAt))===dateKey(now)):tasks
      const prefs=this.cognitive.store.getPreferences()
      const results=filtered.slice(0,8)
      if(/\b(?:why|priority|prioritise|prioritize)\b/i.test(text)&&results.length){return {text:results.map(t=>t.title+': '+(this.cognitive.store.listDecisionTraces(t.id).at(-1)?.decision.explanation??'No decision trace yet.')).join('\n'),analysis:[{intent:'query'}],model:'local-rules'}}
      return {text:results.length?results.map(t=>t.title+' — '+dateLabel(t.dueAt)+' · '+(t.priority??'Unrated')+' · '+decideReminder(t,prefs,now).explanation).join('\n'):'You have no matching pending tasks.', analysis:[{intent:'query'}],model:'local-rules'}
    }
    const globalDay=text.match(/^(today|tomorrow|next\s+(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday))[, ]+((?:please\s+)?(?:i have|i need to|i must|remind me|add a task|schedule)\b[\s\S]*)/i)
    const commands=splitCommands(globalDay?globalDay[2]:text)
    const explicit=commands.every(c=>(EN_CREATE.test(c)||ZH_CREATE.test(c)) && !/^(?:i have|i've got)\b/i.test(c) || /^(?:i have|i've got)\b/i.test(c)&&/\b(?:due|deadline|appointment|meeting|task|report|assignment|exam|class)\b/i.test(c))
    if(explicit && !/^(?:do not|don't|never|please don.t)/i.test(text)) {
      this.clearPending()
      if(commands.length>5) return {text:'Please send up to five tasks at a time.',model:'local-rules'}
      this.candidates=commands.map(c=>{const candidate=extractCandidate(c,now);if(globalDay&&!candidate.day)candidate.day=parseDateParts(globalDay[1],now).day;return candidate});this.clarificationSource=source
      return this.prepare(now,source)
    }
    if(this.candidates.length && !this.ready.length) {
      const index=this.candidates.findIndex(c=>missingFor(c,now).length>0)
      if(index>=0) {
        const previous=this.candidates[index], addition=extractCandidate(text,now)
        if(addition.day||addition.clock||addition.explicitWorkload||addition.explicitImportance) {
          this.candidates[index]={...previous,day:addition.day??previous.day,clock:addition.clock??previous.clock,ambiguous:addition.ambiguous,importance:addition.explicitImportance?addition.importance:previous.importance,workloadHours:addition.explicitWorkload?addition.workloadHours:previous.workloadHours,explicitImportance:previous.explicitImportance||addition.explicitImportance,explicitWorkload:previous.explicitWorkload||addition.explicitWorkload,remindMinutes:addition.remindMinutes??previous.remindMinutes}
          return this.prepare(now,source==='voice'&&this.clarificationSource==='voice'?'voice':'text')
        }
        if(missingFor(previous,now).includes('task name') && text.length<=120) {previous.title=text;return this.prepare(now,'text')}
        return {text:'I still need '+missingFor(previous,now).join(' and ')+'. Say Cancel to discard the draft.',analysis:this.candidates.map(c=>partialAnalysis(c,now)),pending:true,model:'local-rules'}
      }
    }
    if(this.ready.length||this.completion||this.editReady) return {text:'A task action is waiting for confirmation. Say Confirm or Cancel first.',pending:true,confirmable:true,analysis:this.ready.map(x=>x.analysis),model:'local-rules'}
    if(greeting.test(text)) return {text:"Hi! I'm here. Ask about your schedule or say 'Remind me to study tomorrow at 5 PM.'",analysis:[{intent:'conversation'}],model:'local-rules'}
    this.history.push({role:'user',content:text})
    let answer='I can help with tasks, reminders and focus sessions. Try a clear instruction such as "Add a task to review notes tomorrow at 3 PM."'
    let model: ChatReply['model']='local-rules'
    if(this.model) try {answer=await this.model(this.history.slice(-8));model='local-llm'} catch {answer='My local conversation model is unavailable right now. I can still create, query and explain tasks using the offline cognitive engine.'}
    this.history.push({role:'assistant',content:answer});this.history=this.history.slice(-8)
    return {text:answer,analysis:[{intent:'conversation'}],model}
  }
}
