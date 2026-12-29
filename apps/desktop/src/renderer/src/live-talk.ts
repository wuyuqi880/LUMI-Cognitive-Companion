import { useEffect, useRef, useState } from 'react'
import type { LiveEvent } from '../../shared/ai-types'
import { encodeWav } from './voice-capture'

/** The main process ends every Live talk after three minutes. */
export const LIVE_LIMIT = 180
export type TalkState = 'idle' | 'connecting' | 'open'
export type TalkActivity = 'Idle' | 'Listening' | 'Thinking' | 'Speaking'
export type TalkWords =
  | Extract<LiveEvent, { type: 'transcript' }>
  | { type: 'ready' | 'closed' | 'interrupted' | 'turn-complete' }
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

/**
 * One real-time talk: your microphone goes out, LUMI's voice comes in. It belongs to the window and
 * not to a page, so it goes on while you move between Home and Chat.
 */
export class LiveTalk {
  state: TalkState = 'idle'
  /** 0 to 1. LUMI's voice while it speaks, yours otherwise. The ball reads it before every picture. */
  level = 0
  muted = false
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
  private pause = 0
  private stopping: Promise<unknown> = Promise.resolve()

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
      // The goodbye of an earlier talk has to arrive first, or it would end this one.
      await this.stopping
      if (!current()) return
      const audio = (this.audio = new AudioContext())
      await audio.resume()
      await window.api.liveStart(true)
      if (!current()) return
      const microphone = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true
        },
        video: false
      })
      if (!current()) {
        microphone.getTracks().forEach((track) => track.stop())
        return
      }
      this.microphone = microphone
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
    this.stopping = window.api.liveStop().catch(() => undefined)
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
    window.clearTimeout(this.pause)
    this.listener?.onActivity(activity)
  }

  /** You stopped talking and no voice has come back yet: LUMI is thinking. */
  private expectAnswer(): void {
    if (this.playing.size) return
    this.act('Listening')
    const wait = (): void => {
      this.pause = window.setTimeout(() => {
        if (this.level > 0.15) return wait()
        this.act('Thinking')
        this.pause = window.setTimeout(() => this.act('Listening'), 6000)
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
      window.api.liveAudio(encodeWav([new Float32Array(spoken)], audio.sampleRate).slice(44))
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
    window.clearTimeout(this.pause)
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

export type Live = {
  talk: LiveTalk
  state: TalkState
  seconds: number
  muted: boolean
  notice: string
  mute: () => void
}

/** The one Live talk of this window. It ends by itself when it is no longer allowed. */
export function useLive(options: {
  /** Smart Mode is on and there is a cloud key. */
  allowed: boolean
  onWords: (event: TalkWords) => void
  onActivity: (activity: TalkActivity) => void
  onChange: (active: boolean) => void
}): Live {
  const { allowed } = options
  const [talk] = useState(() => new LiveTalk())
  const [state, setState] = useState<TalkState>('idle')
  const [seconds, setSeconds] = useState(0)
  const [muted, setMuted] = useState(false)
  const [notice, setNotice] = useState('')
  const latest = useRef(options)
  useEffect(() => {
    latest.current = options
  })
  useEffect(() => {
    talk.listen({
      onState: (next) => {
        setState(next)
        if (next === 'connecting') latest.current.onChange(true)
        if (next === 'idle') {
          setSeconds(0)
          setMuted(false)
          latest.current.onChange(false)
        }
      },
      onActivity: (activity) => latest.current.onActivity(activity),
      onWords: (event) => latest.current.onWords(event),
      onNotice: setNotice
    })
    const off = window.api.onLiveEvent((event) => talk.receive(event))
    return () => {
      off()
      talk.stop()
    }
  }, [talk])
  useEffect(() => {
    if (!allowed) talk.stop()
  }, [allowed, talk])
  useEffect(() => {
    if (state !== 'open') return
    const from = Date.now()
    const clock = window.setInterval(
      () => setSeconds(Math.min(LIVE_LIMIT, Math.floor((Date.now() - from) / 1000))),
      250
    )
    return () => window.clearInterval(clock)
  }, [state])
  useEffect(() => {
    if (!notice) return
    const timer = window.setTimeout(() => setNotice(''), 12_000)
    return () => window.clearTimeout(timer)
  }, [notice])
  const mute = (): void => {
    talk.mute()
    setMuted(talk.muted)
  }
  return { talk, state, seconds, muted, notice, mute }
}
