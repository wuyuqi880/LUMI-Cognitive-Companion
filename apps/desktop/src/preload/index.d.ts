import { ElectronAPI } from '@electron-toolkit/preload'

interface LumiDesktopAPI {
  setWindowMode: (mode: 'pet' | 'panel') => Promise<void>
  minimizeWindow: () => void
  toggleMaximize: () => Promise<boolean>
  resizeEdgeStart: (edge: string, x: number, y: number) => void
  resizeEdgeMove: (x: number, y: number) => void
  resizeEdgeEnd: () => void
  closeWindow: () => void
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
  cognitiveListTraces: (taskId: string) => Promise<unknown>
  onReminderFired: (listener: (task: { id: string; title: string; dueAt: string }) => void) => () => void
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
