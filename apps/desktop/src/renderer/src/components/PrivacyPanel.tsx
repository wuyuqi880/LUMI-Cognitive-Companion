import {useEffect,useState} from 'react'
import type {AIStatus} from '../../../shared/ai-types'
import type {PrivacyStatus,DataCategory,ClearCategory,DataResult} from '../../../shared/privacy-types'
import '../assets/lumi-privacy.css'
const bytes=(n:number)=>n<1024?n+' B':n<1024*1024?(n/1024).toFixed(1)+' KB':(n/1024/1024).toFixed(1)+' MB'
const duration=(n:number)=>n?n+' days':'Until deleted'
export function PrivacyPanel({ai,onAI,onChanged,onArchives,blocked}:{ai:AIStatus|null;onAI:(s:AIStatus)=>void;onChanged:(category?:ClearCategory)=>Promise<void>;onArchives:()=>void;blocked:boolean}):React.JSX.Element{
 const [status,setStatus]=useState<PrivacyStatus>(),[busy,setBusy]=useState(false),[notice,setNotice]=useState(''),[error,setError]=useState(false)
 const [category,setCategory]=useState<DataCategory>('tasks'),[password,setPassword]=useState(''),[repeat,setRepeat]=useState('')
 const [memory,setMemory]=useState(''),[editing,setEditing]=useState<string|null>(null)
 const locked=busy||blocked
 const refresh=async():Promise<void>=>{setStatus(await window.api.privacyStatus());onAI(await window.api.aiStatus())}
 useEffect(()=>{void refresh().catch(()=>{setError(true);setNotice('Cannot read secure data status. Restart LUMI with the latest build.')})},[])
 const perform=async(fn:()=>Promise<DataResult>,success:string,resetPassword=false,changed=false):Promise<void>=>{
  if(locked)return;setBusy(true);setNotice('');setError(false)
  try{const r=await fn();if(r.ok){if(changed)await onChanged(r.category);await refresh();setNotice(success)}else setNotice('Cancelled. No data changed.')}
  catch(e){setError(true);setNotice(e instanceof Error?e.message:'Unable to complete the operation.')}
  finally{if(resetPassword){setPassword('');setRepeat('')}setBusy(false)}
 }
 const updateAI=async(fn:()=>Promise<AIStatus>,message:string):Promise<void>=>{
  if(locked)return;setBusy(true);setNotice('');setError(false)
  try{onAI(await fn());await refresh();setNotice(message)}
  catch(e){setError(true);setNotice(e instanceof Error?e.message:'Unable to update settings.')}
  finally{setBusy(false)}
 }
 const clear=(k:ClearCategory)=>void perform(()=>window.api.privacyClear(k),'Selected data cleared.',false,true)
 const task=status?.task,arch=status?.archive,as=status?.ai
 return <div className="l3-privacy" aria-label="Privacy and data management">
 <div className="l3-privacy-hero"><div><h2>Privacy &amp; Data</h2><p>Know what stays on this device, what goes online, and what you can keep or remove.</p></div><span className={'l3-privacy-status '+(task?.encrypted&&as?.available&&arch?.available?'safe':'warn')}>{!status?'Checking…':task?.encrypted&&as?.available&&arch?.available?'OS encryption active':'Check storage'}</span></div>
 <section className="l3-privacy-card"><h3>Privacy mode</h3>
 <div className="l3-privacy-modes">{(['offline','hybrid'] as const).map(mode=><button key={mode} disabled={locked||!ai||!as?.available} aria-pressed={mode==='offline'?as?.mode==='offline':as?.mode!=='offline'} onClick={()=>{if(ai)void updateAI(()=>window.api.aiSaveSettings({...ai.settings,mode}),'Privacy mode updated.')}}>{mode==='offline'?'Private Mode':'Smart Mode'}</button>)}</div>
 <p>{as?.mode==='offline'?'Private Mode blocks cloud requests; speech and task processing stay on device.':'Smart Mode checks intent and sensitive content locally. Eligible text needs cloud consent; Live streams microphone audio only after separate consent.'}</p>
 <p className="l3-privacy-caption">Sensitive-content detection is not guaranteed. Choose Private Mode for confidential conversations. Cloud providers have their own retention policies.</p></section>
 <section className="l3-privacy-card"><h3>Local storage</h3><div className="l3-privacy-grid">
 <div><span>Task database</span><strong>{task?.count??'—'} tasks &middot; {task?.planner??0} planner entries &middot; {task?.activities??0} activity records</strong><small>{task?bytes(task.bytes)+' · '+(task.encrypted?'Encrypted':'Unavailable'):'Checking storage'}</small><small>{task?.traces??0} decisions · {task?.reminders??0} reminders</small></div>
 <div><span>Saved chats</span><strong>{arch?.available?arch.count:'—'}</strong><small>{arch?.available?bytes(arch.bytes)+' · Encrypted':'Unavailable'}</small><small>{arch?.available?duration(arch.retentionDays):'Check secure storage'}</small></div>
 <div><span>Private memory</span><strong>{as?.available?as.memories:'—'}</strong><small>{as?.available?'OS encrypted':'Unavailable'}</small><small>{as?.available?duration(as.retentionDays):'Check secure storage'}</small></div>
 <div><span>AI settings &amp; key</span><strong>{as?.hasKey?'Key saved':'No key'}</strong><small>{as?bytes(as.bytes)+' total settings file':'Checking storage'}</small><small>Key is never included in backups</small></div></div>
 {task?.legacyRemaining&&<p role="alert">Legacy plaintext database still exists. Close older LUMI versions and check migration.</p>}
 <p className="l3-privacy-caption">Task data uses an encrypted SQLite image on disk. OS encryption is tied to this account; it does not protect against malware running as you. Settings and usage metadata are readable; raw audio is not kept as conversation history (temporary recognition files are removed after normal processing).</p>
 <div className="l3-chat-actions"><button disabled={locked} onClick={()=>void perform(()=>window.api.exportTasks().then(ok=>({ok})),'Readable task export saved.')}>Export readable task JSON</button></div></section>
 <section className="l3-privacy-card"><h3>Memory &amp; conversations</h3>
 <div className="l3-privacy-row"><div><strong>Saved chat archive</strong><small>Review, restore or delete encrypted conversation copies.</small></div><button disabled={locked||!arch?.available} onClick={onArchives}>Manage chats</button></div>
 <div className="l3-privacy-row"><label>Chat retention <select disabled={locked||!arch?.available} value={arch?.retentionDays??0} onChange={e=>{const days=Number(e.target.value) as 0|30|90;if(!window.confirm('Apply retention? Older saved chats may be removed.'))return;void perform(()=>window.api.archiveRetention(days).then(()=>({ok:true})),'Chat retention updated.')}}><option value={0}>Until deleted</option><option value={30}>30 days</option><option value={90}>90 days</option></select></label>
 <label>Memory retention <select disabled={locked||!as?.available||!ai} value={as?.retentionDays??0} onChange={e=>{const days=Number(e.target.value) as 0|30|90;if(!ai||!window.confirm('Apply retention? Older memories may be removed.'))return;void updateAI(()=>window.api.aiSaveSettings({...ai.settings,memoryRetentionDays:days}),'Memory retention updated.')}}><option value={0}>Until deleted</option><option value={30}>30 days</option><option value={90}>90 days</option></select></label></div>
 <textarea disabled={locked||!as?.available} maxLength={400} value={memory} onChange={e=>setMemory(e.target.value)} placeholder="Save a private fact or preference" rows={2}/>
 <div className="l3-chat-actions"><button disabled={locked||!memory.trim()||!as?.available} onClick={()=>{const text=memory,id=editing;void updateAI(()=>id?window.api.aiEditMemory(id,text):window.api.aiAddMemory(text),'Memory saved.');setMemory('');setEditing(null)}}>{editing?'Update memory':'Save memory'}</button>{editing&&<button onClick={()=>{setEditing(null);setMemory('')}}>Cancel edit</button>}</div>
 {ai?.memories.map(m=><div className="l3-privacy-row" key={m.id}><span>{m.text}</span><div className="l3-chat-actions"><button disabled={locked} onClick={()=>{setEditing(m.id);setMemory(m.text)}}>Edit</button><button disabled={locked} onClick={()=>{if(window.confirm('Delete this private memory?'))void updateAI(()=>window.api.aiDeleteMemory(m.id),'Memory deleted.')}}>Delete</button></div></div>)}
 </section>
 <section className="l3-privacy-card"><h3>Encrypted backup &amp; restore</h3><p>Save a password-protected file outside the LUMI profile. Restore replaces only the category in that file. API keys and cloud activity are excluded.</p>
 <label>Backup contents<select disabled={locked} value={category} onChange={e=>setCategory(e.target.value as DataCategory)}><option value="tasks">Tasks, goals, habits, memos, activity logs, reminders and preferences</option><option value="chats">Saved conversation archive and retention</option><option value="memories">Long-term memories</option></select></label>
 <div className="l3-privacy-passwords"><label>Backup password<input type="password" value={password} disabled={locked} placeholder="At least 12 characters" maxLength={256} autoComplete="new-password" onChange={e=>setPassword(e.target.value)}/></label><label>Confirm for new backup<input type="password" value={repeat} disabled={locked} placeholder="Repeat password" maxLength={256} autoComplete="new-password" onChange={e=>setRepeat(e.target.value)}/></label></div>
 <div className="l3-chat-actions"><button disabled={locked||!status||password.length<12||password!==repeat} onClick={()=>void perform(()=>window.api.privacyBackup(category,password),'Encrypted backup saved.',true)}>Create encrypted backup</button><button disabled={locked||password.length<12} onClick={()=>void perform(()=>window.api.privacyRestore(password),'Backup restored.',true,true)}>Restore from backup</button></div>
 <p className="l3-privacy-caption">For restore, enter the original password; confirmation is not needed. Lost passwords cannot be recovered. Backups remain on disk until you remove them.</p></section>
 <section className="l3-privacy-card"><h3>Cloud activity</h3><div className="l3-privacy-row"><div><strong>{as?.requestsToday??'—'} requests today</strong><small>Local count (UTC); not your provider’s remaining quota.</small></div><button disabled={locked||!as?.available||!as.activityCount} onClick={()=>clear('activity')}>Clear log</button></div>
 {ai?.activity.length?<details><summary>Recent requests (metadata only)</summary>{ai.activity.map((a,i)=><div className="l3-privacy-row" key={a.at+i}><small>{new Date(a.at).toLocaleString()} · {a.type}</small><small>{a.status}{a.inputTokens!==undefined?' · '+a.inputTokens+' in / '+(a.outputTokens??0)+' out':''}</small></div>)}</details>:<p>No recent cloud activity.</p>}</section>
 <section className="l3-privacy-card l3-privacy-danger"><h3>Clear selected data</h3><p>Each action requires confirmation. Task and memory changes reset the current conversation context. Exported backups and provider records are unaffected; this is not a forensic disk erase.</p>
 <div className="l3-privacy-grid">{([['tasks','All tasks, goals, habits, memos, activity logs & traces',(task?.count??0)+(task?.planner??0)+(task?.activities??0)],['chats','Saved chats',arch?.count],['memories','Long-term memories',as?.memories],['key','Saved API key',as?.hasKey],['session','Current conversation',true]] as const).map(([k,label,enabled])=><button key={k} disabled={locked||!enabled} onClick={()=>clear(k)}>Clear {label}</button>)}</div></section>
 {notice&&<div className={'l3-privacy-feedback '+(error?'error':'')} role={error?'alert':'status'}>{notice}</div>}
 </div>
}
