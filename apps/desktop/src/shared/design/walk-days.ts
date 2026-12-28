/** Arrow keys walk through a month laid out in weeks of seven days; Home and End go to the ends of a week. */
export function walkDays(event: { key: string; target: unknown; preventDefault: () => void }, cells: ArrayLike<{ focus: () => void }>): void {
  const days = Array.from(cells), at = days.indexOf(event.target as { focus: () => void })
  if (at < 0) return
  const goal: Record<string, number> = { ArrowLeft: at - 1, ArrowRight: at + 1, ArrowUp: at - 7, ArrowDown: at + 7, Home: at - at % 7, End: at - at % 7 + 6 }
  const next = days[goal[event.key] ?? -1]
  if (!next) return
  event.preventDefault()
  next.focus()
}
