import {execFileSync} from 'node:child_process'
import {mkdtempSync,readFileSync,writeFileSync,rmSync,mkdirSync} from 'node:fs'
import {resolve,join} from 'node:path'
import {performance} from 'node:perf_hooks'
import {LocalModels} from '../../src/main/cognitive/local-models.ts'
import {ConversationService} from '../../src/main/cognitive/conversation.ts'
import {CognitiveService} from '../../src/main/cognitive/store.ts'
import {encodeWav} from '../../src/renderer/src/voice-capture.ts'
const models=new LocalModels(resolve('.lumi-local-dev'))
const samples=[
 ['zh','提醒我明天下午五点复习笔记',['复习笔记','復習筆記','复習筆記'],21,17],
 ['zh','提醒我明天上午九点准备材料',['准备材料','準備材料'],21,9],
 ['zh','帮我安排明天下午三点整理书桌',['整理书桌','整理書桌'],21,15],
 ['zh','提醒我明天晚上七点阅读课本',['阅读课本','閱讀課本'],21,19],
 ['zh','明天下午四点练习吉他，提醒我',['练习吉他','練習吉他'],21,16],
 ['zh','明天有什么任务？',null,null,null],
 ['zh','提醒我后天上午十点参加讨论',['参加讨论','參加討論'],22,10],
 ['zh','提醒我明天下午两点交作业',['交作业','交作業'],21,14],
 ['zh','帮我安排明天早上八点买早餐',['买早餐','買早餐'],21,8],
 ['zh','查看今天的任务',null,null,null],
 ['en','Remind me to charge my laptop tomorrow at eight AM',['charge my laptop'],21,8],
 ['en','Remind me to wash my car tomorrow at three PM',['wash my car'],21,15],
 ['en','Add a task to visit the museum tomorrow at two PM',['visit the museum'],21,14],
 ['en','Show my tasks for tomorrow',null,null,null]
]
const dir=mkdtempSync(resolve('.lumi-test-temp/windows-voice-'))
const ps=`$ErrorActionPreference='Stop'; [Console]::InputEncoding=[Text.Encoding]::UTF8; Add-Type -AssemblyName System.Speech; $data=[Console]::In.ReadToEnd() | ConvertFrom-Json; $s=New-Object System.Speech.Synthesis.SpeechSynthesizer; try { $name=if($data.language -eq 'zh') {'Microsoft Huihui Desktop'} else {'Microsoft Zira Desktop'}; $s.SelectVoice($name); $s.SetOutputToWaveFile($data.path); $s.Speak($data.text) } finally { $s.Dispose() }`
const encoded=Buffer.from(ps,'utf16le').toString('base64')
function pcm(wav){
 let fmt,data;for(let i=12;i+8<=wav.length;){const name=wav.toString('ascii',i,i+4),len=wav.readUInt32LE(i+4);if(i+8+len>wav.length)throw Error('Malformed WAV');if(name==='fmt ')fmt=wav.subarray(i+8,i+8+len);if(name==='data')data=wav.subarray(i+8,i+8+len);i+=8+len+(len%2)}
 if(!fmt||!data||fmt.readUInt16LE(0)!==1||fmt.readUInt16LE(14)!==16)throw Error('Expected PCM16')
 const channels=fmt.readUInt16LE(2),rate=fmt.readUInt32LE(4),out=new Float32Array(data.length/(channels*2));for(let i=0;i<out.length;i++)for(let j=0;j<channels;j++)out[i]+=data.readInt16LE((i*channels+j)*2)/32768/channels
 return encodeWav([out],rate)
}
const normalize=x=>String(x??'').normalize('NFKC').toLowerCase().replace(/[\p{P}\p{Z}~～]/gu,'')
const results=[],output=resolve('../../docs/evaluation/phase-c/windows-voice-independent.json')
function save(){writeFileSync(output,JSON.stringify({synthetic:true,source:'Windows installed Microsoft Huihui / Zira desktop voices',notes:'Independent synthesis engine, known language, local Whisper; accepted predeclared equivalent traditional title variants. Synthetic audio, not real microphone or human speech.',planned:samples.length,results},null,2))}
try{
 for(const [i,[language,reference,titles,day,hour]] of samples.entries()){
 const start=performance.now()
 try{
  const path=join(dir,i+'.wav')
  execFileSync('powershell.exe',['-NoProfile','-NonInteractive','-EncodedCommand',encoded],{input:JSON.stringify({language,path,text:reference}),encoding:'utf8',windowsHide:true,timeout:30000})
  const wave=pcm(readFileSync(path)),t=performance.now(),voice=await models.transcribe(wave,language),sttMs=performance.now()-t
  const db=new CognitiveService(':memory:');let reply;try{reply=await new ConversationService(db).turn(voice.text,'voice',new Date(2026,11,20,10))}finally{db.close()}
  const a=reply.analysis?.[0],d=new Date(a?.dueAt??'')
  const dateOk=titles?d.getDate()===day&&d.getHours()===hour:null,titleOk=titles?titles.some(x=>normalize(x)===normalize(a?.title)):null
  const pass=titles?reply.confirmable===true&&dateOk&&titleOk:a?.intent==='query'
  results.push({id:i+1,language,reference,expectedTitles:titles,transcribed:voice.text,actualTitle:a?.title,actualDate:a?.dueAt,intent:a?.intent,confirmable:!!reply.confirmable,dateOk,titleOk,pass,detected:voice.language,sttMs,ms:performance.now()-start})
 }catch(e){results.push({id:i+1,language,reference,error:e.message,pass:false,ms:performance.now()-start})}
 save();console.log('Sample '+(i+1)+'/'+samples.length,JSON.stringify(results.at(-1)))
 }
}finally{models.close();rmSync(dir,{recursive:true,force:true});save()}
console.log('Summary',JSON.stringify(Object.fromEntries(['zh','en'].map(l=>[l,{passed:results.filter(r=>r.language===l&&r.pass).length,total:results.filter(r=>r.language===l).length}]))))
