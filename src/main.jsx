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

pickReferral().finally(() => {
  open = false
  ReactDOM.createRoot(document.getElementById('root')).render(
    <React.StrictMode>
      <App />
    </React.StrictMode>,
  )
})
