// The new Home for 2027: a full-screen welcome, the gold block chain with the
// member's own blocks, everything the wallet has staked, a name for the wallet
// and one round Menu button. Members get it when LIVE below is true. The link with
// ?home=2027 stays the trial link: it also shows what is not open to members yet.
import { Component, useCallback, useEffect, useRef, useState } from "react";
import { Contract } from "ethers";
import { ADDRESSES, POOL_ABI, STORAGE_ABI } from "./contracts.js";
import { readStakes } from "./homeStakes.js";

const TRIAL = (() => {
  try { return new URLSearchParams(window.location.search).get("home") === "2027"; } catch (e) { return false; }
})();
// true opens the new Home, Menu, coin list and free chat to every member.
const LIVE = true;
export const trialLink = () => TRIAL;
export const newHomeOn = () => LIVE || TRIAL;

const keep = {
  get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
  set(k, v) { try { if (v) localStorage.setItem(k, v); else localStorage.removeItem(k); } catch (e) {} },
};
const num = (v, d = 2) => Number(v).toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });
const day = (s) => new Date(s * 1000).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
const TONE = { lp540: "var(--purple)", lp365: "var(--green)", lp180: "var(--blue)", old: "var(--txt2)", term: "var(--gold2)", flexi: "var(--txt2)" };
const TAG = { 540: "#B48BFF", 365: "#46E29A", 180: "#45B8FF" };
// Locks that have a block of their own in the chain.
const blocksOf = (stakes) => (stakes ? stakes.rows : []).filter((r) => /^lp\d/.test(r.key)).map((r) => r.days);

/* ---------- reads ---------- */

// undefined = still reading, null = no wallet.
export function useStakes(wallet, getReadProvider, tick) {
  const [got, setGot] = useState(undefined);
  useEffect(() => {
    if (!newHomeOn() || !wallet) return;
    let off = false, timer = 0;
    const load = async () => {
      if (!document.hidden) {
        try {
          const s = await readStakes(getReadProvider(), wallet);
          if (off) return;
          setGot(s);
          timer = setTimeout(load, 60000);
          return;
        } catch (e) {}
      }
      if (!off) timer = setTimeout(load, 5000);
    };
    load();
    return () => { off = true; clearTimeout(timer); };
  }, [wallet, tick]);
  if (!wallet) return null;
  return got && got.wallet === wallet ? got : undefined;
}

// A name for this wallet, kept on this phone only.
export function useWalletName(wallet) {
  const key = wallet ? "osg:wname:" + wallet.toLowerCase() : "";
  const [, again] = useState(0);
  const save = useCallback((v) => { keep.set(key, String(v).replace(/\s+/g, " ").trim().slice(0, 20)); again((n) => n + 1); }, [key]);
  return [newHomeOn() && key ? keep.get(key) || "" : "", save];
}

let lastChain = null;   // so the figures are there at once on coming back to Home
let lastDay = null;
function useChain(getReadProvider) {
  const [s, setS] = useState(lastChain);
  if (s) lastChain = s;
  // Claimed in the last 24 hours: one figure for everyone, worked out on the server and cached there.
  const [day, setDay] = useState(lastDay);
  useEffect(() => {
    let off = false;
    const load = async () => {
      if (document.hidden) return;
      try {
        const r = await fetch("/api/supply?q=claimed24h");
        const v = r.ok ? Number(await r.text()) : NaN;
        if (!off && v >= 0) { lastDay = v; setDay(v); }
      } catch (e) {}
    };
    load();
    const t = setInterval(load, 300000);
    return () => { off = true; clearInterval(t); };
  }, []);
  useEffect(() => {
    let off = false;
    const load = async () => {
      if (document.hidden) return;
      try {
        const p = getReadProvider();
        const [st, base, block] = await Promise.all([
          new Contract(ADDRESSES.rewardStorage, STORAGE_ABI, p).getStats(),
          new Contract(ADDRESSES.pool, POOL_ABI, p).getDailyBase(),
          p.getBlockNumber(),
        ]);
        if (!off) setS({ rewarded: Number(st.rewarded) / 1e18, claimed: Number(st.claimed) / 1e18, pending: Number(st.pendingTotal) / 1e18, daily: Number(base) / 1e18, block: Number(block), at: Date.now() });
      } catch (e) {}
    };
    load();
    const a = setInterval(load, 30000);
    // A Polygon block about every two seconds, between two reads.
    const b = setInterval(() => setS((v) => v && Object.assign({}, v, { block: v.block + 1 })), 2000);
    return () => { off = true; clearInterval(a); clearInterval(b); };
  }, []);
  return s && day !== null ? Object.assign({}, s, { day }) : s;
}

/* ---------- firework sound ---------- */

// Browsers allow sound only after a touch, so this starts on the first tap.
// Every bang is made here from noise; no sound file is loaded.
function makeSound() {
  let ctx = null, noise = null;
  return {
    start() {
      try {
        if (!ctx) {
          ctx = new (window.AudioContext || window.webkitAudioContext)();
          noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
          const d = noise.getChannelData(0);
          for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
        }
        if (ctx.state === "suspended") ctx.resume().catch(() => {});
      } catch (e) { ctx = null; }
    },
    bang(big) {
      if (!ctx || ctx.state !== "running") return;
      const t = ctx.currentTime, play = (type, from, to, loud, at, len) => {
        const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
        src.buffer = noise;
        f.type = type;
        f.frequency.setValueAtTime(from, at);
        f.frequency.exponentialRampToValueAtTime(to, at + len);
        g.gain.setValueAtTime(loud, at);
        g.gain.exponentialRampToValueAtTime(0.0001, at + len);
        src.connect(f).connect(g).connect(ctx.destination);
        src.start(at, Math.random());
        src.stop(at + len);
      };
      play("lowpass", 900, 60, Math.min(0.5, 0.26 * big), t, 0.9);
      for (let i = 0; i < 9; i++) play("highpass", 3200, 5200, 0.05, t + 0.25 + Math.random() * 0.75, 0.035);
    },
    stop() { try { if (ctx) ctx.close().catch(() => {}); } catch (e) {} ctx = null; },
  };
}

