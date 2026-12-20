export type ChatAnalysis = {
  intent: 'create' | 'edit' | 'query' | 'complete' | 'focus' | 'conversation' | 'undo'
  title?: string; dueAt?: string; importance?: number; workloadHours?: number
  remindMinutes?: number; assumptions?: string[]; missing?: string[]; priority?: string; score?: number; reason?: string
}
export type ChatReply = { text: string; analysis?: ChatAnalysis[]; pending?: boolean; confirmable?: boolean; created?: {id:string;title:string;dueAt:string;remindMinutes:number}[]; undoAvailable?: boolean; changed?: boolean; speak?: boolean; model?: 'local-rules' | 'local-llm' }
export type VoiceResult = { text: string; language: string; seconds: number; signalDb: number; provider: 'whisper.cpp' }
