import { contextBridge, ipcRenderer } from 'electron'
import { electronAPI } from '@electron-toolkit/preload'

const api = {
  backgroundGet:():Promise<boolean>=>ipcRenderer.invoke('lumi:background:get'),
  backgroundSet:(enabled:boolean):Promise<boolean>=>ipcRenderer.invoke('lumi:background:set',enabled),
  setWindowMode: (mode: 'pet' | 'panel', followTyping?: boolean, settings?:import('../shared/pet-types').PetWindowSettings): Promise<boolean> =>
    ipcRenderer.invoke('lumi:set-window-mode', mode, followTyping, settings),
  petDrop: (follow:boolean,settings:import('../shared/pet-types').PetWindowSettings):Promise<boolean>=>ipcRenderer.invoke('lumi:pet-drop',follow,settings),
  petDragStart:(kind:'move'|'resize',edge:string,x:number,y:number,native=false)=>ipcRenderer.send('lumi:pet-drag-start',kind,edge,x,y,native),
  petDragMove:(x:number,y:number)=>ipcRenderer.send('lumi:pet-drag-move',x,y),
  petDragEnd:()=>ipcRenderer.send('lumi:pet-drag-end'),
  petSize:(size:number)=>ipcRenderer.send('lumi:pet-size',size),
  petPreferences:(dock:boolean,top:boolean)=>ipcRenderer.send('lumi:pet-preferences',dock,top),
  petExpand:()=>ipcRenderer.send('lumi:pet-expand'),
  petHold:(hold:boolean)=>ipcRenderer.send('lumi:pet-hold',hold),
  petQuick:(open:boolean,kind?:'chat'|'reminder'):Promise<boolean>=>ipcRenderer.invoke('lumi:pet-quick',open,kind),
  onPetState:(listener:(state:import('../shared/pet-types').PetWindowState)=>void):(()=>void)=>{const handler=(_e:Electron.IpcRendererEvent,state:import('../shared/pet-types').PetWindowState)=>listener(state);ipcRenderer.on('lumi:pet-state',handler);return()=>ipcRenderer.removeListener('lumi:pet-state',handler)},
  setKeyboardFollow: (enabled: boolean): Promise<boolean> => ipcRenderer.invoke('lumi:keyboard-follow', enabled),
  minimizeWindow: (): void => ipcRenderer.send('lumi:minimize-window'),
  toggleMaximize: (): Promise<boolean> => ipcRenderer.invoke('lumi:toggle-maximize'),
  resizeEdgeStart: (edge: string, x: number, y: number): void => ipcRenderer.send('lumi:resize-edge-start', edge, x, y),
  resizeEdgeMove: (x: number, y: number): void => ipcRenderer.send('lumi:resize-edge-move', x, y),
  resizeEdgeEnd: (): void => ipcRenderer.send('lumi:resize-edge-end'),
  closeWindow: (): void => ipcRenderer.send('lumi:close-window'),
  speakVoice: (text:string,language:'en'|'zh'):Promise<void>=>ipcRenderer.invoke('lumi:voice:speak',text,language),
  synthesizeLocalVoice:(text:string)=>ipcRenderer.invoke('lumi:voice:local-synthesis',text),
  stopVoice: ():Promise<void>=>ipcRenderer.invoke('lumi:voice:stop-speech'),
  localModelStatus: (): Promise<{voice: boolean; chat: boolean; chatRunning: boolean;tts:boolean}> => ipcRenderer.invoke('lumi:models:status'),
  transcribeVoice: (wav: Uint8Array, language: 'auto'|'en'|'zh'): Promise<unknown> => ipcRenderer.invoke('lumi:voice:transcribe', wav, language),
  chatTurn: (text: string, source: 'text'|'voice', cloudApproved=false): Promise<unknown> => ipcRenderer.invoke('lumi:chat:turn', text, source,cloudApproved),
  aiStatus:()=>ipcRenderer.invoke('lumi:ai:status'),
  aiSaveSettings:(value:unknown)=>ipcRenderer.invoke('lumi:ai:settings',value),
  aiSetKey:(key:string)=>ipcRenderer.invoke('lumi:ai:key',key),
  aiClearKey:()=>ipcRenderer.invoke('lumi:ai:clear-key'),
  aiTest:()=>ipcRenderer.invoke('lumi:ai:test'),
  aiPublicSession:(enabled:boolean)=>ipcRenderer.invoke('lumi:ai:public-session',enabled),
  aiPreviewVoice:(value:unknown)=>ipcRenderer.invoke('lumi:ai:preview-voice',value),
  aiPreviewLocal:(value:unknown)=>ipcRenderer.invoke('lumi:ai:preview-local',value),
  onChatDelta:(listener:(text:string)=>void):(()=>void)=>{const handler=(_e:Electron.IpcRendererEvent,text:string):void=>listener(text);ipcRenderer.on('lumi:ai:chat-delta',handler);return()=>ipcRenderer.removeListener('lumi:ai:chat-delta',handler)},
  aiSpeech:(text:string)=>ipcRenderer.invoke('lumi:ai:speech',text),
  aiAddMemory:(text:string)=>ipcRenderer.invoke('lumi:ai:memory:add',text),
  aiEditMemory:(id:string,text:string)=>ipcRenderer.invoke('lumi:ai:memory:edit',id,text),
  aiDeleteMemory:(id:string)=>ipcRenderer.invoke('lumi:ai:memory:delete',id),
  aiClearMemory:()=>ipcRenderer.invoke('lumi:ai:memory:clear'),
  archiveList:()=>ipcRenderer.invoke('lumi:archive:list'),
  archiveSave:(messages:unknown)=>ipcRenderer.invoke('lumi:archive:save',messages),
  archiveDelete:(id:string)=>ipcRenderer.invoke('lumi:archive:delete',id),
  archiveRetention:(days:0|30|90)=>ipcRenderer.invoke('lumi:archive:retention',days),
  reminderDemo:(minutes:number,scenario:string)=>ipcRenderer.invoke('lumi:demo:reminder',minutes,scenario),
  privacyStatus:()=>ipcRenderer.invoke('lumi:privacy:status'),
  privacyBackup:(category:unknown,password:unknown)=>ipcRenderer.invoke('lumi:privacy:backup',category,password),
  privacyRestore:(password:unknown)=>ipcRenderer.invoke('lumi:privacy:restore',password),
  privacyClear:(category:unknown)=>ipcRenderer.invoke('lumi:privacy:clear',category),
  exportTasks:()=>ipcRenderer.invoke('lumi:data:export-tasks'),
  deleteAllTasks:()=>ipcRenderer.invoke('lumi:data:delete-tasks'),
  aiResetChat:()=>ipcRenderer.invoke('lumi:ai:reset-chat'),
  aiCancel:()=>ipcRenderer.invoke('lumi:ai:cancel'),
  liveStart:(approved:boolean)=>ipcRenderer.invoke('lumi:live:start',approved),
  liveAudio:(pcm:Uint8Array)=>ipcRenderer.send('lumi:live:audio',pcm),
  liveStop:()=>ipcRenderer.invoke('lumi:live:stop'),
  onLiveEvent:(listener:(value:import('../shared/ai-types').LiveEvent)=>void):(()=>void)=>{const handler=(_e:Electron.IpcRendererEvent,value:import('../shared/ai-types').LiveEvent):void=>listener(value);ipcRenderer.on('lumi:live:event',handler);return()=>ipcRenderer.removeListener('lumi:live:event',handler)},
  cognitivePreview: (draft: unknown): Promise<unknown> => ipcRenderer.invoke('lumi:cognitive:preview', draft),
  cognitivePreviewEdit: (taskId: string, draft: unknown): Promise<unknown> => ipcRenderer.invoke('lumi:cognitive:preview-edit', taskId, draft),
  cognitiveGetPreferences: (): Promise<unknown> => ipcRenderer.invoke('lumi:cognitive:preferences:get'),
  cognitiveSavePreferences: (value: unknown): Promise<unknown> => ipcRenderer.invoke('lumi:cognitive:preferences:save', value),
  cognitiveConfirm: (previewId: string, offsets?:number[]): Promise<unknown> => ipcRenderer.invoke('lumi:cognitive:confirm', previewId, offsets),
  cognitiveCancel: (previewId: string): Promise<void> => ipcRenderer.invoke('lumi:cognitive:cancel', previewId),
  lifeSync:(config:unknown,auto=false)=>ipcRenderer.invoke('life:sync',config,auto),
  lifeSyncStatus:()=>ipcRenderer.invoke('life:sync-status'),
  lifeSyncStop:()=>ipcRenderer.invoke('life:sync-stop'),
  onLifeSyncStatus:(listener:(s:import('../shared/sync-session').SyncStatus)=>void)=>{const handler=(_e:Electron.IpcRendererEvent,s:import('../shared/sync-session').SyncStatus)=>listener(s);ipcRenderer.on('life:sync-status',handler);return()=>ipcRenderer.removeListener('life:sync-status',handler)},
  lifeSyncExtras:()=>ipcRenderer.invoke('life:sync-extras'),
  lifeSyncReminder:(title:string,dueAt:number)=>ipcRenderer.invoke('life:sync-reminder',title,dueAt),
  lifeSyncDone:(id:string,done=true)=>ipcRenderer.invoke('life:sync-done',id,done),
  lifeSyncChange:(id:string,dueAt:number|null)=>ipcRenderer.invoke('life:sync-change',id,dueAt),
  lifeDetect:(pixels:Float32Array)=>ipcRenderer.invoke('life:detect',pixels),
  lifeOriginal:(id:string)=>ipcRenderer.invoke('life:original',id),
  journalList:()=>ipcRenderer.invoke('journal:list'),
  journalSave:(item:unknown)=>ipcRenderer.invoke('journal:save',item),
  journalDelete:(day:string)=>ipcRenderer.invoke('journal:delete',day),
  journalRecap:(facts:string[])=>ipcRenderer.invoke('journal:recap',facts),
  lifeSegment: (input:Float32Array) => ipcRenderer.invoke('life:segment',input),
  lifeAdd: (item:unknown) => ipcRenderer.invoke('life:add',item),
  memoryDays: () => ipcRenderer.invoke('life:memory-days'),
  lifeList: (first:string,last:string) => ipcRenderer.invoke('life:list',first,last),
  lifeGet: (id:string) => ipcRenderer.invoke('life:get',id),
  lifeCaption: (id:string,caption:string) => ipcRenderer.invoke('life:caption',id,caption),
  lifeRemove: (id:string) => ipcRenderer.invoke('life:remove',id),
  dailyPlanConfirm: (window:unknown,blocks:unknown) => ipcRenderer.invoke('lumi:daily-plan:confirm',window,blocks),
  calendarImport: (rows:unknown)=>ipcRenderer.invoke('lumi:calendar:import',rows),
  activityList: () => ipcRenderer.invoke('lumi:activity:list'),
  activityAdd: (value:unknown) => ipcRenderer.invoke('lumi:activity:add',value),
  activityRemove: (id:string) => ipcRenderer.invoke('lumi:activity:remove',id),
  plannerList: () => ipcRenderer.invoke('lumi:planner:list'),
  plannerSave: (item: unknown, remove = false) => ipcRenderer.invoke('lumi:planner:save', item, remove),
  cognitiveListTasks: (): Promise<unknown> => ipcRenderer.invoke('lumi:cognitive:list'),
  cognitiveWorkflow: (id:string,workflow:'todo'|'doing'|'done'):Promise<unknown>=>ipcRenderer.invoke('lumi:cognitive:workflow',id,workflow),
  cognitiveFocus: (action:'start'|'pause'|'resume'|'reset'|'finish',seconds?:number):Promise<unknown>=>ipcRenderer.invoke('lumi:cognitive:focus',action,seconds),
  cognitiveComplete: (id: string, completed: boolean): Promise<unknown> => ipcRenderer.invoke('lumi:cognitive:complete', id, completed),
  cognitiveDelete: (id: string): Promise<void> => ipcRenderer.invoke('lumi:cognitive:delete', id),
  cognitiveReminder: (id: string, minutes: number | number[]): Promise<unknown> => ipcRenderer.invoke('lumi:cognitive:reminder', id, minutes),
  cognitiveReminderContext: (id: string): Promise<unknown> => ipcRenderer.invoke('lumi:cognitive:reminder-context', id),
  cognitiveListTraces: (taskId: string): Promise<unknown> => ipcRenderer.invoke('lumi:cognitive:traces', taskId),
  onReminderFired: (listener: (task: { id: string; title: string; dueAt: string; explanation?: string; silent?: boolean }) => void): (() => void) => {
    const handler = (_event: Electron.IpcRendererEvent, task: { id: string; title: string; dueAt: string; explanation?: string; silent?: boolean }): void => listener(task)
    ipcRenderer.on('lumi:reminder-fired', handler)
    return () => ipcRenderer.removeListener('lumi:reminder-fired', handler)
  },
  onDesktopCursor: (listener: (position: { screenX: number; screenY: number; windowX: number; windowY: number }) => void): (() => void) => {
    const handler = (_event: Electron.IpcRendererEvent, position: { screenX: number; screenY: number; windowX: number; windowY: number }): void => listener(position)
    ipcRenderer.on('lumi:desktop-cursor', handler)
    return () => ipcRenderer.removeListener('lumi:desktop-cursor', handler)
  },
  onGlobalKeyActivity: (listener: (event: { type: 'down' | 'up'; code: string }) => void): (() => void) => {
    const handler = (_event: Electron.IpcRendererEvent, activity: { type: 'down' | 'up'; code: string }): void => listener(activity)
    ipcRenderer.on('lumi:global-key-activity', handler)
    return () => ipcRenderer.removeListener('lumi:global-key-activity', handler)
  }
}

if (process.contextIsolated) {
  try {
    contextBridge.exposeInMainWorld('electron', electronAPI)
    contextBridge.exposeInMainWorld('api', api)
  } catch (error) {
    console.error(error)
  }
} else {
  Object.assign(window, { electron: electronAPI, api })
}