/* ---------- 3D ---------- */

// Draws one scene into a box. onReady after the first picture, onFail when
// this phone cannot draw it or draws it far too slowly.
function Scene({ kind, mine, label, onReady, onFail, onTag, onPick, onTap, onBoom }) {
  const box = useRef(null);
  const live = useRef({});
  live.current = { mine, onReady, onFail, onTag, onPick, onTap, onBoom };
  const api = useRef(null);
  useEffect(() => { if (api.current) api.current.setMine(mine || []); }, [String(mine)]);
  useEffect(() => {
    const el = box.current;
    let X = null, raf = 0, dead = false, seen = true, io = null;
    const fail = () => {
      if (dead) return;
      stop();
      if (live.current.onFail) live.current.onFail();
    };
    const stop = () => {
      dead = true;
      cancelAnimationFrame(raf);
      if (io) io.disconnect();
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", cancel);
      api.current = null;
      try { if (X) X.dispose(); } catch (e) {}
      X = null;
      el.replaceChildren();
    };
    // A finger turns the scene; a short tap picks a block.
    const aim = { x: 0, y: 0 }, view = { x: 0, y: 0 };
    let down = null;
    const press = (e) => { down = { x: e.clientX, y: e.clientY, a: aim.x, b: aim.y, far: 0, at: Date.now() }; };
    const move = (e) => {
      if (!down) return;
      down.far = Math.max(down.far, Math.hypot(e.clientX - down.x, e.clientY - down.y));
      if (kind !== "forge") return;
      aim.x = Math.max(-2.2, Math.min(2.2, down.a - (e.clientX - down.x) / 110));
      aim.y = Math.max(-1, Math.min(1.6, down.b - (e.clientY - down.y) / 160));
    };
    const up = (e) => {
      if (down && down.far < 12 && X) {
        const r = el.getBoundingClientRect();
        const x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
        if (kind === "year") {
          if (Date.now() - down.at < 350) { X.burst(x, y); if (live.current.onTap) live.current.onTap(); }
        } else if (live.current.onPick) {
          const d = X.pick(x, y);
          if (d) live.current.onPick(d);
        }
      }
      down = null;
    };
    const cancel = () => { down = null; };

    import("./home3d.js").then((m) => {
      if (dead) return;
      const w = el.clientWidth, h = el.clientHeight;
      let dpr = Math.min(window.devicePixelRatio || 1, 2);
      const cv = document.createElement("canvas");
      cv.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block";
      cv.addEventListener("webglcontextlost", (e) => { e.preventDefault(); fail(); });
      el.replaceChildren(cv);
      X = m.create(kind, cv, w, h, dpr, live.current.mine || []);
      api.current = X;
      const still = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      let t0 = 0, mark = 0, n = 0, slow = 0, first = true;
      const frame = (ts) => {
        if (dead) return;
        raf = requestAnimationFrame(frame);
        if (!seen || document.hidden) { mark = 0; return; }
        if (!t0) t0 = ts;
        if (!mark) { mark = ts; n = 0; }
        view.x += (aim.x - view.x) * 0.1;
        view.y += (aim.y - view.y) * 0.1;
        const t = still ? 6.95 : 4 + (ts - t0) / 1000;
        try {
          X.render(t, view);
          if (live.current.onTag) live.current.onTag(X, t);
          if (live.current.onBoom) X.takeBooms().forEach(live.current.onBoom);
        } catch (e) { fail(); return; }
        if (first) { first = false; mark = 0; if (live.current.onReady) live.current.onReady(); return; }
        n++;
        if (ts - mark > 1500) {
          const fps = (n * 1000) / (ts - mark);
          mark = 0;
          if (fps >= 26) { slow = 0; return; }
          if (++slow < 2) return;
          if (dpr > 1) { slow = 0; dpr = Math.max(1, dpr - 0.5); X.setDpr(dpr); }
          else if (kind === "forge" && fps < 9 && slow > 3) fail(); // the welcome is over in seconds, so it is never swapped
        }
      };
      raf = requestAnimationFrame(frame);
      if (typeof IntersectionObserver !== "undefined") {
        io = new IntersectionObserver((e) => { seen = e[e.length - 1].isIntersecting; });
        io.observe(el);
      }
      el.addEventListener("pointerdown", press);
      window.addEventListener("pointermove", move);
      window.addEventListener("pointerup", up);
      window.addEventListener("pointercancel", cancel);
    }).catch(fail);
    return () => { el.removeEventListener("pointerdown", press); if (!dead) stop(); };
  }, [kind]);
  return <div ref={box} role="img" aria-label={label} style={{ position: "absolute", inset: 0, touchAction: "pan-y" }} />;
}

/* ---------- the chain at the top of Home ---------- */

const EMISSION = 22540000;   // OSG set aside for rewards, as in EmissionHero

