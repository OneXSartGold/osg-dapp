import { useState, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { formatUnits } from "ethers";
import { REFERRAL_CSS } from "./referralPage.css.js";
import { StarArt, legLines, rankNote } from "./StarBonus.jsx";
import { nextMove, rankBuilding, dayStart, DAY } from "./starSteps.js";

/* ══════════════════════════════════════════════════════════
   The Referral page: one screen, details on a tap.
   - one card for the member's standing: the rank, or the Star with the
     rank beside it, the day's bonus of both, and one Collect box
   - team commission and spot, the event pass, and the team
   All reads and transactions stay in App.jsx (Referral) and starSteps.js;
   this file only shows them.
   ══════════════════════════════════════════════════════════ */
const NAMES = ["", "Bronze", "Silver", "Gold", "Diamond", "Platinum"];
const STARS = ["You at R1, and an R1 in 3 legs", "an S1 in 3 legs", "an S2 in 3 legs", "an S3 in 3 legs", "an S4 in 3 legs"];
const HOUR = 36e5;
const num = (v, d) => Number(v).toLocaleString("en-US", { minimumFractionDigits: d === undefined ? 2 : d, maximumFractionDigits: d === undefined ? 2 : d });
const val = (wei) => Number(formatUnits(BigInt(wei || 0), 18));
const osg = (wei, d) => num(val(wei), d);
const short = (a) => (a ? a.slice(0, 6) + "…" + a.slice(-4) : "");
const when = (ms) => new Date(ms).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true });
const plural = (n, w) => n + " " + w + (n === 1 ? "" : "s");
const leftText = (ms) => (ms <= 0 ? "Ended" : ms < DAY * 1000 ? plural(Math.max(1, Math.floor(ms / HOUR)), "hour") + " left" : plural(Math.floor(ms / 864e5), "day") + " left");

function Sheet({ title, onClose, children }) {
  const box = useRef(null);
  useEffect(function () {
    const back = document.activeElement, old = document.body.style.overflow;
    const key = (e) => { if (e.key === "Escape") onClose(); };
    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", key);
    if (box.current) box.current.focus();
    return function () {
      document.body.style.overflow = old;
      document.removeEventListener("keydown", key);
      if (back && back.focus) back.focus();
    };
  }, []);
  // In the body, because the page's own entrance animation would otherwise
  // hold a fixed layer inside its card.
  return createPortal(
    <div className="rfp rp-sheet" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} ref={box} style={{ outline: "none" }}>
        <div className="rp-top"><h2>{title}</h2><button className="rp-gh" onClick={onClose}>Close</button></div>
        {children}
      </div>
    </div>,
    document.body,
  );
}

function Bar({ label, a, b }) {
  const pct = b > 0 ? Math.min(100, (a / b) * 100) : 100;
  return (
    <div className="rp-bar">
      <p>{label}<span className="rp-num">{num(a, 0)} / {num(b, 0)}</span></p>
      <u><s style={{ width: pct + "%" }} /></u>
    </div>
  );
}

function Ticks({ ms }) {
  const n = Math.max(0, Math.min(8, Math.ceil(ms / 864e5)));
  return <div className="rp-tk" aria-hidden="true">{Array.from({ length: 8 }, (_, k) => <i key={k} className={k < n ? "on" : ""} />)}</div>;
}

