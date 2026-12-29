import test from 'node:test'
import assert from 'node:assert/strict'
import { DEFAULT_AI_SETTINGS } from '../../src/shared/ai-types.ts'
import { cloudAllowed, privateContent, validateAISettings } from '../../src/main/cognitive/ai-policy.ts'
import { GeminiProvider } from '../../src/main/cognitive/gemini.ts'
import { CognitiveService } from '../../src/main/cognitive/store.ts'
import { ConversationService } from '../../src/main/cognitive/conversation.ts'
const now=new Date(2026,11,20,10)
test('offline and missing approval always block cloud',()=>{
  assert.equal(cloudAllowed({...DEFAULT_AI_SETTINGS,mode:'offline'},true,'Explain gravity'),false)
  assert.equal(cloudAllowed(DEFAULT_AI_SETTINGS,false,'Explain gravity'),false)
  assert.equal(cloudAllowed(DEFAULT_AI_SETTINGS,true,'Explain gravity'),true)
})
test('local privacy guard blocks email, secrets, schedule and Mandarin requests',()=>{
  for(const data of ['My email is fake@example.test','My schedule tomorrow','Reminder: password abc','AQ.fake-fake-key','帮我创建一个任务','我的日程','提醒我明天下午五点'])assert.equal(privateContent(data),true,data)
})
test('invalid AI configuration fails closed',()=>{
  assert.throws(()=>validateAISettings({mode:'surprise'}));assert.throws(()=>validateAISettings({dailyLimit:0}));assert.throws(()=>validateAISettings({voice:'arbitrary'}))
})
test('Gemini transport sends key header, no URL key and picks public response',async()=>{
  let sent:RequestInit|undefined
  const fake:typeof fetch=async(url,init)=>{assert.match(String(url),/generativelanguage.googleapis.com\/v1beta\/models\/gemini-3.5-flash-lite:generateContent/);assert.ok(!String(url).includes('fake-test-key'));sent=init;return new Response(JSON.stringify({candidates:[{content:{parts:[{text:'Gravity is attraction.'}]}}],usageMetadata:{promptTokenCount:30,candidatesTokenCount:8}}))}
  const answer=await new GeminiProvider(fake).chat('fake-test-key',DEFAULT_AI_SETTINGS,[{role:'user',content:'Explain gravity'}])
  assert.equal(answer.text,'Gravity is attraction.');assert.equal(answer.usage.inputTokens,30)
  assert.equal(new Headers(sent?.headers).get('x-goog-api-key'),'fake-test-key');assert.match(String(sent?.body),/Explain gravity/)
})
test('quota and denied errors contain no key or raw body',async()=>{
  for(const code of [401,403,404,429,503]){
    const fake:typeof fetch=async()=>new Response('secret-key should never be exposed',{status:code})
    await assert.rejects(new GeminiProvider(fake).chat('fake-test-key',DEFAULT_AI_SETTINGS,[{role:'user',content:'Hello world'}]),e=>e instanceof Error&&!e.message.includes('secret-key')&&!e.message.includes('fake-test-key'))
  }
})
test('TTS requests non-persistent interaction and decodes audio',async()=>{
  const fake:typeof fetch=async(url,init)=>{assert.match(String(url),/\/v1beta\/interactions$/);const body=JSON.parse(String(init?.body));assert.equal(body.store,false);assert.equal(body.model,'gemini-3.8-flash-lite-tts');return new Response(JSON.stringify({steps:[{type:'model_output',content:[{type:'audio',data:Buffer.alloc(200).toString('base64')}]}]}))}
  const result=await new GeminiProvider(fake).speech('fake-test-key',DEFAULT_AI_SETTINGS,'Hello there!')
  assert.equal(Buffer.from(result.wav).toString('ascii',0,4),'RIFF')
})
test('private task commands use local rules even if cloud selected',async()=>{
  const cog=new CognitiveService(':memory:');let calls=0
  try{const chat=new ConversationService(cog,undefined,async()=>{calls++;return {text:'cloud'}})
    const reply=await chat.turn('Remind me to study tomorrow at 5 PM','voice',now,true)
    assert.equal(reply.confirmable,true);assert.equal(cog.store.listTasks().length,0);assert.equal(calls,0)
    await chat.turn('Confirm','voice',now);assert.equal(cog.store.listTasks().length,1)
  }finally{cog.close()}
})
test('cloud reply uses actual source and does not expose past private local history',async()=>{
  const cog=new CognitiveService(':memory:');const sent:string[]=[]
  try{const chat=new ConversationService(cog,async()=> 'local private reply',async text=>{sent.push(text);return {text:'The sky scatters blue light.'}})
    await chat.turn('My personal confidential phrase','text',now,false)
    const reply=await chat.turn('Why is the sky blue?','text',now,true);assert.equal(reply.model,'gemini');assert.deepEqual(sent,['Why is the sky blue?']);assert.equal(cog.store.listTasks().length,0)
  }finally{cog.close()}
})
test('function call draft requires explicit confirmation and fictional request',async()=>{
  const cog=new CognitiveService(':memory:');try{
    const proposal={title:'Fictional example',dueAt:new Date(now.getTime()+86400000).toISOString(),importance:3,workloadHours:2}
    const chat=new ConversationService(cog,undefined,async()=>({text:'draft',proposal}))
    const denied=await chat.turn('Explain clouds','text',now,true);assert.equal(denied.pending,undefined);assert.equal(cog.store.listTasks().length,0)
    const response=await chat.turn('Give a fictional example task','text',now,true);assert.equal(response.confirmable,true);assert.equal(cog.store.listTasks().length,0)
    await chat.turn('Confirm','text',now);assert.equal(cog.store.listTasks().length,1)
  }finally{cog.close()}
})
test('cloud failure visibly falls back to local model',async()=>{
  const cog=new CognitiveService(':memory:');try{
    const chat=new ConversationService(cog,async()=> 'local answer',async()=>{throw new Error('quota limit')})
    const response=await chat.turn('Explain gravity','text',now,true);assert.equal(response.model,'local-llm');assert.equal(response.cloudNotice,'quota limit')
  }finally{cog.close()}
})
test('local contextual task reference preserves original and requires confirm',async()=>{
  const cog=new CognitiveService(':memory:');try{
    const chat=new ConversationService(cog)
    await chat.turn('Remind me to review notes tomorrow at 3 PM','text',now);await chat.turn('Confirm','text',now)
    await chat.turn('Show my tasks','text',now)
    const reply=await chat.turn('Move it two hours earlier','text',now)
    assert.equal(reply.confirmable,true);assert.equal(new Date(cog.store.listTasks()[0].dueAt).getHours(),15)
    await chat.turn('Confirm','text',now);assert.equal(new Date(cog.store.listTasks()[0].dueAt).getHours(),13)
  }finally{cog.close()}
})

