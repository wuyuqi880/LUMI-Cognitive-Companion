// LUMI outside its frame. Dragged from the companion panel, the pet stays above every page of
// LUMI. A browser cannot put it on the desktop itself, but Chrome and Edge on a computer can keep
// it in a small window above other programs (Document Picture-in-Picture).
import {cheer,closeRoom,companionNow,keyboardShown,openRoom,showKeyboard,sway,wake} from './companion.js'
import {esc,icon,toast} from './ui.js'

const PLACE='lumi-float-pet-v1',sizes=[120,160,210,270]
const saved=(()=>{try{return JSON.parse(localStorage.getItem(PLACE)??'null')??{}}catch{return {}}})()
/** x and y are shares of the free space, so the pet keeps its corner on every screen size. */
const place={out:saved.out===true,x:Number.isFinite(saved.x)?saved.x:.92,y:Number.isFinite(saved.y)?saved.y:.86,size:sizes.includes(saved.size)?saved.size:innerWidth<700?160:210}
let hooks={render:()=>{},line:()=>''},el=null,mini=null,news='',newsTimer
export const connectPet=next=>{hooks={...hooks,...next}}
/** 'home' in its panel, 'page' above the page, 'window' in the small window. */
export const petPlace=()=>mini?'window':place.out?'page':'home'
export const canLeaveBrowser=()=>'documentPictureInPicture'in window
const keep=()=>localStorage.setItem(PLACE,JSON.stringify(place))
const line=()=>news||hooks.line()

