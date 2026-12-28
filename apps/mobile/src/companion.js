// The LUMI companion on the web: the same artwork as Windows with the shared idle motion.
// Every living picture on the page, and in the small window outside it, is drawn by one loop.
import {capOf,pawPoint} from './pet-keys.js'
import '../../desktop/src/renderer/public/kurocat/pet/lumi-scene.js'
import {CompanionMotion,stillPose} from '../../desktop/src/shared/design/companion-motion.ts'
import {companions,keyboards} from '../../desktop/src/shared/design/catalog.ts'

export {companions,keyboards}
const kept=(key,list,fallback)=>{const id=localStorage.getItem(key);return list.some(x=>x.id===id)?id:fallback}
let current=kept('lumi-character',companions,'kurocat'),board=kept('lumi-keyboard',keyboards,'lavender')
let withKeyboard=localStorage.getItem('lumi-show-keyboard')!=='false',followTyping=localStorage.getItem('lumi-follow-typing')!=='false'
export const companion=()=>current
export const companionNow=()=>companions.find(c=>c.id===current)
export const keyboard=()=>board
export const keyboardShown=()=>withKeyboard
export const typingFollowed=()=>followTyping
export function chooseCompanion(id){if(companions.some(c=>c.id===id)){current=id;localStorage.setItem('lumi-character',id);cheer()}}
export function chooseKeyboard(id){if(keyboards.some(k=>k.id===id)){board=id;localStorage.setItem('lumi-keyboard',id);wake()}}
export function showKeyboard(on){withKeyboard=on;localStorage.setItem('lumi-show-keyboard',String(on));wake()}
export function setFollowTyping(on){followTyping=on;localStorage.setItem('lumi-follow-typing',String(on));if(!on){held.clear();glow={}}}

const reduced=matchMedia('(prefers-reduced-motion: reduce)')
const motion=new CompanionMotion()
let mood='idle',lastFrame=0,running=false,turn=0
export const setMood=next=>{mood=next}
/** Celebrate a finished item or answer a tap. */
export function cheer(){motion.react();wake()}
/** Lean while being carried. */
export function sway(amount){motion.sway(amount);wake()}

// ---- Typing along ----------------------------------------------------------------------
// Which key is down is only drawn. It is never kept, counted or sent, and password fields are left out.
const held=new Map();let glow={},lastKey=-1e4,paws={}
addEventListener('keydown',event=>{
  if(!followTyping||event.repeat||event.target?.type==='password'||!document.querySelector('canvas[data-pet]'))return
  const cap=capOf(event.code);if(!cap)return
  const point=pawPoint(cap),left=point.x<188
  held.set(event.code,cap.id);glow[cap.id]=1;lastKey=performance.now()
  paws={...paws,...(left?{leftPaw:point,leftPawActive:true}:{rightPaw:point,rightPawActive:true})}
  wake()
})
addEventListener('keyup',event=>held.delete(event.code))
addEventListener('blur',()=>held.clear())
function stepTyping(seconds){
  const down=new Set(held.values())
  for(const id of Object.keys(glow)){glow[id]=down.has(id)?1:glow[id]-seconds*3.8;if(glow[id]<=.01)delete glow[id]}
  if(!down.size&&performance.now()-lastKey>220)paws={}
  return {keyGlow:glow,...paws}
}

// ---- Drawing ---------------------------------------------------------------------------
/** Canvas backing stores follow the displayed size, so small portraits stay crisp. */
function fit(canvas,ratio=.8){
  const box=canvas.getBoundingClientRect(),scale=Math.min(3,canvas.ownerDocument.defaultView?.devicePixelRatio||1)
  const width=Math.max(1,Math.round(box.width*scale)),height=Math.max(1,Math.round(box.width*ratio*scale))
  if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height;return true}
  return false
}
const visible=canvas=>{const r=canvas.getBoundingClientRect(),view=canvas.ownerDocument.defaultView;return !!view&&r.width>0&&r.bottom>0&&r.top<view.innerHeight}
/** Portraits marked data-companion are alive; data-portrait and data-board ones are still pictures. */
export function drawPortraits(root=document){
  for(const canvas of root.querySelectorAll('canvas[data-portrait],canvas[data-board]')){
    if(!canvas.getClientRects().length)continue
    const id=canvas.dataset.portrait??canvas.dataset.board,resized=fit(canvas,canvas.dataset.board?94/225:.8)
    if(!resized&&canvas.dataset.drawn===id)continue
    if(canvas.dataset.board)window.LumiPetArt.drawKeyboardPreview(canvas,id);else window.LumiPetArt.drawCompanion(canvas,id,stillPose('happy'))
    canvas.dataset.drawn=id
  }
  wake()
}
// The small window has its own clock: the page may be in the background while it is in view.
const rooms=new Set([document])
export function openRoom(room){rooms.add(room);restart()}
export function closeRoom(room){rooms.delete(room);restart()}
const clockOf=()=>[...rooms].reverse().find(room=>!room.hidden&&room.defaultView)?.defaultView
function next(rest){
  const view=clockOf(),mine=++turn;if(!view){running=false;return}
  const go=()=>view.requestAnimationFrame(()=>{if(mine===turn)frame()})
  if(rest)view.setTimeout(go,rest);else go()
}
function frame(){
  const live=[...rooms].filter(room=>!room.hidden).flatMap(room=>[...room.querySelectorAll('canvas[data-companion],canvas[data-pet]')]).filter(visible)
  // No visible companion means no work at all; render() wakes it again.
  if(!live.length){running=false;return}
  const now=performance.now(),seconds=Math.min(.07,(now-lastFrame)/1000);lastFrame=now
  motion.mood=mood
  const typing=stepTyping(seconds),pose=reduced.matches?stillPose(mood):motion.step(seconds)
  for(const canvas of live){
    if('pet'in canvas.dataset){fit(canvas,320/360);window.LumiPetArt.drawScene(canvas.getContext('2d'),{...pose,...typing},current,board,false,withKeyboard,withKeyboard)}
    else{fit(canvas);window.LumiPetArt.drawCompanion(canvas,current,pose)}
  }
  const busy=!!Object.keys(glow).length||!!paws.leftPawActive||!!paws.rightPawActive
  if(reduced.matches&&!busy){running=false;return}
  // Idle breathing needs about 26 pictures a second; resting in between saves battery.
  next(motion.lively||busy?0:30)
}
export function wake(){if(running)return;running=true;lastFrame=performance.now();next(0)}
function restart(){running=false;wake()}
document.addEventListener('visibilitychange',restart)
addEventListener('scroll',wake,{passive:true,capture:true})
addEventListener('resize',()=>drawPortraits())
addEventListener('pointermove',event=>{
  if(event.pointerType!=='mouse')return
  const canvas=document.querySelector('canvas[data-pet],canvas[data-companion]')
  if(!canvas)return
  const r=canvas.getBoundingClientRect(),x=(event.clientX-r.left-r.width/2)/r.width,y=(event.clientY-r.top-r.height/2)/r.height
  // Only a nearby pointer is interesting; otherwise LUMI looks around on its own.
  motion.lookAt(Math.hypot(x,y)<1.3?{x,y}:null)
},{passive:true})

export const portrait=(id,className='')=>'<canvas class="art '+className+'" data-portrait="'+id+'" aria-hidden="true"></canvas>'
export const livingPortrait=(className='')=>'<canvas class="art '+className+'" data-companion aria-hidden="true"></canvas>'
export const keyboardPicture=id=>'<canvas class="board-art" data-board="'+id+'" aria-hidden="true"></canvas>'
