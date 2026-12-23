import { useState, useEffect, useRef } from "react";
import { formatUnits, parseUnits } from "ethers";
import {
  MIN_USDT, MAX_USDT, POLYGON_ID, readBsc, loadJob, saveJob, clearJob, getQuote, checkQuote, reserves, plan, lpFor, minLp,
  stepApproveUsdt, stepBridge, bridgeStatus, stepSwap, stepApproveOsg, stepAdd, signerOn, Stop,
} from "./makeLpSteps.js";

/* ══════════════════════════════════════════════════════════
   Make LP from USDT on BNB Chain.
   MakeLpCard  -- the box in the Home price card.
   MakeLpPage  -- the four steps, with progress that survives a reload.
   All chain work and safety checks are in makeLpSteps.js.

   Closed to members until the owner has tested it with a small amount:
   it shows only on a device that opened the app once with ?makelp=test
   (?makelp=off hides it again). To open it, set OPEN to true.
   ══════════════════════════════════════════════════════════ */
const OPEN = false;
export function makeLpOn() {
  if (OPEN) return true;
  try {
    const v = new URLSearchParams(window.location.search).get("makelp");
    if (v === "test") localStorage.setItem("osg:makelp:test", "1");
    if (v === "off") localStorage.removeItem("osg:makelp:test");
    return localStorage.getItem("osg:makelp:test") === "1";
  } catch (e) {
    return false;
  }
}

const head = { fontFamily: "'Bricolage Grotesque',sans-serif", fontWeight: 800 };
const num = (v, d) => Number(v).toLocaleString("en-US", { maximumFractionDigits: d === undefined ? 2 : d });
const fmt = (wei, d) => num(formatUnits(BigInt(wei || 0), 18), d);
// Rounded down, so "Max" is never more than the wallet holds.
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

