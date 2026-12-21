export type EnvironmentValues={temperatureC:number;humidityPct:number;lightLux:number}
export type EnvironmentSample=EnvironmentValues&{source:'simulation'|'serial';receivedAt:number;lightQuality:'simulated'|'reported-bh1750'|'uncalibrated'}
export type EnvRule={id:string;condition:string;strength:number;suggestion:string;severity:number}
export type EnvironmentDecision={state:'ready'|'unavailable'|'invalid'|'stale';score:number|null;rules:EnvRule[];advice:string[];memberships?:Record<string,number>}
export const ENV_MAX_AGE_MS=15000
const clamp=(x:number)=>Math.min(1,Math.max(0,x))
const rise=(v:number,a:number,b:number)=>clamp((v-a)/(b-a))
export function validEnvironment(x:unknown):x is EnvironmentValues{
  if(!x||typeof x!=='object')return false
  const v=x as EnvironmentValues
  return Number.isFinite(v.temperatureC)&&v.temperatureC>=-40&&v.temperatureC<=80&&Number.isFinite(v.humidityPct)&&v.humidityPct>=0&&v.humidityPct<=100&&Number.isFinite(v.lightLux)&&v.lightLux>=0&&v.lightLux<=65535
}
export function parseEnvironmentFrame(line:string,now=Date.now()):{type:'sample';sample:EnvironmentSample}|{type:'touch'}|{type:'invalid'}|{type:'ignore'}{
  if(line.length>2048)return {type:'invalid'}
  let data:unknown
  try{data=JSON.parse(line)}catch{return {type:'invalid'}}
  if(!data||typeof data!=='object')return {type:'invalid'}
  const d=data as Record<string,unknown>
  if(d.type==='touch'&&d.touch===true)return {type:'touch'}
  if(d.type!=='sensors')return {type:'ignore'}
  const reportedBH1750=d.lightSource==='BH1750'
  if(!validEnvironment(d))return {type:'invalid'}
  return {type:'sample',sample:{temperatureC:d.temperatureC,humidityPct:d.humidityPct,lightLux:d.lightLux,source:'serial',receivedAt:now,lightQuality:reportedBH1750?'reported-bh1750':'uncalibrated'}}
}
export function simulateEnvironment(v:EnvironmentValues,now=Date.now()):EnvironmentSample{
  if(!validEnvironment(v))throw new Error('Invalid simulated values.')
  return {...v,source:'simulation',receivedAt:now,lightQuality:'simulated'}
}
// Illustrative workspace comfort policy (not medical, occupational or sensor calibration standards).
// Each factor has overlapping linear membership functions. Max aggregation of rule activation
// weighted by its declared policy severity; this is a fuzzy weighted-max discomfort index.
export function inferEnvironment(s:EnvironmentSample|null,now=Date.now(),invalid=false):EnvironmentDecision{
  const unavailable=(state:EnvironmentDecision['state'],advice:string):EnvironmentDecision=>({state,score:null,rules:[],advice:[advice]})
  if(invalid)return unavailable('invalid','The latest sensor frame is invalid. No current recommendation is available.')
  if(!s)return unavailable('unavailable','Connect a supported ESP32 or start a labelled simulation.')
  if(!validEnvironment(s)||!Number.isFinite(s.receivedAt))return unavailable('invalid','Invalid sample; recommendations are unavailable.')
  if(s.source==='serial'&&(now-s.receivedAt>ENV_MAX_AGE_MS||s.receivedAt>now+1000))return unavailable('stale','The last sample is no longer current. Check the sensor connection.')
  const t=s.temperatureC,h=s.humidityPct,l=s.lightLux
  const cold=1-rise(t,18,24),warm=rise(t,26,32),dry=1-rise(h,25,40),humid=rise(h,60,80),dim=1-rise(l,100,400),bright=rise(l,1000,3000)
  const memberships={cold,comfortableTemperature:Math.min(1-cold,1-warm),warm,dry,comfortableHumidity:Math.min(1-dry,1-humid),humid,dim,adequateLight:Math.min(1-dim,1-bright),bright}
  const light=s.lightQuality!=='uncalibrated'
  const candidates:EnvRule[]=[
    {id:'ENV-01',condition:'Cool temperature',strength:cold,severity:65,suggestion:'Consider a warmer workspace if it feels too cool.'},
    {id:'ENV-02',condition:'Warm temperature',strength:warm,severity:75,suggestion:'Consider adjusting room ventilation or cooling if appropriate.'},
    {id:'ENV-03',condition:'Low humidity',strength:dry,severity:55,suggestion:'Check whether the room feels dry and review ventilation.'},
    {id:'ENV-04',condition:'High humidity',strength:humid,severity:65,suggestion:'Consider ventilation or dehumidification if appropriate.'},
    {id:'ENV-05',condition:'Dim light',strength:light?dim:0,severity:80,suggestion:'Consider increasing task lighting for reading or working.'},
    {id:'ENV-06',condition:'Bright light',strength:light?bright:0,severity:55,suggestion:'Check for glare and adjust lighting if needed.'},
    {id:'ENV-07',condition:'Warm AND humid',strength:Math.min(warm,humid),severity:90,suggestion:'The combined warm and humid readings suggest reviewing room comfort.'},
  ]
  const rules=candidates.filter(r=>r.strength>0).sort((a,b)=>b.strength*b.severity-a.strength*a.severity)
  const score=Math.round(Math.max(0,...rules.map(r=>r.strength*r.severity)))
  const advice=rules.length?rules.map(r=>r.suggestion):['Readings are within this illustrative policy’s comfortable ranges.']
  if(!light)advice.push('Light is an uncalibrated estimate; light rules and the light contribution to the score are disabled.')
  return {state:'ready',score,rules,advice,memberships}
}
