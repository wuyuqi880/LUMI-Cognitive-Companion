// The Chromium that ships with the desktop app, opened as a plain web page for UI tests.
// It uses its own empty profile and cannot reach anything but this computer. The window is fully
// transparent, stays in the background and ignores the mouse, so it never disturbs other work.
const {app,BrowserWindow,session}=require('electron')
app.on('window-all-closed',()=>app.quit())
app.whenReady().then(()=>{
  session.defaultSession.webRequest.onBeforeRequest((details,done)=>{
    const {protocol,hostname}=new URL(details.url)
    done({cancel:/^(https?|wss?):$/.test(protocol)&&hostname!=='127.0.0.1'})
  })
  const window=new BrowserWindow({width:1440,height:900,show:false,skipTaskbar:true,focusable:false,webPreferences:{contextIsolation:true,nodeIntegration:false,backgroundThrottling:false}})
  // A window that is not shown at all would draw only once a second.
  // Linux draws a transparent window just as rarely, and there it only opens on a virtual screen.
  if(process.platform!=='linux')window.setOpacity(0)
  window.setIgnoreMouseEvents(true);window.showInactive()
  void window.loadURL(process.env.LUMI_WEB_URL)
})
