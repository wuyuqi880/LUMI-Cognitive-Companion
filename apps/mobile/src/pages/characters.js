// Companion collection: the same page as on Windows, with what a browser can really do.
import {mobileGrowth} from '../daily-tools.js'
import {chooseCompanion,chooseKeyboard,companion,companions,keyboard,keyboardPicture,keyboards,keyboardShown,portrait,setFollowTyping,showKeyboard,typingFollowed} from '../companion.js'
import {canLeaveBrowser,petPlace,showPet} from '../float-pet.js'
import {esc,icon} from '../ui.js'

const tick=(name,on,label)=>'<label class="tick"><input type="checkbox" data-pet-option="'+name+'"'+(on?' checked':'')+'>'+label+'</label>'
export function charactersPage(ctx){
  const growth=mobileGrowth(ctx.records()),where=petPlace()
  return '<div class="collection">'+companions.map(c=>'<button type="button" class="card" data-choose-companion="'+c.id+'" aria-pressed="'+(c.id===companion())+'"><span class="picture">'+portrait(c.id)+'</span><strong>'+esc(c.name)+'</strong><small>'+esc(c.about)+'</small>'+(c.id===companion()?'<em>'+icon('tick',14,2.6)+'With you now</em>':'')+'</button>').join('')+'</div>'+
    '<div class="collection-head"><div><h2>Keyboard collection</h2><p class="muted">LUMI types along while you write inside LUMI. LUMI for Windows also follows other programs.</p></div>'+tick('typing',typingFollowed(),'Follow typing')+tick('keyboard',keyboardShown(),'Show keyboard and mouse')+'</div>'+
    '<div class="collection boards">'+keyboards.map(k=>'<button type="button" class="card" data-choose-keyboard="'+k.id+'" aria-pressed="'+(k.id===keyboard())+'">'+keyboardPicture(k.id)+'<strong>'+esc(k.name)+'</strong><small>'+esc(k.about)+'</small></button>').join('')+'</div>'+
    '<button type="button" class="btn primary wide" data-pet-desk>'+icon('monitor',18)+(where==='home'||(where==='page'&&canLeaveBrowser())?'Try desktop pet':'Call LUMI back')+'</button>'+
    '<section class="card"><header class="card-head">'+icon('star',22,1.8)+'<h2>Growing together</h2></header><div class="growth-card">'+(growth.enabled?'<p class="muted">Level '+growth.level+' · '+growth.points+' stars. '+(growth.next?'Next accessory at '+growth.next+' stars.':'Every accessory is unlocked.')+'</p>':'<p class="muted">Finished tasks and habits can earn stars and small accessories.</p>')+'<button type="button" class="btn soft" data-open-growth>'+icon('star',16)+(growth.enabled?'Accessories and growth':'Turn on companion growth')+'</button></div></section>'
}
export function charactersClick(b,ctx){
  const d=b.dataset
  if(d.chooseCompanion){chooseCompanion(d.chooseCompanion);showPet();ctx.render();return true}
  if(d.chooseKeyboard){chooseKeyboard(d.chooseKeyboard);ctx.render();return true}
  if('openGrowth'in d){ctx.openTool('growth');return true}
  return false
}
export function charactersChange(target,ctx){
  const option=target.dataset?.petOption;if(!option)return false
  if(option==='typing')setFollowTyping(target.checked);else showKeyboard(target.checked)
  showPet();ctx.render();return true
}
