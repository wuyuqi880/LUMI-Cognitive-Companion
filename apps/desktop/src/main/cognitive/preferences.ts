/** Persistent user preferences for the local-only cognitive knowledge base.
 * Rules are deliberately explicit and testable; no AI service can change these automatically.
 */
export type UserPreferences = {
  notificationsEnabled: boolean
  quietHoursEnabled: boolean
  quietHoursStart: string // local HH:mm, inclusive
  quietHoursEnd: string // local HH:mm, exclusive
  defaultReminderMinutes: number
}
export const REMINDER_OPTIONS = [0, 10, 30, 60, 180, 1440] as const
export const DEFAULT_PREFERENCES: Readonly<UserPreferences> = Object.freeze({
  notificationsEnabled: true,
  quietHoursEnabled: false,
  quietHoursStart: '22:00',
  quietHoursEnd: '08:00',
  defaultReminderMinutes: 60
})
const HHMM = /^(?:[01]\d|2[0-3]):[0-5]\d$/
export function validatePreferences(input: unknown): UserPreferences {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw new Error('Preferences must be an object.')
  }
  const value = input as Record<string, unknown>
  if (typeof value.notificationsEnabled !== 'boolean' || typeof value.quietHoursEnabled !== 'boolean') {
    throw new Error('Notification and quiet-hours settings must be true or false.')
  }
  if (typeof value.quietHoursStart !== 'string' || !HHMM.test(value.quietHoursStart) ||
      typeof value.quietHoursEnd !== 'string' || !HHMM.test(value.quietHoursEnd)) {
    throw new Error('Quiet hours must use a valid local time (HH:mm).')
  }
  if (value.quietHoursEnabled && value.quietHoursStart === value.quietHoursEnd) {
    throw new Error('Quiet hours must have different start and end times.')
  }
  if (typeof value.defaultReminderMinutes !== 'number' ||
      !REMINDER_OPTIONS.includes(value.defaultReminderMinutes as typeof REMINDER_OPTIONS[number])) {
    throw new Error('Choose a supported default reminder duration.')
  }
  return {
    notificationsEnabled: value.notificationsEnabled,
    quietHoursEnabled: value.quietHoursEnabled,
    quietHoursStart: value.quietHoursStart,
    quietHoursEnd: value.quietHoursEnd,
    defaultReminderMinutes: value.defaultReminderMinutes
  }
}

export function isQuietTime(now: Date, settings: UserPreferences): boolean {
  if (!settings.quietHoursEnabled) return false
  const minutes = now.getHours() * 60 + now.getMinutes()
  const parse = (v: string): number => Number(v.slice(0, 2)) * 60 + Number(v.slice(3))
  const start = parse(settings.quietHoursStart)
  const end = parse(settings.quietHoursEnd)
  return start < end ? minutes >= start && minutes < end : minutes >= start || minutes < end
}

/** Restart catch-up: missed notifications can be delivered up to 12h past deadline.
 * Quiet hours defer rather than discard them. Status and one-shot receipt live in SQLite.
 */
export function shouldDeliverReminder(
  task: { dueAt: string; remindMinutes: number; status: 'pending' | 'completed' },
  settings: UserPreferences,
  now: Date
): boolean {
  if (!settings.notificationsEnabled || isQuietTime(now, settings) ||
      task.status !== 'pending' || task.remindMinutes <= 0) return false
  const deadline = Date.parse(task.dueAt)
  const time = now.getTime()
  if (!Number.isFinite(deadline)) return false
  return time >= deadline - task.remindMinutes * 60_000 && time <= deadline + 12 * 3_600_000
}
