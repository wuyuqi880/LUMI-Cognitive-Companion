// A conservative additional guard, not a detector that can guarantee anonymity.
// Cloud text is permitted only after explicit session consent.
export function privateContent(text:string):boolean {
  if(/\b(?:i (?:have|need to|must|am meeting|will meet|am going to)|i've got)\b.*(?:\btoday\b|\btomorrow\b|\btonight\b|\bnext (?:monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b|\b\d{1,2}(?::\d{2})?\s*(?:am|pm)\b)/i.test(text))return true
  return /(?:\b[\w.+-]+@[\w.-]+\.[a-z]{2,}\b|\b(?:\+?\d[\d ()-]{7,}\d)\b|\b(?:AQ\.|AIza)[\w-]+|\b(?:password|passcode|secret|api.?key|passport|address|bank account|medical|diagnosis|my name|my (?:task|schedule|calendar|reminder|deadline|appointment|family|friend|doctor|email|phone|report|assignment|meeting|class|university|school|work|manager|boss|partner|location)|remind me|remember (?:that|my)|delete (?:a|the|my) task|reschedule|due tomorrow)\b|手机号|身份证|密码|密钥|住址|家庭|私人|病历|我的(?:名字|日程|任务|提醒|地址|学校|作业|报告|家庭|朋友|电话|邮箱)|提醒我|记住我|帮我(?:添加|创建|修改|删除|安排)|明天.*(?:点|任务|报告)|今天.*(?:点|任务|报告))/iu.test(text)
}

/** Positive local routing rules. Unknown or contextual/personal requests stay local.
 * These patterns are deliberately conservative and are not a guarantee of anonymity.
 */
export function publicTextEligible(input:string):boolean {
  const text=input.trim()
  if(!text||text.length>2000||privateContent(text))return false
  if(/^(?:hi|hello|hey|good (?:morning|afternoon|evening)|how are you(?: doing)?|what are you doing|how is your day|what can you do|can we chat|can you help me (?:to )?study(?: something)?(?: or what)?|let.s talk|thanks|thank you|goodbye|bye|你好|您好|嗨|早上好|晚上好|谢谢|再见|你好吗|你在做什么)[.!?。！？ ]*$/iu.test(text))return true
  const topic=text.replace(/^(?:please[ ,]+)?(?:(?:can|could|would|will) you\s+(?:please\s+)?)?(?:help me (?:understand|learn|study)\s+|(?:explain|describe|define|teach me|tell me about|give me (?:an? )?(?:example of|overview of|summary of))\s+)/i,'').replace(/^(?:请|麻烦)?(?:帮我)?(?:解释|介绍|讲解|科普|定义|说明|举例说明|告诉我)/u,'')
  // Explicit first-person data or references to an earlier personal turn are not safe auto-routes.
  if(/\b(?:i|my|mine|our|ours|i am|i'm|i was|i have|i've|i need|i want|i feel|i live|i study|i work|i met|i saw|i know|mentioned earlier|told you|said earlier|this person|that person|myself|ourselves|me yesterday|me tomorrow)\b/i.test(topic)||/(?:我(?:的|在|有|要|想|觉得|今天|昨天|明天|家|朋友|老师|同学)|我们(?:的|在|有)|刚才|之前说|上次|那个人|这个人)/u.test(topic))return false
  if(/^(?:it|this|that|he|she|they|them|these|those)\b/i.test(topic)||/^(?:它|这个|那个|他们|她们|他|她|这件|那件)/u.test(topic))return false
  if(/^(?:please[ ,]+)?(?:(?:can|could|would|will) you\s+(?:please\s+)?)?(?:tell me (?:a joke|a story|about\b)|give (?:me )?(?:a fictional example|an example of|a definition of|a summary of)|(?:explain|describe|define|teach me|help me (?:understand|learn|study))\s+|(?:what (?:is|are|does|do|causes|makes)|why (?:is|are|does|do)|how (?:does|do|is|are|can|to)|who (?:is|was)|when (?:was|did)|where (?:is|are))\b)/i.test(text))return !/\b(?:what|why|how|who|where|when)\s+(?:is|are|does|do|can|was|did)\s+(?:it|this|that|he|she|they|these|those)\b/i.test(text)
  return /^(?:请|麻烦)?(?:帮我)?(?:解释|介绍|讲解|科普|定义|说明|举例说明|告诉我|什么是|为什么|如何|怎样|怎么|什么叫|讲个笑话|讲个故事)/u.test(text)
}
