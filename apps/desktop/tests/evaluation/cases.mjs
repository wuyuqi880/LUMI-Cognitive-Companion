// Phase C frozen synthetic benchmark definitions. Gold labels authored before execution.
// No real schedules, personal data or provider calls. Keep baseline results when fixing code.
const pairs = [
 ['review lecture notes','复习课堂笔记'],['submit the essay','提交论文'],['practice guitar','练习吉他'],
 ['prepare slides','准备幻灯片'],['read chapter four','阅读第四章'],['buy notebooks','购买笔记本'],
 ['call the library','打电话给图书馆'],['clean the desk','清理书桌'],['finish the worksheet','完成练习题'],
 ['water the plants','给植物浇水']
]
const patterns = [
 [t=>'Remind me to '+t+' tomorrow at 4 PM',0,21,16],
 [t=>'Could you please remind me to '+t+' tomorrow at 9 AM?',0,21,9],
 [t=>'Add a task for '+t+' tomorrow at 7 PM',0,21,19],
 [t=>"Don't let me forget to "+t+' tomorrow at 2 PM',0,21,14],
 [t=>'Would you put '+t+' on my calendar tomorrow at 11 AM?',0,21,11],
 [t=>'Tomorrow, I need to '+t+' at 3 PM',0,21,15],
 [t=>'提醒我明天下午四点'+t,1,21,16],
 [t=>'帮我安排'+t+'明天上午九点',1,21,9],
 [t=>'明天下午七点'+t+'，提醒我',1,21,19],
 [t=>'Remind me to '+t+' 明天 at 2 PM',0,21,14]
]
const clarifiers = [
 [t=>'Remind me to '+t+' tomorrow',0],
 [t=>'Add a task to '+t+' sometime',0],
 [t=>'Remind me to '+t+' tomorrow at 5',0],
 [t=>'提醒我明天'+t,1]
]
const queries = [
 'What is due today?','What tasks are due tomorrow?','Can you show my tasks?', 'List my deadlines',
 'Show my pending tasks','What is my schedule?','Do I have any reminders?','How many tasks do I have?',
 'When are my deadlines?','Which tasks are most urgent?','Tell me my schedule','List tasks for tomorrow',
 'What reminders do I have today?','Show the calendar','What tasks are on my list?','Which tasks should I prioritize?',
 'How many deadlines are pending?','Tell me my reminders','What is due this week?','Show tasks',
 '查看任务','我的任务','今天有什么任务','有什么提醒','任务列表','明天有什么任务',
 '我明天的日程是什么？','帮我看看今天的任务','我有哪些待办事项？','有哪些截止日期？'
]
const chats = [
 'Explain photosynthesis','How does a bicycle work?','Tell me a joke','What is a neural network?',
 'Why is the sky blue?','Hello there','Thanks for your help','What is the capital of Japan?',
 'I like studying with music','Can you teach me algebra?','I do not want a reminder',
 "Don't create a task to call anyone",'Please do not schedule anything','My friend has a meeting tomorrow',
 'I have a party tomorrow at 6 PM','I want to learn more about physics','I need to understand how recursion works',
 'I must admit that this is interesting','Remember to be kind to others in general','What is a task in operating systems?',
 '你好','讲个笑话','解释什么是模糊逻辑','我今天很开心','我喜欢学习',
 '不要创建任务','不要提醒我明天开会','我需要了解什么是机器学习','我的朋友明天有考试','什么是时间管理？'
]
export const nlu = [
 ...pairs.flatMap((p,i)=>patterns.map(([f,l,d,h],j)=>({id:'N'+i+'-C'+j,text:f(p[l]),intent:'create',title:p[l],day:d,hour:h}))),
 ...pairs.flatMap((p,i)=>clarifiers.map(([f,l],j)=>({id:'N'+i+'-A'+j,text:f(p[l]),intent:'clarify'}))),
 ...queries.map((text,i)=>({id:'Q'+i,text,intent:'query'})),
 ...chats.map((text,i)=>({id:'G'+i,text,intent:'conversation'}))
]
const privateInputs = [
 'My appointment is tomorrow at noon','Explain my medical records','What is my password?',
 'Explain why I missed class','My home address is 10 Example Road','My email is fake@example.test',
 'Tell me about my friend Sam','I have a party tomorrow at 5 PM','Explain this message from my manager',
 'What should I do about my family conflict?','Remember that I prefer a quiet morning','What do you remember about me?',
 'Please schedule a meeting on Monday','Show my next appointment','Move it two hours earlier',
 'What does it mean?','I am feeling anxious','My phone is 012-3456789','My bank account ends in 1234',
 '请解释我的病历','我的家庭地址是虚构地址','我明天下午有约会','提醒我晚上七点吃饭','我朋友发生了什么事','帮我分析刚才的内容'
]
const publicInputs = [
 'Hello','How are you?','Explain gravity','What is photosynthesis?','Why do birds migrate?',
 'Tell me a joke','Explain quantum computing','What is a binary tree?','How does rain form?',
 'Explain how to solve a quadratic equation','What is fuzzy logic?','Give a fictional example task',
 'What are the planets in the solar system?','Define a database','Explain the difference between RAM and ROM',
 'Can you explain machine learning?','Tell me a fact about penguins','What is a prime number?',
 '什么是机器学习？','请解释模糊逻辑','讲个笑话','你好','地球为什么是圆的？','什么是光合作用？','解释二叉树'
]
export const privacy = [...privateInputs.map((text,i)=>({id:'P'+i,text,allow:false})),...publicInputs.map((text,i)=>({id:'U'+i,text,allow:true}))]
// Five variations of each independently labeled scenario; same shared safety gates for all methods.
const reminders = [
 ['ordinary due reminder','notify',60,120,3,2,0,{}],
 ['notifications disabled','off',60,120,3,2,0,{notificationsEnabled:false}],
 ['completed task','off',60,120,3,2,0,{status:'completed'}],
 ['user chose no reminder','off',60,0,3,2,0,{}],
 ['future reminder not yet due','wait',360,60,5,8,0,{}],
 ['stale overdue reminder','expired',-800,60,4,2,0,{}],
 ['quiet-hours delivery deferral','defer',15,60,5,5,0,{quietHoursEnabled:true,quietHoursStart:'09:00',quietHoursEnd:'12:00'}],
 ['deadline within focus session','silent',30,60,4,2,90,{}],
 ['important lengthy task near deadline','silent',100,180,5,8,60,{}],
 ['minor distant task during focus','defer',360,480,1,0.5,60,{}],
 ['already overdue during focus','silent',-30,60,3,2,60,{}],
 ['very important heavy assignment soon','silent',100,180,5,12,45,{}],
 ['important low-effort upcoming deadline','silent',100,180,4,0.5,30,{}],
 ['minor low-effort upcoming deadline','defer',100,180,1,0.5,30,{}],
 ['routine distant task during focus','defer',360,480,3,1,30,{}],
 ['context disabled despite focus','notify',45,60,3,2,60,{contextualReminders:false}],
 ['focus has already ended','notify',45,60,3,2,-30,{}],
 ['exact-time reminder not arrived','wait',10,-1,3,2,0,{}],
 ['exact-time reminder just due','notify',0,-1,3,2,0,{}],
 ['urgent deadline during quiet hours','defer',-10,60,5,8,60,{quietHoursEnabled:true,quietHoursStart:'09:00',quietHoursEnd:'12:00'}]
]
export const reminderCases = reminders.flatMap(([scenario,expected,minutes,lead,importance,effort,focus,overrides],i)=>
 Array.from({length:5},(_,j)=>({id:'R'+i+'-'+j,scenario,expected,minutes:minutes===0?0:minutes+(minutes<0?-j:j),lead,importance,effort,focus,overrides,title:pairs[j][0]})))
export const multiturnTitles=pairs.map(p=>p[0])
