// Gate native speech at phrase boundaries, not at every quiet consonant.
// Song levels drive the vertical jaw instead. All timings are in seconds.
export function createMouthMotion() {
  let quiet = 0
  let active = false
  let level = 0

  return {
    reset() {
      quiet = level = 0
      active = false
    },
    speech(value: number | undefined, dt: number, typing: boolean) {
      if (value === undefined) {
        quiet = 0
        active = typing
      } else if (value >= (active ? .065 : .14)) {
        active = true
        quiet = 0
      } else if (active) {
        quiet += dt
        if (quiet >= .115) active = false
      }
      return active
    },
    sing(value: number, dt: number) {
      const target = value > .07 ? Math.min(1, value) : 0
      // Open quickly, then taper off into the closed attachment after a rest.
      const response = target > level ? .032 : .055
      level += (target - level) * (1 - Math.exp(-dt / response))
      return level > .09 ? .23 + .77 * level : 0
    },
  }
}
