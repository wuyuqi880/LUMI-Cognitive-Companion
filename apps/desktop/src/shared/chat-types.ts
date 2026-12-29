export type ChatAnalysis = {
  intent: 'create' | 'edit' | 'delete' | 'query' | 'complete' | 'focus' | 'conversation' | 'undo' | 'memory'
  title?: string; dueAt?: string; importance?: number; workloadHours?: number
  remindMinutes?: number; conflicts?: {title:string;dueAt:string;kind:string;message:string}[]; assumptions?: string[]; missing?: string[]; priority?: string; score?: number; reason?: string
}
/** A task as an answer names it: enough for one row, and to open it. `why` is the reason for its priority in plain words. */
export type ChatTask = { id: string; title: string; dueAt: string; priority?: string; why?: string }
/** `text` is the whole answer, also for reading aloud. A list of tasks comes with a short `summary` to stand above it. */
export type ChatReply = { text: string; summary?: string; tasks?: ChatTask[]; analysis?: ChatAnalysis[]; pending?: boolean; confirmable?: boolean; created?: {id:string;title:string;dueAt:string;remindMinutes:number}[]; undoAvailable?: boolean; changed?: boolean; speak?: boolean; cloudNotice?: string; model?: 'local-rules' | 'local-llm' | 'gemini' }
export type VoiceResult = { text: string; language: string; seconds: number; signalDb: number; provider: 'whisper.cpp' }