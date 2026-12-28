// The dark focus room. The timer keeps running from its saved end time, not from this page.
import {focusRemaining} from '../task-records.mjs'
import {livingPortrait,setMood,cheer} from '../companion.js'
import {dialogHead,icon,openDialog} from '../ui.js'

const lights=[['studio','Soft white'],['amber','Warm amber'],['moon','Moonlight'],['off','Lights off']]
const presets=[15,25,50]
let minutes=25,immersive=false,menu=false
let light=lights.some(l=>l[0]===localStorage.getItem('lumi.focusLighting'))?localStorage.getItem('lumi.focusLighting'):'studio'

export function focusView(f,now=Date.now()){
  const remaining=focusRemaining(f,now),running=!!f.until&&remaining>0,paused=!f.until&&!!f.paused,ended=!!f.until&&remaining===0
  const shown=running||paused||ended?remaining:minutes*60
  return {
    running,paused,ended,clock:String(Math.floor(shown/60)).padStart(2,'0')+':'+String(shown%60).padStart(2,'0'),
    status:running?'Focusing':paused?'Paused':ended?'Session complete':'Focus room',
    line:ended?'Time for a little break.':paused?'Take your time.':running?'One thing at a time.':'Ready when you are.'
  }
}
const round=(action,name,label,extra='')=>'<button type="button" class="round '+extra+'" data-focus="'+action+'" aria-label="'+label+'" title="'+label+'">'+icon(name,21,2)+'</button>'
const pauseGlyph='<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round"><path d="M9 6v12M15 6v12"/></svg>'

export function focusPage(ctx){
  const v=focusView(ctx.focusState()),custom=!presets.includes(minutes)
  setMood(v.running?'focus':'idle')
  return '<section class="focus-room light-'+light+(v.running?' running':'')+(immersive?' immersive':'')+'" aria-label="Focus timer"><div class="lamp" aria-hidden="true"></div><div class="beam" aria-hidden="true"></div>'+
    '<header><span class="focus-status"><i></i><b id="focus-status">'+v.status+'</b></span><button type="button" class="ghost" data-immersive>'+icon(immersive?'shrink':'expand',15)+(immersive?'Exit full screen':'Full screen')+'</button></header>'+
    '<div class="clock-core"><div class="clock" id="focus-clock" role="timer" aria-label="'+v.clock+'">'+v.clock+'</div><p id="focus-line">'+v.line+'</p></div>'+
    '<div class="focus-controls">'+(v.running||v.paused?'':'<div class="presets">'+presets.map(m=>'<button type="button" data-minutes="'+m+'" aria-pressed="'+(minutes===m)+'">'+m+' min</button>').join('')+'<button type="button" data-custom-minutes aria-haspopup="dialog" aria-pressed="'+custom+'">'+(custom?minutes+' min':'Custom')+icon('chevron-down',13,2.4)+'</button></div>')+
    '<div class="focus-actions">'+(v.running||v.paused
      ?round('reset','close','Cancel focus','cancel')+(v.running?'<button type="button" class="round go" data-focus="pause" aria-label="Pause" title="Pause">'+pauseGlyph+'</button>':round('resume','play','Resume','go'))+round('finish','tick','Finish now','confirm')
      :round('start','play','Start focus','go'))+'</div></div>'+
    '<footer><button type="button" class="focus-pet" data-light-menu aria-haspopup="menu" aria-expanded="'+menu+'" aria-label="Lighting">'+livingPortrait()+'</button><span>LUMI is here with you.</span>'+
    (menu?'<div class="light-menu" role="menu"><strong>Lighting</strong>'+lights.map(([id,label])=>'<button type="button" role="menuitemradio" aria-checked="'+(light===id)+'" data-light="'+id+'"><i class="'+id+'"></i>'+label+(light===id?icon('tick',14,2.6):'')+'</button>').join('')+'</div>':'')+'</footer></section>'
}
/** Called four times a second while the page is open; touches only the changing text. */
export function tickFocus(ctx){
  const clock=document.getElementById('focus-clock');if(!clock)return
  const v=focusView(ctx.focusState())
  if(clock.textContent!==v.clock){clock.textContent=v.clock;clock.setAttribute('aria-label',v.clock)}
  if(document.getElementById('focus-status').textContent!==v.status){if(v.ended)cheer();ctx.render()}
}

