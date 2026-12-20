import { type AISettings } from '../../shared/ai-types.ts'
import { personalityPrompt } from './ai-policy.ts'
export type ModelMessage = {role:'user'|'assistant';content:string}
export type Usage = {inputTokens?:number;outputTokens?:number}
type Part={text?:string;thought?:boolean;inlineData?:{data?:string;mimeType?:string};functionCall?:{name?:string;args?:unknown}}
type Payload={output_audio?:{data?:string;mime_type?:string};candidates?:{content?:{parts?:Part[]}}[];usageMetadata?:{promptTokenCount?:number;candidatesTokenCount?:number};steps?:{type?:string;content?:{type?:string;data?:string;mime_type?:string}[]}[];usage?:{total_input_tokens?:number;total_output_tokens?:number}}
const BASE='https://generativelanguage.googleapis.com/v1beta/'
export const TEXT_MODEL='gemini-3.5-flash-lite'
export const SPEECH_MODEL='gemini-3.8-flash-lite-tts'
export class GeminiProvider {
  private readonly request:typeof fetch
  constructor(request:typeof fetch=fetch){this.request=request}
  private async post(key:string,path:string,data:unknown,signal?:AbortSignal):Promise<Payload>{
    const res=await this.request(BASE+path,{method:'POST',headers:{'Content-Type':'application/json','x-goog-api-key':key},body:JSON.stringify(data),redirect:'error',signal:signal?AbortSignal.any([signal,AbortSignal.timeout(35_000)]):AbortSignal.timeout(35_000)})
    if(!res.ok)throw new Error(res.status===429?'Cloud quota or rate limit reached.':res.status===401||res.status===403?'API key or model access was rejected.':res.status===404?'Model is not available for this project.':'Gemini request failed ('+res.status+').')
    return await res.json() as Payload
  }
  async chat(key:string,settings:AISettings,messages:ModelMessage[],signal?:AbortSignal,onDelta?:(text:string)=>void):Promise<{text:string;usage:Usage;proposal?:unknown}>{
    const body={systemInstruction:{parts:[{text:personalityPrompt(settings)}]},contents:messages.map(m=>({role:m.role==='assistant'?'model':'user',parts:[{text:m.content}]})),generationConfig:{maxOutputTokens:settings.length==='short'?256:settings.length==='detailed'?1024:512,temperature:0.65},tools:[{functionDeclarations:[{name:'propose_example_task',description:'Only if the user explicitly requests a fictional example task, suggest a draft, never save it.',parameters:{type:'OBJECT',properties:{title:{type:'STRING'},dueAt:{type:'STRING',description:'ISO date time with UTC offset only if user gave an exact future date and time'},importance:{type:'INTEGER'},workloadHours:{type:'NUMBER'}},required:['title','dueAt','importance','workloadHours']}}]}]}
    const payload=onDelta?await this.stream(key,body,signal,onDelta):await this.post(key,'models/'+TEXT_MODEL+':generateContent',body,signal)
    const parts=payload.candidates?.[0]?.content?.parts??[]
    const call=parts.find(p=>p.functionCall?.name==='propose_example_task')?.functionCall
    const text=parts.filter(p=>!p.thought).map(p=>p.text??'').join('').trim()
    if(!text&&!call)throw new Error('Gemini returned no usable answer.')
    return {text:text||'I can prepare a fictional example task for review.',usage:{inputTokens:payload.usageMetadata?.promptTokenCount,outputTokens:payload.usageMetadata?.candidatesTokenCount},proposal:call?.args}
  }
  private async stream(key:string,body:unknown,signal:AbortSignal|undefined,onDelta:(text:string)=>void):Promise<Payload>{
    const res=await this.request(BASE+'models/'+TEXT_MODEL+':streamGenerateContent?alt=sse',{method:'POST',headers:{'Content-Type':'application/json','x-goog-api-key':key},body:JSON.stringify(body),redirect:'error',signal:signal?AbortSignal.any([signal,AbortSignal.timeout(45_000)]):AbortSignal.timeout(45_000)});
    if(!res.ok)throw new Error(res.status===429?'Cloud quota or rate limit reached.':res.status===401||res.status===403?'API key or model access was rejected.':'Gemini stream failed ('+res.status+').');if(!res.body)throw new Error('No Gemini response stream.');
    const reader=res.body.getReader(),decoder=new TextDecoder();let buffer='',text='',usage:Payload['usageMetadata'];const parts:Part[]=[];
    const consume=(line:string):void=>{if(!line.startsWith('data:'))return;const data=line.slice(5).trim();if(!data||data==='[DONE]')return;const payload=JSON.parse(data) as Payload;usage=payload.usageMetadata??usage;for(const part of payload.candidates?.[0]?.content?.parts??[]){if(part.thought)continue;parts.push(part);if(part.text){text+=part.text;onDelta(text)}}};
    try{while(true){const chunk=await reader.read();if(chunk.done)break;buffer+=decoder.decode(chunk.value,{stream:true});const lines=buffer.split(/\r?\n/);buffer=lines.pop()??'';for(const line of lines)consume(line);if(buffer.length>1_000_000)throw new Error('Invalid stream response.')}buffer+=decoder.decode();if(buffer.trim())consume(buffer)}finally{await reader.cancel().catch(()=>undefined)}
    return {candidates:[{content:{parts}}],usageMetadata:usage}
  }
  async speech(key:string,settings:AISettings,text:string,signal?:AbortSignal):Promise<{wav:Uint8Array;usage:Usage}>{
    const payload=await this.post(key,'interactions',{model:SPEECH_MODEL,store:false,input:[{type:'user_input',content:[{type:'text',text,annotations:[{type:'speech_metadata',style:({friendly:'warm, friendly, smiling and naturally expressive',playful:'playful, bright, energetic, lively inflection',calm:'soft, gentle, relaxed and reassuring',professional:'clear, composed, precise and professional'}[settings.voiceStyle])+'; '+(settings.speed<.95?'speak slowly':settings.speed>1.05?'speak briskly':'natural conversational pace')}]}]}],response_format:{type:'audio'},generation_config:{speech_config:[{voice:settings.voice}]}},signal)
    const audio=payload.output_audio??payload.steps?.flatMap(s=>s.type==='model_output'?s.content??[]:[]).filter(c=>c.type==='audio').at(-1)
    if(!audio?.data)throw new Error('Gemini returned no speech audio.')
    const buffer=Buffer.from(audio.data,'base64')
    if(buffer.length<44||buffer.length>12_000_000)throw new Error('Invalid speech audio.')
    const wav=buffer.toString('ascii',0,4)==='RIFF'?buffer:pcmToWav(buffer,24000)
    return {wav:new Uint8Array(wav),usage:{inputTokens:payload.usage?.total_input_tokens,outputTokens:payload.usage?.total_output_tokens}}
  }
}
function pcmToWav(data:Buffer,rate:number):Buffer{
  if(data.length%2)throw new Error('Invalid PCM audio.')
  const h=Buffer.alloc(44);h.write('RIFF');h.writeUInt32LE(data.length+36,4);h.write('WAVEfmt ',8);h.writeUInt32LE(16,16);h.writeUInt16LE(1,20);h.writeUInt16LE(1,22);h.writeUInt32LE(rate,24);h.writeUInt32LE(rate*2,28);h.writeUInt16LE(2,32);h.writeUInt16LE(16,34);h.write('data',36);h.writeUInt32LE(data.length,40);return Buffer.concat([h,data])
}
