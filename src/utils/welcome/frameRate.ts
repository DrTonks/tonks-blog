// One clock for the welcome scene and the resident portrait. Measure real
// browser callbacks, including skipped draws, so 90/120/144 Hz panels keep pace.
export function createFrameClock() {
  let last: number | undefined
  let next = 0
  let since = 0
  let callbacks = 0
  let limited = false
  let healthy = 0

  return (now: number) => {
    if (last === undefined) since = now
    else callbacks++
    const span = now - since
    if (span >= 1500) {
      const hz = callbacks * 1000 / span
      healthy = hz > 55 ? Math.min(2, healthy + 1) : 0
      if (hz < 46) limited = true
      else if (healthy >= 2) limited = false
      callbacks = 0
      since = now
    }
    if (now < next - .25) return
    const interval = 1000 / (limited ? 30 : 60)
    // Do not replay lost frames after a stall.
    next = (next && now - next < interval ? next : now) + interval
    const dt = last === undefined ? 0 : Math.min(.1, (now - last) / 1000)
    last = now
    return dt
  }
}
