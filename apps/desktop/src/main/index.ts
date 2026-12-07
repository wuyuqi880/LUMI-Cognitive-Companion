import { app, shell, BrowserWindow, ipcMain, screen, dialog } from 'electron'
import { join } from 'path'
import { spawn, type ChildProcess } from 'child_process'
import { electronApp, optimizer, is } from '@electron-toolkit/utils'
import icon from '../../resources/icon.png?asset'

type LumiWindowMode = 'pet' | 'panel'
const WINDOW_SIZE: Record<LumiWindowMode, { width: number; height: number }> = {
  pet: { width: 280, height: 285 },
  panel: { width: 1000, height: 690 }
}
const windowModes = new WeakMap<BrowserWindow, LumiWindowMode>()
const keyboardHooks = new WeakMap<BrowserWindow, ChildProcess>()

function stopGlobalKeyboardHook(window: BrowserWindow): void {
  const hook = keyboardHooks.get(window)
  if (!hook) return
  keyboardHooks.delete(window)
  hook.kill()
}

function startGlobalKeyboardHook(window: BrowserWindow): void {
  if (process.platform !== 'win32' || keyboardHooks.has(window)) return

  // The helper reports only generic key activity. It never forwards key codes or text.
  const script = String.raw`
$source = @'
using System;
using System.Diagnostics;
using System.IO;
using System.Runtime.InteropServices;
public static class LumiKeyboardActivityHook {
  private delegate IntPtr HookProc(int code, IntPtr message, IntPtr data);
  private static HookProc callback = Handle;
  private static IntPtr hook;
  private static uint lastPulse;
  private static bool hasLastPulse;
  [StructLayout(LayoutKind.Sequential)] private struct MSG { public IntPtr hwnd; public uint message; public UIntPtr wParam; public IntPtr lParam; public uint time; public int x; public int y; }
  [DllImport("user32.dll", SetLastError=true)] private static extern IntPtr SetWindowsHookEx(int id, HookProc proc, IntPtr module, uint threadId);
  [DllImport("user32.dll")] private static extern IntPtr CallNextHookEx(IntPtr hook, int code, IntPtr message, IntPtr data);
  [DllImport("user32.dll")] private static extern int GetMessage(out MSG msg, IntPtr hwnd, uint min, uint max);
  [DllImport("kernel32.dll", CharSet=CharSet.Auto)] private static extern IntPtr GetModuleHandle(string name);
  private static IntPtr Handle(int code, IntPtr message, IntPtr data) {
    if (code >= 0 && (message.ToInt64() == 0x0100 || message.ToInt64() == 0x0104)) {
      int key = Marshal.ReadInt32(data);
      bool modifier = key == 0x10 || key == 0x11 || key == 0x12 || key == 0x5B || key == 0x5C || key == 0x14 || key == 0x90 || key == 0x91;
      uint now = unchecked((uint)Environment.TickCount);
      if (!modifier && (!hasLastPulse || unchecked(now - lastPulse) >= 80)) {
        lastPulse = now;
        hasLastPulse = true;
        Console.WriteLine("pulse");
      }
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
      if (line === 'pulse' && !window.isDestroyed() && windowModes.get(window) === 'pet') {
        window.webContents.send('lumi:global-key-activity')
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

  window.setBounds({ x, y, width, height })
  window.setHasShadow(mode === 'panel')
  window.setAlwaysOnTop(true, 'floating')
  windowModes.set(window, mode)
  if (mode === 'pet') startGlobalKeyboardHook(window)
  else stopGlobalKeyboardHook(window)
}

function createWindow(): void {
  const window = new BrowserWindow({
    ...WINDOW_SIZE.panel,
    show: false,
    frame: false,
    transparent: true,
    resizable: false,
    alwaysOnTop: true,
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

app.whenReady().then(() => {
  electronApp.setAppUserModelId('com.lumi.cognitive-companion')

  app.on('browser-window-created', (_, window) => {
    optimizer.watchWindowShortcuts(window)
  })

  ipcMain.handle('lumi:set-window-mode', (event, value: unknown) => {
    if (value !== 'pet' && value !== 'panel') return
    const window = BrowserWindow.fromWebContents(event.sender)
    if (window && !window.isDestroyed()) setWindowMode(window, value)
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