// ---- Above the page --------------------------------------------------------------------
const edge=()=>({w:Math.max(1,innerWidth-el.offsetWidth-8),h:Math.max(1,innerHeight-el.offsetHeight-(innerWidth<700?84:8))})
function settle(){if(!el)return;const {w,h}=edge();el.style.translate=Math.round(4+place.x*w)+'px '+Math.round(4+place.y*h)+'px'}
function moveTo(left,top){const {w,h}=edge();place.x=Math.min(1,Math.max(0,(left-4)/w));place.y=Math.min(1,Math.max(0,(top-4)/h));settle()}
const tool=(name,sign,label,extra='')=>'<button type="button" class="icon-btn small" data-float="'+name+'" title="'+label+'" aria-label="'+label+'"'+extra+'>'+icon(sign,16)+'</button>'
function draw(){
  if(!place.out||mini){el?.remove();el=null;return}
  const name=companionNow().name
  if(!el){
    el=document.createElement('div');el.className='float-pet';el.setAttribute('role','group')
    el.innerHTML='<div class="float-tools"></div><button type="button" class="float-body"><canvas data-pet aria-hidden="true"></canvas></button>'
    el.addEventListener('click',onTool);el.addEventListener('keydown',onKey);el.addEventListener('pointerdown',pickUp)
    document.body.append(el)
  }
  el.style.setProperty('--size',place.size+'px');el.setAttribute('aria-label',name+' beside you')
  el.querySelector('.float-body').setAttribute('aria-label',name+'. Arrow keys move it, Escape puts it back.')
  el.querySelector('.float-tools').innerHTML=(canLeaveBrowser()?tool('window','monitor','Keep above other programs'):'')+
    tool('keys','keyboard','Keyboard and mouse',' aria-pressed="'+keyboardShown()+'"')+tool('smaller','minus','Smaller',place.size===sizes[0]?' disabled':'')+tool('bigger','plus','Bigger',place.size===sizes.at(-1)?' disabled':'')+tool('home','close','Put back')
  settle();wake()
}
function onTool(event){
  const what=event.target.closest('[data-float]')?.dataset.float
  if(!what){if(event.target.closest('.float-body')&&!justMoved){cheer();el.classList.toggle('open')}return}
  if(what==='window'){void toWindow();return}
  if(what==='home'){callBack();return}
  if(what==='keys')showKeyboard(!keyboardShown())
  if(what==='smaller'||what==='bigger')place.size=sizes[Math.min(sizes.length-1,Math.max(0,sizes.indexOf(place.size)+(what==='bigger'?1:-1)))]
  keep();draw();el?.querySelector('[data-float='+what+']')?.focus()
}
function onKey(event){
  const step={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[event.key]
  if(step&&event.target.closest('.float-body')){
    event.preventDefault();const r=el.getBoundingClientRect(),far=event.shiftKey?90:24
    moveTo(r.left+step[0]*far,r.top+step[1]*far);sway(-step[0]);keep()
  }else if(event.key==='Escape'){event.preventDefault();callBack()}
}

// ---- Picking up and carrying -----------------------------------------------------------
let carry=null,justMoved=false
/** Starts from the panel or from the floating pet. A finger has to rest briefly on the panel first, so scrolling still works. */
function begin(event,fromHome){
  if(carry||event.button)return
  carry={id:event.pointerId,x:event.clientX,y:event.clientY,lastX:event.clientX,lastY:event.clientY,fromHome,touch:event.pointerType==='touch',up:false}
  justMoved=false
  // Lifting redraws the panel and takes the touched picture off the page. From then on only the picture itself is
  // certain to hear the finger, so the drag is also followed from there.
  if(carry.touch){const on=event.target;on.addEventListener('touchmove',fingerMoves,{passive:false});on.addEventListener('touchend',fingerLeaves);on.addEventListener('touchcancel',fingerLeaves)}
  if(carry.touch&&fromHome)carry.timer=setTimeout(()=>{if(carry){navigator.vibrate?.(12);lift(carry.x,carry.y)}},240)
}
function pickUp(event){if(event.target.closest('.float-body')){if(event.pointerType!=='touch')event.preventDefault();begin(event,false)}}
function lift(x,y){
  carry.up=true;justMoved=true
  if(carry.fromHome){place.out=true;draw();carry.dx=el.offsetWidth/2;carry.dy=el.offsetHeight*.55;hooks.render()}
  else{const r=el.getBoundingClientRect();carry.dx=carry.x-r.left;carry.dy=carry.y-r.top}
  el.classList.add('carried');moveTo(x-carry.dx,y-carry.dy)
}
document.addEventListener('pointerdown',event=>{if(petPlace()==='home'&&event.target.closest?.('[data-pet-home]'))begin(event,true)})
addEventListener('pointermove',event=>{
  if(!carry||event.pointerId!==carry.id)return
  const far=Math.hypot(event.clientX-carry.x,event.clientY-carry.y)
  if(!carry.up){
    // Before the pause is over, a moving finger wants to scroll.
    if(carry.touch&&carry.fromHome){if(far>8)drop();return}
    if(far<6)return
    lift(event.clientX,event.clientY)
  }
  follow(event.clientX,event.clientY)
  el.classList.toggle('leaving',canLeaveBrowser()&&!carry.touch&&outside(event))
})
function follow(x,y){
  if(x===carry.lastX&&y===carry.lastY)return
  moveTo(x-carry.dx,y-carry.dy);sway((carry.lastX-x)/16);carry.lastX=x;carry.lastY=y
}
const outside=e=>e.clientX<0||e.clientY<0||e.clientX>innerWidth||e.clientY>innerHeight
function drop(event){
  const last=carry;if(!last)return
  clearTimeout(last.timer);carry=null
  if(!last.up)return
  el?.classList.remove('carried','leaving');setTimeout(()=>{justMoved=false},60)
  if(!event){keep();return}
  // Let go beyond the edge of the browser: LUMI gets its own window. Over its own place: it goes home.
  if(!last.touch&&outside(event)&&canLeaveBrowser()){keep();void toWindow();return}
  const home=document.querySelector('[data-pet-spot]')?.getBoundingClientRect()
  if(home&&home.width&&event.clientX>home.left&&event.clientX<home.right&&event.clientY>home.top&&event.clientY<home.bottom){callBack();return}
  keep();cheer()
  if(last.fromHome&&!localStorage.getItem('lumi-float-hint')){localStorage.setItem('lumi-float-hint','1');toast(canLeaveBrowser()?'LUMI follows you from page to page. Drop it outside the browser to keep it above other programs.':'LUMI follows you from page to page.',{time:6500})}
}
addEventListener('pointerup',event=>{if(event.pointerId===carry?.id)drop(event)})
addEventListener('pointercancel',event=>{if(event.pointerId===carry?.id)drop()})
// Once lifted by a finger, the page must not scroll underneath.
function fingerMoves(event){if(!carry?.touch||!carry.up)return;event.preventDefault();const finger=event.targetTouches[0];if(finger)follow(finger.clientX,finger.clientY)}
function fingerLeaves(event){if(carry?.touch)drop(event.type==='touchend'?event.changedTouches[0]:undefined)}
document.addEventListener('touchmove',fingerMoves,{passive:false})
document.addEventListener('contextmenu',event=>{if(carry?.touch)event.preventDefault()})
addEventListener('resize',settle)

/** Takes LUMI along without dragging, for a click, a tap or the keyboard. */
export function takeAlong(){place.out=true;keep();draw();hooks.render();cheer()}
export function callBack(){
  place.out=false;keep()
  if(mini){const w=mini;mini=null;closeRoom(w.document);w.close()}
  draw();hooks.render();cheer()
}

// ---- The small window ------------------------------------------------------------------
export async function toWindow(){
  if(mini||!canLeaveBrowser())return false
  let w
  // Must come first: the browser allows it only right after a click or a drag.
  try{w=await window.documentPictureInPicture.requestWindow({width:230,height:keyboardShown()?262:240})}
  catch{place.out=true;keep();draw();hooks.render();toast('The browser did not open the small window. Try the button above LUMI.',{time:5000});return false}
  mini=w
  const page=w.document,skin=document.documentElement.dataset.skin;page.documentElement.dataset.skin=skin;page.documentElement.lang='en';page.title='LUMI'
  for(const sheet of document.styleSheets){
    try{const style=page.createElement('style');style.textContent=[...sheet.cssRules].map(rule=>rule.cssText).join('\n');page.head.append(style)}
    catch{if(sheet.href){const link=page.createElement('link');link.rel='stylesheet';link.href=sheet.href;page.head.append(link)}}
  }
  page.body.className='pet-window'
  page.body.innerHTML='<button type="button" class="float-body"><canvas data-pet aria-hidden="true"></canvas></button><button type="button" class="pet-line" title="Open LUMI"></button>'
  page.querySelector('.float-body').addEventListener('click',()=>cheer())
  page.querySelector('.pet-line').addEventListener('click',()=>window.focus())
  // Closing the small window brings LUMI back to where it was before.
  w.addEventListener('pagehide',()=>{if(mini!==w)return;mini=null;closeRoom(page);draw();hooks.render()})
  draw();openRoom(page);refreshPet();hooks.render();cheer()
  // The countdown of a focus session keeps running here while the page itself rests.
  w.setInterval(refreshPet,1000)
  return true
}
/** Called after every change, and once a second while the small window is open. */
export function refreshPet(){
  if(mini){
    mini.document.documentElement.dataset.skin=document.documentElement.dataset.skin
    const name=companionNow().name;mini.document.querySelector('.float-body').setAttribute('aria-label','Say hello to '+name)
    const text=line(),el=mini.document.querySelector('.pet-line');if(el.textContent!==text)el.textContent=text
  }
}
/** Something worth a look, such as a reminder: LUMI hops and says it for a while. */
export function petSays(text){news=text;clearTimeout(newsTimer);newsTimer=setTimeout(()=>{news='';refreshPet()},12000);refreshPet();cheer()}
export const showPet=draw

/** The spot in the panel: LUMI itself, or an empty place that calls it back. */
export function petSpot(picture,charm=''){
  const name=companionNow().name,where=petPlace()
  return where==='home'
    ?'<button type="button" class="stage" data-pet-spot data-pet-home title="Click or drag '+esc(name)+' out" aria-label="Take '+esc(name)+' along"><span class="spark a" aria-hidden="true">✦</span><span class="spark b" aria-hidden="true">✧</span>'+picture+(charm?'<span class="charm" aria-hidden="true">'+esc(charm)+'</span>':'')+'</button>'
    :'<button type="button" class="stage empty" data-pet-spot data-pet-back aria-label="Call '+esc(name)+' back"><span>'+icon('undo',20,1.8)+'Call back</span></button>'
}
export const petHint=()=>({home:'Click or drag me out',page:'Beside you on every page',window:'In its own small window'})[petPlace()]
/** Clicks inside the app markup. A click that ended a drag is not a click. */
export function petClick(d){
  if('petHome'in d){if(!justMoved)takeAlong();return true}
  if('petBack'in d){callBack();return true}
  if('petDesk'in d){if(petPlace()==='window')callBack();else if(canLeaveBrowser())void toWindow();else if(petPlace()==='page')callBack();else takeAlong();return true}
  return false
}
