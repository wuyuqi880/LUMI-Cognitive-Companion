import type { AISettings,LiveEvent } from '../../shared/ai-types.ts'
import { fromBase64,toBase64 } from '../../shared/sound.ts'
import { personalityPrompt } from './ai-policy.ts'
export const LIVE_MODEL='gemini-live-1'
export function liveSetup(config:AISettings){return {model:'models/'+LIVE_MODEL,generationConfig:{responseModalities:['AUDIO'],speechConfig:{voiceConfig:{prebuiltVoiceConfig:{voiceName:config.voice}}}},systemInstruction:{parts:[{text:personalityPrompt(config)+' This is an explicitly opted-in fictional/general conversation session. Do not request personal information; direct task actions to private chat. No tools are available.'}]},inputAudioTranscription:{},outputAudioTranscription:{},realtimeInputConfig:{activityHandling:'START_OF_ACTIVITY_INTERRUPTS'}}}
type ServerMessage={setupComplete?:object;serverContent?:{modelTurn?:{parts?:{inlineData?:{data?:string;mimeType?:string};text?:string}[]};inputTranscription?:{text?:string};outputTranscription?:{text?:string};interrupted?:boolean;turnComplete?:boolean};goAway?:object}
export class LiveSession{
  private socket:WebSocket|undefined
  private timeout:ReturnType<typeof setTimeout>|undefined
  private ready=false
  private ended=false
  private lastAudio=0
  private received=0
  private key:string
  private managed:boolean
  private config:AISettings
  private emit:(event:LiveEvent)=>void
  constructor(key:string,config:AISettings,emit:(event:LiveEvent)=>void){this.managed=key.startsWith('auth_tokens/');this.key=key;this.config=config;this.emit=emit}
  connect():Promise<void>{
    return new Promise((resolve,reject)=>{
      const socket=new WebSocket('wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.'+(this.managed?'BidiGenerateContentConstrained?access_token=':'BidiGenerateContent?key=')+encodeURIComponent(this.key))
      this.key='';this.socket=socket;socket.binaryType='arraybuffer'
      const handshake=setTimeout(()=>{reject(new Error('Live connection timed out.'));this.close()},15000)
      socket.addEventListener('open',()=>{if(this.ended)return;socket.send(JSON.stringify({setup:liveSetup(this.config)}))})
      socket.addEventListener('message',event=>{
        if(this.ended)return
        try{
          const raw=typeof event.data==='string'?event.data:new TextDecoder().decode(event.data as ArrayBuffer)
          const msg=JSON.parse(raw) as ServerMessage
          if(msg.setupComplete&&!this.ready){this.ready=true;clearTimeout(handshake);this.timeout=setTimeout(()=>this.close(),180000);this.emit({type:'ready'});resolve()}
          if(msg.goAway){this.close();return}
          const c=msg.serverContent;if(!c)return
          if(c.interrupted)this.emit({type:'interrupted'})
          if(c.inputTranscription?.text)this.emit({type:'transcript',role:'user',text:c.inputTranscription.text})
          if(c.outputTranscription?.text)this.emit({type:'transcript',role:'assistant',text:c.outputTranscription.text})
          for(const p of c.modelTurn?.parts??[]){if(p.inlineData?.data&&p.inlineData.mimeType?.startsWith('audio/pcm')){const audio=fromBase64(p.inlineData.data);if(audio.length&&audio.length<512000&&audio.length%2===0)this.emit({type:'audio',pcm:audio})}}
          if(c.turnComplete)this.emit({type:'turn-complete'})
        }catch{this.emit({type:'error',message:'Invalid Live server response.'});this.close()}
      })
      socket.addEventListener('error',()=>{clearTimeout(handshake);reject(new Error('Live connection failed. Please try again later.'));this.emit({type:'error',message:'Live connection failed. No automatic reconnect.'});this.close()})
      socket.addEventListener('close',()=>{clearTimeout(handshake);if(!this.ready&&!this.ended){this.emit({type:'error',message:'Live is unavailable. Try again later.'});reject(new Error('Live model unavailable or access denied.'))}this.close()})
    })
  }
  audio(data:unknown):void{
    if(!this.ready||this.ended||!this.socket||this.socket.readyState!==WebSocket.OPEN)return
    if(!(data instanceof Uint8Array)||data.length<2||data.length>32000||data.length%2)return
    const time=Date.now();if(time-this.lastAudio<15)return;this.lastAudio=time;this.received+=data.length
    if(this.received>180*32000||this.socket.bufferedAmount>128000){this.close();return}
    this.socket.send(JSON.stringify({realtimeInput:{audio:{mimeType:'audio/pcm;rate=16000',data:toBase64(data)}}}))
  }
  close():void{
    if(this.ended)return;this.ended=true;this.ready=false;clearTimeout(this.timeout);this.socket?.close();this.socket=undefined;this.key='';this.emit({type:'closed'})
  }
}
