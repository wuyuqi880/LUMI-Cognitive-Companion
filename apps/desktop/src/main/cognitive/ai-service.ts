import { safeStorage } from 'electron'
import { existsSync,readFileSync,mkdirSync,statSync } from 'node:fs'
import { atomicWrite } from './data-crypto.ts'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'
import { DEFAULT_AI_SETTINGS,VOICE_SAMPLE,type AISettings,type AIStatus,type AIActivity,type MemoryEntry } from '../../shared/ai-types.ts'
import { cloudAllowed,privateContent,publicTextEligible,validateAISettings } from './ai-policy.ts'
import { GeminiProvider,type ModelMessage,type Usage } from './gemini.ts'
import { managedChat,managedLiveToken } from '../../shared/managed-cloud.ts'
import { LiveSession } from './gemini-live.ts'
import type { LiveEvent } from '../../shared/ai-types.ts'

export function validateMemories(value:unknown):MemoryEntry[]{
 if(!Array.isArray(value)||value.length>100)throw new Error('Invalid memory backup.')
 const ids=new Set<string>()
 return value.map(m=>{
  if(!m||typeof m.id!=='string'||!m.id||m.id.length>128||ids.has(m.id)||typeof m.text!=='string'||!m.text.trim()||m.text.length>400||typeof m.createdAt!=='string'||!Number.isFinite(Date.parse(m.createdAt)))throw new Error('Invalid memory backup.')
  ids.add(m.id);return {id:m.id,text:m.text,createdAt:m.createdAt}
 })
}
export class AIService {
  private unreadable=false
  private quotaDay=''
  private quotaCount=0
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
  private liveGeneration=0
  private liveOpening=false
  private readonly path:string
  constructor(root:string){
    mkdirSync(root,{recursive:true});this.path=join(root,'lumi-ai-v1.json')
    try {
      if(!existsSync(this.path))return
      const raw=JSON.parse(readFileSync(this.path,'utf8'))
      this.settings=validateAISettings(raw.settings)
      this.activity=Array.isArray(raw.activity)?raw.activity.filter((x:AIActivity)=>x&&typeof x.at==='string'&&Date.parse(x.at)>Date.now()-30*86400000).slice(-500):[]
      const today=new Date().toISOString().slice(0,10)
      this.quotaDay=today;this.quotaCount=raw.quotaDay===today&&Number.isInteger(raw.quotaCount)&&raw.quotaCount>=0?Math.max(raw.quotaCount,this.activity.filter(a=>a.at.slice(0,10)===today).length):this.activity.filter(a=>a.at.slice(0,10)===today).length
      if(typeof raw.encrypted==='string'){
        if(!this.available())throw new Error('Secure storage unavailable.')
        const data=JSON.parse(safeStorage.decryptString(Buffer.from(raw.encrypted,'base64')))
        this.key=typeof data.key==='string'?data.key:''
        this.memories=validateMemories(data.memories)
      }
    }catch{this.unreadable=true;this.key='';this.memories=[];this.settings={...DEFAULT_AI_SETTINGS,mode:'offline'}}
    if(this.available()&&this.pruneMemory())this.persist()
  }
  private pruneMemory():boolean{if(!this.settings.memoryRetentionDays)return false;const before=this.memories.length,limit=Date.now()-this.settings.memoryRetentionDays*86400000;this.memories=this.memories.filter(m=>Date.parse(m.createdAt)>=limit);return this.memories.length!==before}
  private available():boolean{return !this.unreadable && safeStorage.isEncryptionAvailable() && !(process.platform==='linux' && safeStorage.getSelectedStorageBackend()==='basic_text')}
  private persist():void{
    if(!this.available())throw new Error('Secure AI storage unavailable. Existing data was not replaced.')
    const encrypted=safeStorage.encryptString(JSON.stringify({key:this.key,memories:this.memories})).toString('base64')
    atomicWrite(this.path,Buffer.from(JSON.stringify({settings:this.settings,activity:this.activity.slice(-500),quotaDay:this.quotaDay,quotaCount:this.quotaCount,encrypted})))
  }
  private today():number{const day=new Date().toISOString().slice(0,10);if(this.quotaDay!==day){this.quotaDay=day;this.quotaCount=0}return this.quotaCount}
  private countRequest():void{this.today();this.quotaCount++}
  status():AIStatus{if(this.available()&&this.pruneMemory())this.persist();return {settings:{...this.settings},hasKey:!!this.key,managedAvailable:true,encryptionAvailable:this.available(),requestsToday:this.today(),activity:this.activity.slice(-20).reverse(),memories:this.memories.map(m=>({...m})),publicSession:this.publicSession}}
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
  clearMemory():AIStatus{if(!this.available())throw new Error('Secure OS storage unavailable.');return this.replaceMemories([])}
  resetHistory():void{this.publicSession=false;this.stopLive();this.cancel();this.stopSpeech();this.approvedHistory=[];this.speakable=''}
  setPublicSession(value:unknown):AIStatus{
    if(value!==true&&value!==false)throw new Error('Invalid chat authorization.');if(value===true)this.check();
    this.publicSession=value;if(!value){this.cancel();this.stopSpeech();this.approvedHistory=[];this.speakable=''}return this.status()
  }
  sessionApproved(value:unknown):boolean{return value===true&&this.publicSession&&this.settings.mode!=='offline'}
  async previewVoice(raw:unknown):Promise<Uint8Array>{
    if(!this.key)throw new Error('Optional personal key is required for cloud voice preview. Use local voice instead.');const config=validateAISettings(raw);if(config.mode==='offline')throw new Error('Offline mode blocks cloud voice previews.');this.stopSpeech();this.speechController=new AbortController();
    const out=await this.track('speech',()=>this.provider.speech(this.key,config,VOICE_SAMPLE,this.speechController?.signal));return out.wav
  }
  clearActivity():AIStatus{const old=this.activity;this.today();this.activity=[];try{this.persist()}catch(e){this.activity=old;throw e}return this.status()}
  memorySnapshot():MemoryEntry[]{if(!this.available())throw new Error('Secure memory storage unavailable.');return this.status().memories}
  replaceMemories(raw:unknown):AIStatus{if(!this.available())throw new Error('Secure memory storage unavailable.');const next=validateMemories(raw),old=this.memories;this.memories=next;this.pruneMemory();try{this.persist()}catch(e){this.memories=old;throw e}this.resetHistory();return this.status()}
  storageBytes():number{return existsSync(this.path)?statSync(this.path).size:0}
  localContext(text:string):string{
    if(this.available()&&this.pruneMemory())this.persist()
    const lower=text.toLowerCase();const words:string[]=lower.match(/[\p{L}\p{N}]{2,}/gu)??[];const grams=lower.match(/[\u3400-\u9fff]{2,}/g)?.flatMap(w=>Array.from({length:w.length-1},(_,i)=>w.slice(i,i+2)))??[];words.push(...grams)
    return this.memories.filter(m=>words.some(w=>m.text.toLowerCase().includes(w))).slice(0,4).map(m=>m.text).join('\n')
  }
  private check():void{if(this.settings.mode==='offline')throw new Error('Offline mode blocks cloud requests.');if(this.today()>=this.settings.dailyLimit)throw new Error('LUMI daily cloud request limit reached.')}
  private async track<T extends {usage:Usage}>(type:AIActivity['type'],fn:()=>Promise<T>):Promise<T>{
    this.check()
    const record:AIActivity={at:new Date().toISOString(),type,status:'failed'}
    this.countRequest();this.activity.push(record);this.persist()
    try{const out=await fn();record.status='ok';Object.assign(record,out.usage);return out}finally{this.persist()}
  }
  async test():Promise<string>{const out=await this.track('test',()=>this.key?this.provider.chat(this.key,this.settings,[{role:'user',content:'Reply with a short greeting for a fictional demo.'}]):managedChat('Hello'));return out.text}
  async cloudChat(text:string,approved:unknown,onDelta?:(text:string)=>void):Promise<{text:string;proposal?:unknown}>{
    if(!this.sessionApproved(approved)||!cloudAllowed(this.settings,approved,text)||!publicTextEligible(text))throw new Error('This message is private, not approved, or cloud is disabled.')
    this.cancel();this.speakable='';this.controller=new AbortController();const controller=this.controller
    const messages=[...this.approvedHistory,{role:'user' as const,content:text}].slice(-6)
    const out=await this.track('chat',()=>this.key?this.provider.chat(this.key,this.settings,messages,controller.signal,onDelta):managedChat(text,controller.signal))
    if(controller.signal.aborted)throw new Error('Cloud response cancelled.')
    // Only explicitly session-authorized, non-private turns and associated public replies are retained in session memory.
    if(!privateContent(out.text)&&!out.proposal)this.approvedHistory=[...messages,{role:'assistant' as const,content:out.text}].slice(-6)
    else this.approvedHistory=[]
    if(!out.proposal&&!privateContent(out.text))this.speakable=out.text.slice(0,900)
    return {text:out.text,proposal:out.proposal}
  }
  async speech(text:unknown):Promise<Uint8Array|null>{
    if(!this.key||typeof text!=='string'||!this.settings.cloudSpeech||!cloudAllowed(this.settings,true,text)||text!==this.speakable)return null
    this.speakable='';this.stopSpeech();this.speechController=new AbortController()
    const out=await this.track('speech',()=>this.provider.speech(this.key,this.settings,text,this.speechController?.signal))
    return out.wav
  }
  async startLive(approved:unknown,emit:(event:LiveEvent)=>void):Promise<void>{
    if(approved!==true||this.settings.mode==='offline')throw new Error('Live requires Smart Mode and explicit cloud microphone consent.')
    this.check();if(this.live||this.liveOpening)throw new Error('A Live session is already active.')
    const generation=++this.liveGeneration;this.liveOpening=true
    try{
    const record:AIActivity={at:new Date().toISOString(),type:'live',status:'failed'};this.countRequest();this.activity.push(record);this.persist()
    const config=this.key?this.settings:{...DEFAULT_AI_SETTINGS,voice:this.settings.voice}
    const key=this.key||await managedLiveToken(config.voice)
    if(generation!==this.liveGeneration)throw new Error('Live ended.')
    const session=new LiveSession(key,config,event=>{if(event.type==='closed'){if(this.live===session)this.live=undefined}if(event.type==='ready'){record.status='ok';this.persist()}emit(event)})
    this.live=session;try{await session.connect()}catch(e){session.close();throw e}
    }finally{if(generation===this.liveGeneration)this.liveOpening=false}
  }
  liveAudio(data:unknown):void{if(this.settings.mode==='offline')return;this.live?.audio(data)}
  stopLive():void{this.liveGeneration++;this.liveOpening=false;this.live?.close();this.live=undefined}
  cancel():void{this.controller?.abort();this.controller=undefined}
  stopSpeech():void{this.speechController?.abort();this.speechController=undefined}
  close():void{this.resetHistory();this.key=''}
}