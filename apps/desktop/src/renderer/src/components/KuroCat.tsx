import { useCallback, useEffect, useRef, useState } from 'react'

export type CompanionSkin = 'rabbit' | 'kurocat' | 'cloud'
export type KeyboardSkin = 'lavender' | 'matcha' | 'midnight'
export const keyboardSkins: {id:KeyboardSkin;label:string;description:string}[] = [
  {id:'lavender',label:'Lavender Cream',description:'Lavender case, cream keycaps'},
  {id:'matcha',label:'Matcha Milk',description:'Sage case, warm ivory keycaps'},
  {id:'midnight',label:'Midnight Blue',description:'Slate case, periwinkle accents'}
]

type PetMode = 'panel' | 'pet'

declare global {
  interface Window {
    KUROCAT_ASSET_BASE?: string
    LumiPetArt?: { drawPortrait:(canvas:HTMLCanvasElement,id:CompanionSkin,mood:string)=>void; drawKeyboardPreview:(canvas:HTMLCanvasElement,id:KeyboardSkin)=>void }
    KuroWebPet?: {
      setLumiAppearance:(character:CompanionSkin,keyboard:KeyboardSkin,enabled:boolean,movie:boolean,showKeyboard:boolean,showMouse:boolean)=>void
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

let enginePromise: Promise<void> | undefined
function loadEngine():Promise<void>{
  if(!enginePromise)enginePromise=(async()=>{window.KUROCAT_ASSET_BASE='kurocat/';await loadKuroScript('spec.js');await loadKuroScript('renderer.js');await loadKuroScript('lumi-scene.js');await loadKuroScript('web-pet.js')})().catch(error=>{enginePromise=undefined;throw error});
  return enginePromise
}

/** Original character artwork preview, rendered by the same art module as desktop mode. */
export function CompanionArt({character,mood='happy',fallback}:{character:CompanionSkin;mood?:string;fallback:React.ReactNode}):React.JSX.Element{
  const ref=useRef<HTMLCanvasElement>(null);const [ready,setReady]=useState(false);
  useEffect(()=>{const draw=()=>{if(ref.current&&window.LumiPetArt){window.LumiPetArt.drawPortrait(ref.current,character,mood);setReady(true)}};draw();window.addEventListener('lumi-pet-art-ready',draw);return()=>window.removeEventListener('lumi-pet-art-ready',draw)},[character,mood]);
  return <div className="lumi-art-preview"><canvas className="lumi-art-canvas" ref={ref} width={600} height={480} aria-hidden="true" style={{visibility:ready?'visible':'hidden'}}/>{!ready&&<div className="lumi-art-fallback">{fallback}</div>}</div>
}
export function KeyboardArt({keyboard}:{keyboard:KeyboardSkin}):React.JSX.Element{
  const ref=useRef<HTMLCanvasElement>(null);useEffect(()=>{const draw=()=>{if(ref.current&&window.LumiPetArt)window.LumiPetArt.drawKeyboardPreview(ref.current,keyboard)};draw();window.addEventListener('lumi-pet-art-ready',draw);return()=>window.removeEventListener('lumi-pet-art-ready',draw)},[keyboard]);
  return <canvas className="lumi-keyboard-preview" ref={ref} width={450} height={188} aria-hidden="true"/>
}

/** Hosts KuroCat's motion engine with original LUMI companion artwork. */
export function KuroCat({
  mode,
  enabled,
  movieMode,
  reactionSignal, accessory,
  character = 'kurocat', keyboard = 'lavender', followTyping = true, showKeyboard = true, showMouse = true,
  onOpenPanel
}: {
  mode: PetMode
  enabled: boolean
  movieMode: boolean
  reactionSignal: number
  accessory?: string
  character?: CompanionSkin
  keyboard?: KeyboardSkin
  followTyping?: boolean
  showKeyboard?: boolean
  showMouse?: boolean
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
    void loadEngine().catch(error=>console.error('LUMI pet renderer failed to load.',error))
  }, [])

  useEffect(() => {
    const apply=()=>window.KuroWebPet?.setLumiAppearance(character,keyboard,enabled&&mode==='pet'&&followTyping,movieMode,showKeyboard,showMouse)
    apply()
    window.addEventListener('kuro:ready',apply)
    return()=>window.removeEventListener('kuro:ready',apply)
  },[character,keyboard,enabled,mode,movieMode,followTyping,showKeyboard,showMouse])

  useEffect(() => {
    if (reactionSignal === 0) return
    window.KuroWebPet?.setPose('petHead')
    const timer = window.setTimeout(() => window.KuroWebPet?.setPose('idle'), 850)
    return () => window.clearTimeout(timer)
  }, [reactionSignal])

  // A visibility transition may delay the first animation frame. Keep the chosen
  // companion visible with its own portrait until the live renderer resumes.
  useEffect(() => {
    if (!enabled || mode !== 'pet') return
    const recover = () => {
      const canvas = document.getElementById('livePetCanvas') as HTMLCanvasElement | null
      if (!canvas || !window.LumiPetArt || !canvas.getClientRects().length) return
      const last = Number(canvas.dataset.lastFrame || 0)
      if (!last || performance.now() - last > 900) {
        window.LumiPetArt.drawPortrait(canvas, character, 'happy')
      }
    }
    const initial = window.setTimeout(recover, 300)
    const timer = window.setInterval(recover, 950)
    return () => { window.clearTimeout(initial); window.clearInterval(timer) }
  }, [enabled, mode, character])
  // Desktop pets respond to deliberate clicks and typing, not passive cursor tracking.

  useEffect(() => {
    if (!enabled || !followTyping || mode !== 'pet' || !window.api?.onGlobalKeyActivity) return
    return window.api.onGlobalKeyActivity(({ type, code }) => {
      if (type === 'down') window.KuroWebPet?.keyDown(code)
      else window.KuroWebPet?.keyUp(code)
    })
  }, [enabled, mode, followTyping])

  useEffect(() => {
    if (mode !== 'pet' || !enabled) return
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape') return
      openPanel()
    }

    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [mode, enabled, openPanel])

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
            role="button"
            tabIndex={enabled && mode==='pet' ? 0 : -1}
            aria-label="Interactive typing companion; click or press Enter to open LUMI"
            onClickCapture={event=>{if(enabled&&mode==='pet'&&event.button===0)openPanel()}}
            onKeyDown={event=>{if(enabled&&mode==='pet'&&(event.key==='Enter'||event.key===' ')){event.preventDefault();openPanel()}}}
          />{enabled&&mode==='pet'&&accessory&&<span className="daily-pet-charm" aria-label="Companion accessory">{accessory}</span>}

        </div>
      </div>
      <div id="petFloatMount" hidden />
      <div id="floatingPetDock" aria-hidden="true" />
      <span id="petKeyCounter" hidden />
    </div>
  )
}