test('approved greetings reach Gemini; unapproved greetings remain local',async()=>{
  const cog=new CognitiveService(':memory:');const sent:string[]=[]
  try{
    const chat=new ConversationService(cog,undefined,async text=>{sent.push(text);return {text:'Hi from Gemini!'}})
    const privateReply=await chat.turn('Hello.','voice',now,false)
    assert.equal(privateReply.model,'local-rules');assert.deepEqual(sent,[])
    const reply=await chat.turn('Hello.','voice',now,true)
    assert.equal(reply.model,'gemini');assert.equal(reply.text,'Hi from Gemini!');assert.deepEqual(sent,['Hello.'])
  }finally{cog.close()}
})

test('date-first spoken party reminder prepares one local draft and only saves when confirmed',async()=>{
  const cog=new CognitiveService(':memory:');let modelCalls=0
  try{
    const chat=new ConversationService(cog,async()=>{modelCalls++;return "Sure, I'll remind you."},async()=>{modelCalls++;return {text:'cloud'}})
    const response=await chat.turn('Remind me tomorrow, I have a party at 5pm.','voice',now,true)
    assert.equal(response.confirmable,true)
    assert.equal(response.model,'local-rules')
    assert.equal(response.analysis?.length,1)
    assert.match(response.analysis?.[0]?.title??'',/party/i)
    assert.equal(new Date(response.analysis?.[0]?.dueAt??'').getHours(),17)
    assert.equal(cog.store.listTasks().length,0)
    assert.equal(modelCalls,0)
    const saved=await chat.turn('Confirm','voice',now)
    assert.equal(saved.changed,true)
    assert.equal(cog.store.listTasks().length,1)
    assert.match(cog.store.listTasks()[0].title,/party/i)
    assert.equal(cog.store.listTasks()[0].remindMinutes,-1)
  }finally{cog.close()}
})
test('an unparsed reminder must never be handed to a model that promises a nonexistent notification',async()=>{
  const cog=new CognitiveService(':memory:');let calls=0
  try{
    const chat=new ConversationService(cog,async()=>{calls++;return "I'll remind you."})
    const reply=await chat.turn('Remind me tomorrow, I have a party someday.','voice',now,false)
    assert.equal(calls,0);assert.equal(reply.model,'local-rules');assert.equal(cog.store.listTasks().length,0)
  }finally{cog.close()}
})

