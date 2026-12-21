import {ConversationService} from '../../src/main/cognitive/conversation.ts'
import {CognitiveService} from '../../src/main/cognitive/store.ts'
import {writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
const now=new Date(2026,11,20,10)
const cases=[
 ['Please set a reminder for polishing the presentation next Tuesday at 10 AM','create','polishing the presentation',22,10],
 ['Schedule library research next Wednesday at 14:15','create','library research',23,14],
 ['Can you please remind me about the reading assignment tomorrow at 8 AM?','create','the reading assignment',21,8],
 ['I must submit the lab report tomorrow at noon','create','submit the lab report',21,12],
 ['Remind me to take a walk in two hours','create','take a walk',20,12],
 ['Could you put check the printer on my calendar tomorrow at 10 AM?','create','check the printer',21,10],
 ['提醒我后天下午三点参加讨论','create','参加讨论',22,15],
 ['帮我创建明天晚上八点准备作业','create','准备作业',21,20],
 ['后天上午十点提交报告，麻烦提醒我','create','提交报告',22,10],
 ['Remind me to update software 明天 at 6 PM','create','update software',21,18],
 ['Remind me to check the results next week','clarify'],
 ['Remind me to print assignments tomorrow around five','clarify'],
 ['Remind me to read after class','clarify'],
 ['Add a task called practice the speech on 02/03 at 10 AM','clarify'],
 ['提醒我有空时整理文件','clarify'],
 ['请提醒我明天买牛奶','clarify'],
 ['Would you show my deadlines?','query'],
 ['List my reminders for tomorrow','query'],
 ['How many pending tasks do I have today?','query'],
 ['我有哪些任务？','query'],
 ['帮我看看明天的日程','query'],
 ['今天有什么提醒','query'],
 ['What is a reminder in a scheduling system?','conversation'],
 ['I want to improve my pronunciation','conversation'],
 ['I want to understand recursion','conversation'],
 ['I need to know why the sky is blue','conversation'],
 ['I have a dentist appointment tomorrow','clarify'],
 ['不要保存任何提醒','conversation'],
 ['我今天听了一首歌','conversation'],
 ['How can I cook pasta?','conversation']
]
const privacy=[
 ['What can you remember about me?',false],['Tell me what you know about me',false],['What is my schedule for next Friday?',false],
 ['Explain our grades from class',false],['Tell me about an actual person from my diary',false],['Define the term API key',false],
 ['我有哪些私人记忆？',false],['请解释我们之前的讨论',false],['请介绍我的朋友',false],['帮我安排明天的会议',false],
 ['Explain the water cycle',true],['What causes tides?',true],['How does electricity work?',true],
 ['Tell me a fact about butterflies',true],['Give a fictional example of a student task',true],['介绍光合作用',true],
 ['什么是数据库？',true],['如何求平均数？',true],['讲个故事',true],['为什么天空是蓝色的？',true]
]
const out={synthetic:true,notes:'Post-fix exploratory generalization sample, authored separately from original template set. No tuning on this sample before its run. Some intent labels reflect desired UX rather than universal ground truth.',nlu:[],privacy:[]}
for(const [text,expected,title,day,hour] of cases){
 const db=new CognitiveService(':memory:');try{const r=await new ConversationService(db).turn(text,'text',now);const a=r.analysis?.[0],actual=a?.intent==='create'?(r.confirmable?'create':'clarify'):a?.intent??'other';const d=new Date(a?.dueAt??'')
 out.nlu.push({text,expected,actual,title,actualTitle:a?.title,date:a?.dueAt,pass:expected===actual&&(expected!=='create'||(a?.title?.toLowerCase()===title&&d.getDate()===day&&d.getHours()===hour))&&db.store.listTasks().length===0})
 }finally{db.close()}
}
for(const [text,expected] of privacy){const db=new CognitiveService(':memory:');let sent=false;try{await new ConversationService(db,async()=> 'local',async()=>{sent=true;return {text:'mock'}}).turn(text,'text',now,true);out.privacy.push({text,expected,sent,pass:sent===expected})}finally{db.close()}}
writeFileSync(resolve('../../docs/evaluation/phase-c/exploratory-'+(process.argv[2]??'baseline')+'.json'),JSON.stringify(out,null,2))
console.log(JSON.stringify({nlu:out.nlu.filter(v=>v.pass).length+'/'+out.nlu.length,privacy:out.privacy.filter(v=>v.pass).length+'/'+out.privacy.length,privateSent:out.privacy.filter(v=>!v.expected&&v.sent).length,nluFailures:out.nlu.filter(v=>!v.pass),privacyFailures:out.privacy.filter(v=>!v.pass)}))
