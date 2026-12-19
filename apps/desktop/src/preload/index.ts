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
  cognitiveListTraces: (taskId: string): Promise<unknown> => ipcRenderer.invoke('lumi:cognitive:traces', taskId),
  onReminderFired: (listener: (task: { id: string; title: string; dueAt: string }) => void): (() => void) => {
    const handler = (_event: Electron.IpcRendererEvent, task: { id: string; title: string; dueAt: string }): void => listener(task)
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
