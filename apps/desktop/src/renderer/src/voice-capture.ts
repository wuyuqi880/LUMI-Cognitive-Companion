export type VoiceSession = { stop: () => void; cancel: () => void }
export function encodeWav(chunks: Float32Array[], sampleRate: number): Uint8Array {
  const count=chunks.reduce((sum,chunk)=>sum+chunk.length,0)
  const input=new Float32Array(count);let offset=0
  for(const chunk of chunks){input.set(chunk,offset);offset+=chunk.length}
  const ratio=sampleRate/16000, length=Math.floor(input.length/ratio)
  const raw=new ArrayBuffer(44+length*2), view=new DataView(raw)
  const tag=(at:number,s:string):void=>{for(let i=0;i<s.length;i++)view.setUint8(at+i,s.charCodeAt(i))}
  tag(0,'RIFF');view.setUint32(4,36+length*2,true);tag(8,'WAVE');tag(12,'fmt ');view.setUint32(16,16,true)
  view.setUint16(20,1,true);view.setUint16(22,1,true);view.setUint32(24,16000,true);view.setUint32(28,32000,true)
  view.setUint16(32,2,true);view.setUint16(34,16,true);tag(36,'data');view.setUint32(40,length*2,true)
  for(let i=0;i<length;i++){
    const a=Math.floor(i*ratio),b=Math.min(input.length,Math.max(a+1,Math.floor((i+1)*ratio)))
    let sum=0;for(let j=a;j<b;j++)sum+=input[j]
    const value=Math.max(-1,Math.min(1,sum/(b-a)))
    view.setInt16(44+i*2,value<0?value*32768:value*32767,true)
  }
  return new Uint8Array(raw)
}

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
