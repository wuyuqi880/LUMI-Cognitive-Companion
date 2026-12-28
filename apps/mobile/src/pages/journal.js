// The day's letter: the same page editor as LUMI for Windows, with comfortable text fields for phones.
import {closeLetter,openLetter} from '../../../desktop/src/shared/journal-layout.ts'
import {journalMoods,moodEmoji,validMoodEmoji} from '../../../desktop/src/shared/life.ts'
import {PaperEditor} from '../../../desktop/src/renderer/src/components/paper-editor.ts'
import {exchangeMarkup} from '../exchange-mobile.js'
import {make,shift} from '../store.js'
import {dialogHead,esc,icon,openDialog,prettyDay,toast} from '../ui.js'
import {journalOn,monthBar,monthGrid,photosOn} from './life.js'

const DRAFTS='lumi-journal-drafts-v1'
let draft=null,query='',editor=null,host=null,keepTimer
const mark=d=>JSON.stringify([d.page.layout,d.page.texts,d.mood,d.moodEmoji??'',d.book])
const dirty=()=>!!draft&&mark(draft)!==draft.base
/** True while a letter for that day is open with changes that are not saved yet. */
export const writingLetter=day=>draft?.day===day&&dirty()
const shownPhotos=(ctx,day)=>photosOn(ctx,day).map(p=>({id:p.id,kind:p.data.kind,caption:p.data.caption??'',src:p.data.thumb}))

// Unsaved letters survive a closed tab, a look at another day, or a phone that ran out of memory.
const keptLetters=()=>{try{return JSON.parse(localStorage.getItem(DRAFTS)??'{}')??{}}catch{return {}}}
function keep(){
  clearTimeout(keepTimer);if(!draft)return
  const all=keptLetters()
  if(dirty())all[draft.day]={stamp:draft.stamp,page:draft.page,mood:draft.mood,moodEmoji:draft.moodEmoji,book:draft.book}
  else if(all[draft.day])delete all[draft.day]
  else return
  try{if(Object.keys(all).length)localStorage.setItem(DRAFTS,JSON.stringify(all));else localStorage.removeItem(DRAFTS)}catch{/* Storage is full; the letter is still open on screen. */}
}
const keepSoon=()=>{clearTimeout(keepTimer);keepTimer=setTimeout(keep,400)}
addEventListener('pagehide',keep)
document.addEventListener('visibilitychange',()=>{if(document.hidden)keep()})

function openDay(ctx,fresh=false){
  const day=ctx.day(),record=journalOn(ctx,day),stamp=record?.updatedAt??0
  if(!fresh&&draft?.day===day){
    // A sync may bring a newer letter. It replaces the open one only when nothing unsaved would be lost.
    if(draft.stamp===stamp)return
    if(dirty()){draft.status='This letter also changed on another device. Saving keeps your version.';return}
  }
  if(!fresh)keep()
  const data=record?.data,page=openLetter(data&&{...data,day},day,photosOn(ctx,day).length,innerWidth<700?'portrait':'landscape')
  draft={day,stamp,page,mood:data?.mood??'',moodEmoji:data?.moodEmoji,book:data?.book??'Daily life',status:''}
  draft.base=mark(draft)
  const kept=fresh?null:keptLetters()[day]
  if(kept?.page?.texts){
    Object.assign(draft,{page:kept.page,mood:kept.mood,moodEmoji:kept.moodEmoji,book:kept.book})
    if(dirty())draft.status=kept.stamp===stamp?'Your unsaved letter is back.':'This letter changed after your unsaved version. Saving keeps yours.'
  }
}

