export type PlanItem = {
  id: string
  kind: 'short' | 'long' | 'habit' | 'memo'
  title: string
  target: string
  pinned: boolean
  done: boolean
  days: string[]
}

function validDay(value: unknown): value is string {
  if (typeof value !== 'string' || !/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(value)) return false
  const date = new Date(value)
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0,10) === value
}

export function readPlanItem(value: unknown): PlanItem {
  const item = value as PlanItem
  if (!item || typeof item.id !== 'string' || !/^[a-zA-Z0-9-]{1,64}$/.test(item.id)
      || !['short','long','habit','memo'].includes(item.kind)
      || typeof item.title !== 'string' || !item.title.trim() || item.title.length > 500
      || typeof item.pinned !== 'boolean' || typeof item.done !== 'boolean'
      || (item.target !== '' && !validDay(item.target))
      || !Array.isArray(item.days) || item.days.length > 36500 || !item.days.every(validDay)) {
    throw new Error('Invalid planner entry.')
  }
  const {id,kind,title,target,pinned,done,days} = item
  return {id,kind,title:title.trim(),target,pinned,done,days:[...new Set(days)].sort()}
}
