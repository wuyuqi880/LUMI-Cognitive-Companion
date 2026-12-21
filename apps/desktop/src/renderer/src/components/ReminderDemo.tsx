import {useMemo,useState} from 'react'
import {demoReminder} from '../../../main/cognitive/demo-reminder'
type Scenario='normal'|'focus'|'quiet'
const status:Record<string,string>={wait:'Not time yet',notify:'Send reminder',silent:'Show silent alert',defer:'Wait until allowed',off:'Reminder off',expired:'Reminder expired'}
const scenarios:{value:Scenario;label:string;hint:string}[]=[
 {value:'normal',label:'Normal',hint:'Reminders can arrive normally.'},
 {value:'focus',label:'Focus session',hint:'Avoid interrupting a focus session; urgent tasks can show silently.'},
 {value:'quiet',label:'Quiet hours',hint:'Defer notifications during quiet hours.'}
]
export function ReminderDemo():React.JSX.Element{
 const [minutes,setMinutes]=useState(0)
 const [scenario,setScenario]=useState<Scenario>('normal')
 // This is the same pure reminder policy used by the main process. No IPC, clock or database mutation.
 const result=useMemo(()=>{try{return {value:demoReminder(minutes,scenario),error:''}}catch{return {value:null,error:'Could not calculate this scenario. Reset the simulation to try again.'}}},[minutes,scenario])
 const time=(s:string):string=>new Date(s).toLocaleTimeString([], {hour:'numeric',minute:'2-digit'})
 const context=scenarios.find(s=>s.value===scenario)!
 const decision=result.value?.decision
 return <section className="l3-environment l3-demo-panel" aria-label="Reminder decision demonstration">
  <div className="l3-env-header"><div><h2>How LUMI decides to remind you</h2><p>Try different situations and see why the reminder is sent, deferred or kept silent.</p></div><span className="l3-env-status sim">SIMULATION</span></div>
  <div className="l3-demo-example"><span>Sample task</span><strong>Submit sample assignment</strong><span>Deadline: 4:00 PM · Reminder: 3:00 PM</span></div>
  <div className="l3-env-card"><h3>1. Choose your situation</h3><div className="l3-demo-contexts">{scenarios.map(s=><button type="button" key={s.value} aria-pressed={scenario===s.value} className={'l3-env-tab '+(scenario===s.value?'active':'')} onClick={()=>setScenario(s.value)}>{s.label}</button>)}</div><p className="l3-demo-hint">{context.hint}</p></div>
  <div className="l3-env-card"><div className="l3-demo-clock-heading"><h3>2. Advance the clock</h3><strong>{result.value?time(result.value.now):'—'}</strong></div><input aria-label="Simulated time in minutes after 2 PM" type="range" min={0} max={180} value={minutes} onChange={e=>setMinutes(Number(e.target.value))}/><div className="l3-demo-time-labels"><span>2 PM</span><span>3 PM · reminder</span><span>4 PM · due</span><span>5 PM</span></div><div className="l3-demo-contexts">{[0,60,120,180].map(m=><button type="button" key={m} className={'l3-env-tab '+(minutes===m?'active':'')} aria-pressed={minutes===m} onClick={()=>setMinutes(m)}>+{m} min</button>)}</div></div>
  <div className="l3-env-decision l3-demo-result" aria-live="polite"><h3>3. LUMI's decision</h3>{decision&&<><div className="l3-demo-clock-heading"><strong className={'l3-demo-action '+decision.action}>{status[decision.action]??decision.action}</strong><span className="l3-soft-badge">{decision.action.toUpperCase()} · {decision.rule}</span></div><p>{decision.explanation}</p></>}{result.error&&<p role="alert">{result.error}</p>}<p className="l3-demo-hint">Fictional data only. No actual reminder, task or system clock is changed.</p><button type="button" className="l3-env-tab l3-demo-reset" onClick={()=>{setMinutes(0);setScenario('normal')}}>Reset demo</button></div>
 </section>
}
