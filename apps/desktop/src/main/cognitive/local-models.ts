import { execFile, spawn, type ChildProcess } from 'node:child_process'
import { promisify } from 'node:util'
import { existsSync, statSync } from 'node:fs'
import { mkdtemp, writeFile, readFile, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { randomBytes, randomInt } from 'node:crypto'

const execute = promisify(execFile)
const wait = (ms: number): Promise<void> => new Promise(resolve=>setTimeout(resolve,ms))
export type VoiceResult = { text: string; language: string; seconds: number; signalDb: number; provider: 'whisper.cpp' }
export class LocalModels {
  private child: ChildProcess | undefined
  private speaker: ChildProcess | undefined
  private starting: Promise<void> | undefined
  private running = false
  private voiceBusy = false
  private port = 0
  private key = ''
  private root: string
  constructor(root: string) {this.root=root}
  private get voiceDir(): string {return join(this.root,'voice')}
  private get whisper(): string {return join(this.voiceDir,'runtime','Release','whisper-cli.exe')}
  private get voiceModel(): string {return join(this.voiceDir,'ggml-base.bin')}
  private get llama(): string {return join(this.root,'chat','runtime','llama-server.exe')}
  private get chatModel(): string {return join(this.root,'chat','qwen2.5-1.5b-instruct-q4_k_m.gguf')}
  status(): {voice: boolean; chat: boolean; chatRunning: boolean} {
    const valid=(path:string,min:number):boolean=>existsSync(path)&&statSync(path).size>=min
    return {voice:valid(this.whisper,1)&&valid(this.voiceModel,100_000_000),chat:valid(this.llama,1)&&valid(this.chatModel,1_000_000_000),chatRunning:this.running}
  }
  async transcribe(bytes: unknown, language: unknown): Promise<VoiceResult> {
    if(this.voiceBusy) throw new Error('A recording is already being transcribed.')
    if(!this.status().voice) throw new Error('Local Whisper model is not installed. Use text chat or run the model setup.')
    if(!(bytes instanceof Uint8Array) || bytes.byteLength<16044 || bytes.byteLength>2_000_044) throw new Error('Recording must be a 0.5–60 second mono WAV.')
    const wav=Buffer.from(bytes)
    if(wav.toString('ascii',0,4)!=='RIFF'||wav.toString('ascii',8,12)!=='WAVE'||wav.toString('ascii',36,40)!=='data'||wav.readUInt16LE(20)!==1||wav.readUInt16LE(22)!==1||wav.readUInt32LE(24)!==16000||wav.readUInt16LE(34)!==16||wav.readUInt32LE(40)!==wav.length-44||wav.length%2!==0) throw new Error('Invalid 16 kHz PCM recording.')
    let energy=0
    for(let i=44;i<wav.length;i+=2) {const x=wav.readInt16LE(i)/32768;energy+=x*x}
    const rms=Math.sqrt(energy/((wav.length-44)/2))
    const signalDb=Math.round(20*Math.log10(Math.max(rms,0.000001)))
    if(signalDb < -49) throw new Error('The recording is too quiet. Please try again closer to the microphone.')
    const lang=language==='zh'||language==='en'?language:'auto'
    this.voiceBusy=true
    let directory: string|undefined
    try {
      directory=await mkdtemp(join(this.voiceDir,'recording-'))
      const file=join(directory,'speech.wav'), out=join(directory,'result')
      await writeFile(file,wav)
      const {stderr}=await execute(this.whisper,['-m',this.voiceModel,'-f',file,'-l',lang,'-t','4','-ng','-oj','-of',out,'-np'],{timeout:120_000,maxBuffer:2_000_000,windowsHide:true,cwd:join(this.voiceDir,'runtime','Release')})
      const result=JSON.parse(await readFile(out+'.json','utf8')) as {result?:{language?:string};transcription?:{text?:string}[]}
      const text=(result.transcription??[]).map(part=>part.text??'').join(' ').replace(/\[(?:BLANK_AUDIO|MUSIC|NOISE|SILENCE)\]/gi,'').replace(/\s+/g,' ').trim()
      if(!text||text.length<2) throw new Error('No clear speech was recognized.')
      const detected=result.result?.language??stderr.match(/auto-detected language:\s*(\w+)/i)?.[1]??lang
      return {text,language:detected,seconds:Math.round((wav.length-44)/3200)/10,signalDb,provider:'whisper.cpp'}
    } finally {
      this.voiceBusy=false
      if(directory) await rm(directory,{recursive:true,force:true,maxRetries:3,retryDelay:100}).catch(()=>undefined)
    }
  }
  private endpoint(): string {return 'http://127.0.0.1:'+this.port}
  private async ensureChat(): Promise<void> {
    if(this.running) return
    if(this.starting) return this.starting
    if(!this.status().chat) throw new Error('Local LLM model is not installed.')
    const launch=async():Promise<void>=>{
      this.port=randomInt(20000,55000);this.key=randomBytes(24).toString('hex')
      const child=spawn(this.llama,['-m',this.chatModel,'--host','127.0.0.1','--port',String(this.port),'--api-key',this.key,'-c','2048','-t','4','-ngl','0','-np','1'],{cwd:join(this.root,'chat','runtime'),windowsHide:true,stdio:'ignore'})
      this.child=child
      let died=false
      child.once('error',()=>{died=true;this.running=false})
      child.once('exit',()=>{died=true;this.running=false;if(this.child===child)this.child=undefined})
      for(let i=0;i<90&&!died;i++) {
        try {
          const health=await fetch(this.endpoint()+'/health',{headers:{Authorization:'Bearer '+this.key},signal:AbortSignal.timeout(850)})
          if(health.ok&&!died) {this.running=true;return}
        } catch { /* Await model startup. */ }
        await wait(600)
      }
      child.kill();throw new Error('Local conversation model could not start.')
    }
    this.starting=launch()
    try {await this.starting} finally {this.starting=undefined}
  }
  async chat(messages:{role:'user'|'assistant';content:string}[]):Promise<string>{
    await this.ensureChat()
    const response=await fetch(this.endpoint()+'/v1/chat/completions',{
      method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+this.key},
      body:JSON.stringify({model:'local-qwen',messages:[{role:'system',content:'You are LUMI, a concise, friendly study companion. Answer in the language of the user. You cannot change any task, reminder, device or setting. Never claim that you saved or changed anything. If asked to act, suggest a clear task command. Keep responses practical, short and accurate.'},...messages.slice(-6).map(m=>({...m,content:m.content.slice(0,700)}))],max_tokens:180,temperature:0.4,stream:false}),signal:AbortSignal.timeout(120_000)})
    if(!response.ok)throw new Error('Local model HTTP '+response.status)
    const result=await response.json() as {choices?:{message?:{content?:string}}[]}
    const text=result.choices?.[0]?.message?.content?.trim()
    if(!text)throw new Error('No model response.')
    return text
  }
  async speak(input:unknown, language:unknown):Promise<void>{
    if(typeof input!=='string'||input.length>1000||!input.trim())throw new Error('Invalid speech reply.')
    if(process.platform!=='win32')throw new Error('Windows speech synthesis is unavailable.')
    this.stopSpeech()
    const culture=language==='zh'?'zh-CN':'en-US'
    const script="$ErrorActionPreference='Stop'; [Console]::InputEncoding=[Text.Encoding]::UTF8; Add-Type -AssemblyName System.Speech; $s=New-Object System.Speech.Synthesis.SpeechSynthesizer; try { $c='"+culture+"'; $v=$s.GetInstalledVoices() | Where-Object {$_.Enabled -and $_.VoiceInfo.Culture.Name -eq $c} | Select-Object -First 1; if(-not $v){throw 'Requested speech voice unavailable'}; $s.SelectVoice($v.VoiceInfo.Name); $s.Rate=0; $s.Speak([Console]::In.ReadToEnd()) } finally { $s.Dispose() }"
    await new Promise<void>((resolve,reject)=>{
      const child=spawn('powershell.exe',['-NoProfile','-NonInteractive','-EncodedCommand',Buffer.from(script,'utf16le').toString('base64')],{windowsHide:true,stdio:['pipe','ignore','pipe']})
      this.speaker=child
      let stopped=false
      let error=''
      child.stderr?.on('data',chunk=>{error+=String(chunk).slice(0,500)})
      child.once('error',reject)
      child.once('exit',code=>{stopped=this.speaker!==child;if(!stopped)this.speaker=undefined;if(code===0||stopped)resolve();else reject(new Error(error||'Speech synthesis failed.'))})
      child.stdin?.on('error',()=>undefined);child.stdin?.end(input,'utf8')
    })
  }
  stopSpeech():void{const speaker=this.speaker;this.speaker=undefined;speaker?.kill()}
  close():void {this.stopSpeech();this.running=false;this.child?.kill();this.child=undefined}
}
