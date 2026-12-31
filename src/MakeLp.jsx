import { useState, useEffect, useRef } from "react";
import { formatUnits, parseUnits } from "ethers";
import {
  STAKE_OSG, STAKE_MIN, POLYGON_ID, readBsc, loadJob, saveJob, clearJob, getQuote, checkQuote, reserves, plan, 
  stepApproveUsdt, stepBridge, bridgeStatus, stepSwap, stepApproveOsg, stepAdd, signerOn, Stop, MAX_IMPACT, readMine, stepReady,
  SRC, srcOf, readSource, coinPrice, srcFee, stepAllowFirst, stepFirst,
} from "./makeLpSteps.js";
import { trialLink } from "./NewHome.jsx";
import {
  readLp, outPlan, checkStake, stepAllowLp, stepRemove, stepAllowSell, stepSell, stepSendBack, stepStake,
  MAX_SELL_IMPACT, sellPlan, mostOsg, readOsg, stepAllowOsg, stepSellHalf, stepPair,
} from "./lpOutSteps.js";

/* ══════════════════════════════════════════════════════════
   Make LP from one coin, take it out again, or stake it.
   MakeLpCard  -- the box in the Home price card.
   LpPage      -- the steps of all of them, with progress that survives a
                  reload; TakeOut and Stake are the screens before them.
   All chain work and safety checks are in makeLpSteps.js and lpOutSteps.js.

   Open to everyone since the launch on 27 Dec 2026. OPEN shows the box to everyone, OPEN_COINS the "Use my coins"
   choice in it. If they are ever turned off:
   - a device that opened the app once with ?makelp=test sees everything
     (?makelp=off hides it again)
   - a wallet with an LP job half done still sees its Continue button
   ══════════════════════════════════════════════════════════ */
const OPEN = true;
const OPEN_COINS = true;
// The other coins are not shown to members. Add a coin's key once it has been tried live: "bnb", "usdte",
// "eth", "usdtp", "pol". ?makelp=any opens all of these on one device.
const OPEN_ANY = [];
// LP from OSG alone: about half is sold for POL first. Tried live by the owner
// on 29 Dec 2026. If it is turned off, ?makelp=osg shows it on one device.
const OPEN_OSG = true;
function testDevice() {
  try {
    const v = new URLSearchParams(window.location.search).get("makelp");
    if (v === "test") localStorage.setItem("osg:makelp:test", "1");
    if (v === "any") localStorage.setItem("osg:makelp:any", "1");
    if (v === "osg") localStorage.setItem("osg:makelp:osg", "1");
    if (v === "off") ["test", "any", "osg"].forEach((k) => localStorage.removeItem("osg:makelp:" + k));
    return localStorage.getItem("osg:makelp:test") === "1" || localStorage.getItem("osg:makelp:any") === "1";
  } catch (e) {
    return false;
  }
}
function anyOn() {
  // The trial link shows every coin that works, so the owner can try each one live.
  if (trialLink()) return true;
  try {
    return testDevice() && localStorage.getItem("osg:makelp:any") === "1";
  } catch (e) {
    return false;
  }
}
function osgOn() {
  testDevice();   // reads ?makelp= first
  try {
    return OPEN_OSG || localStorage.getItem("osg:makelp:osg") === "1";
  } catch (e) {
    return OPEN_OSG;
  }
}
const payTxt = (job, d) => { const c = srcOf(job); return num(formatUnits(BigInt(job.amount), c.dec), d === undefined ? (c.price ? 5 : 2) : d) + " " + c.name; };
const halfDone = function (wallet) {
  const j = wallet ? loadJob(wallet) : null;
  return !!j && j.step < 6;
};
// The least-stake rule in the Miner tab starts with the launch, not before it.
export const stakeRuleOn = () => testDevice() || OPEN;
export const makeLpOn = (wallet) => testDevice() || OPEN || halfDone(wallet);
const coinsOn = () => testDevice() || OPEN_COINS;

const head = { fontFamily: "'Bricolage Grotesque',sans-serif", fontWeight: 800 };
const num = (v, d) => Number(v).toLocaleString("en-US", { maximumFractionDigits: d === undefined ? 2 : d });
const fmt = (wei, d) => num(formatUnits(BigInt(wei || 0), 18), d);
// Rounded down, so "Max" is never more than the wallet holds.
const DUST = 10n ** 15n;  // LP below this is not worth a button
const small = (x) => (x < 0.0005 ? "less than 0.1%" : "≈ " + num(x * 100, 1) + "%");
const down2 = (wei) => (wei / 10n ** 16n) * 10n ** 16n;

function Row({ C, k, v, c }) {
  return (
    <div style={{ display: "flex", justifyContent: "space-between", gap: 10, fontSize: 13, padding: "5px 0" }}>
      <span style={{ color: C.txt2 }}>{k}</span>
      <span className="mono" style={{ color: c || C.txt, fontWeight: 600, textAlign: "right" }}>{v}</span>
    </div>
  );
}

function parseAmt(s) {
  if (!/^\d+(\.\d{1,6})?$/.test(s)) return 0n;
  return parseUnits(s, 18);
}

// fresh: the new Home's layout: two tabs on top and the coins in a sheet.
// own: { osg, pol } in the wallet, for that sheet.
export function MakeLpCard({ C, wallet, polUsd, getReadProvider, onConnect, onOpen, fresh, own }) {
  const [bal, setBal] = useState(null);
  const [rv, setRv] = useState(null);
  const [lp, setLp] = useState(null);
  const [turned, setTurned] = useState(false);
  const job = wallet ? loadJob(wallet) : null;

  useEffect(function () {
    let alive = true;
    setBal(null);
    if (wallet) readBsc(wallet).then((b) => alive && setBal(b)).catch(() => {});
    setLp(null);
    // Without a wallet this still gives the pool, for the LP price.
    readLp(getReadProvider(), wallet || "0x0000000000000000000000000000000000000000").then((x) => alive && setLp(x)).catch(() => {});
    reserves(getReadProvider()).then((r) => alive && setRv(r)).catch(() => {});
    return function () { alive = false; };
  }, [wallet]);

  const gb = "1px solid var(--k-rgba_233_185_73_35, rgba(233,185,73,.35))";

  return (
    <div id="makelp" style={{ position: "relative", zIndex: fresh ? 3 : undefined, marginTop: 12, marginBottom: fresh ? 14 : 0, border: gb, background: "var(--k-rgba_233_185_73_06, rgba(233,185,73,.06))", borderRadius: 16, padding: "14px 12px 12px" }}>
      {fresh && !(job && job.step < 6) ? (
        <div className="nh-seg" role="tablist" aria-label="LP">
          {[["Make LP", false], ["My LP", true]].map(([t, on]) => <button key={t} role="tab" aria-selected={turned === on} onClick={() => setTurned(on)}>{t}</button>)}
        </div>
      ) : <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
        <span style={{ ...head, fontSize: 19, color: C.txt }}>{turned && !(job && job.step < 6) ? "Your LP" : "Make LP"}</span>
        <span style={{ fontSize: 12, color: C.txt2 }}>OSG / POL on Polygon</span>
      </div>}
      {job && job.step < 6 ? (
        <>
          <div style={{ fontSize: 13, color: C.txt2, margin: "8px 0 0", lineHeight: 1.45 }}>
            {job.kind === "out" && job.step === 5 ? "Your USDT is on the way to your wallet on BNB Chain."
              : job.kind === "out" ? "You are taking out LP: " + num(formatUnits(BigInt(job.lp), 18), 4) + " LP."
              : job.kind === "stake" ? "You are staking " + num(formatUnits(BigInt(job.lp), 18), 4) + " LP for " + job.days + " days."
              : job.kind === "osg" ? "You have an LP in progress: " + fmt(job.osgAll) + " OSG."
              : job.kind === "mine" ? "You have an LP in progress: " + fmt(job.osgWant) + " of your own OSG."
              : "You have an LP in progress: " + payTxt(job) + " from " + srcOf(job).on + "."}
          </div>
          <button className="btn-gold" style={{ marginTop: 12 }} onClick={() => onOpen()}>Continue</button>
        </>
      ) : (
        <PayAny C={C} wallet={wallet} polUsd={polUsd} bsc={bal} rv={rv} lp={lp} turned={turned} setTurned={setTurned} getReadProvider={getReadProvider} onConnect={onConnect} onOpen={onOpen} fresh={fresh} own={own} />
      )}
    </div>
  );
}

// Any amount makes LP. Say so early when it is too little to stake later.
// worth: the LP in OSG, both coins together. paid: what it costs, in unit.
// Without paid the member adds both coins, so nothing is lost on the way.
function StakeNote({ C, worth, paid, unit = "$" }) {
  if (!(worth > 0) || worth >= (paid ? STAKE_OSG * 1.02 : STAKE_MIN)) return null;
  const need = paid ? Math.ceil((paid / worth) * STAKE_OSG * 1.03) : 0;
  return (
    <div style={{ fontSize: 12.5, color: C.txt2, marginTop: 8, lineHeight: 1.4 }}>
      {"You can make this LP. Staking needs LP worth " + STAKE_OSG + " OSG or more, and this LP is worth about " + num(worth) + " OSG. To stake it later, use about " + (!paid ? STAKE_OSG / 2 + " OSG and its POL" : unit === "$" ? "$" + need : need + " " + unit) + "."}
    </div>
  );
}

