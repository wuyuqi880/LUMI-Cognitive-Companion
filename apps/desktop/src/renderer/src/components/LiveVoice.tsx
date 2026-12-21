import {useEffect,useRef,useState} from 'react'
import {encodeWav} from '../voice-capture'
import type {LiveEvent} from '../../../shared/ai-types'
import {ChatConsent} from './ChatConsent'
type Props={enabled:boolean;unavailableHint:string;blocked:boolean;onActive:(active:boolean)=>void;onRefresh:()=>void;onTranscript:(event:Extract<LiveEvent,{type:'transcript'}>|{type:'ready'|'closed'|'interrupted'|'turn-complete'})=>void;onActivity:(activity:'Idle'|'Listening'|'Thinking'|'Speaking')=>void}
export function LiveVoice({enabled,unavailableHint,blocked,onActive,onRefresh,onActivity,onTranscript}:Props):React.JSX.Element{
  const [state,setState]=useState<'idle'|'connecting'|'listening'>('idle')
  const [notice,setNotice]=useState('')
  const [consent,setConsent]=useState(false)
  const [level,setLevel]=useState(0)
  const ctx=useRef<AudioContext|null>(null)
  const stream=useRef<MediaStream|null>(null)
  const nodes=useRef<AudioNode[]>([])
  const sources=useRef<Set<AudioBufferSourceNode>>(new Set())
  const next=useRef(0)
  const generation=useRef(0)
  const active=useRef(false)
  const clearPlayback=():void=>{for(const source of sources.current){try{source.stop()}catch{/* finished */}}sources.current.clear();next.current=0}
  const release=():void=>{generation.current++;active.current=false;clearPlayback();nodes.current.forEach(n=>{if(n instanceof ScriptProcessorNode)n.onaudioprocess=null;n.disconnect()});nodes.current=[];stream.current?.getTracks().forEach(t=>t.stop());stream.current=null;void ctx.current?.close().catch(()=>undefined);ctx.current=null}
  const stop=():void=>{onTranscript({type:'closed'});release();setState('idle');setLevel(0);onActive(false);void window.api.liveStop();onRefresh()}
  const handle=(event:LiveEvent):void=>{
    if(event.type==='closed'){onTranscript({type:'closed'});release();setState('idle');setLevel(0);onActive(false);onRefresh();return}
    if(event.type==='error'){setNotice(event.message);return}
    if(!active.current)return
    if(event.type==='interrupted'){onActivity('Listening');clearPlayback();onTranscript({type:'interrupted'});return}
    if(event.type==='transcript'){onTranscript(event);return}
    if(event.type==='turn-complete'){onActivity(sources.current.size?'Speaking':'Listening');onTranscript({type:'turn-complete'});return}
    if(event.type==='audio'&&ctx.current){onActivity('Speaking');
      const audio=ctx.current;const bytes=new Uint8Array(event.pcm);const samples=new Int16Array(bytes.buffer,bytes.byteOffset,bytes.byteLength/2)
      if(next.current>audio.currentTime+10){clearPlayback()}
      const buffer=audio.createBuffer(1,samples.length,24000);const data=buffer.getChannelData(0);for(let i=0;i<samples.length;i++)data[i]=samples[i]/32768
      const source=audio.createBufferSource();source.buffer=buffer;source.connect(audio.destination);sources.current.add(source);source.onended=()=>{sources.current.delete(source);if(!sources.current.size&&active.current)onActivity('Listening')}
      next.current=Math.max(next.current,audio.currentTime+0.04);source.start(next.current);next.current+=buffer.duration
    }
  }
  const handler=useRef(handle);handler.current=handle
  useEffect(()=>{const off=window.api.onLiveEvent(event=>handler.current(event));return()=>{off();release();void window.api.liveStop()}},[])
  useEffect(()=>{if(!enabled&&active.current)stop()},[enabled])
  const start=async():Promise<void>=>{
    if(!enabled||blocked||active.current)return
    const id=++generation.current;active.current=true;setState('connecting');setNotice('');onTranscript({type:'ready'});onActive(true)
    try{
      const audio=new AudioContext();ctx.current=audio;await audio.resume()
      await window.api.liveStart(true)
      if(!active.current||id!==generation.current)return
      const mic=await navigator.mediaDevices.getUserMedia({audio:{channelCount:1,echoCancellation:true,noiseSuppression:true,autoGainControl:true},video:false})
      if(!active.current||id!==generation.current){mic.getTracks().forEach(t=>t.stop());return}
      stream.current=mic;const input=audio.createMediaStreamSource(mic);const processor=audio.createScriptProcessor(4096,1,1);const muted=audio.createGain();muted.gain.value=0
      nodes.current=[input,processor,muted]
      processor.onaudioprocess=e=>{if(!active.current||id!==generation.current)return;const raw=e.inputBuffer.getChannelData(0);let energy=0;for(const v of raw)energy+=v*v;setLevel(Math.min(1,Math.sqrt(energy/raw.length)*10));window.api.liveAudio(encodeWav([new Float32Array(raw)],audio.sampleRate).slice(44))}
      input.connect(processor);processor.connect(muted);muted.connect(audio.destination);setState('listening')
    }catch(e){if(id===generation.current){setNotice(e instanceof Error?e.message:'Live unavailable.');stop()}}
  }
  if(state==='idle')return <div className="l3-live-quick"><button type="button" className="l3-live-quick-button" title={enabled?'Start real-time cloud voice':unavailableHint} disabled={!enabled||blocked} onClick={()=>setConsent(true)}>Live</button>{consent&&<ChatConsent kind="live" onCancel={()=>setConsent(false)} onConfirm={()=>{setConsent(false);void start()}}/>}{notice&&<small role="alert">{notice}</small>}</div>
  return <div className="l3-live-panel">
    <div className="l3-live-heading"><strong>{state==='connecting'?'Connecting…':'● Live microphone · cloud'}</strong><button type="button" onClick={stop}>End Live</button></div>
    <div className="l3-live-level"><span style={{width:100*level+'%'}}/></div><small>Cloud audio · 3-minute limit · speak to interrupt</small>
    {notice&&<small role="alert">{notice}</small>}
  </div>
}
