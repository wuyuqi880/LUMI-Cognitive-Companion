import type { LiveEvent } from './ai-types.ts'
import { encodeWav } from './sound.ts'

/** Every Live talk ends after three minutes. */
export const LIVE_LIMIT = 180
export type TalkState = 'idle' | 'connecting' | 'open'
export type TalkActivity = 'Idle' | 'Listening' | 'Thinking' | 'Speaking'
export type TalkWords =
  | Extract<LiveEvent, { type: 'transcript' }>
  | { type: 'ready' | 'closed' | 'interrupted' | 'turn-complete' }
/** The way to the cloud: the main process on Windows, the browser itself on a phone. */
export type LiveLine = {
  open: () => Promise<unknown>
  /** 16-bit samples, 16 000 a second. */
  send: (pcm: Uint8Array) => void
  close: () => Promise<unknown>
}
type Listener = {
  onState: (state: TalkState) => void
  onActivity: (activity: TalkActivity) => void
  onWords: (event: TalkWords) => void
  onNotice: (text: string) => void
}

const loudness = (samples: Float32Array): number => {
  let energy = 0
  for (const value of samples) energy += value * value
  return Math.sqrt(energy / samples.length)
}

async function openMicrophone(): Promise<MediaStream> {
  // Browsers hide the microphone from pages without a secure address.
  if (!navigator.mediaDevices?.getUserMedia)
    throw new Error('This browser gives LUMI no microphone here.')
  try {
    return await navigator.mediaDevices.getUserMedia({
      audio: {
        channelCount: 1,
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true
      },
      video: false
    })
  } catch (error) {
    const why = error instanceof Error ? error.name : ''
    throw new Error(
      why === 'NotAllowedError'
        ? 'The microphone is blocked. Allow it for LUMI, then press Live again.'
        : why === 'NotFoundError'
          ? 'No microphone was found.'
          : 'The microphone could not be opened. Another program may be using it.',
      { cause: error }
    )
  }
}

/**
 * One real-time talk: your microphone goes out, LUMI's voice comes in. It belongs to the window and
 * not to a page, so it goes on while you move between Home and Chat. Windows, web and phone share it.
 */
export class LiveTalk {
  state: TalkState = 'idle'
  /** 0 to 1. LUMI's voice while it speaks, yours otherwise. The ball reads it before every picture. */
  level = 0
  muted = false
  private readonly line: LiveLine
  private listener: Listener | null = null
  private audio: AudioContext | null = null
  private microphone: MediaStream | null = null
  private nodes: AudioNode[] = []
  private processor: ScriptProcessorNode | null = null
  private speaker: AnalyserNode | null = null
  private readonly playing = new Set<AudioBufferSourceNode>()
  private playUntil = 0
  private attempt = 0
  private openedAt = 0
  private pause: ReturnType<typeof setTimeout> | undefined
  private stopping: Promise<unknown> = Promise.resolve()

  constructor(line: LiveLine) {
    this.line = line
  }

  listen(listener: Listener): void {
    this.listener = listener
  }

  async start(): Promise<void> {
    if (this.state !== 'idle') return
    const attempt = ++this.attempt
    const current = (): boolean => attempt === this.attempt
    this.listener?.onNotice('')
    this.listener?.onWords({ type: 'ready' })
    this.change('connecting')
    try {
      // Both belong to the press of the button: a phone lets no page make a sound later on its own.
      const audio = (this.audio = new AudioContext())
      const running = audio.resume()
      // The goodbye of an earlier talk has to arrive first, or it would end this one.
      await this.stopping
      await running
      if (!current()) return
      // The microphone comes first. If it is blocked, the cloud never hears of this talk.
      const microphone = await openMicrophone()
      if (!current()) {
        microphone.getTracks().forEach((track) => track.stop())
        return
      }
      this.microphone = microphone
      // Unplugged, or the permission was taken back. When LUMI itself stops the track this stays silent.
      for (const track of microphone.getAudioTracks())
        track.onended = () => {
          if (!current()) return
          this.stop()
          this.listener?.onNotice('The microphone was disconnected, so Live has ended.')
        }
      await this.line.open()
      if (!current()) return
      this.connect(audio, microphone)
      this.openedAt = Date.now()
      this.change('open')
    } catch (error) {
      if (!current()) return
      this.stop()
      this.listener?.onNotice(
        error instanceof Error ? error.message : 'Live is not available right now.'
      )
    }
  }

  stop(): void {
    if (this.state === 'idle') return
    this.finish()
    this.stopping = this.line.close().catch(() => undefined)
  }