function fields(){
  let n=0
  return draft.page.texts.map(t=>{
    if(t.kind==='title')return '<label class="field">Title<input name="title" data-text="'+esc(t.id)+'" maxlength="120" value="'+esc(t.text)+'" placeholder="A title for this day"></label>'
    n++
    return '<label class="field">'+(n===1?'Letter':'Text '+n)+'<textarea name="'+(n===1?'body':'text-'+esc(t.id))+'" data-text="'+esc(t.id)+'" maxlength="30000" placeholder="'+(n===1?'What would you like to remember?':'Another thought')+'">'+esc(t.text)+'</textarea></label>'
  }).join('')
}
const statusText=()=>draft.status||(dirty()?'Unsaved changes':'')
export function journalPage(ctx){
  openDay(ctx)
  const day=ctx.day(),working=ctx.photoWork(),face=moodEmoji(draft),text=query.trim().toLowerCase()
  const letters=ctx.records().filter(r=>r.type==='journal'&&!r.deleted).sort((a,b)=>b.data.day.localeCompare(a.data.day)).filter(r=>[r.data.title,r.data.day,r.data.book,r.data.body,r.data.mood].join(' ').toLowerCase().includes(text))
  return '<div class="journal-page"><section class="card letter" data-key="letter"><form id="journal-form">'+
    '<div class="letter-top"><div class="letter-day"><button type="button" class="icon-btn small" data-letter-day="-1" aria-label="Previous day">'+icon('chevron-left',18)+'</button><label><strong>'+esc(prettyDay(day))+'</strong><input type="date" data-letter-date value="'+day+'" aria-label="Go to a day"></label><button type="button" class="icon-btn small" data-letter-day="1" aria-label="Next day">'+icon('chevron-right',18)+'</button></div>'+
      '<button type="button" class="btn mood-btn" data-mood aria-label="Mood'+(draft.mood?': '+esc(draft.mood):'')+'">'+(face?'<span class="emoji">'+esc(face)+'</span>'+esc(draft.mood):icon('plus',15)+'Mood')+'</button></div>'+
    '<div id="paper-host" data-keep data-key="paper"></div>'+
    '<div class="letter-fields">'+fields()+'</div>'+
    '<div class="letter-foot"><button type="button" class="btn" id="upload"'+(working?' disabled':'')+'>'+icon('image',17)+(working?'Preparing…':'Add photos')+'</button><small id="letter-status" role="status" class="'+(draft.failed?'failed':'')+'">'+esc(statusText())+'</small><button type="button" class="link" data-letter-discard'+(dirty()?'':' hidden')+'>Discard changes</button><button class="btn primary">'+icon('tick',16)+'Save journal</button></div></form></section>'+
    '<div class="cal-side"><section class="card mini-month">'+monthBar(ctx)+monthGrid(ctx,'journal')+'</section>'+
    '<section class="card"><header class="card-head">'+icon('book',21,1.8)+'<h2>Letters</h2><span class="tag">'+letters.length+'</span></header>'+
      '<label class="field">Notebook<input data-book maxlength="60" list="letter-books" value="'+esc(draft.book)+'"></label><datalist id="letter-books">'+[...new Set(['Daily life','Food notes','Little trips',...letters.map(r=>r.data.book)])].filter(Boolean).map(b=>'<option value="'+esc(b)+'">').join('')+'</datalist>'+
      '<label class="search">'+icon('search',16)+'<input type="search" id="letter-search" value="'+esc(query)+'" placeholder="Search letters" aria-label="Search letters"></label>'+
      '<div class="stack letters">'+(letters.slice(0,40).map(r=>'<button type="button" class="note" data-letter="'+esc(r.data.day)+'" data-key="letter-'+esc(r.data.day)+'" aria-pressed="'+(r.data.day===day)+'"><strong>'+(moodEmoji(r.data)?'<span class="emoji">'+esc(moodEmoji(r.data))+'</span> ':'')+esc(r.data.title||r.data.body.trim().slice(0,40)||r.data.mood||'Letter')+'</strong><small>'+esc(prettyDay(r.data.day,{month:'short',day:'numeric',year:'numeric'})+' · '+r.data.book)+'</small></button>').join('')||'<p class="empty">'+(text?'No matching letters.':'Letters you save appear here.')+'</p>')+'</div></section>'+
    exchangeMarkup(ctx.records(),day)+'</div></div>'
}

/** Runs after every render: starts, refreshes or releases the page editor. */
export function journalMounted(ctx){
  const next=document.getElementById('paper-host')
  if(!next){if(editor){editor.destroy();editor=host=null}return}
  if(next!==host){
    editor?.destroy();host=next
    editor=new PaperEditor(host,{
      onChange:value=>{
        const count=draft.page.texts.length
        draft.page=value;draft.status='';draft.failed=false;keepSoon()
        if(value.texts.length!==count)ctx.render();else followPage()
      },
      onSelect:(item,how)=>{if(item?.kind==='text'&&how==='tap')fieldOf(item.id)?.focus()},
      sharp:async id=>ctx.records().find(r=>r.id===id)?.data?.picture??null
    })
    draft.loaded=false
  }
  if(!draft.loaded){draft.loaded=true;editor.load(draft.page,shownPhotos(ctx,draft.day));draft.photos=''}
  const photos=shownPhotos(ctx,draft.day),key=photos.map(p=>p.id).join()
  if(draft.photos!==key){draft.photos=key;editor.setPhotos(photos)}
}
const fieldOf=id=>document.querySelector('#journal-form [data-text="'+CSS.escape(id)+'"]')
/** Keeps the fields, the status line and the page in step without redrawing everything. */
function followPage(){
  for(const t of draft.page.texts){const el=fieldOf(t.id);if(el&&el!==document.activeElement&&el.value!==t.text)el.value=t.text}
  const status=document.getElementById('letter-status');if(status){status.textContent=statusText();status.classList.toggle('failed',!!draft.failed)}
  const discard=document.querySelector('[data-letter-discard]');if(discard)discard.hidden=!dirty()
}

