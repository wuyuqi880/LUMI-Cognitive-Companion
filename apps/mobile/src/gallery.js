// Full-screen fan of a day's original photos: swipe, arrows, wheel, or let it play.
import {PhotoZoom} from '../../desktop/src/renderer/src/components/photo-zoom.ts'
import {openCutout} from './cutout.js'
import {esc,icon,openDialog,ask,toast} from './ui.js'

export function showGallery(ctx,items,index=0,from){
  let playing=false,timer,startX=0,lastWheel=0,editing=false,zoom
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches
  const offsetOf=i=>{let o=(i-index+items.length)%items.length;if(o>items.length/2)o-=items.length;return o}
  const stop=()=>{playing=false;clearInterval(timer)}
  const move=n=>{zoom.reset();index=(index+n+items.length)%items.length;editing=false;view.update()}
  const view=openDialog({
    className:'gallery',label:'Photos',
    draw:()=>{
      const now=items[index],many=items.length>1
      return '<header class="gallery-bar"><strong>'+esc(now.data.caption||'')+'</strong><button type="button" class="icon-btn" data-close aria-label="Close photos">'+icon('close',20)+'</button></header>'+
        '<div class="gallery-stage">'+items.map((r,i)=>{const o=offsetOf(i);return Math.abs(o)>2?'':'<button type="button" class="'+(o===0?'current':'')+'" data-index="'+i+'" data-key="fan-'+esc(r.id)+'" style="--offset:'+o+';z-index:'+(5-Math.abs(o))+'" aria-label="Photo '+(i+1)+' of '+items.length+'"><img src="'+esc(r.data.original||r.data.picture)+'" alt="'+esc(r.data.caption||'Original photo')+'" draggable="false"></button>'}).join('')+'</div>'+
        (editing?'<form id="caption-form" class="inline"><input name="caption" maxlength="120" value="'+esc(now.data.caption)+'" placeholder="Add a caption" aria-label="Caption" autofocus><button class="btn primary">Save</button></form>':'')+
        '<footer class="gallery-foot">'+(many?'<button type="button" class="icon-btn" data-prev aria-label="Previous photo">'+icon('chevron-left',20)+'</button><button type="button" class="btn" data-play aria-pressed="'+playing+'">'+icon(playing?'stop':'play',15)+(playing?'Pause':'Play')+'</button><button type="button" class="icon-btn" data-next aria-label="Next photo">'+icon('chevron-right',20)+'</button>':'')+
        '<span class="spacer"></span><button type="button" class="icon-btn zoom-btn" data-zoom="out" aria-label="Zoom out" title="Zoom out">'+icon('minus',18)+'</button><button type="button" class="icon-btn zoom-btn" data-zoom="in" aria-label="Zoom in" title="Zoom in (or double-click)">'+icon('plus',18)+'</button><button type="button" class="icon-btn" data-cut aria-label="Adjust the cut-out" title="Adjust the cut-out">'+icon('cut',18)+'</button><button type="button" class="icon-btn" data-caption aria-label="Edit caption" title="Caption">'+icon('edit',18)+'</button><button type="button" class="icon-btn danger" data-delete aria-label="Delete photo" title="Delete">'+icon('trash',18)+'</button></footer>'
    },
    onClick:async button=>{
      const d=button.dataset
      if('prev'in d)move(-1)
      if('next'in d)move(1)
      if('index'in d&&Number(d.index)!==index&&!zoom.moved){zoom.reset();index=Number(d.index);view.update()}
      if(d.zoom)zoom.by(d.zoom==='in'?1.6:1/1.6)
      if('cut'in d){stop();zoom.reset();view.update();openCutout(ctx,items[index],next=>{items=items.map(r=>r.id===next.id?next:r);view.update()})}
      if('play'in d){zoom.reset();if(playing)stop();else{playing=true;timer=setInterval(()=>move(1),1800)}view.update()}
      if('caption'in d){stop();editing=!editing;view.update();view.dialog.querySelector('[name=caption]')?.focus()}
      if('delete'in d){
        stop();view.update()
        const gone=items[index]
        if(!await ask({title:'Delete this photo?',text:'It is removed from this device, and from your other devices the next time you sync.',confirm:'Delete photo',danger:true}))return
        await ctx.remove([gone]);items=items.filter(r=>r.id!==gone.id)
        if(!items.length){view.finish();toast('Photo deleted');return}
        index=Math.min(index,items.length-1);view.update();toast('Photo deleted')
      }
    },
    onSubmit:async form=>{
      const caption=String(new FormData(form).get('caption')).trim(),current=items[index]
      const next={...current,updatedAt:Math.max(Date.now(),current.updatedAt+1),data:{...current.data,caption}}
      await ctx.save([next]);items=items.map(r=>r.id===next.id?next:r);editing=false;view.update();toast('Caption saved')
    },
    onClose:()=>{stop();zoom.destroy()}
  })
  const stage=view.dialog
  // Pinch, double-tap or Ctrl + wheel look closely at the picture in front; looking closely stops the slideshow.
  zoom=new PhotoZoom(stage.querySelector('.gallery-stage'),()=>stage.querySelector('.current'),zoomed=>{if(zoomed&&playing){stop();view.update()}})
  // The sheet grows out of the photo that was tapped.
  if(from&&!reduced)stage.style.setProperty('--from-x',(from.x+from.width/2-innerWidth/2)+'px'),stage.style.setProperty('--from-y',(from.y+from.height/2-innerHeight/2)+'px')
  stage.addEventListener('touchstart',e=>{startX=e.changedTouches[0].clientX},{passive:true})
  stage.addEventListener('touchend',e=>{const dx=e.changedTouches[0].clientX-startX;if(Math.abs(dx)>40&&items.length>1&&!zoom.zoomed&&!zoom.moved&&!e.touches.length){stop();move(dx<0?1:-1)}},{passive:true})
  stage.addEventListener('wheel',e=>{const now=Date.now();if(items.length>1&&now-lastWheel>140&&Math.abs(e.deltaX||e.deltaY)>8){lastWheel=now;stop();move((e.deltaX||e.deltaY)>0?1:-1)}},{passive:true})
  stage.addEventListener('keydown',e=>{if(e.target.matches('input'))return;if(e.key==='ArrowLeft'){stop();move(-1)}if(e.key==='ArrowRight'){stop();move(1)}})
}
