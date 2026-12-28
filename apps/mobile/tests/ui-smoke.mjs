// Drives the built web app at computer, tablet and phone sizes with an empty profile and
// synthetic records. Nothing leaves this computer.
//   npm run build && npm run test:ui            every step
//   npm run test:ui -- letter photos            chosen steps
import assert from 'node:assert/strict'
import {openLumi,pause} from './ui/harness.mjs'
import {dayKey,daysFromNow,drawnPhotos,everydayRecords} from './ui/records.mjs'

const tabs=['today','calendar','tasks','focus','life','journal','reminders','reasoning','characters','settings','more']
const today=dayKey(new Date()),fill=async l=>{await l.put('Promise.resolve('+JSON.stringify(everydayRecords())+')');await l.put(drawnPhotos(today,dayKey(daysFromNow(-2))))}
const phone=l=>l.screen(390,844),computer=l=>l.screen(1440,900)

/** Nothing may stick out of the page, and on touch screens nothing may be too small to hit. */
async function fits(l,where){
  const seen=await l.run(`(()=>{
    const main=document.querySelector('.main'),touch=matchMedia('(pointer:coarse)').matches,box=e=>(e.closest('.search')??e).getBoundingClientRect(),name=e=>[e.className||e.localName,e.name||e.dataset?.book||'',(e.textContent||e.placeholder||'').trim().slice(0,24),Math.round(box(e).width)+'x'+Math.round(box(e).height)].join(' ')
    const scrolls='.board,.segments,.beam,.day-chips,.stack-photos,.wheel,.paper-tools,.paper-frame'
    return {sideways:Math.max(document.documentElement.scrollWidth-innerWidth,main.scrollWidth-main.clientWidth),
      outside:[...main.querySelectorAll('*')].filter(e=>box(e).width&&box(e).right>box(main).right+1.5&&!e.closest(scrolls)&&getComputedStyle(e).position!=='absolute').slice(0,4).map(name),
      small:touch?[...main.querySelectorAll('button,select,a,input:not([type=checkbox],[type=radio],[type=range])')].filter(e=>box(e).width&&box(e).height<36&&!e.matches('.check,.task-name')).slice(0,4).map(name):[]}
  })()`)
  assert.ok(seen.sideways<=0&&!seen.outside.length&&!seen.small.length,where+': '+JSON.stringify(seen))
}