export function MakeLpCard({ C, wallet, polUsd, getReadProvider, onConnect, onOpen, onHaveLp }) {
  const [amt, setAmt] = useState("");
  const [bal, setBal] = useState(null);
  const [balErr, setBalErr] = useState(false);
  const [rv, setRv] = useState(null);
  const [min, setMin] = useState(null);     // LP the shortest lock needs, and what the amount makes
  const job = wallet ? loadJob(wallet) : null;

  useEffect(function () {
    let alive = true;
    setBal(null);
    setBalErr(false);
    if (wallet)
      readBsc(wallet).then((b) => alive && setBal(b)).catch(() => alive && setBalErr(true));
    reserves(getReadProvider()).then((r) => alive && setRv(r)).catch(() => {});
    return function () { alive = false; };
  }, [wallet]);

  const wei = parseAmt(amt);
  const usd = Number(formatUnits(wei, 18));
  const pol = wei > 0n && polUsd > 0 ? parseUnits(Math.max(0, usd / polUsd).toFixed(6), 18) : 0n;
  const pl = pol > 0n && rv ? plan(pol, rv) : null;

  useEffect(function () {
    let alive = true;
    setMin(null);
    if (!pl) return;
    const id = setTimeout(function () {
      const read = getReadProvider();
      Promise.all([minLp(read), lpFor(read, pl.rest)]).then((x) => alive && setMin(x[1] < (x[0] * 105n) / 100n)).catch(() => {});
    }, 500);
    return function () { alive = false; clearTimeout(id); };
  }, [amt, rv, polUsd]);

  let stop = "";
  if (amt && wei === 0n) stop = "Enter a number, for example 100.";
  else if (wei > 0n && usd < MIN_USDT) stop = "The smallest amount is " + MIN_USDT + " USDT.";
  else if (usd > MAX_USDT) stop = "The limit is " + MAX_USDT + " USDT at a time.";
  else if (bal && wei > bal.usdt) stop = "This is more USDT than you have on BNB Chain.";
  else if (bal && wei > 0n && bal.bnb === 0n) stop = "You need a little BNB in this wallet for the network fee.";
  else if (pl && pl.impact > 0.05) stop = "This amount would move the OSG price by more than 5%. Use a smaller amount.";
  const ready = wallet && bal && wei > 0n && pl && !stop;
  const gb = "1px solid var(--k-rgba_233_185_73_35, rgba(233,185,73,.35))";

  return (
    <div id="makelp" style={{ marginTop: 12, border: gb, background: "var(--k-rgba_233_185_73_06, rgba(233,185,73,.06))", borderRadius: 16, padding: "14px 12px 12px" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
        <span style={{ ...head, fontSize: 19, color: C.txt }}>Make LP</span>
        <span style={{ fontSize: 12, color: C.txt2 }}>OSG / POL on Polygon</span>
      </div>
      {job && job.step < 6 ? (
        <>
          <div style={{ fontSize: 13, color: C.txt2, margin: "8px 0 0", lineHeight: 1.45 }}>
            You have an LP in progress: {fmt(job.amount)} USDT from BNB Chain.
          </div>
          <button className="btn-gold" style={{ marginTop: 12 }} onClick={onOpen}>Continue your LP</button>
        </>
      ) : (
        <>
          <div style={{ fontSize: 12, fontWeight: 700, color: C.txt2, margin: "10px 0 6px" }}>Pay with USDT on BNB Chain</div>
          <div style={{ background: C.bg, border: "1px solid " + C.line2, borderRadius: 14, padding: "11px 12px", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
            <div style={{ minWidth: 0, flex: 1 }}>
              <input
                aria-label="USDT amount" inputMode="decimal" placeholder="0" value={amt}
                onChange={(e) => setAmt(e.target.value.replace(/,/g, ".").replace(/[^0-9.]/g, ""))}
                style={{ ...head, width: "100%", fontSize: 28, lineHeight: 1, color: C.txt, background: "transparent", border: 0, outline: "none", padding: 0 }}
              />
              <div style={{ fontSize: 12, color: C.txt2, marginTop: 6 }}>
                {!wallet ? "Connect to see your balance" : bal ? "You have " + fmt(bal.usdt) + " USDT" : balErr ? "Your BNB Chain balance did not load" : "Reading your balance…"}
              </div>
            </div>
            {bal && bal.usdt > 0n ? (
              <button
                onClick={() => {
                  const cap = parseUnits(String(MAX_USDT), 18), b = down2(bal.usdt);
                  setAmt(formatUnits(b > cap ? cap : b, 18).replace(/\.0$/, ""));
                }}
                style={{ fontSize: 13, fontWeight: 800, color: C.gold1, border: gb, background: "transparent", borderRadius: 30, padding: "8px 14px", minHeight: 40, cursor: "pointer", fontFamily: "inherit" }}
              >Max</button>
            ) : null}
          </div>
          {pl && !stop ? (
            <div style={{ marginTop: 8 }}>
              <Row C={C} k="Goes into the pool" v={"≈ " + fmt(pl.osg) + " OSG + " + fmt(pl.rest, 0) + " POL"} c={C.gold1} />
              <Row C={C} k="Price change from your swap" v={"≈ " + num(pl.impact * 100, 1) + "%"} />
              <Row C={C} k="Bridge fee" v="shown on the next screen" />
            </div>
          ) : null}
          {stop ? <div role="alert" style={{ fontSize: 12.5, color: C.red, marginTop: 8, lineHeight: 1.4 }}>{stop}</div> : null}
          {min && !stop ? (
            <div style={{ fontSize: 12.5, color: C.txt2, marginTop: 8, lineHeight: 1.4 }}>
              This makes less LP than the 180 and 540 day Miner accepts. Use a larger amount if you plan to stake there.
            </div>
          ) : null}
          {!wallet ? (
            <button className="btn-gold" style={{ marginTop: 10 }} onClick={onConnect}>Connect wallet</button>
          ) : (
            <button
              className="btn-gold" style={{ marginTop: 10, opacity: ready ? 1 : 0.5 }} disabled={!ready}
              onClick={() => {
                try {
                  saveJob(wallet, { v: 1, step: 0, amount: wei.toString(), at: Date.now() });
                } catch (e) {
                  setBalErr(true);
                  return;
                }
                onOpen();
              }}
            >See the 4 steps</button>
          )}
          <button className="btn-ghost" style={{ marginTop: 8 }} onClick={onHaveLp}>I already have LP</button>
          <div style={{ fontSize: 11.5, color: C.txt2, marginTop: 10, lineHeight: 1.45 }}>
            The transfer between chains is done by LI.FI, an outside service. Your wallet address and the amount are sent to it.
          </div>
        </>
      )}
    </div>
  );
}

const WAITS = [15000, 15000, 20000, 30000];

export function MakeLpPage({ C, wallet, polUsd, getReadProvider, errText, onBack, onMiner }) {
  const [job, setJob] = useState(() => loadJob(wallet));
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
  const step = job ? job.step : -1;
  const bridgeSent = !!(job && job.sent && job.sent.bridge);

  // A real quote, once, before anything is signed.
  const askQuote = function () {
    setErr("");
    setQuote(null);
    const amount = BigInt(job.amount);
    getQuote(wallet, amount)
      .then((q) => {
        const ok = checkQuote(q, wallet, amount, polUsd);
        if (alive.current) setQuote({ ...ok, secs: Number((q.estimate || {}).executionDuration || 0) });
      })
      .catch((e) => alive.current && setErr(e instanceof Stop ? e.message : "The bridge price did not load. Try again."));
  };
  useEffect(function () {
    if (job && step < 2 && !bridgeSent && polUsd > 0 && !quote) askQuote();
  }, [polUsd > 0]);

  // Watching the transfer. Only looks; it never sends anything.
  useEffect(function () {
    if (step !== 2) return;
    let on = true, id = 0, n = 0;
    const look = async function () {
      let s = { state: "wait" };
      try {
        s = await bridgeStatus(loadJob(wallet));
      } catch (e) {}
      if (!on) return;
      if (s.link) setLink(s.link);
      if (s.state === "done") {
        ctx.save(Object.assign({}, loadJob(wallet), { polGot: s.amount.toString(), step: 3 }));
        return;
      }
      if (s.state !== "wait") {
        setEnded(
          s.state === "refunded" ? "The bridge could not finish and has returned your coins. Check your wallet on BNB Chain."
          : s.state === "other" ? "The transfer finished, but a different coin arrived. Check your wallet and the transfer page before you do anything else."
          : "The bridge reports that this transfer failed. Open the transfer page to see where your coins are.");
        return;
      }
      id = setTimeout(look, WAITS[Math.min(n++, WAITS.length - 1)]);
    };
    look();
    return function () { on = false; clearTimeout(id); };
  }, [step]);

  async function run() {
    if (lock.current) return;
    lock.current = true;
    setErr("");
    try {
      const go = async (from, label, fn) => {
        if (ctx.job().step !== from) return;
        if (alive.current) setBusy(label);
        await fn(ctx);
      };
      await go(0, "Allow USDT in your wallet", stepApproveUsdt);
      await go(1, "Confirm the transfer in your wallet", stepBridge);
      await go(3, "Confirm the swap in your wallet", stepSwap);
      await go(4, "Allow OSG in your wallet", stepApproveOsg);
      await go(5, "Confirm the LP in your wallet", stepAdd);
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

  const title = (txt) => (
    <div style={{ display: "flex", alignItems: "center", gap: 10, margin: "4px 0 14px" }}>
      <button aria-label="Back" onClick={() => leave(onBack)} style={{ width: 44, height: 44, borderRadius: 12, border: "1px solid " + C.line2, background: "transparent", color: C.txt, fontSize: 20, cursor: "pointer" }}>‹</button>
      <span style={{ ...head, fontSize: 22, color: C.txt }}>{txt}</span>
    </div>
  );
  if (!job)
    return (
      <div className="page">
        {title("Make LP")}
        <div className="card" style={{ fontSize: 13.5, color: C.txt2 }}>Nothing in progress for this wallet.</div>
      </div>
    );

  const done = step === 6;
  const at = done ? 4 : step <= 2 ? 0 : step - 2;
  const usdt = fmt(job.amount) + " USDT";
  const polIn = job.polGot ? fmt(job.polGot, 1) + " POL" : job.polOut ? "≈ " + fmt(job.polOut, 1) + " POL" : quote ? "≈ " + fmt(quote.out, 1) + " POL" : "";
  const osg = job.osgGot ? fmt(job.osgGot) + " OSG" : "";
  const steps = [
    ["Bring USDT to Polygon", "It arrives as POL. 2 approvals in your wallet, on BNB Chain.", usdt + (polIn ? " → " + polIn : "")],
    ["Swap half to OSG", "1 approval, on Polygon.", job.polSwap ? fmt(job.polSwap, 1) + " POL" + (osg ? " → " + osg : "") : ""],
    ["Allow the pool to use your OSG", "1 approval. Only this amount.", osg],
    ["Create your LP", "1 approval. The LP comes to your wallet.", done && job.lpGot ? num(formatUnits(BigInt(job.lpGot), 18), 4) + " LP" : ""],
  ];
  const waiting = step === 2;
  const canRun = !waiting && !busy && (step >= 3 || bridgeSent || quote);

  return (
    <div className="page">
      {title(done ? "Your LP is ready" : "Make LP")}
      <div className="card">
        {steps.map(function (s, i) {
          const ok = i < at, now = i === at;
          return (
            <div key={i} style={{ display: "flex", gap: 12, paddingBottom: i < 3 ? 16 : 0, position: "relative" }}>
              {i < 3 ? <span style={{ position: "absolute", left: 15, top: 34, bottom: 2, width: 2, background: ok ? C.green : C.line2 }} /> : null}
              <span style={{ width: 32, height: 32, borderRadius: "50%", flex: "none", display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 800, fontSize: 14, color: ok ? "#07140D" : now ? "#1A1407" : C.txt2, background: ok ? C.green : now ? C.gold2 : "transparent", border: ok || now ? "none" : "1px solid " + C.line2 }}>{ok ? "✓" : i + 1}</span>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontWeight: 800, fontSize: 15.5, color: ok || now ? C.txt : C.txt2 }}>{s[0]}</div>
                <div style={{ fontSize: 12.5, color: C.txt2, marginTop: 2, lineHeight: 1.4 }}>
                  {now && waiting && !ended ? "On the way. You can close the app and come back to continue." : s[1]}
                </div>
                {s[2] ? <div className="mono" style={{ fontSize: 13, color: ok || now ? C.gold1 : C.txt2, marginTop: 4 }}>{s[2]}</div> : null}
              </div>
            </div>
          );
        })}
      </div>

      {done ? (
        <div className="card" style={{ marginTop: 14 }}>
          <div style={{ fontWeight: 800, fontSize: 16, color: C.txt }}>Next: stake it in the Miner</div>
          <div style={{ fontSize: 12.5, color: C.txt2, margin: "3px 0 0", lineHeight: 1.45 }}>
            You can lock it for 180, 365 or 540 days. You cannot take the LP out before the lock ends.
          </div>
          <button className="btn-gold" style={{ marginTop: 12 }} onClick={() => leave(() => { clearJob(wallet); onMiner(); })}>Open the Miner</button>
          <button className="btn-ghost" style={{ marginTop: 8 }} onClick={() => leave(() => { clearJob(wallet); onBack(); })}>Keep the LP in my wallet</button>
        </div>
      ) : (
        <div className="card" style={{ marginTop: 14 }}>
          {step < 2 && !bridgeSent ? (
            <>
              <Row C={C} k="Sent from BNB Chain" v={usdt} />
              <Row C={C} k="You will receive" v={quote ? "≈ " + fmt(quote.out, 1) + " POL" : err ? "—" : "Loading…"} c={C.gold1} />
              <Row C={C} k="Smallest you can receive" v={quote ? fmt(quote.min, 1) + " POL" : "—"} />
              {quote ? <Row C={C} k="Bridge cost and price gap" v={"≈ $" + num(Math.max(0, Number(formatUnits(BigInt(job.amount), 18)) - Number(formatUnits(quote.out, 18)) * polUsd))} /> : null}
              {quote && quote.value > 0n ? <Row C={C} k="Bridge fee in BNB" v={num(formatUnits(quote.value, 18), 6) + " BNB"} /> : null}
              {quote && quote.secs > 0 ? <Row C={C} k="Usual time" v={quote.secs < 90 ? "about " + quote.secs + " seconds" : "about " + Math.ceil(quote.secs / 60) + " minutes"} /> : null}
            </>
          ) : null}
          {ended ? <div role="alert" style={{ fontSize: 13, color: C.red, lineHeight: 1.45 }}>{ended}</div> : null}
          {err ? <div role="alert" style={{ fontSize: 13, color: C.red, lineHeight: 1.45, margin: "6px 0" }}>{err}</div> : null}
          {waiting ? (
            !ended ? <div style={{ fontSize: 13.5, color: C.txt, lineHeight: 1.45 }}>Waiting for your POL to arrive on Polygon.</div> : null
          ) : !quote && !bridgeSent && step < 2 && err ? (
            <button className="btn-gold" style={{ marginTop: 8 }} onClick={askQuote}>Try again</button>
          ) : (
            <button className="btn-gold" disabled={!canRun} style={{ marginTop: 8, opacity: canRun ? 1 : 0.6 }} onClick={run}>
              {busy || (step === 0 && !job.sent ? "Start" : "Continue")}
            </button>
          )}
          {bridgeSent && job.sent.bridge.hash ? (
            <a href={link || "https://scan.li.fi/tx/" + job.sent.bridge.hash} target="_blank" rel="noopener noreferrer" style={{ display: "block", textAlign: "center", fontSize: 13, fontWeight: 700, color: C.gold1, padding: "14px 0 6px" }}>See the transfer ↗</a>
          ) : null}
          <div style={{ borderTop: "1px solid " + C.line, marginTop: 10, paddingTop: 10, fontSize: 12.5, color: C.txt2, lineHeight: 1.45 }}>
            {"After each step the coins are in your own wallet" + (waiting ? ", except while the bridge is moving them" : "") + ". You can stop and continue later on this device."}
          </div>
          {!busy ? (
            asking ? (
              <div style={{ marginTop: 10 }}>
                <div style={{ fontSize: 13, color: C.txt, lineHeight: 1.45 }}>
                  {bridgeSent ? "The app will forget this progress. Coins that arrived stay in your wallet, and you can finish by hand under Add liquidity in the Miner." : "Cancel this LP? Nothing has been sent to the bridge."}
                </div>
                <button className="btn-ghost" style={{ marginTop: 8 }} onClick={() => leave(() => { clearJob(wallet); onBack(); })}>Yes, stop here</button>
                <button className="btn-ghost" style={{ marginTop: 8 }} onClick={() => setAsking(false)}>Go back</button>
              </div>
            ) : (
              <button className="btn-ghost" style={{ marginTop: 10 }} onClick={() => setAsking(true)}>{bridgeSent ? "Stop here" : "Cancel"}</button>
            )
          ) : null}
        </div>
      )}
      <div style={{ fontSize: 12, color: C.txt2, lineHeight: 1.45, margin: "14px 72px 0 4px" }}>
        Prices can move while you do this. If the price of OSG changes a lot, LP can be worth less than holding the coins. Do your own research.
      </div>
    </div>
  );
}
