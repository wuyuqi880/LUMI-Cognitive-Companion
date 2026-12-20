import { contextBridge, ipcRenderer } from 'electron'
import { electronAPI } from '@electron-toolkit/preload'

const api = {
  setWindowMode: (mode: 'pet' | 'panel'): Promise<void> =>
    ipcRenderer.invoke('lumi:set-window-mode', mode),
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
  cognitiveConfirm: (previewId: string): Promise<unknown> => ipcRenderer.invoke('lumi:cognitive:confirm', previewId),
  cognitiveCancel: (previewId: string): Promise<void> => ipcRenderer.invoke('lumi:cognitive:cancel', previewId),
  cognitiveListTasks: (): Promise<unknown> => ipcRenderer.invoke('lumi:cognitive:list'),
  cognitiveComplete: (id: string, completed: boolean): Promise<unknown> => ipcRenderer.invoke('lumi:cognitive:complete', id, completed),
  cognitiveDelete: (id: string): Promise<void> => ipcRenderer.invoke('lumi:cognitive:delete', id),
  cognitiveReminder: (id: string, minutes: number): Promise<unknown> => ipcRenderer.invoke('lumi:cognitive:reminder', id, minutes),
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