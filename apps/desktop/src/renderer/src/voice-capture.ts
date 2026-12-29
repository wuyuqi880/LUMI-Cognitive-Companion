import { encodeWav } from '../../shared/sound.ts'
export { encodeWav }
export type VoiceSession = { stop: () => void; cancel: () => void }
/** Explicitly armed microphone, energy-based endpointing, bounded recording and immediate cleanup. */
export async function startVoiceCapture(
  onLevel:(level:number)=>void,
  onDone:(wav:Uint8Array)=>void,
  onError:(message:string)=>void
): Promise<VoiceSession> {
  const stream=await navigator.mediaDevices.getUserMedia({audio:{channelCount:1,echoCancellation:true,noiseSuppression:true,autoGainControl:true},video:false})
  let ctx:AudioContext|undefined
  try {
    ctx=new AudioContext()
    await ctx.resume()
    const source=ctx.createMediaStreamSource(stream)
    const processor=ctx.createScriptProcessor(4096,1,1)
    const muted=ctx.createGain();muted.gain.value=0
    const chunks:Float32Array[]=[]
    let total=0, silence=0, voiced=0, finished=false, noise=0.004, frames=0
    const rate=ctx.sampleRate
    const close=():void=>{
      processor.onaudioprocess=null;source.disconnect();processor.disconnect();muted.disconnect()
      stream.getTracks().forEach(track=>track.stop());void ctx?.close().catch(()=>undefined);onLevel(0)
    }
    const finish=(cancel=false):void=>{
      if(finished)return;finished=true;close()
      if(cancel)return
      if(voiced<0.25){onError('No clear speech detected. Click the microphone and try again.');return}
      onDone(encodeWav(chunks,rate))
    }
    processor.onaudioprocess=(event):void=>{
      if(finished)return
      const data=event.inputBuffer.getChannelData(0), seconds=data.length/rate
      let energy=0;for(const value of data)energy+=value*value
      const rms=Math.sqrt(energy/data.length)
      if(frames++<5&&rms<0.025)noise=Math.min(0.02,Math.max(0.003,noise*0.7+rms*0.3))
      const speech=rms>Math.max(0.009,noise*2.8)
      chunks.push(new Float32Array(data));total+=seconds
      if(speech){voiced+=seconds;silence=0}else if(voiced>0.25)silence+=seconds
      onLevel(Math.min(1,rms*12))
      if((voiced>0.25&&silence>=1.25)||total>=35||(voiced===0&&total>=9))finish()
    }
    source.connect(processor);processor.connect(muted);muted.connect(ctx.destination)
    return {stop:()=>finish(),cancel:()=>finish(true)}
  }catch(error){stream.getTracks().forEach(track=>track.stop());void ctx?.close().catch(()=>undefined);throw error}
}
