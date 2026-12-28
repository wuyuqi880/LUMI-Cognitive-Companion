import { ElectronAPI } from '@electron-toolkit/preload'

interface LumiDesktopAPI {
  backgroundGet:()=>Promise<boolean>
  backgroundSet:(enabled:boolean)=>Promise<boolean>
  setWindowMode: (mode: 'pet' | 'panel', followTyping?: boolean, settings?:import('../shared/pet-types').PetWindowSettings) => Promise<boolean>
  petDrop: (follow:boolean,settings:import('../shared/pet-types').PetWindowSettings)=>Promise<boolean>
  petDragStart:(kind:'move'|'resize',edge:string,x:number,y:number,native?:boolean)=>void
  petDragMove:(x:number,y:number)=>void
  petDragEnd:()=>void
  petSize:(size:number)=>void
  petPreferences:(dock:boolean,top:boolean)=>void
  petExpand:()=>void
  petHold:(hold:boolean)=>void
  petQuick:(open:boolean,kind?:'chat'|'reminder')=>Promise<boolean>
  onPetState:(listener:(state:import('../shared/pet-types').PetWindowState)=>void)=>()=>void
  setKeyboardFollow: (enabled: boolean) => Promise<boolean>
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
  archiveList:()=>Promise<import('../shared/archive-types').ArchiveStatus>
  archiveSave:(messages:import('../shared/archive-types').ArchiveMessage[])=>Promise<import('../shared/archive-types').ArchiveStatus>
  archiveDelete:(id:string)=>Promise<import('../shared/archive-types').ArchiveStatus>
  archiveRetention:(days:0|30|90)=>Promise<import('../shared/archive-types').ArchiveStatus>
  reminderDemo:(minutes:number,scenario:string)=>Promise<{now:string;dueAt:string;decision:{action:string;rule:string;explanation:string;priority?:string}}>
  privacyStatus:()=>Promise<import('../shared/privacy-types').PrivacyStatus>
  privacyBackup:(category:import('../shared/privacy-types').DataCategory,password:string)=>Promise<import('../shared/privacy-types').DataResult>
  privacyRestore:(password:string)=>Promise<import('../shared/privacy-types').DataResult>
  privacyClear:(category:import('../shared/privacy-types').ClearCategory)=>Promise<import('../shared/privacy-types').DataResult>
  exportTasks:()=>Promise<boolean>
  deleteAllTasks:()=>Promise<boolean>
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
  cognitiveConfirm: (previewId: string, offsets?:number[]) => Promise<unknown>
  cognitiveCancel: (previewId: string) => Promise<void>
  lifeSync:(config:import('../shared/life-sync').SyncConfig,auto?:boolean)=>Promise<void>
  lifeSyncStatus:()=>Promise<import('../shared/sync-session').SyncStatus>
  lifeSyncStop:()=>Promise<void>
  onLifeSyncStatus:(listener:(s:import('../shared/sync-session').SyncStatus)=>void)=>()=>void
  lifeSyncExtras:()=>Promise<import('../shared/life-sync').SyncRecord[]>
  lifeSyncReminder:(title:string,dueAt:number)=>Promise<void>
  lifeSyncDone:(id:string,done?:boolean)=>Promise<void>
  lifeSyncChange:(id:string,dueAt:number|null)=>Promise<void>
  lifeDetect:(pixels:Float32Array)=>Promise<import('../shared/life').PhotoKind>
  lifeOriginal:(id:string)=>Promise<string|null>
  journalList:()=>Promise<import('../shared/life').JournalEntry[]>
  journalSave:(item:import('../shared/life').JournalEntry)=>Promise<void>
  journalDelete:(day:string)=>Promise<void>
  journalRecap:(facts:string[])=>Promise<string>
  lifeSegment: (input:Float32Array) => Promise<Float32Array>
  lifeAdd: (item:import('../shared/life').LifeUpload) => Promise<string>
  memoryDays: ()=>Promise<string[]>
  lifeList: (first:string,last:string) => Promise<import('../shared/life').LifePhoto[]>
  lifeGet: (id:string) => Promise<string>
  lifeCaption: (id:string,caption:string) => Promise<void>
  lifeRemove: (id:string) => Promise<boolean>
  dailyPlanConfirm: (window:import('../shared/daily-plan').PlanWindow,blocks:import('../shared/daily-plan').DailyBlock[])=>Promise<import('../shared/activity').Activity[]>
  calendarImport: (rows:import('../shared/activity').Activity[])=>Promise<import('../shared/activity').Activity[]>
  activityList: () => Promise<import('../shared/activity').Activity[]>
  activityAdd: (value:Partial<import('../shared/activity').Activity>) => Promise<import('../shared/activity').Activity[]>
  activityRemove: (id:string) => Promise<import('../shared/activity').Activity[]>
  plannerList: () => Promise<import('../shared/planner').PlanItem[]>
  plannerSave: (item: import('../shared/planner').PlanItem, remove?: boolean) => Promise<import('../shared/planner').PlanItem[]>
  cognitiveListTasks: () => Promise<unknown>
  cognitiveWorkflow: (id:string,workflow:'todo'|'doing'|'done')=>Promise<unknown>
  cognitiveFocus: (action:'start'|'pause'|'resume'|'reset'|'finish',seconds?:number)=>Promise<unknown>
  cognitiveComplete: (id: string, completed: boolean) => Promise<unknown>
  cognitiveDelete: (id: string) => Promise<void>
  cognitiveReminder: (id: string, minutes: number | number[]) => Promise<unknown>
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