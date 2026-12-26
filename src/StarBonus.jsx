import { useState, useEffect } from "react";
import { formatUnits } from "ethers";
import { readStar, readLegs, nextMove, legsFor, dayStart, starContract, DAY } from "./starSteps.js";

/* ══════════════════════════════════════════════════════════
   Star bonus S1-S5 on the Referral page.
   useStar   -- this wallet's Star figures, for the card and "My rewards".
   StarCard  -- the Star, the three legs, and the Prove / Renew button.
   Chain reads and rules are in starSteps.js.

   OPEN is off until the launch: only a device that opened the app once
   with ?star=test sees any of this (?star=off hides it again).
   ══════════════════════════════════════════════════════════ */
const OPEN = false;
export function starOn() {
  try {
    const v = new URLSearchParams(window.location.search).get("star");
    if (v === "test") localStorage.setItem("osg:star:test", "1");
    if (v === "off") localStorage.removeItem("osg:star:test");
    return OPEN || localStorage.getItem("osg:star:test") === "1";
  } catch (e) {
    return OPEN;
  }
}

const num = (v, d) => Number(v).toLocaleString("en-US", { maximumFractionDigits: d === undefined ? 2 : d });
const osg = (wei, d) => num(formatUnits(BigInt(wei || 0), 18), d);
const short = (a) => a.slice(0, 6) + "…" + a.slice(-4);
const when = (ms) => new Date(ms).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true });
const mono = { fontFamily: "'JetBrains Mono',monospace" };
const line = "1px solid var(--k-rgba_255_255_255_07, rgba(255,255,255,.07))";
const RULE = ["You at R1, and an R1 in 3 legs", "An S1 in each of 3 legs", "An S2 in each of 3 legs", "An S3 in each of 3 legs", "An S4 in each of 3 legs"];

/** { on, info, error, reload }. info is null while reading. */
export function useStar(wallet, getReadProvider) {
  const on = starOn();
  const [state, setState] = useState({ info: null, error: false });
  const [tick, setTick] = useState(0);
  useEffect(function () {
    let alive = true;
    if (!on || !wallet) { setState({ info: null, error: false }); return; }
    readStar(getReadProvider(), wallet)
      .then((info) => alive && setState({ info: { ...info, wallet }, error: false }))
      .catch(() => alive && setState((s) => ({ info: s.info && s.info.wallet === wallet ? s.info : null, error: true })));
    return function () { alive = false; };
  }, [wallet, on, tick]);
  const info = state.info && state.info.wallet === wallet ? state.info : null;
  return { on, info, error: state.error, reload: () => setTick((n) => n + 1) };
}

function StarBadge({ n, size, lit }) {
  const id = "sg" + n + size + (lit ? "l" : "d");
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" aria-hidden="true" style={{ flex: "none" }}>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={lit ? "#FBE09A" : "#4a4a58"} />
          <stop offset=".5" stopColor={lit ? "#E9B949" : "#33333f"} />
          <stop offset="1" stopColor={lit ? "#B07F22" : "#26262f"} />
        </linearGradient>
      </defs>
      <path d="M50 5 63.5 36 97 39 71.5 61 79.5 94 50 76 20.5 94 28.5 61 3 39 36.5 36Z" fill={"url(#" + id + ")"} stroke={lit ? "#FFE9AE" : "#5a5a68"} strokeWidth="2.5" strokeLinejoin="round" />
      <text x="50" y="63" textAnchor="middle" fontSize="27" fontWeight="800" fill={lit ? "#1A1407" : "#a5a5b2"} style={{ fontFamily: "'Bricolage Grotesque',sans-serif" }}>{"S" + n}</text>
    </svg>
  );
}

function LegRow({ C, ok, mark, title, addr, note }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "9px 0", borderTop: line }}>
      <span aria-hidden="true" style={{ width: 22, height: 22, flex: "none", borderRadius: "50%", display: "grid", placeItems: "center", fontSize: 12, fontWeight: 700, background: ok ? C.green : "transparent", color: ok ? "#06210f" : C.txt3, border: ok ? "none" : "1px solid " + C.line2 }}>{ok ? "✓" : mark}</span>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 13, fontWeight: 700, color: C.txt }}>{title}</div>
        {addr ? <div style={{ ...mono, fontSize: 11, color: C.txt3 }}>{short(addr)}</div> : null}
      </div>
      <span style={{ fontSize: 12.5, fontWeight: 700, color: ok ? C.green : C.txt3, textAlign: "right", maxWidth: "52%" }}>{note}</span>
    </div>
  );
}

