import { app, shell, BrowserWindow, ipcMain, screen, dialog, Notification } from 'electron'
import { join, resolve } from 'path'
import { existsSync, mkdirSync } from 'node:fs'
import { spawn, type ChildProcess } from 'child_process'
import { electronApp, optimizer, is } from '@electron-toolkit/utils'
import icon from '../../resources/icon.png?asset'
import { CognitiveService } from './cognitive/store.ts'
import { ConversationService } from './cognitive/conversation.ts'
import { LocalModels } from './cognitive/local-models.ts'
import { VOICE_SAMPLE } from '../shared/ai-types.ts'
import { validateAISettings } from './cognitive/ai-policy.ts'
import { AIService } from './cognitive/ai-service.ts'
import { decideReminder } from './cognitive/preferences.ts'

type LumiWindowMode = 'pet' | 'panel'
const MIN_PANEL_SIZE = { width: 870, height: 590 }
type ResizeEdge = 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw'
type ResizeSession = { edge: ResizeEdge; startX: number; startY: number; bounds: Electron.Rectangle }
const panelResizeSessions = new WeakMap<BrowserWindow, ResizeSession>()
const RESIZE_EDGES: ResizeEdge[] = ['n','s','e','w','ne','nw','se','sw']

const WINDOW_SIZE: Record<LumiWindowMode, { width: number; height: number }> = {
  pet: { width: 280, height: 285 },
  panel: { width: 1120, height: 760 }
}

const EXTENDED_SCAN_CODES: Record<number, string> = {
  0x1c: 'NumpadEnter', 0x1d: 'ControlRight', 0x35: 'NumpadDivide', 0x37: 'PrintScreen',
  0x38: 'AltRight', 0x47: 'Home', 0x48: 'ArrowUp', 0x49: 'PageUp',
  0x4b: 'ArrowLeft', 0x4d: 'ArrowRight', 0x4f: 'End', 0x50: 'ArrowDown',
  0x51: 'PageDown', 0x52: 'Insert', 0x53: 'Delete', 0x5b: 'MetaLeft',
  0x5c: 'MetaRight', 0x5d: 'ContextMenu'
}
const SCAN_CODES: Record<number, string> = {
  0x01: 'Escape', 0x0c: 'Minus', 0x0d: 'Equal', 0x0e: 'Backspace', 0x0f: 'Tab',
  0x10: 'KeyQ', 0x11: 'KeyW', 0x12: 'KeyE', 0x13: 'KeyR', 0x14: 'KeyT',
  0x15: 'KeyY', 0x16: 'KeyU', 0x17: 'KeyI', 0x18: 'KeyO', 0x19: 'KeyP',
  0x1a: 'BracketLeft', 0x1b: 'BracketRight', 0x1c: 'Enter', 0x1d: 'ControlLeft',
  0x1e: 'KeyA', 0x1f: 'KeyS', 0x20: 'KeyD', 0x21: 'KeyF', 0x22: 'KeyG',
  0x23: 'KeyH', 0x24: 'KeyJ', 0x25: 'KeyK', 0x26: 'KeyL', 0x27: 'Semicolon',
  0x28: 'Quote', 0x29: 'Backquote', 0x2a: 'ShiftLeft', 0x2b: 'Backslash',
  0x2c: 'KeyZ', 0x2d: 'KeyX', 0x2e: 'KeyC', 0x2f: 'KeyV', 0x30: 'KeyB',
  0x31: 'KeyN', 0x32: 'KeyM', 0x33: 'Comma', 0x34: 'Period', 0x35: 'Slash',
  0x36: 'ShiftRight', 0x37: 'NumpadMultiply', 0x38: 'AltLeft', 0x39: 'Space',
  0x3a: 'CapsLock', 0x45: 'NumLock', 0x46: 'ScrollLock', 0x47: 'Numpad7',
  0x48: 'Numpad8', 0x49: 'Numpad9', 0x4a: 'NumpadSubtract', 0x4b: 'Numpad4',
  0x4c: 'Numpad5', 0x4d: 'Numpad6', 0x4e: 'NumpadAdd', 0x4f: 'Numpad1',
  0x50: 'Numpad2', 0x51: 'Numpad3', 0x52: 'Numpad0', 0x53: 'NumpadDecimal'
}

