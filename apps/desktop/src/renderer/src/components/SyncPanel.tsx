import {useEffect,useState} from 'react'
import type {SyncConfig} from '../../../shared/life-sync'
import type {SyncStatus} from '../../../shared/sync-session'
import {passphraseHint,syncAdvice,syncIntro,syncSteps} from '../../../shared/sync-text'
import {Icon} from './Icon'

const PROFILE='lumi-sync-profile-v1',LAST='lumi-last-sync'
const readProfile=():Partial<SyncConfig>=>{try{return JSON.parse(localStorage.getItem(PROFILE)??'{}')??{}}catch{return {}}}
const when=(time:number):string=>new Date(time).toLocaleString('en-US',{weekday:'short',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})

/** Live sync state for any part of the window; the last success is remembered between runs. */
export function useSyncStatus():{status:SyncStatus;last:number|null}{
  const [status,setStatus]=useState<SyncStatus>({enabled:false,running:false,lastSuccess:null,message:'Sync off'})
  const [last,setLast]=useState<number|null>(()=>Number(localStorage.getItem(LAST))||null)
  useEffect(()=>{
    const take=(s:SyncStatus):void=>{setStatus(s);if(s.lastSuccess){localStorage.setItem(LAST,String(s.lastSuccess));setLast(s.lastSuccess)}}
    void window.api.lifeSyncStatus().then(take).catch(()=>undefined)
    return window.api.onLifeSyncStatus(take)
  },[])
  return {status,last}
}

/** Setup and control of private sync. Account password and encryption passphrase stay two separate things. */
export function SyncPanel():React.JSX.Element{
  const {status,last}=useSyncStatus()
  const [form,setForm]=useState<SyncConfig>(()=>({url:'',anon:'',email:'',password:'',passphrase:'',...readProfile()}))
  const [auto,setAuto]=useState(false)
  const [remember,setRemember]=useState(()=>!!localStorage.getItem(PROFILE))
  const [failure,setFailure]=useState('')
  const [conflict,setConflict]=useState(false)
  const advice=syncAdvice(failure||status.message),busy=status.running
  const field=(key:'url'|'anon'|'email'|'password'|'passphrase',label:string,type:string,extra:React.InputHTMLAttributes<HTMLInputElement>={}):React.JSX.Element=>
    <label>{label}<input type={type} required value={form[key]} disabled={busy} onChange={e=>{const value=e.target.value;setForm(old=>({...old,[key]:value}))}} {...extra}/></label>
  async function connect():Promise<void>{
    setFailure('')
    // Only the address, its public key and the email can be remembered. Never a password.
    if(remember)localStorage.setItem(PROFILE,JSON.stringify({url:form.url,anon:form.anon,email:form.email}));else localStorage.removeItem(PROFILE)
    try{await window.api.lifeSync(form,auto);setForm(old=>({...old,password:'',passphrase:'',conflict:undefined}));setConflict(false)}
    catch(e){const message=e instanceof Error?e.message:'Sync failed';setFailure(message);if(/sync conflict/i.test(message))setConflict(true)}
  }
  const step=(n:0|1|2):React.JSX.Element=><div className="l3-step"><b>{n+1}</b><div><strong>{syncSteps[n].title}</strong><p>{syncSteps[n].text}</p></div></div>
  return <section id="section-sync">
    <h3 className="l3-setting-label"><Icon name="cloud" size={18}/>Private sync<span className={'l3-state'+(status.enabled?' on':'')}>{busy?'Syncing…':status.enabled?'On':'Off'}</span></h3>
    <form className="l3-preferences l3-sync" onSubmit={e=>{e.preventDefault();void connect()}}>
      <p className="l3-page-subtitle">{syncIntro}</p>
      {advice&&!busy&&<p className={'l3-notice '+advice.tone} role="status"><strong>{advice.title}</strong>{advice.next}</p>}
      {step(0)}
      <div className="l3-pref-fields">{field('url','Project URL','url',{placeholder:'https://project.supabase.co'})}{field('anon','Public (anon) key','password',{autoComplete:'off'})}</div>
      {step(1)}
      <div className="l3-pref-fields">{field('email','Email','email',{autoComplete:'username'})}{field('password','Account password','password',{autoComplete:'current-password'})}</div>
      {step(2)}
      <div className="l3-pref-fields">{field('passphrase','Encryption passphrase','password',{minLength:12,autoComplete:'off'})}</div><small>{passphraseHint}</small>
      {conflict&&<label className="l3-conflict-choice">When both devices changed a record<select value={form.conflict??''} onChange={e=>setForm(old=>({...old,conflict:(e.target.value||undefined) as SyncConfig['conflict']}))}><option value="">Stop and let me check first</option><option value="local">Keep this computer’s version</option><option value="remote">Keep the other device’s version</option></select></label>}
      <label className="l3-tick"><input type="checkbox" checked={auto} onChange={e=>setAuto(e.target.checked)}/>Keep syncing every minute while LUMI is running</label>
      <label className="l3-tick"><input type="checkbox" checked={remember} onChange={e=>setRemember(e.target.checked)}/>Remember the project and email on this computer (never passwords)</label>
      <div className="l3-row"><button type="submit" className="l3-primary-btn" disabled={busy||status.enabled}>{busy?'Syncing…':'Connect & sync'}</button>
        <button type="button" className="l3-outline-action" disabled={!busy&&!status.enabled} onClick={()=>{setFailure('');void window.api.lifeSyncStop()}}>Disconnect</button>
        <small>{last?'Last synced '+when(last)+'. ':''}{status.enabled?'Automatic sync ends when LUMI quits.':'Records stay on this computer.'}</small></div>
    </form>
  </section>
}