// "Pay with": pick one coin, type it or its dollars, see the steps.
const LIST = ["usdt", "osg", "tronusdt", "usdte", "usdtp", "bnb", "trx", "eth", "pol", "mine"];
// Tron needs its own kind of signature, so these two are only named for now.
const TRON = { tronusdt: { name: "USDT", on: "Tron" }, trx: { name: "TRX", on: "Tron" } };
const payKeys = () => LIST.filter((k) => SRC[k] && (k === "usdt" || anyOn() || OPEN_ANY.includes(k)));
const isReady = (k) => (k === "osg" ? osgOn() : k === "mine" ? coinsOn() : payKeys().includes(k));
const DOT = { usdt: "#26A17B", usdte: "#26A17B", usdtp: "#26A17B", tronusdt: "#26A17B", bnb: "#E0A800", pol: "#7B3FE4", eth: "#6F8BE8", trx: "#E5484D", osg: "#E9B949", mine: "#E9B949" };
// One window: what you pay, an arrow, what you get. The arrow turns it round,
// so the same window takes LP out or stakes it.
function PayAny({ C, wallet, polUsd, bsc, rv, lp, turned, setTurned, getReadProvider, onConnect, onOpen, fresh, own }) {
  const [pick, setPick] = useState("usdt");
  const [open, setOpen] = useState(false);
  const [info, setInfo] = useState({});       // key -> { bal, own, price, keep } or "bad"
  const [box, setBox] = useState({ k: "coin", v: "" });
  const [bad, setBad] = useState("");
  const load = function (key) {
    setInfo((x) => ({ ...x, [key]: undefined }));
    readSource(key, wallet, getReadProvider(), polUsd)
      .then((b) => setInfo((x) => ({ ...x, [key]: b }))).catch(() => setInfo((x) => ({ ...x, [key]: "bad" })));
  };
  useEffect(function () {
    setInfo({});
    if (wallet && polUsd > 0) payKeys().forEach(load);
  }, [wallet, polUsd > 0]);

  const src = SRC[pick], me = info[pick] && info[pick] !== "bad" ? info[pick] : null;
  const price = pick === "pol" ? polUsd : src && !src.price ? 1 : me ? me.price : 0;
  const typed = Number(box.v), good = /^\d+(\.\d{1,6})?$/.test(box.v) && typed > 0;
  const coins = good && price > 0 ? (box.k === "coin" ? typed : typed / price) : 0;
  const wei = src && coins > 0 && isFinite(coins) ? parseUnits(coins.toFixed(6), src.dec) : 0n;
  const usd = box.k === "usd" && good ? typed : coins * price;
  const show = {
    coin: box.k === "coin" ? box.v : plain(coins, src && src.price ? 5 : 2),
    usd: box.k === "usd" ? box.v : plain(usd, 2),
  };
  const pol = wei > 0n && polUsd > 0 ? (pick === "pol" ? wei : parseUnits((usd / polUsd).toFixed(6), 18)) : 0n;
  const pl = pol > 0n && rv ? plan(pol, rv) : null;
  const room = me ? (me.native ? (me.bal > me.keep ? me.bal - me.keep : 0n) : me.bal) : 0n;
  const feeUsd = src && src.chain === 1 && me && me.eth > 0 ? toNum(me.keep) * me.eth : 0;

  let stop = "";
  if (src && box.v && !good) stop = "Enter a number, for example " + (box.k === "usd" || !src.price ? "100." : "0.1.");
  else if (me && wei > me.bal) stop = "This is more " + src.name + " than you have on " + src.on + ".";
  else if (me && wei > room) stop = "Keep about " + num(toNum(me.keep), src.price ? 5 : 1) + " " + src.gas + " for the network fee. Tap Max for the most you can use.";
  else if (me && wei > 0n && !me.native && me.own < (pick === "usdtp" ? me.keep / 4n : src.chain === 1 ? me.keep / 2n : 1n)) stop = "You need a little " + src.gas + " in this wallet for the network fee.";
  else if (pl && pl.impact > MAX_IMPACT) stop = "This amount would move the OSG price by more than 5%. Use a smaller amount.";
  const ready = wallet && me && wei > 0n && pl && !stop;
  const steps = pick === "pol" ? 3 : pick === "usdtp" ? 5 : 4;

  const have = function (key) {
    if (!wallet) return "";
    if (key === "mine" || key === "osg") return "";
    const b = info[key];
    if (b === "bad") return "Did not load";
    if (!b) return "…";
    return num(formatUnits(b.bal, SRC[key].dec), SRC[key].price ? 5 : 2);
  };
  const dot = (key, z) => <span style={{ width: z || 10, height: z || 10, borderRadius: "50%", background: DOT[key], flex: "none" }} />;
  const nameOf = (key) => ((SRC[key] || TRON[key] || { name: key === "osg" ? "OSG" : "OSG + POL" }).name);
  const placeOf = (key) => { const c = SRC[key] || TRON[key]; return c ? "On " + c.on : key === "osg" ? (fresh ? "Only OSG" : "Only OSG in your wallet") : fresh ? "Both together" : "Already in your wallet"; };
  const shell = { position: "relative", background: C.bg, border: "1px solid " + C.line2, borderRadius: 16, padding: "11px 13px" };
  const small2 = { fontSize: 12.5, fontWeight: 600, color: C.txt2 };
  const lpPill = (
    <span style={{ display: "flex", alignItems: "center", gap: 8, border: "1px solid " + C.line2, borderRadius: 30, padding: "8px 13px", flex: "none" }}>
      {fresh ? <span className="nh-pair" aria-hidden="true"><img src={MARK.osg} alt="" className="own" /><img src={MARK.pol} alt="" /></span>
        : <span style={{ display: "flex" }}>{dot("mine", 14)}<span style={{ marginLeft: -5, display: "flex" }}>{dot("pol", 14)}</span></span>}
      <span style={{ fontWeight: 800, fontSize: 15, color: C.txt }}>LP</span>
    </span>
  );
  const arrow = (
    <div style={{ display: "flex", justifyContent: "center", height: 0, position: "relative", zIndex: 1 }}>
      <button
        aria-label={turned ? "Turn round: make LP" : "Turn round: take out or stake LP"}
        onClick={() => { setOpen(false); setTurned(!turned); }}
        style={{ width: 46, height: 46, marginTop: -19, borderRadius: "50%", border: "4px solid " + C.card, background: "linear-gradient(135deg,#F8D679,#D49428)", color: "#1A1207", cursor: "pointer", display: "grid", placeItems: "center", padding: 0 }}
      >
        <svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5.5 3v12M2.5 12l3 3 3-3M12.5 15V3M9.5 6l3-3 3 3" /></svg>
      </button>
    </div>
  );
  const gap = <div style={{ height: 8 }} />;
  // One LP in dollars now: its share of the pool, both coins.
  const lpUsd = lp && lp.total > 0n && polUsd > 0 ? (Number(lp.rv.pol) / Number(lp.total)) * 2 * polUsd : 0;
  const rate = (
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 10, padding: "0 2px 9px" }}>
      <span className="mono" style={{ fontSize: 14, fontWeight: 700, color: C.gold1, whiteSpace: "nowrap" }}>{lpUsd > 0 ? "1 LP ≈ $" + lpUsd.toFixed(lpUsd < 1 ? 4 : 2) : "1 LP ≈ …"}</span>
      <span className="mono" style={{ fontSize: 12.5, color: C.txt2, whiteSpace: "nowrap" }}>{lpUsd > 0 ? "$1 ≈ " + num(1 / lpUsd) + " LP" : ""}</span>
    </div>
  );

  if (turned) {
    const has = lp && lp.bal > DUST, o = has ? outPlan(lp.bal, lp.total, lp.rv) : null;
    return (
      <div style={{ marginTop: 10 }}>
        {rate}
        <div style={shell}>
          <div style={small2}>You give</div>
          <div style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 5 }}>
            <span style={{ ...head, flex: 1, minWidth: 0, fontSize: 28, lineHeight: 1.1, color: has ? C.txt : C.txt2 }}>{has ? num(formatUnits(lp.bal, 18), 4) : "0"}</span>
            {lpPill}
          </div>
          <div style={{ ...small2, marginTop: 7 }}>{has ? (polUsd > 0 ? "≈ $" + usdOf(o.pol * 2n, polUsd) + ". " : "") + "All the LP in this wallet." : !wallet ? "Connect your wallet to see your LP." : lp ? "No LP in this wallet. Staked LP is in the Miner tab." : "Loading…"}</div>
        </div>
        {gap}{arrow}
        <div style={shell}>
          <div style={small2}>You get</div>
          <div style={{ ...head, fontSize: 22, lineHeight: 1.2, color: has ? C.gold1 : C.txt2, marginTop: 5 }}>{has ? "≈ " + fmt(o.osg) + " OSG + " + fmt(o.pol, 1) + " POL" : "OSG + POL"}</div>
          <div style={{ ...small2, marginTop: 7 }}>Or USDT on BNB Chain. Choose the coin and the amount on the next screen.</div>
        </div>
        {!wallet ? <button className="btn-gold" style={{ marginTop: 12 }} onClick={onConnect}>Connect wallet</button> : (
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginTop: 12 }}>
            <button className="btn-gold" style={{ opacity: has ? 1 : 0.5 }} disabled={!has} onClick={() => onOpen("lpout")}>Take out LP</button>
            <button className="btn-ghost" style={{ opacity: has ? 1 : 0.5 }} disabled={!has} onClick={() => onOpen("lpstake")}>Stake it</button>
          </div>
        )}
      </div>
    );
  }

  const chooser = (
    <button
      aria-label="Change coin" aria-expanded={open} onClick={() => setOpen(!open)}
      style={{ display: "flex", alignItems: "center", gap: 8, border: "1px solid " + (open ? C.gold2 : C.line2), background: "transparent", borderRadius: 30, padding: "6px 12px", minHeight: 44, cursor: "pointer", fontFamily: "inherit", flex: "none" }}
    >
      {fresh ? <CoinMark k={pick} size={26} /> : dot(pick, 14)}
      <span style={{ textAlign: "left" }}>
        <span style={{ display: "block", fontWeight: 800, fontSize: 15, lineHeight: 1.15, color: C.txt, whiteSpace: "nowrap" }}>{nameOf(pick)}</span>
        {src ? <span style={{ display: "block", fontSize: 10.5, lineHeight: 1.2, color: C.txt2, whiteSpace: "nowrap" }}>{src.on}</span> : null}
      </span>
      <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke={C.gold1} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ transform: open ? "rotate(180deg)" : "none" }}><path d="M2 4l4 4 4-4" /></svg>
    </button>
  );
  const osgUsd = rv && polUsd > 0 ? (toNum(rv.pol) / toNum(rv.osg)) * polUsd : 0;
  const choose = (key) => { setBad(""); if (key !== pick) setBox({ k: "coin", v: "" }); setPick(key); setOpen(false); };
  // One coin for the sheet: what the wallet holds of it, and its dollars.
  const holding = function (key) {
    const o = own || { osg: 0, pol: 0 };
    if (key === "osg") return { t: num(o.osg), usd: o.osg * osgUsd };
    if (key === "mine") return { t: "Both", usd: o.osg > 0 && o.pol > 0 ? 2 * Math.min(o.osg * osgUsd, o.pol * polUsd) : 0 };
    const b = info[key];
    if (!b || b === "bad") return { t: b ? "Did not load" : "…", usd: 0, wait: !b };
    return { t: have(key), usd: toNum(b.bal * 10n ** BigInt(18 - SRC[key].dec)) * (key === "pol" ? polUsd : b.price) };
  };
  const list = fresh ? (open ? <CoinList keys={LIST.filter(isReady)} pick={pick} wallet={wallet} nameOf={nameOf} placeOf={placeOf} holding={holding} onPick={choose} onClose={() => setOpen(false)} /> : null) : open ? (
    <div style={{ margin: "10px -13px -11px", borderTop: "1px solid " + C.line2 }}>
      {LIST.filter((k) => k !== "osg" || osgOn()).map((key, i) => (
        <button
          key={key} aria-pressed={key === pick} disabled={!isReady(key)}
          onClick={() => choose(key)}
          style={{ display: "flex", alignItems: "center", gap: 11, width: "100%", minHeight: 50, padding: "7px 13px", background: key === pick ? "var(--k-rgba_233_185_73_12, rgba(233,185,73,.12))" : "transparent", border: 0, borderTop: i ? "1px solid " + C.line2 : 0, cursor: isReady(key) ? "pointer" : "default", opacity: isReady(key) ? 1 : 0.6, fontFamily: "inherit" }}
        >
          {dot(key)}
          <span style={{ flex: 1, textAlign: "left" }}>
            <span style={{ fontWeight: 800, fontSize: 14.5, color: C.txt }}>{nameOf(key)}</span>{" "}
            <span style={{ fontSize: 12, color: C.txt2, marginLeft: 7 }}>{placeOf(key)}</span>
          </span>
          <span className="mono" style={{ fontSize: 13, fontWeight: 600, color: C.txt }}>{isReady(key) ? have(key) : "Soon"}</span>
        </button>
      ))}
    </div>
  ) : null;

  if (pick === "osg")
    return (
      <div style={{ marginTop: 10 }}>
        {rate}
        <OnlyOsg C={C} wallet={wallet} polUsd={polUsd} lpUsd={lpUsd} getReadProvider={getReadProvider} onConnect={onConnect} onOpen={onOpen} ui={{ shell, small2, chooser, list, arrow, lpPill, close: () => setOpen(false), fresh }} />
        {fresh ? null : <button className="btn-ghost" style={{ marginTop: 8 }} onClick={() => setTurned(true)}>I have LP: take out or stake</button>}
      </div>
    );
  if (pick === "mine")
    return (
      <div style={{ marginTop: 10 }}>
        {rate}
        <div style={shell}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}><span style={{ ...small2, flex: 1 }}>You pay with coins you already have</span>{chooser}</div>
          {list}
        </div>
        <div style={{ height: 10 }} />
        <MyCoins C={C} wallet={wallet} polUsd={polUsd} bsc={bsc} rv={rv} getReadProvider={getReadProvider} onConnect={onConnect} onOpen={onOpen} />
        {fresh ? null : <button className="btn-ghost" style={{ marginTop: 10 }} onClick={() => setTurned(true)}>I have LP: take out or stake</button>}
      </div>
    );
  const type = (k) => (e) => setBox({ k, v: e.target.value.replace(/,/g, ".").replace(/[^0-9.]/g, "") });
  const bare = { ...head, minWidth: 0, background: "transparent", border: 0, outline: "none", padding: 0 };
  // Your own swap puts POL into the pool first, so the LP is counted after it.
  const lpEst = pl && !stop && lp && lp.total > 0n && rv ? toNum((pl.rest * lp.total) / (rv.pol + pol - pl.rest)) : 0;
  return (
    <div style={{ marginTop: 10 }}>
      {rate}
      <div key="pay" style={{ ...shell, border: "1px solid " + (box.v ? C.gold2 : C.line2) }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, minHeight: 30 }}>
          <span style={small2}>You pay</span>
          <span style={{ display: "flex", alignItems: "center", gap: 8 }}>
            {info[pick] === "bad" ? <button className="btn-ghost" style={{ width: "auto", minHeight: 30, padding: "4px 10px", fontSize: 12 }} onClick={() => load(pick)}>Balance did not load. Try again</button>
              : wallet ? <span className="mono" style={{ fontSize: 12.5, color: C.txt2 }}>{"Balance " + have(pick)}</span> : null}
            {me && room >= 10n ** BigInt(src.dec - (src.price ? 5 : 2)) ? (
              <button
                onClick={() => {
                  const one = 10n ** BigInt(src.dec - (src.price ? 5 : 2));
                  const m = (room / one) * one;
                  setBox({ k: "coin", v: formatUnits(m, src.dec).replace(/\.0$/, "") });
                }}
                style={{ fontSize: 12.5, fontWeight: 800, color: C.gold1, border: "1px solid " + C.gold2, background: "transparent", borderRadius: 30, padding: "4px 12px", minHeight: 32, cursor: "pointer", fontFamily: "inherit" }}
              >Max</button>
            ) : null}
          </span>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 9 }}>
          <input aria-label="Amount" onFocus={() => setOpen(false)} inputMode="decimal" placeholder="0" value={show.coin} onChange={type("coin")} style={{ ...bare, flex: 1, width: "100%", fontSize: 30, lineHeight: 1.15, color: C.txt }} />
          {chooser}
        </div>
        <label style={{ display: "flex", alignItems: "center", gap: 4, marginTop: 4, minHeight: 30, fontSize: 16, color: C.txt2, cursor: "text" }}>
          <span>≈ $</span>
          <input aria-label="Amount in dollars" onFocus={() => setOpen(false)} inputMode="decimal" placeholder="0" value={show.usd} onChange={type("usd")} style={{ ...bare, fontFamily: "inherit", fontWeight: 600, flex: 1, fontSize: 16, color: C.txt2, borderBottom: "1px dashed " + C.line2 }} />
        </label>
        {list}
      </div>
      {gap}{arrow}
      <div style={shell}>
        <div style={small2}>You get</div>
        <div style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 5 }}>
          <span style={{ ...head, flex: 1, minWidth: 0, fontSize: 30, lineHeight: 1.15, color: lpEst > 0 ? C.gold1 : C.txt2 }}>{lpEst > 0 ? "≈ " + num(lpEst) : "0"}</span>
          {lpPill}
        </div>
        {lpEst > 0 ? <div style={{ fontSize: 16, fontWeight: 600, color: C.txt, marginTop: 4 }}>{"≈ $ " + num(lpEst * lpUsd)}</div> : null}
        <div style={{ ...small2, marginTop: 6 }}>{pl && !stop ? "≈ " + fmt(pl.osg) + " OSG + " + fmt(pl.rest, 0) + " POL in the pool" : "OSG / POL LP, in your own wallet"}</div>
      </div>
      {pl && !stop ? (
        <div style={{ marginTop: 8 }}>
          <Row C={C} k="Price change" v={small(pl.impact)} />
          {src.local ? null : <Row C={C} k="Bridge fee" v="shown on the next screen" />}
          {feeUsd > 0 ? <Row C={C} k="Ethereum network fee" v={"up to about $" + num(feeUsd)} /> : null}
          <Row C={C} k="Approvals in your wallet" v={String(pick === "usdt" || pick === "usdtp" || pick === "usdte" ? 5 : pick === "pol" ? 3 : 4)} />
        </div>
      ) : null}
      {stop || bad ? <div role="alert" style={{ fontSize: 12.5, color: C.red, marginTop: 8, lineHeight: 1.4 }}>{stop || bad}</div> : null}
      {pl && !stop ? <StakeNote C={C} worth={osgUsd > 0 ? (lpEst > 0 && lpUsd > 0 ? lpEst * lpUsd : toNum(pl.rest) * 2 * polUsd) / osgUsd : 0} paid={usd} /> : null}
      {!wallet ? (
        <button className="btn-gold" style={{ marginTop: 12 }} onClick={onConnect}>Connect wallet</button>
      ) : (
        <button
          className="btn-gold" style={{ marginTop: 12, opacity: ready ? 1 : 0.5 }} disabled={!ready}
          onClick={() => {
            const j = { v: 1, src: pick, step: 0, amount: wei.toString(), at: Date.now() };
            if (pick === "pol") Object.assign(j, { step: 3, polGot: wei.toString() });
            try {
              saveJob(wallet, j);
            } catch (e) {
              setBad("This browser cannot keep your progress, so nothing was started.");
              return;
            }
            onOpen();
          }}
        >{fresh && !(wei > 0n) ? "Enter an amount" : "See the " + steps + " steps"}</button>
      )}
      {fresh ? null : <button className="btn-ghost" style={{ marginTop: 8 }} onClick={() => setTurned(true)}>I have LP: take out or stake</button>}
      <div style={{ fontSize: fresh ? 12.5 : 11.5, color: C.txt2, marginTop: 10, lineHeight: 1.45, display: fresh && !(wei > 0n) ? "none" : undefined }}>
        {src.local ? "Everything happens on Polygon. Only the amount you type is used, plus a little POL for network fees."
          : "The transfer between chains is done by LI.FI, an outside service. Your wallet address and the amount are sent to it."}
      </div>
    </div>
  );
}

