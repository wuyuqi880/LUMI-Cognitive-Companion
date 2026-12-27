export type PhotoKind='scenery'|'food'|'drink'
export type LifePhoto={id:string;day:string;kind:PhotoKind;caption:string;thumb:string;hasOriginal?:boolean}
export type LifeUpload=Omit<LifePhoto,'id'> & {picture:string;original?:string;replaceId?:string}
export type JournalEntry={day:string;title:string;body:string;mood:string;moodEmoji?:string;book:string;updatedAt?:number;layout?:JournalLayout}

export const journalMoods=[
  {label:'Happy',emoji:'\u{1F60A}'},{label:'Calm',emoji:'\u{1F60C}'},{label:'Excited',emoji:'\u{1F929}'},
  {label:'Tired',emoji:'\u{1F634}'},{label:'Sad',emoji:'\u{1F622}'},{label:'Stressed',emoji:'\u{1F630}'},
  {label:'Loved',emoji:'\u{1F970}'},{label:'Grateful',emoji:'\u{1F64F}'},{label:'Hopeful',emoji:'\u{1F31F}'},
  {label:'Neutral',emoji:'\u{1F610}'},{label:'Angry',emoji:'\u{1F624}'},{label:'Confused',emoji:'\u{1F615}'}
] as const
export function validMoodEmoji(value:unknown):value is string{
  if(typeof value!=='string'||value.length>32||!value)return false
  return [...new Intl.Segmenter(undefined,{granularity:'grapheme'}).segment(value)].length===1 && /\p{Extended_Pictographic}|\p{Regional_Indicator}|\u20e3/u.test(value)
}
export function moodEmoji(entry?:Pick<JournalEntry,'mood'|'moodEmoji'>):string{
  if(!entry?.mood)return ''
  if(validMoodEmoji(entry.moodEmoji))return entry.moodEmoji
  return journalMoods.find(m=>m.label===entry.mood)?.emoji??'\u{1F4AD}'
}

export type JournalText={id:string;kind:'title'|'body';text:string;x:number;y:number;w:number;h:number}
export type JournalLayout={texts?:JournalText[];style:'cotton'|'lace'|'linen';orientation:'portrait'|'landscape';ruled:boolean;photos:Record<string,{x:number;y:number}>}
export function normalizeJournalLayout(value:unknown):JournalLayout{
  const v=value&&typeof value==='object'?value as Partial<JournalLayout>:{}
  const photos:JournalLayout['photos']={}
  if(v.photos&&typeof v.photos==='object')for(const [id,p] of Object.entries(v.photos).slice(0,200)){
    if(/^[a-zA-Z0-9_-]{1,100}$/.test(id)&&p&&Number.isFinite(p.x)&&Number.isFinite(p.y))photos[id]={x:Math.min(.92,Math.max(.08,p.x)),y:Math.min(.92,Math.max(.08,p.y))}
  }
  const texts:JournalText[]|undefined=Array.isArray(v.texts)?[]:undefined
  if(texts){const ids=new Set<string>();let total=0;let hasTitle=false
    for(const t of v.texts!.slice(0,40)){
      if(!t||typeof t.id!=='string'||!/^[a-zA-Z0-9_-]{1,100}$/.test(t.id)||ids.has(t.id)||typeof t.text!=='string'||![t.x,t.y,t.w,t.h].every(Number.isFinite))continue
      const kind=t.kind==='title'&&!hasTitle?'title':'body'
      const x=Math.max(.03,Math.min(.77,t.x)),y=Math.max(.04,Math.min(.83,t.y))
      const w=Math.max(.20,Math.min(.97-x,t.w)),h=Math.max(.10,Math.min(.96-y,t.h))
      const text=t.text.slice(0,kind==='title'?120:Math.max(0,30000-total));if(kind==='title')hasTitle=true;else total+=text.length+1
      ids.add(t.id);texts.push({id:t.id,kind,text,x,y,w,h})
    }
  }
  return {texts,style:v.style==='lace'||v.style==='linen'?v.style:'cotton',orientation:v.orientation==='portrait'?'portrait':'landscape',ruled:v.ruled!==false,photos}
}

export function journalTextBlocks(entry:JournalEntry):JournalText[]{
  return normalizeJournalLayout(entry.layout).texts??[{id:'title',kind:'title',text:entry.title,x:.06,y:.07,w:.88,h:.12},{id:'body',kind:'body',text:entry.body,x:.06,y:.23,w:.88,h:.27}]
}
