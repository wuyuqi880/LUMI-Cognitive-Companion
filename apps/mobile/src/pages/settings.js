// Settings. Each card answers one question: how it looks, where the data is, how to connect,
// how to be reminded, and how to keep a copy.
import {encryptBackup,decryptBackup,planBackupRestore} from '../../../desktop/src/shared/life-sync.ts'
import {applySync,localDay} from '../store.js'
import {disconnect,push,submitSync,syncState} from '../sync.js'
import {chooseVoice,dailyTalks,hasKey,removeKey,saveKey,talksToday,voice,voices} from '../cloud-key.js'
import {canDictate,chooseLanguage,language,languages} from '../dictation.js'
import {skins} from '../../../desktop/src/shared/design/catalog.ts'
import {passphraseHint,syncAdvice,syncIntro,syncSteps} from '../../../desktop/src/shared/sync-text.ts'
import {ask,errorText,esc,icon,plural,prettyDay,prettyTime,toast} from '../ui.js'

export const skin=()=>skins.some(s=>s.id===localStorage.getItem('lumi-ui-skin'))?localStorage.getItem('lumi-ui-skin'):'stationery'
export function applySkin(id=skin()){
  document.documentElement.dataset.skin=id
  const color=getComputedStyle(document.documentElement).getPropertyValue('--lumi-theme-color').trim()
  document.querySelector('meta[name=theme-color]')?.setAttribute('content',color)
}
let storage={text:'Checking browser storage…',safe:false},aiState='',installPrompt=null,installed=matchMedia('(display-mode: standalone)').matches||navigator.standalone===true
export const offerInstall=event=>{installPrompt=event}

export const whenSynced=time=>(localDay(new Date(time))===localDay()?'today':prettyDay(time))+' at '+prettyTime(time)
const step=n=>'<div class="step"><b>'+n+'</b><div><h3>'+esc(syncSteps[n-1].title)+'</h3><p class="muted">'+esc(syncSteps[n-1].text)+'</p></div></div>'
const preview=id=>'<span class="skin-preview" data-skin="'+id+'" aria-hidden="true"><i></i><b></b><span><em></em><em></em></span></span>'
const line=(ok,title,text)=>'<li class="status-line '+(ok?'ok':'')+'"><i></i><div><strong>'+title+'</strong><small>'+esc(text)+'</small></div></li>'

