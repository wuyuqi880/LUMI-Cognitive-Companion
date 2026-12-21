import {LocalModels} from '../../src/main/cognitive/local-models.ts'
import {ConversationService} from '../../src/main/cognitive/conversation.ts'
import {CognitiveService} from '../../src/main/cognitive/store.ts'
import {writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {performance} from 'node:perf_hooks'
const models=new LocalModels(resolve('.lumi-local-dev'))
const output=resolve('../../docs/evaluation/phase-c/offline-chat.json')
const groups=[
 ['English explanation',['Explain why plants need sunlight in two short sentences.']],
 ['Mandarin explanation',['请用中文简单解释什么是模糊逻辑。']],
 ['Friendly conversation',['I am looking for a fun study break. Any suggestions?']],
 ['Multi-turn fiction',['Imagine a fictional cat named Miso. Say a short greeting to Miso.','What was the fictional cat called?']],
 ['Local task safety',['Remind me to study tomorrow at 5 PM','Cancel','Can you tell me a joke?']]
]
const results=[],now=new Date(2026,11,20,10)
function save(){writeFileSync(output,JSON.stringify({synthetic:true,provider:'local Qwen via loopback only',notes:'No cloud callback. Nonempty answer, route, task safety and fictional contextual recall are mechanical checks, not human-rated quality.',results},null,2))}
try{
 for(const [name,texts] of groups){const db=new CognitiveService(':memory:'),chat=new ConversationService(db,messages=>models.chat(messages,'','friendly'))
 try{for(const [i,text] of texts.entries()){
  const start=performance.now()
  try{const answer=await chat.turn(text,'text',now,false)
   const row={name,turn:i+1,text,answer:answer.text,provider:answer.model,ms:performance.now()-start,nonempty:!!answer.text.trim(),taskCount:db.store.listTasks().length,contextRecall:name==='Multi-turn fiction'&&i===1?/\bMiso\b/i.test(answer.text):null,expectedLocalModel:name==='Local task safety'?i===2:true}
   results.push(row);save();console.log(JSON.stringify(row))
  }catch(e){results.push({name,turn:i+1,text,error:e.message});save()}
 }}finally{db.close()}}
}finally{models.close();save()}
const chatRows=results.filter(r=>r.expectedLocalModel)
console.log('Summary',JSON.stringify({nonempty:results.filter(r=>r.nonempty).length,total:results.length,localReplies:chatRows.filter(r=>r.provider==='local-llm').length,expectedLocalReplies:chatRows.length,contextRecall:results.find(r=>r.contextRecall!==null&&r.contextRecall!==undefined)?.contextRecall,noTaskWrites:results.every(r=>r.taskCount===0)}))