function openWheel(ctx){
  const row=44
  let value=minutes
  const use=()=>{minutes=value;d.finish();ctx.render()}
  const d=openDialog({
    className:'wheel-dialog',label:'Focus length',
    draw:()=>dialogHead('Focus length','clock')+'<div class="wheel-shell"><div class="wheel-line" aria-hidden="true"></div><div class="wheel" tabindex="0" role="spinbutton" aria-label="Minutes" aria-valuemin="1" aria-valuemax="180">'+Array.from({length:180},(_,i)=>'<div>'+(i+1)+'</div>').join('')+'</div><span>min</span></div><footer class="dialog-foot"><button type="button" class="btn" data-close>Cancel</button><button type="button" class="btn primary" data-set></button></footer>',
    onClick:b=>{if('set'in b.dataset)use()}
  })
  const el=d.dialog.querySelector('.wheel'),smooth=!matchMedia('(prefers-reduced-motion: reduce)').matches
  const to=(n,animate=smooth)=>el.scrollTo({top:(Math.max(1,Math.min(180,n))-1)*row,behavior:animate?'smooth':'instant'})
  const mark=()=>{
    ;[...el.children].forEach((c,i)=>c.classList.toggle('on',i===value-1))
    el.setAttribute('aria-valuenow',value);d.dialog.querySelector('[data-set]').textContent='Set '+value+' min'
  }
  to(value,false);mark();el.focus()
  el.addEventListener('scroll',()=>{const n=Math.max(1,Math.min(180,Math.round(el.scrollTop/row)+1));if(n!==value){value=n;mark()}},{passive:true})
  el.addEventListener('click',e=>{const i=[...el.children].indexOf(e.target);if(i>=0)to(i+1)})
  el.addEventListener('keydown',e=>{
    const jump={ArrowUp:-1,ArrowDown:1,PageUp:-10,PageDown:10}[e.key]
    if(jump){e.preventDefault();to(value+jump,false)}
    else if(e.key==='Home'||e.key==='End'){e.preventDefault();to(e.key==='Home'?1:180,false)}
    else if(e.key==='Enter'){e.preventDefault();use()}
  })
}
export async function focusClick(b,ctx){
  const d=b.dataset
  if(d.minutes){minutes=Number(d.minutes);ctx.render();return true}
  if('customMinutes'in d){openWheel(ctx);return true}
  if(d.focus){await ctx.controlFocus(d.focus,d.focus==='start'?minutes*60:undefined);return true}
  if('immersive'in d){
    immersive=!immersive;ctx.render()
    // Real full screen where the browser allows it; the in-page version works everywhere else.
    try{
      if(immersive)await document.documentElement.requestFullscreen?.()
      else if(document.fullscreenElement)await document.exitFullscreen()
    }catch{/* Not available, for example in iPhone Safari. */}
    return true
  }
  if('lightMenu'in d){menu=!menu;ctx.render();return true}
  if(d.light){light=d.light;localStorage.setItem('lumi.focusLighting',light);menu=false;ctx.render();return true}
  return false
}
export function leaveFocus(){
  immersive=false;menu=false;setMood('idle')
  if(document.fullscreenElement)void document.exitFullscreen().catch(()=>{})
}
document.addEventListener('fullscreenchange',()=>{
  // Esc leaves browser full screen without a click, so the page follows it.
  if(!document.fullscreenElement&&immersive){immersive=false;dispatchEvent(new Event('lumi-render'))}
})
