import { useState, useEffect } from "react";
import { readStar, readLegs, legsFor } from "./starSteps.js";

/* ══════════════════════════════════════════════════════════
   Star bonus S1-S5: the hooks and pieces the Referral page uses.
   useStar  -- this wallet's Star and rank figures.
   useLegs  -- the three legs found in this wallet's team.
   Chain reads and rules are in starSteps.js.

   OPEN is off until the launch. While it is off members keep the old
   Referral page; only a device that opened the app once with ?star=test
   sees the new page with the Star bonus (?star=off goes back).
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

/**
 * { team: { legs, cut } | null, looking, lost, started, start, again }.
 * Reading a whole team costs many calls, so it runs by itself only for a
 * wallet that can hold a Star now; others start it with a button.
 */
export function useLegs(star, wallet, getReadProvider) {
  const [team, setTeam] = useState(null);
  const [looking, setLooking] = useState(false);
  const [lost, setLost] = useState(false);
  const [asked, setAsked] = useState("");
  const [tick, setTick] = useState(0);
  const info = star.info;
  const started = Boolean(info && (info.own.rank > 0 || info.mine.active || asked === wallet));
  useEffect(function () { setTeam(null); setLost(false); }, [wallet]);
  useEffect(function () {
    if (!started) return;
    let alive = true;
    setLooking(true);
    setLost(false);
    readLegs(getReadProvider(), wallet, info)
      .then((t) => alive && setTeam(t))
      .catch(() => alive && setLost(true))
      .finally(() => alive && setLooking(false));
    return function () { alive = false; };
  }, [started, wallet, tick]);
  return { team, looking, lost, started, start: () => setAsked(wallet), again: () => setTick((n) => n + 1) };
}

// A five-pointed star cut in ten facets, light from the top left.
const PTS = Array.from({ length: 10 }, (_, k) => {
  const r = k % 2 ? 21.5 : 47, a = ((-90 + 36 * k) * Math.PI) / 180;
  return [(50 + r * Math.cos(a)).toFixed(1), (52 + r * Math.sin(a)).toFixed(1)];
});
const GOLD = ["#FFF6D0", "#D9A233", "#F9DC84", "#A8741A", "#F2C455", "#8C5E12", "#E4B143", "#C08A25", "#FFE9A6", "#B9821F"];
const STEEL = ["#5b5f7d", "#3d4160", "#53577a", "#343853", "#4b4f70", "#2f334c", "#474b6b", "#3a3e5c", "#5f6384", "#40446a"];
export function StarArt({ n, size, lit }) {
  const fill = lit ? GOLD : STEEL;
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" aria-hidden="true" style={{ display: "block" }}>
      {PTS.map((p, k) => <path key={k} d={"M50 52L" + p.join(" ") + "L" + PTS[(k + 1) % 10].join(" ") + "Z"} fill={fill[k]} />)}
      <polygon points={PTS.map((p) => p.join(",")).join(" ")} fill="none" stroke={lit ? "#FFF1BF" : "#6f7399"} strokeWidth="1.4" strokeLinejoin="round" />
      {n ? <circle cx="50" cy="53" r="17" fill="#1a1238" stroke={lit ? "#FFE7A0" : "#8d91b5"} strokeWidth="1.6" /> : null}
      {n ? <text x="50" y="59.5" textAnchor="middle" fontSize="17" fontWeight="800" fill={lit ? "#FFE7A0" : "#c3c6e0"} style={{ fontFamily: "'Bricolage Grotesque',sans-serif" }}>{"S" + n}</text> : null}
    </svg>
  );
}

export const rankNote = (x) => (x.active ? "R" + x.rank : x.expired ? "R" + x.rank + " ended" : x.lowStake ? "R" + x.rank + ", low stake" : "No rank");

/** The three legs to show for Star n: those that count first, then the closest others. */
export function legLines(n, legs) {
  const best = legsFor(n, legs), used = new Set(best.map((x) => x.addr));
  const good = best.slice(0, 3).map((x) => ({ ok: true, addr: x.addr, note: n === 1 ? "R" + x.rank : "S" + x.star }));
  const rest = legs
    .filter((l) => !l.ranks.concat(l.stars).some((x) => used.has(x.addr)))
    .map((l) => {
      const s = l.stars.slice().sort((a, b) => b.star - a.star)[0];
      const r = l.ranks.slice().sort((a, b) => Number(b.active) - Number(a.active) || b.rank - a.rank)[0];
      if (n > 1 && s) return { ok: false, addr: s.addr, note: "S" + s.star, w: 10 + s.star };
      return r ? { ok: false, addr: r.addr, note: rankNote(r), w: r.active ? 2 : 1 } : null;
    })
    .filter(Boolean)
    .sort((a, b) => b.w - a.w);
  const out = good.concat(rest).slice(0, 3);
  while (out.length < 3) out.push({ ok: false, addr: "", note: "Empty" });
  return out;
}
