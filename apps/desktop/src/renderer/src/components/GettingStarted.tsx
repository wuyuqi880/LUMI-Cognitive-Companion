import {useEffect,useState} from 'react'
export function GettingStarted():React.JSX.Element{
 const [background,setBackground]=useState(false),[status,setStatus]=useState('')
 useEffect(()=>{void window.api.backgroundGet().then(setBackground).catch(()=>{})},[])
 return <section className="l3-connections"><h3>Getting started</h3><p>Create a task, choose your companion, then set reminder preferences. Your data stays on this device unless you connect private sync.</p><label><input type="checkbox" checked={background} onChange={e=>{void window.api.backgroundSet(e.target.checked).then(v=>{setBackground(v);setStatus(v?'LUMI will stay in the system tray when closed.':'Closing LUMI will exit the app.')}).catch(()=>setStatus('Unable to change this preference.'))}}/> Keep reminders running when the window is closed</label><small role="status">{status||'Optional. Quit from the tray menu to stop background reminders.'}</small></section>
}