function pickMood(ctx){
  let custom=false
  const used=new Map([...journalMoods,...ctx.records().filter(r=>r.type==='journal'&&!r.deleted&&r.data.mood).map(r=>({label:r.data.mood,emoji:moodEmoji(r.data)}))].map(m=>[m.label+'|'+m.emoji,m]))
  const use=(mood,emoji)=>{draft.mood=mood;draft.moodEmoji=emoji;draft.status='';keepSoon();d.finish();ctx.render()}
  const d=openDialog({
    className:'mood-dialog',label:'Mood',
    draw:()=>dialogHead('How was it?')+'<div class="dialog-body">'+(custom
      ?'<form id="mood-form"><label class="field">Mood<input name="label" maxlength="60" required placeholder="Peaceful" value="'+esc(draft.mood)+'"></label><label class="field">Emoji<input name="emoji" class="emoji" maxlength="32" required placeholder="🌿" value="'+esc(moodEmoji(draft))+'"></label><button class="btn primary">Use this mood</button></form>'
      :'<div class="mood-grid">'+[...used.values()].map(m=>'<button type="button" data-label="'+esc(m.label)+'" data-emoji="'+esc(m.emoji)+'" aria-pressed="'+(draft.mood===m.label)+'"><span class="emoji">'+esc(m.emoji)+'</span>'+esc(m.label)+'</button>').join('')+'</div>')+'</div>'+
      '<footer class="dialog-foot"><button type="button" class="btn" data-custom>'+(custom?'Back':'Your own mood')+'</button>'+(draft.mood?'<button type="button" class="btn" data-clear>No mood</button>':'')+'</footer>',
    onClick:b=>{if(b.dataset.label)use(b.dataset.label,b.dataset.emoji);if('custom'in b.dataset){custom=!custom;d.update()}if('clear'in b.dataset)use('',undefined)},
    onSubmit:form=>{const f=Object.fromEntries(new FormData(form)),emoji=f.emoji.trim();if(!validMoodEmoji(emoji)){toast('Choose one emoji.',{error:true});return}use(f.label.trim(),emoji)}
  })
}
export function journalClick(b,ctx){
  const d=b.dataset
  if(d.letterDay){ctx.setDay(shift(ctx.day(),Number(d.letterDay)));return true}
  if(d.letter){ctx.setDay(d.letter);document.querySelector('.main')?.scrollTo(0,0);scrollTo(0,0);return true}
  if('mood'in d){pickMood(ctx);return true}
  if('letterDiscard'in d){openDay(ctx,true);keep();ctx.render();return true}
  return false
}
export function journalInput(target,ctx,event){
  if(target.dataset?.text&&target.closest('#journal-form')){editor?.setText(target.dataset.text,target.value);return true}
  if('book'in(target.dataset??{})){draft.book=target.value;draft.status='';keepSoon();followPage();return true}
  if(target.id==='letter-search'){query=target.value;ctx.render();return true}
  if('letterDate'in(target.dataset??{})){if(event.type==='change'&&target.value)ctx.setDay(target.value);return true}
  return false
}
export async function journalSubmit(form,_submitter,ctx){
  if(form.id!=='journal-form')return false
  // The fields are read once more so that text from autofill or dictation is never missed.
  for(const el of form.querySelectorAll('[data-text]')){const t=draft.page.texts.find(x=>x.id===el.dataset.text);if(t&&t.text!==el.value)editor?.setText(t.id,el.value)}
  const day=draft.day,old=journalOn(ctx,day),{title,body,layout}=closeLetter(draft.page,photosOn(ctx,day))
  if(!old&&!title.trim()&&!body.trim()&&!draft.mood&&!dirty()){toast('Write something first.');return true}
  const record=make('journal',{day,title,body,mood:draft.mood,moodEmoji:draft.moodEmoji,book:draft.book||'Daily life',layout},old?.id||'journal:'+day)
  record.updatedAt=Math.max(record.updatedAt,(old?.updatedAt??0)+1)
  try{
    draft.stamp=record.updatedAt;draft.base=mark(draft)
    await ctx.save([record]);keep();draft.status='';draft.failed=false
    ctx.render();toast('Journal saved.')
  }catch(error){
    console.error('Journal not saved',error)
    draft.base='';draft.stamp=old?.updatedAt??0;draft.failed=true;draft.status='Not saved. Your letter is still here, so you can try again.';keepSoon();ctx.render()
  }
  return true
}
