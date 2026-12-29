import { useEffect, useRef, useState } from 'react'
import {
  LIVE_LIMIT,
  LiveTalk,
  type TalkActivity,
  type TalkState,
  type TalkWords
} from '../../shared/live-talk'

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
  const [talk] = useState(
    () =>
      new LiveTalk({
        open: () => window.api.liveStart(true),
        send: (pcm) => window.api.liveAudio(pcm),
        close: () => window.api.liveStop()
      })
  )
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
