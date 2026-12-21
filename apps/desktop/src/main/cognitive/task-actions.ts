// Explicit, local-only task commands. Targets are resolved by exact name or recent selection.
export type TaskAction = {kind:'rename'|'importance'|'workload'|'reminder'|'delete'|'reschedule';target:string;value?:string}
export function parseTaskAction(input:string):TaskAction|null{
  const t=input.trim().replace(/\.$/,'').replace(/^(?:please\s+|(?:can|could|would|will) you\s+(?:please\s+)?)|^(?:请|帮我|麻烦)/i,'').replace(/[。！!？?]+$/u,'').trim()
  const clean=(s:string)=>s.trim().replace(/^(?:the |my )?task\s+/i,'').replace(/^["“']|["”']$/g,'').trim()
  const action=(kind:TaskAction['kind'],m:RegExpMatchArray):TaskAction=>({kind,target:clean(m[1]),value:m[2]?.trim().replace(/[.]$/,'')})
  let m:RegExpMatchArray|null
  if((m=t.match(/^rename\s+(.+?)\s+to\s+(.+)$/i))||(m=t.match(/^(?:把|将)(.+?)(?:的名称|的名字)?(?:改名为|重命名为|改名成)(.+)$/u)))return action('rename',m)
  if((m=t.match(/^(?:change|set|update)\s+(?:the\s+)?importance\s+(?:of|for)\s+(.+?)\s+to\s+(.+)$/i))||(m=t.match(/^(?:把|将)(.+?)(?:的)?(?:重要性|重要程度)(?:改为|改成|设为|设置为)(.+)$/u)))return action('importance',m)
  if((m=t.match(/^(?:change|set|update)\s+(?:the\s+)?(?:workload|estimated effort|effort)\s+(?:of|for)\s+(.+?)\s+to\s+(.+)$/i))||(m=t.match(/^(?:把|将)(.+?)(?:的)?(?:工作量|预计耗时|预计时间)(?:改为|改成|设为|设置为)(.+)$/u)))return action('workload',m)
  if((m=t.match(/^(?:change|set|update)\s+(?:the\s+)?reminder\s+(?:of|for)\s+(.+?)\s+to\s+(.+)$/i))||(m=t.match(/^(?:把|将)(.+?)(?:的)?提醒(?:时间)?(?:改为|改成|设为|设置为)(.+)$/u)))return action('reminder',m)
  if((m=t.match(/^(?:delete|remove)\s+(?:the\s+|my\s+)?(?:task\s+)?(.+)$/i))||(m=t.match(/^删除(?:任务)?\s*(.+)$/u)))return action('delete',m)
  if((m=t.match(/^(?:把|将)(.+?)(?:的截止时间)?(?:改到|推迟到|提前到)(.+)$/u)))return action('reschedule',m)
  return null
}
export function actionNumber(v:string):number{
  const words:Record<string,number>={one:1,two:2,three:3,four:4,five:5,six:6,seven:7,eight:8,nine:9,ten:10,half:.5,一:1,二:2,两:2,三:3,四:4,五:5,六:6,七:7,八:8,九:9,十:10,半:.5}
  return words[v.toLowerCase()]??Number(v)
}
export function durationValue(v:string):number|null{
  const m=v.trim().match(/^(?:提前\s*)?(\d+(?:\.\d+)?|one|two|three|four|five|six|seven|eight|nine|ten|half|[一二两三四五六七八九十半])\s*(minutes?|mins?|hours?|hrs?|days?|分钟|小时|天)(?:\s*(?:before(?:hand)?|in advance|前|之前|提醒))?$/i)
  if(!m)return null
  const n=actionNumber(m[1])*(/^(?:d|天)/i.test(m[2])?1440:/^(?:h|小时)/i.test(m[2])?60:1)
  return Number.isFinite(n)&&n>0?n:null
}
export function taskReference(target:string):boolean{return /^(?:it|that(?: task)?|this(?: task)?|the last task|last task|它|这个(?:任务)?|那个(?:任务)?|刚才(?:的|那个)?(?:任务)?)$/iu.test(target.trim())}