// plain: today's hero, shown when this phone cannot draw the 3D one.
export function ChainHero({ stakes, getReadProvider, paused, plain }) {
  const chain = useChain(getReadProvider);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const tag = useRef(null);
  const mine = blocksOf(stakes);
  const onTag = (X, t) => {
    const el = tag.current;
    if (!el) return;
    const d = mine.length ? mine[Math.floor(t / 4) % mine.length] : 0;
    const at = d ? X.tag(d) : null;
    if (!at || at.x < 0.14 || at.x > 0.86) { el.style.opacity = 0; return; }
    if (el.dataset.d !== String(d)) { el.dataset.d = d; el.textContent = "Your " + d + " days"; el.style.background = TAG[d]; el.style.setProperty("--k", TAG[d]); }
    const box = el.parentElement;
    el.style.opacity = 1;
    el.style.transform = "translate(" + at.x * box.clientWidth + "px," + Math.max(122, at.y * box.clientHeight - 6) + "px) translate(-50%,-100%)";
  };
  const onPick = (d) => {
    const row = document.getElementById("stake-lp" + d);
    if (!row) return;
    row.scrollIntoView({ block: "center", behavior: "smooth" });
    row.classList.remove("nh-hot");
    void row.offsetWidth;
    row.classList.add("nh-hot");
  };
  if (failed) return plain;
  return (
    <section className="nh-hero" aria-label="OSG earned by the community">
      {paused ? null : <Scene kind="forge" mine={mine} label="Gold blocks joining a chain, with your own locks on their blocks" onReady={() => setReady(true)} onFail={() => setFailed(true)} onTag={onTag} onPick={onPick} />}
      {ready || paused ? null : <span className="nh-wait"><span className="spin" /></span>}
      <span className="nh-tag" ref={tag} aria-hidden="true" />
      <div className="nh-htop">
        <div><span>Earned by the community</span><span className="mono">{chain ? "Block " + num(chain.block, 0) : ""}</span></div>
        <b>{chain ? num(chain.rewarded) : "—"}<i>OSG</i></b>
        {chain ? <div><span><u>{num(chain.claimed, 0)}</u> claimed</span><span><u>{num(chain.pending, 0)}</u> still unclaimed</span></div> : null}
      </div>
      {chain && chain.day !== undefined ? <div className="nh-hday mono"><span>Last 24 hours</span><span><u>{num(chain.day, 0)}</u>{" of " + num(chain.daily, 0) + " claimed"}</span></div> : null}
      <div className="nh-hbot mono">
        {chain ? <><span>{num((chain.rewarded / EMISSION) * 100) + "% of " + num(EMISSION, 0)}</span><span>{num(chain.daily, 0) + " OSG a day"}</span><i><b style={{ width: Math.max(1, (chain.rewarded / EMISSION) * 100) + "%" }} /></i></> : null}
      </div>
    </section>
  );
}

/* ---------- Your OSG ---------- */

function Ring({ tone, part, text }) {
  const len = 2 * Math.PI * 19;
  return (
    <span className="nh-ring mono">
      <svg width="46" height="46" viewBox="0 0 46 46" aria-hidden="true">
        <circle cx="23" cy="23" r="19" fill="none" stroke="var(--line2)" strokeWidth="4" />
        <circle cx="23" cy="23" r="19" fill="none" stroke={tone} strokeWidth="4" strokeLinecap="round" strokeDasharray={Math.max(0.02, Math.min(1, part)) * len + " " + len} />
      </svg>
      {text}
    </span>
  );
}

function rowNote(r, now) {
  if (r.key === "flexi") return "No lock";
  if (r.key === "old") return r.count > 1 ? r.count + " stakes" : "Since " + day(r.start);
  if (r.unlock <= now) return r.key === "term" ? "180 days done" : "Lock over";
  // A Term stake opens after 180 days and once its reward limit is reached.
  if (r.key === "term") return "Earliest " + day(r.unlock);
  return (r.count > 1 ? r.count + " stakes, next " : "Unlocks ") + day(r.unlock);
}

// When each stake was made, in this phone's time, the newest first.
const FEW = 3;
const when = (s) => day(s) + ", " + new Date(s * 1000).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
function StakeDates({ list }) {
  const [all, setAll] = useState(false);
  if (!list.length) return null;
  return (
    <div className="nh-when" id="stake-dates">
      <small>{list.length > 1 ? "Your stakes, newest first" : "Your stake"}</small>
      {(all ? list : list.slice(0, FEW)).map((x, i) => (
        <div key={x.key + x.start + "-" + i}>
          <i style={{ background: TONE[x.key] }} />
          <span><b>{num(x.amount) + " " + x.unit}</b><em>{x.name}</em></span>
          <time className="mono">{x.start > 0 ? when(x.start) : "—"}</time>
        </div>
      ))}
      {list.length > FEW ? <button onClick={() => setAll(!all)}>{all ? "Show less" : "See all " + list.length + " stakes"}</button> : null}
    </div>
  );
}

export function YourOsg({ wallet, stakes, osg, pol, polUsd, name, onName, onOpen, secured, onCollect, collecting, price }) {
  const [edit, setEdit] = useState(false);
  const [text, setText] = useState("");
  const now = Date.now() / 1000;
  const px = polUsd > 0 && stakes ? polUsd : 0;
  const usd = (r) => r.amount * (r.unit === "LP" ? stakes.lpPol : stakes.osgPol) * px;
  const rows = stakes ? stakes.rows : [];
  const total = rows.reduce((t, r) => t + usd(r), 0);
  // Exactly what the Collect button takes: LP and Term rewards, and what is already secured.
  const d = stakes ? stakes.due : { lp365: 0, tiers: 0, term: 0 };
  const due = stakes ? d.lp365 + d.tiers + d.term + secured : 0;
  const parts = [["LP", d.lp365 + d.tiers], ["Term", d.term], ["Secured earlier", secured]].filter((x) => x[1] >= 0.01);
  const asks = (d.lp365 > 0) + (d.tiers > 0) + (d.term > 0) + 1;
  const dollars = (v) => <small className="mono">{v > 0 ? "≈ $" + num(v) : "≈ $ —"}</small>;
  const plain = (v) => Number(String(v).replace(/,/g, "")) || 0;
  const worth = { osg: dollars(px ? plain(osg) * stakes.osgPol * px : 0), pol: dollars(plain(pol) * polUsd) };
  const save = (e) => { e.preventDefault(); onName(text); setEdit(false); };
  return (
    <section className="nh-mine" id="your-osg">
      <div className="nh-hd">
        <h2>{name || "Your OSG"}</h2>
        <button className="nh-pen" aria-label={name ? "Change name" : "Name this wallet"} onClick={() => { setText(name); setEdit(!edit); }}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 20l1-4.5L16.5 4a2.1 2.1 0 013 3L8 18.8 4 20zM14.5 6l3.5 3.5" /></svg>
        </button>
        {total > 0 ? <span className="mono">{"Staked ≈ $" + num(total)}</span> : null}
      </div>
      {edit ? (
        <form className="nh-name" onSubmit={save}>
          <input value={text} onChange={(e) => setText(e.target.value)} maxLength={20} placeholder="My main wallet" aria-label="Wallet name" autoFocus autoComplete="off" />
          <button type="submit">Save</button>
          <small>Only you see this name. It stays on this phone.</small>
        </form>
      ) : null}
      {stakes ? <StakeDates list={stakes.list} /> : null}
      {price}
      <div className="nh-two">
        <div><small>OSG in wallet</small><b className="mono">{osg}</b>{worth.osg}</div>
        <div><small>POL in wallet</small><b className="mono">{pol}</b>{worth.pol}</div>
      </div>
      {!stakes ? <p className="nh-note">Reading your stakes…</p> : null}
      {rows.length > 1 && total > 0 ? (
        <div className="nh-bar" aria-hidden="true">{rows.map((r) => <i key={r.key} style={{ flex: Math.max(usd(r) / total, 0.03), background: TONE[r.key] }} />)}</div>
      ) : null}
      {due >= 0.01 ? (
        <div className="nh-get">
          <span>
            <small>Total ready to collect</small><b>{num(due)} OSG</b>
            {parts.length > 1 ? <small>{parts.map((x) => x[0] + " " + num(x[1])).join(" + ")}</small> : null}
            <small>{asks + (asks > 1 ? " approvals" : " approval") + (due > 500 ? ", up to 500 OSG at a time" : "")}</small>
          </span>
          <button onClick={onCollect} disabled={collecting}>{collecting ? <span className="spin" /> : "Collect"}</button>
        </div>
      ) : null}
      {rows.map((r) => (
        <button key={r.key} id={"stake-" + r.key} className="nh-row" style={{ "--k": TONE[r.key] }} onClick={() => { onOpen(r.tab); window.scrollTo(0, 0); }}>
          <Ring tone={TONE[r.key]} text={r.days || "OSG"} part={r.unlock > r.start ? (now - r.start) / (r.unlock - r.start) : 1} />
          <span className="nh-mid"><b>{num(r.amount) + " " + r.unit}</b><small>{r.name}</small><small>{rowNote(r, now)}</small></span>
          <span className="nh-end">
            {r.pending >= 0.01 ? <b className="mono">{"+" + num(r.pending) + " OSG"}</b> : null}
            <small className="mono">{px > 0 ? "≈ $" + num(usd(r)) : "≈ $ —"}</small>
          </span>
        </button>
      ))}
      {stakes && !rows.length ? (
        <>
          <p className="nh-note">Nothing staked yet. Your first LP stake adds your own block to the chain above.</p>
          <button className="nh-ghost" onClick={() => { onOpen("mining"); window.scrollTo(0, 0); }}>See the locks</button>
        </>
      ) : null}
    </section>
  );
}

