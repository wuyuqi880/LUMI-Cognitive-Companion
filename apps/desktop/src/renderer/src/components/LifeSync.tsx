import {useEffect,useState} from 'react'
import type {SyncConfig,SyncRecord} from '../../../shared/life-sync'
export function LifeSync({refresh}:{refresh:()=>void}):React.JSX.Element{
 const [open,setOpen]=useState(false)
 const [busy,setBusy]=useState(false)
 const [auto,setAuto]=useState(false)
 const [enabled,setEnabled]=useState(false)
 const [message,setMessage]=useState('')
 const [title,setTitle]=useState(''),[due,setDue]=useState('')
 const [extras,setExtras]=useState<SyncRecord[]>([])
 const initial:SyncConfig={url:'',anon:'',email:'',password:'',passphrase:''}
 const [configuration,setConfiguration]=useState(initial)
 const load=()=>window.api.lifeSyncExtras().then(setExtras).catch(()=>{})
 useEffect(()=>{void load();void window.api.lifeSyncStatus().then(s=>{setEnabled(s.enabled);setBusy(s.running);setMessage(s.message)});let last=0;return window.api.onLifeSyncStatus(s=>{setEnabled(s.enabled);setBusy(s.running);setMessage(s.message);if(s.lastSuccess&&s.lastSuccess!==last){last=s.lastSuccess;void load();refresh()}})},[])
 async function connect(){setBusy(true);setMessage('Encrypting and syncing...');
 try{await window.api.lifeSync(configuration,auto);setConfiguration({...configuration,password:'',passphrase:'',conflict:undefined});setMessage('Synced successfully.');await load();refresh()}catch(e){setMessage(e instanceof Error?e.message:'Sync failed; local records kept.')}finally{setBusy(false)}}
 return <div className="life-sync"><button onClick={()=>setOpen(!open)} aria-expanded={open}>Private mobile sync {open?'−':'+'}</button>
 {open&&<><p>Optional encrypted sync through your own Supabase project. No records are uploaded until you connect.</p>
 <form onSubmit={e=>{e.preventDefault();void connect()}}>
 {(['url','anon','email','password','passphrase'] as const).map(k=><label key={k}>{({url:'Supabase URL',anon:'Public anon key',email:'Email',password:'Account password',passphrase:'Shared encryption passphrase'})[k]}<input required type={k==='email'?'email':k==='url'?'url':k==='anon'||k==='password'||k==='passphrase'?'password':'text'} minLength={k==='passphrase'?12:undefined} value={configuration[k]} onChange={e=>setConfiguration({...configuration,[k]:e.target.value})}/></label>)}
 {message.includes('Sync conflict')&&<label>Conflict resolution<select value={configuration.conflict||''} onChange={e=>setConfiguration({...configuration,conflict:e.target.value==='local'?'local':e.target.value==='remote'?'remote':undefined})}><option value="">Stop and review</option><option value="local">Keep this device for conflicts</option><option value="remote">Keep the other device for conflicts</option></select></label>}<label><input type="checkbox" checked={auto} onChange={e=>setAuto(e.target.checked)}/> Sync automatically while LUMI runs (session only)</label><button disabled={busy||enabled} className="life-add">Connect &amp; sync</button></form><button onClick={()=>{void window.api.lifeSyncStop();setConfiguration(initial);setAuto(false);setMessage('Disconnected. Local records kept.')}}>Disconnect</button>
 <small role="status">{message}</small></>}
 {open&&<form onSubmit={e=>{e.preventDefault();void window.api.lifeSyncReminder(title,Date.parse(due)).then(()=>{setTitle('');setDue('');return load()}).catch(()=>setMessage('Unable to save reminder.'))}}><label>Shared reminder<input required maxLength={200} value={title} onChange={e=>setTitle(e.target.value)} placeholder="Remember to…"/></label><input type="datetime-local" aria-label="Reminder time" required value={due} onChange={e=>setDue(e.target.value)}/><button>Add shared reminder</button></form>}
 {extras.filter(r=>!r.deleted&&r.type==='reminder'&&!r.data?.done).map(r=><div className="life-sync-reminder" key={r.id}><span>{String(r.data?.title)}</span><button aria-label="Complete mobile reminder" onClick={()=>void window.api.lifeSyncDone(r.id).then(load)}>✓</button></div>)}
 </div>
}
