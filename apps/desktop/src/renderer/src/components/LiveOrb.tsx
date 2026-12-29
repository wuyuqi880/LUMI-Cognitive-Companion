import { useEffect, useRef } from 'react'
import { startOrb, type OrbSkin } from '../../../shared/design/live-orb'

/** The glass ball of a Live talk. It follows the voice that is speaking, or thinks for a moment. */
export function LiveOrb({
  skin,
  talk,
  thinking
}: {
  skin: OrbSkin
  talk: { level: number }
  thinking: boolean
}): React.JSX.Element {
  const canvas = useRef<HTMLCanvasElement>(null)
  const busy = useRef(thinking)
  useEffect(() => {
    busy.current = thinking
  }, [thinking])
  useEffect(
    () =>
      canvas.current
        ? startOrb(canvas.current, skin, () => ({ level: talk.level, thinking: busy.current }))
        : undefined,
    [skin, talk]
  )
  return <canvas ref={canvas} className="lo-ball" width={320} height={320} aria-hidden="true" />
}
