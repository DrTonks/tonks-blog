export type HeadGesture = 'curious' | 'warm' | 'listen' | 'beat'

// Degrees added in local space after Spine has mixed the authored poses.
// One clock, independent of the arm relay, lip attachment and gaze track.
const gestures = {
  curious: { angle: 2, delay: .16, rise: .55, hold: .26, fall: .70 },
  warm: { angle: 1.2, delay: .10, rise: .52, hold: .25, fall: .65 },
  listen: { angle: 1.5, delay: .12, rise: .48, hold: .26, fall: .60 },
  beat: { angle: .65, delay: 0, rise: .36, hold: .06, fall: .50 },
}

export function createHeadMotion() {
  let active: HeadGesture | undefined
  let age = 0, side = 1, angle = 0, start = 0
  const ease = (t: number) => t * t * (3 - 2 * t)
  return {
    cue(kind: HeadGesture, direction: number) {
      active = kind
      side = direction < 0 ? -1 : 1
      age = 0
      start = angle
    },
    release() {
      active = undefined
    },
    step(dt: number, base: number) {
      const g = active && gestures[active]
      if (!g) {
        angle *= Math.exp(-dt / .22)
        if (Math.abs(angle) < .01) angle = 0
      } else {
        age += dt
        const t = Math.max(0, age - g.delay)
        if (t < g.rise) angle = start + (side * g.angle - start) * ease(t / g.rise)
        else {
          const out = Math.max(0, (t - g.rise - g.hold) / g.fall)
          angle = side * g.angle * (1 - ease(Math.min(1, out)))
          if (out >= 1) active = undefined
        }
      }
      // Fade the overlay out on either side of an authored lean. A head-only
      // rotation looks disconnected when the shoulders are already moving.
      return angle * (1 - ease(Math.min(1, Math.abs(base) / 4)))
    },
  }
}
