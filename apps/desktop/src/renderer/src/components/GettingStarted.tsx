import {useEffect,useState} from 'react'
import {Icon,type IconName} from './Icon'
import {useSyncStatus} from './SyncPanel'

/** First steps with their real state. Every step is optional and can be done in any order. */
export function GettingStarted({hasTask,go}:{hasTask:boolean;go:(place:'task'|'characters'|'reminders'|'sync')=>void}):React.JSX.Element{
  const {last}=useSyncStatus()
  const seen=(place:string):boolean=>localStorage.getItem('lumi-seen-'+place)==='1'
  const steps:{done:boolean;icon:IconName;title:string;text:string;place:'task'|'characters'|'reminders'|'sync';label:string;again:string}[]=[
    {done:seen('characters')||!['kurocat',null].includes(localStorage.getItem('lumi-character')),icon:'bunny',title:'Choose your companion',text:'Three characters, three keyboards, any combination.',place:'characters',label:'Choose',again:'Change'},
    {done:hasTask,icon:'check',title:'Make your first task',text:'LUMI suggests a priority and shows why.',place:'task',label:'New task',again:'Add another'},
    {done:seen('reminders'),icon:'bell',title:'Decide when LUMI may interrupt',text:'Quiet hours, default reminder, staying in the tray.',place:'reminders',label:'Set up',again:'Review'},
    {done:!!last,icon:'phone',title:'Connect your phone (optional)',text:'Encrypted with a passphrase only you know.',place:'sync',label:'Connect',again:'Review'}
  ]
  const done=steps.filter(s=>s.done).length
  return <section><h3 className="l3-setting-label"><Icon name="flag" size={18}/>Getting started<span className="l3-state">{done} of {steps.length}</span></h3>
    <div className="l3-preferences l3-steps">{steps.map(s=><div key={s.title} className={s.done?'done':''}><span aria-hidden="true"><Icon name={s.done?'tick':s.icon} size={17} strokeWidth={s.done?2.8:1.9}/></span><div><strong>{s.title}</strong><small>{s.text}</small></div>
      <button type="button" className="l3-outline-action" onClick={()=>{if(s.place==='reminders'||s.place==='characters')localStorage.setItem('lumi-seen-'+s.place,'1');go(s.place)}}>{s.done?s.again:s.label}</button></div>)}</div></section>
}

/** Where everything lives, answered in three lines. */
export function DataPlace():React.JSX.Element{
  const {status,last}=useSyncStatus()
  const line=(ok:boolean,title:string,text:string):React.JSX.Element=><li className={ok?'ok':''}><i/><div><strong>{title}</strong><small>{text}</small></div></li>
  return <section><h3 className="l3-setting-label"><Icon name="info" size={18}/>Where your data is</h3>
    <ul className="l3-preferences l3-places">
      {line(true,'On this computer','Encrypted for your Windows account. LUMI works without a connection.')}
      {line(status.enabled||!!last,status.running?'Syncing now':status.enabled?'Automatic sync is on until LUMI quits':last?'Synced before, not connected now':'Not synced with other devices',last?'Last synced '+new Date(last).toLocaleString('en-US',{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})+'.':'Nothing has been uploaded from this computer.')}
      {line(false,'Not backed up automatically','Save an encrypted backup under Privacy & Data now and then.')}
    </ul></section>
}

export function TrayToggle():React.JSX.Element{
  const [background,setBackground]=useState(false),[status,setStatus]=useState('')
  useEffect(()=>{void window.api.backgroundGet().then(setBackground).catch(()=>{})},[])
  return <label className="l3-pref-toggle"><span><strong>Keep reminders running when the window is closed</strong><small role="status">{status||(background?'LUMI stays in the system tray. Quit from the tray menu.':'Closing the window quits LUMI, and reminders wait until it opens again.')}</small></span>
    <input type="checkbox" checked={background} onChange={e=>{const on=e.target.checked;void window.api.backgroundSet(on).then(v=>{setBackground(v);setStatus('')}).catch(()=>setStatus('This setting could not be changed.'))}}/></label>
}
