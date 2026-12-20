import { ElectronAPI } from '@electron-toolkit/preload'

interface LumiDesktopAPI {
  setWindowMode: (mode: 'pet' | 'panel') => Promise<void>
  minimizeWindow: () => void
  toggleMaximize: () => Promise<boolean>
  resizeEdgeStart: (edge: string, x: number, y: number) => void
  resizeEdgeMove: (x: number, y: number) => void
  resizeEdgeEnd: () => void
  closeWindow: () => void
  speakVoice: (text:string,language:'en'|'zh') => Promise<void>
  synthesizeLocalVoice:(text:string)=>Promise<Uint8Array|null>
  stopVoice: () => Promise<void>
  localModelStatus: () => Promise<{voice: boolean; chat: boolean; chatRunning: boolean;tts:boolean}>
  transcribeVoice: (wav: Uint8Array, language: 'auto'|'en'|'zh') => Promise<import('../shared/chat-types').VoiceResult>
  chatTurn: (text: string, source: 'text'|'voice', cloudApproved?:boolean) => Promise<import('../shared/chat-types').ChatReply>
  aiStatus:()=>Promise<import('../shared/ai-types').AIStatus>
  aiSaveSettings:(value:unknown)=>Promise<import('../shared/ai-types').AIStatus>
  aiSetKey:(key:string)=>Promise<import('../shared/ai-types').AIStatus>
  aiClearKey:()=>Promise<import('../shared/ai-types').AIStatus>
  aiTest:()=>Promise<string>
  aiPublicSession:(enabled:boolean)=>Promise<import('../shared/ai-types').AIStatus>
  aiPreviewVoice:(value:unknown)=>Promise<Uint8Array>
  aiPreviewLocal:(value:unknown)=>Promise<Uint8Array|null>
  onChatDelta:(listener:(text:string)=>void)=>()=>void
  aiSpeech:(text:string)=>Promise<Uint8Array|null>
  aiAddMemory:(text:string)=>Promise<import('../shared/ai-types').AIStatus>
  aiEditMemory:(id:string,text:string)=>Promise<import('../shared/ai-types').AIStatus>
  aiDeleteMemory:(id:string)=>Promise<import('../shared/ai-types').AIStatus>
  aiClearMemory:()=>Promise<import('../shared/ai-types').AIStatus>
  aiResetChat:()=>Promise<void>
  aiCancel:()=>Promise<void>
  liveStart:(approved:boolean)=>Promise<void>
  liveAudio:(pcm:Uint8Array)=>void
  liveStop:()=>Promise<void>
  onLiveEvent:(listener:(value:import('../shared/ai-types').LiveEvent)=>void)=>()=>void
  cognitivePreview: (draft: { title: string; dueAt: string; importance: number; workloadHours: number }) => Promise<unknown>
  cognitivePreviewEdit: (taskId: string, draft: { title: string; dueAt: string; importance: number; workloadHours: number }) => Promise<unknown>
  cognitiveGetPreferences: () => Promise<unknown>
  cognitiveSavePreferences: (value: unknown) => Promise<unknown>
  cognitiveConfirm: (previewId: string) => Promise<unknown>
  cognitiveCancel: (previewId: string) => Promise<void>
  cognitiveListTasks: () => Promise<unknown>
  cognitiveComplete: (id: string, completed: boolean) => Promise<unknown>
  cognitiveDelete: (id: string) => Promise<void>
  cognitiveReminder: (id: string, minutes: number) => Promise<unknown>
  cognitiveReminderContext: (id: string) => Promise<unknown>
  cognitiveListTraces: (taskId: string) => Promise<unknown>
  onReminderFired: (listener: (task: { id: string; title: string; dueAt: string; explanation?: string; silent?: boolean }) => void) => () => void
  onDesktopCursor: (
    listener: (position: { screenX: number; screenY: number; windowX: number; windowY: number }) => void
  ) => () => void
  onGlobalKeyActivity: (listener: (event: { type: 'down' | 'up'; code: string }) => void) => () => void
}

declare global {
  interface Window {
    electron: ElectronAPI
    api: LumiDesktopAPI
  }
}