import test from 'node:test'
import assert from 'node:assert/strict'
import { CognitiveService } from '../../src/main/cognitive/store.ts'
import { ConversationService, extractCandidate } from '../../src/main/cognitive/conversation.ts'
import { DEFAULT_PREFERENCES, decideReminder, suggestReminder } from '../../src/main/cognitive/preferences.ts'
import { encodeWav } from '../../src/renderer/src/voice-capture.ts'

const now=new Date(2026,11,20,10)
const future=new Date(now.getTime()+26*3600000).toISOString()
const context = (): {cognitive: CognitiveService; chat: ConversationService} => {
  const cognitive=new CognitiveService(':memory:')
  return {cognitive,chat:new ConversationService(cognitive)}
}
test('text task preview requires confirmation, persists exact due time and trace',async()=>{
  const {cognitive,chat}=context()
  try{
    const a=await chat.turn('Add a task to study tomorrow at 5 PM, very important, remind me two hours before','text',now)
    assert.equal(a.pending,true);assert.equal(cognitive.store.listTasks().length,0)
    assert.equal(a.analysis?.[0].title,'study');assert.equal(a.analysis?.[0].importance,5);assert.equal(a.analysis?.[0].remindMinutes,120)
    const saved=await chat.turn('Confirm','text',now)
    assert.equal(saved.created?.length,1);const task=cognitive.store.listTasks()[0]
    assert.equal(task.remindMinutes,120);assert.equal(new Date(task.dueAt).getHours(),17)
    assert.equal(cognitive.store.listDecisionTraces(task.id).length,1)
  }finally{cognitive.close()}
})
test('explicit voice command prepares exact-time reminder; confirmed creation allows undo',async()=>{
  const {cognitive,chat}=context()
  try{
    const answer=await chat.turn('Remind me to finish my report tomorrow at 5 PM','voice',now)
    assert.equal(answer.confirmable,true);assert.equal(cognitive.store.listTasks().length,0)
    const saved=await chat.turn('Confirm','voice',now);assert.equal(saved.created?.length,1);assert.equal(cognitive.store.listTasks()[0].remindMinutes,-1)
    const undo=await chat.turn('Undo','text',now)
    assert.equal(undo.changed,true);assert.equal(cognitive.store.listTasks().length,0)
  }finally{cognitive.close()}
})
test('voice clarification is multi-turn and never guesses missing clock',async()=>{
  const {cognitive,chat}=context()
  try{
    const a=await chat.turn('Remind me to study tomorrow','voice',now)
    assert.equal(a.pending,true);assert.equal(cognitive.store.listTasks().length,0)
    assert.ok(a.analysis?.[0].missing?.length)
    const b=await chat.turn('5 PM','voice',now)
    assert.equal(b.confirmable,true);assert.equal(cognitive.store.listTasks().length,0);await chat.turn('Confirm','voice',now);assert.equal(new Date(cognitive.store.listTasks()[0].dueAt).getDate(),21)
  }finally{cognitive.close()}
})
test('confirm-first preference also applies to voice',async()=>{
  const {cognitive,chat}=context()
  try{
    cognitive.store.savePreferences({...DEFAULT_PREFERENCES,autoCreateVoice:false})
    const a=await chat.turn('Remind me to revise notes tomorrow at 3 PM','voice',now)
    assert.equal(a.pending,true);assert.equal(cognitive.store.listTasks().length,0)
    await chat.turn('Cancel','voice',now);assert.equal(cognitive.store.listTasks().length,0)
  }finally{cognitive.close()}
})
test('one explicit utterance prepares multiple distinct tasks for confirmation',async()=>{
  const {cognitive,chat}=context()
  try{
    const a=await chat.turn('Remind me to revise tomorrow at 5 PM; add a task to submit report Friday at 10 AM','voice',now)
    assert.equal(a.confirmable,true);assert.equal(cognitive.store.listTasks().length,0);const saved=await chat.turn('Confirm','voice',now);assert.equal(saved.created?.length,2);assert.equal(cognitive.store.listTasks().length,2)
  }finally{cognitive.close()}
})
test('repeated identical command cannot duplicate a task',async()=>{
  const {cognitive,chat}=context()
  try{
    await chat.turn('Remind me to study tomorrow at 5 PM','voice',now);await chat.turn('Confirm','voice',now)
    const a=await chat.turn('Remind me to study tomorrow at 5 PM','voice',now)
    assert.equal(a.created,undefined);assert.equal(cognitive.store.listTasks().length,1)
  }finally{cognitive.close()}
})
test('duplicate within a batch saves nothing',async()=>{
  const {cognitive,chat}=context()
  try{
    await chat.turn('Remind me to study tomorrow at 5 PM; remind me to study tomorrow at 5 PM','voice',now)
    assert.equal(cognitive.store.listTasks().length,0)
  }finally{cognitive.close()}
})
test('ambiguous time and incomplete relative phrase do not silently create',async()=>{
  const {cognitive,chat}=context()
  try{
    for(const text of ['Remind me to review tomorrow at 5','Remind me to shop after class','Remind me to submit on 01/02 at 5 PM','Remind me to revise yesterday at 8 AM']){
      const a=await chat.turn(text,'voice',now);assert.equal(a.pending,true,text);assert.equal(cognitive.store.listTasks().length,0);await chat.turn('Cancel','text',now)
    }
  }finally{cognitive.close()}
})
test('relative hours, weekdays, 24-hour time and importance are parsed',()=>{
  assert.equal(extractCandidate('Remind me to drink water in two hours',now).clock,'12:00')
  assert.equal(extractCandidate('Add a task to revise Friday 17:00',now).clock,'17:00')
  const a=extractCandidate('I have a Cognitive Computing report due tomorrow at 5 PM. It is really important. Remind me two hours before.',now)
  assert.equal(a.title,'Cognitive Computing report');assert.equal(a.importance,5);assert.equal(a.remindMinutes,120)
})
test('query reads genuine saved tasks and completion requires confirmation',async()=>{
  const {cognitive,chat}=context()
  try{
    await chat.turn('Remind me to review notes tomorrow at 3 PM','voice',now);await chat.turn('Confirm','voice',now)
    assert.match((await chat.turn('Show my tasks','text',now)).text,/review notes/i)
    await chat.turn('Complete review notes','text',now)
    assert.equal(cognitive.store.listTasks()[0].status,'pending')
    await chat.turn('Confirm','text',now);assert.equal(cognitive.store.listTasks()[0].status,'completed')
  }finally{cognitive.close()}
})
test('LLM cannot write tasks and failure degrades gracefully',async()=>{
  const cognitive=new CognitiveService(':memory:')
  try{
    const modelChat=new ConversationService(cognitive,async()=> 'A friendly reply.')
    const a=await modelChat.turn('How can I stay motivated?','text',now)
    assert.equal(a.model,'local-llm');assert.equal(cognitive.store.listTasks().length,0)
    const badChat=new ConversationService(cognitive,async()=>{throw new Error('offline')})
    assert.equal((await badChat.turn('How are you?','text',now)).model,'local-rules')
  }finally{cognitive.close()}
})
test('focus and quiet hours decisions defer low urgency and silence urgent tasks',()=>{
  const settings={...DEFAULT_PREFERENCES,focusUntil:new Date(now.getTime()+50*60000).toISOString()}
  const low={title:'Read notes',dueAt:future,remindMinutes:1800,status:'pending' as const,importance:1,workloadHours:1}
  assert.equal(decideReminder(low,settings,now).action,'defer')
  const high={...low,dueAt:new Date(now.getTime()+25*60000).toISOString(),remindMinutes:60,importance:5}
  assert.equal(decideReminder(high,settings,now).action,'silent')
  assert.equal(decideReminder(high,{...settings,quietHoursEnabled:true,quietHoursStart:'00:00',quietHoursEnd:'23:59'},now).action,'defer')
  assert.equal(decideReminder(low,{...settings,contextualReminders:false},now).action,'notify')
})
test('exact time fires only at the selected time and suggested lead is bounded',()=>{
  const dueAt=new Date(now.getTime()+60000).toISOString()
  const task={title:'Review notes',dueAt,remindMinutes:-1,status:'pending' as const,importance:4,workloadHours:3}
  assert.equal(decideReminder(task,DEFAULT_PREFERENCES,now).action,'wait')
  assert.equal(decideReminder(task,DEFAULT_PREFERENCES,new Date(dueAt)).action,'notify')
  assert.ok(suggestReminder(task,DEFAULT_PREFERENCES,now).minutes<=1)
})
test('focus commands update persistent context',async()=>{
  const {cognitive,chat}=context()
  try{
    await chat.turn('Start focus for 25 minutes','text',now)
    assert.equal(Date.parse(cognitive.store.getPreferences().focusUntil!),now.getTime()+25*60000)
    await chat.turn('End focus','text',now)
    assert.equal(cognitive.store.getPreferences().focusUntil,null)
  }finally{cognitive.close()}
})
test('recording encoder creates valid mono PCM WAV at 16 kHz',()=>{
  const samples=new Float32Array(48000);samples[0]=0.5
  const bytes=encodeWav([samples],48000);const b=Buffer.from(bytes)
  assert.equal(b.toString('ascii',0,4),'RIFF');assert.equal(b.readUInt32LE(24),16000)
  assert.equal(b.readUInt16LE(22),1);assert.equal(b.readUInt32LE(40),32000)
})

