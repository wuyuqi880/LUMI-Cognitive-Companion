import { contextBridge, ipcRenderer } from 'electron'
import { electronAPI } from '@electron-toolkit/preload'

const api = {
  setWindowMode: (mode: 'pet' | 'panel'): Promise<void> =>
    ipcRenderer.invoke('lumi:set-window-mode', mode),
  minimizeWindow: (): void => ipcRenderer.send('lumi:minimize-window'),
  closeWindow: (): void => ipcRenderer.send('lumi:close-window'),
  onDesktopCursor: (listener: (position: { screenX: number; screenY: number; windowX: number; windowY: number }) => void): (() => void) => {
    const handler = (_event: Electron.IpcRendererEvent, position: { screenX: number; screenY: number; windowX: number; windowY: number }): void => listener(position)
    ipcRenderer.on('lumi:desktop-cursor', handler)
    return () => ipcRenderer.removeListener('lumi:desktop-cursor', handler)
  },
  onGlobalKeyActivity: (listener: () => void): (() => void) => {
    const handler = (): void => listener()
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