// A coin's own mark, with a small one for its chain.
const MARK = { usdt: "/coins/usdt.svg", usdte: "/coins/usdt.svg", usdtp: "/coins/usdt.svg", bnb: "/coins/bnb.svg", eth: "/coins/eth.svg", pol: "/coins/pol.svg", osg: "/favicon.png", mine: "/favicon.png" };
const CHAIN = { usdt: "/coins/bnb.svg", bnb: "/coins/bnb.svg", usdte: "/coins/eth.svg", eth: "/coins/eth.svg", usdtp: "/coins/pol.svg", pol: "/coins/pol.svg", osg: "/coins/pol.svg", mine: "/coins/pol.svg" };
function CoinMark({ k, size }) {
  return (
    <span className="nh-ic" style={{ width: size, height: size }} aria-hidden="true">
      <img src={MARK[k]} alt="" width={size} height={size} className={k === "osg" || k === "mine" ? "own" : ""} />
      <img src={CHAIN[k]} alt="" className="ch" />
    </span>
  );
}

// The coins to pay with: a short list under the button. What the wallet holds
// comes first; the others wait behind one row.
function CoinList({ keys, pick, wallet, nameOf, placeOf, holding, onPick, onClose }) {
  const box = useRef(null);
  const [more, setMore] = useState(false);
  useEffect(() => {
    const key = (e) => { if (e.key === "Escape") onClose(); };
    const off = (e) => { if (box.current && !box.current.contains(e.target) && !e.target.closest('[aria-label="Change coin"]')) onClose(); };
    document.addEventListener("keydown", key);
    document.addEventListener("pointerdown", off);
    if (box.current) {
      box.current.focus({ preventScroll: true });
      // Only as much scroll as brings the whole list into view.
      const b = box.current.getBoundingClientRect().bottom - window.innerHeight + 14;
      if (b > 0) window.scrollBy({ top: b, behavior: "smooth" });
    }
    return () => { document.removeEventListener("keydown", key); document.removeEventListener("pointerdown", off); };
  }, []);
  const all = keys.map((key) => ({ key, h: wallet ? holding(key) : { t: "", usd: 0 } }));
  const have = all.filter((x) => x.h.usd >= 0.01).sort((a, b) => b.h.usd - a.h.usd), rest = all.filter((x) => !(x.h.usd >= 0.01));
  const open = more || !have.length || all.length < 5;
  const row = ({ key, h }) => (
    <button key={key} className="nh-coin" aria-pressed={key === pick} onClick={() => onPick(key)}>
      <CoinMark k={key} size={30} />
      <span><b>{nameOf(key)}</b><small>{placeOf(key)}</small></span>
      <span className="mono"><b>{h.t}</b>{h.usd >= 0.01 ? <small>{"≈ $" + num(h.usd)}</small> : null}</span>
    </button>
  );
  return (
    <>
      <i hidden data-back-closes="" onClick={onClose} />
      <div className="nh-list" role="dialog" aria-label="Pay with" tabIndex={-1} ref={box}>
        {have.map(row)}
        {open ? rest.map(row) : <button className="nh-more" onClick={() => setMore(true)}>{"Other coins (" + rest.length + ")"}</button>}
      </div>
    </>
  );
}

