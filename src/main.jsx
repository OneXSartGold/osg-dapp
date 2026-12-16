import React from 'react'
import ReactDOM from 'react-dom/client'
import { JsonRpcProvider } from 'ethers'
import App from './App.jsx'
import { RPC_URLS, activateReferralV6, startOnLastKnownReferralV6 } from './contracts.js'

// Apply the saved theme before the first paint, so a light-theme user never
// sees a dark flash while the app starts. Dark is the default.
try {
  if (localStorage.getItem('osg:theme') === 'light') {
    document.documentElement.setAttribute('data-theme', 'light')
  }
} catch (e) {}

// Decide v5 or v6 for referral once, before the first screen reads it.
// The app does not start until a read node has answered: starting on v5
// while v6 is live would show old figures and send writes to the old
// contract. Rounds get longer (1.5 s, 3 s, 6 s a node). If no node has
// answered after 6 s and this browser saw v6 live on its last visit, it
// starts on v6; otherwise it keeps trying and says so on screen.
let open = true
const stillOpen = () => open
const SEEN_V6 = 'osg:refv6'

function bootMsg(text) {
  const el = document.getElementById('boot-msg')
  if (el) el.textContent = text
}

// true = v6 live, false = v6 paused (stay on v5), null = no node answered.
async function askOnce(ms) {
  for (const url of RPC_URLS) {
    try {
      const p = new JsonRpcProvider(url, 137, { staticNetwork: true })
      const r = await Promise.race([
        activateReferralV6(p, stillOpen).then((v) => ({ v })),
        new Promise((res) => setTimeout(() => res(null), ms)),
      ])
      if (r) return r.v
    } catch (e) {}
  }
  return null
}

async function pickReferral() {
  const started = Date.now()
  const waits = [1500, 3000, 6000]
  for (let round = 0; ; round++) {
    const ans = await askOnce(waits[Math.min(round, waits.length - 1)])
    if (ans !== null) {
      try {
        if (ans) localStorage.setItem(SEEN_V6, '1')
        else localStorage.removeItem(SEEN_V6)
      } catch (e) {}
      return
    }
    if (Date.now() - started >= 6000) {
      let seen = false
      try {
        seen = localStorage.getItem(SEEN_V6) === '1'
      } catch (e) {}
      if (seen && startOnLastKnownReferralV6(stillOpen)) return
      bootMsg('Network is slow. Still connecting…')
    }
    await new Promise((res) => setTimeout(res, 800))
  }
}

setTimeout(() => {
  if (open) bootMsg('Connecting to Polygon…')
}, 1200)

// Last line of defence: if the whole app fails to draw, show a plain
// message with a Reload button instead of a white page.
class RootGuard extends React.Component {
  constructor(props) {
    super(props)
    this.state = { failed: false }
  }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  componentDidCatch(err) {
    try {
      console.error('[OSG] app error', err)
    } catch (e) {}
  }
  render() {
    if (!this.state.failed) return this.props.children
    return (
      <div role="alert" style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 12, padding: 24, textAlign: 'center', fontFamily: 'Arial, Helvetica, sans-serif', background: '#08080B', color: '#F4F4F5' }}>
        <div style={{ fontSize: 26, letterSpacing: 6, color: '#E9B949', fontWeight: 800 }}>OSG</div>
        <div style={{ fontSize: 17, fontWeight: 800 }}>The app could not open</div>
        <div style={{ fontSize: 13, color: '#9A9AA8', maxWidth: 320, lineHeight: 1.55 }}>Your funds are safe: nothing was sent from your wallet. Please reload.</div>
        <button type="button" onClick={() => location.reload()} style={{ minHeight: 44, padding: '0 22px', borderRadius: 14, border: 0, background: '#E9B949', color: '#1a1407', fontWeight: 800, fontSize: 15 }}>Reload</button>
      </div>
    )
  }
}

pickReferral().finally(() => {
  open = false
  ReactDOM.createRoot(document.getElementById('root')).render(
    <React.StrictMode>
      <RootGuard>
        <App />
      </RootGuard>
    </React.StrictMode>,
  )
})