const steps={
  async layout(l){
    await fill(l);let count=0
    for(const skin of ['stationery','refined'])for(const [w,h,touch] of [[320,568,true],[390,844,true],[844,390,true],[768,1024,true],[1024,768,true],[1024,700,false],[1440,900,false],[1920,1080,false]]){
      await l.screen(w,h,touch);await l.run('localStorage.setItem("lumi-ui-skin","'+skin+'")');await l.reload()
      for(const tab of tabs){
        await l.go(tab);await fits(l,[skin,w,tab].join(' '));count++
        for(const view of await l.run('[...document.querySelectorAll(".main .segments button:not([aria-pressed=true])")].map(b=>b.textContent.trim())')){
          await l.run('[...document.querySelectorAll(".main .segments button")].find(b=>b.textContent.trim()==='+JSON.stringify(view)+')?.click()');await l.rest()
          await fits(l,[skin,w,tab,view].join(' '));count++
        }
      }
      await l.go('today');await l.picture('today-'+skin+'-'+w)
    }
    return count+' views at 8 sizes in 2 skins'
  },
  async empty(l){
    for(const size of [phone,computer]){await size(l);await l.reload();for(const tab of tabs){await l.go(tab);await fits(l,'empty '+tab);assert.ok((await l.text('.main')).trim().length>20,'an empty '+tab+' page explains itself')}}
  },
  async letter(l){
    await fill(l);await phone(l);await l.go('journal');await l.reload();await l.until('!!document.querySelector(".journal-photo img")')
    // A tap on the page opens the matching field; typing shows on the page at once.
    await l.tap('.journal-text-box.kind-title');assert.equal(await l.run('document.activeElement.name'),'title')
    await l.type('Lake day');assert.equal(await l.run('document.querySelector(".journal-title").value'),'Lake day')
    await l.run('document.activeElement.blur();document.querySelector("#paper-host").scrollIntoView({block:"center"})');await pause(250)
    // One finger moves a photo; the page behind it stays where it is.
    const spot='[document.querySelector(".journal-photo").style.left,scrollY]',before=await l.run(spot),c=await l.centre('.journal-photo')
    await l.swipe([c[0],c[1]],[c[0]+90,c[1]-70]);const after=await l.run(spot);assert.notEqual(after[0],before[0]);assert.equal(after[1],before[1])
    // Two fingers zoom in.
    const zoom='Number(document.querySelector(".journal-paper").style.transform.match(/scale\\(([\\d.]+)/)[1])',small=await l.run(zoom),f=await l.centre('.paper-frame')
    await l.pinch([f[0],f[1]],70);assert.ok(await l.run(zoom)>small*1.8,'pinch zooms the letter');await l.tap('[data-do=fit]')
    // Another text box, undo and redo.
    const boxes='document.querySelectorAll(".journal-text-box").length';await l.tap('.journal-add-text');assert.equal(await l.run(boxes),3)
    await l.tap('[data-do=undo]');assert.equal(await l.run(boxes),2);await l.tap('[data-do=redo]');assert.equal(await l.run(boxes),3)
    // An unsaved letter survives closing the tab.
    await pause(600);await l.reload();assert.equal(await l.run('document.querySelector("#journal-form [name=title]").value'),'Lake day');assert.equal(await l.get('journal:'+today),null)
    // A save that fails keeps the letter and says so; the next one works.
    await l.run('window.__put=IDBObjectStore.prototype.put;IDBObjectStore.prototype.put=function(){this.transaction.abort()};document.querySelector("#journal-form").requestSubmit()')
    await l.until('document.querySelector("#letter-status").textContent.includes("Not saved")');assert.equal(await l.run('document.querySelector("#journal-form [name=title]").value'),'Lake day')
    await l.run('IDBObjectStore.prototype.put=window.__put;document.querySelector("#journal-form").requestSubmit()');await l.until('document.querySelector("#letter-status").textContent===""')
    const saved=await l.get('journal:'+today);assert.equal(saved.data.title,'Lake day');assert.ok(Object.keys(saved.data.layout.photos).length);await l.picture('letter')
  },
  async photos(l){
    await fill(l);await phone(l);await l.go('life');await l.reload();await l.run('document.querySelector(".photo-grid").scrollIntoView({block:"center"})')
    await l.click('.photo-grid button');await l.until('!!document.querySelector(".gallery-stage .current img")');await l.rest()
    const stage=await l.centre('.gallery-stage'),[x,y]=stage,zoom='Number(getComputedStyle(document.querySelector(".gallery-stage")).getPropertyValue("--zoom")||1)',shown='document.querySelector(".gallery-stage .current").getAttribute("aria-label")'
    const first=await l.run(shown);await l.pinch([x,y],55);assert.ok(await l.run(zoom)>1.8,'pinch zooms the photo')
    await l.swipe([x+60,y],[x-60,y]);assert.equal(await l.run(shown),first,'a drag on a zoomed photo moves the picture')
    for(let i=0;i<2;i++){await l.fingers('touchStart',[[x,y]]);await pause(20);await l.fingers('touchEnd',[]);await pause(60)}await pause(200);assert.equal(await l.run(zoom),1,'a double tap goes back')
    await l.swipe([x+60,y],[x-60,y]);await pause(400);assert.notEqual(await l.run(shown),first,'a swipe shows the next photo')
    // A cut-out drawn by hand, without any model.
    await l.click('[data-cut]');await l.until('!!document.querySelector(".lasso img")?.naturalWidth');await pause(300)
    const [cx,cy,w,h]=await l.centre('.lasso');await l.fingers('touchStart',[[cx+w*.3,cy]])
    for(let i=1;i<=24;i++){const a=i/24*Math.PI*2;await l.fingers('touchMove',[[cx+Math.cos(a)*w*.3,cy+Math.sin(a)*h*.34]]);await pause(8)}await l.fingers('touchEnd',[]);await pause(150)
    await l.click('[data-apply]');await l.until('!document.querySelector(".lasso")');await l.picture('cut-out')
  },
  async keyboard(l){
    await fill(l);await computer(l);await l.go('today');await l.reload()
    // Tab reaches the navigation, shows where it is, and Enter opens a page.
    for(let i=0;i<20&&!await l.run('document.activeElement.matches(".sidebar [data-tab=tasks]")');i++)await l.press('Tab')
    assert.ok(await l.run('document.activeElement.matches(".sidebar [data-tab=tasks]")'));assert.ok(await l.run('parseFloat(getComputedStyle(document.activeElement).outlineWidth)>=2'),'the focused button is outlined')
    await l.press('Enter');await l.until('document.querySelector(".main").dataset.key==="main-tasks"')
    // A dialog takes the focus, keeps it, closes with Escape and gives it back.
    await l.run('document.querySelector(".main [data-new-task]").focus()');await l.press('Enter');await l.until('!!document.querySelector("dialog[open] #task-form")')
    for(let i=0;i<25;i++){await l.press('Tab');assert.ok(await l.run('document.activeElement===document.body||!!document.activeElement.closest("dialog[open]")'),'focus stays inside the dialog')}
    await l.press('Escape');await l.until('!document.querySelector("dialog[open]")');assert.ok(await l.run('document.activeElement.hasAttribute("data-new-task")'),'focus returns to the button')
    // Arrow keys walk through the month.
    await l.go('calendar');await l.run('document.querySelector(".daygrid .day.today").focus()');const cell='document.activeElement.dataset.day',here=await l.run(cell);await l.press('ArrowLeft');const before=await l.run(cell);await l.press('ArrowUp')
    const day=n=>{const d=new Date(here+'T12:00');d.setDate(d.getDate()+n);return dayKey(d)};assert.equal(before,day(-1));assert.equal(await l.run(cell),day(-8))
  },
  async midnight(l){
    await l.cdp('Page.addScriptToEvaluateOnNewDocument',{source:'(()=>{const Real=Date;let ahead=0;window.__later=ms=>{ahead=ms};window.Date=class extends Real{constructor(...a){if(a.length)super(...a);else super(Real.now()+ahead)}static now(){return Real.now()+ahead}}})()'})
    await fill(l);await phone(l);await l.go('today');await l.reload();const heading='document.querySelector(".page-head small").textContent',evening=await l.run(heading)
    const untilTomorrow=+daysFromNow(1,0,1)-Date.now(),pass=(ms=untilTomorrow)=>l.run('window.__later('+ms+');document.dispatchEvent(new Event("visibilitychange"))')
    await pass();await l.until(heading+'!=='+JSON.stringify(evening),'a new date on Home')
    // A letter begun before midnight stays on its day; an untouched page moves on.
    await l.run('window.__later(0)');await l.go('journal');await l.reload();await l.run('document.querySelector("#journal-form [name=title]").focus()');await l.type('Late thoughts')
    await pass();await pause(150);assert.equal(await l.run('document.querySelector("#journal-form [name=title]").value'),'Late thoughts')
    await l.run('document.querySelector("#journal-form").requestSubmit()');await l.until('document.querySelector("#letter-status").textContent===""');assert.equal((await l.get('journal:'+today)).data.title,'Late thoughts')
  },
  async trouble(l){
    await fill(l);await phone(l);await l.go('tasks');await l.reload()
    // A task that cannot be stored stays in the open form.
    await l.run('document.querySelector("[data-new-task]").click()');await l.until('!!document.querySelector("#task-form")');await l.run('document.querySelector("#task-form [name=title]").focus()');await l.type('Return the camera')
    await l.run('(()=>{const due=document.querySelector("#task-form [name=due]");due.value='+JSON.stringify(dayKey(daysFromNow(40))+'T10:00')+';due.dispatchEvent(new Event("input",{bubbles:true}))})()')
    await l.run('window.__put=IDBObjectStore.prototype.put;IDBObjectStore.prototype.put=function(){this.transaction.abort()};document.querySelector("#task-form").requestSubmit()');await pause(500)
    assert.equal(await l.run('document.querySelector("#task-form [name=title]")?.value'),'Return the camera','the typed task is still there');await l.picture('task-not-saved')
    await l.run('IDBObjectStore.prototype.put=window.__put;document.querySelector("#task-form").requestSubmit()');await l.until('!document.querySelector("#task-form")&&document.querySelector(".main").textContent.includes("Return the camera")')
    // An unreachable sync project is explained, nothing typed is lost, no secret is stored.
    await l.go('settings');await l.run('(()=>{const e=document.querySelector("#sync-form").elements;e.url.value="https://synthetic.supabase.co:1";e.anon.value="synthetic-key";e.email.value="nobody@example.test";e.password.value="synthetic-password";e.passphrase.value="synthetic passphrase";document.querySelector("#sync-form").requestSubmit()})()')
    await l.until('document.querySelector("[data-sync-advice]")?.textContent.includes("could not be reached")');assert.equal(await l.run('document.querySelector("#sync-form").elements.passphrase.value.length'),20)
    assert.ok(!/synthetic-password|synthetic passphrase/.test(await l.run('JSON.stringify({...localStorage})')),'secrets are never stored')
  },
  async pet(l){
    const pet='document.querySelector(".float-pet")',out='!!'+pet,atHome='!!document.querySelector("[data-pet-home]")&&!'+pet,handle='.float-pet .float-body'
    const box=()=>l.run('(()=>{const r='+pet+'.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height}})()'),kept=()=>l.run('JSON.parse(localStorage.getItem("lumi-float-pet-v1"))')
    const near=(a,b,what,by=2)=>assert.ok(Math.abs(a-b)<=by,what+': '+a+' instead of '+b),inside=async(w,h,what)=>{const b=await box();assert.ok(b.x>=0&&b.y>=0&&b.x+b.w<=w&&b.y+b.h<=h,what+': '+JSON.stringify(b))}
    await fill(l);await computer(l);await l.go('today');await l.reload();assert.ok(await l.run(atHome))
    // Dragged out of its panel it hangs on the pointer, and stays where it is let go.
    const spot=await l.centre('[data-pet-home]');let held=await l.carry(spot,[620,470])
    assert.ok(await l.run(pet+'.classList.contains("carried")'));await l.rest();let b=await box()
    near(b.x+b.w/2,620,'under the pointer');near(b.y+b.h*.55,470,'under the pointer')
    await held.drop();assert.ok(!await l.run(pet+'.matches(".carried,.leaving,.open")'));assert.ok(await l.run('!!document.querySelector("[data-pet-back]")'),'its panel offers to call it back');assert.equal((await kept()).out,true)
    // The second drag keeps the grip: the pet moves exactly as far as the pointer.
    await l.rest();b=await box();let grip=await l.centre(handle);held=await l.carry(grip,[grip[0]-180,grip[1]+90]);await held.drop();let after=await box();near(after.x-b.x,-180,'moved');near(after.y-b.y,90,'moved')
    // A hand that hardly moves is a click: the pet stays and shows its buttons.
    grip=await l.centre(handle);held=await l.carry(grip,[grip[0]+3,grip[1]+2]);await held.drop();b=await box();near(b.x,after.x,'a click');assert.ok(await l.run(pet+'.classList.contains("open")'))
    // It follows to every page and is still there after a reload.
    for(const tab of tabs){await l.go(tab);const here=await box();near(here.x,b.x,tab);near(here.y,b.y,tab)}
    await l.go('today');await l.reload();await l.rest();after=await box();near(after.x,b.x,'after a reload');near(after.y,b.y,'after a reload');await l.picture('pet-on-the-page')
    // Pushed into a corner it stays whole, also when the window becomes smaller.
    for(const corner of [[1438,898],[2,2],[1438,2]]){held=await l.carry(await l.centre(handle),corner);await held.drop();await inside(1440,900,'corner '+corner)}
    await l.screen(1024,700,false);await l.until(pet+'.getBoundingClientRect().right<=innerWidth','the pet inside a smaller window');await inside(1024,700,'a smaller window');await computer(l);await l.until('innerWidth===1440');await l.rest()
    // Arrow keys move it, its buttons resize it and hide the keyboard, Escape puts it back.
    held=await l.carry(await l.centre(handle),[600,450]);await held.drop();await l.run('document.querySelector('+JSON.stringify(handle)+').focus()');b=await box()
    await l.press('ArrowLeft');near((await box()).x,b.x-24,'an arrow key');await l.press('ArrowDown',{shift:true});near((await box()).y,b.y+90,'Shift and an arrow key')
    await l.click('[data-float=smaller]');assert.ok((await box()).w<b.w);await l.click('[data-float=bigger]');assert.equal((await box()).w,b.w)
    await l.click('[data-float=keys]');assert.equal(await l.run('document.querySelector("[data-float=keys]").getAttribute("aria-pressed")'),'false');await l.click('[data-float=keys]')
    await l.press('Escape');await l.until(atHome);assert.equal((await kept()).out,false)
    // Let go over its own place it goes home; a click there takes it along without a drag.
    await l.click('[data-pet-home]');await l.until(out);await l.rest();held=await l.carry(await l.centre(handle),await l.centre('[data-pet-spot]'));await held.drop();await l.until(atHome)
    // It types along, but not in a password field, and keeps nothing of it. Without idle movement every other picture is the same.
    await l.cdp('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});await l.go('settings');await l.reload();await l.run('localStorage.setItem("lumi-float-pet-v1",JSON.stringify({out:true,x:.5,y:.5,size:210}))');await l.reload();await pause(500)
    const picture='(()=>{const c=document.querySelector(".float-pet canvas"),a=c.getContext("2d").getImageData(0,0,c.width,c.height).data;let h=0;for(let i=0;i<a.length;i+=3)h=(h*31+a[i])|0;return h})()'
    const key=type=>l.cdp('Input.dispatchKeyEvent',{type,key:'g',code:'KeyG',windowsVirtualKeyCode:71}),into=name=>l.run('document.querySelector("#sync-form").elements.'+name+'.focus()'),quiet=await l.run(picture),stored=await l.run('JSON.stringify({...localStorage})')
    await into('email');await key('rawKeyDown');await l.until(picture+'!=='+quiet,'the key lights up');await key('keyUp');await l.until(picture+'==='+quiet,'the paws rest again')
    await into('password');await key('rawKeyDown');await pause(250);assert.equal(await l.run(picture),quiet,'a password is not shown');await key('keyUp');assert.equal(await l.run('JSON.stringify({...localStorage})'),stored)
    await l.cdp('Emulation.setEmulatedMedia',{features:[]});await l.run('localStorage.removeItem("lumi-float-pet-v1")')
    // A finger that moves at once scrolls the page; one that rests first picks the pet up, and then the page stays.
    await phone(l);await l.go('today');await l.reload();await l.run('document.querySelector("[data-pet-home]").scrollIntoView({block:"center"})');await l.rest()
    let f=await l.centre('[data-pet-home]');await l.swipe([f[0],f[1]],[f[0],f[1]-120]);await pause(350);assert.ok(await l.run(atHome),'a swipe is not a drag')
    await l.run('document.querySelector("[data-pet-home]").scrollIntoView({block:"center"})');await pause(200);f=await l.centre('[data-pet-home]');const scrolled=await l.run('scrollY')
    await l.fingers('touchStart',[[f[0],f[1]]]);await pause(400);for(let i=1;i<=8;i++){await l.fingers('touchMove',[[f[0]+(200-f[0])*i/8,f[1]+(300-f[1])*i/8]]);await pause(16)}
    await l.rest();b=await box();assert.ok(await l.run(out),'a finger that rests picks the pet up')
    near(b.x+b.w/2,200,'under the finger');near(b.y+b.h*.55,300,'under the finger')
    await l.fingers('touchEnd',[]);await pause(150);assert.equal(await l.run('scrollY'),scrolled);await l.picture('pet-on-a-phone')
    // Some browsers may stop telling the page about the finger once the touched picture is gone. The drag has to work then too.
    await l.click('[data-pet-back]');await l.until(atHome);await l.run('for(const type of ["pointermove","pointerup","pointercancel"])addEventListener(type,e=>{if(e.pointerType==="touch"&&window.quiet)e.stopImmediatePropagation()},true)')
    await l.run('document.querySelector("[data-pet-home]").scrollIntoView({block:"center"})');await l.rest();f=await l.centre('[data-pet-home]')
    await l.fingers('touchStart',[[f[0],f[1]]]);await pause(400);await l.run('window.quiet=true')
    for(let i=1;i<=8;i++){await l.fingers('touchMove',[[f[0]+(230-f[0])*i/8,f[1]+(360-f[1])*i/8]]);await pause(16)}
    await l.rest();b=await box();near(b.x+b.w/2,230,'under the finger, heard only by the picture');near(b.y+b.h*.55,360,'under the finger, heard only by the picture')
    await l.fingers('touchEnd',[]);await pause(150);assert.ok(!await l.run(pet+'.classList.contains("carried")'),'let go');after=await box();near(after.x,b.x,'stays where it was let go');assert.equal((await kept()).out,true);await l.run('window.quiet=false')
    await l.rest();grip=await l.centre(handle);await l.swipe([grip[0],grip[1]],[388,842]);await l.rest();await inside(390,await l.run('document.querySelector("nav.tabs").getBoundingClientRect().top'),'above the phone tabs')
  },
  async calm(l){
    await l.cdp('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});await fill(l);await computer(l);await l.go('today');await l.reload();await pause(500)
    const picture='(()=>{const c=document.querySelector("canvas[data-companion]"),a=c.getContext("2d").getImageData(0,0,c.width,c.height).data;let h=0;for(let i=0;i<a.length;i+=7)h=(h*31+a[i])|0;return h})()',one=await l.run(picture)
    await pause(900);assert.equal(await l.run(picture),one,'the companion rests');for(const tab of tabs){await l.go(tab);assert.equal(await l.run('document.getAnimations().filter(a=>a.playState==="running").length'),0,tab+' has no movement')}
  }
}

const chosen=process.argv.slice(2),names=chosen.length?chosen:Object.keys(steps);let failed=0
for(const name of names){
  if(!steps[name]){console.log('Unknown step '+name+'. Steps: '+Object.keys(steps).join(', '));process.exit(2)}
  const lumi=await openLumi('ui-'+name),start=Date.now()
  try{const note=await steps[name](lumi);assert.deepEqual(lumi.errors,[],'no errors in the page');console.log('PASS '+name+(note?' ('+note+')':'')+' '+((Date.now()-start)/1000).toFixed(1)+' s')}
  catch(error){failed++;console.log('FAIL '+name+'\n'+(error.stack??error)+'\n'+lumi.errors.join('\n'));await lumi.picture('failed').catch(()=>{});console.log('Pictures: '+lumi.evidence)}
  finally{lumi.close()}
}
process.exit(failed?1:0)