// LP from OSG alone. Everything on screen comes from sellPlan, the same sum the
// steps use, so what is shown is what is sent.
function OnlyOsg({ C, wallet, polUsd, lpUsd, getReadProvider, onConnect, onOpen, ui }) {
  const [v, setV] = useState("");
  const [me, setMe] = useState(null);
  const [bad, setBad] = useState("");
  const [msg, setMsg] = useState("");
  const load = function () {
    setBad("");
    if (wallet) readOsg(getReadProvider(), wallet).then(setMe).catch(() => setBad("Your OSG did not load."));
  };
  useEffect(load, [wallet]);
  const osg = parseAmt(v);
  const p = me && osg > 0n ? sellPlan(osg, me.rv) : null;
  const most = me ? mostOsg(me.rv) : 0n;
  const can = me && most > me.osg ? me.osg : most;
  const lpOut = p && p.pol > 0n ? (p.pol * me.total) / (me.rv.pol - p.pol) : 0n;
  const usd = me && osg > 0n ? toNum((osg * me.rv.pol) / me.rv.osg) * polUsd : 0;
  const lim = num(MAX_SELL_IMPACT * 100, 1) + "%";
  let stop = "";
  if (v && osg === 0n) stop = "Enter a number, for example 100.";
  else if (me && osg > me.osg) stop = "You have " + num(toNum(down2(me.osg))) + " OSG. Use a smaller amount.";
  else if (p && p.impact > MAX_SELL_IMPACT) stop = "This would lower the OSG price by more than " + lim + ". Use " + num(toNum(down2(most))) + " OSG or less.";
  else if (p && lpOut <= DUST) stop = "This is too small. Use a larger amount.";
  else if (p && me.pol < me.fee) stop = "Keep about " + num(Math.ceil(toNum(me.fee) * 10) / 10, 1) + " POL in this wallet for the network fee. You have " + num(toNum(me.pol), 3) + " POL.";
  const good = p && !stop;
  const part = (n) => setV(formatUnits(down2((can * BigInt(n)) / 100n), 18).replace(/\.0$/, ""));
  return (
    <>
      <div style={{ ...ui.shell, border: "1px solid " + (v ? C.gold2 : C.line2) }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, minHeight: 30 }}>
          <span style={ui.small2}>You pay</span>
          {bad ? <button className="btn-ghost" style={{ width: "auto", minHeight: 30, padding: "4px 10px", fontSize: 12 }} onClick={load}>{bad + " Try again"}</button>
            : wallet ? <span className="mono" style={{ fontSize: 12.5, color: C.txt2 }}>{"Balance " + (me ? num(toNum(down2(me.osg))) : "…")}</span> : null}
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 9 }}>
          <input
            aria-label="OSG amount" inputMode="decimal" placeholder="0" value={v} onFocus={ui.close}
            onChange={(e) => setV(e.target.value.replace(/,/g, ".").replace(/[^0-9.]/g, ""))}
            style={{ ...head, flex: 1, width: "100%", minWidth: 0, fontSize: 30, lineHeight: 1.15, color: C.txt, background: "transparent", border: 0, outline: "none", padding: 0 }}
          />
          {ui.chooser}
        </div>
        <div style={{ fontSize: 15, color: C.txt2, marginTop: 6 }}>{"≈ $" + (usd > 0 ? num(usd) : "0")}</div>
        {ui.list}
      </div>
      {can > 0n ? <div style={{ marginTop: 8 }}><Chips C={C} items={[{ v: 25, t: "25%" }, { v: 50, t: "50%" }, { v: 75, t: "75%" }, { v: 100, t: "Max" }]} value={0} onPick={part} /></div> : null}
      <div style={{ height: can > 0n ? 30 : 8 }} />{ui.arrow}
      <div style={ui.shell}>
        <div style={ui.small2}>You get</div>
        <div style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 5 }}>
          <span style={{ ...head, flex: 1, minWidth: 0, fontSize: 30, lineHeight: 1.15, color: good ? C.gold1 : C.txt2 }}>{good ? "≈ " + num(toNum(lpOut)) : "0"}</span>
          {ui.lpPill}
        </div>
        {good && lpUsd > 0 ? <div style={{ fontSize: 16, fontWeight: 600, color: C.txt, marginTop: 4 }}>{"≈ $ " + num(toNum(lpOut) * lpUsd)}</div> : null}
        <div style={{ ...ui.small2, marginTop: 6 }}>{good ? "≈ " + fmt(p.rest) + " OSG + " + fmt(p.pol, 1) + " POL in the pool" : "OSG / POL LP, in your own wallet"}</div>
      </div>
      {good ? (
        <div style={{ marginTop: 8 }}>
          <Row C={C} k="You sell" v={"≈ " + fmt(p.sell) + " OSG → " + fmt(p.pol, 1) + " POL"} />
          <Row C={C} k="OSG price change" v={(p.impact < 0.0001 ? "under 0.01%" : "−" + num(p.impact * 100, 2) + "%") + ", limit " + lim} />
          <Row C={C} k="Approvals in your wallet" v="3" />
        </div>
      ) : null}
      {stop || msg ? <div role="alert" style={{ fontSize: 12.5, color: C.red, marginTop: 8, lineHeight: 1.4 }}>{stop || msg}</div> : null}
      {good && lpUsd > 0 && usd > 0 ? <StakeNote C={C} worth={(toNum(lpOut) * lpUsd * toNum(osg)) / usd} paid={toNum(osg)} unit="OSG" /> : null}
      {!wallet ? (
        <button className="btn-gold" style={{ marginTop: 12 }} onClick={onConnect}>Connect wallet</button>
      ) : (
        <button
          className="btn-gold" style={{ marginTop: 12, opacity: good ? 1 : 0.5 }} disabled={!good}
          onClick={() => {
            try {
              saveJob(wallet, { v: 1, kind: "osg", step: 0, osgAll: osg.toString(), sellEst: p.sell.toString(), polEst: p.pol.toString(), at: Date.now() });
            } catch (e) {
              setMsg("This browser cannot keep your progress, so nothing was started.");
              return;
            }
            onOpen();
          }}
        >{ui.fresh && osg === 0n ? "Enter an amount" : "See the 3 steps"}</button>
      )}
      <div style={{ fontSize: 11.5, color: C.txt2, marginTop: 10, lineHeight: 1.45 }}>About half of this OSG is sold for POL, and both go into the pool. Only the amount you type is used, plus a little POL for network fees.</div>
    </>
  );
}

// LP from OSG and POL the member already holds. The three boxes are one
// calculator: type in any of them and the other two follow the pool's price.
const TOP_MIN = 5;           // smallest USDT top-up worth a bridge
const TOP_LOSS = 0.985;      // POL to count on per dollar sent
const toWei = (x) => (x > 0 && isFinite(x) ? parseUnits(x.toFixed(6), 18) : 0n);
const toNum = (w) => Number(formatUnits(w, 18));
const plain = (x, d) => (x > 0 ? String(Number(x.toFixed(d))) : "");

