import {LocalModels} from '../../src/main/cognitive/local-models.ts'
import {ConversationService} from '../../src/main/cognitive/conversation.ts'
import {CognitiveService} from '../../src/main/cognitive/store.ts'
import {encodeWav} from '../../src/renderer/src/voice-capture.ts'
import {writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {performance} from 'node:perf_hooks'
const models=new LocalModels(process.env.LUMI_LOCAL_MODELS_DIR??resolve('.lumi-local-dev'))
const samples=[
 ['en','Remind me to review notes tomorrow at five PM','review notes',17],
 ['en','Add a task to prepare slides tomorrow at three PM','prepare slides',15],
 ['en','Remind me to read a book tomorrow at nine AM','read a book',9],
 ['en','Remind me to call the library tomorrow at four PM','call the library',16],
 ['en','Remind me to submit my essay tomorrow at six PM','submit my essay',18],
 ['en','What tasks are due tomorrow?',null,null],
 ['zh','提醒我明天下午五点复习笔记','复习笔记',17],
 ['zh','提醒我明天上午九点准备材料','准备材料',9],
 ['zh','帮我安排明天下午三点整理书桌','整理书桌',15],
 ['zh','提醒我明天晚上七点阅读课本','阅读课本',19],
 ['zh','明天下午四点练习吉他，提醒我','练习吉他',16],
 ['zh','明天有什么任务？',null,null]
]
function pcm(wav){
 const b=Buffer.from(wav);let fmt=null,data=null
 for(let i=12;i+8<=b.length;){const name=b.toString('ascii',i,i+4),len=b.readUInt32LE(i+4);if(i+8+len>b.length)throw Error('Malformed WAV');if(name==='fmt ')fmt=b.subarray(i+8,i+8+len);if(name==='data')data=b.subarray(i+8,i+8+len);i+=8+len+(len%2)}
 if(!fmt||!data||fmt.readUInt16LE(0)!==1||fmt.readUInt16LE(14)!==16)throw Error('Expected PCM16 audio')
 const channels=fmt.readUInt16LE(2),rate=fmt.readUInt32LE(4),out=new Float32Array(data.length/(2*channels))
 for(let i=0;i<out.length;i++){for(let j=0;j<channels;j++)out[i]+=data.readInt16LE((i*channels+j)*2)/32768/channels}
 return encodeWav([out],rate)
}
const tokenize=(s,l)=>l==='zh'?Array.from(s.normalize('NFKC').replace(/[\p{P}\p{Z}]/gu,'')):s.toLowerCase().replace(/[^\p{L}\p{N} ]/gu,' ').split(/\s+/).filter(Boolean)
function distance(a,b){let row=Array.from({length:b.length+1},(_,i)=>i);for(let i=0;i<a.length;i++){let next=[i+1];for(let j=0;j<b.length;j++)next[j+1]=Math.min(next[j]+1,row[j+1]+1,row[j]+(a[i]===b[j]?0:1));row=next}return row[b.length]}
const forced=process.argv[2]==='mandarin';const tag=process.argv[3];if(tag&&!/^[a-z0-9-]+$/.test(tag))throw Error('Invalid run tag');const results=[],output=resolve('../../docs/evaluation/phase-c/'+(forced?'voice-mandarin-explicit':'voice-synthetic')+(tag?'-'+tag:'')+'.json')
function save(){writeFileSync(output,JSON.stringify({synthetic:true,models:models.status(),note:'Kokoro-generated audio, not human microphone or subjective quality; no cloud.',languageMode:forced?'explicit Mandarin':'auto',planned:forced?6:samples.length,completed:results.length,results},null,2))}
try{
 console.log('Models',models.status())
 for(const [i,[language,reference,title,hour]] of samples.entries()){
  if(forced&&language!=='zh')continue
  const start=performance.now()
  try{
   const sound=await models.synthesize(reference,1,1);if(!sound)throw Error('Local TTS model unavailable')
   const wav=pcm(sound),sttStart=performance.now()
   const voice=await models.transcribe(wav,forced?'zh':'auto'),sttMs=performance.now()-sttStart
   const db=new CognitiveService(':memory:');let reply
   try{reply=await new ConversationService(db).turn(voice.text,'voice',new Date(2026,11,20,10))}finally{db.close()}
   const expected=tokenize(reference,language),actual=tokenize(voice.text,language),analysis=reply.analysis?.[0]
   const slotOk=title?reply.confirmable===true&&analysis?.title?.toLowerCase()===title&&new Date(analysis.dueAt).getDate()===21&&new Date(analysis.dueAt).getHours()===hour:analysis?.intent==='query'
   results.push({id:i+1,language,reference,transcribed:voice.text,detected:voice.language,editDistance:distance(expected,actual),referenceUnits:expected.length,slotOk,actualTitle:analysis?.title,actualDate:analysis?.dueAt,sttMs,ms:performance.now()-start})
  }catch(e){results.push({id:i+1,language,reference,error:e.message,slotOk:false,ms:performance.now()-start})}
  save();console.log('Sample',i+1,'of',samples.length,JSON.stringify(results.at(-1)))
 }
}finally{models.close();save()}
