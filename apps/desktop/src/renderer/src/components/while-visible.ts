/** Repeats while the window can be seen, and once when it is shown again. Returns the stop function. */
export function whileVisible(run: () => void, every: number): () => void {
  const tick = (): void => { if (!document.hidden) run() }
  const timer = window.setInterval(tick, every)
  document.addEventListener('visibilitychange', tick)
  return () => { window.clearInterval(timer); document.removeEventListener('visibilitychange', tick) }
}