const rankNote = (x) => (x.active ? "R" + x.rank + " active" : x.expired ? "R" + x.rank + " needs renewing" : x.lowStake ? "R" + x.rank + ", stake too low" : "No rank yet");

/** The three leg lines for Star n: legs that count first, then the closest others. */
function legLines(n, legs) {
  const good = legsFor(n, legs).slice(0, 3).map((x) => ({ ok: true, addr: x.addr, note: n === 1 ? rankNote(x) : "S" + x.star + " active" }));
  const used = new Set(legsFor(n, legs).map((x) => x.addr));
  const rest = legs
    .filter((l) => ![...l.ranks, ...l.stars].some((x) => used.has(x.addr) && legsFor(n, [l]).length))
    .map((l) => {
      const s = l.stars.slice().sort((a, b) => b.star - a.star)[0];
      const r = l.ranks.slice().sort((a, b) => Number(b.active) - Number(a.active) || b.rank - a.rank)[0];
      if (n > 1 && s) return { ok: false, addr: s.addr, note: "S" + s.star + ", needs S" + (n - 1), w: 10 + s.star };
      if (r) return { ok: false, addr: r.addr, note: n === 1 ? rankNote(r) : "R" + r.rank + ", needs S" + (n - 1), w: r.active ? 2 : 1 };
      return null;
    })
    .filter(Boolean)
    .sort((a, b) => b.w - a.w);
  const out = good.concat(rest).slice(0, 3);
  while (out.length < 3) out.push({ ok: false, addr: "", note: n === 1 ? "Needs an R1" : "Needs an S" + (n - 1) });
  return out;
}

