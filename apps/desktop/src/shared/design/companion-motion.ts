/**
 * Idle life for the LUMI companion portraits (Windows panel, web and phone).
 * Pure and deterministic apart from the injected random source: it only turns elapsed
 * time and a mood into a pose. Drawing stays in lumi-scene.js, and nothing here reads
 * tasks, timers or sensors.
 */
export type CompanionMood = 'idle' | 'happy' | 'thinking' | 'listening' | 'speaking' | 'alert' | 'focus' | 'sleepy'
export type CompanionPose = {
  time: number; headYaw: number; headPitch: number; headTilt: number; headOffsetY: number
  eyeGazeX: number; eyeGazeY: number; blinkProgress: number; sleepiness: number; petHead: number
  tailPhase: number; breath: number; hop: number; lean: number
  /** 1 while the companion holds an envelope, as on the Reminders page. */
  letter?: number
}
type Spring = 'headYaw' | 'headPitch' | 'headTilt' | 'headOffsetY' | 'eyeGazeX' | 'eyeGazeY' | 'petHead' | 'sleepiness' | 'lean'

const REACTION_SECONDS = 0.9
const rest = (): CompanionPose => ({
  time: 0, headYaw: 0, headPitch: 0, headTilt: 0, headOffsetY: 0, eyeGazeX: 0, eyeGazeY: 0,
  blinkProgress: 0, sleepiness: 0, petHead: 0, tailPhase: 0, breath: 0, hop: 0, lean: 0
})

/** One quiet frame, used when the system asks for reduced motion. */
export function stillPose(mood: CompanionMood): CompanionPose {
  const pose = rest()
  if (mood === 'thinking' || mood === 'listening') { pose.headYaw = 0.3; pose.headPitch = 0.2 }
  if (mood === 'alert') pose.petHead = 0.15
  if (mood === 'sleepy') pose.sleepiness = 0.8
  if (mood === 'focus') pose.headPitch = 0.22
  return pose
}

export class CompanionMotion {
  readonly pose = rest()
  mood: CompanionMood = 'idle'
  private readonly velocity: Partial<Record<Spring, number>> = {}
  private readonly random: () => number
  private nextBlink = 1.6
  private reaction = 0
  private look: { x: number; y: number } | null = null
  private carried = 0

  constructor(random: () => number = Math.random) { this.random = random }

  /** A short hop and a pleased squint, for a tap or a finished item. */
  react(): void { this.reaction = REACTION_SECONDS }
  /** Leans away from the direction it is carried in, -1..1. */
  sway(amount: number): void { this.carried = Math.max(-1, Math.min(1, amount)) }
  /** Direction of interest in -1..1, or null to look ahead again. */
  lookAt(point: { x: number; y: number } | null): void {
    this.look = point && { x: Math.max(-1, Math.min(1, point.x)), y: Math.max(-1, Math.min(1, point.y)) }
  }
  /** True while a visible reaction is playing; callers may draw at full frame rate only then. */
  get lively(): boolean { return this.reaction > 0 || Math.abs(this.carried) > 0.02 || Math.abs(this.pose.lean) > 0.02 || this.mood === 'speaking' || this.mood === 'listening' }

  private spring(key: Spring, target: number, dt: number, stiffness: number, damping: number): void {
    let velocity = this.velocity[key] ?? 0, value = this.pose[key]
    // Two half steps keep the spring stable at low frame rates.
    for (let i = 0; i < 2; i++) {
      velocity += (stiffness * (target - value) - damping * velocity) * dt / 2
      value += velocity * dt / 2
    }
    this.velocity[key] = velocity
    this.pose[key] = value
  }

  step(seconds: number): CompanionPose {
    const dt = Math.min(0.05, Math.max(0, seconds)), p = this.pose, mood = this.mood
    p.time += dt
    const t = p.time, asleep = mood === 'sleepy'
    let yaw = Math.sin(t * 0.72) * 0.13, pitch = 0, tilt = Math.sin(t * 0.41) * 0.02, offset = 0
    if (mood === 'thinking') { yaw = 0.3 + Math.sin(t * 0.9) * 0.05; pitch = -0.2; tilt = 0.05 }
    if (mood === 'listening') { yaw = Math.sin(t * 1.1) * 0.06; pitch = 0.08; tilt = 0.07 }
    if (mood === 'speaking') { yaw = Math.sin(t * 1.6) * 0.1; pitch = Math.sin(t * 5.2) * 0.1 }
    if (mood === 'alert') { yaw = Math.sin(t * 3.4) * 0.16; pitch = -0.06 }
    if (mood === 'focus') { yaw = Math.sin(t * 0.3) * 0.05; pitch = 0.24 }
    if (asleep) { yaw = 0; pitch = 0.3; offset = 4 }
    if (this.look && !asleep) { yaw = this.look.x * 0.5; pitch = this.look.y * 0.35 }

    let hop = 0, pleased = mood === 'happy' ? 0.12 : 0
    if (this.reaction > 0) {
      this.reaction = Math.max(0, this.reaction - dt)
      const progress = 1 - this.reaction / REACTION_SECONDS
      // Two decreasing hops, always landing on the ground line.
      hop = Math.abs(Math.sin(progress * Math.PI * 2)) * 13 * (1 - progress)
      pleased = 0.95 * (1 - progress * progress)
    }
    p.hop = hop
    this.carried *= Math.max(0, 1 - dt * 7)
    this.spring('lean', this.carried, dt, 120, 13)
    this.spring('headYaw', yaw, dt, 62, 12.5)
    this.spring('headPitch', pitch, dt, 62, 12.5)
    this.spring('headTilt', tilt, dt, 60, 12)
    this.spring('headOffsetY', offset, dt, 50, 12)
    this.spring('eyeGazeX', (this.look && !asleep ? this.look.x : yaw) * 0.85, dt, 150, 20)
    this.spring('eyeGazeY', (this.look && !asleep ? this.look.y : pitch) * 0.8, dt, 150, 20)
    this.spring('petHead', pleased, dt, 90, 17)
    this.spring('sleepiness', asleep ? 0.85 : 0, dt, 22, 9)
    p.tailPhase += dt * (mood === 'happy' || this.reaction > 0 ? 4.6 : asleep ? 0.7 : 2.1)
    p.breath = Math.sin(t * (asleep ? 1.15 : 1.85))

    if (asleep) p.blinkProgress = 0
    else if (t >= this.nextBlink) {
      const elapsed = t - this.nextBlink
      if (elapsed < 0.08) p.blinkProgress = elapsed / 0.08
      else if (elapsed < 0.18) p.blinkProgress = 1 - (elapsed - 0.08) / 0.1
      else {
        p.blinkProgress = 0
        // A quick double blink now and then reads as alive rather than mechanical.
        this.nextBlink = t + (this.random() < 0.18 ? 0.16 : 2.4 + this.random() * 2.8)
      }
    }
    return p
  }
}
