import {useEffect,useRef,useState} from 'react'
import {whileVisible} from './while-visible'
import {inferEnvironment,parseEnvironmentFrame,simulateEnvironment,type EnvironmentSample,type EnvironmentValues} from '../../../shared/environment'
import '../assets/lumi-environment.css'

type Port={open:(o:{baudRate:number})=>Promise<void>;close:()=>Promise<void>;readable:ReadableStream<Uint8Array>|null}
type SerialNavigator=Navigator&{serial?:{requestPort:()=>Promise<Port>}}
const INITIAL:EnvironmentValues={temperatureC:25,humidityPct:50,lightLux:500}
export function useEnvironment(onTouch:()=>void){
  const [mode,setMode]=useState<'serial'|'simulation'>('serial')
  const [values,setValues]=useState(INITIAL)
  const [sample,setSample]=useState<EnvironmentSample|null>(null)
  const [invalid,setInvalid]=useState(false)
  const [status,setStatus]=useState<'disconnected'|'connecting'|'connected'>('disconnected')
  const [error,setError]=useState('')
  const [time,setTime]=useState(Date.now())
  const generation=useRef(0)
  const link=useRef<{port:Port;reader:ReadableStreamDefaultReader<Uint8Array>|null}|null>(null)
  const touch=useRef(onTouch);useEffect(()=>{touch.current=onTouch},[onTouch])
  const disconnect=async():Promise<void>=>{
    generation.current++
    const item=link.current;link.current=null
    setStatus('disconnected');setSample(null);setInvalid(false)
    if(item){try{await item.reader?.cancel()}catch{/* unplugged */}try{await item.port.close()}catch{/* unplugged */}}
  }
  useEffect(()=>{const stop=whileVisible(()=>setTime(Date.now()),1000);return()=>{stop();generation.current++;const item=link.current;link.current=null;if(item)void (async()=>{try{await item.reader?.cancel()}catch{/* closed */}try{await item.port.close()}catch{/* closed */}})()}},[])
  const connect=async():Promise<void>=>{
    if(status!=='disconnected')return
    const serial=(navigator as SerialNavigator).serial
    if(!serial){setError('Serial access is not supported here. Use simulation instead.');return}
    const id=++generation.current
    setMode('serial');setSample(null);setInvalid(false);setStatus('connecting');setError('')
    let port:Port|null=null,reader:ReadableStreamDefaultReader<Uint8Array>|null=null
    try{
      port=await serial.requestPort()
      if(id!==generation.current)return
      await port.open({baudRate:115200})
      if(id!==generation.current){await port.close();return}
      if(!port.readable)throw new Error('No readable serial stream.')
      reader=port.readable.getReader();link.current={port,reader};setStatus('connected')
      const decoder=new TextDecoder();let buffer='',dropping=false,lastTouch=0
      while(id===generation.current){
        const chunk=await reader.read()
        if(chunk.done)break
        if(id!==generation.current)break
        for(const char of decoder.decode(chunk.value,{stream:true})){
          if(char==='\n'){
            if(!dropping&&buffer.trim()){
              const frame=parseEnvironmentFrame(buffer.trim())
              if(frame.type==='sample'){setSample(frame.sample);setTime(Date.now());setInvalid(false)}
              else if(frame.type==='invalid')setInvalid(true)
              else if(frame.type==='touch'&&Date.now()-lastTouch>500){lastTouch=Date.now();touch.current()}
            }
            buffer='';dropping=false
          }else if(!dropping){buffer+=char;if(buffer.length>2048){buffer='';dropping=true;setInvalid(true)}}
        }
      }
    }catch(e){if(id===generation.current)setError(e instanceof Error?e.message:'Serial connection failed.')}
    finally{
      try{reader?.releaseLock()}catch{/* closed */}
      try{await port?.close()}catch{/* closed */}
      if(id===generation.current){link.current=null;setStatus('disconnected');setSample(null);setInvalid(false)}
    }
  }
  const stopSimulation=():void=>{setMode('serial');setSample(null);setInvalid(false)}
  const chooseSimulation=async():Promise<void>=>{await disconnect();setError('');setMode('simulation')}
  const shown=mode==='simulation'?simulateEnvironment(values,time):sample
  const decision=inferEnvironment(shown,time,mode==='serial'&&invalid)
  return {mode,values,setValues,shown,decision,status,error,connect,disconnect,chooseSimulation,stopSimulation,time}
}
type Controller=ReturnType<typeof useEnvironment>
const fmt=(value:number)=>value.toFixed(1).replace(/\.0$/,'')
export function EnvironmentOverview({env,onDetails}:{env:Controller;onDetails:()=>void}):React.JSX.Element{
 const {shown,decision,status,mode}=env
 const ready=decision.state==='ready'&&!!shown
 const live=mode==='serial'&&status==='connected'&&ready
 const state=mode==='simulation'?'Simulation':live?'Live sensor':decision.state==='stale'?'Stale data':decision.state==='invalid'?'Invalid data':status==='connecting'?'Connecting':status==='connected'?'Waiting for data':'Not connected'
 const readings=[{label:'Temperature',value:ready?fmt(shown.temperatureC)+' °C':'—'},{label:'Humidity',value:ready?fmt(shown.humidityPct)+'%':'—'},{label:'Light',value:ready?(shown.lightQuality==='uncalibrated'?'Uncalibrated':fmt(shown.lightLux)+' lux'):'—'}]
 return <section className="l3-home-environment" aria-label="Workspace environment">
  <div className="l3-home-env-heading"><div><h2>Environment</h2><span className={'l3-env-status '+(mode==='simulation'?'sim':live?'live':'')}>{state}</span></div><button type="button" className="l3-home-env-link" onClick={onDetails}>View details <span aria-hidden="true">›</span></button></div>
  <div className="l3-home-env-readings">{readings.map(r=><div key={r.label}><span>{r.label}</span><strong>{r.value}</strong></div>)}</div>
  <p className="l3-home-env-note">{mode==='simulation'?'Simulated readings · not actual measurements.':ready?decision.rules.length?decision.advice[0]:'Within the illustrative comfort range.':status==='disconnected'?'Connect ESP32 or try simulation in Environment.':decision.advice[0]}</p>
 </section>
}
export function EnvironmentPanel({env}:{env:Controller}):React.JSX.Element{
  const {mode,values,setValues,shown,decision,status,error,time}=env
  const active=decision.state==='ready'
  const cards=[{key:'temperatureC',label:'Temperature',unit:'°C',min:10,max:40,step:1},{key:'humidityPct',label:'Humidity',unit:'%',min:0,max:100,step:5},{key:'lightLux',label:'Light',unit:'lux',min:0,max:4000,step:50}] as const
  return <section className="l3-environment" aria-label="Environment reasoning">
    <div className="l3-env-header"><div><h2>Environment</h2><p>See temperature, humidity and light; LUMI explains whether your workspace conditions suggest an adjustment.</p></div><span className={'l3-env-status '+(mode==='simulation'?'sim':'')}>{mode==='simulation'?'SIMULATED':status==='connected'?'ESP32 connected':status==='connecting'?'Connecting…':'Disconnected'}</span></div>
    <div className="l3-env-actions"><button type="button" className="l3-primary-btn" disabled={status!=='disconnected'} onClick={()=>void env.connect()}>Connect ESP32</button><button type="button" disabled={status==='disconnected'} onClick={()=>void env.disconnect()}>Disconnect</button><button type="button" onClick={()=>mode==='simulation'?env.stopSimulation():void env.chooseSimulation()}>{mode==='simulation'?'Stop simulation':'Start simulation'}</button></div>
    {error&&<p role="alert" className="l3-env-error">{error}</p>}
    {mode==='simulation'?<p className="l3-env-source">Simulation only · manually selected values, not measurements.</p>:<p className="l3-env-source">{shown?'Received '+Math.max(0,Math.floor((time-shown.receivedAt)/1000))+'s ago · '+(shown.lightQuality==='reported-bh1750'?'BH1750 reported by device':'light not calibrated'):'Waiting for valid sensor readings. No values are invented.'}</p>}
    <div className="l3-env-grid">{cards.map(c=><div key={c.key} className="l3-env-reading"><span>{c.label}</span><strong>{shown&&active?(c.key==='lightLux'&&shown.lightQuality==='uncalibrated'?fmt(shown.lightLux)+' (estimate)':fmt(shown[c.key])+' '+c.unit):'—'}</strong>{mode==='simulation'&&<input aria-label={'Simulated '+c.label} type="range" min={c.min} max={c.max} step={c.step} value={values[c.key]} onChange={e=>setValues(old=>({...old,[c.key]:Number(e.target.value)}))}/>}</div>)}</div>
    <div className="l3-env-decision"><div className="l3-env-score"><h3>Environmental reasoning</h3><strong>{decision.score===null?'Unavailable':decision.score+'/100'}</strong></div>
      {decision.score!==null&&<><span className="l3-env-meter" aria-label="Illustrative discomfort index"><i style={{width:decision.score+'%'}}/></span><small>Illustrative workspace discomfort index (lower is better)</small></>}
      <ul>{decision.advice.map(a=><li key={a}>{a}</li>)}</ul>
      {decision.rules.length>0&&<><h4>Activated rules</h4><div className="l3-rule-list">{decision.rules.map(r=><div key={r.id}><code>{r.id}</code><span>{r.condition} · {Math.round(r.strength*100)}%</span></div>)}</div></>}
      {decision.memberships&&<details><summary>Membership values &amp; method</summary><div className="l3-env-memberships">{Object.entries(decision.memberships).map(([k,v])=><span key={k}>{k}: {(v*100).toFixed(0)}%</span>)}</div><p>Overlapping linear memberships; AND uses min; max of activation × severity forms the score. Uncalibrated light is excluded from inference. These are illustrative user-comfort rules, not health or safety thresholds.</p></details>}
    </div>
  </section>
}
