// Drives the built web app at computer, tablet and phone sizes with an empty profile and
// synthetic records. Nothing leaves this computer.
//   npm run build && npm run test:ui            every step
//   npm run test:ui -- letter photos            chosen steps
import assert from 'node:assert/strict'
import {openLumi,pause} from './ui/harness.mjs'
import {dayKey,daysFromNow,drawnPhotos,everydayRecords} from './ui/records.mjs'
import {liveServer,spoken} from '../../desktop/tests/cognitive/live-server.mjs'

const tabs=['today','calendar','tasks','focus','life','journal','reminders','reasoning','characters','settings','chat']
const today=dayKey(new Date()),fill=async l=>{await l.put('Promise.resolve('+JSON.stringify(everydayRecords())+')');await l.put(drawnPhotos(today,dayKey(daysFromNow(-2))))}
const phone=l=>l.screen(390,844),computer=l=>l.screen(1440,900)

/** Nothing may stick out of the page, and on touch screens nothing may be too small to hit. */
async function fits(l,where){
  const seen=await l.run(`(()=>{
    const main=document.querySelector('.main'),touch=matchMedia('(pointer:coarse)').matches,box=e=>(e.closest('.search')??e).getBoundingClientRect(),name=e=>[e.className||e.localName,e.name||e.dataset?.book||'',(e.textContent||e.placeholder||'').trim().slice(0,24),Math.round(box(e).width)+'x'+Math.round(box(e).height)].join(' ')
    const scrolls='.board,.segments,.beam,.day-chips,.stack-photos,.wheel,.paper-tools,.paper-frame,.suggest,.lh-sky'
    return {sideways:Math.max(document.documentElement.scrollWidth-innerWidth,main.scrollWidth-main.clientWidth),
      outside:[...main.querySelectorAll('*')].filter(e=>box(e).width&&box(e).right>box(main).right+1.5&&!e.closest(scrolls)&&getComputedStyle(e).position!=='absolute').slice(0,4).map(name),
      small:touch?[...main.querySelectorAll('button,select,a,input:not([type=checkbox],[type=radio],[type=range])')].filter(e=>box(e).width&&box(e).height<36&&!e.matches('.check,.task-name')).slice(0,4).map(name):[]}
  })()`)
  assert.ok(seen.sideways<=0&&!seen.outside.length&&!seen.small.length,where+': '+JSON.stringify(seen))
}

/** Says something in the chat the way a person does, and waits for the answer. */
async function say(l,words){
  const answers='document.querySelectorAll(".talk-feed>.say-group").length',before=await l.run(answers)
  await l.run('document.querySelector("#chat-form [name=text]").focus()');await l.type(words);await l.press('Enter');await l.until(answers+'>'+before+'&&!document.querySelector(".thinking")','an answer to '+words)
}
/** Two taps within a third of a second count as one double tap, at the place of the first. People are slower. */
const tap=async(l,selector)=>{await l.tap(selector);await pause(250)}
const titled=(l,title)=>l.run('new Promise(ok=>{const open=indexedDB.open("lumi-life-mobile",1);open.onsuccess=()=>{const all=open.result.transaction("records").objectStore("records").getAll();all.onsuccess=()=>{ok(all.result.filter(r=>r.type==="task"&&!r.deleted&&r.data.title.toLowerCase()==='+JSON.stringify(title)+'));open.result.close()}}})')
/** Runs in the page: a microphone that hums, falls silent, can be blocked or pulled out. */
const microphone=()=>{
  navigator.mediaDevices.getUserMedia=async()=>{
    if(window.micBlocked)throw new DOMException('Denied','NotAllowedError')
    const audio=new AudioContext(),tone=audio.createOscillator(),low=audio.createGain(),out=audio.createMediaStreamDestination()
    window.hum=low.gain;low.gain.value=.3;tone.connect(low).connect(out);tone.start();await audio.resume();return window.mic=out.stream
  }
}

