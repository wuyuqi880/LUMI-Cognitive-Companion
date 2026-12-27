import {useEffect,useRef} from 'react'

type Props={kind:'chat'|'live';onCancel:()=>void;onConfirm:()=>void}
export function ChatConsent({kind,onCancel,onConfirm}:Props):React.JSX.Element{
  const ref=useRef<HTMLDialogElement>(null)
  useEffect(()=>{const dialog=ref.current;dialog?.showModal();return()=>{dialog?.close()}},[])
  const live=kind==='live'
  return <dialog ref={ref} className="l3-chat-consent-dialog" aria-labelledby="l3-consent-title" aria-describedby="l3-consent-description" onCancel={event=>{event.preventDefault();onCancel()}}>
    <div className="l3-consent-title" id="l3-consent-title">{live?'Start live conversation?':'Enable Smart Mode cloud chat?'}<button type="button" className="lumi-dialog-close" aria-label="Close consent" title="Close" onClick={onCancel}>&times;</button></div>
    <div id="l3-consent-description">
      <p>{live?'Your microphone audio will be sent to Google in real time. Only discuss non-private topics.':'Suitable non-private chat messages and recent public conversation may be sent to Gemini (Google) for this session. Other messages are handled locally.'}</p>
      <p>{live?'Use private chat for reminders or personal information. The session ends after 3 minutes or when you select End Live.':'Private tasks and memory stay local. Automatic screening cannot identify every sensitive detail. Voice is transcribed on this device for review. Choose Private Mode to keep all requests on-device.'}</p>
    </div>
    <div className="l3-consent-buttons"><button type="button" autoFocus onClick={onCancel}>{live?'Cancel':'Stay private'}</button><button type="button" className="l3-consent-primary" onClick={onConfirm}>{live?'Start Live':'Enable Smart Mode'}</button></div>
  </dialog>
}
