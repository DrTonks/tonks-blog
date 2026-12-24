// Both sites use this read-only bridge when local storage and the shared
// notice cookie did not settle the question. No consent travels through it.
function peerOrigin(homeDevPort: string) {
  const { origin, hostname, port } = window.location
  if (origin === 'https://tonks.top') return 'https://blog.tonks.top'
  if (origin === 'https://blog.tonks.top') return 'https://tonks.top'
  if (hostname !== 'localhost' && hostname !== '127.0.0.1') return ''
  if (port === '4401' || port === '5173') return 'http://' + hostname + ':4321'
  if (port !== '4321') return ''
  return 'http://' + hostname + (homeDevPort === '4401' ? ':4401' : ':5173')
}

export async function seenOnPeer(version: string, homeDevPort = '5173'): Promise<boolean> {
  const origin = peerOrigin(homeDevPort)
  if (!origin || !document.body || window.top !== window) return false
  return new Promise(resolve => {
    const frame = document.createElement('iframe')
    frame.hidden = true
    frame.tabIndex = -1
    frame.referrerPolicy = 'no-referrer'
    frame.title = '公告状态'
    frame.src = origin + '/notice-bridge.html'
    function finish(seen: boolean) {
      clearTimeout(timer)
      window.removeEventListener('message', receive)
      frame.remove()
      resolve(seen)
    }
    function receive(event: MessageEvent) {
      if (event.origin !== origin || !frame.contentWindow || event.source !== frame.contentWindow) return
      if (event.data?.type === 'tonks:notice:seen' && typeof event.data.seen === 'boolean') {
        finish(event.data.seen)
      }
    }
    const timer = window.setTimeout(() => finish(false), 1400)
    window.addEventListener('message', receive)
    frame.onload = () => frame.contentWindow?.postMessage({ type: 'tonks:notice:check', version }, origin)
    frame.onerror = () => finish(false)
    try { document.body.appendChild(frame) } catch { finish(false) }
  })
}
