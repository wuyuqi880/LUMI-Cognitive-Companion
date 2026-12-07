import { ElectronAPI } from '@electron-toolkit/preload'

interface LumiDesktopAPI {
  setWindowMode: (mode: 'pet' | 'panel') => Promise<void>
  minimizeWindow: () => void
  closeWindow: () => void
  onDesktopCursor: (
    listener: (position: { screenX: number; screenY: number; windowX: number; windowY: number }) => void
  ) => () => void
  onGlobalKeyActivity: (listener: () => void) => () => void
}

declare global {
  interface Window {
    electron: ElectronAPI
    api: LumiDesktopAPI
  }
}