test('SSE response is emitted incrementally and resolves final text',async()=>{
 const seen:string[]=[]
 const fake:typeof fetch=async(url,init)=>{
   assert.match(String(url),/streamGenerateContent\?alt=sse/);assert.equal(new Headers(init?.headers).get('x-goog-api-key'),'fake-key')
   const parts=['data: '+JSON.stringify({candidates:[{content:{parts:[{text:'Hello '}]}}]})+'\n\n','data: '+JSON.stringify({candidates:[{content:{parts:[{text:'there!'}]}}],usageMetadata:{promptTokenCount:10,candidatesTokenCount:3}})+'\n\n']
   const enc=new TextEncoder()
   return new Response(new ReadableStream({start(c){const all=enc.encode(parts.join(''));c.enqueue(all.slice(0,23));c.enqueue(all.slice(23));c.close()}}))
 }
 const out=await new GeminiProvider(fake).chat('fake-key',DEFAULT_AI_SETTINGS,[{role:'user',content:'Hello'}],undefined,t=>seen.push(t))
 assert.equal(out.text,'Hello there!');assert.deepEqual(seen,['Hello ','Hello there!']);assert.equal(out.usage.outputTokens,3)
})
test('voice style and local voice are independent configuration',async()=>{
 const configured=validateAISettings({...DEFAULT_AI_SETTINGS,voice:'Aoede',voiceStyle:'playful',localVoice:2,speed:1.2})
 assert.equal(configured.localVoice,2);assert.throws(()=>validateAISettings({...configured,localVoice:999}))
 const fake:typeof fetch=async(_url,init)=>{const b=JSON.parse(String(init?.body));assert.equal(b.generation_config.speech_config[0].voice,'Aoede');assert.match(b.input[0].content[0].annotations[0].style,/playful/);return new Response(JSON.stringify({output_audio:{data:Buffer.alloc(200).toString('base64')}}))}
 const result=await new GeminiProvider(fake).speech('fake-key',configured,'Public fictional sample')
 assert.equal(Buffer.from(result.wav).toString('ascii',0,4),'RIFF')
})
test('ordinary private event statement is not sent to the cloud',async()=>{
 assert.equal(privateContent("I have a party tomorrow at 5 PM"),true)
 const cog=new CognitiveService(':memory:');let cloud=0
 try{const chat=new ConversationService(cog,async()=> 'Okay, how can I help?',async()=>{cloud++;return {text:'cloud'}})
  await chat.turn("I have a party tomorrow at 5 PM",'text',now,true);assert.equal(cloud,0);assert.equal(cog.store.listTasks().length,0)
 }finally{cog.close()}
})
test('polite and mixed-language task phrase stays local and exact',async()=>{
 const cog=new CognitiveService(':memory:')
 try{const chat=new ConversationService(cog)
  const reply=await chat.turn('Can you please remind me to review notes 明天 at 5 PM?','voice',now)
  assert.equal(reply.confirmable,true);assert.equal(new Date(reply.analysis![0].dueAt!).getHours(),17)
  assert.equal(new Date(reply.analysis![0].dueAt!).getDate(),21);assert.equal(cog.store.listTasks().length,0)
 }finally{cog.close()}
})
test('potential deadline overlap is visible and draft still requires confirmation',async()=>{
 const cog=new CognitiveService(':memory:')
 try{const chat=new ConversationService(cog)
  await chat.turn('Remind me to study tomorrow at 5 PM','text',now);await chat.turn('Confirm','text',now)
  const response=await chat.turn('Remind me to attend a fictional party tomorrow at 5 PM','voice',now)
  assert.equal(response.confirmable,true);assert.equal(response.analysis?.[0].conflicts?.[0].kind,'same-deadline');assert.equal(cog.store.listTasks().length,1)
  await chat.turn('Cancel','text',now);assert.equal(cog.store.listTasks().length,1)
 }finally{cog.close()}
})
test('explicit memory commands never use cloud or local conversation model',async()=>{
 const cog=new CognitiveService(':memory:');const memory:string[]=[];let calls=0
 try{const chat=new ConversationService(cog,async()=>{calls++;return 'no'},async()=>{calls++;return {text:'no'}},{remember:t=>memory.push(t),list:()=>memory,forget:t=>{const i=memory.indexOf(t);if(i<0)return false;memory.splice(i,1);return true}})
  const saved=await chat.turn('Remember that I prefer short study sessions.','text',now,true)
  assert.equal(saved.model,'local-rules');assert.deepEqual(memory,['I prefer short study sessions.'])
  assert.match((await chat.turn('What do you remember about me?','text',now,true)).text,/short study/)
  await chat.turn('Forget that I prefer short study sessions.','text',now,true);assert.equal(memory.length,0);assert.equal(calls,0)
 }finally{cog.close()}
})
test('confirmed single task becomes contextual reference',async()=>{
 const cog=new CognitiveService(':memory:')
 try{const chat=new ConversationService(cog)
  await chat.turn('Remind me to review notes tomorrow at 5 PM','text',now);await chat.turn('Confirm','text',now)
  const edit=await chat.turn('Move it two hours earlier','text',now);assert.equal(edit.confirmable,true)
  assert.equal(new Date(cog.store.listTasks()[0].dueAt).getHours(),17);await chat.turn('Confirm','text',now);assert.equal(new Date(cog.store.listTasks()[0].dueAt).getHours(),15)
 }finally{cog.close()}
})

