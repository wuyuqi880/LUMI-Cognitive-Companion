// Live uses an ephemeral token by default; a previously configured personal key is optional.
import {LiveTalk} from '../../desktop/src/shared/live-talk.ts'
import {LiveSession} from '../../desktop/src/main/cognitive/gemini-live.ts'
import {DEFAULT_AI_SETTINGS} from '../../desktop/src/shared/ai-types.ts'
import {countTalk,readKey,voice,hasKey} from './cloud-key.js'
import {managedLiveToken} from '../../desktop/src/shared/managed-cloud.ts'

let session,call=0
export const talk=new LiveTalk({
  async open(){
    const mine=++call,custom=hasKey(),chosen=voice(),key=custom?await readKey():await managedLiveToken(chosen)
    // Ended while the key was being read: this talk never reaches the cloud.
    if(mine!==call)throw Error('Live ended.')
    if(custom)countTalk();session=new LiveSession(key,{...DEFAULT_AI_SETTINGS,voice:chosen},event=>talk.receive(event))
    await session.connect()
  },
  send:pcm=>session?.audio(pcm),
  async close(){call++;session?.close();session=undefined}
})
