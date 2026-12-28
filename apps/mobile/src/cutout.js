// Correcting a photo's cut-out: draw it by hand, let LUMI try again, or keep the whole picture.
// The original photo is never changed; only the sticker made from it is replaced.
import {manualCutout,preparePhoto} from '../../desktop/src/renderer/src/components/photo.ts'
import {dialogHead,esc,icon,openDialog,toast} from './ui.js'

const names={food:'Food',drink:'Drink',scenery:'Full photo'}
const blobOf=url=>{const [head,data]=url.split(',');return new Blob([Uint8Array.from(atob(data),c=>c.charCodeAt(0))],{type:head.slice(5,-7)})}
export function openCutout(ctx,record,done){
  const source=record.data.original||record.data.picture
  let points=[],drawing=false,busy='',kind=record.data.kind==='scenery'?'food':record.data.kind
  const line=()=>points.map(p=>(p.x*1000).toFixed(1)+','+(p.y*1000).toFixed(1)).join(' ')
  const outline=()=>{for(const el of d.dialog.querySelectorAll('.lasso :is(polygon,polyline)'))el.setAttribute('points',line());const go=d.dialog.querySelector('[data-apply]');if(go)go.disabled=points.length<3||!!busy}
  const d=openDialog({
    className:'cutout',label:'Adjust the cut-out',
    draw:()=>dialogHead('Adjust the cut-out','cut')+'<div class="dialog-body"><p class="muted">Draw around the subject and lift to close the line.</p><div class="lasso" data-keep><img src="'+esc(source)+'" alt="Original photo" draggable="false"><svg viewBox="0 0 1000 1000" preserveAspectRatio="none" aria-hidden="true"><polygon vector-effect="non-scaling-stroke"/><polyline vector-effect="non-scaling-stroke"/></svg></div>'+
      '<div class="inline"><div class="segments small" role="group" aria-label="What is it?">'+['food','drink'].map(k=>'<button type="button" data-kind="'+k+'" aria-pressed="'+(kind===k)+'">'+names[k]+'</button>').join('')+'</div><span class="spacer"></span><button type="button" class="btn small" data-again'+(busy?' disabled':'')+'>'+icon('undo',14)+'Draw again</button></div>'+
      (busy?'<p class="working" role="status"><i></i>'+esc(busy)+'</p>':'')+'</div>'+
      '<footer class="dialog-foot"><button type="button" class="btn" data-full'+(busy?' disabled':'')+'>Full photo</button><button type="button" class="btn" data-auto'+(busy?' disabled':'')+'>Automatic</button><button type="button" class="btn primary" data-apply'+(busy||points.length<3?' disabled':'')+'>Use outline</button></footer>',
    canClose:()=>!busy,
    onClick:async b=>{
      const a=b.dataset
      if(a.kind){kind=a.kind;d.update();return}
      if('again'in a){points=[];outline();return}
      const way='full'in a?'scenery':'auto'in a?'auto':'apply'in a?'hand':'';if(!way||busy)return
      busy=way==='auto'?'Looking for the subject on this device…':'Preparing…';d.update()
      try{
        if(way==='auto')await import('./ai.js')
        const made=way==='hand'?await manualCutout(blobOf(source),points,kind):await preparePhoto(blobOf(source),way==='auto'?kind:'scenery')
        const next={...record,updatedAt:Math.max(Date.now(),record.updatedAt+1),data:{...record.data,...made}}
        await ctx.save([next]);busy='';d.finish();done?.(next);toast(way==='scenery'?'Showing the full photo':'Cut-out updated')
      }catch(error){
        console.error('Cut-out',error);busy='';d.update();outline()
        toast(way==='auto'?'No clear subject was found. Try drawing it.':'That did not work. The saved photo is unchanged.',{error:true})
      }
    }
  })
  const pad=d.dialog.querySelector('.lasso'),at=e=>{const r=pad.getBoundingClientRect();return {x:Math.max(0,Math.min(1,(e.clientX-r.left)/r.width)),y:Math.max(0,Math.min(1,(e.clientY-r.top)/r.height))}}
  pad.addEventListener('pointerdown',e=>{if(busy||!e.isPrimary||e.button)return;e.preventDefault();pad.setPointerCapture(e.pointerId);drawing=true;points=[at(e)];outline()})
  pad.addEventListener('pointermove',e=>{if(!drawing||!e.isPrimary||points.length>=10000)return;for(const p of e.getCoalescedEvents?.()??[e])points.push(at(p));outline()})
  for(const end of ['pointerup','pointercancel'])pad.addEventListener(end,()=>{drawing=false;outline()})
}
