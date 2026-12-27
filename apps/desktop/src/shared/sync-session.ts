import type {SyncConfig} from './life-sync.ts'
export type SyncStatus={enabled:boolean;running:boolean;lastSuccess:number|null;message:string}
export class SyncSession{
 private config:SyncConfig|null=null
 private controller:AbortController|null=null
 private timer:ReturnType<typeof setTimeout>|null=null
 private failures=0
 private state:SyncStatus={enabled:false,running:false,lastSuccess:null,message:'Sync off'}
 private perform:(config:SyncConfig,signal:AbortSignal)=>Promise<void>
 private changed:(s:SyncStatus)=>void
 private interval:number
 constructor(perform:(config:SyncConfig,signal:AbortSignal)=>Promise<void>,changed:(s:SyncStatus)=>void=()=>{},interval=60000){this.perform=perform;this.changed=changed;this.interval=interval}
 status(){return {...this.state}}
 private update(next:Partial<SyncStatus>){this.state={...this.state,...next};this.changed(this.status())}
 async start(config:SyncConfig,auto:boolean){
  if(this.controller)throw Error('Sync already running')
  this.stop()
  this.config={...config};this.update({enabled:auto,message:'Connecting…',lastSuccess:null});this.failures=0
  return this.run(true)
 }
 stop(){
  this.config=null
  if(this.timer)clearTimeout(this.timer)
  this.timer=null;this.controller?.abort()
  this.update({enabled:false,message:'Sync off'})
 }
 wake(){if(this.state.enabled&&!this.controller){if(this.timer)clearTimeout(this.timer);this.timer=null;void this.run(false)}}
 private async run(manual:boolean){
  if(!this.config||this.controller)return
  const config=this.config,controller=new AbortController();this.controller=controller
  this.update({running:true,message:'Encrypting and syncing…'})
  try{
   await this.perform(config,controller.signal)
   if(controller.signal.aborted)return
   this.failures=0
   if(this.config)this.config={...this.config,conflict:undefined}
   this.update({lastSuccess:Date.now(),message:'Synced successfully'})
  }catch(e){
   if(controller.signal.aborted)return
   const message=e instanceof Error?e.message:'Sync failed; local records kept.'
   this.failures++
   if(/conflict|passphrase|sign in|sign-in|setup|URL|invalid/i.test(message)){this.config=null;this.update({enabled:false})}
   this.update({message})
   if(manual)throw e
  }finally{
   this.controller=null
   this.update({running:false})
   if(this.state.enabled&&this.config){this.timer=setTimeout(()=>{this.timer=null;void this.run(false)},Math.min(this.interval*2**Math.min(this.failures,4),600000))}
   else this.config=null
  }
 }
}