export default function ReferralPage(props) {
  const {
    title, wallet, card, cardBusy, tiers, directs, minDirect, levels, levelsCut, upline, spot, star, legs,
    pass, passBusy, passView, onPassAgain, refLink, onCopy, copied, showToast, busy, step, members, membersErr, openLevel, onOpenLevel,
    onConnect, onRenew, onCollect, onCollectAll, onCommission, onSpot, onSpotRetry, onGetRank, onGetStar, onAchiever, provedRank,
  } = props;
  const [sheet, setSheet] = useState("");
  const [lv, setLv] = useState(-1);
  const [find, setFind] = useState("");
  const [all, setAll] = useState(false);
  const [, setClock] = useState(0);
  useEffect(function () { const id = setInterval(() => setClock((n) => n + 1), 60000); return () => clearInterval(id); }, []);
  useEffect(function () { setSheet(""); setLv(-1); setFind(""); setAll(false); }, [wallet]);
  const close = () => setSheet("");

  // ---- rank: what is held, and which rank's conditions are met now ----
  const info = star.info;
  const rank = info ? info.own.rank : card ? Number(card.rank) : 0;
  const good = (directs || []).filter((d) => val(d.stake) >= minDirect);
  const nDir = good.length, teamSt = good.reduce((s, d) => s + val(d.stake), 0), selfSt = card ? val(card.stake) : 0;
  const tier = (r) => (tiers && tiers[r - 1] && val(tiers[r - 1][3]) > 0 ? { dir: Number(tiers[r - 1][0]), self: val(tiers[r - 1][1]), team: val(tiers[r - 1][2]), pay: val(tiers[r - 1][3]) } : null);
  const meets = (r) => { const q = tier(r); return Boolean(q && nDir >= q.dir && selfSt >= q.self && teamSt >= q.team); };
  let met = 0;
  for (let r = 5; r > 0 && !met; r--) if (meets(r)) met = r;
  const next = met > rank ? met : rank < 5 ? rank + 1 : 0;
  const nextTier = next ? tier(next) : null;
  const up = met > rank;

  // ---- Star ----
  const move = info && legs.team ? nextMove(info, legs.team.legs) : null;
  const S = info && info.mine.active ? info.mine.star : 0;
  const lost = info && !S && info.mine.star > 0;              // had a Star, it ran out
  const ready = move && move.prove ? move.prove : null;       // a (higher) Star that can be proved now
  const rate = (n) => (info ? val(info.rates[n]) : 0);
  const goal = S ? (S < 5 ? S + 1 : 0) : ready ? ready.n : 1;

  // ---- time left: whichever ends first ----
  const now = Date.now();
  const rankEnd = info && rank ? info.own.until * 1000 : 0;
  const starEnd = S ? dayStart(info, info.mine.endDay) : 0;
  const ends = [rankEnd, starEnd].filter(Boolean);
  const end = ends.length ? Math.min(...ends) : 0;
  const left = end - now;
  const soon = end > 0 && left < 3 * 864e5;
  const which = S && rank ? (rankEnd <= starEnd ? "Rank: " : "Star: ") : "";

  // ---- money ----
  const building = info ? rankBuilding(info, met) : 0n;
  const rankDue = info ? info.rankOwed + building : 0n;
  const starDue = info ? info.pending + info.waiting : 0n;
  const comm = card ? card.owed : 0n;
  const spotOk = spot && spot.v6 && !spot.error;
  const spotDue = spotOk ? spot.total || 0n : 0n;
  const total = rankDue + starDue + comm + spotDue;
  const about = building > 0n ? "≈ " : "";
  const canSpot = spotOk && !spot.paused && spot.items && spot.items.length > 0 && spot.selfStake >= spot.minSelf;
  const spotNote = !spot ? "Checking your directs' new stakes…"
    : spot.error ? "Could not read the spot bonus right now."
    : spot.paused ? "Paused for now. Nothing is lost."
    : spot.selfStake < spot.minSelf ? "Keep at least " + osg(spot.minSelf, 0) + " OSG of your own stake to collect."
    : spot.items.length === 0 && (spot.rankRecorded || spot.blockedByRank) ? "You reached Rank 2, so new stakes no longer pay a spot bonus."
    : "3% of directs' new LP. Collected so far: " + osg(spot.received);

  const holdLeft = card ? Number(card.rankHoldRemaining) * 1000 : 0;
  const rankDay = rank && tier(rank) ? tier(rank).pay / 30 : 0;
  const starDay = S ? rate(S) : 0;

  const css = <style>{REFERRAL_CSS}</style>;
  const share = async function () {
    if (navigator.share) {
      try { await navigator.share({ title: "OSG", text: "Join my OSG team", url: refLink }); return; } catch (e) { if (e && e.name === "AbortError") return; }
    }
    onCopy();
  };
  const head = (
    <div className="rp-hd"><h1>{title}</h1>{wallet ? <button className="rp-inv" onClick={() => setSheet("invite")}>Invite</button> : null}</div>
  );

  if (!wallet)
    return (
      <div className="page rfp">{css}{head}
        <div className="rp-hero m0"><div className="rp-art off"><img src="/rank/r1-m.webp" alt="" /></div>
          <h2>Your team</h2><p className="rp-sub" style={{ margin: 0, minHeight: 92 }}>Connect your wallet to see your rank, your Star and your rewards.</p>
          <button className="rp-gold" style={{ width: "100%", marginTop: 14, minHeight: 48 }} onClick={onConnect}>Connect wallet</button>
        </div>
      </div>
    );
  if (!card || (!info && !star.error))
    return (
      <div className="page rfp">{css}{head}
        {!card && !cardBusy ? (
          <div className="rp-pan" style={{ padding: 16 }}><p className="rp-note" style={{ marginTop: 0 }}>Could not read your team just now. The network was slow.</p><button className="rp-gh" onClick={() => window.location.reload()}>Try again</button></div>
        ) : (
          <div aria-busy="true" aria-label="Loading your rewards">
            {[290, 160, 84, 116].map((h) => <div key={h} className="skel" style={{ height: h, borderRadius: 24, marginBottom: 12 }} />)}
          </div>
        )}
      </div>
    );

  const canRenew = !busy && ((rank > 0 && met > 0) || (info && !info.paused && (S > 0 || lost)));
  const offer = ready && !info.paused
    ? { text: "Star " + ready.n + " is ready", sub: "Up to " + num(rate(ready.n), 0) + " OSG a day", go: () => onGetStar(ready.n), btn: "Get Star " + ready.n, id: "star" }
    : up ? { text: "Rank " + met + " is ready", sub: num(tier(met).pay, 0) + " OSG a month", go: () => onGetRank(met), btn: "Get Rank " + met, id: "rank" } : null;
  const mine = rankDue + starDue;
  const inTeam = levels ? levels.reduce((s, l) => s + l.count, 0) : 0;
  const most = levels ? Math.max(1, ...levels.map((l) => l.count)) : 1;
  const tint = (c) => (c ? 20 + Math.round(65 * Math.sqrt(c / most)) : 0);
  const mix = (p) => "color-mix(in srgb,var(--purple) " + p + "%,var(--card2))";
  const open = card ? Number(card.levelsOpen) : 0;

  const hero = (
    <section className={"rp-hero " + (S ? (rank === 5 ? "m5" : "") : "m" + rank)} aria-label="Your rank and Star">
      {!S && rank ? <div className="rp-metal" /> : null}
      <div className={"rp-art" + (S || rank ? "" : " off")}>
        {S ? <StarArt n={S} size={148} lit /> : <img src={"/rank/r" + (rank || 1) + "-m.webp"} alt={NAMES[rank || 1] + " Achiever badge"} />}
      </div>
      {S && rank ? <img className="rp-rb" src={"/rank/r" + rank + "-s.webp"} alt={"Rank " + rank + " " + NAMES[rank]} /> : null}
      <div className="rp-sheen" />
      <h2>{S ? "Star " + S : rank ? "Rank " + rank : "No rank yet"}</h2>
      <div className="rp-sub">{S ? (rank ? "with Rank " + rank + " " + NAMES[rank] : "No rank now") : rank ? NAMES[rank] + " Achiever" : "Rank 1 pays " + (tier(1) ? num(tier(1).pay, 0) : "—") + " OSG a month"}</div>
      {S || rank ? (
        <>
          <div className="rp-day">
            {S ? <span>Up to </span> : null}<b>{num(rankDay + starDay)}</b> <span>OSG/day</span>
            <small>{S && rank ? "Rank " + num(rankDay) + " + Star up to " + num(starDay, 0) : S ? "Star bonus" : tier(rank) ? num(tier(rank).pay, 0) + " OSG a month" : ""}</small>
          </div>
          <div className="rp-keep">
            <div><Ticks ms={left} /><p style={soon ? { color: "var(--rp-on)" } : null}>{info ? which + leftText(left) : "Could not read"}</p></div>
            <div className="rp-bt"><button className="rp-gl" onClick={() => setSheet("rank")}>Details</button>
              <button className={soon ? "rp-gold" : "rp-gl"} disabled={!canRenew} onClick={() => onRenew(met)}>{busy === "renew" ? "Working…" : "Renew"}</button></div>
          </div>
        </>
      ) : (
        <div style={{ marginTop: 66 }}>
          {nextTier ? <><Bar label="Directs" a={nDir} b={nextTier.dir} /><Bar label="Your stake" a={selfSt} b={nextTier.self} /><Bar label="Directs' stake" a={teamSt} b={nextTier.team} /></> : null}
          <button className="rp-gl" style={{ width: "100%", marginTop: 14 }} onClick={() => setSheet("rank")}>All ranks and Stars</button>
        </div>
      )}
      {rank > 0 && met < rank && info ? <div className="rp-note" style={{ marginTop: 10 }}>{met ? "You meet Rank " + met + " now. Renewing sets your rank to " + met + "." : "You no longer meet Rank 1, so your rank cannot be renewed. See Details."}</div> : null}
      {offer ? <div className="rp-box"><div><strong>{offer.text}</strong>{offer.sub}</div><button className="rp-gold" disabled={Boolean(busy)} onClick={offer.go}>{busy === offer.id ? "Working…" : offer.btn}</button></div> : null}
      {S || rank || mine > 0n ? (
        <div className="rp-box"><div>{S || starDue > 0n ? "Rank + Star bonus" : "Rank bonus"}{holdLeft > 0 && !S ? <span> · starts in {Math.ceil(holdLeft / HOUR)} h</span> : null}
          <span className="rp-num">{about}{osg(mine)}<small>OSG</small></span></div>
          <button className="rp-gold" style={{ minHeight: 48 }} disabled={Boolean(busy) || mine <= 0n} onClick={() => onCollect(met)}>{busy === "collect" ? "Working…" : "Collect"}</button></div>
      ) : null}
      {info && info.paused && (S || starDue > 0n) ? <div className="rp-note" style={{ marginTop: 10 }}>The Star bonus is paused right now. What you have earned stays safe.</div> : null}
    </section>
  );

  const again = move && move.again && !move.renew && S && starEnd - now < 3 * 864e5
    ? (S === 1 ? [{ ...info.own, me: true }] : []).concat(move.again.use).filter((x) => x.endDay <= info.mine.endDay) : [];
  const live = pass && pass.steps ? pass.steps.filter((x) => !x.hidden && x.started && !x.closed)[0] || pass.steps.filter((x) => !x.hidden && !x.closed)[0] : null;
  const passOn = passView && (pass.qualified || pass.failed || live);
  const passDays = live ? Math.max(0, Math.ceil((live.endsAt - now / 1000) / DAY)) : 0;
  const isCount = live && live.kind === "directs";
  const have = live ? val(live.total) : 0, want = live ? val(live.need) : 0;
  const list = (directs || []).slice().sort((a, b) => (a.stake > b.stake ? -1 : a.stake < b.stake ? 1 : 0)).filter((d) => !find || d.addr.toLowerCase().includes(find.trim().toLowerCase()));
  const L = levels && lv >= 0 ? levels[lv] : null;

  return (
    <div className="page rfp">
      {css}{head}
      {hero}

      <section className="rp-pan" aria-label="More rewards">
        <button className="rp-row" onClick={() => setSheet("money")}>Team commission<span className={"rp-num" + (comm > 0n ? "" : " z")}>{osg(comm)}</span><i>›</i></button>
        <button className="rp-row" onClick={() => setSheet("money")}>Spot bonus<span className={"rp-num" + (spotDue > 0n ? "" : " z")}>{spot ? (spot.error ? "—" : osg(spotDue)) : "…"}</span><i>›</i></button>
        <button className="rp-out" disabled={Boolean(busy)} onClick={onCollectAll}>{busy === "all" ? step || "Working…" : "Collect all, " + about + osg(total) + " OSG"}</button>
        {rank ? <div className="rp-note" style={{ marginTop: 10 }}>Collect once a week. Rank bonus older than 7 days is lost.</div> : null}
      </section>

      {!pass && passBusy ? (
        <div className="rp-pass" style={{ minHeight: 60 }} aria-busy="true"><span><em><b>Event pass</b><span>Checking…</span></em>A large team can take a few minutes.</span></div>
      ) : pass && pass.error ? (
        <button className="rp-pass" style={{ minHeight: 60 }} onClick={onPassAgain}><span><em><b>Event pass</b><span>Check again</span></em>Could not check your pass. The network was slow.</span></button>
      ) : passOn ? (
        <button className={"rp-pass" + (pass.qualified ? " done" : "")} onClick={() => setSheet("pass")}>
          {pass.image ? <img src={pass.image} alt="" /> : null}
          <span>
            <em><b>{pass.title}</b>{!pass.qualified && live ? <span>{live.started ? (passDays <= 1 ? "Ends today" : passDays + " days left") : "Starts " + new Date(live.startsAt * 1000).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" })}</span> : null}</em>
            {pass.qualified ? <em style={{ marginTop: 8 }}>Your pass is ready. Tap to show it.</em> : live && !live.failed ? <><u><s style={{ width: Math.min(100, want ? (have / want) * 100 : 0) + "%" }} /></u><em>{isCount ? have + " / " + want + " directs" : num(have, 0) + " / " + num(want, 0) + " OSG"}</em></> : <em style={{ marginTop: 8 }}>Could not check. Tap to see.</em>}
          </span>
        </button>
      ) : null}

      <button className="rp-team" onClick={() => { setLv(open < 50 ? open : 0); setSheet("team"); }}>
        <span><span className="rp-num">{levels ? num(inTeam, 0) : "—"}</span><small>members in your team</small><small>{open} of {levels ? levels.length : 50} levels open</small></span>
        <span className="rp-dots" aria-hidden="true">{Array.from({ length: 50 }, (_, i) => { const c = levels && levels[i] ? levels[i].count : 0; return <i key={i} style={c ? { background: mix(tint(c)) } : null} />; })}</span>
      </button>

      {sheet === "rank" ? (
        <Sheet title="Rank and Star" onClose={close}>
          <div className="rp-h">Rank</div>
          <div className="rp-lad">{[1, 2, 3, 4, 5].map((r) => <div key={r} className={r === rank ? "now" : r < rank ? "" : "off"}><img src={"/rank/r" + r + "-s.webp"} alt={"R" + r} />{tier(r) ? num(tier(r).pay, 0) : "—"}</div>)}</div>
          <div className="rp-note" style={{ textAlign: "center" }}>OSG a month</div>
          {rank && info ? <div className="rp-note" style={{ marginTop: 10 }}>{rankEnd > now ? "Rank " + rank + " is active until " + when(rankEnd) + "." : "Rank " + rank + " ended " + when(rankEnd) + ". Renew it to open its levels again."}</div> : null}
          {nextTier ? (
            <div style={{ marginTop: 14 }}><b>{up ? "Ready for " : "Next: "}{NAMES[next]}</b>
              <Bar label="Directs" a={nDir} b={nextTier.dir} /><Bar label="Your stake" a={selfSt} b={nextTier.self} /><Bar label="Directs' stake" a={teamSt} b={nextTier.team} /></div>
          ) : null}
          <div className="rp-note" style={{ marginTop: 14 }}>Only directs holding at least {num(minDirect, 0)} OSG count. A new rank earns nothing for its first 24 hours. Only the last 7 days of rank bonus are paid, so collect once a week.</div>
          {provedRank >= 1 ? <button className="rp-gh" style={{ width: "100%", marginTop: 12 }} onClick={() => { close(); onAchiever(); }}>Make my Achiever card</button> : null}

          <div className="rp-sec"><div className="rp-h">Star</div>
            {!info ? <div className="rp-note" style={{ marginTop: 8 }}>Could not read the Star bonus just now. <button className="rp-gh" onClick={star.reload}>Try again</button></div> : <>
              <div className="rp-lad">{[1, 2, 3, 4, 5].map((n) => <div key={n} className={n === S ? "now" : ""}><StarArt n={n} size={56} lit={n <= S} />{num(rate(n), 0)}</div>)}</div>
              <div className="rp-note" style={{ textAlign: "center" }}>up to, OSG a day</div>
              {S ? <div className="rp-note" style={{ marginTop: 10 }}>{info.mine.fromDay > info.today ? "Star " + S + " starts earning " + when(dayStart(info, info.mine.fromDay)) + ". " : ""}Active until {when(starEnd)}.</div> : null}
              {again.length ? <div className="rp-note" style={{ marginTop: 6, color: "var(--gold1)" }}>To renew for longer, {S === 1 ? "these ranks" : "these Stars"} must be renewed first: {again.map((x) => (x.me ? "yours" : short(x.addr))).join(", ")}.</div> : null}
              {goal ? <div style={{ marginTop: 14 }}><b>{ready && ready.n === goal ? "Ready for Star " + goal : "Next: Star " + goal + " needs " + (goal === 1 ? "your own R1, and an R1 in 3 legs" : STARS[goal - 1])}</b></div> : null}
              {goal === 1 && !ready ? <div className="rp-note" style={{ marginTop: 6 }}>You: {info.own.active ? "✓ R" + info.own.rank : rankNote(info.own)}</div> : null}
              {!goal ? null : !legs.started ? <button className="rp-gh" style={{ width: "100%", marginTop: 12 }} onClick={legs.start}>Check my 3 legs</button>
                : legs.team ? <div className="rp-legs">{legLines(goal, legs.team.legs).map((l, i) => <div key={i} className={l.ok ? "ok" : ""}><b>{l.ok ? "✓ " : ""}{l.note}</b>{l.addr ? short(l.addr) : "Leg " + (i + 1)}</div>)}</div>
                : legs.lost ? <div className="rp-note" style={{ marginTop: 10 }}>Could not read your team just now. <button className="rp-gh" onClick={legs.again}>Try again</button></div>
                : <div className="rp-note" style={{ marginTop: 10 }} aria-busy="true">Looking through your team…<div className="skel" style={{ height: 62, borderRadius: 14, marginTop: 8 }} /></div>}
              {move && move.goal && move.goal.short ? <div className="rp-note" style={{ color: "var(--gold1)" }}>One of these runs out within a day. Renew it first, then get your Star.</div> : null}
              {legs.team && legs.team.cut ? <div className="rp-note">Your team is very large, so not every member could be read here.</div> : null}
              <div className="rp-note" style={{ marginTop: 8 }}>A leg is one direct and everyone under them. Amounts are “up to”: when many Stars share the daily budget, everyone gets less, in the same proportion{info.scale < 10n ** 18n ? " (today " + num(Number(formatUnits(info.scale, 18)) * 100, 0) + "%)" : ""}. Only your highest Star pays, from the day after you get it.</div>
            </>}
          </div>
        </Sheet>
      ) : null}

      {sheet === "money" ? (
        <Sheet title="Your rewards" onClose={close}>
          <div className="rp-rw"><div><strong>Team commission</strong><div className="rp-note">Collected so far: {osg(card.paid)}</div></div><div className="rp-bt" style={{ alignItems: "center" }}><span className="rp-num">{osg(comm)}</span><button className="rp-gh" disabled={Boolean(busy) || comm <= 0n} onClick={onCommission}>{busy === "comm" ? "Working…" : "Collect"}</button></div></div>
          <div className="rp-rw"><div><strong>Spot bonus</strong><div className="rp-note">{spotNote}</div></div><div className="rp-bt" style={{ alignItems: "center" }}><span className="rp-num">{spot && !spot.error ? osg(spotDue) : "—"}</span>{spot && spot.error ? <button className="rp-gh" onClick={onSpotRetry}>Retry</button> : <button className="rp-gh" disabled={Boolean(busy) || !canSpot} onClick={onSpot}>{busy === "spot" ? "Working…" : "Collect"}</button>}</div></div>
          <div className="rp-rw"><div><strong>Rank bonus</strong><div className="rp-note">Collected so far: {osg(card.bonusPaidTotal)}</div></div><span className="rp-num">{about}{osg(rankDue)}</span></div>
          {info ? <div className="rp-rw"><div><strong>Star bonus</strong><div className="rp-note">Added up so far: {osg(info.granted)}</div></div><span className="rp-num">{osg(starDue)}</span></div> : null}
          <button className="rp-gold" style={{ width: "100%", minHeight: 48, marginTop: 6 }} disabled={Boolean(busy)} onClick={onCollectAll}>{busy === "all" ? step || "Working…" : "Collect all"}</button>
          <div className="rp-note" style={{ marginTop: 12 }}>Collect all brings everything to your wallet when the hourly limit allows it (up to 500 OSG an hour for everyone). Collecting one bonus keeps it in your secured rewards; press Claim on Home to bring it to your wallet.</div>
        </Sheet>
      ) : null}

      {sheet === "team" ? (
        <Sheet title={"Your team" + (levels ? ", " + num(inTeam, 0) : "")} onClose={close}>
          <div className="rp-ct">
            <div><b className="rp-num">{levels ? num(levels.reduce((s, l) => s + val(l.staked), 0), 0) : "—"}</b><span>OSG staked</span></div>
            <div><b className="rp-num">{num(Number(card.activeBps) / 100, 1)}%</b><span>Your share, all open levels</span></div>
            <div><b className="rp-num">{String(card.directsForLevels)}</b><span>Directs that count</span></div>
            <div><b className="rp-num">{osg(card.volume, 0)}</b><span>Volume introduced</span></div>
          </div>
          {levels ? <>
            <div className="rp-map">{levels.map((l, i) => <button key={i} className={(l.open ? "" : "no") + (i === lv ? " sel" : "")} aria-label={"Level " + (i + 1) + ", " + plural(l.count, "member") + (l.open ? "" : ", closed")} aria-pressed={i === lv} style={l.count ? { background: mix(tint(l.count)), color: tint(l.count) > 60 ? "var(--rp-onp)" : undefined } : null} onClick={() => { setLv(i); onOpenLevel(null); }}>{i + 1}</button>)}</div>
            <div className="rp-key"><span><i style={{ background: "var(--purple)" }} />More members</span><span><i style={{ boxShadow: "inset 0 0 0 1px var(--txt3)" }} />Closed</span></div>
            {levelsCut ? <div className="rp-note" style={{ marginTop: 8 }}>Your team is larger than one read can return, so these figures are partial.</div> : null}
          </> : <div className="rp-note" style={{ margin: "14px 0" }}>The levels could not be read just now. Open this page again in a minute.</div>}
          {L ? (
            <div className="rp-lv"><h3>Level {lv + 1}<em style={{ color: L.open ? "var(--green)" : "var(--txt2)" }}>{num(L.bps / 100, 1)}% · {L.open ? "Open" : "Closed"}</em></h3>
              <div className="rp-note">{plural(L.count, "member")}, {osg(L.staked, 0)} OSG staked{L.open ? "" : <><br />Opens with {plural(L.need, "direct")}{L.minRank ? " and Rank " + L.minRank : ""}. You have {plural(Number(card.directsForLevels), "direct")}{rank && rankEnd > now ? " and Rank " + rank : L.minRank ? " and no active rank" : ""}.</>}</div>
              {L.count && openLevel !== lv ? <button className="rp-gh" style={{ marginTop: 10 }} onClick={() => onOpenLevel(lv)}>See members</button> : null}
              {openLevel === lv ? (members === null ? <div className="rp-note" style={{ marginTop: 10 }}>Loading…</div> : !members.length ? <div className="rp-note" style={{ marginTop: 10 }}>{membersErr ? "Could not load. Tap the level again." : "No one on this level yet."}</div>
                : <div style={{ marginTop: 8 }}>{members.map((m) => <div className="rp-mb" key={m.addr}><a href={"https://polygonscan.com/address/" + m.addr} target="_blank" rel="noreferrer">{short(m.addr)}</a><span>{osg(m.stake, 0)} OSG{m.qualified ? "" : " · inactive"}</span></div>)}{L.count > members.length ? <div className="rp-note">Showing the first {members.length}.</div> : null}</div>) : null}
            </div>
          ) : null}
          <div className="rp-sec"><div className="rp-h">Your directs, {(directs || []).length}</div>
            {(directs || []).length > 5 ? <input className="rp-in" value={find} onChange={(e) => setFind(e.target.value)} placeholder="Search a wallet" aria-label="Search a wallet" /> : null}
            {list.slice(0, all || find ? 200 : 5).map((d) => <div className="rp-mb" key={d.addr}><a href={"https://polygonscan.com/address/" + d.addr} target="_blank" rel="noreferrer">{short(d.addr)}</a><span>{osg(d.stake, 0)} OSG</span></div>)}
            {!list.length ? <div className="rp-note" style={{ marginTop: 8 }}>{find ? "No direct matches this." : "No one has joined with your link yet."}</div> : null}
            {!all && !find && list.length > 5 ? <button className="rp-gh" style={{ width: "100%", marginTop: 8 }} onClick={() => setAll(true)}>Show {list.length > 200 ? "the first 200" : "all " + list.length}</button> : null}
          </div>
        </Sheet>
      ) : null}

      {sheet === "invite" ? (
        <Sheet title="Invite" onClose={close}>
          <div className="rp-note" style={{ marginBottom: 12 }}>Whoever opens your link joins your team from the Stake page.</div>
          <div className="rp-link"><code>{refLink}</code><button className="rp-gh" onClick={onCopy}>{copied ? "Copied" : "Copy"}</button></div>
          <button className="rp-gold" style={{ width: "100%", minHeight: 48, marginTop: 14 }} onClick={share}>Share my link</button>
          {upline ? <div className="rp-mb" style={{ marginTop: 16 }}><span style={{ fontFamily: "'Hanken Grotesk'" }}>Your upline</span><a href={"https://polygonscan.com/address/" + upline} target="_blank" rel="noreferrer">{short(upline)}</a></div> : null}
        </Sheet>
      ) : null}

      {sheet === "pass" ? <Sheet title="Event pass" onClose={close}>{passView}</Sheet> : null}
    </div>
  );
}
