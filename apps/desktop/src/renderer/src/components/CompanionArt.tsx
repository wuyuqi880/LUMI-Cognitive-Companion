import { useEffect, useRef, useState, type RefObject } from 'react'
import { CompanionMotion, stillPose, type CompanionMood } from '../../../shared/design/companion-motion'
import type { CompanionId } from '../../../shared/design/catalog'
import type { KeyboardSkin } from './KuroCat'

/** Keeps a canvas exactly as sharp as its place on screen, and reports every size change. */
function useSharpCanvas(ref: RefObject<HTMLCanvasElement | null>, width: number, height: number, onSize: () => void, deps: unknown[]): void {
  useEffect(() => {
    const canvas = ref.current
    if (!canvas) return
    const fit = (): void => {
      // The size in the layout, not on screen: a portrait that glides to another place keeps its pixels.
      const { clientWidth, clientHeight } = canvas
      if (!clientWidth || !clientHeight) return
      const scale = Math.min(clientWidth / width, clientHeight / height) * Math.min(3, window.devicePixelRatio || 1)
      const w = Math.max(1, Math.round(width * scale)), h = Math.max(1, Math.round(height * scale))
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h }
      onSize()
    }
    const sized = new ResizeObserver(fit)
    sized.observe(canvas)
    window.addEventListener('lumi-pet-art-ready', fit)
    return () => { sized.disconnect(); window.removeEventListener('lumi-pet-art-ready', fit) }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)
}

/**
 * Companion portrait drawn by the desktop pet's own artwork. `live` portraits breathe, blink and
 * look around; the others are a single still frame. A live portrait stops drawing while the window
 * is hidden, while it is scrolled out of view, and whenever reduced motion is on.
 */
export function CompanionArt({ character, mood = 'idle', live = false, signal = 0, letter = false, fallback }: {
  character: CompanionId; mood?: CompanionMood; live?: boolean; signal?: number; letter?: boolean; fallback: React.ReactNode
}): React.JSX.Element {
  const ref = useRef<HTMLCanvasElement>(null)
  const [motion] = useState(() => new CompanionMotion())
  const wake = useRef<() => void>(() => undefined)
  const redraw = useRef<() => void>(() => undefined)
  const held = useRef(stillPose(mood))
  const [ready, setReady] = useState(false)
  // A canvas is blank after every size change, so the last pose is drawn again before anyone can see that.
  useSharpCanvas(ref, 300, 240, () => { redraw.current(); wake.current() }, [])

  useEffect(() => {
    const canvas = ref.current
    if (!canvas) return
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
    let frame = 0, rest = 0, last = 0, onScreen = true, shown = false
    const paint = (pose: ReturnType<typeof stillPose>): void => {
      held.current = pose
      window.LumiPetArt!.drawCompanion(canvas, character, letter ? { ...pose, letter: 1 } : pose)
      if (!shown) { shown = true; setReady(true) }
    }
    const tick = (now: number): void => {
      frame = 0
      if (!window.LumiPetArt) return
      if (!live || reduced.matches) { paint(stillPose(mood)); return }
      if (document.hidden || !onScreen) return
      motion.mood = mood
      paint(motion.step(last ? (now - last) / 1000 : 0))
      last = now
      // Idle breathing needs about 26 frames a second, and resting in between saves power.
      // Visible reactions use every frame.
      if (motion.lively) frame = requestAnimationFrame(tick)
      else rest = window.setTimeout(() => { rest = 0; frame = requestAnimationFrame(tick) }, 30)
    }
    wake.current = () => { if (frame || rest) return; last = 0; frame = requestAnimationFrame(tick) }
    redraw.current = () => { if (window.LumiPetArt) paint(held.current) }
    const start = (): void => wake.current()
    const seen = new IntersectionObserver(entries => { onScreen = entries.at(-1)?.isIntersecting ?? true; if (onScreen) start() })
    const look = (event: PointerEvent): void => {
      const box = canvas.getBoundingClientRect()
      const x = (event.clientX - box.left - box.width / 2) / box.width, y = (event.clientY - box.top - box.height / 2) / box.height
      motion.lookAt(Math.hypot(x, y) < 1.3 ? { x, y } : null)
    }
    if (live) {
      seen.observe(canvas)
      document.addEventListener('visibilitychange', start)
      window.addEventListener('pointermove', look, { passive: true })
    }
    reduced.addEventListener('change', start)
    start()
    return () => {
      cancelAnimationFrame(frame)
      window.clearTimeout(rest)
      seen.disconnect()
      document.removeEventListener('visibilitychange', start)
      window.removeEventListener('pointermove', look)
      reduced.removeEventListener('change', start)
      wake.current = redraw.current = () => undefined
    }
  }, [character, mood, live, letter, motion])
  useEffect(() => { if (signal) { motion.react(); wake.current() } }, [signal, motion])

  return <div className="lumi-art-preview">
    <canvas className="lumi-art-canvas" ref={ref} width={300} height={240} aria-hidden="true" style={{ visibility: ready ? 'visible' : 'hidden' }}/>
    {!ready && <div className="lumi-art-fallback">{fallback}</div>}
  </div>
}

export function KeyboardArt({ keyboard }: { keyboard: KeyboardSkin }): React.JSX.Element {
  const ref = useRef<HTMLCanvasElement>(null)
  useSharpCanvas(ref, 225, 94, () => { if (ref.current) window.LumiPetArt?.drawKeyboardPreview(ref.current, keyboard) }, [keyboard])
  return <canvas className="lumi-keyboard-preview" ref={ref} width={225} height={94} aria-hidden="true"/>
}
