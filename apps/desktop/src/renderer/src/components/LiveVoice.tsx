import { useState } from 'react'
import type { OrbSkin } from '../../../shared/design/live-orb'
import { LIVE_LIMIT } from '../../../shared/live-talk'
import type { Live } from '../use-live'
import { ChatConsent } from './ChatConsent'
import { Icon } from './Icon'
import { LiveOrb } from './LiveOrb'

const clock = (seconds: number): string =>
  Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0')

/** The round button at the end of an empty message bar. It asks before the microphone goes to the cloud. */
export function LiveButton({
  live,
  allowed,
  hint,
  busy,
  onSetup
}: {
  live: Live
  allowed: boolean
  /** Why Live cannot start yet, in plain words. */
  hint: string
  busy: boolean
  onSetup: () => void
}): React.JSX.Element {
  const [asking, setAsking] = useState(false)
  const [help, setHelp] = useState(false)
  return (
    <>
      <button
        type="button"
        className="lv-live"
        disabled={busy}
        title="Live: talk with LUMI in real time"
        aria-label="Live"
        onClick={() => (allowed ? setAsking(true) : setHelp((shown) => !shown))}
      >
        <Icon name="live" size={20} />
      </button>
      {help && !allowed && (
        <span className="lv-note" role="status">
          {hint}
          <button type="button" onClick={onSetup}>
            Set it up
          </button>
        </span>
      )}
      {live.notice && (
        <span className="lv-note" role="alert">
          {live.notice}
        </span>
      )}
      {asking && (
        <ChatConsent
          kind="live"
          onCancel={() => setAsking(false)}
          onConfirm={() => {
            setAsking(false)
            void live.talk.start()
          }}
        />
      )}
    </>
  )
}

/** The message bar while you talk: mute, what is happening, the time, and the way out. */
export function LiveBar({ live, activity }: { live: Live; activity: string }): React.JSX.Element {
  const { muted, seconds, state } = live
  const text =
    state === 'connecting'
      ? 'Connecting…'
      : activity === 'Speaking'
        ? 'LUMI is speaking'
        : muted
          ? 'You are muted'
          : activity === 'Thinking'
            ? 'Thinking…'
            : 'Listening…'
  return (
    <>
      <button
        type="button"
        className="lv-mute"
        aria-pressed={muted}
        disabled={state === 'connecting'}
        title={muted ? 'Unmute' : 'Mute'}
        aria-label={muted ? 'Unmute' : 'Mute'}
        onClick={live.mute}
      >
        <Icon name={muted ? 'mic-off' : 'mic'} />
      </button>
      <span className="lv-state" role="status">
        {text}
      </span>
      {state === 'open' && (
        <span
          className="lv-time"
          aria-label={'Live for ' + clock(seconds) + ' of ' + clock(LIVE_LIMIT)}
        >
          {clock(seconds)}
        </span>
      )}
      <button
        type="button"
        className="lv-end"
        title="End Live"
        aria-label="End Live"
        onClick={() => live.talk.stop()}
      >
        <Icon name="close" size={18} />
      </button>
    </>
  )
}

/** The ball in the middle, your last words, and LUMI's answer to them. */
export function LiveStage({
  live,
  skin,
  activity,
  heard,
  said
}: {
  live: Live
  skin: OrbSkin
  activity: string
  heard?: string
  said?: string
}): React.JSX.Element {
  return (
    <div className="lo-stage">
      <LiveOrb
        skin={skin}
        talk={live.talk}
        thinking={activity === 'Thinking' || live.state === 'connecting'}
      />
      <div className="lo-words" aria-live="polite">
        <p className="lo-you">{heard && <span>{heard}</span>}</p>
        <p className="lo-lumi">{said && <span>{said}</span>}</p>
      </div>
    </div>
  )
}
