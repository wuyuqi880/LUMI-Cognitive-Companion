/**
 * Dates as LUMI writes them on Windows, web and phone.
 * Formatters are kept, because building a new one for every row made long task lists slow.
 */
const kept = new Map<string, Intl.DateTimeFormat>()
function write(value: Date, name: string, options: Intl.DateTimeFormatOptions): string {
  if (Number.isNaN(value.getTime())) return 'Invalid Date'
  // The offset is part of the key, so a computer that travels to another time zone is not left behind.
  const key = name + value.getTimezoneOffset()
  let format = kept.get(key)
  if (!format) kept.set(key, format = new Intl.DateTimeFormat('en-US', options))
  return format.format(value)
}

const shortDay: Intl.DateTimeFormatOptions = { weekday: 'short', month: 'short', day: 'numeric' }
/** “Mon, Dec 28”. Takes a date, a moment or a calendar key such as 2026-12-28. */
export const prettyDay = (value: Date | number | string, options: Intl.DateTimeFormatOptions = shortDay): string =>
  write(typeof value === 'string' && value.length === 10 ? new Date(value + 'T12:00') : new Date(value), JSON.stringify(options), options)
/** “Today” and “Tomorrow” are easier to read than a date; later days keep theirs. */
export const nearDay = (value: Date | number | string, now = Date.now()): string => {
  const next = new Date(now), day = prettyDay(value)
  next.setDate(next.getDate() + 1)
  return day === prettyDay(now) ? 'Today' : day === prettyDay(next) ? 'Tomorrow' : day
}
/** “6:00 PM”. */
export const prettyTime = (value: Date | number | string): string => write(new Date(value), 'time', { hour: 'numeric', minute: '2-digit' })
