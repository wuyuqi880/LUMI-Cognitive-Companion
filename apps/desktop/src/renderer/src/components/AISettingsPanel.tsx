import {useState, useEffect,useRef} from 'react'
import { AI_VOICES, LOCAL_VOICES, type AIStatus, type AISettings } from '../../../shared/ai-types'
import {Icon} from './Icon'
import '../assets/lumi-ai.css'
type Props={status:AIStatus|null;onStatus:(status:AIStatus)=>void}
export function AISettingsPanel({status,onStatus}:Props):React.JSX.Element {
  const [settings,setSettings]=useState<AISettings|null>(null)
  const [key,setKey]=useState('')
  const [memory,setMemory]=useState('')
  const [editing,setEditing]=useState<string|null>(null)
  const [busy,setBusy]=useState(false)
  const [message,setMessage]=useState('')
  const [feedbackSection,setFeedbackSection]=useState<'settings'|'connection'|'memory'>('connection')
  const audio=useRef<HTMLAudioElement|null>(null);const url=useRef<string|null>(null);const previewGeneration=useRef(0);const previewing=useRef(false)
  const stopPreview=():void=>{const active=previewing.current||!!audio.current;previewing.current=false;previewGeneration.current++;audio.current?.pause();audio.current=null;if(url.current){URL.revokeObjectURL(url.current);url.current=null}if(active)void window.api.stopVoice()}
  useEffect(()=>()=>stopPreview(),[])
  const preview=async(cloud:boolean):Promise<void>=>{if(!settings||busy)return;stopPreview();const id=++previewGeneration.current;previewing.current=true;setBusy(true);setMessage('Generating voice preview...');setFeedbackSection('settings');try{const data=cloud?await window.api.aiPreviewVoice(settings):await window.api.aiPreviewLocal(settings);if(id!==previewGeneration.current)return;if(!data)throw new Error('Local voice unavailable.');url.current=URL.createObjectURL(new Blob([new Uint8Array(data)],{type:'audio/wav'}));audio.current=new Audio(url.current);await audio.current.play();setMessage(cloud?'Playing Gemini sample':'Playing local Kokoro sample');if(cloud)onStatus(await window.api.aiStatus())}catch(e){if(id===previewGeneration.current)setMessage(e instanceof Error?e.message:'Voice preview failed.')}finally{if(id===previewGeneration.current)previewing.current=false;setBusy(false)}}
  useEffect(()=>{if(status)setSettings(status.settings)},[status?.settings.mode,status?.settings.personality,status?.settings.voice,status?.settings.speed,status?.settings.length,status?.settings.cloudSpeech,status?.settings.dailyLimit,status?.settings.localVoice,status?.settings.voiceStyle,status?.settings.memoryRetentionDays])
  const perform=async (action:()=>Promise<AIStatus|string>,success:string,section: 'settings'|'connection'|'memory'='connection'):Promise<void>=>{
    setBusy(true);setFeedbackSection(section);setMessage('')
    try{const result=await action();if(typeof result==='string'){setMessage(success);onStatus(await window.api.aiStatus())}else{onStatus(result);setMessage(success)}}catch(e){setMessage(e instanceof Error?e.message:'Operation failed.')}finally{setBusy(false)}
  }
  if(!status||!settings)return <p className="l3-page-subtitle">AI settings are loading…</p>
  return <><section className="l3-ai-settings">
    <h3 className="l3-setting-label"><Icon name="sparkle" size={18}/>AI &amp; Privacy</h3>
    <div className="l3-preferences">
      <div className="l3-ai-modes" role="group" aria-label="AI mode">
        {(['hybrid','offline'] as const).map(mode=><button type="button" aria-pressed={mode==='offline'?settings.mode==='offline':settings.mode!=='offline'} className={(mode==='offline'?settings.mode==='offline':settings.mode!=='offline')?'active':''} key={mode} onClick={()=>setSettings(s=>s?{...s,mode}:s)} disabled={busy}>{mode==='offline'?'Private Mode':'Smart Mode'}</button>)}
      </div>
      <p className="l3-pref-note">{settings.mode==='offline'?'No cloud requests. All inputs and reminders stay on this device.':'Smart Mode uses local privacy and intent checks. Eligible public text can use Gemini after session consent; Live requires separate microphone consent.'}</p>
      <div className="l3-pref-fields">
        <label>Personality<select value={settings.personality} onChange={e=>setSettings({...settings,personality:e.target.value as AISettings['personality']})}><option value="friendly">Friendly</option><option value="playful">Playful</option><option value="professional">Professional</option><option value="calm">Calm</option></select></label>
        <label>Response length<select value={settings.length} onChange={e=>setSettings({...settings,length:e.target.value as AISettings['length']})}><option value="short">Short</option><option value="balanced">Balanced</option><option value="detailed">Detailed</option></select></label>
        <label>Gemini voice<select value={settings.voice} onChange={e=>setSettings({...settings,voice:e.target.value})}>{AI_VOICES.map(v=><option key={v}>{v}</option>)}</select></label>
        <label>Local voice (Kokoro)<select value={settings.localVoice} onChange={e=>setSettings({...settings,localVoice:Number(e.target.value)})}>{LOCAL_VOICES.map(v=><option value={v.id} key={v.id}>{v.name}</option>)}</select></label>
        <label>Cloud speech style<select value={settings.voiceStyle} onChange={e=>setSettings({...settings,voiceStyle:e.target.value as AISettings['voiceStyle']})}><option value="friendly">Friendly</option><option value="playful">Playful</option><option value="professional">Professional</option><option value="calm">Calm</option></select></label>
        <label>Voice pace ({settings.speed.toFixed(1)}×)<input type="range" min={0.7} max={1.3} step={0.1} value={settings.speed} onChange={e=>setSettings({...settings,speed:Number(e.target.value)})}/></label>
        <label>Memory retention<select value={settings.memoryRetentionDays} onChange={e=>setSettings({...settings,memoryRetentionDays:Number(e.target.value) as AISettings['memoryRetentionDays']})}><option value={0}>Until I delete it</option><option value={30}>30 days</option><option value={90}>90 days</option></select></label>
        <label>Daily request limit<input type="number" min={1} max={100} value={settings.dailyLimit} onChange={e=>setSettings({...settings,dailyLimit:Number(e.target.value)})}/></label>
      </div>
      <label className="l3-pref-toggle"><span><strong>Natural cloud voice</strong><small>Only speaks the latest approved non-private Gemini reply through TTS. Personal replies use local speech.</small></span><input type="checkbox" checked={settings.cloudSpeech} disabled={settings.mode==='offline'} onChange={e=>setSettings({...settings,cloudSpeech:e.target.checked})}/></label>
      <div className="l3-chat-actions"><button type="button" disabled={busy} onClick={()=>void preview(false)}>Preview local voice</button><button type="button" disabled={busy||!status.hasKey||settings.mode==='offline'||status.settings.mode==='offline'} onClick={()=>void preview(true)}>Preview Gemini voice</button><button type="button" onClick={stopPreview}>Stop preview</button></div><p className="l3-pref-note">Preview uses a fixed sample, never your private chat. Local voice and Gemini style are separate. Save to apply your settings.</p>
      <button type="button" className="l3-primary-btn" disabled={busy} onClick={()=>{if(settings.memoryRetentionDays!==0&&settings.memoryRetentionDays!==status.settings.memoryRetentionDays&&!window.confirm('Apply memory retention? Expired saved memories will be permanently removed on this device.'))return;void perform(()=>window.api.aiSaveSettings(settings),'AI settings saved.','settings')}}>Save AI settings</button>{message&&feedbackSection==="settings"&&<p role="status" className="l3-ai-feedback">{message}</p>}
    </div>
    </section><section>
    <h3 id="lumi-gemini-connection" className="l3-setting-label"><Icon name="lock" size={18}/>Gemini connection</h3>
    <div className="l3-preferences">
      <div className="l3-ai-key"><label htmlFor="lumi-api-key">Optional personal API key · {status.hasKey?'Stored securely':'Managed online AI by default'}</label><input id="lumi-api-key" type="password" autoComplete="off" spellCheck={false} value={key} placeholder={status.hasKey?'••••••••••••••••':'Optional: paste a personal key'} onChange={e=>setKey(e.target.value)} disabled={!status.encryptionAvailable||busy}/></div>
      <div className="l3-chat-actions"><button type="button" disabled={!key.trim()||busy||!status.encryptionAvailable} onClick={()=>{const value=key;setKey('');void perform(()=>window.api.aiSetKey(value),'API key saved using OS encryption.')}}>Save key</button><button type="button" disabled={busy||status.settings.mode==='offline'} onClick={()=>void perform(()=>window.api.aiTest(),'Text API connected successfully.')}>Test connection</button><button type="button" disabled={!status.hasKey||busy} onClick={()=>{if(window.confirm('Remove the locally saved API key?'))void perform(()=>window.api.aiClearKey(),'Key removed.')}}>Remove key</button></div>
      {message&&feedbackSection==="connection"&&<p role="status" className="l3-ai-feedback">{message}</p>}<p className="l3-pref-note">Test sends only a fictional greeting. No automatic paid model fallback. The free tier and exact quotas depend on your AI Studio project; this is a local request cap, not a provider billing guarantee.</p>
      <div className="l3-ai-usage"><strong>{status.requestsToday} / {status.settings.dailyLimit}</strong><span>Cloud requests today · UTC reset</span></div>
      {status.activity.length>0&&<details><summary>Cloud activity (metadata only)</summary><ul className="l3-ai-log">{status.activity.map((a,i)=><li key={a.at+i}><span>{new Date(a.at).toLocaleString()} · {a.type}</span><strong>{a.status}{a.inputTokens!==undefined?' · '+a.inputTokens+' in / '+(a.outputTokens??0)+' out':''}</strong></li>)}</ul></details>}
    </div>
    </section><section>
    <h3 className="l3-setting-label"><Icon name="book" size={18}/>Private memory</h3>
    <div className="l3-preferences">
      <p className="l3-pref-note">Explicitly saved facts and preferences are encrypted on this device. In Chat, say Remember that... to save or Forget that... to remove an exact memory. Only the local model can use matching memories. Raw audio is not retained; current chat context stays in memory until reset or exit.</p>
      <textarea className="l3-ai-memory-input" value={memory} onChange={e=>setMemory(e.target.value)} maxLength={400} rows={2} placeholder="Example: I prefer short study sessions."/>
      <div className="l3-chat-actions"><button type="button" disabled={busy||!memory.trim()||!status.encryptionAvailable} onClick={()=>{const value=memory;const old=editing;setMemory('');setEditing(null);void perform(()=>old?window.api.aiEditMemory(old,value):window.api.aiAddMemory(value),old?'Memory updated.':'Memory saved locally.','memory')}}>{editing?'Update memory':'Save memory'}</button>{editing&&<button type="button" onClick={()=>{setMemory('');setEditing(null)}}>Cancel edit</button>}<button type="button" disabled={busy||!status.memories.length} onClick={()=>{if(window.confirm('Erase all long-term memories?'))void perform(()=>window.api.aiClearMemory(),'Memories erased.','memory')}}>Clear memories</button></div>
      <ul className="l3-ai-memory-list">{status.memories.map(m=><li key={m.id}><span>{m.text}</span><button type="button" disabled={busy} onClick={()=>{setEditing(m.id);setMemory(m.text)}}>Edit</button><button type="button" disabled={busy} onClick={()=>void perform(()=>window.api.aiDeleteMemory(m.id),'Memory removed.','memory')}>Delete</button></li>)}</ul>
      {message&&feedbackSection==="memory"&&<p role="status" className="l3-ai-feedback">{message}</p>}
    </div>
  </section></>
}
