// Voice typing. The browser turns the voice into text, and the text waits in the message bar to be
// checked. LUMI never holds the sound. Browsers without this feature do not show the button.
const Recognition=globalThis.SpeechRecognition??globalThis.webkitSpeechRecognition
const reasons={
  'not-allowed':'The microphone is blocked. Allow it for LUMI, or use the microphone on your keyboard.',
  'service-not-allowed':'This browser does not allow voice typing here. The microphone on your keyboard works too.',
  'audio-capture':'No microphone was found.','network':'Voice typing needs a connection in this browser.',
  'language-not-supported':'This browser cannot write down that language.','no-speech':'I did not hear anything.','aborted':''
}
export const languages=[['','Same as this device'],['en-US','English'],['zh-CN','中文（普通话）']]
export const language=()=>localStorage.getItem('lumi-voice-language')??''
export const chooseLanguage=id=>{if(languages.some(([l])=>l===id))localStorage.setItem('lumi-voice-language',id)}
let running
export const canDictate=()=>!!Recognition
export const dictating=()=>!!running
export function dictate({onText,onEnd}){
  dropDictation()
  const mine=running=new Recognition();let problem='',text=''
  mine.lang=language()||navigator.language||'en-US';mine.interimResults=true
  mine.onresult=event=>{text=[...event.results].map(r=>r[0].transcript).join('');onText(text)}
  mine.onerror=event=>{problem=reasons[event.error]??'Voice typing stopped. Please try again.'}
  mine.onend=()=>{if(running===mine)running=undefined;onEnd(problem)}
  try{mine.start()}catch(error){running=undefined;throw error}
}
/** You finished: the browser still writes down the last words. */
export const stopDictation=()=>running?.stop()
/** The words are sent, or you went elsewhere: what the browser hears from now on changes nothing. */
export function dropDictation(){
  const old=running;if(!old)return
  running=undefined;old.onresult=old.onerror=old.onend=null;old.abort()
}