function MyCoins({ C, wallet, polUsd, bsc, rv, getReadProvider, onConnect, onOpen }) {
  const [box, setBox] = useState({ k: "osg", v: "" });
  const [me, setMe] = useState(null);
  const [bad, setBad] = useState("");
  const [top, setTop] = useState(false);
  const load = function () {
    setBad("");
    if (wallet) readMine(getReadProvider(), wallet).then(setMe).catch(() => setBad("Your coins did not load."));
  };
  useEffect(load, [wallet]);

  const pool = (me && me.rv) || rv;
  const rate = pool ? toNum(pool.pol) / toNum(pool.osg) : 0;      // POL for 1 OSG
  const typed = parseAmt(box.v);
  let osg = 0n;                                                    // exact when OSG itself is typed
  if (typed > 0n && rate > 0) {
    if (box.k === "osg") osg = typed;
    else if (box.k === "pol") osg = (typed * pool.osg) / pool.pol;
    else osg = typed / 2n;
  }
  const pol = pool && osg > 0n ? (osg * pool.pol) / pool.osg : 0n;
  const worth = toNum(pol) * 2 * polUsd;
  const show = {
    osg: box.k === "osg" ? box.v : plain(toNum(osg), 4),
    pol: box.k === "pol" ? box.v : plain(toNum(pol), 2),
    all: box.k === "all" ? box.v : plain(toNum(osg) * 2, 4),
  };

  // What the wallet can pay for, with 1% spare for a price move.
  const free = me ? (me.pol > me.keep ? me.pol - me.keep : 0n) : 0n;
  const need = pol + pol / 100n;
  const short = me && osg > 0n && need > free;
  const capUsd = bsc ? toNum(down2(bsc.usdt)) : 0;
  const lack = short ? toNum(need + me.keep - me.pol) : 0;
  const rawTop = (lack * polUsd) / TOP_LOSS;
  const topUsd = short && polUsd > 0 ? Math.max(TOP_MIN, Math.ceil(rawTop * 100) / 100) : 0;
  const most = function () {
    if (!me || !(rate > 0)) return 0n;
    const more = polUsd > 0 && capUsd >= TOP_MIN && bsc.bnb > 0n ? (capUsd * TOP_LOSS) / polUsd : 0;
    const polMax = Math.max(0, toNum(me.pol) - toNum(me.keep) + more);
    const m = toWei(Math.max(0, polMax / 1.011 / rate));
    return m < me.osg ? m : me.osg;
  };
  const part = (n) => setBox({ k: "osg", v: formatUnits(((most() * BigInt(n)) / 100n / 10n ** 12n) * 10n ** 12n, 18).replace(/\.0$/, "") });

  let stop = "";
  if (box.v && typed === 0n) stop = "Enter a number, for example 100.";
  else if (me && osg > me.osg) stop = "You have " + fmt(me.osg) + " OSG. Use a smaller amount.";
  else if (osg > 0n && worth > 0 && worth < 0.01) stop = "This is too small. Use a larger amount.";
  else if (short && !(polUsd > 0)) stop = "You do not have enough POL for this.";
  else if (short && (!bsc || topUsd > capUsd + 0.005))
    stop = "You do not have enough POL for this" + (bsc ? ", and not enough USDT on BNB Chain to get it" : "") + ". Tap Max to see the most you can make.";
  else if (short && bsc.bnb === 0n) stop = "You need a little BNB in this wallet for the network fee on BNB Chain.";
  const useTop = short && !stop;
  const ready = wallet && me && osg > 0n && !stop && (!short || top);

  const field = function (k, name, unit, note, red) {
    return (
      <div style={{ background: C.bg, border: "1px solid " + (box.k === k && box.v ? C.gold2 : C.line2), borderRadius: 14, padding: "10px 12px", marginTop: 6 }}>
        <div style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
          <input
            aria-label={name} inputMode="decimal" placeholder="0" value={show[k]}
            onChange={(e) => setBox({ k, v: e.target.value.replace(/,/g, ".").replace(/[^0-9.]/g, "") })}
            style={{ ...head, flex: 1, minWidth: 0, fontSize: 25, lineHeight: 1.1, color: C.txt, background: "transparent", border: 0, outline: "none", padding: 0 }}
          />
          <span style={{ ...head, fontSize: 15, color: C.txt2, whiteSpace: "nowrap" }}>{unit}</span>
        </div>
        {note ? <div style={{ fontSize: 12, color: red ? C.red : C.txt2, marginTop: 4 }}>{note}</div> : null}
      </div>
    );
  };
  const wait = !wallet ? "Connect to see your balance" : bad || "Reading your balance…";
  return (
    <>
      <div style={{ fontSize: 12.5, color: C.txt2, lineHeight: 1.4 }}>Type in any box. The other two fill in by themselves.</div>
      {field("osg", "OSG amount", "OSG", me ? "You have " + fmt(me.osg) + " OSG" : wait, me && osg > me.osg)}
      {field("pol", "POL amount", "POL", me ? "You have " + fmt(me.pol) + " POL" + (short ? ". " + num(lack, 1) + " more needed, fees included." : "") : wait, short)}
      {field("all", "Total value in OSG", "OSG in total", osg > 0n && worth > 0 ? "≈ $" + num(worth) + ", both coins together" : "Both coins together")}
      {me && me.osg > 0n ? (
        <div style={{ marginTop: 6 }}>
          <Chips C={C} items={[{ v: 25, t: "25%" }, { v: 50, t: "50%" }, { v: 75, t: "75%" }, { v: 100, t: "Max" }]} value={0} onPick={part} />
        </div>
      ) : null}
      {bad ? <button className="btn-ghost" style={{ marginTop: 8 }} onClick={load}>Try again</button> : null}
      {useTop ? (
        <label style={{ border: "1px solid " + C.gold2, borderRadius: 14, padding: "11px 12px", marginTop: 8, display: "flex", gap: 10, alignItems: "flex-start", cursor: "pointer" }}>
          <input type="checkbox" checked={top} onChange={(e) => setTop(e.target.checked)} style={{ width: 18, height: 18, marginTop: 2, flex: "none" }} />
          <span>
            <span style={{ display: "block", fontWeight: 800, fontSize: 14.5, color: C.txt }}>Get the missing POL with USDT</span>
            <span style={{ display: "block", fontSize: 12.5, color: C.txt2, marginTop: 2, lineHeight: 1.4 }}>
              {"About " + num(topUsd) + " of your " + fmt(bsc.usdt) + " USDT on BNB Chain." + (rawTop < TOP_MIN ? " That is the smallest transfer; the POL left over stays in your wallet." : "")}
            </span>
          </span>
        </label>
      ) : null}
      {me && osg > 0n && !stop ? (
        <div style={{ marginTop: 8 }}>
          <Row C={C} k="Goes into the pool" v={"≈ " + fmt(osg) + " OSG + " + fmt(pol, 1) + " POL"} c={C.gold1} />
          <Row C={C} k="OSG left in your wallet" v={fmt(me.osg - osg) + " OSG"} />
          <Row C={C} k="OSG bought or sold" v="none" />
          <Row C={C} k="Approvals in your wallet" v={short ? "4" : "2"} />
        </div>
      ) : null}
      {stop ? <div role="alert" style={{ fontSize: 12.5, color: C.red, marginTop: 8, lineHeight: 1.4 }}>{stop}</div> : null}
      {me && osg > 0n && !stop ? <StakeNote C={C} worth={toNum(osg) * 2} /> : null}
      {!wallet ? (
        <button className="btn-gold" style={{ marginTop: 10 }} onClick={onConnect}>Connect wallet</button>
      ) : (
        <button
          className="btn-gold" style={{ marginTop: 10, opacity: ready ? 1 : 0.5 }} disabled={!ready}
          onClick={() => {
            const j = { v: 1, kind: "mine", step: 3, osgWant: osg.toString(), polWant: pol.toString(), at: Date.now() };
            if (short) Object.assign(j, { top: true, step: 0, amount: parseUnits(Math.min(topUsd, capUsd).toFixed(2), 18).toString() });
            try {
              saveJob(wallet, j);
            } catch (e) {
              setBad("This browser cannot keep your progress, so nothing was started.");
              return;
            }
            onOpen();
          }}
        >{short ? "See the 3 steps" : "See the 2 steps"}</button>
      )}
      <div style={{ fontSize: 11.5, color: C.txt2, marginTop: 10, lineHeight: 1.45 }}>
        {useTop ? "The transfer between chains is done by LI.FI, an outside service. Your wallet address and the amount are sent to it."
          : "Only the OSG and POL shown here are used, and a little POL is kept for network fees."}
      </div>
    </>
  );
}

const usdOf = (pol, polUsd) => num(Number(formatUnits(pol, 18)) * polUsd);

function Chips({ C, items, value, onPick }) {
  return (
    <div style={{ display: "flex", gap: 6 }}>
      {items.map(function (x) {
        const on = x.v === value;
        return (
          <button
            key={x.v} aria-pressed={on} onClick={() => onPick(x.v)}
            style={{ flex: 1, minHeight: 46, padding: x.sub ? "10px 12px" : "10px 0", textAlign: x.sub ? "left" : "center", borderRadius: 12, cursor: "pointer", fontFamily: "inherit", border: "1px solid " + (on ? C.gold2 : C.line2), background: on ? "var(--k-rgba_233_185_73_12, rgba(233,185,73,.12))" : C.bg }}
          >
            <span style={{ display: "block", fontWeight: 800, fontSize: 14.5, color: on ? C.gold1 : C.txt }}>{x.t}</span>
            {x.sub ? <span style={{ display: "block", fontSize: 12, color: C.txt2, marginTop: 2 }}>{x.sub}</span> : null}
          </button>
        );
      })}
    </div>
  );
}
const PARTS = [{ v: 25, t: "25%" }, { v: 50, t: "50%" }, { v: 75, t: "75%" }, { v: 100, t: "All" }];
const label = (C) => ({ fontSize: 12.5, fontWeight: 700, color: C.txt2, margin: "14px 0 6px" });