/* ---------- the welcome ---------- */

const SEEN = "osg:wel27:trial", COUNT = "osg:wel27", MENU = "osg:menu:seen";
// 1 January 2027 in India, and the end of 7 January for those who were away.
const DAY1 = Date.UTC(2026, 11, 31, 18, 30), DAY2 = DAY1 + 864e5, LAST = DAY1 + 7 * 864e5;
// Making LP, or taking it out, is under way on this phone.
function jobOpen() {
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (/^osg:makelp:0x/.test(k) && Number(JSON.parse(localStorage.getItem(k)).step) < 6) return true;
    }
  } catch (e) {}
  return false;
}
// Which welcome page this opening shows; 0 = none. On 1 January the first
// three openings show pages 1, 2 and 3. Until 7 January a phone that has not
// seen it gets page 1, once. The trial link always shows the next page.
export function welcomeStep(t = Date.now()) {
  if (TRIAL) return (Number(keep.get(SEEN)) % 3) + 1;
  const n = Number(keep.get(COUNT)) || 0;
  if (!newHomeOn() || t < DAY1 || t >= LAST || jobOpen()) return 0;
  return t < DAY2 ? (n < 3 ? n + 1 : 0) : n ? 0 : 1;
}
// The Menu opens by itself on a phone's first two openings, so members find it.
export function menuNews() {
  const n = Number(keep.get(MENU)) || 0;
  if (n < 2) keep.set(MENU, String(n + 1));
  return n < 2;
}
const HOLD = 5000;

// Nothing here may ever stop the app from opening.
class Quiet extends Component {
  constructor(props) { super(props); this.state = { failed: false }; }
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch() { this.props.onDone(0); }
  render() { return this.state.failed ? null : this.props.children; }
}

// The account this browser already shared with the app, asked without any
// wallet window. null = none; undefined = not known yet.
function useQuietAccount(wallet) {
  const [who, setWho] = useState(wallet || undefined);
  useEffect(() => {
    if (wallet) { setWho(wallet); return; }
    let off = false;
    const set = (a) => { if (!off) setWho((v) => v || a || null); };
    const id = setTimeout(() => set(null), 2500);
    try {
      const e = window.ethereum;
      if (e && e.request) Promise.resolve(e.request({ method: "eth_accounts" })).then((a) => set(a && a[0]), () => set(null));
      else set(null);
    } catch (e) { set(null); }
    return () => { off = true; clearTimeout(id); };
  }, [wallet]);
  return who;
}