/** Runs in the page: voice typing that hears only what the test says. */
const recogniser=()=>{
  window.SpeechRecognition=class{start(){window.ear=this}stop(){}abort(){}}
  window.hear=text=>window.ear.onresult?.({results:[[{transcript:text}]]})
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
    // Every page has its own way from Home on a phone, and every tool opens there.
    await phone(l);for(const [entry,page] of [['.quick [data-tab=calendar]','calendar'],['.quick [data-tab=focus]','focus'],['.quick [data-tab=reasoning]','reasoning'],['.area-focus [data-tab=tasks]','tasks'],['.lh-who [data-tab=characters]','characters'],['.topbar [data-tab=settings]','settings'],...['life','chat','journal','reminders'].map(id=>['.tabs [data-tab='+id+']',id])]){
      await l.go('today');await l.tap(entry);await l.until('document.querySelector(".main").dataset.key==="main-'+page+'"',entry)
    }
    await l.go('today');for(const tool of ['plan','insights','growth']){await l.click('[data-daily-tool='+tool+']');await l.until('!!document.querySelector("[data-key=tool-'+tool+']")',tool);await fits(l,tool)}
    // Growth that was turned off can be turned on again.
    const growth='document.querySelector(".lh-who [data-daily-tool=growth]").textContent';await l.click('[data-growth-toggle]');await l.until(growth+'==="Growth"');await l.click('[data-growth-toggle]');await l.until('/^Level \\d/.test('+growth+')')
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
  async chat(l){
    await l.cdp('Page.addScriptToEvaluateOnNewDocument',{source:'('+recogniser+')()'});await fill(l);await phone(l);await l.go('today');await l.reload()
    const last='.talk-feed>.say-group:last-child ',words=()=>l.text(last+'.say'),rows=()=>l.run('[...document.querySelectorAll('+JSON.stringify(last+'.tasks strong')+')].map(e=>e.textContent)')
    const free='(()=>{const bar=document.querySelector("#chat-form").getBoundingClientRect(),end=document.querySelector(".talk-feed").lastElementChild.getBoundingClientRect();return end.bottom<=bar.top&&bar.bottom<=innerHeight})()'
    // Words from Home go on in Chat. Nothing is saved before the yes, and Undo takes it back.
    await say(l,'Remind me to call grandma tomorrow at 9 AM');assert.equal(await l.run('document.querySelector(".main").dataset.key'),'main-chat');assert.equal(await l.text('.slip-actions'),'Save taskNot now');assert.equal((await titled(l,'call grandma')).length,0);await fits(l,'a draft')
    await l.until(free,'the draft above the message bar');await tap(l,'.slip-actions .yes');await l.until('document.querySelector(".slip-actions")?.textContent==="Undo"')
    const [saved]=await titled(l,'call grandma'),due=new Date(saved.data.task.due_at);assert.equal(dayKey(due)+' '+due.getHours(),dayKey(daysFromNow(1))+' 9');assert.equal(saved.data.task.remind_minutes,-1);assert.equal(await words(),'Saved “Call grandma”.');await l.picture('chat-saved')
    await tap(l,'.slip-actions .no');await l.until('!document.querySelector(".slip-actions")');assert.equal((await titled(l,'call grandma')).length,0)
    // “Not now” leaves nothing behind, and two tasks in one sentence share one button.
    await say(l,'Remind me to call grandma tomorrow at 9 AM; remind me to buy milk tomorrow at 6 PM');assert.equal(await l.text('.slip-actions .yes'),'Save tasks');await tap(l,'.slip-actions .no');await l.until('!document.querySelector(".slip-actions")');assert.equal((await titled(l,'buy milk')).length,0)
    // An answer about tasks is a list: a row opens its task, or its reasoning when the question was why.
    await say(l,'Show my tasks');const listed=await rows();assert.ok(listed.length>1);await fits(l,'a list of tasks');await l.until(free,'the list above the message bar');await l.picture('chat-list')
    await tap(l,last+'.tasks button');await l.until('document.querySelector("dialog[open] #task-form [name=title]")?.value==='+JSON.stringify(listed[0]));await l.press('Escape');await l.until('!document.querySelector("dialog[open]")')
    await say(l,'Why is this my priority?');const [top]=await rows();assert.ok((await words()).startsWith(top+' comes first.'));assert.doesNotMatch(await l.text(last),/FZ-|activation/)
    await tap(l,last+'.tasks button');await l.until('document.querySelector(".main").dataset.key==="main-reasoning"&&document.querySelector(".main").textContent.includes('+JSON.stringify(top)+')')
    // The conversation is still there afterwards. What cannot be stored is not called saved.
    await l.go('chat');assert.ok((await words()).startsWith(top));await say(l,'Remind me to post the letter tomorrow at 10 AM')
    await l.run('window.__put=IDBObjectStore.prototype.put;IDBObjectStore.prototype.put=function(){this.transaction.abort()}');await tap(l,'.slip-actions .yes');await l.until('document.querySelector('+JSON.stringify(last+'.say')+')?.textContent.includes("could not be stored")');await l.run('IDBObjectStore.prototype.put=window.__put');assert.equal((await titled(l,'post the letter')).length,0)
    // Focus from the chat is the same session as on the Focus page.
    await say(l,'Start focus for 25 minutes');assert.ok(await l.run('Date.parse(JSON.parse(localStorage.getItem("lumi-focus-v1")).until)>Date.now()+24*60000'));await say(l,'End focus');assert.ok(!await l.run('JSON.parse(localStorage.getItem("lumi-focus-v1")).until'))
    // The keyboard of a phone lies over the page: the bar stands on top of it. This one is pretended.
    await l.run('(()=>{const seen=window.visualViewport;for(const [k,v] of Object.entries({height:innerHeight-330,offsetTop:0,scale:1}))Object.defineProperty(seen,k,{value:v,configurable:true});seen.dispatchEvent(new Event("resize"))})()')
    await l.until('(()=>{const bar=document.querySelector("#chat-form").getBoundingClientRect(),end=document.querySelector(".talk-feed").lastElementChild.getBoundingClientRect(),keys=innerHeight-330;return bar.bottom<=keys&&bar.bottom>keys-30&&end.bottom<=bar.top})()','the bar on top of the keyboard');await l.picture('chat-keyboard')
    await l.run('(()=>{const seen=window.visualViewport;for(const k of ["height","offsetTop","scale"])delete seen[k];seen.dispatchEvent(new Event("resize"))})()');await l.until(free,'the bar back in its place')
    // Voice typing asks once, then writes into the bar. Words that come after Send belong to nothing.
    const field='document.querySelector("#chat-form [name=text]").value',listening='document.querySelector("[data-speak]").getAttribute("aria-pressed")'
    await tap(l,'[data-speak]');await tap(l,'dialog[open] [data-start]');await l.until(listening+'==="true"');await l.run('hear("Show my")');await l.run('hear("Show my tasks")');assert.equal(await l.run(field),'Show my tasks');await l.picture('chat-voice')
    const asked=await l.run('document.querySelectorAll(".say.me").length');await tap(l,'.lv-send');await l.until('document.querySelectorAll(".say.me").length>'+asked+'&&!document.querySelector(".thinking")');await l.run('hear("Show my tasks please")');assert.equal(await l.run(field)+await l.run(listening),'false')
    await tap(l,'[data-speak]');await l.until(listening+'==="true"');await l.run('hear("Buy milk");ear.onend()');await l.until(listening+'==="false"');assert.equal(await l.run(field),'Buy milk');await l.run('(()=>{const f=document.querySelector("#chat-form [name=text]");f.value="";f.dispatchEvent(new Event("input",{bubbles:true}))})()')
    // On a computer the words scroll by themselves and the bar stays where it is.
    await computer(l);await l.go('today');await l.go('chat');await l.until(free,'the newest message on a computer');assert.ok(await l.run('(()=>{const f=document.querySelector(".talk-feed"),m=document.querySelector(".main");return f.scrollHeight>f.clientHeight&&m.scrollHeight<=m.clientHeight+1&&document.documentElement.scrollHeight<=innerHeight+1})()'));await fits(l,'a long talk on a computer');await l.picture('chat-computer')
    await l.click('[data-new-chat]');await l.until('!!document.querySelector(".talk-rest canvas")&&!document.querySelector(".say")')
  },
  async live(l){
    await l.cdp('Page.addScriptToEvaluateOnNewDocument',{source:'('+liveServer+')();('+microphone+')()'});await fill(l);await phone(l);await l.go('chat');await l.reload()
    const secret='fictional-live-test-key-00000000',talks=()=>l.run('liveServer.talks'),talk=async()=>(await talks()).at(-1),said=message=>l.run('liveServer.now.say('+JSON.stringify(message)+')'),state=text=>l.until('document.querySelector(".lv-state")?.textContent==='+JSON.stringify(text),text)
    const over=what=>l.until('!!document.querySelector("#chat-form")&&liveServer.talks.at(-1).closed&&window.mic.getTracks().every(t=>t.readyState==="ended")',what)
    const ask=async()=>{await tap(l,'[data-call]');await l.until('document.querySelector("dialog[open]")?.textContent.includes("sent to Google")')},start=async()=>{await ask();await tap(l,'dialog[open] [data-start]');await state('Listening…')}
    // Without a key it says what is missing and leads there. What is not a key is refused.
    await tap(l,'[data-call]');await l.until('document.querySelector(".lh-note")?.textContent.includes("needs your cloud key")');await tap(l,'.lh-note button');await l.until('!!document.querySelector("#live-key-form")');assert.ok(await l.run('document.querySelector("#section-live").getBoundingClientRect().top>=document.querySelector(".topbar").getBoundingClientRect().bottom'),'the card stands below the header')
    const enter=async key=>{await l.run('(()=>{const f=document.querySelector("#live-key-form");f.elements.key.value='+JSON.stringify(key)+';f.requestSubmit()})()')};await enter('two words');await l.until('document.body.textContent.includes("Enter a valid Gemini API key")');await enter(secret);await l.until('!!document.querySelector("[data-live-key=remove]")');await fits(l,'the Live settings')
    // It is stored locked away: not in the settings, not in the records, and not readable where it is kept.
    const kept=await l.run('Promise.all(["lumi-life-mobile","lumi-cloud-key"].map(name=>new Promise(ok=>{const open=indexedDB.open(name);open.onsuccess=()=>{const db=open.result,out=[];const stores=[...db.objectStoreNames];if(!stores.length)return ok("");let left=stores.length;for(const s of stores){const all=db.transaction(s).objectStore(s).getAll();all.onsuccess=()=>{for(const v of all.result)for(const x of [v,...Object.values(v??{})])out.push(x instanceof CryptoKey?"key "+x.extractable:x instanceof ArrayBuffer||ArrayBuffer.isView(x)?new TextDecoder().decode(x):JSON.stringify(x));if(!--left){db.close();ok(out.join("|"))}}}}}))).then(a=>JSON.stringify({...localStorage})+a.join("|"))');assert.ok(!kept.includes(secret),'the key cannot be read anywhere');assert.ok(kept.includes('key false'),'its lock cannot be taken out')
    // It asks before every talk, and Cancel opens nothing.
    await l.go('chat');await ask();await tap(l,'dialog[open] [data-close]');await pause(200);assert.equal((await talks()).length,0)
    await start();await fits(l,'Live');const first=await talk();
    // However short the phone, or lying on its side: nothing to scroll, and End stays in sight.
    for(const [w,h] of [[390,664],[320,568],[844,390],[390,844]]){await l.screen(w,h);await l.rest();assert.deepEqual(await l.run('(()=>{const page=document.scrollingElement,main=document.querySelector(".main"),end=document.querySelector("[data-hang-up]").getBoundingClientRect();return {scrolls:page.scrollHeight>innerHeight+1||main.scrollHeight>main.clientHeight+1,end:end.top>=0&&end.bottom<=innerHeight}})()'),{scrolls:false,end:true},'Live at '+w+'x'+h)}
    assert.equal(first.host,'generativelanguage.googleapis.com');await l.until('liveServer.talks[0].sound>0','the microphone reaches the server');await l.until('document.querySelector(".lv-time").textContent!=="0:00"','the clock runs')
    await l.run('hum.value=0');await said({serverContent:{inputTranscription:{text:'What should I do first?'}}});await state('Thinking…');await said({serverContent:{outputTranscription:{text:'Start with the report.'}}});await said(spoken(1.4));await state('LUMI is speaking');assert.equal(await l.text('.lo-you')+' '+await l.text('.lo-lumi'),'What should I do first? Start with the report.');await l.picture('live');await said({serverContent:{turnComplete:true}});await state('Listening…')
    // Muted, it only sends silence.
    await l.run('hum.value=.3');await tap(l,'[data-mute]');await state('You are muted');await pause(300);const muted=await talk();await pause(900);const later=await talk();assert.equal(later.sound,muted.sound);assert.ok(later.silence>muted.silence);await tap(l,'[data-mute]')
    // The words stay in the conversation, never the sound.
    await tap(l,'[data-hang-up]');await over('End');assert.match(await l.text('.talk-feed'),/What should I do first\?Start with the report\./)
    // Every way out closes the microphone: another page, another app, a pulled plug, three minutes.
    await start();await l.go('life');await l.until('liveServer.talks.at(-1).closed','another page ends it');await l.go('chat')
    await start();await l.run('Object.defineProperty(document,"hidden",{value:true,configurable:true});document.dispatchEvent(new Event("visibilitychange"))');await over('another app');assert.match(await l.text('.lh-note'),/ended when you left/);await l.run('delete document.hidden')
    await start();await l.run('mic.getTracks()[0].dispatchEvent(new Event("ended"))');await l.until('document.querySelector(".lh-note")?.textContent.includes("microphone was disconnected")')
    await start();await l.run('(()=>{const now=Date.now;Date.now=()=>now()+178500;liveServer.now.close();window.__now=()=>{Date.now=now}})()');await l.until('document.querySelector(".lh-note")?.textContent.includes("3 minutes")');await l.run('__now()')
    // A blocked microphone or a server that is away: one plain sentence. The cloud is not called for nothing.
    const before=(await talks()).length;await l.run('window.micBlocked=true');await ask();await tap(l,'dialog[open] [data-start]');await l.until('document.querySelector(".lh-note")?.textContent.includes("microphone is blocked")');assert.equal((await talks()).length,before);await l.run('window.micBlocked=false;liveServer.refuse=true')
    await ask();await tap(l,'dialog[open] [data-start]');await l.until('/failed|unavailable/i.test(document.querySelector(".lh-note")?.textContent??"")');await l.run('liveServer.refuse=false');await start();await tap(l,'[data-hang-up]');await over('a new start works')
    // On a computer it goes on while another window is in front.
    await computer(l);await start();await l.run('Object.defineProperty(document,"hidden",{value:true,configurable:true});document.dispatchEvent(new Event("visibilitychange"));delete document.hidden');await pause(300);assert.equal((await talk()).closed,false);await fits(l,'Live on a computer');await l.picture('live-computer');await tap(l,'[data-hang-up]');await over('End on a computer')
    // Removed is removed.
    await l.go('settings');await l.click('[data-live-key=remove]');await l.until('!!document.querySelector("#live-key-form")||!!document.querySelector("dialog[open]")');if(await l.run('!!document.querySelector("dialog[open]")'))await l.click('dialog[open] .btn:last-child');await l.until('!!document.querySelector("#live-key-form")');await l.go('chat');await tap(l,'[data-call]');await l.until('document.querySelector(".lh-note")?.textContent.includes("needs your cloud key")')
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
