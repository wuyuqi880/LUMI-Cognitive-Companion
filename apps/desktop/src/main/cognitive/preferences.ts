import { inferPriority, type TaskDraft } from './engine.ts'

export type UserPreferences = {
  notificationsEnabled: boolean
  quietHoursEnabled: boolean
  quietHoursStart: string
  quietHoursEnd: string
  defaultReminderMinutes: number
  contextualReminders: boolean
  focusUntil: string | null
  focusSeconds?: number
  focusPausedSeconds?: number | null
  autoCreateVoice: boolean
  speakReplies: boolean
}
export const REMINDER_OPTIONS = [0, 10, 30, 60, 120, 180, 1440] as const
export const DEFAULT_PREFERENCES: Readonly<UserPreferences> = Object.freeze({
  notificationsEnabled: true, quietHoursEnabled: false, quietHoursStart: '22:00',
  quietHoursEnd: '08:00', defaultReminderMinutes: 60, contextualReminders: true,
  focusUntil: null, autoCreateVoice: false, speakReplies: false
})
const HHMM = /^(?:[01]\d|2[0-3]):[0-5]\d$/
export function validReminderMinutes(minutes: unknown): minutes is number {
  return typeof minutes === 'number' && Number.isInteger(minutes) && minutes >= -1 && minutes <= 10080
}
export function validatePreferences(input: unknown): UserPreferences {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('Preferences must be an object.')
  const value = { ...DEFAULT_PREFERENCES, ...input } as Record<string, unknown>
  for (const name of ['notificationsEnabled', 'quietHoursEnabled', 'contextualReminders', 'autoCreateVoice', 'speakReplies']) {
    if (typeof value[name] !== 'boolean') throw new Error('Invalid preference: ' + name)
  }
  if (typeof value.quietHoursStart !== 'string' || !HHMM.test(value.quietHoursStart) ||
      typeof value.quietHoursEnd !== 'string' || !HHMM.test(value.quietHoursEnd)) throw new Error('Quiet hours must use a valid local time (HH:mm).')
  if (value.quietHoursEnabled && value.quietHoursStart === value.quietHoursEnd) throw new Error('Quiet hours must have different start and end times.')
  if (!REMINDER_OPTIONS.includes(value.defaultReminderMinutes as (typeof REMINDER_OPTIONS)[number])) throw new Error('Choose a supported default reminder duration.')
  if (value.focusUntil !== null && (typeof value.focusUntil !== 'string' || !Number.isFinite(Date.parse(value.focusUntil)))) throw new Error('Invalid focus end time.')
  const validSeconds=(n:unknown):n is number=>typeof n==='number'&&Number.isInteger(n)&&n>0&&n<=10800
  if(value.focusSeconds!==undefined&&!validSeconds(value.focusSeconds))throw new Error('Invalid focus duration.')
  if(value.focusPausedSeconds!==undefined&&value.focusPausedSeconds!==null&&!validSeconds(value.focusPausedSeconds))throw new Error('Invalid paused duration.')
  if(value.focusUntil&&value.focusPausedSeconds)throw new Error('Focus cannot be running and paused.')
  return {
    notificationsEnabled: value.notificationsEnabled as boolean, quietHoursEnabled: value.quietHoursEnabled as boolean,
    quietHoursStart: value.quietHoursStart, quietHoursEnd: value.quietHoursEnd,
    defaultReminderMinutes: value.defaultReminderMinutes as number, contextualReminders: value.contextualReminders as boolean,
    ...(value.focusSeconds===undefined?{}:{focusSeconds:value.focusSeconds as number}),
    ...(value.focusPausedSeconds===undefined?{}:{focusPausedSeconds:value.focusPausedSeconds as number|null}),
    focusUntil: value.focusUntil as string | null, autoCreateVoice: value.autoCreateVoice as boolean, speakReplies: value.speakReplies as boolean
  }
}
export function isQuietTime(now: Date, settings: UserPreferences): boolean {
  if (!settings.quietHoursEnabled) return false
  const minutes = now.getHours() * 60 + now.getMinutes()
  const parse = (v: string): number => Number(v.slice(0, 2)) * 60 + Number(v.slice(3))
  const start = parse(settings.quietHoursStart), end = parse(settings.quietHoursEnd)
  return start < end ? minutes >= start && minutes < end : minutes >= start || minutes < end
}