test('broad explicit calendar request gets an exact title without calling cloud',async()=>{
 const cog=new CognitiveService(':memory:');let cloud=0
 try{const chat=new ConversationService(cog,undefined,async()=>{cloud++;return {text:'no'}},undefined,async()=>{throw new Error('unneeded')})
  const result=await chat.turn('Could you put review lecture notes on my calendar tomorrow at 5 PM?','text',now,true)
  assert.equal(result.confirmable,true);assert.equal(result.analysis?.[0].title,'review lecture notes');assert.equal(new Date(result.analysis![0].dueAt!).getHours(),17);assert.equal(cloud,0);assert.equal(cog.store.listTasks().length,0)
 }finally{cog.close()}
})
test('semantic title fallback validates evidence and requires confirmation',async()=>{
 const cog=new CognitiveService(':memory:');let calls=0
 try{const chat=new ConversationService(cog,undefined,undefined,undefined,async()=>{calls++;return 'review lecture notes'})
  const result=await chat.turn('Help me remember review lecture notes tomorrow at 5 PM','text',now,true)
  assert.equal(result.confirmable,true);assert.equal(calls,1);assert.equal(result.analysis?.[0].title,'review lecture notes');assert.equal(cog.store.listTasks().length,0)
  const other=new ConversationService(cog,undefined,undefined,undefined,async()=> 'invented title')
  const rejected=await other.turn('Help me remember review notes tomorrow at 5 PM','text',now,true)
  assert.equal(rejected.confirmable,undefined);assert.ok(rejected.analysis?.[0].missing?.includes('task name'));assert.equal(cog.store.listTasks().length,0)
 }finally{cog.close()}
})
test('trailing reminder command preserves title and date',async()=>{
 const cog=new CognitiveService(':memory:')
 try{const result=await new ConversationService(cog).turn('I have a party tomorrow at 5 PM, remind me','voice',now)
  assert.equal(result.confirmable,true);assert.equal(result.analysis?.[0].title,'party');assert.equal(new Date(result.analysis![0].dueAt!).getHours(),17);assert.equal(cog.store.listTasks().length,0)
 }finally{cog.close()}
})
test('memory retention is opt-in and validates explicit allowed periods',()=>{
 assert.equal(DEFAULT_AI_SETTINGS.memoryRetentionDays,0)
 assert.equal(validateAISettings({...DEFAULT_AI_SETTINGS,memoryRetentionDays:30}).memoryRetentionDays,30)
 assert.equal(validateAISettings({...DEFAULT_AI_SETTINGS,memoryRetentionDays:90}).memoryRetentionDays,90)
 assert.throws(()=>validateAISettings({...DEFAULT_AI_SETTINGS,memoryRetentionDays:1}))
})