export function StarCard({ C, wallet, star, getReadProvider, ensureReady, sendChecked, failText, showToast }) {
  const [team, setTeam] = useState(null);      // { legs, cut }
  const [looking, setLooking] = useState(false);
  const [lost, setLost] = useState(false);
  const [busy, setBusy] = useState(false);
  const [tick, setTick] = useState(0);
  const info = star.info;
  const hasStar = Boolean(info && info.mine.active);
  const [asked, setAsked] = useState(false);
  // Reading a whole team costs many calls, so it runs by itself only for a
  // wallet that can hold a Star now; others ask for it with a button.
  const auto = Boolean(info && (info.own.rank > 0 || hasStar));
  const go = Boolean(info) && (auto || asked);

  useEffect(function () { setTeam(null); setAsked(false); setLost(false); }, [wallet]);
  useEffect(function () {
    if (!go) return;
    let alive = true;
    setLooking(true);
    setLost(false);
    readLegs(getReadProvider(), wallet, info)
      .then((t) => alive && setTeam(t))
      .catch(() => alive && setLost(true))
      .finally(() => alive && setLooking(false));
    return function () { alive = false; };
  }, [go, wallet, tick]);

  if (!star.on || !wallet) return null;
  const box = (body) => <div className="card" id="star" style={{ marginTop: 14 }}><div className="sec">Star bonus</div>{body}</div>;
  const small = { fontSize: 11.5, color: C.txt3, lineHeight: 1.6 };
  if (!info)
    return box(star.error
      ? <div style={{ fontSize: 13, color: C.txt2 }}>Could not read your Star just now.<button className="btn-ghost" style={{ marginTop: 10, minHeight: 44 }} onClick={star.reload}>Try again</button></div>
      : <div aria-busy="true"><div className="skel" style={{ height: 60, marginTop: 10, borderRadius: 14 }} /><div className="skel" style={{ height: 44, marginTop: 12, borderRadius: 14 }} /></div>);

  const move = team ? nextMove(info, team.legs) : null;
  const now = hasStar ? info.mine.star : 0;
  const rate = (n) => osg(info.rates[n], 0);
  const goalNo = move ? (move.goal ? move.goal.n : 0) : Math.min(5, now + 1);
  const shown = now || (goalNo || 1);
  const ends = hasStar ? dayStart(info, info.mine.endDay) : 0;
  const left = ends - Date.now();
  const leftTxt = left >= DAY * 1000 ? Math.floor(left / 864e5) + (left < 2 * 864e5 ? " day" : " days") + " left." : Math.max(1, Math.ceil(left / 36e5)) + " h left.";
  const soon = hasStar && left < 3 * DAY * 1000;

  async function prove(plan) {
    const signer = await ensureReady();
    if (!signer) return;
    setBusy(true);
    const stage = {};
    try {
      // Fresh figures: a rank may have run out since the page was opened.
      const p = getReadProvider();
      const fi = await readStar(p, wallet), ft = await readLegs(p, wallet, fi);
      const m = nextMove(fi, ft.legs);
      const pick = [m.prove, m.renew].find((x) => x && x.n === plan.n);
      setTeam(ft);
      if (!pick) {
        showToast("ℹ️ Something changed in your legs. Look at the list again. Nothing was sent.");
      } else {
        showToast((plan.n === now ? "Renewing" : "Proving") + " Star " + pick.n + "…");
        await sendChecked(starContract(signer), "proveStar", [pick.n, pick.use.map((x) => x.addr)], stage);
        showToast("⭐ Star " + pick.n + " is proved. It earns from " + when(dayStart(fi, fi.today + 1)) + " until " + when(dayStart(fi, pick.endDay)) + ".");
      }
    } catch (e) {
      showToast("❌ " + (await failText(e, "The Star could not be proved", stage.fn ? stage : null, wallet)));
    }
    setBusy(false);
    star.reload();
    setTick((n) => n + 1);
  }

  const off = busy || looking || info.paused;
  const goal = move && move.goal;
  const lines = team && goalNo ? legLines(goalNo, team.legs) : null;
  // Who has to renew a rank first, when a renewal would not last longer.
  const holds = soon && move && move.again && !move.renew
    ? (now === 1 ? [{ ...info.own, me: true }] : []).concat(move.again.use).filter((x) => x.endDay <= info.mine.endDay)
    : [];

  return box(
    <>
      <div style={{ display: "flex", alignItems: "center", gap: 14, marginTop: 4 }}>
        <StarBadge n={shown} size={68} lit={now > 0} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 16, fontWeight: 800, color: C.txt }}>
            {now ? "Star " + now : move && move.prove ? "Ready for Star " + move.prove.n : "No Star yet"}
            {now ? <span style={{ marginLeft: 9, fontSize: 12.5, color: C.green }}>Active</span> : null}
          </div>
          <div style={{ fontSize: 12.5, color: C.txt2, marginTop: 3, lineHeight: 1.5 }}>
            {now
              ? info.mine.fromDay > info.today
                ? "Earning starts " + when(dayStart(info, info.mine.fromDay)) + ", up to " + rate(now) + " OSG a day"
                : "Earning up to " + rate(now) + " OSG a day"
              : "Up to " + rate(shown) + " OSG a day, on top of your rank bonus."}
          </div>
        </div>
      </div>

      {info.paused ? <div style={{ fontSize: 12.5, color: C.gold1, marginTop: 12, lineHeight: 1.5 }}>The Star bonus is paused right now. What you have earned stays safe.</div> : null}

      {hasStar ? (
        <div style={{ marginTop: 14, padding: "12px 14px", borderRadius: 12, background: "var(--k-rgba_255_255_255_0_035, rgba(255,255,255,0.035))" }}>
          <div style={{ fontSize: 12.5, color: soon ? C.gold1 : C.txt2, lineHeight: 1.6 }}>
            <b>{leftTxt}</b> Renew before {when(ends)}, or the bonus stops.
          </div>
          {move && move.renew ? (
            <button className={soon ? "btn-gold" : "btn-ghost"} style={{ marginTop: 10, minHeight: 44 }} disabled={off} onClick={() => prove(move.renew)}>
              {busy ? "Working…" : "Renew Star " + now}
            </button>
          ) : null}
          {move && move.renew ? <div style={{ ...small, marginTop: 6 }}>Renewing now keeps it until {when(dayStart(info, move.renew.endDay))}.</div> : null}
          {holds.length && now === 1 ? (
            <div style={{ ...small, marginTop: 6 }}>To renew for longer, press Keep rank active first: {holds.map((x) => (x.me ? "you" : short(x.addr))).join(", ")}.</div>
          ) : holds.length ? (
            <div style={{ ...small, marginTop: 6 }}>To renew for longer, these legs renew their Star first: {holds.map((x) => short(x.addr)).join(", ")}.</div>
          ) : null}
        </div>
      ) : null}

      {!go ? (
        <button className="btn-ghost" style={{ marginTop: 14, minHeight: 44 }} onClick={() => setAsked(true)}>Check my 3 legs</button>
      ) : looking && !team ? (
        <div style={{ marginTop: 14 }} aria-busy="true"><div style={{ fontSize: 12.5, color: C.txt2 }}>Looking through your team…</div><div className="skel" style={{ height: 96, marginTop: 10, borderRadius: 12 }} /></div>
      ) : lost && !team ? (
        <div style={{ marginTop: 14, fontSize: 12.5, color: C.txt2 }}>Could not read your team just now.<button className="btn-ghost" style={{ marginTop: 10, minHeight: 44 }} onClick={() => setTick((n) => n + 1)}>Try again</button></div>
      ) : null}

      {lines ? (
        <div style={{ marginTop: 14 }}>
          {now ? <div style={{ fontSize: 12.5, color: C.txt2, marginBottom: 6 }}>Next: <b style={{ color: C.purple }}>Star {goalNo}</b>, up to {rate(goalNo)} OSG a day</div> : null}
          {goalNo === 1 ? <LegRow C={C} ok={info.own.active} mark="•" title="You" note={rankNote(info.own)} /> : null}
          {lines.map((l, i) => <LegRow key={i} C={C} ok={l.ok} mark={i + 1} title={"Leg " + (i + 1)} addr={l.addr} note={l.note} />)}
          {goal && goal.short ? (
            <div style={{ fontSize: 12, color: C.gold1, marginTop: 8, lineHeight: 1.6 }}>One of these runs out within a day. Renew it first, then prove your Star.</div>
          ) : null}
          {move.prove ? (
            <>
              <button className="btn-gold" style={{ marginTop: 12 }} disabled={off} onClick={() => prove(move.prove)}>
                {busy ? "Working…" : "Prove Star " + move.prove.n}
              </button>
              <div style={{ ...small, marginTop: 6 }}>Earning starts the next day and runs for {move.prove.days} {move.prove.days === 1 ? "day" : "days"}. Then you renew it. {now ? "It replaces Star " + now + "." : ""}</div>
            </>
          ) : null}
          {team.cut ? <div style={{ ...small, marginTop: 8 }}>Your team is very large, so not every member could be read here.</div> : null}
        </div>
      ) : null}

      <div style={{ marginTop: 16, borderTop: line, paddingTop: 13 }}>
        <div style={{ ...mono, fontSize: 11, letterSpacing: 2.2, color: C.txt3, marginBottom: 4 }}>THE STARS</div>
        {RULE.map((txt, i) => (
          <div key={i} style={{ display: "flex", alignItems: "center", gap: 10, padding: "7px 0", borderTop: i ? line : "none" }}>
            <StarBadge n={i + 1} size={30} lit={now >= i + 1} />
            <span style={{ flex: 1, fontSize: 12.5, color: C.txt2 }}>{txt}</span>
            <span style={{ ...mono, fontSize: 11.5, color: C.gold1 }}>up to {rate(i + 1)}/day</span>
          </div>
        ))}
      </div>
      <div style={{ ...small, marginTop: 10 }}>
        All amounts are “up to”. When many Stars share the daily budget, everyone gets less, in the same proportion
        {info.scale < 10n ** 18n ? " (today " + num(Number(formatUnits(info.scale, 18)) * 100, 0) + "%)" : ""}. Only your highest Star pays. A leg is one direct and everyone under them, up to 50 levels.
      </div>
    </>
  );
}
