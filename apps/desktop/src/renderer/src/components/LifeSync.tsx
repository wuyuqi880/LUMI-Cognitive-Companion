import {useEffect} from 'react'
import {useSyncStatus} from './SyncPanel'
import {Icon} from './Icon'

/** Says in one line whether Life is shared with the phone. */
export function LifeSync({refresh,setup}:{refresh:()=>void;setup:()=>void}):React.JSX.Element{
  const {status,last}=useSyncStatus()
  useEffect(()=>{if(status.lastSuccess)refresh()},[status.lastSuccess]) // eslint-disable-line react-hooks/exhaustive-deps
  return <div className="life-sync"><Icon name="phone" size={17}/><span>{status.running?'Syncing with your phone…':status.enabled?'Syncing with your phone':last?'Phone not connected now':'Phone not connected'}</span><button type="button" className="lc-soft" onClick={setup}>{status.enabled?'Settings':'Connect'}</button></div>
}
