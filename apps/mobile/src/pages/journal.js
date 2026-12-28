// The day's letter.
import {esc,icon,prettyDay,toast} from '../ui.js'
import {make} from '../store.js'
import {exchangeMarkup} from '../exchange-mobile.js'
import {journalOn,monthBar,monthGrid} from './life.js'

export function journalPage(ctx){
  const day=ctx.day(),j=journalOn(ctx,day)?.data??{},blocks=Array.isArray(j.layout?.texts)?j.layout.texts:null
  return '<div class="calendar-layout view-journal"><section class="card cal-card">'+monthBar(ctx)+monthGrid(ctx,'journal')+'</section><div class="cal-side"><section class="card letter" data-key="letter-'+day+'"><header class="card-head">'+icon('letter',21,1.8)+'<h2>'+esc(prettyDay(day))+'</h2></header><form id="journal-form">'+
    (blocks?'':'<label class="field">Title<input name="title" maxlength="120" value="'+esc(j.title)+'" placeholder="A title for this day"></label>')+
    '<label class="field">Mood &amp; emoji<span class="inline"><input name="mood" maxlength="60" value="'+esc(j.mood)+'" placeholder="Your mood"><input name="emoji" maxlength="32" value="'+esc(j.moodEmoji)+'" placeholder="😊"></span></label>'+
    (blocks?blocks.map((b,i)=>'<label class="field">'+esc(b.kind==='title'?'Title':'Text box '+(i+1))+'<textarea name="block'+i+'" maxlength="'+(b.kind==='title'?120:30000)+'">'+esc(b.text)+'</textarea></label>').join(''):'<label class="field">Letter<textarea name="body" maxlength="30000" placeholder="What would you like to remember?">'+esc(j.body)+'</textarea></label>')+
    '<button class="btn primary">Save journal</button></form></section>'+exchangeMarkup(ctx.records(),day)+'</div></div>'
}
export async function journalSubmit(form,_submitter,ctx){
  if(form.id!=='journal-form')return false
  const f=Object.fromEntries(new FormData(form)),day=ctx.day(),old=journalOn(ctx,day),layout=old?.data.layout
  const blocks=Array.isArray(layout?.texts)?layout.texts.map((b,i)=>({...b,text:f['block'+i]??b.text})):null
  const title=blocks?(blocks.find(b=>b.kind==='title')?.text||''):f.title
  const body=blocks?blocks.filter(b=>b.kind==='body').map(b=>b.text).join('\n'):f.body
  if(body.length>30000)throw Error('Letter text is too long')
  if(!title.trim()&&!body.trim()&&!f.mood.trim()&&!blocks)return true
  await ctx.save([make('journal',{day,title,body,mood:f.mood,moodEmoji:f.emoji,book:old?.data.book||'Daily life',...(layout?{layout:blocks?{...layout,texts:blocks}:layout}:{})},old?.id||'journal:'+day)])
  toast('Journal saved.')
  return true
}