function windowsScanCodeToCode(scanCode: number, extended: boolean): string {
  if (extended) return EXTENDED_SCAN_CODES[scanCode] ?? `ScanCode${scanCode}`
  if (scanCode >= 0x02 && scanCode <= 0x0b) return `Digit${'1234567890'[scanCode - 0x02]}`
  if (scanCode >= 0x3b && scanCode <= 0x44) return `F${scanCode - 0x3a}`
  if (scanCode === 0x57) return 'F11'
  if (scanCode === 0x58) return 'F12'
  return SCAN_CODES[scanCode] ?? `ScanCode${scanCode}`
}

const windowModes = new WeakMap<BrowserWindow, LumiWindowMode>()
const panelRestoreBounds = new WeakMap<BrowserWindow, Electron.Rectangle>()
const keyboardHooks = new WeakMap<BrowserWindow, ChildProcess>()

function stopGlobalKeyboardHook(window: BrowserWindow): void {
  const hook = keyboardHooks.get(window)
  if (!hook) return
  keyboardHooks.delete(window)
  hook.kill()
}

function startGlobalKeyboardHook(window: BrowserWindow): void {
  if (process.platform !== 'win32' || keyboardHooks.has(window)) return

  // The helper forwards physical key codes for local animation, never typed text.
  const script = String.raw`
$source = @'
using System;
using System.Collections.Generic;
using System.IO;
using System.Runtime.InteropServices;
public static class LumiKeyboardActivityHook {
  private delegate IntPtr HookProc(int code, IntPtr message, IntPtr data);
  private static HookProc callback = Handle;
  private static IntPtr hook;
  private static HashSet<int> pressedKeys = new HashSet<int>();
  [StructLayout(LayoutKind.Sequential)] private struct MSG { public IntPtr hwnd; public uint message; public UIntPtr wParam; public IntPtr lParam; public uint time; public int x; public int y; }
  [DllImport("user32.dll", SetLastError=true)] private static extern IntPtr SetWindowsHookEx(int id, HookProc proc, IntPtr module, uint threadId);
  [DllImport("user32.dll")] private static extern IntPtr CallNextHookEx(IntPtr hook, int code, IntPtr message, IntPtr data);
  [DllImport("user32.dll")] private static extern int GetMessage(out MSG msg, IntPtr hwnd, uint min, uint max);
  [DllImport("kernel32.dll", CharSet=CharSet.Auto)] private static extern IntPtr GetModuleHandle(string name);
  private static IntPtr Handle(int code, IntPtr message, IntPtr data) {
    if (code >= 0) {
      long kind = message.ToInt64();
      int key = Marshal.ReadInt32(data);
      bool modifier = key == 0x10 || key == 0x11 || key == 0x12 || key == 0x5B || key == 0x5C || key == 0x14 || key == 0x90 || key == 0x91;
      int scanCode = Marshal.ReadInt32(data, 4);
      bool extended = (Marshal.ReadInt32(data, 8) & 1) != 0;
      int pressedKey = scanCode * 2 + (extended ? 1 : 0);
      string eventKey = scanCode + ":" + (extended ? "1" : "0");
      if ((kind == 0x0100 || kind == 0x0104) && !modifier && pressedKeys.Add(pressedKey)) Console.WriteLine("down:" + eventKey);
      if ((kind == 0x0101 || kind == 0x0105) && pressedKeys.Remove(pressedKey)) Console.WriteLine("up:" + eventKey);
    }
    return CallNextHookEx(hook, code, message, data);
  }
  public static void Run() {
    Console.SetOut(new StreamWriter(Console.OpenStandardOutput()) { AutoFlush = true });
    hook = SetWindowsHookEx(13, callback, GetModuleHandle(null), 0);
    if (hook == IntPtr.Zero) { Console.WriteLine("hook-failed:" + Marshal.GetLastWin32Error()); return; }
    Console.WriteLine("hook-ready");
    MSG msg;
    while (GetMessage(out msg, IntPtr.Zero, 0, 0) > 0) { }
  }
}
'@
Add-Type -TypeDefinition $source
[LumiKeyboardActivityHook]::Run()
`
  const encodedScript = Buffer.from(script, 'utf16le').toString('base64')
  const hook = spawn('powershell.exe', ['-NoLogo', '-NoProfile', '-NonInteractive', '-WindowStyle', 'Hidden', '-EncodedCommand', encodedScript], {
    windowsHide: true,
    stdio: ['ignore', 'pipe', 'pipe']
  })
  if (!hook.stdout) {
    hook.kill()
    return
  }
  keyboardHooks.set(window, hook)
  console.info('Starting LUMI global keyboard activity hook.')
  let output = ''
  hook.stdout.setEncoding('utf8')
  hook.stdout.on('data', (chunk: string) => {
    output += chunk
    const lines = output.split(/\r?\n/)
    output = lines.pop() ?? ''
    for (const line of lines) {
      if (line === 'hook-ready') console.info('LUMI global keyboard activity hook ready.')
      if (line.startsWith('hook-failed:')) console.error('LUMI global keyboard activity hook failed:', line)
      const match = /^(down|up):(\d+):([01])$/.exec(line)
      if (match && !window.isDestroyed() && windowModes.get(window) === 'pet') {
        const code = windowsScanCodeToCode(Number(match[2]), match[3] === '1')
        if (match[1] === 'up' || !window.isFocused()) {
          window.webContents.send('lumi:global-key-activity', { type: match[1], code })
        }
      }
    }
  })
  hook.stderr?.setEncoding('utf8')
  hook.stderr?.on('data', (message: string) => {
    console.error('LUMI global keyboard activity hook error:', message.trim())
  })
  hook.once('error', (error) => console.error('LUMI global keyboard activity process failed to start.', error))
  hook.once('exit', (code, signal) => {
    if (code !== 0 && keyboardHooks.get(window) === hook) {
      console.error('LUMI global keyboard activity process exited.', { code, signal })
    }
    if (keyboardHooks.get(window) === hook) keyboardHooks.delete(window)
  })
}