test('Live interruption protocol honors server signal and closes without reconnect',async()=>{
 const {LiveSession}=await import('../../src/main/cognitive/gemini-live.ts')
 const events:string[]=[];const Native=globalThis.WebSocket
 class FakeSocket extends EventTarget {
   static OPEN=1;readyState=1;bufferedAmount=0;sent:string[]=[]
   constructor(_url:string){super();queueMicrotask(()=>this.dispatchEvent(new Event('open')))}
   send(raw:string){this.sent.push(raw);const value=JSON.parse(raw);if(value.setup){assert.equal(value.setup.realtimeInputConfig.activityHandling,'START_OF_ACTIVITY_INTERRUPTS');queueMicrotask(()=>this.dispatchEvent(new MessageEvent('message',{data:'{"setupComplete":{}}'})))}}
   close(){this.readyState=3;this.dispatchEvent(new Event('close'))}
   server(value:unknown){this.dispatchEvent(new MessageEvent('message',{data:JSON.stringify(value)}))}
 }
 let socket:FakeSocket|undefined
 globalThis.WebSocket=class extends FakeSocket {constructor(url:string){super(url);socket=this}} as unknown as typeof WebSocket
 try{const live=new LiveSession('not-a-real-key',DEFAULT_AI_SETTINGS,e=>events.push(e.type));await live.connect();socket!.server({serverContent:{modelTurn:{parts:[{inlineData:{mimeType:'audio/pcm;rate=24000',data:'AAAAAA=='}}]}}});socket!.server({serverContent:{interrupted:true}});assert.deepEqual(events,['ready','audio','interrupted']);live.close();assert.equal(events.at(-1),'closed');assert.equal(socket!.readyState,3)
 }finally{globalThis.WebSocket=Native}
})

test('unified Live timeline merges chunks per turn without erasing text chat',async()=>{
 const {routeLiveTranscript}=await import('../../src/renderer/src/live-transcript.ts')
 let messages:any[]=[{id:1,who:'lumi',text:'Existing typed greeting'}],cursor={};let id=2
 const process=(event:Parameters<typeof routeLiveTranscript>[1])=>{const change=routeLiveTranscript(cursor,event,()=>id++);cursor=change.cursor;messages=change.update(messages)}
 process({type:'ready'})
 process({type:'transcript',role:'user',text:'How are'})
 process({type:'transcript',role:'assistant',text:'I am'})
 process({type:'transcript',role:'user',text:' you?'})
 process({type:'transcript',role:'assistant',text:' great!'})
 process({type:'turn-complete'})
 process({type:'transcript',role:'user',text:'Another question'})
 process({type:'transcript',role:'assistant',text:'Another reply'})
 process({type:'interrupted'})
 process({type:'transcript',role:'user',text:'Stop, please'})
 process({type:'closed'})
 assert.deepEqual(messages.map(m=>m.text),['Existing typed greeting','How are you?','I am great!','Another question','Another reply','Stop, please'])
 assert.equal(messages[4].liveInterrupted,true);assert.deepEqual(messages.slice(1).map(m=>m.model),Array(5).fill('gemini-live'));assert.deepEqual(cursor,{})
})
test('late Live user transcription is placed before the existing assistant bubble',async()=>{
 const {routeLiveTranscript}=await import('../../src/renderer/src/live-transcript.ts')
 const first=routeLiveTranscript({}, {type:'transcript',role:'assistant',text:'Hi!'},()=>1)
 const second=routeLiveTranscript(first.cursor,{type:'transcript',role:'user',text:'Hello'},()=>2)
 assert.deepEqual(second.update(first.update([])).map(m=>m.who),['user','lumi'])
})

