// The LUMI companion on the web: the same artwork as Windows with the shared idle motion.
import '../../desktop/src/renderer/public/kurocat/pet/lumi-scene.js'
import {CompanionMotion,stillPose} from '../../desktop/src/shared/design/companion-motion.ts'

export const companions=[
  {id:'rabbit',name:'Bunny Bot',about:'A pearl-shelled robot who likes tidy lists.'},
  {id:'kurocat',name:'Star Cat',about:'A quiet charcoal cat who keeps you company at night.'},
  {id:'cloud',name:'Mochi Cloud',about:'A soft little cloud with a star tucked in one side.'}
]
let current=companions.some(c=>c.id===localStorage.getItem('lumi-character'))?localStorage.getItem('lumi-character'):'kurocat'
export const companion=()=>current
export function chooseCompanion(id){if(companions.some(c=>c.id===id)){current=id;localStorage.setItem('lumi-character',id);cheer()}}

const reduced=matchMedia('(prefers-reduced-motion: reduce)')
const motion=new CompanionMotion()
let mood='idle',lastFrame=0,lastDraw=0,running=false
export const setMood=next=>{mood=next}
/** Celebrate a finished item or answer a tap. */
export function cheer(){motion.react();wake()}

/** Canvas backing stores follow the displayed size, so small portraits stay crisp. */
function fit(canvas){
  const box=canvas.getBoundingClientRect(),scale=Math.min(3,window.devicePixelRatio||1)
  const width=Math.max(1,Math.round(box.width*scale)),height=Math.max(1,Math.round(box.width*.8*scale))
  if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height;return true}
  return false
}
const visible=canvas=>{const r=canvas.getBoundingClientRect();return r.width>0&&r.bottom>0&&r.top<innerHeight}
/** Portraits marked data-companion are alive; data-portrait ones are still pictures. */
export function drawPortraits(root=document){
  for(const canvas of root.querySelectorAll('canvas[data-portrait]')){
    if(!canvas.getClientRects().length)continue
    const id=canvas.dataset.portrait,resized=fit(canvas)
    if(resized||canvas.dataset.drawn!==id){window.LumiPetArt.drawCompanion(canvas,id,stillPose('happy'));canvas.dataset.drawn=id}
  }
  wake()
}
function frame(now){
  const live=[...document.querySelectorAll('canvas[data-companion]')].filter(visible)
  // No visible companion or a hidden page means no work at all; render() wakes it again.
  if(!live.length||document.hidden){running=false;return}
  requestAnimationFrame(frame)
  const seconds=(now-lastFrame)/1000
  if(!motion.lively&&now-lastDraw<38)return
  lastFrame=now;lastDraw=now
  motion.mood=mood
  const pose=reduced.matches?stillPose(mood):motion.step(seconds)
  for(const canvas of live){fit(canvas);window.LumiPetArt.drawCompanion(canvas,current,pose)}
  if(reduced.matches)running=false
}
export function wake(){if(running)return;running=true;lastFrame=performance.now();requestAnimationFrame(frame)}
document.addEventListener('visibilitychange',()=>{if(!document.hidden)wake()})
addEventListener('scroll',wake,{passive:true,capture:true})
addEventListener('resize',()=>drawPortraits())
addEventListener('pointermove',event=>{
  if(event.pointerType!=='mouse')return
  const canvas=document.querySelector('canvas[data-companion]')
  if(!canvas)return
  const r=canvas.getBoundingClientRect(),x=(event.clientX-r.left-r.width/2)/r.width,y=(event.clientY-r.top-r.height/2)/r.height
  // Only a nearby pointer is interesting; otherwise LUMI looks around on its own.
  motion.lookAt(Math.hypot(x,y)<1.3?{x,y}:null)
},{passive:true})

export const portrait=(id,className='')=>'<canvas class="art '+className+'" data-portrait="'+id+'" aria-hidden="true"></canvas>'
export const livingPortrait=(className='')=>'<canvas class="art '+className+'" data-companion aria-hidden="true"></canvas>'
