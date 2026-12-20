import { safeStorage } from 'electron'
import { existsSync,readFileSync,writeFileSync,renameSync,mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'
import { DEFAULT_AI_SETTINGS,VOICE_SAMPLE,type AISettings,type AIStatus,type AIActivity,type MemoryEntry } from '../../shared/ai-types.ts'
import { cloudAllowed,privateContent,publicTextEligible,validateAISettings } from './ai-policy.ts'
import { GeminiProvider,type ModelMessage,type Usage } from './gemini.ts'
import { LiveSession } from './gemini-live.ts'
import type { LiveEvent } from '../../shared/ai-types.ts'

export class AIService {
  private settings:AISettings={...DEFAULT_AI_SETTINGS}
  private activity:AIActivity[]=[]
  private memories:MemoryEntry[]=[]
  private key=''
  private publicSession=false
  private approvedHistory:ModelMessage[]=[]
  private speakable=''
  private controller:AbortController|undefined
  private speechController:AbortController|undefined
  private readonly provider=new GeminiProvider()
  private live:LiveSession|undefined
  private readonly path:string
  constructor(root:string){
    mkdirSync(root,{recursive:true});this.path=join(root,'lumi-ai-v1.json')
    try {
      const raw=JSON.parse(readFileSync(this.path,'utf8'))
      this.settings=validateAISettings(raw.settings)
      this.activity=Array.isArray(raw.activity)?raw.activity.filter((x:AIActivity)=>x&&typeof x.at==='string'&&Date.parse(x.at)>Date.now()-30*86400000).slice(-500):[]
      if(this.available()&&typeof raw.encrypted==='string'){
        const data=JSON.parse(safeStorage.decryptString(Buffer.from(raw.encrypted,'base64')))
        this.key=typeof data.key==='string'?data.key:''
        this.memories=Array.isArray(data.memories)?data.memories.slice(0,100):[]
      }
    }catch{ /* No secret is loaded from a malformed or unavailable vault. */ }
    if(this.available()&&this.key&&this.pruneMemory())this.persist()
  }
  private pruneMemory():boolean{if(!this.settings.memoryRetentionDays)return false;const before=this.memories.length,limit=Date.now()-this.settings.memoryRetentionDays*86400000;this.memories=this.memories.filter(m=>Date.parse(m.createdAt)>=limit);return this.memories.length!==before}
  private available():boolean{return safeStorage.isEncryptionAvailable() && !(process.platform==='linux' && safeStorage.getSelectedStorageBackend()==='basic_text')}
  private persist():void{
    const previous=existsSync(this.path)?JSON.parse(readFileSync(this.path,'utf8')):{}
    const encrypted=this.available()?safeStorage.encryptString(JSON.stringify({key:this.key,memories:this.memories})).toString('base64'):previous.encrypted
    const tmp=this.path+'.tmp'
    writeFileSync(tmp,JSON.stringify({settings:this.settings,activity:this.activity.slice(-500),encrypted}),{mode:0o600})
    renameSync(tmp,this.path)
  }
  private today():number{return this.activity.filter(a=>a.at.slice(0,10)===new Date().toISOString().slice(0,10)).length}
  status():AIStatus{if(this.available()&&this.pruneMemory())this.persist();return {settings:{...this.settings},hasKey:!!this.key,encryptionAvailable:this.available(),requestsToday:this.today(),activity:this.activity.slice(-20).reverse(),memories:this.memories.map(m=>({...m})),publicSession:this.publicSession}}
  saveSettings(raw:unknown):AIStatus{
    const settings=validateAISettings(raw)
    this.stopLive();this.cancel();this.stopSpeech();this.approvedHistory=[];this.speakable='';this.publicSession=false;this.settings=settings;this.pruneMemory();this.persist();return this.status()
  }
  setKey(raw:unknown):AIStatus{
    if(!this.available())throw new Error('Secure OS storage unavailable. No key was saved.')
    if(typeof raw!=='string'||raw.trim().length<20||raw.length>250||!/^[A-Za-z0-9_.-]+$/.test(raw.trim()))throw new Error('Enter a valid Gemini API key.')
    this.stopLive();this.cancel();this.stopSpeech();this.approvedHistory=[];this.speakable='';this.publicSession=false;this.key=raw.trim();this.persist();return this.status()
  }
  clearKey():AIStatus{if(!this.available())throw new Error('Secure OS storage unavailable.');this.stopLive();this.cancel();this.stopSpeech();this.publicSession=false;this.key='';this.approvedHistory=[];this.speakable='';this.persist();return this.status()}
  addMemory(raw:unknown):AIStatus{
    if(!this.available())throw new Error('Secure OS storage unavailable.')
    if(typeof raw!=='string'||!raw.trim()||raw.length>400||this.memories.length>=100)throw new Error('Enter a memory up to 400 characters (maximum 100).')
    if(this.memories.some(m=>m.text.toLowerCase()===raw.trim().toLowerCase()))return this.status();
    this.memories.push({id:randomUUID(),text:raw.trim(),createdAt:new Date().toISOString()});this.persist();return this.status()
  }
  editMemory(id:unknown,text:unknown):AIStatus{if(!this.available())throw new Error('Secure OS storage unavailable.');if(typeof id!=='string'||typeof text!=='string'||!text.trim()||text.length>400)throw new Error('Invalid memory edit.');const m=this.memories.find(x=>x.id===id);if(!m)throw new Error('Memory no longer exists.');m.text=text.trim();m.createdAt=new Date().toISOString();this.persist();return this.status()}
  forgetExact(text:string):boolean{const match=this.memories.find(m=>m.text.trim().toLowerCase()===text.trim().toLowerCase());if(!match)return false;this.deleteMemory(match.id);return true}
  deleteMemory(id:unknown):AIStatus{if(!this.available())throw new Error('Secure OS storage unavailable.');if(typeof id!=='string')throw new Error('Invalid memory.');this.memories=this.memories.filter(m=>m.id!==id);this.persist();return this.status()}
  clearMemory():AIStatus{if(!this.available())throw new Error('Secure OS storage unavailable.');this.memories=[];this.persist();return this.status()}
  resetHistory():void{this.publicSession=false;this.stopLive();this.cancel();this.stopSpeech();this.approvedHistory=[];this.speakable=''}
  setPublicSession(value:unknown):AIStatus{
    if(value!==true&&value!==false)throw new Error('Invalid chat authorization.');if(value===true)this.check();
    this.publicSession=value;if(!value){this.cancel();this.stopSpeech();this.approvedHistory=[];this.speakable=''}return this.status()
  }
  sessionApproved(value:unknown):boolean{return value===true&&this.publicSession&&this.settings.mode!=='offline'&&!!this.key}
  async previewVoice(raw:unknown):Promise<Uint8Array>{
    const config=validateAISettings(raw);if(config.mode==='offline')throw new Error('Offline mode blocks cloud voice previews.');this.stopSpeech();this.speechController=new AbortController();
    const out=await this.track('speech',()=>this.provider.speech(this.key,config,VOICE_SAMPLE,this.speechController?.signal));return out.wav
  }
  clearActivity():AIStatus{this.activity=this.activity.filter(a=>a.at.slice(0,10)===new Date().toISOString().slice(0,10));this.persist();return this.status()}
  localContext(text:string):string{
    if(this.available()&&this.pruneMemory())this.persist()
    const lower=text.toLowerCase();const words:string[]=lower.match(/[\p{L}\p{N}]{2,}/gu)??[];const grams=lower.match(/[\u3400-\u9fff]{2,}/g)?.flatMap(w=>Array.from({length:w.length-1},(_,i)=>w.slice(i,i+2)))??[];words.push(...grams)
    return this.memories.filter(m=>words.some(w=>m.text.toLowerCase().includes(w))).slice(0,4).map(m=>m.text).join('\n')
  }
  private check():void{if(this.settings.mode==='offline')throw new Error('Offline mode blocks cloud requests.');if(!this.key)throw new Error('Add a Gemini API key in Settings.');if(this.today()>=this.settings.dailyLimit)throw new Error('LUMI daily cloud request limit reached.')}
  private async track<T extends {usage:Usage}>(type:AIActivity['type'],fn:()=>Promise<T>):Promise<T>{
    this.check()
    const record:AIActivity={at:new Date().toISOString(),type,status:'failed'}
    this.activity.push(record);this.persist()
    try{const out=await fn();record.status='ok';Object.assign(record,out.usage);return out}finally{this.persist()}
  }
  async test():Promise<string>{const out=await this.track('test',()=>this.provider.chat(this.key,this.settings,[{role:'user',content:'Reply with a short greeting for a fictional demo.'}]));return out.text}
  async cloudChat(text:string,approved:unknown,onDelta?:(text:string)=>void):Promise<{text:string;proposal?:unknown}>{
    if(!this.sessionApproved(approved)||!cloudAllowed(this.settings,approved,text)||!publicTextEligible(text))throw new Error('This message is private, not approved, or cloud is disabled.')
    this.cancel();this.speakable='';this.controller=new AbortController();const controller=this.controller
    const messages=[...this.approvedHistory,{role:'user' as const,content:text}].slice(-6)
    const out=await this.track('chat',()=>this.provider.chat(this.key,this.settings,messages,controller.signal,onDelta))
    if(controller.signal.aborted)throw new Error('Cloud response cancelled.')
    // Only explicitly session-authorized, non-private turns and associated public replies are retained in session memory.
    if(!privateContent(out.text)&&!out.proposal)this.approvedHistory=[...messages,{role:'assistant' as const,content:out.text}].slice(-6)
    else this.approvedHistory=[]
    if(!out.proposal&&!privateContent(out.text))this.speakable=out.text.slice(0,900)
    return {text:out.text,proposal:out.proposal}
  }
  async speech(text:unknown):Promise<Uint8Array|null>{
    if(typeof text!=='string'||!this.settings.cloudSpeech||!cloudAllowed(this.settings,true,text)||text!==this.speakable)return null
    this.speakable='';this.stopSpeech();this.speechController=new AbortController()
    const out=await this.track('speech',()=>this.provider.speech(this.key,this.settings,text,this.speechController?.signal))
    return out.wav
  }
  async startLive(approved:unknown,emit:(event:LiveEvent)=>void):Promise<void>{
    if(approved!==true||this.settings.mode==='offline')throw new Error('Live requires Smart Mode and explicit cloud microphone consent.')
    this.check();if(this.live)throw new Error('A Live session is already active.')
    const record:AIActivity={at:new Date().toISOString(),type:'live',status:'failed'};this.activity.push(record);this.persist()
    const session=new LiveSession(this.key,this.settings,event=>{if(event.type==='closed'){if(this.live===session)this.live=undefined}if(event.type==='ready'){record.status='ok';this.persist()}emit(event)})
    this.live=session;try{await session.connect()}catch(e){session.close();throw e}
  }
  liveAudio(data:unknown):void{if(this.settings.mode==='offline')return;this.live?.audio(data)}
  stopLive():void{this.live?.close();this.live=undefined}
  cancel():void{this.controller?.abort();this.controller=undefined}
  stopSpeech():void{this.speechController?.abort();this.speechController=undefined}
  close():void{this.resetHistory();this.key=''}
}
