// A conservative additional guard, not a detector that can guarantee anonymity.
// Cloud text is permitted only after explicit session consent.
// Normalize only known command vocabulary; do not guess words or transliterate task names.
const traditionalCommands:Record<string,string>={"幫我":"帮我","請":"请","麻煩":"麻烦","創建":"创建","新增":"添加","記住":"记住","忘記":"忘记","記憶":"记忆","任務":"任务","待辦事項":"待办事项","日曆":"日历","日程表":"日程","什麼":"什么","點":"点","下課後":"下课后","截止日期":"截止日期","學校":"学校","手機號":"手机号","身份證":"身份证","密鑰":"密钥","病歷":"病历","地址":"地址","報告":"报告","郵箱":"邮箱","電話":"电话","作業":"作业","確認":"确认","取消":"取消","儲存":"保存","查看記憶":"查看记忆"}
export function normalizeChineseCommandVocabulary(text:string):string{
  return text.replace(/幫我|請|麻煩|創建|新增|記住|忘記|記憶|任務|待辦事項|日曆|日程表|什麼|點|下課後|學校|手機號|身份證|密鑰|病歷|報告|郵箱|電話|作業|確認|儲存|查看記憶/gu,w=>traditionalCommands[w]??w)
}
export function privateContent(text:string):boolean {
  text=normalizeChineseCommandVocabulary(text)
  if(/\b(?:what (?:do|can) you (?:remember|know) about me|tell me what you (?:remember|know) about me|(?:show|list) (?:my|your) memor(?:y|ies)|forget (?:that|this)|remember (?:this|that))\b|你(?:记得|知道)我什么|查看记忆|忘记[：: ]/iu.test(text))return true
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
  const topic=text.replace(/^(?:please[ ,]+)?(?:(?:can|could|would|will) you\s+(?:please\s+)?)?(?:help me (?:understand|learn|study)\s+|(?:explain|describe|define|teach me|tell me (?:a fact about|about)|give me (?:an? )?(?:example of|overview of|summary of))\s+)/i,'').replace(/^(?:请|麻烦)?(?:帮我)?(?:解释|介绍|讲解|科普|定义|说明|举例说明|告诉我)/u,'')
  // Explicit first-person data or references to an earlier personal turn are not safe auto-routes.
  if(/\b(?:i|my|mine|our|ours|i am|i'm|i was|i have|i've|i need|i want|i feel|i live|i study|i work|i met|i saw|i know|mentioned earlier|told you|said earlier|this person|that person|myself|ourselves|me yesterday|me tomorrow)\b/i.test(topic)||/(?:我(?:的|在|有|要|想|觉得|今天|昨天|明天|家|朋友|老师|同学)|我们(?:的|在|有|之前|刚才|上次)|刚才|之前(?:说|的)|上次|那个人|这个人|先做)/u.test(topic))return false
  if(/^(?:it|this|that|he|she|they|them|these|those)\b/i.test(topic)||/^(?:它|这个|那个|他们|她们|他|她|这件|那件)/u.test(topic))return false
  if(/^(?:please[ ,]+)?(?:(?:can|could|would|will) you\s+(?:please\s+)?)?(?:tell me (?:a joke|a story|a fact about\b|about\b)|give (?:me )?(?:a fictional example|an example of|a definition of|a summary of)|(?:explain|describe|define|teach me|help me (?:understand|learn|study))\s+|(?:what (?:is|are|does|do|causes|makes)|why (?:is|are|does|do)|how (?:does|do|is|are|can|to)|who (?:is|was)|when (?:was|did)|where (?:is|are))\b)/i.test(text))return !/\b(?:what|why|how|who|where|when)\s+(?:is|are|does|do|can|was|did)\s+(?:it|this|that|he|she|they|these|those)\b/i.test(text)
  return /^(?:请|麻烦)?(?:帮我)?(?:解释|介绍|讲解|科普|定义|说明|举例说明|告诉我|什么是|为什么|如何|怎样|怎么|什么叫|讲个笑话|讲个故事)/u.test(text)
}
