// Live on the phone and the web: the talk itself is the one from Windows. Here the browser is the
// line to the cloud, with the person's own key, and nothing in between.
import {LiveTalk} from '../../desktop/src/shared/live-talk.ts'
import {LiveSession} from '../../desktop/src/main/cognitive/gemini-live.ts'
import {DEFAULT_AI_SETTINGS} from '../../desktop/src/shared/ai-types.ts'
import {countTalk,readKey,voice} from './cloud-key.js'

let session,call=0
export const talk=new LiveTalk({
  async open(){
    const mine=++call,key=await readKey()
    // Ended while the key was being read: this talk never reaches the cloud.
    if(mine!==call)throw Error('Live ended.')
    countTalk();session=new LiveSession(key,{...DEFAULT_AI_SETTINGS,voice:voice()},event=>talk.receive(event))
    await session.connect()
  },
  send:pcm=>session?.audio(pcm),
  async close(){call++;session?.close();session=undefined}
})
