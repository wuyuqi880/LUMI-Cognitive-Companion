import type { LiveEvent } from '../../shared/ai-types'

export type LiveTranscriptCursor = { user?: number; assistant?: number }
export type LiveTranscriptMessage = { id: number; who: 'user'|'lumi'; text: string; model?: string; liveInterrupted?: boolean }
export type LiveTranscriptChange = { cursor: LiveTranscriptCursor; update: <T extends LiveTranscriptMessage>(messages: T[]) => (T|LiveTranscriptMessage)[] }
type TranscriptEvent = Extract<LiveEvent,{type:'transcript'}> | {type:'interrupted'|'turn-complete'|'closed'|'ready'}

/** Only renders Live transcripts locally; never calls the conversation or task engine. */
export function routeLiveTranscript(cursor:LiveTranscriptCursor,event:TranscriptEvent,nextId:()=>number):LiveTranscriptChange {
  if(event.type==='transcript'){
    if(!event.text)return {cursor,update:messages=>messages}
    const role=event.role
    const id=cursor[role]??nextId()
    return {cursor:{...cursor,[role]:id},update:messages=>{
      if(messages.some(m=>m.id===id))return messages.map(m=>m.id===id?{...m,text:m.text+event.text}:m)
      const message:LiveTranscriptMessage={id,who:role==='user'?'user':'lumi',text:event.text,model:'gemini-live'}
      // A delayed input transcript belongs before the assistant reply for the same turn.
      const before=role==='user'&&cursor.assistant!==undefined?messages.findIndex(m=>m.id===cursor.assistant):-1
      return before>=0?[...messages.slice(0,before),message,...messages.slice(before)]:[...messages,message]
    }}
  }
  if(event.type==='interrupted'){
    return {cursor:{},update:messages=>messages.map(m=>m.id===cursor.assistant?{...m,liveInterrupted:true}:m)}
  }
  return {cursor:{},update:messages=>messages}
}