/** First steps with their real state, as on Windows. Every step is optional. */
function startCard(ctx){
  const seen=name=>localStorage.getItem('lumi-seen-'+name)==='1',records=ctx.records()
  const steps=[
    [seen('characters')||!['kurocat',null].includes(localStorage.getItem('lumi-character')),'bunny','Choose your companion','Three characters, three keyboards, any combination.','data-step="characters"','Choose','Change'],
    [records.some(r=>r.type==='task'&&!r.deleted),'check','Make your first task','LUMI suggests a priority and shows why.','data-new-task=""','New task','Add another'],
    ['Notification'in window&&Notification.permission==='granted','bell','Let LUMI remind you','This device asks once for your permission.','data-step="reminders"','Set up','Review'],
    [!!syncState().last,'monitor','Connect your computer (optional)','Encrypted with a passphrase only you know.','data-step="sync"','Connect','Review']
  ]
  return '<section class="card" data-key="set-start"><header class="card-head">'+icon('flag',21,1.8)+'<h2>Getting started</h2><span class="tag">'+steps.filter(s=>s[0]).length+' of '+steps.length+'</span></header><div class="steps">'+
    steps.map(([done,name,title,text,action,first,again])=>'<div class="'+(done?'done':'')+'"><span aria-hidden="true">'+icon(done?'tick':name,17,done?2.8:1.9)+'</span><div><strong>'+title+'</strong><small>'+text+'</small></div><button type="button" class="btn small" '+action+'>'+(done?again:first)+'</button></div>').join('')+'</div></section>'
}
function dataCard(ctx){
  const s=syncState(),n=ctx.records().filter(r=>!r.deleted).length
  return '<section class="card" data-key="set-data"><header class="card-head">'+icon('info',21,1.8)+'<h2>Where your data is</h2></header><ul class="status-list">'+
    line(true,'On this device',plural(n,'record')+' in this browser. LUMI works without a connection.')+
    line(s.enabled||(!!s.last&&!s.conflict),s.running?'Syncing now':s.enabled?'Automatic sync is on until you close LUMI':s.last?'Synced before, not connected now':'Not synced with other devices',s.last?'Last synced '+whenSynced(s.last)+'.':'Nothing has been uploaded from this device.')+
    line(!!push.device,push.device?'Background reminders are on':'Background reminders are off',push.device?'Your phone can be reminded while LUMI is closed.':'Reminders arrive only while LUMI is open.')+'</ul></section>'
}
function syncCard(){
  const s=syncState(),busy=s.running||s.enabled,p=s.profile,advice=s.running?null:syncAdvice(s.message)
  const field=(label,name,attrs,hint='')=>'<label class="field">'+label+'<input name="'+name+'" '+attrs+'>'+(hint?'<small>'+hint+'</small>':'')+'</label>'
  return '<section class="card" id="section-sync" data-key="set-sync"><header class="card-head">'+icon('cloud',22,1.8)+'<h2>Private sync</h2><span class="tag'+(s.enabled?' on':'')+'">'+(s.running?'Syncing…':s.enabled?'On':'Off')+'</span></header>'+
    '<p class="muted">'+esc(syncIntro)+'</p>'+
    (advice?'<p class="notice '+advice.tone+'" role="status" data-sync-advice><strong>'+esc(advice.title)+'</strong>'+(advice.next?' '+esc(advice.next):'')+'</p>':'')+
    '<form id="sync-form" autocomplete="on">'+
    step(1)+
    '<div class="two">'+field('Project URL','url','type="url" required placeholder="https://project.supabase.co" autocomplete="url" inputmode="url" value="'+esc(p.url)+'"')+field('Public (anon) key','anon','type="password" required autocomplete="off" value="'+esc(p.anon)+'"')+'</div>'+
    step(2)+
    '<div class="two">'+field('Email','email','type="email" required autocomplete="username" value="'+esc(p.email)+'"')+field('Account password','password','type="password" required autocomplete="current-password"')+'</div>'+
    step(3)+
    field('Encryption passphrase','passphrase','type="password" required minlength="12" autocomplete="off"',passphraseHint)+
    (s.conflict?'<label class="field">Both devices changed the same record<select name="conflict"><option value="">Stop and let me check first</option><option value="local">Keep this device’s version</option><option value="remote">Keep the other device’s version</option></select></label>':'')+
    '<label class="tick"><input name="auto" type="checkbox">Keep syncing every minute while LUMI is open</label>'+
    '<label class="tick"><input name="remember" type="checkbox"'+(s.remembered?' checked':'')+'>Remember the project and email on this device (never passwords)</label>'+
    '<div class="inline"><button type="submit" class="btn primary"'+(busy?' disabled':'')+'>'+(s.running?'Syncing…':'Connect & sync')+'</button><button type="button" class="btn" id="disconnect"'+(!s.enabled&&!s.running?' disabled':'')+'>Disconnect</button></div><small id="sync-session">'+(s.enabled?'Automatic sync on (this session only)':'Automatic sync off')+'</small></form></section>'
}
/** Managed Live by default; personal keys are optional. */
function liveCard(){
  const on=hasKey(),pick=(name,label,list,now)=>'<label class="field">'+label+'<select data-live-choice="'+name+'">'+list.map(([id,text])=>'<option value="'+id+'"'+(id===now?' selected':'')+'>'+text+'</option>').join('')+'</select></label>'
  return '<section class="card" id="section-live" data-key="set-live"><header class="card-head">'+icon('live',22,2)+'<h2>Live talk</h2><span class="tag'+(on?' on':'')+'">'+(on?'Personal key':'Online AI')+'</span></header>'+
    '<p class="muted">Talk with LUMI out loud, in real time. No API key is required for the managed service. Voice is sent to Google only after you agree; calls end after 3 minutes. Public text questions use online AI with consent. Private tasks stay on this device. Online usage is limited.</p>'+
    (on?'<div class="setting" data-key="key-kept"><div><h3>Your key is saved in this browser</h3><p class="muted">'+talksToday()+' of '+dailyTalks+' talks used today. The limits and prices of your own Google account apply too.</p></div><button type="button" class="btn" data-live-key="remove">Remove</button></div>'
      :'<details><summary>Advanced: use your own key (optional)</summary><form id="live-key-form" data-key="key-form"><label class="field">Gemini API key<input type="password" name="key" required minlength="20" maxlength="250" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Paste your key"><small>It stays in this browser: not synced, not in backups, not shown again.</small></label><div class="inline"><button type="submit" class="btn primary">Save key</button><a class="link" href="https://aistudio.google.com/apikey" target="_blank" rel="noopener noreferrer">Get a key from Google</a></div></form></details>')+
    '<div class="two">'+pick('voice','LUMI’s voice in Live',voices.map(v=>[v,v]),voice())+(canDictate()?pick('language','Voice typing language',languages,language()):'')+'</div></section>'
}
function pushCard(){
  const on=!!push.device
  return '<section class="card" id="section-background" data-key="set-push"><header class="card-head">'+icon('bell',21,1.8)+'<h2>Background reminders</h2><span class="tag'+(on?' on':'')+'">'+(on?'On':'Off')+'</span></header>'+
    '<p class="muted">Lets your phone remind you while LUMI is closed or the screen is locked. Your project receives only the reminder times and this device’s push address. Titles, notes and photos are not sent.</p>'+
    '<p class="notice" id="push-status" role="status">'+esc(push.message)+'</p>'+
    '<div class="inline"><button type="submit" form="sync-form" value="push-enable" formnovalidate class="btn primary">'+(on?'Refresh schedule':'Turn on')+'</button><button type="submit" form="sync-form" value="push-disable" formnovalidate class="btn"'+(on?'':' disabled')+'>Turn off</button></div>'+
    '<small>Uses the project and sign-in from Private sync; the passphrase is not needed. Covers the next 30 days. After changing tasks on another device, sync here to update the times. Phones can deliver late or twice.</small></section>'
}
function keepCard(){
  return '<section class="card" data-key="set-keep"><header class="card-head">'+icon('lock',21,1.8)+'<h2>Keep a safe copy</h2></header><p class="status-line '+(storage.safe?'ok':'')+'"><i></i><span id="storage-status" role="status">'+esc(storage.text)+'</span></p>'+
    (storage.safe?'<button type="button" class="btn" id="persist-storage" hidden>Protect local storage</button>':'<button type="button" class="btn" id="persist-storage">Protect local storage</button>')+
    '<form id="backup-form"><label class="field">Backup passphrase<input type="password" name="backupPass" minlength="12" required autocomplete="new-password"><small>At least 12 characters. You need it to open the backup again.</small></label><button type="submit" name="action" value="export" class="btn primary">'+icon('download',16)+'Save encrypted backup</button><details><summary>Restore from a backup</summary><label class="field">Backup file<input type="file" name="backupFile" accept=".lumibak,application/json"></label><button type="submit" name="action" value="restore" class="btn">Restore missing records</button><small>Adds records that are missing here. It never overwrites what you already have.</small></details></form></section>'
}
function deviceCard(){
  return '<section class="card" data-key="set-device"><header class="card-head">'+icon('phone',21,1.8)+'<h2>This device</h2></header>'+
    '<div class="setting"><div><h3>Install LUMI</h3><p class="muted">'+(installed?'Installed. You are using the app version.':'On iPhone: open in Safari, tap Share, then Add to Home Screen.')+'</p></div>'+(installed?'':'<button type="button" class="btn" id="install">Install</button>')+'</div>'+
    '<div class="setting"><div><h3>Photo cut-outs without internet</h3><p class="muted">Downloads about 95 MB once, so food and drink stickers also work offline. Photos are always processed on this device.</p></div><button type="button" class="btn" id="offline-ai">Download</button></div>'+(aiState?'<p class="notice" role="status">'+esc(aiState)+'</p>':'')+'</section>'
}
function platformCard(){
  const row=(name,web,windows)=>'<tr><th scope="row">'+name+'</th><td>'+web+'</td><td>'+windows+'</td></tr>',yes='<span class="yes">'+icon('tick',15,2.6)+'<b class="sr">Yes</b></span>',no='<span class="no">–<b class="sr">No</b></span>'
  return '<section class="card" data-key="set-platform"><header class="card-head">'+icon('monitor',21,1.8)+'<h2>What works where</h2></header><table class="platforms"><thead><tr><th scope="col">Feature</th><th scope="col">Web &amp; phone</th><th scope="col">Windows</th></tr></thead><tbody>'+
    row('Tasks, calendar, focus, habits',yes,yes)+row('Life photos and letters',yes,yes)+row('Priority reasoning',yes,yes)+row('Phone camera and closed-app reminders',yes,no)+row('Chat with LUMI',yes,yes)+row('Live talk','<small>Online AI (limited)</small>','<small>Online AI (limited)</small>')+row('Voice typing','<small>Chrome, Safari</small>',yes)+row('Pet beside you, with keyboards',yes,yes)+row('Pet above other programs','<small>Chrome, Edge</small>',yes)+row('Pet follows typing in other programs',no,yes)+row('ESP32 sensors',no,yes)+'</tbody></table></section>'
}
export function settingsPage(ctx){
  return '<div class="settings-grid"><div>'+startCard(ctx)+'<section class="card" data-key="set-look"><header class="card-head">'+icon('palette',21,1.8)+'<h2>Appearance</h2></header><div class="skin-picker" role="group" aria-label="LUMI skin">'+skins.map(s=>'<button type="button" data-skin-choice="'+s.id+'" aria-pressed="'+(skin()===s.id)+'">'+preview(s.id)+'<strong>'+esc(s.name)+'</strong><small>'+esc(s.about)+'</small></button>').join('')+'</div></section>'+dataCard(ctx)+deviceCard()+platformCard()+'</div><div>'+liveCard()+syncCard()+pushCard()+keepCard()+'</div></div>'
}