function setWindowMode(window: BrowserWindow, mode: LumiWindowMode): void {
  if (window.isMaximized()) window.unmaximize()
  if (window.isFullScreen()) window.setFullScreen(false)
  panelRestoreBounds.delete(window)
  panelResizeSessions.delete(window)
  const oldBounds = window.getBounds()
  const workArea = screen.getDisplayMatching(oldBounds).workArea
  const desired = WINDOW_SIZE[mode]
  const width = Math.min(desired.width, workArea.width - 20)
  const height = Math.min(desired.height, workArea.height - 20)

  // Keep the right-bottom corner close to its previous location while resizing.
  const x = Math.max(
    workArea.x + 10,
    Math.min(oldBounds.x + oldBounds.width - width, workArea.x + workArea.width - width - 10)
  )
  const y = Math.max(
    workArea.y + 10,
    Math.min(oldBounds.y + oldBounds.height - height, workArea.y + workArea.height - height - 10)
  )

  window.setMinimumSize(1, 1)
  window.setBounds({ x, y, width, height })
  if (mode === 'panel') window.setMinimumSize(Math.min(MIN_PANEL_SIZE.width, workArea.width - 20), Math.min(MIN_PANEL_SIZE.height, workArea.height - 20))
  window.setHasShadow(mode === 'panel')
  window.setResizable(mode === 'panel')
  window.setAlwaysOnTop(mode === 'pet', 'floating')
  windowModes.set(window, mode)
  if (mode === 'pet') startGlobalKeyboardHook(window)
  else stopGlobalKeyboardHook(window)
}