// Reads the wallet's LP for the two screens below.
function useLp(wallet, getReadProvider) {
  const [lp, setLp] = useState(null);
  const [bad, setBad] = useState(false);
  const load = function () {
    setBad(false);
    readLp(getReadProvider(), wallet).then(setLp).catch(() => setBad(true));
  };
  useEffect(load, []);
  return { lp, bad, load };
}
function NoLp({ C, s }) {
  return (
    <div className="card" style={{ fontSize: 13.5, color: C.txt2 }}>
      {s.bad ? "Your LP did not load." : s.lp ? "There is no LP in this wallet. Staked LP is in the Miner tab." : "Reading your LP…"}
      {s.bad ? <button className="btn-gold" style={{ marginTop: 12 }} onClick={s.load}>Try again</button> : null}
    </div>
  );
}

function TakeOut({ C, wallet, polUsd, getReadProvider, onStart }) {
  const s = useLp(wallet, getReadProvider);
  const [part, setPart] = useState(100);
  const [want, setWant] = useState("usdt");
  if (!s.lp || s.lp.bal <= DUST) return <NoLp C={C} s={s} />;
  const amount = (s.lp.bal * BigInt(part)) / 100n;
  const p = outPlan(amount, s.lp.total, s.lp.rv);
  const usdt = want === "usdt";
  const worth = Number(formatUnits(p.pol + p.sold, 18)) * polUsd;
  let stop = "";
  if (usdt && !(polUsd > 0)) stop = "The POL price has not loaded yet.";
  else if (usdt && worth < MIN_OUT) stop = "This is too small to send to BNB Chain. Choose OSG + POL.";
  else if (usdt && p.impact > MAX_IMPACT) stop = "Selling this much would move the OSG price by more than 5%. Choose a smaller part, or OSG + POL.";
  return (
    <div className="card">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
        <span style={{ fontSize: 13, color: C.txt2 }}>LP in your wallet</span>
        <span className="mono" style={{ fontWeight: 700, fontSize: 18, color: C.txt }}>{num(formatUnits(s.lp.bal, 18), 4) + " LP"}</span>
      </div>
      <div style={label(C)}>How much</div>
      <Chips C={C} items={PARTS} value={part} onPick={setPart} />
      <div style={label(C)}>What you want back</div>
      <Chips C={C} items={[{ v: "usdt", t: "USDT", sub: "On BNB Chain" }, { v: "coins", t: "OSG + POL", sub: "On Polygon" }]} value={want} onPick={setWant} />
      <div style={{ marginTop: 12 }}>
        <Row C={C} k="Comes out of the pool" v={fmt(p.osg) + " OSG + " + fmt(p.pol) + " POL"} />
        {usdt ? <Row C={C} k="After the OSG is sold" v={"≈ " + fmt(p.pol + p.sold, 1) + " POL"} /> : null}
        {polUsd > 0 ? <Row C={C} k="Worth now" v={"≈ $" + (usdt ? num(worth) : usdOf(p.pol * 2n, polUsd))} c={C.gold1} /> : null}
        {usdt ? <Row C={C} k="Price change from your sale" v={small(p.impact)} /> : null}
        {usdt ? <Row C={C} k="Bridge fee" v="shown on the next screen" /> : null}
        <Row C={C} k="Approvals in your wallet" v={usdt ? "5" : "2"} />
      </div>
      {stop ? <div role="alert" style={{ fontSize: 12.5, color: C.red, marginTop: 8, lineHeight: 1.4 }}>{stop}</div> : null}
      <button
        className="btn-gold" disabled={!!stop} style={{ marginTop: 10, opacity: stop ? 0.5 : 1 }}
        onClick={() => onStart({ v: 1, kind: "out", want, step: 0, lp: amount.toString(), osgEst: p.osg.toString(), polEst: p.pol.toString(), sellEst: p.sold.toString(), at: Date.now() })}
      >{usdt ? "See the 5 steps" : "See the 2 steps"}</button>
      <div style={{ fontSize: 12.5, color: C.txt2, marginTop: 12, lineHeight: 1.45 }}>
        Staked LP is not shown here. It can be taken out only after its lock ends.
        {usdt ? " The transfer to BNB Chain is done by LI.FI, an outside service. Your wallet address and the amount are sent to it." : ""}
      </div>
    </div>
  );
}

function Stake({ C, wallet, polUsd, getReadProvider, onStart }) {
  const s = useLp(wallet, getReadProvider);
  const [part, setPart] = useState(100);
  const [days, setDays] = useState(180);
  const [agree, setAgree] = useState(false);
  const [chk, setChk] = useState({ msg: "", ok: false });
  const amount = s.lp ? (s.lp.bal * BigInt(part)) / 100n : 0n;
  useEffect(function () {
    let on = true;
    setChk({ msg: "", ok: false });
    if (amount > DUST)
      checkStake(getReadProvider(), wallet, days, amount)
        .then(() => on && setChk({ msg: "", ok: true }))
        .catch((e) => on && setChk({ msg: e instanceof Stop ? e.message : "The Miner did not answer. Choose the lock again.", ok: false }));
    return function () { on = false; };
  }, [days, part, !!s.lp]);
  if (!s.lp || s.lp.bal <= DUST) return <NoLp C={C} s={s} />;
  const p = outPlan(amount, s.lp.total, s.lp.rv);
  const until = new Date(Date.now() + days * 86400000).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
  const ready = chk.ok && agree;
  return (
    <div className="card">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
        <span style={{ fontSize: 13, color: C.txt2 }}>LP in your wallet</span>
        <span className="mono" style={{ fontWeight: 700, fontSize: 18, color: C.txt }}>{num(formatUnits(s.lp.bal, 18), 4) + " LP"}</span>
      </div>
      <div style={label(C)}>How much</div>
      <Chips C={C} items={PARTS} value={part} onPick={setPart} />
      <div style={label(C)}>How long to lock</div>
      <Chips C={C} items={[180, 365, 540].map((d) => ({ v: d, t: d + " days" }))} value={days} onPick={(d) => { setDays(d); setAgree(false); }} />
      <div style={{ marginTop: 12 }}>
        <Row C={C} k="You lock" v={num(formatUnits(amount, 18), 4) + " LP" + (polUsd > 0 ? " (≈ $" + usdOf(p.pol * 2n, polUsd) + ")" : "")} />
        <Row C={C} k="Worth in OSG now" v={"≈ " + num(formatUnits(p.osg * 2n, 18)) + " OSG"} />
        <Row C={C} k="Least you can stake" v={"LP worth " + STAKE_OSG + " OSG"} />
        <Row C={C} k="Locked until" v={until} c={C.gold1} />
        <Row C={C} k="Approvals in your wallet" v="2" />
      </div>
      {chk.msg ? <div role="alert" style={{ fontSize: 12.5, color: C.red, marginTop: 8, lineHeight: 1.4 }}>{chk.msg}</div> : null}
      <label style={{ display: "flex", gap: 10, alignItems: "flex-start", marginTop: 12, fontSize: 13, color: C.txt, lineHeight: 1.45, cursor: "pointer" }}>
        <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} style={{ marginTop: 2, width: 18, height: 18, flex: "none" }} />
        <span>{"My LP stays locked until " + until + ". I cannot take it out earlier."}</span>
      </label>
      <button
        className="btn-gold" disabled={!ready} style={{ marginTop: 12, opacity: ready ? 1 : 0.5 }}
        onClick={() => onStart({ v: 1, kind: "stake", days, step: 0, lp: amount.toString(), at: Date.now() })}
      >See the 2 steps</button>
      <div style={{ fontSize: 12.5, color: C.txt2, marginTop: 12, lineHeight: 1.45 }}>The current rates of each lock are in the Miner tab.</div>
    </div>
  );
}

const MIN_OUT = 5;   // dollars; less than this is not worth a bridge
const LATE = 15 * 60000;   // after this a transfer counts as slow
// How often to look for the arrival: every 8 seconds for 5 minutes, then every 30.
const LOOK_FAST = 8000, LOOK_SLOW = 30000, FAST_LOOKS = 38;

