import { useCallback, useEffect, useRef } from 'react'

type PetMode = 'panel' | 'pet'

declare global {
  interface Window {
    KUROCAT_ASSET_BASE?: string
    KuroWebPet?: {
      setPose: (pose: string) => void
      look: (x: number, y: number) => void
      keyDown: (code: string) => void
      keyUp: (code: string) => void
    }
  }
}

function loadKuroScript(name: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const script = document.createElement('script')
    script.src = new URL(`kurocat/pet/${name}`, window.location.href).toString()
    script.onload = () => resolve()
    script.onerror = () => reject(new Error(`Unable to load KuroCat ${name}`))
    document.body.appendChild(script)
  })
}

/** Hosts KuroCat's own Canvas renderer and web interaction driver. */
export function KuroCat({
  mode,
  enabled,
  movieMode,
  reactionSignal,
  onOpenPanel
}: {
  mode: PetMode
  enabled: boolean
  movieMode: boolean
  reactionSignal: number
  onOpenPanel: () => void
}): React.JSX.Element {
  const openPanelRef = useRef(onOpenPanel)
  const lastOpenPanelTime = useRef(0)

  useEffect(() => {
    openPanelRef.current = onOpenPanel
  }, [onOpenPanel])

  const openPanel = useCallback((): void => {
    const now = performance.now()
    if (now - lastOpenPanelTime.current < 400) return
    lastOpenPanelTime.current = now
    openPanelRef.current()
  }, [])

  useEffect(() => {
    let cancelled = false
    window.KUROCAT_ASSET_BASE = 'kurocat/'
    void (async () => {
      try {
        await loadKuroScript('spec.js')
        await loadKuroScript('renderer.js')
        if (!cancelled) await loadKuroScript('web-pet.js')
      } catch (error) {
        console.error('KuroCat renderer failed to load.', error)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    if (reactionSignal === 0) return
    window.KuroWebPet?.setPose('petHead')
    const timer = window.setTimeout(() => window.KuroWebPet?.setPose('idle'), 850)
    return () => window.clearTimeout(timer)
  }, [reactionSignal])

  useEffect(() => {
    if (!enabled || mode !== 'pet' || !window.api?.onDesktopCursor) return
    return window.api.onDesktopCursor((position) => {
      const canvas = document.getElementById('livePetCanvas')
      if (!(canvas instanceof HTMLCanvasElement)) return
      const rect = canvas.getBoundingClientRect()
      if (rect.width === 0 || rect.height === 0) return
      const cursorX = position.screenX - position.windowX
      const cursorY = position.screenY - position.windowY
      const x = (cursorX - rect.left - rect.width * 0.5) / Math.max(220, window.innerWidth * 0.42)
      const y = (cursorY - rect.top - rect.height * 0.42) / Math.max(180, window.innerHeight * 0.42)
      window.KuroWebPet?.look(x, y)
    })
  }, [enabled, mode])

  useEffect(() => {
    if (!enabled || mode !== 'pet' || !window.api?.onGlobalKeyActivity) return
    return window.api.onGlobalKeyActivity(({ type, code }) => {
      if (type === 'down') window.KuroWebPet?.keyDown(code)
      else window.KuroWebPet?.keyUp(code)
    })
  }, [enabled, mode])

  useEffect(() => {
    if (mode !== 'pet') return
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape') return
      openPanel()
    }

    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [mode, openPanel])

  return (
    <div
      className={
        'kurocat-stage stage-' + mode +
        (enabled ? '' : ' character-hidden') +
        (movieMode ? ' movie-mode' : '')
      }
    >
      <div id="petHomeMount" className="kurocat-canvas-mount">
        <div id="petCanvasBox" className="kurocat-canvas-box">
          <canvas
            id="livePetCanvas"
            width="720"
            height="640"
            aria-label="KuroCat classic black cat; press Escape to open the LUMI workbench"
          />
          {movieMode && (
            <svg className="kurocat-movie-accessories" viewBox="0 0 360 320" aria-hidden="true">
              <g fill="#17191d" stroke="#f0d891" strokeWidth="3.5">
                <path d="M136 112h43q6 0 7 7l-3 15q-1 5-7 5h-30q-6 0-7-6z" />
                <path d="M182 119q3-7 8-7h43l-3 21q-1 6-7 6h-30q-6 0-7-5z" />
                <path d="M180 120q5-4 10 0" fill="none" />
              </g>
              <g className="kurocat-popcorn-art">
                <path d="M264 210h42l-6 48h-30z" fill="#d8934c" stroke="#fff0c8" strokeWidth="3" />
                <path d="M266 224h38m-36 13h36m-34 13h32" stroke="#fff8e8" strokeWidth="5" />
                <g fill="#fff8e8">
                  <circle cx="270" cy="207" r="10" /><circle cx="284" cy="202" r="11" />
                  <circle cx="299" cy="207" r="10" />
                </g>
              </g>
            </svg>
          )}
        </div>
      </div>
      <div id="petFloatMount" hidden />
      <div id="floatingPetDock" aria-hidden="true" />
      <span id="petKeyCounter" hidden />
    </div>
  )
}