export type ReminderContext = { action: 'wait' | 'defer' | 'silent' | 'notify' | 'off' | 'expired'; rule: string; explanation: string; priority?: string }
type ReminderTask = { dueAt: string; remindMinutes: number; status: 'pending' | 'completed'; importance?: number; workloadHours?: number; title?: string }
export function decideReminder(task: ReminderTask, settings: UserPreferences, now: Date): ReminderContext {
  const decision = (action: ReminderContext['action'], rule: string, explanation: string, priority?: string): ReminderContext => ({ action, rule, explanation, priority })
  if (!settings.notificationsEnabled || task.status !== 'pending' || task.remindMinutes === 0) return decision('off', 'CTX-01', 'Notifications are disabled or the task is complete.')
  const due = Date.parse(task.dueAt), time = now.getTime()
  if (!Number.isFinite(due) || !validReminderMinutes(task.remindMinutes)) return decision('off', 'CTX-02', 'Invalid reminder schedule.')
  if (time > due + 12 * 3_600_000) return decision('expired', 'CTX-03', 'The 12-hour catch-up window has passed.')
  if (time < due - Math.max(0, task.remindMinutes) * 60_000) return decision('wait', 'CTX-04', 'The chosen reminder time has not arrived.')
  if (isQuietTime(now, settings)) return decision('defer', 'CTX-05', 'Quiet hours are active. Delivery will resume when allowed.')
  let priority: string | undefined
  if (due > time && task.importance !== undefined && task.workloadHours !== undefined) {
    priority = inferPriority({title: task.title ?? 'Task', dueAt: task.dueAt, importance: task.importance, workloadHours: task.workloadHours}, now).priority
  }
  const focused = settings.contextualReminders && settings.focusUntil && Date.parse(settings.focusUntil) > time
  if (focused) {
    const focusEnd = Date.parse(settings.focusUntil!)
    // Protect the focus session unless the deadline, estimated remaining effort, or near-term fuzzy urgency warrants a silent alert.
    const effortHours = task.workloadHours
    if (due > focusEnd && typeof effortHours === 'number' && Number.isFinite(effortHours) && effortHours > 0 && due - effortHours * 3_600_000 <= focusEnd) {
      return decision('silent', 'CTX-09', 'Estimated work time may not fit after this focus session. Show a silent alert without interrupting with sound.', priority)
    }
    const urgent = due <= time || due <= focusEnd || ((priority === 'Very High' || priority === 'High') && due - time <= 2 * 3_600_000)
    return urgent ? decision('silent', 'CTX-06', 'This deadline is urgent during your focus session. Show a silent alert.', priority)
      : decision('defer', 'CTX-07', 'You are focusing. This reminder can wait until the session ends.', priority)
  }
  return decision('notify', 'CTX-08', 'Reminder is due and current preferences allow delivery.', priority)
}
export function shouldDeliverReminder(task: ReminderTask, settings: UserPreferences, now: Date): boolean {
  return ['notify', 'silent'].includes(decideReminder(task, settings, now).action)
}
export function suggestReminder(draft: TaskDraft, settings: UserPreferences, now: Date): {minutes: number; reason: string} {
  if (!settings.contextualReminders || settings.defaultReminderMinutes === 0) return {minutes: settings.defaultReminderMinutes, reason: 'Your default reminder preference.'}
  const priority = inferPriority(draft, now)
  const lead = priority.priority === 'Very High' ? 180 : priority.priority === 'High' ? 120 : settings.defaultReminderMinutes
  const minutes = Math.max(1, Math.min(Math.max(settings.defaultReminderMinutes, lead, Math.ceil(draft.workloadHours * 30)), Math.floor(priority.hoursRemaining * 60)))
  return { minutes, reason: 'Suggested from fuzzy priority (' + priority.priority + '), estimated effort and your default preference.' }
}