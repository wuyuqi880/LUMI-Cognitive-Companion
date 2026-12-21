export type ChatAnalysis = {
  intent: 'create' | 'edit' | 'delete' | 'query' | 'complete' | 'focus' | 'conversation' | 'undo' | 'memory'
  title?: string; dueAt?: string; importance?: number; workloadHours?: number
  remindMinutes?: number; conflicts?: {title:string;dueAt:string;kind:string;message:string}[]; assumptions?: string[]; missing?: string[]; priority?: string; score?: number; reason?: string
}
export type ChatReply = { text: string; analysis?: ChatAnalysis[]; pending?: boolean; confirmable?: boolean; created?: {id:string;title:string;dueAt:string;remindMinutes:number}[]; undoAvailable?: boolean; changed?: boolean; speak?: boolean; cloudNotice?: string; model?: 'local-rules' | 'local-llm' | 'gemini' }
export type VoiceResult = { text: string; language: string; seconds: number; signalDb: number; provider: 'whisper.cpp' }