function createWindow(): void {
  const window = new BrowserWindow({
    width: Math.min(WINDOW_SIZE.panel.width, screen.getPrimaryDisplay().workArea.width - 24),
    height: Math.min(WINDOW_SIZE.panel.height, screen.getPrimaryDisplay().workArea.height - 24),
    show: false,
    frame: false,
    transparent: true,
    resizable: true,
    minWidth: Math.min(MIN_PANEL_SIZE.width, screen.getPrimaryDisplay().workArea.width - 20),
    minHeight: Math.min(MIN_PANEL_SIZE.height, screen.getPrimaryDisplay().workArea.height - 20),
    alwaysOnTop: false,
    hasShadow: true,
    backgroundColor: '#00000000',
    autoHideMenuBar: true,
    ...(process.platform === 'linux' ? { icon } : {}),
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  })

  window.center()
  windowModes.set(window, 'panel')
  window.once('ready-to-show', () => window.show())

  // The web renderer can only see pointer events while the cursor is over its window.
  // Poll the desktop cursor in the main process so the pet can track it anywhere on screen.
  const cursorPoll = setInterval(() => {
    if (window.isDestroyed() || windowModes.get(window) !== 'pet') return
    const cursor = screen.getCursorScreenPoint()
    const bounds = window.getBounds()
    window.webContents.send('lumi:desktop-cursor', {
      screenX: cursor.x,
      screenY: cursor.y,
      windowX: bounds.x,
      windowY: bounds.y
    })
  }, 33)
  window.once('closed', () => clearInterval(cursorPoll))
  window.once('closed', () => stopGlobalKeyboardHook(window))

  window.webContents.session.setPermissionRequestHandler((contents, permission, callback, details) => {
    const allowed = contents === window.webContents && permission === 'media' && 'mediaTypes' in details && details.mediaTypes?.includes('audio') === true && !details.mediaTypes.includes('video')
    callback(allowed)
  })
  window.webContents.setWindowOpenHandler((details) => {
    const destination = new URL(details.url)
    if (destination.protocol === 'https:') void shell.openExternal(details.url)
    return { action: 'deny' }
  })

  // Let Web Serial's chooser list ports inside Electron when the user clicks Connect ESP32.
  type LumiSerialPort = { portId: string; displayName: string }
  const serialEvents = window.webContents as unknown as {
    on: (
      event: 'select-serial-port',
      listener: (
        event: { preventDefault: () => void },
        ports: LumiSerialPort[],
        callback: (portId: string) => void
      ) => void
    ) => unknown
  }
  serialEvents.on('select-serial-port', (event, ports, callback) => {
    event.preventDefault()
    if (ports.length === 0) {
      callback('')
      return
    }
    void dialog.showMessageBox(window, {
      type: 'question',
      title: 'Connect an ESP32',
      message: 'Choose the serial device for LUMI.',
      buttons: [...ports.map((port) => port.displayName || port.portId), 'Cancel'],
      cancelId: ports.length,
      noLink: true
    }).then(({ response }) => {
      callback(response < ports.length ? ports[response].portId : '')
    }).catch(() => callback(''))
  })

  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    void window.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    void window.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

// Development data stays with the D-drive working copy when Windows C: is full.
// The existing local SQLite file was copied once without changing the original.
// Packaged builds retain Electron's standard per-user data directory; isolated
// test runs with an explicit userData path are not redirected.
if (!app.isPackaged && process.platform === 'win32') {
  const current = resolve(app.getPath('userData')).toLowerCase()
  const automatic = resolve(join(app.getPath('appData'), app.getName())).toLowerCase()
  if (current === automatic && /^[D-Z]:\\/i.test(process.cwd())) {
    const developmentDir = join(process.cwd(), '.lumi-local-dev')
    mkdirSync(developmentDir, { recursive: true })
    app.setPath('userData', developmentDir)
  }
}

app.whenReady().then(() => {
  electronApp.setAppUserModelId('com.lumi.cognitive-companion')

  // Local-only task storage. No LLM output is allowed to write to it directly.
  const cognitive = new CognitiveService(join(app.getPath('userData'), 'lumi-tasks.sqlite'))
  const devModels = join(process.cwd(), '.lumi-local-dev')
  const models = new LocalModels(process.env.LUMI_LOCAL_MODELS_DIR || (!app.isPackaged && existsSync(join(devModels,'voice')) ? devModels : app.getPath('userData')))
  const ai = new AIService(app.getPath('userData'))
  const chat = new ConversationService(cognitive, messages => models.chat(messages,ai.localContext(messages.at(-1)?.content??''),ai.status().settings.personality), (text,approved,onDelta)=>ai.cloudChat(text,approved,onDelta),{remember:text=>{ai.addMemory(text)},list:()=>ai.status().memories.map(m=>m.text),forget:text=>ai.forgetExact(text)},text=>models.extractTaskTitle(text))
  let chatting = false
  app.once('before-quit', () => { ai.close(); models.close(); cognitive.close() })
  ipcMain.handle('lumi:voice:speak', (_event, text:unknown, language:unknown) => models.speak(text,language))
  ipcMain.handle('lumi:voice:local-synthesis', (_event, text:unknown)=>models.synthesize(text,ai.status().settings.speed,ai.status().settings.localVoice))
  ipcMain.handle('lumi:voice:stop-speech', () => {ai.stopSpeech();models.stopSpeech()})
  ipcMain.handle('lumi:ai:status',()=>ai.status())
  ipcMain.handle('lumi:ai:settings',(_e,value:unknown)=>ai.saveSettings(value))
  ipcMain.handle('lumi:ai:key',(_e,key:unknown)=>ai.setKey(key))
  ipcMain.handle('lumi:ai:clear-key',()=>ai.clearKey())
  ipcMain.handle('lumi:ai:test',()=>ai.test())
  ipcMain.handle('lumi:ai:public-session',(_e,value:unknown)=>ai.setPublicSession(value))
  ipcMain.handle('lumi:ai:preview-voice',(_e,value:unknown)=>ai.previewVoice(value))
  ipcMain.handle('lumi:ai:preview-local',(_e,value:unknown)=>{const cfg=validateAISettings(value);return models.synthesize(VOICE_SAMPLE,cfg.speed,cfg.localVoice)})
  ipcMain.handle('lumi:ai:speech',(_e,value:unknown)=>ai.speech(value))
  ipcMain.handle('lumi:ai:memory:add',(_e,value:unknown)=>ai.addMemory(value))
  ipcMain.handle('lumi:ai:memory:edit',(_e,id:unknown,text:unknown)=>ai.editMemory(id,text))
  ipcMain.handle('lumi:ai:memory:delete',(_e,value:unknown)=>ai.deleteMemory(value))
  ipcMain.handle('lumi:ai:memory:clear',()=>ai.clearMemory())
  ipcMain.handle('lumi:ai:reset-chat',()=>{if(chatting)throw new Error('Wait for the current response.');chat.reset();ai.resetHistory()})
  ipcMain.handle('lumi:ai:cancel',()=>ai.cancel())
  ipcMain.handle('lumi:live:start',(event,approved:unknown)=>ai.startLive(approved,value=>{if(!event.sender.isDestroyed())event.sender.send('lumi:live:event',value)}))
  ipcMain.on('lumi:live:audio',(_e,data:unknown)=>ai.liveAudio(data))
  ipcMain.handle('lumi:live:stop',()=>ai.stopLive())
  ipcMain.handle('lumi:models:status', () => models.status())
  ipcMain.handle('lumi:voice:transcribe', (_event, bytes: unknown, language: unknown) => models.transcribe(bytes, language))
  ipcMain.handle('lumi:chat:turn', async (_event, text: unknown, source: unknown, cloudApproved:unknown) => {
    if (source !== 'text' && source !== 'voice') throw new Error('Invalid input source.')
    if (chatting) throw new Error('LUMI is already responding.')
    ai.stopLive()
    chatting = true
    try { return await chat.turn(text, source, new Date(), ai.sessionApproved(cloudApproved),chunk=>{if(!_event.sender.isDestroyed())_event.sender.send('lumi:ai:chat-delta',chunk)}) } finally { chatting = false }
  })
  ipcMain.handle('lumi:cognitive:preview', (_event, draft: unknown) => cognitive.preview(draft))
  ipcMain.handle('lumi:cognitive:confirm', (_event, previewId: unknown) => {
    if (typeof previewId !== 'string') throw new Error('Invalid confirmation token.')
    return cognitive.confirm(previewId)
  })
  ipcMain.handle('lumi:cognitive:cancel', (_event, previewId: unknown) => {
    if (typeof previewId !== 'string') return
    cognitive.cancel(previewId)
  })
  ipcMain.handle('lumi:cognitive:list', () => cognitive.store.listTasks())
  ipcMain.handle('lumi:cognitive:preferences:get', () => cognitive.store.getPreferences())
  ipcMain.handle('lumi:cognitive:preferences:save', (_event, value: unknown) => cognitive.store.savePreferences(value))
  ipcMain.handle('lumi:cognitive:preview-edit', (_event, id: unknown, draft: unknown) => {
    if (typeof id !== 'string') throw new Error('Invalid task ID.')
    return cognitive.previewEdit(id, draft)
  })
  ipcMain.handle('lumi:cognitive:complete', (_event, id: unknown, value: unknown) => {
    if (typeof id !== 'string' || typeof value !== 'boolean') throw new Error('Invalid status request.')
    return cognitive.store.setCompleted(id, value)
  })
  ipcMain.handle('lumi:cognitive:delete', (_event, id: unknown) => {
    if (typeof id !== 'string') throw new Error('Invalid task ID.')
    cognitive.store.removeTask(id)
  })
  ipcMain.handle('lumi:cognitive:reminder', (_event, id: unknown, minutes: unknown) => {
    if (typeof id !== 'string' || typeof minutes !== 'number') throw new Error('Invalid reminder setting.')
    return cognitive.store.setReminder(id, minutes)
  })
  // Persistent local reminders are checked at launch and while running. Quiet hours
  // defer delivery until an allowed time; the SQLite receipt prevents duplicates.
  const checkReminders = (): void => {
    try {
      const timestamp = new Date()
      for (const task of cognitive.store.dueReminders(timestamp)) {
        const visible = BrowserWindow.getAllWindows().some(win => !win.isDestroyed() && win.isVisible())
        if (!Notification.isSupported() && !visible) continue
        const context = decideReminder(task, cognitive.store.getPreferences(), timestamp)
        if (Notification.isSupported()) {
          const overdue = Date.parse(task.dueAt) < timestamp.getTime()
          const notice = new Notification({
            title: overdue ? 'LUMI · Missed task reminder' : 'LUMI · Upcoming task',
            body: task.title,
            silent: context.action === 'silent'
          })
          notice.show()
        }
        for (const win of BrowserWindow.getAllWindows()) {
          if (!win.isDestroyed()) win.webContents.send('lumi:reminder-fired', {
            id: task.id, title: task.title, dueAt: task.dueAt, explanation: context.explanation, silent: context.action === 'silent'
          })
        }
        cognitive.store.markReminded(task.id, timestamp, context)
      }
    } catch (error) { console.error('LUMI reminder check:', error) }
  }
  const startupReminder = setTimeout(checkReminders, 3000)
  const reminderTimer = setInterval(checkReminders, 30_000)
  app.once('before-quit', () => { clearTimeout(startupReminder); clearInterval(reminderTimer) })
  ipcMain.handle('lumi:cognitive:reminder-context', (_event, id: unknown) => {
    if(typeof id !== 'string')throw new Error('Invalid task ID.')
    return cognitive.store.getReminderContext(id)
  })
  ipcMain.handle('lumi:cognitive:traces', (_event, taskId: unknown) =>
    typeof taskId === 'string' ? cognitive.store.listDecisionTraces(taskId) : []
  )

  app.on('browser-window-created', (_, window) => {
    optimizer.watchWindowShortcuts(window)
  })

  ipcMain.handle('lumi:set-window-mode', (event, value: unknown) => {
    if (value !== 'pet' && value !== 'panel') return
    const window = BrowserWindow.fromWebContents(event.sender)
    if (window && !window.isDestroyed()) setWindowMode(window, value)
  })

  // A transparent frameless window uses explicit work-area bounds for reliable Windows maximize/restore.
  ipcMain.handle('lumi:toggle-maximize', (event) => {
    const win = BrowserWindow.fromWebContents(event.sender)
    if (!win || win.isDestroyed() || windowModes.get(win) !== 'panel') return false
    const previous = panelRestoreBounds.get(win)
    if (previous) {
      panelRestoreBounds.delete(win)
      win.setBounds(previous)
      return false
    }
    panelResizeSessions.delete(win)
    panelRestoreBounds.set(win, win.getBounds())
    win.setBounds(screen.getDisplayMatching(win.getBounds()).workArea)
    return true
  })

  // All 8 borders of the frameless window support resizing. The first message captures
  // window bounds; every subsequent movement is calculated from that original rectangle.
  // This avoids cumulative rounding and jitter while dragging left/top edges.
  ipcMain.on('lumi:resize-edge-start', (event, edge: unknown, startX: unknown, startY: unknown) => {
    const win = BrowserWindow.fromWebContents(event.sender)
    if (!win || win.isDestroyed() || windowModes.get(win) !== 'panel' ||
        panelRestoreBounds.has(win) || !win.isResizable()) return
    if (typeof edge !== 'string' || !RESIZE_EDGES.includes(edge as ResizeEdge) ||
        typeof startX !== 'number' || typeof startY !== 'number' ||
        !Number.isFinite(startX) || !Number.isFinite(startY)) return
    panelResizeSessions.set(win, { edge: edge as ResizeEdge, startX, startY, bounds: win.getBounds() })
  })
  ipcMain.on('lumi:resize-edge-move', (event, cursorX: unknown, cursorY: unknown) => {
    const win = BrowserWindow.fromWebContents(event.sender)
    if (!win || win.isDestroyed() || panelRestoreBounds.has(win)) return
    const drag = panelResizeSessions.get(win)
    if (!drag || typeof cursorX !== 'number' || typeof cursorY !== 'number' ||
        !Number.isFinite(cursorX) || !Number.isFinite(cursorY)) return
    const { edge, bounds } = drag
    const display = screen.getDisplayMatching(bounds).workArea
    const minWidth = Math.min(MIN_PANEL_SIZE.width, display.width - 16)
    const minHeight = Math.min(MIN_PANEL_SIZE.height, display.height - 16)
    const maxRight = display.x + display.width - 3
    const maxBottom = display.y + display.height - 3
    const dx = Math.round(cursorX - drag.startX)
    const dy = Math.round(cursorY - drag.startY)
    let left = bounds.x, right = bounds.x + bounds.width
    let top = bounds.y, bottom = bounds.y + bounds.height
    if (edge.includes('w')) left = Math.max(display.x + 3, Math.min(right - minWidth, bounds.x + dx))
    if (edge.includes('e')) right = Math.max(left + minWidth, Math.min(maxRight, bounds.x + bounds.width + dx))
    if (edge.includes('n')) top = Math.max(display.y + 3, Math.min(bottom - minHeight, bounds.y + dy))
    if (edge.includes('s')) bottom = Math.max(top + minHeight, Math.min(maxBottom, bounds.y + bounds.height + dy))
    const newBounds = { x: left, y: top, width: right - left, height: bottom - top }
    if (newBounds.width !== bounds.width || newBounds.height !== bounds.height ||
        newBounds.x !== bounds.x || newBounds.y !== bounds.y) {
      win.setBounds(newBounds, false)
    }
  })
  ipcMain.on('lumi:resize-edge-end', (event) => {
    const win = BrowserWindow.fromWebContents(event.sender)
    if (win) panelResizeSessions.delete(win)
  })

  ipcMain.on('lumi:minimize-window', (event) => {
    BrowserWindow.fromWebContents(event.sender)?.minimize()
  })

  ipcMain.on('lumi:close-window', (event) => {
    BrowserWindow.fromWebContents(event.sender)?.close()
  })

  createWindow()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})