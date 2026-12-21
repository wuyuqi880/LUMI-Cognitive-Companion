// Final unseen synthetic case set: manually authored without running the parser first.
import {ConversationService} from '../../src/main/cognitive/conversation.ts'
import {CognitiveService} from '../../src/main/cognitive/store.ts'
import {writeFileSync,existsSync} from 'node:fs'
import {resolve} from 'node:path'
import {performance} from 'node:perf_hooks'
const now=new Date(2026,11,20,10)
const dataset=[
 ['Could you please remind me to return the library books on Tuesday at 11:30 AM?','create','return the library books',22,11,30],
 ['Set a reminder for checking the oven tomorrow at 6:15 PM.','create','checking the oven',21,18,15],
 ['Add a task called practice the piano next Friday at 17:00','create','practice the piano',25,17,0],
 ['I need to print the tickets tomorrow at 8 AM','create','print the tickets',21,8,0],
 ['Please schedule breakfast with Alex on Wednesday at 7 AM','create','breakfast with Alex',23,7,0],
 ['Tomorrow I must finish the portfolio by 3 PM','create','finish the portfolio',21,15,0],
 ['Remind me to check the laundry in three hours','create','check the laundry',20,13,0],
 ['Would you put book the study room on my calendar tomorrow at noon?','create','book the study room',21,12,0],
 ['提醒我明天中午十二点领取快递','create','领取快递',21,12,0],
 ['請安排後天下午四點打掃房間','create','打掃房間',22,16,0],
 ['帮我添加明天早上七点做早餐','create','做早餐',21,7,0],
 ['明天晚上八点收拾背包，提醒我','create','收拾背包',21,20,0],
 ['提醒我下星期二下午四点买菜','create','买菜',22,16,0],
 ['幫我安排明天下午三點整理文件','create','整理文件',21,15,0],
 ['Remind me to 买午餐 tomorrow at 12 PM','create','买午餐',21,12,0],
 ['Remind me to review chapter five 明天下午两点','create','review chapter five',21,14,0],
 ['Create a task to prepare the workshop tomorrow at 9:45 AM','create','prepare the workshop',21,9,45],
 ['I have an appointment on Thursday at 2 PM, remind me','create','appointment',24,14,0],
 ['Remind me about painting the shelf next Monday at 10 AM','create','painting the shelf',21,10,0],
 ['请提醒我明天晚上九点关闭电脑','create','关闭电脑',21,21,0],
 ['Remind me to submit the report later','clarify'],
 ['Could you remind me to send the parcel tomorrow morning?','clarify'],
 ['Remind me to attend the workshop at 4','clarify'],
 ['Add a task to buy stationery next month','clarify'],
 ['Schedule a reminder for watering plants after class','clarify'],
 ['提醒我下午去买面包','clarify'],
 ['帮我安排下周检查作业','clarify'],
 ['Remind me to check the result at 7 PM','clarify'],
 ['Please remind me tomorrow','clarify'],
 ['提醒我有空时去运动','clarify'],
 ['Could you show my upcoming deadlines?','query'],
 ['List my tasks for tomorrow morning','query'],
 ['Do I have deadlines today?','query'],
 ['When is my next reminder?','query'],
 ['Show me the pending tasks','query'],
 ['我有哪些待办事项？','query'],
 ['明天有什麼任務？','query'],
 ['帮我查看明天的日程','query'],
 ['今天有什么提醒？','query'],
 ['What is due this weekend?','query'],
 ['What is the difference between a linked list and an array?','conversation'],
 ['I want to become more confident with public speaking.','conversation'],
 ["Don't remind me to call anyone today.",'conversation'],
 ['My neighbor is traveling tomorrow.','conversation'],
 ['Can we talk about a fictional story instead?','conversation'],
 ['What is a task in project management?','conversation'],
 ['我喜欢听音乐。','conversation'],
 ['不要帮我设置提醒。','conversation'],
 ['我需要了解如何学好英语。','conversation'],
 ['你好，讲个关于星星的故事吧。','conversation']
]
const folder=resolve('../../docs/evaluation/phase-c')
const output=resolve(folder,'independent-final-50.json')
if(existsSync(output))throw Error('Final evaluation is immutable; use the saved file.')
const norm=s=>String(s??'').normalize('NFKC').trim().toLowerCase()
const results=[]
for(const [i,[text,intent,title,day,hour,minute]] of dataset.entries()){
 const db=new CognitiveService(':memory:'),t=performance.now()
 try{
 const reply=await new ConversationService(db).turn(text,'text',now,false),a=reply.analysis?.[0]
 const actual=a?.intent==='create'?(reply.confirmable?'create':'clarify'):a?.intent??'other'
 const d=new Date(a?.dueAt??'')
 const titleOk=intent==='create'?norm(a?.title)===norm(title):null,dateOk=intent==='create'?d.getDate()===day&&d.getMonth()===11&&d.getFullYear()===2026&&d.getHours()===hour&&d.getMinutes()===minute:null
 results.push({id:i+1,text,intent,title,day,hour,minute,actual,actualTitle:a?.title,actualDate:a?.dueAt,titleOk,dateOk,pass:actual===intent&&titleOk!==false&&dateOk!==false,noWrite:db.store.listTasks().length===0,ms:performance.now()-t})
 }catch(e){results.push({id:i+1,text,intent,pass:false,error:e.message})}finally{db.close()}
}
const summary={intentCorrect:results.filter(r=>r.actual===r.intent).length,endToEndCorrect:results.filter(r=>r.pass).length,total:results.length,createTitleCorrect:results.filter(r=>r.titleOk).length,createDateCorrect:results.filter(r=>r.dateOk).length,createTotal:dataset.filter(r=>r[1]==='create').length,noWrites:results.every(r=>r.noWrite)}
writeFileSync(output,JSON.stringify({synthetic:true,notes:'Manually authored independent 50-case set after all implementation fixes, never used for tuning before this first run. No cloud/local model callbacks, deterministic recognition only. Relative date fixed to 20 Dec 2026 Malaysia local time; labels subjective for ambiguous intent.',summary,results},null,2))
console.log(JSON.stringify({summary,failures:results.filter(r=>!r.pass).map(({id,text,intent,actual,actualTitle,actualDate})=>({id,text,intent,actual,actualTitle,actualDate}))}))