test('smart routing is positive, bilingual and conservative about ambiguous personal text',async()=>{
 const {publicTextEligible}=await import('../../src/shared/chat-routing.ts')
 for(const text of ['Hello.','How are you?','Explain gravity','Why is the sky blue?','Can you please explain machine learning?','Give a fictional example task','Can you help me to study something or what?','什么是机器学习？','请帮我解释模糊逻辑','讲个笑话'])assert.equal(publicTextEligible(text),true,text)
 for(const text of ['Remind me to study tomorrow at 5 PM','My name is Alex','Explain my personal schedule','How can I deal with my friend?','Explain why I missed class','This is my private diary','Move it two hours earlier','What does it mean?','John at 5pm','Not sure','提醒我明天下午五点开会','为什么我的朋友这样','帮我解释刚才的内容','为什么先做这个','今天真的很累'])assert.equal(publicTextEligible(text),false,text)
})
test('smart-approved conversations keep uncertain and personal text off cloud',async()=>{
 const cog=new CognitiveService(':memory:');let sent:string[]=[]
 try{const chat=new ConversationService(cog,async()=> 'Local response',async text=>{sent.push(text);return {text:'General answer'}})
  await chat.turn('What does it mean?','text',now,true)
  await chat.turn('Explain why I missed class','text',now,true)
  await chat.turn('Explain gravity','text',now,true)
  await chat.turn('提醒我明天下午五点开会','text',now,true)
  assert.deepEqual(sent,['Explain gravity']);assert.equal(cog.store.listTasks().length,0)
 }finally{cog.close()}
})

// The shipped Kokoro v1.0 voice metadata assigns Mandarin IDs 45–47.
test('local TTS selects language-appropriate speakers while preserving voice choice',async()=>{
 const {resolveKokoroSpeakerId}=await import('../../src/main/cognitive/local-models.ts')
 assert.equal(resolveKokoroSpeakerId('Good morning! How can I help?',1),1)
 assert.equal(resolveKokoroSpeakerId('你好，今天我们一起学习吧！',1),45)
 assert.equal(resolveKokoroSpeakerId('明天下午五点完成 report',2),46)
 assert.equal(resolveKokoroSpeakerId('今晚继续学习',3),47)
 assert.equal(resolveKokoroSpeakerId('The term 中文 is two Chinese characters.',3),3)
 assert.equal(resolveKokoroSpeakerId('你好',99),45)
})

test('traditional Mandarin intent and postposed voice reminders remain private and preserve task titles',async()=>{
 const cog=new CognitiveService(':memory:');let sent=0
 const chat=new ConversationService(cog,undefined,async()=>{sent++;return {text:'cloud'}})
 try{
  const a=await chat.turn('幫我安排明天早上8點買早餐。','voice',now,true);assert.equal(a.confirmable,true);assert.equal(a.analysis?.[0].title,'買早餐');assert.equal(new Date(a.analysis![0].dueAt!).getHours(),8)
  await chat.turn('Cancel','text',now);const b=await chat.turn('明天下午4點練習吉他,提醒我~','voice',now,true);assert.equal(b.confirmable,true);assert.equal(b.analysis?.[0].title,'練習吉他')
  await chat.turn('Cancel','text',now);const c=await chat.turn('帮我安排明天下午三点整理书桌','voice',now,true);assert.equal(c.confirmable,true);assert.equal(c.analysis?.[0].title,'整理书桌')
  await chat.turn('Cancel','text',now);assert.equal((await chat.turn('明天有什麼任務？','text',now,true)).analysis?.[0].intent,'query');assert.equal(cog.store.listTasks().length,0);assert.equal(sent,0)
 }finally{cog.close()}
})
test('traditional private vocabulary stays out of cloud even in a public-looking request',()=>{
 for(const text of ['Explain 我的電話','請查看記憶','幫我安排明天下午三點開會','Explain 我的報告'])assert.equal(privateContent(text),true,text)
})
