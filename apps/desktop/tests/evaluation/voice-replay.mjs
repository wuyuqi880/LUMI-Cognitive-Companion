import {readFileSync,writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {ConversationService} from '../../src/main/cognitive/conversation.ts'
import {CognitiveService} from '../../src/main/cognitive/store.ts'
const base=resolve('../../docs/evaluation/phase-c')
const sources=['voice-mandarin-explicit-matched-speaker.json','windows-voice-independent.json']
const now=new Date(2026,11,20,10)
const kokoroGold=[
 [['复习笔记','復習筆記'],21,17],
 [['准备材料','準備材料'],21,9],
 [['整理书桌','整理書桌'],21,15],
 [['阅读课本','閱讀課本'],21,19],
 [['练习吉他','練習吉他'],21,16],
 [null,null,null]
]
const norm=s=>Array.from(String(s??'').normalize('NFKC').toLowerCase().replace(/[\p{P}\p{Z}~～]/gu,''))
function titleEquiv(actual,variants){
 const letters=norm(actual),expected=variants.map(norm)
 // Script variants of the same title can mix per character. No phonetic substitution or guessing.
 return expected.some(x=>x.length===letters.length)&&letters.every((letter,i)=>expected.some(x=>x.length===letters.length&&x[i]===letter))
}
const results=[]
for(const source of sources){
 const raw=JSON.parse(readFileSync(resolve(base,source),'utf8'))
 const rows=[]
 for(const sample of raw.results){
  if(!sample.transcribed)continue
  const gold=source.startsWith('voice-')?kokoroGold[sample.id-7]:[sample.expectedTitles,...(sample.reference.includes('后天')?[22,10]:sample.expectedTitles?[21,sample.id===1?17:sample.id===2?9:sample.id===3?15:sample.id===4?19:sample.id===5?16:sample.id===8?14:sample.id===9?8:sample.id===11?8:sample.id===12?15:14]:[null,null])]
  const [titles,day,hour]=gold
  const db=new CognitiveService(':memory:');let reply
  try{reply=await new ConversationService(db).turn(sample.transcribed,'voice',now)}finally{db.close()}
  const a=reply.analysis?.[0],date=new Date(a?.dueAt??'')
  const pass=titles?reply.confirmable===true&&titleEquiv(a?.title,titles)&&date.getDate()===day&&date.getHours()===hour:a?.intent==='query'
  rows.push({id:sample.id,language:sample.language,reference:sample.reference,transcribed:sample.transcribed,expectedTitles:titles,actualTitle:a?.title,actualDate:a?.dueAt,intent:a?.intent,pass})
 }
 results.push({source,summary:Object.fromEntries([...new Set(rows.map(r=>r.language))].map(l=>[l,{passed:rows.filter(r=>r.language===l&&r.pass).length,total:rows.filter(r=>r.language===l).length}])),rows})
}
writeFileSync(resolve(base,'voice-transcript-replay.json'),JSON.stringify({synthetic:true,notes:'Replay stored transcripts, no new acoustic inference. Evaluation accepts per-character mixing of predeclared simplified/traditional title variants, unlike original strict comparisons. Not a direct like-for-like accuracy increase; inspect rows.',results},null,2))
console.log(JSON.stringify(results.map(({source,summary,rows})=>({source,summary,failures:rows.filter(r=>!r.pass).map(({id,reference,transcribed,actualTitle})=>({id,reference,transcribed,actualTitle}))}))))
