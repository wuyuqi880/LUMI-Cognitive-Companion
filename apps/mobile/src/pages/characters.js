// Companion collection, growth accessories, and an honest note about what needs Windows.
import {mobileGrowth} from '../daily-tools.js'
import {chooseCompanion,companion,companions,cheer,livingPortrait,portrait} from '../companion.js'
import {esc,icon} from '../ui.js'

export function charactersPage(ctx){
  const growth=mobileGrowth(ctx.records()),current=companions.find(c=>c.id===companion())
  return '<section class="card hero"><button type="button" class="stage" data-pet-lumi aria-label="Say hello to '+esc(current.name)+'">'+livingPortrait()+(growth.charm?'<span class="charm" aria-hidden="true">'+esc(growth.charm)+'</span>':'')+'</button><div><h2>'+esc(current.name)+'</h2><p>'+esc(current.about)+'</p>'+
    (growth.enabled?'<p class="muted">Level '+growth.level+' · '+growth.points+' stars. '+(growth.next?'Next accessory at '+growth.next+' stars.':'Every accessory is unlocked.')+'</p><button type="button" class="btn soft" data-open-growth>'+icon('star',16)+'Accessories and growth</button>':'<button type="button" class="btn soft" data-open-growth>'+icon('star',16)+'Turn on companion growth</button>')+'</div></section>'+
    '<div class="collection">'+companions.map(c=>'<button type="button" class="card" data-choose-companion="'+c.id+'" aria-pressed="'+(c.id===companion())+'">'+portrait(c.id)+'<strong>'+esc(c.name)+'</strong><small>'+esc(c.about)+'</small>'+(c.id===companion()?'<em>'+icon('tick',14,2.6)+'With you now</em>':'')+'</button>').join('')+'</div>'+
    '<section class="card platform-note">'+icon('monitor',22,1.8)+'<div><h3>More on Windows</h3><p>The floating desktop pet, the three keyboards and typing reactions need LUMI for Windows, because a web page cannot leave its tab or see other apps.</p></div></section>'
}
export function charactersClick(b,ctx){
  const d=b.dataset
  if(d.chooseCompanion){chooseCompanion(d.chooseCompanion);ctx.render();return true}
  if('petLumi'in d){cheer();return true}
  if('openGrowth'in d){ctx.openTool('growth');return true}
  return false
}
