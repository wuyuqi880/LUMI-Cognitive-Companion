import { estimateTask } from '../../shared/task-estimates.ts'
import * as chrono from 'chrono-node'
import { publicTextEligible } from './ai-policy.ts'
import { ruleText } from '../../shared/reasoning-text.ts'
import { normalizeChineseCommandVocabulary } from '../../shared/chat-routing.ts'
import { scheduleConflicts,type PriorityDecision,type TaskDraft } from './engine.ts'
import type { CognitiveService, PreparedPreview, TaskRecord } from './store.ts'
import { decideReminder, suggestReminder, validReminderMinutes } from './preferences.ts'
import { parseTaskAction, durationValue, taskReference, actionNumber } from './task-actions.ts'

export type ChatSource = 'text' | 'voice'
import type { ChatAnalysis, ChatReply, ChatTask } from '../../shared/chat-types.ts'
type Candidate = { title: string; day?: string; clock?: string; importance: number; workloadHours: number; explicitImportance: boolean; explicitWorkload: boolean; remindMinutes?: number; reminderOnly: boolean; ambiguous: boolean }
type Ready = { prepared: Extract<PreparedPreview, {ok: true}>; minutes: number; analysis: ChatAnalysis }
const EN_CREATE = /^(?:please\s+)?(?:remind me(?: to| about)?|(?:create|add|make|set)(?: me)?(?: a| an| my)?(?: task| reminder| appointment)(?: to| for| called)?|schedule(?: a| an| my)?(?: task| reminder| appointment)?(?: to| for| called)?|i (?:need|have|want) to|i have|i must|i've got|remember to)\b/i
const ZH_CREATE = /^(?:请|帮我|麻烦)?(?:提醒我|添加|创建|安排|我需要|我要|我有)/
const CANCEL = /^(?:cancel|never mind|no|not now|do not|don't save|取消|不用了|不要保存)[.!。！ ]*$/i
const CONFIRM = /^(?:yes(?:[, ]+confirm)?|confirm(?: it)?|save(?: it| all| (?:the |this )?(?:task|change))?|go ahead|okay|ok|确认|保存|好的|可以)[.!。！ ]*$/i
// Short words that are an answer only while something waits for one. At any other time they are just talk.
const SHORT_NO = /^(?:先?不要?|不用|算了)[.!。！ ]*$/
const SHORT_YES = /^(?:好|行|是的?|对的?)[.!。！ ]*$/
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
  const options={forwardDate:true}
  const mixed=china(input)&&/[a-z]{2,}/i.test(input)
  const candidates=mixed?[...chrono.zh.parse(input,now,options),...chrono.parse(input,now,options)]:(china(input)?chrono.zh:chrono).parse(input,now,options)
  const results=candidates.sort((a,b)=>b.text.length-a.text.length).filter((r,i,all)=>!all.slice(0,i).some(other=>r.index<other.index+other.text.length&&other.index<r.index+r.text.length)).sort((a,b)=>a.index-b.index)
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
/** “明天下午三点提醒我写报告”: people name the time first. Turned round only when nothing but a time stands before 提醒我. */
function timeFirst(text: string, now: Date): string {
  const [, when, rest] = text.match(/^(.{2,24}?)[，, ]*(?:请|麻烦|帮我|记得)*提醒我(.+)$/u) ?? []
  if (!when) return text
  const {fragments} = parseDateParts(when, now)
  return fragments.length && !fragments.reduce((left, part) => left.replace(part, ''), when).replace(/[\s，,在的]/gu, '') ? '提醒我'+when+rest : text
}
export function extractCandidate(input: string, now: Date): Candidate {
  let text = normalizeChineseCommandVocabulary(input.trim()).replace(/[~～]+$/u,'').trim()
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
  // Chrono treats a following 整 as part of an exact hour; preserve verbs such as 整理.
  text=text.replace(/([点點])(?=整(?:理|顿|頓|修|改|合|備|备))/gu,'$1，')
  const parts = parseDateParts(text, now)
  for (const f of parts.fragments) text = text.replace(f, ' ')
  text = text.replace(EN_CREATE,'').replace(ZH_CREATE,'').replace(/\b(?:it(?:'s| is) |this is |due(?: on| by| at)?|by|on|at|for|before|and remind me|remind me|please)\s*(?=[.,;!?\s]*$)/gi,'')
    .replace(/(?:截止|到期|之前|前|的时候|时)\s*$/g,'')
    .replace(/(?:[.,;!?。；，！]+\s*|\s+)(?:(?:it(?:'s| is)|this is|it's|and|please|due|at|by|on|for|remind me)\s*)+$/gi,'')
    .replace(/^[\s.,;:!?。；，！-]+|[\s.,;:!?。；，！-]+$/g,'').replace(/\s+/g,' ').trim()
  text = text.replace(/(?:\s|[.,;])+(?:due|deadline|it is|it's|remind me)\s*$/i,'').replace(/^(?:a[n]?|to|about)\s+/i,'').replace(/\s+after class$/i,'').trim()
  const estimated=estimateTask(text);if(!im)importance=estimated.importance;if(!explicitWorkload)workloadHours=estimated.workloadHours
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
  return {intent:'create',title:c.title, dueAt:c.day && c.clock ? new Date(c.day+'T'+c.clock).toISOString() : c.day, importance:c.importance, workloadHours:c.workloadHours, remindMinutes:c.remindMinutes, assumptions:[...(!c.explicitImportance?['Estimated importance: '+c.importance+'/5']:[]),...(!c.explicitWorkload?['Estimated effort: '+c.workloadHours+' hours']:[])],missing:missingFor(c,now)}
}
const greeting = /^(?:hi|hello|hey|good (?:morning|evening|afternoon)|你好|早上好)[.!。！ ]*$/i
type ChatModel = (messages: {role:'user'|'assistant';content:string}[]) => Promise<string>
type MemoryCommands = {remember:(text:string)=>void;list:()=>string[];forget:(text:string)=>boolean}
type CloudModel = (text:string,approved:unknown,onDelta?:(text:string)=>void)=>Promise<{text:string;proposal?:unknown}>
export class ConversationService {
  private candidates: Candidate[] = []
  private ready: Ready[] = []
  private lastCreated: {task: TaskRecord; time: number}[] = []
  private completion: TaskRecord | null = null
  private mutation: {kind:'delete'|'reminder';task:TaskRecord;minutes?:number;issuedAt:number;analysis:ChatAnalysis}|null=null
  private editReady: Extract<PreparedPreview,{ok:true}> | null = null
  private clarificationSource: ChatSource = 'text'
  private history: {role:'user'|'assistant';content:string}[] = []
  private cognitive: CognitiveService
  private model?: ChatModel
  private cloud?: CloudModel
  private memory?:MemoryCommands
  private extractTitle?:(text:string)=>Promise<string|null>
  private lastQuery: TaskRecord[]=[]
  private selectedTask: TaskRecord|null=null
  constructor(cognitive: CognitiveService, model?: ChatModel, cloud?:CloudModel,memory?:MemoryCommands,extractTitle?:(text:string)=>Promise<string|null>) {this.cognitive=cognitive;this.model=model;this.cloud=cloud;this.memory=memory;this.extractTitle=extractTitle}
  reset():void{this.clearPending();this.history=[];this.lastQuery=[];this.selectedTask=null;this.lastCreated=[]}
  private decisionOf(task: TaskRecord): PriorityDecision|undefined {return this.cognitive.store.listDecisionTraces(task.id).at(-1)?.decision}
  /** Why these tasks have their priority: the strongest rule of each in plain words, the first one also as a sentence. */
  private reasons(tasks: TaskRecord[]): Pick<ChatReply,'summary'|'tasks'> {
    const rows=tasks.map<ChatTask>(task=>{
      const rules=this.decisionOf(task)?.activatedRules
      return {id:task.id,title:task.title,dueAt:task.dueAt,priority:task.priority,why:rules?.length?ruleText(rules.reduce((best,rule)=>rule.strength>best.strength?rule:best)):undefined}
    })
    const [top]=rows;if(!top?.why)return {tasks:rows}
    return {tasks:rows,summary:top.title[0].toUpperCase()+top.title.slice(1)+(rows.length>1?' comes first. ':': '+(top.priority??'unrated').toLowerCase()+' priority. ')+top.why+'.'}
  }
  private clearPending(): void {
    this.ready.forEach(x=>this.cognitive.cancel(x.prepared.previewId))
    if(this.editReady)this.cognitive.cancel(this.editReady.previewId)
    this.ready=[];this.candidates=[];this.completion=null;this.editReady=null;this.mutation=null
  }
  private saveReady(now: Date, auto: boolean): ChatReply {
    const ready = this.ready; this.ready=[]; this.candidates=[]
    const created: TaskRecord[] = [], failures: string[] = []
    for(const item of ready) {
      try { created.push(this.cognitive.confirm(item.prepared.previewId,now,item.minutes)) }
      catch(e) { failures.push(e instanceof Error ? e.message : 'Task was not saved.') }
    }
    this.lastCreated = created.map(task=>({task,time:now.getTime()}));if(created.length){this.lastQuery=created;this.selectedTask=created.length===1?created[0]:null}
    return {text: (created.length ? (auto?'Created automatically from your voice command. ':'Saved. ')+created.map(t=>t.title+' — '+dateLabel(t.dueAt)+' ('+leadLabel(t.remindMinutes)+')').join('; ')+'. You can undo this in Chat.' : 'No task was saved.')+(failures.length?' '+failures.join(' '):''),summary:auto||failures.length||!created.length?undefined:created.length>1?'Saved '+created.length+' tasks.':'Saved “'+created[0].title[0].toUpperCase()+created[0].title.slice(1)+'”.',analysis:ready.map(x=>x.analysis),created,changed:created.length>0,undoAvailable:created.length>0,model:'local-rules'}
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
      const conflicts=[...prepared.preview.conflicts,...scheduleConflicts(draft,this.candidates.filter(c=>c!==candidate).map(asDraft),now)].slice(0,8)
      const analysis={...partialAnalysis(candidate,now),conflicts,remindMinutes:minutes,priority:prepared.preview.decision.priority,score:prepared.preview.decision.score,reason:(candidate.remindMinutes===undefined?suggested.reason:'Explicit reminder requested.')+' '+prepared.preview.decision.explanation}
      this.ready.push({prepared,minutes,analysis})
    }
    // Opt-in local voice commands only: complete, unambiguous and conflict-free drafts.
    if(source==="voice"&&this.cognitive.store.getPreferences().autoCreateVoice&&this.ready.every(r=>!r.analysis.conflicts?.length))return this.saveReady(now,true)
    return {text:this.ready.length===1?'Got it. This is what I understood. Shall I save it?':'Got it. I found '+this.ready.length+' tasks. Shall I save them?',analysis:this.ready.map(x=>x.analysis),pending:true,confirmable:true,model:'local-rules'}
  }
  async turn(input: unknown, source: ChatSource, now=new Date(), cloudApproved=false,onDelta?:(text:string)=>void): Promise<ChatReply> {
    if(typeof input!=='string' || input.trim().length===0 || input.length>2000) throw new Error('Enter a message of up to 2000 characters.')
    let text=normalizeChineseCommandVocabulary(input.trim()).replace(/[~～]+$/u,'').trim()
    // Normalize explicit natural requests without treating casual plans as commands.
    text=text.replace(/^(?:could|can|would|will) you (?:please )?(?:remind me|set (?:a )?reminder(?: for me)?)(?: to| about| for)?\b/i,'Remind me to').replace(/^(?:please )?(?:do not|don't) let me forget to\b/i,'Remind me to')
    text=timeFirst(text,now)
    if(this.memory){
      const remember=text.match(/^(?:please )?remember (?:that |this: *)(.+)$/i)??text.match(/^(?:请)?记住[：: ]?(.+)$/u)
      if(remember){try{this.memory.remember(remember[1].trim());return {text:'Saved that preference to your private memory on this device.',analysis:[{intent:'memory'}],model:'local-rules'}}catch(e){return {text:e instanceof Error?e.message:'Memory was not saved.',model:'local-rules'}}}
      if(/^(?:what do you remember(?: about me)?|show (?:my |your )?memor(?:y|ies)|list memories|你记得我什么|查看记忆)[?？.!。 ]*$/i.test(text)){const items=this.memory.list();return {text:items.length?'Your locally saved memories:\n'+items.map((m,i)=>(i+1)+'. '+m).join('\n'):'There are no saved long-term memories.',analysis:[{intent:'memory'}],model:'local-rules'}}
      const forget=text.match(/^(?:please )?forget (?:that |this: *)(.+)$/i)??text.match(/^(?:请)?忘记[：: ]?(.+)$/u);if(forget){return {text:this.memory.forget(forget[1].trim())?'Removed that exact memory from this device.':'No exact matching memory was removed. Use Settings to review the memory list.',analysis:[{intent:'memory'}],model:'local-rules'}}
    }
    const waits=!!(this.mutation||this.ready.length||this.editReady||this.completion)
    if(CANCEL.test(text)||(waits||this.candidates.length)&&SHORT_NO.test(text)) { this.clearPending();return {text:'Cancelled. No pending changes were saved.',model:'local-rules'} }
    if(CONFIRM.test(text)||waits&&SHORT_YES.test(text)) {
      if(this.mutation){
        const pending=this.mutation;this.clearPending()
        try{
          const current=this.cognitive.store.getTask(pending.task.id)
          const fingerprint=(t:TaskRecord)=>JSON.stringify([t.title,t.dueAt,t.status,t.importance,t.workloadHours,t.remindMinutes,t.reminderOffsets])
          if(now.getTime()-pending.issuedAt>15*60_000||fingerprint(current)!==fingerprint(pending.task))throw new Error('The task changed or the preview expired. Review it again.')
          if(pending.kind==='delete'){this.cognitive.store.removeTask(current.id);if(this.selectedTask?.id===current.id)this.selectedTask=null;this.lastQuery=this.lastQuery.filter(t=>t.id!==current.id);return {text:'Deleted '+current.title+'.',changed:true,model:'local-rules'}}
          const saved=this.cognitive.store.setReminder(current.id,pending.minutes!);this.selectedTask=saved
          return {text:'Updated reminder for '+saved.title+' — '+leadLabel(saved.remindMinutes)+'.',changed:true,model:'local-rules'}
        }catch(error){return {text:'Nothing was changed. '+(error instanceof Error?error.message:'Review the task again.'),model:'local-rules'}}
      }
      if(this.ready.length) return this.saveReady(now,false)
      if(this.editReady){const ready=this.editReady;this.editReady=null;try{const task=this.cognitive.confirm(ready.previewId,now);return {text:'Updated '+task.title+' — '+dateLabel(task.dueAt)+'.',changed:true,model:'local-rules'}}catch(error){return {text:'The update was not saved. '+(error instanceof Error?error.message:''),model:'local-rules'}}}
      if(this.completion) { const task=this.completion;this.clearPending();try{const current=this.cognitive.store.getTask(task.id);if(JSON.stringify(current)!==JSON.stringify(task))throw new Error('Task changed since preview.');this.cognitive.store.setCompleted(task.id,true)}catch(error){return {text:'Nothing was changed. '+(error instanceof Error?error.message:''),model:'local-rules'}};return {text:'Completed '+task.title+'.',changed:true,model:'local-rules'} }
      return {text:'There is no prepared action to confirm. Tell me what you want to do.',pending:this.candidates.length>0,model:'local-rules'}
    }
    if(this.mutation)return {text:'A change is still waiting for your answer. Say yes or cancel first.',analysis:[this.mutation.analysis],pending:true,confirmable:true,model:'local-rules'}
    if(/^(?:undo(?: last(?: task| creation)?)?|撤销)[.!。 ]*$/i.test(text)) {
      const list=this.lastCreated; this.lastCreated=[]
      const removed:string[]=[]
      for(const record of list) {
        if(now.getTime()-record.time>10*60_000) continue
        try { const current=this.cognitive.store.getTask(record.task.id); if(current.title===record.task.title && current.dueAt===record.task.dueAt && current.status==='pending' && current.remindMinutes===record.task.remindMinutes && current.importance===record.task.importance && current.workloadHours===record.task.workloadHours && this.cognitive.store.listDecisionTraces(current.id).length===1) {this.cognitive.store.removeTask(current.id);removed.push(current.title)} } catch { /* Already removed. */ }
      }
      return {text:removed.length?'Undid '+removed.join(', ')+'.':'No unchanged recent creation is available to undo.',changed:removed.length>0,model:'local-rules'}
    }
    const action=parseTaskAction(text)
    if(action){
      if(this.ready.length||this.editReady||this.completion||this.candidates.length)return {text:'Finish or cancel the current draft before making another change.',pending:true,confirmable:!!(this.ready.length||this.editReady||this.completion),model:'local-rules'}
      const lookup=this.cognitive.store.listTasks()
      const matches=taskReference(action.target)?lookup.filter(t=>t.id===this.selectedTask?.id):lookup.filter(t=>t.title.toLowerCase()===action.target.toLowerCase())
      if(matches.length!==1)return {text:'Please use the exact name of one saved task, or select it through a task query. Nothing was changed.',model:'local-rules'}
      const task=matches[0],value=action.value??''
      this.selectedTask=task
      if(action.kind==='delete'||action.kind==='reminder'){
        let minutes:number|undefined
        if(action.kind==='reminder'){
          const amount=durationValue(value)
          minutes=/^(?:off|no reminder|关闭|关闭提醒|不提醒)$/i.test(value)?0:/^(?:at (?:the )?(?:deadline|scheduled time)|到期时|准时)$/i.test(value)?-1:amount??undefined
          if(task.status!=='pending'||minutes===undefined||!validReminderMinutes(minutes))return {text:'Choose a pending task and a reminder from 1 minute to 7 days before its deadline, at the scheduled time, or off.',model:'local-rules'}
        }
        const analysis:ChatAnalysis={intent:action.kind==='delete'?'delete':'edit',title:task.title,dueAt:task.dueAt,importance:task.importance,workloadHours:task.workloadHours,remindMinutes:minutes??task.remindMinutes,reason:action.kind==='delete'?'Delete this task and its reasoning history.':'Change only the reminder lead time; deadline and priority remain unchanged.'}
        this.mutation={kind:action.kind,task,minutes,issuedAt:now.getTime(),analysis}
        return {text:action.kind==='delete'?'Delete "'+task.title+'" and its reasoning history?':'New reminder for "'+task.title+'": '+leadLabel(minutes!)+'. Shall I save it?',analysis:[analysis],pending:true,confirmable:true,model:'local-rules'}
      }
      if(task.status!=='pending')return {text:'Only pending tasks can be edited through chat. Reopen the task first.',model:'local-rules'}
      const draft:TaskDraft={title:task.title,dueAt:task.dueAt,importance:task.importance,workloadHours:task.workloadHours}
      if(action.kind==='rename')draft.title=value.replace(/^["“']|["”']$/g,'').trim()
      if(action.kind==='importance')draft.importance=actionNumber(value.replace(/\/5$/,'').trim())
      if(action.kind==='workload'){const amount=durationValue(value);if(amount===null)return {text:'Please specify the estimated work in minutes or hours.',model:'local-rules'};draft.workloadHours=amount/60}
      if(action.kind==='reschedule'){const parts=parseDateParts(value,now);if(!parts.day||!parts.clock||parts.ambiguous)return {text:'Please give a clear date and exact time. Nothing was changed.',model:'local-rules'};draft.dueAt=new Date(parts.day+'T'+parts.clock).toISOString()}
      const ready=this.cognitive.previewEdit(task.id,draft,now)
      if(!ready.ok)return {text:ready.issues.map(i=>i.message).join(' '),model:'local-rules'}
      this.editReady=ready
      const analysis:ChatAnalysis={intent:'edit',title:draft.title,dueAt:draft.dueAt,importance:draft.importance,workloadHours:draft.workloadHours,remindMinutes:task.remindMinutes,priority:ready.preview.decision.priority,score:ready.preview.decision.score,conflicts:ready.preview.conflicts,reason:ready.preview.decision.explanation}
      return {text:'Here is the change to "'+task.title+'". Shall I save it?',analysis:[analysis],pending:true,confirmable:true,model:'local-rules'}
    }
    const ordinal=text.match(/(?:second|first|third|fourth|第五|第四|第三|第二|第一|第[1-8]|(?:number|task)\s*[1-8])/i)?.[0]
    if(ordinal){const index= /first|第一|1/i.test(ordinal)?0:/second|第二|2/i.test(ordinal)?1:/third|第三|3/i.test(ordinal)?2:/fourth|第四|4/i.test(ordinal)?3:/第五|5/.test(ordinal)?4:Number(ordinal.match(/\d/)?.[0])-1;this.selectedTask=this.lastQuery[index]??null}
    if(this.selectedTask && /(?:move|reschedule|change|提前|推迟|改到)/i.test(text) && /\b(?:it|that task|this task|(?:first|second|third|fourth) task|task [1-8])\b|它|那个|这个|刚才|^提前|^推迟|^改到/i.test(text)){
      const relative=text.match(/(?:earlier|later|提前|推迟)?\s*(\d+|one|two|three|一|两|二|三)\s*(hours?|minutes?|小时|分钟)\s*(?:earlier|later)?/i)
      let due:Date|undefined
      if(relative&&/earlier|later|提前|推迟/i.test(text)){const delta=numberValue(relative[1])*(/hour|小时/i.test(relative[2])?3600000:60000);due=new Date(Date.parse(this.selectedTask.dueAt)+(/earlier|提前/i.test(text)?-delta:delta))}
      else {const parts=parseDateParts(text,now);if(parts.day&&parts.clock&&!parts.ambiguous)due=new Date(parts.day+'T'+parts.clock)}
      if(due&&due>now){const task=this.cognitive.store.getTask(this.selectedTask.id);this.clearPending();const draft={title:task.title,dueAt:due.toISOString(),importance:task.importance,workloadHours:task.workloadHours};const ready=this.cognitive.previewEdit(task.id,draft,now);if(ready.ok){this.editReady=ready;return {text:'Here is the new deadline. Shall I save it?',analysis:[{intent:'edit',title:task.title,dueAt:draft.dueAt,priority:ready.preview.decision.priority,conflicts:ready.preview.conflicts,reason:ready.preview.decision.explanation}],pending:true,confirmable:true,model:'local-rules'}}}
      return {text:'Please provide a clear future deadline for the selected task.',model:'local-rules'}
    }
    if(this.selectedTask&&/(?:important|priority|why|重要|优先级|为什么)/i.test(text)&&/(?:task|it|that|second|first|third|任务|它|第)/i.test(text)){const task=this.cognitive.store.getTask(this.selectedTask.id);return {...this.reasons([task]),text:task.title+': '+(this.decisionOf(task)?.explanation??'No decision trace yet.'),analysis:[{intent:'query'}],model:'local-rules'}}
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
      return {text:'Here is the new deadline. Status and reminder stay as they are. Shall I save it?',analysis:[{intent:'edit',title:task.title,dueAt:draft.dueAt,importance:task.importance,workloadHours:task.workloadHours,remindMinutes:task.remindMinutes,priority:ready.preview.decision.priority,score:ready.preview.decision.score,reason:ready.preview.decision.explanation}],pending:true,confirmable:true,model:'local-rules'}
    }
    const focus=text.match(/^(?:start|begin)\s+(?:a\s+)?focus(?: mode| session)?(?:\s+for)?\s+(\d+)\s*(?:minutes?|mins?)[.! ]*$/i)??text.match(/^(?:请|帮我|我要|我想)*(?:开始)?[专專]注\s*(\d+)\s*分[钟鐘]?[.!。！ ]*$/u)
    if(focus || /^(?:(?:stop|end|cancel)\s+focus(?: mode| session)?|(?:结束|停止|取消)[专專]注)[.!。！ ]*$/i.test(text)) {
      const minutes=focus?Number(focus[1]):0
      if(minutes<0||minutes>180||focus&&minutes<1) return {text:'Choose a focus session between 1 and 180 minutes.',model:'local-rules'}
      this.cognitive.store.savePreferences({...this.cognitive.store.getPreferences(),focusUntil:minutes?new Date(now.getTime()+minutes*60_000).toISOString():null,focusSeconds:minutes&&minutes<=180?minutes*60:undefined,focusPausedSeconds:null},now)
      return {text:minutes?'Focus started for '+minutes+' minutes. Nonurgent reminders will wait.':'Focus ended. Eligible reminders can resume.',analysis:[{intent:'focus'}],changed:true,model:'local-rules'}
    }
    const complete=text.match(/^(?:mark |complete |finish )(?:task )?(.+?)(?: as (?:done|complete|completed))?[.!]?$/i)
    if(complete && !/\b(?:today|tomorrow|by|at)\b/i.test(text)) {
      const matches=this.cognitive.store.listTasks().filter(t=>t.status==='pending'&&t.title.toLowerCase()===complete[1].trim().toLowerCase())
      if(matches.length!==1) return {text:'I need the exact name of one pending task to mark it completed.',model:'local-rules'}
      this.clearPending();this.completion=matches[0]
      return {text:'Mark "'+matches[0].title+'" as done?',analysis:[{intent:'complete',title:matches[0].title}],pending:true,confirmable:true,model:'local-rules'}
    }
    const queryText=text.replace(/^(?:can|could|would|will) you (?:please )?/i,'')
    const educationalTask=/^(?:what (?:is|are) (?:a |an )?(?:task|schedule|reminder|deadline|calendar) (?:in|for)\b|what is an? (?:task|deadline|reminder)\s*[?!. ]*$)/i.test(queryText)
    const taskQuery=!educationalTask&&(/^what should i (?:do|start with|work on)(?: first| next| now)?[?!. ]*$/i.test(queryText)||/^(?:what(?:'s| is| are)?|show|list|tell me|do i have|which|how many|when|why)\b.*\b(?:tasks?|schedule|deadlines?|reminders?|priority|due|calendar)\b/i.test(queryText)||/^(?:任务|我的任务|查看任务|(?:我)?(?:今天|明天)?(?:有什么(?:任务|提醒|安排|事)|(?:应该|该|要)做(?:什么|哪些))|(?:我)?(?:今天|明天)?(?:应该|该|要)?先做(?:什么|哪个)|为什么(?:要)?先做(?:这个|它)|(?:我)?(?:今天|明天)?的?日程是什么|(?:帮我)?(?:看看|查看)(?:今天|明天)?的?(?:任务|日程|提醒)|(?:我)?有哪些(?:待办事项|任务|截止日期|提醒))/u.test(queryText))
    if(taskQuery) {
      const tasks=this.cognitive.store.listTasks().filter(t=>t.status==='pending')
      const today=/\btoday\b|今天/.test(text)
      const tomorrow=/\btomorrow\b|明天/.test(text);const next=new Date(now);next.setDate(next.getDate()+1)
      const filtered=today||tomorrow?tasks.filter(t=>dateKey(new Date(t.dueAt))===dateKey(today?now:next)):tasks
      const prefs=this.cognitive.store.getPreferences()
      // A question about priority puts the most urgent task first, also for “the first one” afterwards.
      const why=/\b(?:why|priority|prioritise|prioritize|what should i)\b|先做/i.test(text),scoreOf=(t:TaskRecord):number=>this.decisionOf(t)?.score??0
      const results=(why?[...filtered].sort((a,b)=>scoreOf(b)-scoreOf(a)):filtered).slice(0,8);this.lastQuery=results;this.selectedTask=results.length===1?results[0]:null
      if(why&&results.length){return {...this.reasons(results),text:results.map(t=>t.title+': '+(this.decisionOf(t)?.explanation??'No decision trace yet.')).join('\n'),analysis:[{intent:'query'}],model:'local-rules'}}
      const day=today?' due today':tomorrow?' due tomorrow':' open',more=filtered.length>results.length?' These are the next '+results.length+'.':''
      const summary=results.length?(filtered.length===1?'One task is':filtered.length+' tasks are')+day+'.'+more:today||tomorrow?'Nothing is'+day+'.':'You have no open tasks.'
      return {summary,tasks:results.map(({id,title,dueAt,priority})=>({id,title,dueAt,priority})),text:results.length?results.map(t=>t.title+' — '+dateLabel(t.dueAt)+' · '+(t.priority??'Unrated')+' · '+decideReminder(t,prefs,now).explanation).join('\n'):'You have no matching pending tasks.', analysis:[{intent:'query'}],model:'local-rules'}
    }
    // A request ending in a reminder instruction still has an explicit task intent.
    const trailing=text.match(/^(.+?)[,;]\s*(?:please |could you |can you )?remind me(?: about (?:it|that))?[.!? ]*$/i)
    if(trailing)text='Remind me to '+trailing[1].replace(/^(?:i have|i need to|i must|i.ve got)\s+/i,'')
    const zhTrailing=text.match(/^(.+?)[，,；;]\s*(?:请|麻烦)?提醒我[。！!？? ]*$/u)
    if(zhTrailing&&!/^(?:不要|不必|不用|别)/u.test(text))text='提醒我'+zhTrailing[1]
    const globalDay=text.match(/^(today|tomorrow|next\s+(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday))[, ]+((?:please\s+)?(?:i have|i need to|i must|remind me|add a task|schedule)\b[\s\S]*)/i)
    // A spoken reminder often places its date before an event clause:
    // "Remind me tomorrow, I have a party at 5pm." Treat it as one task,
    // not a reminder without a title plus a second unrelated command.
    const dateFirstReminder=text.match(/^(?:please\s+)?remind me\s+((?:today|tomorrow|tonight|next\s+(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday)))[,;]\s*(?:i have|i've got|i need to|i must)\s+(.+)$/i)
    const commands=dateFirstReminder?['Remind me to '+dateFirstReminder[2]+' '+dateFirstReminder[1]]:splitCommands(globalDay?globalDay[2]:text)
    const explicit=commands.every(c=>(EN_CREATE.test(c)||ZH_CREATE.test(c)) && !/^(?:i have|i've got)\b/i.test(c) || /^(?:i have|i've got)\b/i.test(c)&&/\b(?:due|deadline|appointment|meeting|task|report|assignment|exam|class)\b/i.test(c))
    // General learning desires and broad statements are not task commands without a schedule.
    const informalLearning=/^(?:(?:i (?:want|need|have) to)\s+(?:learn|understand|know|find out|improve)\b|i must admit\b|remember to be\b|我(?:需要|要)(?:了解|理解|知道|学习什么是))/iu.test(text)&&!parseDateParts(text,now).day&&!parseDateParts(text,now).clock
    if(explicit && !informalLearning && !/^(?:do not|don't|never|please don.t)/i.test(text)) {
      this.clearPending()
      if(commands.length>5) return {text:'Please send up to five tasks at a time.',model:'local-rules'}
      this.candidates=commands.map(c=>{const candidate=extractCandidate(c,now);if(globalDay&&!candidate.day)candidate.day=parseDateParts(globalDay[1],now).day;return candidate});this.clarificationSource=source
      return this.prepare(now,source)
    }
    // Broader explicit task requests get LOCAL structured title extraction. Clock/date and all writes remain deterministic.
    const broadTask=/^(?:please\s+)?(?:(?:can|could|would|will) you\s+(?:please\s+)?)?(?:put|write|jot|note|enter|record|log|make sure i remember|help me remember)\b.*(?:calendar|schedule|task|reminder|tomorrow|today|\d\s*(?:am|pm))/i.test(text)||/^(?:请|帮我|麻烦)?(?:把|将).*(?:加到|加入|放到|写入|记到).*(?:日程|日历|任务|提醒)/u.test(text)
    if(broadTask){
      this.clearPending();const structured=text.match(/\b(?:put|write|jot|note|enter|record|log)\s+(.+?)\s+(?:on|in|into|to)\s+(?:my|the)\s+(?:calendar|schedule|task list|reminders?)\b/i);let title:string|null=structured?.[1]??null;try{if(!title)title=await this.extractTitle?.(text)??null}catch{/* use clarification */}
      const candidate=extractCandidate(text,now);candidate.title=title&&text.toLowerCase().includes(title.toLowerCase())&&!/^(?:(?:can|could|would|will) you|please|put|write|jot|note|enter|record|log|help me remember|make sure i remember)\b/i.test(title)?extractCandidate(title,now).title:'';candidate.reminderOnly=true;candidate.remindMinutes=candidate.remindMinutes??-1;this.candidates=[candidate];this.clarificationSource=source;return this.prepare(now,source)
    }
    // Never pass an unparsed explicit reminder command to a conversational
    // model that might falsely promise it has scheduled a notification.
    if(/^(?:please\s+)?remind me\b/i.test(text) || /^(?:请|帮我|麻烦)?提醒我/.test(text)) {
      this.clearPending()
      return {text:'I have not saved a reminder yet. Please tell me the event, date and exact time, for example: Remind me to attend a party tomorrow at 5 PM.',model:'local-rules'}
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
    if(this.ready.length||this.completion||this.editReady) return {text:'A task is still waiting for your answer. Say yes or cancel first.',pending:true,confirmable:true,analysis:this.ready.map(x=>x.analysis),model:'local-rules'}
    if(greeting.test(text)&&(!cloudApproved||!this.cloud)) return {text:"Hi! I'm here. Ask about your schedule or say 'Remind me to study tomorrow at 5 PM.'",analysis:[{intent:'conversation'}],model:'local-rules'}
    let cloudNotice:string|undefined
    if(cloudApproved&&this.cloud&&publicTextEligible(text)){
      try {
        const result=await this.cloud(text,true,onDelta)
        if(result.proposal && /(?:fictional|example|demo|虚构|示例)/i.test(text)){
          const p=result.proposal as Partial<TaskDraft>
          const prepared=this.cognitive.preview({title:p.title,dueAt:p.dueAt,importance:p.importance,workloadHours:p.workloadHours},now)
          if(prepared.ok){this.clearPending();const d=prepared.preview.draft;const reminder=suggestReminder(d,this.cognitive.store.getPreferences(),now);const analysis:ChatAnalysis={intent:'create',title:d.title,dueAt:d.dueAt,importance:d.importance,workloadHours:d.workloadHours,remindMinutes:reminder.minutes,priority:prepared.preview.decision.priority,score:prepared.preview.decision.score,conflicts:prepared.preview.conflicts,reason:prepared.preview.decision.explanation};this.ready=[{prepared,minutes:reminder.minutes,analysis}];return {text:'Review this fictional task suggestion and confirm before saving.',analysis:[analysis],pending:true,confirmable:true,model:'gemini'}}
          return {text:'The example draft was incomplete or invalid. Nothing was saved.',model:'local-rules'}
        }
        if(result.proposal)return {text:'No task was changed. Use a private task command to prepare an action.',model:'local-rules'}
        return {text:result.text,analysis:[{intent:'conversation'}],model:'gemini'}
      }catch(error){cloudNotice=error instanceof Error?error.message:'Cloud unavailable.';if(error instanceof Error&&(error.name==='AbortError'||/cancelled/i.test(error.message)))return {text:'Cloud response cancelled.',model:'local-rules'}}
    }
    if(greeting.test(text)) return {text:'Hi! I am here. What would you like to talk about?',analysis:[{intent:'conversation'}],model:'local-rules',cloudNotice}
    this.history.push({role:'user',content:text})
    let answer='I can help with tasks, reminders and focus sessions. Try a clear instruction such as "Add a task to review notes tomorrow at 3 PM."'
    let model: ChatReply['model']='local-rules'
    if(this.model) try {answer=await this.model(this.history.slice(-8));model='local-llm'} catch {answer='My local conversation model is unavailable right now. I can still create, query and explain tasks using the offline cognitive engine.'}
    if(/\b(?:i(?:'ll| will) remind you|i(?:'ve| have) (?:saved|scheduled|created|updated|set|deleted)|(?:reminder|task) (?:has been|is now) (?:set|saved|created|scheduled))\b/i.test(answer)){answer='I have not changed any tasks or reminders. Tell me the task, date and time so I can prepare it for your confirmation.'}
    this.history.push({role:'assistant',content:answer});this.history=this.history.slice(-8)
    return {text:answer,analysis:[{intent:'conversation'}],model,cloudNotice}
  }
}