test('rescheduling via conversation requires confirmation and preserves the task identity',async()=>{
  const {cognitive,chat}=context()
  try{
    await chat.turn('Remind me to review notes tomorrow at 3 PM','voice',now);await chat.turn('Confirm','voice',now)
    const before=cognitive.store.listTasks()[0]
    const reply=await chat.turn('Reschedule review notes to Friday at 4 PM','voice',now)
    assert.equal(reply.pending,true);assert.equal(cognitive.store.getTask(before.id).dueAt,before.dueAt)
    await chat.turn('Confirm','voice',now)
    const after=cognitive.store.getTask(before.id)
    assert.equal(new Date(after.dueAt).getHours(),16);assert.equal(after.remindMinutes,before.remindMinutes)
    assert.equal(cognitive.store.listDecisionTraces(after.id).length,2)
  }finally{cognitive.close()}
})
test('context delivery receipt and rule evidence are stored once',()=>{
  const {cognitive}=context()
  try{
    const prepared=cognitive.preview({title:'Context evidence',dueAt:future,importance:4,workloadHours:4},now)
    assert.equal(prepared.ok,true);if(!prepared.ok)return
    const task=cognitive.confirm(prepared.previewId,now,-1), due=new Date(future)
    const result=decideReminder(task,cognitive.store.getPreferences(),due)
    cognitive.store.markReminded(task.id,due,result);cognitive.store.markReminded(task.id,due,result)
    const trace=cognitive.store.getReminderContext(task.id,due)
    assert.equal(trace.delivered.length,1);assert.equal(trace.delivered[0].context.rule,'CTX-08')
  }finally{cognitive.close()}
})
test('basic Mandarin explicit task with a clear clock is parsed',async()=>{
  const {cognitive,chat}=context()
  try{
    const reply=await chat.turn('提醒我明天下午五点完成课程报告','voice',now)
    assert.equal(reply.confirmable,true);assert.equal(cognitive.store.listTasks().length,0);await chat.turn('Confirm','voice',now)
    assert.equal(new Date(cognitive.store.listTasks()[0].dueAt).getHours(),17)
    assert.equal(cognitive.store.listTasks()[0].title,'完成课程报告')
  }finally{cognitive.close()}
})
test('everyday Mandarin: the time first, plain questions about the day, short answers and focus',async()=>{
  const {cognitive,chat}=context()
  try{
    const a=await chat.turn('明天下午三点提醒我写报告','text',now);assert.equal(a.confirmable,true);assert.equal(a.analysis?.[0].title,'写报告');assert.equal(new Date(a.analysis![0].dueAt!).getHours(),15)
    await chat.turn('好','text',now);assert.equal(cognitive.store.listTasks().length,1)
    assert.deepEqual((await chat.turn('我明天有什么安排','text',now)).tasks?.map(t=>t.title),['写报告'])
    for(const text of ['为什么先做这个','我应该先做什么','今天先做什么'])assert.match((await chat.turn(text,'text',now)).summary??'',text.includes('今天')?/^Nothing is due today/:/^写报告/,text)
    assert.equal((await chat.turn('明天要做什么','text',now)).tasks?.length,1)
    assert.equal((await chat.turn('明天晚上八点提醒我洗衣服','text',now)).confirmable,true);await chat.turn('不要','text',now);assert.equal(cognitive.store.listTasks().length,1)
    // The same short words are only talk while nothing waits for an answer.
    for(const text of ['好','对','不要','算了'])assert.doesNotMatch((await chat.turn(text,'text',now)).text,/^(?:Cancelled|There is no prepared)/,text)
    // What stands before 提醒我 has to be a time. A story about a reminder is no command.
    assert.notEqual((await chat.turn('他昨天提醒我写报告','text',now)).analysis?.[0]?.intent,'create')
    await chat.turn('开始专注25分钟','text',now);assert.ok(cognitive.store.getPreferences().focusUntil);await chat.turn('结束专注','text',now);assert.equal(cognitive.store.getPreferences().focusUntil,null)
  }finally{cognitive.close()}
})
test('casual conversation is not misclassified as task creation',async()=>{
  const {cognitive,chat}=context()
  try{
    await chat.turn('I have a question about studying','voice',now)
    assert.equal(cognitive.store.listTasks().length,0)
  }finally{cognitive.close()}
})
test('opt-in clear voice commands auto-create; missing information still asks',async()=>{
 const {cognitive,chat}=context()
 try{
  cognitive.store.savePreferences({...DEFAULT_PREFERENCES,autoCreateVoice:true})
  const clear=await chat.turn('Remind me to finish my report tomorrow at 5 PM','voice',now)
  assert.equal(clear.created?.length,1);assert.equal(clear.undoAvailable,true)
  await chat.turn('Undo','text',now);assert.equal(cognitive.store.listTasks().length,0)
  const missing=await chat.turn('Remind me to study tomorrow','voice',now)
  assert.equal(missing.pending,true);assert.equal(cognitive.store.listTasks().length,0)
 }finally{cognitive.close()}
})
test('the words on the buttons work when you type or say them, and the question matches the buttons',async()=>{
  const {cognitive,chat}=context()
  try{
    const asked=await chat.turn('Remind me to study tomorrow at 5 PM','text',now)
    assert.match(asked.text,/Shall I save it\?$/);assert.doesNotMatch(asked.text,/Confirm/)
    const left=await chat.turn('Not now','text',now)
    assert.ok(!left.pending);assert.equal(cognitive.store.listTasks().length,0)
    await chat.turn('Remind me to study tomorrow at 5 PM','voice',now)
    assert.equal((await chat.turn('Save task','voice',now)).created?.length,1)
    const change=await chat.turn('Set reminder for study to 30 minutes before','text',now)
    assert.equal(change.confirmable,true);assert.doesNotMatch(change.text,/Confirm/)
    await chat.turn('Save change','text',now);assert.equal(cognitive.store.listTasks()[0].remindMinutes,30)
  }finally{cognitive.close()}
})