function WelcomePage({ step, wallet, getReadProvider, onDone }) {
  const who = useQuietAccount(wallet);
  const stakes = useStakes(who, getReadProvider);
  useEffect(() => { keep.set(TRIAL ? SEEN : COUNT, String(step)); }, []);
  const [drawn, setDrawn] = useState("");
  const [late, setLate] = useState(false);
  const [held, setHeld] = useState(false);
  const [bye, setBye] = useState(false);
  const left = useRef(HOLD);
  const [sound] = useState(makeSound);
  const [tapped, setTapped] = useState(false);
  useEffect(() => () => sound.stop(), []);
  // A tap sends up a firework there, starts the sound and leaves time to see it.
  const tap = () => { setTapped(true); left.current = Math.max(left.current, 2600); };
  const fill = useRef(null);
  useEffect(() => { const id = setTimeout(() => setLate(true), 4500); return () => clearTimeout(id); }, []);

  const own = step > 1 && stakes && stakes.rows.length ? stakes : null;
  // Pages 2 and 3 wait for the member's own figures, but never long.
  const go = late || (drawn && (step === 1 || own || who === null || (stakes && !stakes.rows.length)));
  const end = () => { if (bye) return; setBye(true); setTimeout(() => onDone(step), 450); };
  useEffect(() => {
    if (!go || held || bye) return;
    let raf = 0, last = 0;
    const tick = (ts) => {
      // A slow frame counts for no more than a tenth of a second.
      if (last) left.current -= Math.min(100, ts - last);
      last = ts;
      if (fill.current) fill.current.style.width = Math.min(100, 100 - (left.current / HOLD) * 100) + "%";
      if (left.current <= 0) end(); else raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [go, held, bye]);

  const sum = (unit) => own.rows.filter((r) => r.unit === unit).reduce((t, r) => t + r.amount, 0);
  const locks = own ? own.rows.filter((r) => r.unlock > Date.now() / 1000 && r.key !== "term") : [];
  let head = "Happy New Year", body = <p>Welcome to 2027 from the OSG team.</p>;
  if (own && step === 2) {
    head = "Your 2026";
    const f = [["First stake", day(own.first)], sum("LP") > 0 ? ["LP staked now", num(sum("LP"))] : null, sum("OSG") > 0 ? ["OSG staked now", num(sum("OSG"))] : null, own.paid >= 0.01 ? ["Stake rewards collected", num(own.paid) + " OSG"] : null];
    body = <dl>{f.filter(Boolean).map((x) => <div key={x[0]}><dt>{x[0]}</dt><dd>{x[1]}</dd></div>)}</dl>;
  } else if (own && step === 3) {
    head = "On into 2027";
    const first = locks.length ? Math.min(...locks.map((r) => r.unlock)) : 0;
    body = <p>{locks.length ? (locks.length > 1 ? locks.length + " kinds of lock go" : "Your lock goes") + " with you into 2027. " + (locks.length > 1 || locks[0].count > 1 ? "The first stake" : "It") + " opens on " + day(first) + "." : "Your stake goes with you into 2027."}</p>;
  }
  return (
    <div
      className={"nh-wel" + (bye ? " bye" : "")} role="dialog" aria-modal="true" aria-label="Welcome to 2027"
      onPointerDown={() => setHeld(true)} onPointerUp={() => { setHeld(false); sound.start(); }} onPointerCancel={() => setHeld(false)} onPointerLeave={() => setHeld(false)} onContextMenu={(e) => e.preventDefault()}
    >
      {drawn === "no" ? null : <Scene kind="year" label="Sparklers writing 2027 in gold, with fireworks" onReady={() => setDrawn("yes")} onFail={() => setDrawn("no")} onTap={tap} onBoom={(big) => sound.bang(big)} />}
      {drawn === "no" || (late && !drawn) ? <div className="nh-2027" aria-hidden="true">20<br />27</div> : null}
      <div className="nh-prog">
        {[1, 2, 3].map((n) => <i key={n}><b ref={n === step ? fill : null} style={n < step ? { width: "100%" } : null} /></i>)}
        <button onPointerDown={(e) => e.stopPropagation()} onClick={end}>Skip</button>
      </div>
      <div className="nh-wtx"><h2>{head}</h2>{body}{drawn === "yes" ? <small>{tapped ? "\u00a0" : "Tap the sky for fireworks"}</small> : null}</div>
    </div>
  );
}

export function Welcome(props) {
  return <Quiet onDone={props.onDone}><WelcomePage {...props} /></Quiet>;
}

/* ---------- one round Menu button ---------- */

// hint: opens by itself once for three seconds, so members see where it is.
export function RoundMenu({ items, tab, onTab, hint, unread }) {
  const [open, setOpen] = useState(false);
  const line = useRef(null);
  // Whole for a moment on each page, then half behind the edge, clear of the
  // buttons in the cards. One tap opens it either way.
  const [tucked, setTucked] = useState(false);
  useEffect(() => {
    setTucked(false);
    if (open) return;
    const id = setTimeout(() => setTucked(true), 2500);
    return () => clearTimeout(id);
  }, [tab, open]);
  useEffect(() => {
    if (!hint) return;
    setOpen(true);
    const id = setTimeout(() => setOpen(false), 3200);
    return () => clearTimeout(id);
  }, [hint]);
  useEffect(() => {
    if (!open) return;
    const off = (e) => { if (line.current && !line.current.contains(e.target)) setOpen(false); };
    const key = (e) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("pointerdown", off);
    document.addEventListener("keydown", key);
    return () => { document.removeEventListener("pointerdown", off); document.removeEventListener("keydown", key); };
  }, [open]);
  return (
    <nav className={"nh-menu" + (open ? " open" : tucked ? " tuck" : "")} ref={line} aria-label="App menu">
      <button className="nh-mb" aria-expanded={open} tabIndex={open ? -1 : 0} onClick={() => setOpen(true)}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h10" /></svg><span>Menu</span>{unread ? <em aria-label={unread + " new"}>{unread}</em> : null}
      </button>
      <div className="nh-mi" aria-hidden={!open}>
        {items.map(([id, icon, label]) => (
          <button key={id} tabIndex={open ? 0 : -1} className={tab === id ? "on" : ""} aria-current={tab === id ? "page" : undefined} onClick={() => { setOpen(false); onTab(id); }}>
            {icon}<span>{label}</span>{id === "messenger" && unread ? <em>{unread}</em> : null}
          </button>
        ))}
      </div>
    </nav>
  );
}

export const NEW_HOME_CSS = `
.topbar{padding-top:9px!important;padding-bottom:9px!important}.topbar .brand{flex-direction:row!important;align-items:center!important;gap:10px!important}.topbar .brand{display:grid!important;grid-template-columns:auto 1fr;column-gap:10px!important;row-gap:0!important}.topbar .brand>img{grid-row:1/3}.topbar .brand>.name{align-self:end;line-height:1.1}.topbar .brand>div:last-child{align-self:start;font-size:7px!important;letter-spacing:1.1px!important;margin-top:3px!important}
.nh-hero{position:relative;aspect-ratio:358/292;border-radius:24px;overflow:hidden;background:#0a1526;color:#F6FAFF;margin-bottom:12px;-webkit-user-select:none;user-select:none}
.nh-hero:before{content:"";position:absolute;z-index:1;inset:0;pointer-events:none;background:linear-gradient(rgba(4,6,12,.88),rgba(4,6,12,.62) 24%,transparent 44%,transparent 82%,rgba(4,6,12,.9))}
.nh-wait{position:absolute;inset:0;display:grid;place-items:center}
.nh-htop>div{display:flex;justify-content:space-between;gap:10px;white-space:nowrap}.nh-htop>div+b+div{justify-content:flex-start;gap:14px;font-size:12.5px;color:#C9D9EA}.nh-htop u{text-decoration:none;color:#F7D27A;font-weight:700}.nh-htop .mono{font-size:11.5px;font-weight:500;color:#B9CADC}
.nh-hday{position:absolute;z-index:2;left:18px;right:18px;bottom:37px;display:flex;justify-content:space-between;gap:8px;font-size:clamp(10.5px,3.05vw,12px);font-weight:600;color:#D5E3F2;pointer-events:none;white-space:nowrap;text-shadow:0 0 7px #04060c,0 1px 3px #04060c}.nh-hday u{text-decoration:none;color:#F7D27A;font-weight:700}
.nh-hbot>i{position:absolute;left:0;right:0;bottom:-6px;height:3px;border-radius:2px;background:rgba(255,255,255,.18)}.nh-hbot>i b{display:block;height:100%;border-radius:2px;background:#F7D27A}
.nh-htop{position:absolute;z-index:2;left:18px;right:18px;top:14px;pointer-events:none;font-size:13px;font-weight:600;color:#B9D9F0}
.nh-htop b{display:block;font:800 clamp(27px,8.4vw,33px)/1.15 'Bricolage Grotesque',sans-serif;letter-spacing:-.4px;color:#F6FAFF}
.nh-htop i{font:700 14px 'Hanken Grotesk',sans-serif;color:#F7D27A;margin-left:7px}
.nh-hbot{position:absolute;z-index:2;left:18px;right:18px;bottom:15px;display:flex;justify-content:space-between;gap:8px;font-size:clamp(10.5px,3.05vw,12px);font-weight:600;color:#D5E3F2;pointer-events:none;white-space:nowrap}
.nh-tag{position:absolute;z-index:2;left:0;top:0;padding:3px 10px;border-radius:12px;font-size:12px;font-weight:700;color:#07101c;white-space:nowrap;opacity:0;pointer-events:none}
.nh-tag:after{content:"";position:absolute;left:50%;bottom:-6px;margin-left:-5px;border:5px solid transparent;border-top-color:var(--k);border-bottom:0}
.nh-get{display:flex;align-items:center;gap:12px;border-radius:16px;padding:11px 12px;margin:12px 0 4px;background:linear-gradient(135deg,#F8D679,#D49428);color:#1A1207}
.nh-get span{flex:1;min-width:0}.nh-get small{display:block;font-size:13px;font-weight:600}.nh-get b{font:800 25px/1.15 'Bricolage Grotesque',sans-serif}
.nh-get button{min-height:48px!important;padding:0 20px;border:0;border-radius:14px;background:#1A1207;color:#F8D679;font:700 15px 'Hanken Grotesk',sans-serif;cursor:pointer}
.nh-calc{margin:0 0 14px;border:1px solid var(--line2);border-radius:18px;background:var(--card);padding:0 14px}.nh-calc>summary{min-height:50px;display:flex;align-items:center;justify-content:space-between;font-weight:700;font-size:14.5px;color:var(--txt);cursor:pointer;list-style:none}.nh-calc>summary::-webkit-details-marker{display:none}.nh-calc>summary:after{content:"+";font-size:22px;color:var(--gold1)}.nh-calc[open]>summary:after{content:"−"}.nh-calc[open]{padding-bottom:14px}
.nh-mine{margin-top:12px;border:1px solid var(--line2);border-radius:20px;background:var(--card);padding:14px 13px 8px}
.nh-get button:disabled{opacity:.8}.nh-get .spin{border-color:rgba(248,214,121,.3);border-top-color:#F8D679}
.nh-price{margin:2px 0 9px;padding:9px 11px 10px;border:1px solid var(--gold2);border-radius:14px;background:color-mix(in srgb,var(--gold2) 9%,var(--card))}.nh-price .top{display:flex;justify-content:space-between;gap:8px;font-size:12px;font-weight:600;color:var(--txt2)}.nh-price .top .mono{font-weight:500}.nh-price .line{display:flex;align-items:center;gap:8px;margin-top:4px}.nh-price .line>div{flex:1;min-width:0;display:flex;align-items:baseline;gap:6px;overflow:hidden;white-space:nowrap;font-family:'Bricolage Grotesque',sans-serif}.nh-price b{font-weight:800;color:var(--txt)}.nh-price i{font-style:normal;color:var(--txt3);font-size:.8em}.nh-price .line>span{flex:none;font-size:12px;font-weight:700;border-radius:9px;padding:3px 7px}
.nh-calls{display:flex;align-items:center;gap:8px;margin-top:12px;padding:10px 12px;border:1px solid var(--line2);border-radius:16px;background:var(--card)}.nh-calls>span{display:flex;align-items:center;gap:7px;flex:1;min-width:0;font-size:13.5px;color:var(--txt2);white-space:nowrap}.nh-calls svg,.nh-call svg{flex:none;width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}.nh-calls em{flex:none;font-style:normal;font-size:11.5px;font-weight:700;color:var(--gold1);border:1px solid var(--gold2);border-radius:20px;padding:3px 9px;white-space:nowrap}.toast.up{top:calc(72px + env(safe-area-inset-top));bottom:auto}.page.nh-talk{animation:none}.nh-call{width:40px;height:40px;display:grid;place-items:center;border:1px solid var(--line2);border-radius:12px;background:transparent;color:var(--txt2);cursor:pointer}
.nh-seg{display:grid;grid-template-columns:1fr 1fr;gap:4px;padding:4px;border-radius:14px;background:var(--bg);border:1px solid var(--line)}.nh-seg button{min-height:42px;border:0;border-radius:11px;background:none;color:var(--txt2);font:700 14.5px 'Hanken Grotesk',sans-serif;cursor:pointer}.nh-seg [aria-selected=true]{background:linear-gradient(135deg,#F8D679,#D49428);color:#1A1207}
.nh-hd small{font-size:12px;color:var(--txt2)}
.nh-team{display:flex;align-items:center;gap:11px;margin-top:14px;border:1px solid var(--line2);border-radius:18px;background:var(--card);padding:12px 13px}.nh-team svg{flex:none;width:36px;height:36px;padding:8px;box-sizing:border-box;border-radius:50%;background:color-mix(in srgb,var(--green) 18%,transparent);fill:none;stroke:var(--green);stroke-width:2.6;stroke-linecap:round;stroke-linejoin:round}.nh-team span{flex:1;min-width:0}.nh-team small{white-space:nowrap}.nh-team b{display:block;font-size:14.5px;color:var(--txt)}.nh-team small{font-size:12.5px;color:var(--txt2)}.nh-team button{border:0;background:none;color:var(--gold1);font:700 13px 'Hanken Grotesk',sans-serif;cursor:pointer;padding:0 2px}
.nh-list{position:absolute;z-index:71;right:-1px;top:calc(100% - 34px);width:min(286px,calc(100% + 2px));max-height:270px;overflow:auto;overscroll-behavior:contain;box-sizing:border-box;padding:5px;border:1px solid var(--gold2);border-radius:16px;background:var(--card);box-shadow:0 16px 40px rgba(0,0,0,.42);outline:0;animation:nhup .16s ease-out}@keyframes nhup{from{opacity:0;transform:translateY(-6px)}}
.nh-coin{display:flex;align-items:center;gap:10px;width:100%;min-height:48px;padding:5px 8px;border:0;border-radius:12px;background:none;color:var(--txt);text-align:left;font-family:'Hanken Grotesk',sans-serif;cursor:pointer}.nh-coin[aria-pressed=true]{background:color-mix(in srgb,var(--gold2) 16%,transparent)}.nh-coin>span:nth-child(2){flex:1;min-width:0}.nh-coin>span:last-child{text-align:right;white-space:nowrap}.nh-coin b{display:block;font-size:14px;line-height:1.2}.nh-coin .mono b{font-size:12.5px;font-weight:600}.nh-coin small{display:block;font-size:11.5px;line-height:1.25;color:var(--txt2)}
.nh-more{width:100%;min-height:42px;border:0;border-top:1px solid var(--line);background:none;color:var(--gold1);font:700 13px 'Hanken Grotesk',sans-serif;cursor:pointer}
.nh-ic{position:relative;flex:none;display:block}.nh-ic>img{display:block;border-radius:50%}.nh-ic>.ch{position:absolute;right:-3px;bottom:-3px;width:46%;height:46%;border:1.5px solid var(--card);background:var(--card)}
.nh-list .own,.nh-ic .own,.nh-pair .own{background:#0B0B10;box-shadow:inset 0 0 0 1px #6B5320}.nh-pair{display:flex}.nh-pair img{width:22px;height:22px;border-radius:50%}.nh-pair img+img{margin-left:-7px;border:1.5px solid var(--card)}
.nh-hd{display:flex;justify-content:space-between;align-items:baseline;gap:8px}.nh-hd h2{margin:0;font:800 19px 'Bricolage Grotesque',sans-serif;color:var(--txt);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.nh-hd span{font-size:13px;font-weight:700;color:var(--gold1);white-space:nowrap}
.nh-pen{display:grid;place-items:center;width:40px;height:40px;margin:-10px auto -10px -8px;border:0;background:none;color:var(--gold1);cursor:pointer}
.nh-when{margin:8px 0 10px}.nh-when>small{display:block;font-size:12px;color:var(--txt2);margin-bottom:3px}.nh-when>div{display:flex;align-items:center;gap:8px;padding:5px 0;font-size:13.5px;line-height:1.25;color:var(--txt)}.nh-when i{flex:none;width:8px;height:8px;border-radius:3px}.nh-when span{flex:1;min-width:0}.nh-when b{white-space:nowrap}.nh-when em{display:block;font-style:normal;font-size:12px;color:var(--txt2)}.nh-when time{flex:none;font-size:12px;color:var(--txt2);text-align:right}.nh-when button{border:0;background:none;padding:8px 0 4px;font:700 13px 'Hanken Grotesk',sans-serif;color:var(--gold1);cursor:pointer}
.nh-name{display:flex;flex-wrap:wrap;gap:8px;margin:9px 0}.nh-name input{flex:1;min-width:0;height:46px;border-radius:12px;border:1px solid var(--line2);background:var(--card);color:var(--txt);padding:0 12px;font:600 16px 'Hanken Grotesk',sans-serif}.nh-name button{min-height:46px;padding:0 18px;border:0;border-radius:12px;background:var(--grad);color:#1A1205;font:700 14px 'Hanken Grotesk',sans-serif;cursor:pointer}.nh-name small{width:100%;font-size:12.5px;color:var(--txt2)}
.nh-two{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:3px}.nh-two div{min-width:0;border:1px solid var(--line);border-radius:14px;background:var(--card);padding:9px 11px}.nh-two small{display:block;font-size:12px;color:var(--txt2)}.nh-two b{font-size:16px;color:var(--txt);overflow-wrap:anywhere}
.nh-bar{display:flex;gap:4px;height:7px;margin:13px 0 3px}.nh-bar i{border-radius:4px}
.nh-row{display:flex;align-items:center;gap:11px;width:100%;padding:10px 4px;border:0;border-top:1px solid var(--line);border-radius:12px;background:none;color:var(--txt);text-align:left;font-family:'Hanken Grotesk',sans-serif;cursor:pointer}.nh-bar+.nh-row,.nh-two+.nh-row{border-top:0}
.nh-row small{display:block;font-size:12px;line-height:1.35;color:var(--txt2)}.nh-row b{display:block;font-size:14.5px}.nh-mid{flex:1;min-width:0}.nh-end{text-align:right;white-space:nowrap;flex:none}.nh-end b{font-size:13px;color:var(--green)}
.nh-hot{animation:nhhot 2.6s ease-out}@keyframes nhhot{0%,55%{background:color-mix(in srgb,var(--k) 26%,transparent)}100%{background:transparent}}
.nh-ring{position:relative;flex:none;width:46px;height:46px;display:grid;place-items:center;font-size:12px;font-weight:600}.nh-ring svg{position:absolute;inset:0;transform:rotate(-90deg)}
.nh-note{font-size:13px;line-height:1.45;color:var(--txt2);margin:11px 2px}.nh-ghost{width:100%;min-height:46px;margin-bottom:6px;border-radius:14px;border:1px solid var(--gold2);background:transparent;color:var(--gold1);font:700 14px 'Hanken Grotesk',sans-serif;cursor:pointer}
.nh-wel{position:fixed;z-index:99990;inset:0;margin:0 auto;max-width:460px;overflow:hidden;background:linear-gradient(#04060c,#0a1a33 48%,#05070d 90%);color:#F6FAFF;transition:opacity .45s,transform .45s;touch-action:none;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}.nh-wel.bye{opacity:0;transform:scale(1.05)}
.nh-2027{position:absolute;inset:9% 0 auto;text-align:center;font:800 min(52vw,240px)/.84 'Bricolage Grotesque',sans-serif;background:linear-gradient(#FFE9A8,#D49428);-webkit-background-clip:text;background-clip:text;color:transparent}
.nh-prog{position:absolute;z-index:2;top:calc(12px + env(safe-area-inset-top));left:16px;right:16px;display:flex;align-items:center;gap:8px}.nh-prog i{flex:1;height:4px;border-radius:3px;background:rgba(255,255,255,.25);overflow:hidden}.nh-prog i b{display:block;height:100%;width:0;background:#F7D27A}.nh-prog button{min-height:44px;padding:0 16px;border:0;border-radius:22px;background:rgba(4,6,12,.72);color:#D5E3F2;font:600 14px 'Hanken Grotesk',sans-serif;cursor:pointer}
.nh-wtx{position:absolute;z-index:1;left:0;right:0;bottom:0;padding:70px 22px calc(26px + env(safe-area-inset-bottom));text-align:center;background:linear-gradient(transparent,rgba(5,7,13,.93) 42%);pointer-events:none}.nh-wtx h2{margin:0 0 7px;font:800 clamp(32px,10.6vw,46px)/1.02 'Bricolage Grotesque',sans-serif;letter-spacing:-.4px;color:#FFD982}.nh-wtx p{margin:0 auto;max-width:32ch;font-size:16.5px;line-height:1.45;color:#D3E0EE}.nh-wtx dl{display:flex;flex-wrap:wrap;justify-content:center;gap:9px 14px;margin:0}.nh-wtx dl div{flex:1 1 42%}.nh-wtx dt{font-size:13px;color:#B9CADC}.nh-wtx dd{margin:0;font-size:18px;font-weight:700}
.nh-wtx small{display:block;margin-top:11px;font-size:13px;font-weight:600;color:#B9CADC}
.nh-menu{position:fixed;z-index:50;right:max(12px,calc(50vw - 218px));bottom:calc(16px + env(safe-area-inset-bottom));width:64px;height:64px;box-sizing:border-box;border-radius:32px;border:2px solid #E0AC40;background:linear-gradient(135deg,#F8D679,#D49428);box-shadow:0 10px 30px rgba(0,0,0,.45);overflow:hidden;transition:width .34s cubic-bezier(.3,1.15,.5,1),transform .25s}.nh-menu.tuck{transform:translateX(50px)}.nh-menu .nh-mb{transition:opacity .15s,transform .25s}.nh-menu.tuck .nh-mb{transform:translateX(-18px)}.nh-menu.tuck .nh-mb span{display:none}.nh-menu.open{width:min(436px,calc(100vw - 24px));background:var(--card)}
.nh-mb{position:absolute;right:0;top:0;width:60px;height:60px;display:grid;justify-items:center;align-content:center;border:0;padding:0;background:none;color:#1A1207;font:700 12px/1.1 'Hanken Grotesk',sans-serif;cursor:pointer;transition:opacity .15s}.nh-menu svg{width:21px;height:21px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
.nh-mi{position:absolute;right:0;top:0;bottom:0;width:min(432px,calc(100vw - 28px));display:flex;padding:0 6px;box-sizing:border-box;opacity:0;visibility:hidden;transition:opacity .2s .08s}.open .nh-mi{opacity:1;visibility:visible}.open .nh-mb{opacity:0;visibility:hidden}
.nh-mi button{flex:1 1 0;min-width:0;display:grid;justify-items:center;align-content:center;gap:2px;margin:4px 0;padding:0;border:0;border-radius:22px;background:none;color:var(--txt2);font:600 clamp(9.5px,2.95vw,11.5px)/1.25 'Hanken Grotesk',sans-serif;cursor:pointer}.nh-menu em{position:absolute;top:5px;right:7px;min-width:17px;height:17px;box-sizing:border-box;padding:0 4px;border-radius:9px;background:#D8433A;color:#fff;font:700 11px/17px 'Hanken Grotesk',sans-serif;text-align:center}.nh-mi button{position:relative}.nh-mi em{top:1px;right:auto;left:55%}.nh-menu.tuck .nh-mb em{right:26px}
.nh-mi .on{background:linear-gradient(135deg,#F8D679,#D49428);color:#1A1207;font-weight:700}
@media(max-width:375px){.topbar{padding-left:12px!important;padding-right:12px!important}.topbar .logo-img{width:36px;height:36px}.topbar .brand{column-gap:7px!important}.topbar .top-right{gap:5px}.topbar .theme-btn{width:32px;flex-basis:32px}.topbar .wallet-pill{padding:0 7px!important;gap:5px!important}.topbar .wallet-pill .addr{font-size:10.5px}.topbar .brand>div:last-child{font-size:6.3px!important;letter-spacing:.7px!important}}
@media(max-width:345px){.nh-price .line{flex-wrap:wrap}.nh-price .line>div{flex-basis:100%}}
@media(max-width:338px){.topbar .rk-chip{display:none!important}}
@media (prefers-reduced-motion:reduce){.nh-menu,.nh-wel,.nh-hot{transition:none;animation:none}}
`;
