import {useState} from 'react'
import {journalMoods,moodEmoji,validMoodEmoji,type JournalEntry} from '../../../shared/life'

type MoodValue=Pick<JournalEntry,'mood'|'moodEmoji'>
export function MoodPicker({item,entries,onChange}:{item:MoodValue;entries:JournalEntry[];onChange:(mood:MoodValue)=>void}):React.JSX.Element{
  const [open,setOpen]=useState(false)
  const [custom,setCustom]=useState(false)
  const [label,setLabel]=useState('')
  const [emoji,setEmoji]=useState('')
  const options=Array.from(new Map([...journalMoods,...entries.filter(e=>e.mood).map(e=>({label:e.mood,emoji:moodEmoji(e)}))].map(m=>[m.label+'|'+m.emoji,m])).values())
  const choose=(mood:string,moodEmoji?:string)=>{onChange({mood,moodEmoji});setOpen(false);setCustom(false)}
  const startCustom=()=>{setLabel(item.mood);setEmoji(moodEmoji(item));setCustom(true)}
  return <div className="journal-mood-picker" onKeyDown={e=>{if(e.key==='Escape'&&open){e.stopPropagation();e.preventDefault();setOpen(false)}}} onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget as Node))setOpen(false)}}>
    <button type="button" className="journal-mood-trigger" aria-label="Mood" aria-expanded={open} onClick={()=>{setOpen(!open);setCustom(false)}}>
      {item.mood?<><span className="journal-emoji">{moodEmoji(item)}</span><span>{item.mood}</span></>:'Mood'}<span aria-hidden="true">&#8964;</span>
    </button>
    {open&&<div className="journal-mood-popover">
      {!custom?<><div className="journal-mood-options">{options.map(m=><button type="button" key={m.label+m.emoji} aria-label={m.label} aria-pressed={item.mood===m.label&&moodEmoji(item)===m.emoji} onClick={()=>choose(m.label,m.emoji)}><span className="journal-emoji">{m.emoji}</span><span>{m.label}</span></button>)}</div>
        <div className="journal-mood-actions"><button type="button" onClick={startCustom}>+ Custom mood</button>{item.mood&&<button type="button" onClick={()=>choose('')}>Clear</button>}</div></>:
        <div className="journal-custom-mood">
          <label>Mood name<input value={label} aria-label="Custom mood name" placeholder="e.g. Peaceful" maxLength={60} onChange={e=>setLabel(e.target.value)}/></label>
          <label>Emoji<input className="journal-emoji" value={emoji} aria-label="Custom emoji" placeholder="Paste an emoji" maxLength={32} onChange={e=>setEmoji(e.target.value.trim())}/></label>
          <div className="journal-emoji-grid">{[...journalMoods.map(m=>m.emoji),'\u{1F338}','\u{1F308}','\u{1F4A4}','\u{1F90D}','\u{1F324}'].filter(validMoodEmoji).map(e=><button type="button" key={e} aria-label={'Choose '+e} aria-pressed={emoji===e} onClick={()=>setEmoji(e)}>{e}</button>)}</div>
          <div className="journal-mood-actions"><button type="button" onClick={()=>setCustom(false)}>Back</button><button type="button" className="journal-save" disabled={!label.trim()||!validMoodEmoji(emoji)} onClick={()=>choose(label.trim(),emoji)}>Use mood</button></div>
        </div>}
    </div>}
  </div>
}