export function LpPage({ C, wallet, polUsd, getReadProvider, errText, view, onBack, onOpen, onMiner }) {
  // A finished job is only shown on the page that finished it.
  const [job, setJob] = useState(function () {
    const j = loadJob(wallet);
    return j && j.step === 6 && view !== "makelp" ? null : j;
  });
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");
  const [quote, setQuote] = useState(null);
  const [link, setLink] = useState("");
  const [ended, setEnded] = useState("");
  const [asking, setAsking] = useState(false);
  const lock = useRef(false);
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);

  const ctx = {
    wallet, polUsd, read: getReadProvider(),
    job: () => loadJob(wallet),
    save: (j) => { saveJob(wallet, j); if (alive.current) setJob(j); return j; },
  };
  const kind = job ? job.kind || "make" : view === "lpout" ? "out" : view === "lpstake" ? "stake" : "make";
  const step = job ? job.step : -1;
  const only = kind === "osg";
  const mine = kind === "mine", top = mine && !!job.top;
  const out = kind === "out", back = out && job && job.want === "usdt";
  const sentAny = !!(job && job.sent && Object.values(job.sent).some(Boolean));
  const bridgeSent = !!(job && job.sent && job.sent.bridge);
  const src = srcOf(job), local = kind === "make" && !!src.local;
  const waitStep = (kind === "make" && !local) || top ? 2 : back ? 5 : 99;   // 99: never waits
  const needsQuote = !!job && !bridgeSent && ((kind === "make" && !local) || top ? step < 2 : back && step === 0);

  // A real quote, once, before anything is signed.
  const askQuote = function () {
    setErr("");
    setQuote(null);
    const amount = back ? BigInt(job.polEst) + BigInt(job.sellEst) : BigInt(job.amount);
    Promise.all([
      getQuote(wallet, amount, back, src), back ? 1 : coinPrice(job.src || "usdt", polUsd), src.chain === 1 ? srcFee(src, ctx.read, 1n) : 0n,
      src.chain === 1 ? coinPrice("eth") : 0,
    ])
      .then(([q, usd, gasOne, ethUsd]) => {
        const ok = checkQuote(q, wallet, amount, polUsd, back, src, usd);
        const net = gasOne * (ok.gasLimit || 400000n);
        if (alive.current) setQuote({ ...ok, usd, net, ethUsd, sent: amount, secs: Number((q.estimate || {}).executionDuration || 0) });
      })
      .catch((e) => alive.current && setErr(e instanceof Stop ? e.message : "The bridge price did not load. Try again."));
  };
  useEffect(function () {
    if (needsQuote && polUsd > 0 && !quote) askQuote();
  }, [polUsd > 0, needsQuote]);

  // Watching the transfer. Only looks; it never sends anything.
  useEffect(function () {
    if (step !== waitStep) return;
    let on = true, id = 0, n = 0, looking = false;
    const look = async function () {
      if (looking) return;
      looking = true;
      clearTimeout(id);
      let s = { state: "wait" };
      try {
        s = await bridgeStatus(loadJob(wallet));
      } catch (e) {}
      looking = false;
      if (!on) return;
      if (s.link) setLink(s.link);
      if (s.state === "done") {
        ctx.save(Object.assign({}, loadJob(wallet), back ? { usdtGot: s.amount.toString(), step: 6 } : { polGot: s.amount.toString(), step: 3 }));
        return;
      }
      if (s.state !== "wait") {
        setEnded(
          s.state === "refunded" ? "The bridge could not finish and has returned your coins. Check your wallet on " + (back ? "Polygon." : src.on + ".")
          : s.state === "other" ? "The transfer finished, but a different coin arrived. Check your wallet and the transfer page before you do anything else."
          : "The bridge reports that this transfer failed. Open the transfer page to see where your coins are.");
        return;
      }
      id = setTimeout(look, n++ < FAST_LOOKS ? LOOK_FAST : LOOK_SLOW);
    };
    // Phones pause timers in the background, so look at once on return.
    const seen = function () { if (!document.hidden) look(); };
    document.addEventListener("visibilitychange", seen);
    look();
    return function () { on = false; clearTimeout(id); document.removeEventListener("visibilitychange", seen); };
  }, [step, waitStep]);

  async function run() {
    if (lock.current) return;
    lock.current = true;
    setErr("");
    try {
      const go = async (from, text, fn) => {
        if (ctx.job().step !== from) return;
        if (alive.current) setBusy(text);
        await fn(ctx);
      };
      if (kind === "make") {
        if (local) {
          await go(0, "Allow USDT in your wallet", stepAllowFirst);
          await go(1, "Confirm the swap in your wallet", stepFirst);
        } else {
          await go(0, src.price ? "Checking your balance" : "Allow USDT in your wallet", stepApproveUsdt);
          await go(1, "Confirm the transfer in your wallet", stepBridge);
        }
        await go(3, "Confirm the swap in your wallet", stepSwap);
        await go(4, "Allow OSG in your wallet", stepApproveOsg);
        await go(5, "Confirm the LP in your wallet", stepAdd);
      } else if (mine) {
        await go(0, "Allow USDT in your wallet", stepApproveUsdt);
        await go(1, "Confirm the transfer in your wallet", stepBridge);
        await go(3, "Checking your coins", stepReady);
        await go(4, "Allow OSG in your wallet", stepApproveOsg);
        await go(5, "Confirm the LP in your wallet", stepAdd);
      } else if (only) {
        await go(0, "Allow OSG in your wallet", stepAllowOsg);
        await go(1, "Confirm the swap in your wallet", stepSellHalf);
        await go(3, "Checking your coins", stepPair);
        await go(4, "Checking the permission", stepApproveOsg);   // asks only if the first one was used up elsewhere
        await go(5, "Confirm the LP in your wallet", stepAdd);
      } else if (kind === "out") {
        await go(0, "Allow LP in your wallet", stepAllowLp);
        await go(1, "Confirm taking out the LP", stepRemove);
        await go(2, "Allow OSG in your wallet", stepAllowSell);
        await go(3, "Confirm the swap in your wallet", stepSell);
        await go(4, "Confirm the transfer in your wallet", stepSendBack);
      } else {
        await go(0, "Allow LP in your wallet", stepAllowLp);
        await go(1, "Confirm the stake in your wallet", stepStake);
      }
    } catch (e) {
      if (alive.current) setErr(e instanceof Stop ? e.message : errText(e, "That did not go through. Check your wallet's activity before you try again."));
    } finally {
      lock.current = false;
      if (alive.current) setBusy("");
    }
  }

  // Leaves the wallet on Polygon, which the rest of the app needs.
  const leave = async function (then) {
    try {
      await signerOn(POLYGON_ID, wallet);
    } catch (e) {}
    then();
  };
  const finish = (then) => leave(() => { clearJob(wallet); then(); });
  const start = function (j) {
    try {
      ctx.save(j);
    } catch (e) {
      setErr("This browser cannot keep your progress, so nothing was started.");
    }
  };

  const done = step === 6;
  const name = kind === "make" || mine || only ? (done ? "Your LP is ready" : "Make LP")
    : out ? (done ? (back ? "Your USDT has arrived" : "Your LP is out") : "Take out LP")
    : done ? "Your LP is staked" : "Stake LP";
  const title = (
    <div style={{ display: "flex", alignItems: "center", gap: 10, margin: "4px 0 14px" }}>
      <button aria-label="Back" onClick={() => leave(onBack)} style={{ width: 44, height: 44, borderRadius: 12, border: "1px solid " + C.line2, background: "transparent", color: C.txt, fontSize: 20, cursor: "pointer" }}>‹</button>
      <span style={{ ...head, fontSize: 22, color: C.txt }}>{name}</span>
    </div>
  );
  const risk = (
    <div style={{ fontSize: 12, color: C.txt2, lineHeight: 1.45, margin: "14px 4px 0" }}>
      {out ? "What you get back depends on the prices at that time. It can be less or more than you put in."
        : "Prices can move while you do this. If the price of OSG changes a lot, LP can be worth less than holding the coins. Do your own research."}
    </div>
  );
  if (!job || !wallet) {
    const p = { C, wallet, polUsd, getReadProvider, onStart: start };
    return (
      <div className="page">
        {title}
        {!wallet ? <div className="card" style={{ fontSize: 13.5, color: C.txt2 }}>Connect your wallet on the Home tab first.</div>
          : out ? <TakeOut {...p} /> : kind === "stake" ? <Stake {...p} />
          : <div className="card" style={{ fontSize: 13.5, color: C.txt2 }}>Nothing in progress for this wallet.</div>}
        {err ? <div role="alert" style={{ fontSize: 13, color: C.red, margin: "10px 4px" }}>{err}</div> : null}
        {risk}
      </div>
    );
  }

  const lpTxt = job.lp ? num(formatUnits(BigInt(job.lp), 18), 4) + " LP" : "";
  let steps, at;
  if (kind === "make") {
    const polIn = job.polGot ? fmt(job.polGot, 1) + " POL" : job.polOut ? "≈ " + fmt(job.polOut, 1) + " POL" : quote ? "≈ " + fmt(quote.out, 1) + " POL" : "";
    const osg = job.osgGot ? fmt(job.osgGot) + " OSG" : "";
    at = local ? (job.src === "pol" ? step - 3 : step < 2 ? step : step - 1) : step <= 2 ? 0 : step - 2;
    const first = job.src === "pol" ? []
      : local ? [
        ["Allow the swap to use your USDT", "1 approval. Only this amount.", payTxt(job)],
        ["Swap USDT to POL", "1 approval, on Polygon.", polIn ? payTxt(job) + " → " + polIn : ""],
      ]
      : [["Bring " + src.name + " to Polygon", "It arrives as POL. " + (src.price ? "1 approval" : "2 approvals") + " in your wallet, on " + src.on + ".", payTxt(job) + (polIn ? " → " + polIn : "")]];
    steps = [
      ...first,
      ["Swap half to OSG", "1 approval, on Polygon.", job.polSwap ? fmt(job.polSwap, 1) + " POL" + (osg ? " → " + osg : "") : job.src === "pol" ? "From your " + payTxt(job) : ""],
      ["Allow the pool to use your OSG", "1 approval. Only this amount.", osg],
      ["Create your LP", "1 approval. The LP comes to your wallet.", done && job.lpGot ? num(formatUnits(BigInt(job.lpGot), 18), 4) + " LP" : ""],
    ];
  } else if (mine) {
    const first = top ? 1 : 0;
    at = step <= 2 ? 0 : step === 5 ? first + 1 : first;
    const polIn = job.polGot ? fmt(job.polGot, 1) + " POL" : job.polOut ? "≈ " + fmt(job.polOut, 1) + " POL" : quote ? "≈ " + fmt(quote.out, 1) + " POL" : "";
    steps = [
      ["Allow the pool to use your OSG", "1 approval. Only this amount.", fmt(job.osgWant) + " OSG"],
      ["Create your LP", "1 approval. The LP comes to your wallet.", done && job.lpGot ? num(formatUnits(BigInt(job.lpGot), 18), 4) + " LP" : "≈ " + fmt(job.osgWant) + " OSG + " + fmt(job.polWant, 1) + " POL"],
    ];
    if (top) steps.unshift(["Get the missing POL", "2 approvals in your wallet, on BNB Chain.", fmt(job.amount) + " USDT" + (polIn ? " → " + polIn : "")]);
  } else if (only) {
    at = step < 2 ? step : 2;
    steps = [
      ["Allow the swap and the pool to use your OSG", "1 approval. Only this amount.", fmt(job.osgAll) + " OSG"],
      ["Sell about half for POL", "1 approval, on Polygon.", job.osgSold ? fmt(job.osgSold) + " OSG → " + fmt(job.polGot, 1) + " POL" : "≈ " + fmt(job.sellEst) + " OSG → " + fmt(job.polEst, 1) + " POL"],
      ["Create your LP", "1 approval. The LP comes to your wallet.", done && job.lpGot ? num(formatUnits(BigInt(job.lpGot), 18), 4) + " LP" : job.osgGot ? "≈ " + fmt(job.osgGot) + " OSG + " + fmt(job.polGot, 1) + " POL" : ""],
    ];
  } else if (out) {
    const osg = job.osgGot ? fmt(job.osgGot) + " OSG" : "≈ " + fmt(job.osgEst) + " OSG";
    const pol = job.polGot ? fmt(job.polGot) + " POL" : "≈ " + fmt(job.polEst) + " POL";
    at = Math.min(step, 4);
    steps = [
      ["Allow your LP to be taken out", "1 approval. Only this amount.", lpTxt],
      ["Take out the LP", "1 approval. OSG and POL come to your wallet.", osg + " + " + pol],
    ];
    if (back)
      steps.push(
        ["Allow the swap to use this OSG", "1 approval. Only this amount.", job.osgGot ? osg : ""],
        ["Swap OSG to POL", "1 approval, on Polygon.", job.polSold ? osg + " → " + fmt(job.polSold, 1) + " POL" : ""],
        ["Send it to BNB Chain as USDT", "1 approval, on Polygon.", job.usdtGot ? fmt(job.polSent, 1) + " POL → " + fmt(job.usdtGot) + " USDT" : job.usdtOut ? fmt(job.polSent, 1) + " POL → ≈ " + fmt(job.usdtOut) + " USDT" : ""],
      );
  } else {
    at = step;
    steps = [
      ["Allow the Miner to use your LP", "1 approval. Only this amount.", lpTxt],
      ["Stake for " + job.days + " days", "1 approval. You cannot take the LP out before the lock ends.", lpTxt],
    ];
  }
  if (done) at = steps.length;
  const waiting = step === waitStep;
  // The bridge cannot be stopped. Forgetting the job is only offered again if it takes very long.
  const onWay = back && waiting && !ended;
  const late = onWay && bridgeSent && Date.now() - (job.sent.bridge.at || 0) > LATE;
  const canRun = !waiting && !busy && (!needsQuote || quote);

  return (
    <div className="page">
      {title}
      <div className="card">
        {steps.map(function (s, i) {
          const ok = i < at, now = i === at, last = i === steps.length - 1;
          return (
            <div key={i} style={{ display: "flex", gap: 12, paddingBottom: last ? 0 : 16, position: "relative" }}>
              {last ? null : <span style={{ position: "absolute", left: 15, top: 34, bottom: 2, width: 2, background: ok ? C.green : C.line2 }} />}
              <span style={{ width: 32, height: 32, borderRadius: "50%", flex: "none", display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 800, fontSize: 14, color: ok ? "#07140D" : now ? "#1A1407" : C.txt2, background: ok ? C.green : now ? C.gold2 : "transparent", border: ok || now ? "none" : "1px solid " + C.line2 }}>{ok ? "✓" : i + 1}</span>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontWeight: 800, fontSize: 15.5, color: ok || now ? C.txt : C.txt2 }}>{s[0]}</div>
                <div style={{ fontSize: 12.5, color: C.txt2, marginTop: 2, lineHeight: 1.4 }}>
                  {now && waiting && !ended ? "On the way. You can close the app and come back" + (back ? "." : " to continue.") : s[1]}
                </div>
                {s[2] ? <div className="mono" style={{ fontSize: 13, color: ok || now ? C.gold1 : C.txt2, marginTop: 4 }}>{s[2]}</div> : null}
              </div>
            </div>
          );
        })}
      </div>

      {done ? (
        <div className="card" style={{ marginTop: 14 }}>
          {kind === "make" || mine || only ? (
            <>
              <div style={{ fontWeight: 800, fontSize: 16, color: C.txt }}>Next: stake it, if you want</div>
              <div style={{ fontSize: 12.5, color: C.txt2, margin: "3px 0 0", lineHeight: 1.45 }}>
                You can lock it for 180, 365 or 540 days. You cannot take the LP out before the lock ends.
              </div>
              <button className="btn-gold" style={{ marginTop: 12 }} onClick={() => finish(() => onOpen("lpstake"))}>Stake it</button>
              <button className="btn-ghost" style={{ marginTop: 8 }} onClick={() => finish(onBack)}>Keep the LP in my wallet</button>
            </>
          ) : out ? (
            <>
              <div style={{ fontSize: 13.5, color: C.txt, lineHeight: 1.45 }}>
                {back ? fmt(job.usdtGot) + " USDT is in your wallet on BNB Chain." : fmt(job.osgGot) + " OSG and " + fmt(job.polGot) + " POL are in your wallet on Polygon."}
              </div>
              <button className="btn-gold" style={{ marginTop: 12 }} onClick={() => finish(onBack)}>Done</button>
            </>
          ) : (
            <>
              <div style={{ fontSize: 13.5, color: C.txt, lineHeight: 1.45 }}>
                {lpTxt + " is locked until " + new Date(job.until * 1000).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) + ". See it in the Miner tab."}
              </div>
              <button className="btn-gold" style={{ marginTop: 12 }} onClick={() => finish(onMiner)}>Open the Miner</button>
              <button className="btn-ghost" style={{ marginTop: 8 }} onClick={() => finish(onBack)}>Done</button>
            </>
          )}
        </div>
      ) : (
        <div className="card" style={{ marginTop: 14 }}>
          {needsQuote ? (
            <>
              {back ? <Row C={C} k="Sent from Polygon" v={"≈ " + fmt(BigInt(job.polEst) + BigInt(job.sellEst), 1) + " POL"} /> : <Row C={C} k={"Sent from " + src.on} v={payTxt(job)} />}
              <Row C={C} k="You will receive" v={quote ? "≈ " + fmt(quote.out, back ? 2 : 1) + (back ? " USDT" : " POL") : err ? "—" : "Loading…"} c={C.gold1} />
              {!back ? <Row C={C} k="Smallest you can receive" v={quote ? fmt(quote.min, 1) + " POL" : "—"} /> : null}
              {quote ? <Row C={C} k="Bridge cost and price gap" v={"≈ $" + num(Math.max(0, Number(formatUnits(quote.sent, 18)) * (back ? polUsd : quote.usd) - Number(formatUnits(quote.out, 18)) * (back ? 1 : polUsd)))} /> : null}
              {quote && !back && quote.fee > 0n ? <Row C={C} k={"Bridge fee in " + src.gas} v={num(formatUnits(quote.fee, 18), 6) + " " + src.gas} /> : null}
              {quote && quote.net > 0n ? <Row C={C} k="Ethereum network fee" v={"up to about $" + num(toNum(quote.net) * quote.ethUsd)} /> : null}
              {quote && quote.secs > 0 ? <Row C={C} k="Usual time" v={quote.secs < 90 ? "about " + quote.secs + " seconds" : "about " + Math.ceil(quote.secs / 60) + " minutes"} /> : null}
              {back ? <div style={{ fontSize: 12.5, color: C.txt2, lineHeight: 1.45, margin: "4px 0" }}>The bridge price is taken again at step 5, so the final amount can differ a little.</div> : null}
            </>
          ) : null}
          {ended ? <div role="alert" style={{ fontSize: 13, color: C.red, lineHeight: 1.45 }}>{ended}</div> : null}
          {err ? <div role="alert" style={{ fontSize: 13, color: C.red, lineHeight: 1.45, margin: "6px 0" }}>{err}</div> : null}
          {waiting ? (
            !ended ? <div style={{ fontSize: 13.5, color: C.txt, lineHeight: 1.45 }}>{back ? "Your USDT is on the way. You can close the app. It will still arrive in your wallet on BNB Chain." : "Waiting for your POL to arrive on Polygon."}{" It usually takes less than 2 minutes. This page checks by itself."}</div> : null
          ) : needsQuote && !quote && err ? (
            <button className="btn-gold" style={{ marginTop: 8 }} onClick={askQuote}>Try again</button>
          ) : (
            <button className="btn-gold" disabled={!canRun} style={{ marginTop: 8, opacity: canRun ? 1 : 0.6 }} onClick={run}>
              {busy || ((step === 0 || (mine && !top) || job.src === "pol") && !job.sent ? "Start" : "Continue")}
            </button>
          )}
          {bridgeSent && job.sent.bridge.hash ? (
            <a href={link || "https://scan.li.fi/tx/" + job.sent.bridge.hash} target="_blank" rel="noopener noreferrer" style={{ display: "block", textAlign: "center", fontSize: 13, fontWeight: 700, color: C.gold1, padding: "14px 0 6px" }}>See the transfer ↗</a>
          ) : null}
          {onWay ? null : <div style={{ borderTop: "1px solid " + C.line, marginTop: 10, paddingTop: 10, fontSize: 12.5, color: C.txt2, lineHeight: 1.45 }}>
            {kind === "stake" ? "Until you confirm step 2, the LP stays in your own wallet."
              : "After each step the coins are in your own wallet" + (waiting ? ", except while the bridge is moving them" : "") + ". You can stop and continue later on this device."}
          </div>}
          {onWay ? <button className="btn-ghost" style={{ marginTop: 10 }} onClick={() => leave(onBack)}>Go to Home</button> : null}
          {!busy && (!onWay || late) ? (
            asking ? (
              <div style={{ marginTop: 10 }}>
                <div style={{ fontSize: 13, color: C.txt, lineHeight: 1.45 }}>
                  {(kind === "make" && !local) || top ? (bridgeSent ? "The app will forget this progress. Coins that arrived stay in your wallet, and you can finish by hand under Add liquidity in the Miner." : "Cancel this LP? Nothing has been sent to the bridge.")
                    : onWay ? "This takes longer than usual. The app will forget this progress, but the transfer goes on. Open the transfer page first and keep its link."
                    : sentAny ? "The app will forget this progress. What you have at this point stays in your wallet." : "Cancel? Nothing has been sent."}
                </div>
                <button className="btn-ghost" style={{ marginTop: 8 }} onClick={() => finish(onBack)}>Yes, stop here</button>
                <button className="btn-ghost" style={{ marginTop: 8 }} onClick={() => setAsking(false)}>Go back</button>
              </div>
            ) : (
              <button className="btn-ghost" style={{ marginTop: 10 }} onClick={() => setAsking(true)}>{sentAny ? "Stop here" : "Cancel"}</button>
            )
          ) : null}
        </div>
      )}
      {risk}
    </div>
  );
}