  mute(): void {
    this.muted = !this.muted
    this.microphone?.getAudioTracks().forEach((track) => (track.enabled = !this.muted))
  }

  /** Everything the cloud says about this talk. */
  receive(event: LiveEvent): void {
    if (event.type === 'error') {
      this.listener?.onNotice(event.message)
      return
    }
    if (this.state === 'idle') return
    if (event.type === 'closed') {
      const full = this.openedAt > 0 && Date.now() - this.openedAt > (LIVE_LIMIT - 3) * 1000
      this.finish()
      if (full)
        this.listener?.onNotice('That was 3 minutes, the longest Live talk. Press Live to go on.')
    } else if (event.type === 'interrupted') {
      this.silence()
      this.act('Listening')
      this.listener?.onWords({ type: 'interrupted' })
    } else if (event.type === 'transcript') {
      if (event.role === 'user') this.expectAnswer()
      this.listener?.onWords(event)
    } else if (event.type === 'turn-complete') {
      this.act(this.playing.size ? 'Speaking' : 'Listening')
      this.listener?.onWords({ type: 'turn-complete' })
    } else if (event.type === 'audio') this.play(event.pcm)
  }

  private change(state: TalkState): void {
    this.state = state
    this.listener?.onState(state)
  }

  private act(activity: TalkActivity): void {
    clearTimeout(this.pause)
    this.listener?.onActivity(activity)
  }

  /** You stopped talking and no voice has come back yet: LUMI is thinking. */
  private expectAnswer(): void {
    if (this.playing.size) return
    this.act('Listening')
    const wait = (): void => {
      this.pause = setTimeout(() => {
        if (this.level > 0.15) return wait()
        this.act('Thinking')
        this.pause = setTimeout(() => this.act('Listening'), 6000)
      }, 700)
    }
    wait()
  }

  private connect(audio: AudioContext, microphone: MediaStream): void {
    const input = audio.createMediaStreamSource(microphone)
    const processor = audio.createScriptProcessor(4096, 1, 1)
    const silent = audio.createGain()
    const speaker = audio.createAnalyser()
    const heard = new Float32Array(1024)
    silent.gain.value = 0
    speaker.fftSize = heard.length
    speaker.connect(audio.destination)
    processor.onaudioprocess = (event) => {
      const spoken = event.inputBuffer.getChannelData(0)
      speaker.getFloatTimeDomainData(heard)
      this.level = Math.min(1, this.playing.size ? loudness(heard) * 6 : loudness(spoken) * 10)
      this.line.send(encodeWav([new Float32Array(spoken)], audio.sampleRate).slice(44))
    }
    input.connect(processor)
    processor.connect(silent)
    silent.connect(audio.destination)
    this.processor = processor
    this.speaker = speaker
    this.nodes = [input, processor, silent, speaker]
  }

  private play(pcm: Uint8Array): void {
    const audio = this.audio
    if (!audio) return
    this.act('Speaking')
    const bytes = new Uint8Array(pcm)
    const samples = new Int16Array(bytes.buffer, bytes.byteOffset, bytes.byteLength / 2)
    if (this.playUntil > audio.currentTime + 10) this.silence()
    const buffer = audio.createBuffer(1, samples.length, 24000)
    const data = buffer.getChannelData(0)
    for (let i = 0; i < samples.length; i++) data[i] = samples[i] / 32768
    const source = audio.createBufferSource()
    source.buffer = buffer
    source.connect(this.speaker ?? audio.destination)
    source.onended = () => {
      this.playing.delete(source)
      if (!this.playing.size && this.state !== 'idle') this.act('Listening')
    }
    this.playing.add(source)
    this.playUntil = Math.max(this.playUntil, audio.currentTime + 0.04)
    source.start(this.playUntil)
    this.playUntil += buffer.duration
  }

  private silence(): void {
    for (const source of this.playing) {
      source.onended = null
      source.stop()
    }
    this.playing.clear()
    this.playUntil = 0
  }

  private finish(): void {
    this.attempt++
    clearTimeout(this.pause)
    this.silence()
    if (this.processor) this.processor.onaudioprocess = null
    this.nodes.forEach((node) => node.disconnect())
    this.microphone?.getTracks().forEach((track) => track.stop())
    void this.audio?.close().catch(() => undefined)
    this.nodes = []
    this.audio = this.microphone = this.processor = this.speaker = null
    this.level = this.openedAt = 0
    this.muted = false
    this.listener?.onWords({ type: 'closed' })
    this.change('idle')
  }
}
