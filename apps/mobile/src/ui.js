// Small view helpers for the web app: escaping, icons, in-place updates, dialogs and toasts.
import {iconMarkup} from '../../desktop/src/shared/design/icons.ts'

export const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
export const icon=(name,size=18,stroke=1.9)=>iconMarkup(name,size,stroke)

export const dayDate=key=>new Date(key+'T12:00')
export const prettyDay=(value,options={weekday:'short',month:'short',day:'numeric'})=>(typeof value==='string'&&value.length===10?dayDate(value):new Date(value)).toLocaleDateString('en-US',options)
export const prettyTime=value=>new Date(value).toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit'})
export const plural=(n,one,many=one+'s')=>n+' '+(n===1?one:many)
export const minutesText=n=>{const m=Math.round(n);return m<60?m+' min':Math.floor(m/60)+' h'+(m%60?' '+m%60+' min':'')}
export const localInput=date=>{const p=n=>String(n).padStart(2,'0');return date.getFullYear()+'-'+p(date.getMonth()+1)+'-'+p(date.getDate())+'T'+p(date.getHours())+':'+p(date.getMinutes())}
export const priorityClass=p=>'pill p-'+String(p).toLowerCase().replace(' ','-')
export const errorText=err=>err instanceof Error&&err.message?err.message:'Something went wrong. Please try again.'

// ---- In-place updates ---------------------------------------------------------------
// Rendering stays "state to markup", but the page is patched instead of replaced so typed
// text, focus, scroll position, open sections and running animations survive a refresh.
const keyOf=node=>node.nodeType===1?node.getAttribute('data-key')||node.id||'':''
function syncAttributes(from,to){
  for(const {name,value} of [...to.attributes]){
    if(from.getAttribute(name)===value)continue
    from.setAttribute(name,value)
    // Properties follow only when the rendered state itself changed, never on every refresh.
    if(name==='value'&&'value'in from&&from!==document.activeElement)from.value=value
    if(name==='checked')from.checked=true
    if(name==='selected')from.selected=true
  }
  for(const {name} of [...from.attributes]){
    if(to.hasAttribute(name)||(name==='open'&&from.localName==='details'))continue
    from.removeAttribute(name)
    if(name==='checked')from.checked=false
  }
}
function patchNode(from,to){
  if(from.nodeType!==1){if(from.nodeValue!==to.nodeValue)from.nodeValue=to.nodeValue;return}
  if(from.hasAttribute('data-keep')&&to.hasAttribute('data-keep'))return
  if(from.localName==='textarea'){
    if(from.defaultValue!==to.defaultValue){from.defaultValue=to.defaultValue;if(from!==document.activeElement)from.value=to.defaultValue}
    syncAttributes(from,to);return
  }
  syncAttributes(from,to)
  patchChildren(from,to)
}
function patchChildren(from,to){
  const keyed=new Map()
  for(const child of from.childNodes){const k=keyOf(child);if(k)keyed.set(k,child)}
  let cursor=from.firstChild
  for(const next of [...to.childNodes]){
    const k=keyOf(next)
    let match=k?keyed.get(k):cursor
    while(!k&&match&&keyOf(match))match=match.nextSibling
    if(match&&match.nodeName===next.nodeName){
      if(match===cursor)cursor=cursor.nextSibling
      else from.insertBefore(match,cursor)
      patchNode(match,next)
    }else from.insertBefore(next,cursor)
  }
  while(cursor){const gone=cursor;cursor=cursor.nextSibling;if(!(gone.nodeType===1&&gone.hasAttribute('data-persist')))gone.remove()}
}
export function patch(root,html){
  const template=document.createElement('template')
  template.innerHTML=html
  patchChildren(root,template.content)
}

// ---- Feedback and dialogs ------------------------------------------------------------
let toastTimer
export function toast(text,{action,onAction,error=false,time=3200}={}){
  let el=document.getElementById('lumi-toast')
  if(!el){el=document.createElement('div');el.id='lumi-toast';el.setAttribute('role','status');el.setAttribute('data-persist','');document.body.append(el)}
  // A dialog sits in the top layer, so feedback must live inside it to stay visible.
  const host=[...document.querySelectorAll('dialog[open]')].at(-1)??document.body
  if(el.parentNode!==host)host.append(el)
  el.className='toast'+(error?' error':'')
  el.innerHTML='<span>'+esc(text)+'</span>'+(action?'<button type="button">'+esc(action)+'</button>':'')
  if(action)el.querySelector('button').onclick=()=>{hideToast();onAction()}
  void el.offsetWidth;el.classList.add('show')
  clearTimeout(toastTimer);toastTimer=setTimeout(hideToast,action?Math.max(time,6000):time)
}
export function hideToast(){clearTimeout(toastTimer);document.getElementById('lumi-toast')?.classList.remove('show')}

/** Opens a themed modal. `draw()` returns markup; call the returned `update()` after a state change. */
export function openDialog({className='',label,draw,onClick,onSubmit,onInput,onClose,canClose=()=>true}){
  const returnFocus=document.activeElement
  const dialog=document.createElement('dialog')
  dialog.className='dialog '+className
  dialog.setAttribute('aria-label',label)
  document.body.append(dialog)
  let closed=false
  const update=()=>{if(!closed)patch(dialog,draw())}
  const finish=()=>{
    if(closed)return
    closed=true
    const toastEl=dialog.querySelector('#lumi-toast');if(toastEl)document.body.append(toastEl)
    dialog.close();dialog.remove();onClose?.()
    if(returnFocus instanceof HTMLElement&&returnFocus.isConnected)returnFocus.focus({preventScroll:true})
  }
  const close=()=>{if(canClose())finish()}
  dialog.addEventListener('cancel',event=>{event.preventDefault();close()})
  dialog.addEventListener('click',event=>{
    if(event.target===dialog){close();return}
    const button=event.target.closest('button')
    if(button?.hasAttribute('data-close')){close();return}
    if(button)void onClick?.(button,event)
  })
  dialog.addEventListener('submit',event=>{event.preventDefault();void onSubmit?.(event.target,event.submitter)})
  if(onInput)dialog.addEventListener('input',event=>onInput(event.target,event))
  if(onInput)dialog.addEventListener('change',event=>onInput(event.target,event))
  update();dialog.showModal()
  return {dialog,update,close,finish}
}
export const dialogHead=(title,iconName,closeLabel='Close')=>'<header class="dialog-head"><h2>'+(iconName?icon(iconName,21):'')+'<span>'+esc(title)+'</span></h2><button type="button" class="icon-btn" data-close aria-label="'+closeLabel+'">'+icon('close',19)+'</button></header>'

/** Yes/no question in the app's own style. Resolves to true only for the confirming button. */
export function ask({title,text,confirm='Confirm',danger=false}){
  return new Promise(resolve=>{
    let answer=false
    const d=openDialog({
      className:'ask',label:title,
      draw:()=>dialogHead(title)+'<div class="dialog-body"><p>'+esc(text)+'</p></div><footer class="dialog-foot"><button type="button" class="btn" data-close>Cancel</button><button type="button" class="btn '+(danger?'danger':'primary')+'" data-yes autofocus>'+esc(confirm)+'</button></footer>',
      onClick:button=>{if(button.hasAttribute('data-yes')){answer=true;d.finish()}},
      onClose:()=>resolve(answer)
    })
  })
}