export async function readStorage(ctx){
  let next
  try{
    const [safe,estimate]=await Promise.all([navigator.storage?.persisted?.(),navigator.storage?.estimate?.()]),mb=n=>Math.round(n/1048576)
    next={safe:!!safe,text:(safe?'Protected: the browser keeps LUMI’s data.':'Not protected yet: the browser may clear LUMI’s data when space runs low.')+(Number.isFinite(estimate?.usage)?' Using '+mb(estimate.usage)+' MB'+(Number.isFinite(estimate.quota)?' of about '+mb(estimate.quota).toLocaleString('en-US')+' MB':'')+'.':'')}
  }catch{next={safe:false,text:'This browser does not report storage. Keep encrypted backups.'}}
  if(next.text!==storage.text||next.safe!==storage.safe){storage=next;if(ctx.tab()==='settings')ctx.render()}
}
export async function settingsClick(b,ctx){
  const choice=b.dataset.skinChoice
  if(choice){localStorage.setItem('lumi-ui-skin',choice);applySkin(choice);ctx.render();return true}
  if(b.dataset.step){
    const step=b.dataset.step;localStorage.setItem('lumi-seen-'+step,'1')
    if(step==='sync')document.getElementById('section-sync')?.scrollIntoView({block:'start',behavior:'smooth'});else ctx.go(step)
    return true
  }
  if(b.dataset.liveKey==='remove'){
    if(await ask({title:'Remove your key?',text:'Live will use the managed service instead. Nothing else changes.',confirm:'Remove key',danger:true})){await removeKey();ctx.render();toast('Key removed from this browser.')}
    return true
  }
  if(b.id==='disconnect'){disconnect();toast('Disconnected. Everything on this device is kept.');return true}
  if(b.id==='persist-storage'){
    let granted=false
    try{granted=await navigator.storage?.persist?.()??false}catch{/* Unsupported browsers fall through to the advice below. */}
    toast(granted?'Storage is protected. Keep backups too.':'The browser did not agree this time. Installing LUMI often helps; keep backups either way.');await readStorage(ctx);return true
  }
  if(b.id==='install'){
    if(installPrompt){const prompt=installPrompt;installPrompt=null;await prompt.prompt()}
    else toast('On iPhone: Safari, Share, Add to Home Screen. Elsewhere: use Install in the browser menu.',{time:6000})
    return true
  }
  if(b.id==='offline-ai'){
    aiState='Downloading models…';b.disabled=true;ctx.render()
    try{await (await import('../ai.js')).cacheAI();aiState='Offline models ready.'}
    catch(err){aiState=errorText(err)}
    b.disabled=false;ctx.render();void readStorage(ctx);return true
  }
  return false
}
async function backup(form,submitter,f,ctx){
  if(submitter?.value!=='restore'){
    const encrypted=await encryptBackup(await ctx.all(),f.backupPass),url=URL.createObjectURL(new Blob([encrypted],{type:'application/json'})),link=document.createElement('a')
    link.href=url;link.download='LUMI-'+localDay()+'.lumibak';link.click();setTimeout(()=>URL.revokeObjectURL(url),60000)
    form.reset();toast('Encrypted backup prepared. Save it somewhere safe.');return
  }
  if(!f.backupFile?.size)throw Error('Choose a backup file first.')
  if(f.backupFile.size>170000000)throw Error('This backup is too large to open here.')
  const restored=await decryptBackup(await f.backupFile.text(),f.backupPass),before=await ctx.all(),plan=planBackupRestore(before,restored)
  if(!plan.add.length){toast('Nothing is missing. '+plan.skipped+' different records were left as they are.');return}
  if(!await ask({title:'Restore '+plural(plan.add.length,'record')+'?',text:'They are added to this device. '+(plan.skipped?plural(plan.skipped,'record')+' that differ from the backup stay as they are now.':'Nothing you have now is changed.'),confirm:'Restore'}))return
  await applySync(before,[...before,...plan.add]);await ctx.reload();form.reset();toast(plural(plan.add.length,'record')+' restored.')
}
export function settingsChange(target){
  const choice=target.dataset?.liveChoice;if(!choice)return false
  if(choice==='voice')chooseVoice(target.value);else chooseLanguage(target.value)
  toast(choice==='voice'?'LUMI speaks as '+target.value+' from the next talk on.':'Voice typing language saved.');return true
}
export async function settingsSubmit(form,submitter,ctx){
  if(form.id==='live-key-form'){
    // The key leaves the page before anything else happens, also when it is refused.
    const field=form.elements.key,key=field.value;field.value=''
    await saveKey(key);ctx.render();toast('Live is ready. Press the round button in the message bar.');return true
  }
  if(form.id==='backup-form'){
    if(ctx.photoWork()||syncState().running)return true
    await backup(form,submitter,Object.fromEntries(new FormData(form)),ctx);return true
  }
  if(form.id!=='sync-form')return false
  if(ctx.photoWork())return true
  const fields=Object.fromEntries(new FormData(form)),action=submitter?.value??''
  let done
  try{done=await submitSync(fields,action)}
  catch(err){
    // Sync problems are explained on the card, with the next step; the short message only points there.
    const advice=action?null:syncAdvice(errorText(err));if(!advice)throw err
    ctx.render();toast(advice.title);document.querySelector('[data-sync-advice]')?.scrollIntoView({block:'center',behavior:'smooth'});return true
  }
  // Secrets are cleared from the page as soon as they have been used.
  if(done)for(const name of ['password','passphrase'])form.elements[name].value=''
  if(done)toast(done)
  ctx.render();return true
}
