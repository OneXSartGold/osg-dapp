import { Contract, getAddress } from "ethers";
import { ADDRESSES, STAR_ABI, REFERRAL_LENS_ABI } from "./contracts.js";

/* ══════════════════════════════════════════════════════════
   Star bonus (S1-S5): chain reads and the choice of legs.
   Every rule and number comes from OSGStarBonus:
   - S1: your own rank R1 or higher, and an R1 or higher in 3 different
     legs. Each of the four needs an active rank and the R1 stake.
   - Sn: a Star n-1 or higher in 3 different legs.
   - A leg is one direct and everyone under them, at most 50 levels down.
   - Days are counted from the pool start. A proof earns from the next day
     and stops on the day the first rank (or leg Star) behind it runs out.
   Nothing here sends a transaction.
   ══════════════════════════════════════════════════════════ */
const V6_ABI = [
  "function rankOf(address) view returns (uint8)",
  "function rankProvedAt(address) view returns (uint256)",
  "function stakeOf(address) view returns (uint256)",
  "function airdropOwed(address) view returns (uint256)",
  "function rankSince(address) view returns (uint256)",
  "function lastBonusAt(address) view returns (uint256)",
  "function bonusOwed(address) view returns (uint256)",
  "function rankScale() view returns (uint256)",
  "function tiers(uint256) view returns (uint256 directsNeeded, uint256 selfStakeNeeded, uint256 teamStakeNeeded, uint256 monthlyPayout)",
];
export const DAY = 86400;
const MAX_LEVEL = 50;
const MAX_NODES = 3000;
const PAGE = 300;

export const starContract = (runner) => new Contract(ADDRESSES.starBonus, STAR_ABI, runner);
const v6 = (p) => new Contract(ADDRESSES.referralV6, V6_ABI, p);

const starRow = (x) => ({ star: Number(x.star), fromDay: Number(x.fromDay), endDay: Number(x.endDay), active: Boolean(x.active) });

/** This wallet's own Star figures and the programme's settings. */
export async function readStar(p, wallet) {
  const s = starContract(p), r = v6(p);
  const [paused, today, poolStart, validity, rates, scale, mine, pending, granted, rank, provedAt, stake, waiting, tier, since, lastBonus, rankOwed, rankScale, t2, t3, t4, t5] = await Promise.all([
    s.paused(), s.today(), s.poolStart(), s.rankValidity(), s.rates(), s.currentScale(),
    s.starOf(wallet), s.pending(wallet), s.granted(wallet),
    r.rankOf(wallet), r.rankProvedAt(wallet), r.stakeOf(wallet), r.airdropOwed(wallet), r.tiers(1),
    r.rankSince(wallet), r.lastBonusAt(wallet), r.bonusOwed(wallet), r.rankScale(), r.tiers(2), r.tiers(3), r.tiers(4), r.tiers(5),
  ]);
  const info = {
    paused, today: Number(today), poolStart: Number(poolStart), validity: Number(validity),
    rates: Array.from(rates), scale, mine: starRow(mine), pending, granted, waiting,
    needStake: tier.selfStakeNeeded,
    since: Number(since), lastBonus: Number(lastBonus), rankOwed, rankScale,
    monthly: [0n, tier, t2, t3, t4, t5].map((t) => (t ? t.monthlyPayout : 0n)),
  };
  info.own = rankRow(info, Number(rank), Number(provedAt), stake);
  return info;
}

/**
 * Rank bonus built up since it was last added up, in the contract's way:
 * the monthly rate for the time that passed, 7 days at most, times this
 * week's scale. `met` is the rank whose conditions are met now. An estimate:
 * the contract may still price it a little lower.
 */
export function rankBuilding(info, met) {
  const pay = Math.min(info.own.rank, met);
  if (!pay) return 0n;
  const from = info.lastBonus || info.since + DAY;
  const secs = Math.min(7 * DAY, Math.floor(Date.now() / 1000) - from);
  return secs > 0 ? (((info.monthly[pay] * BigInt(secs)) / BigInt(30 * DAY)) * info.rankScale) / 10n ** 18n : 0n;
}

/** A wallet's rank as the Star contract sees it. endDay is the first day it no longer covers. */
function rankRow(info, rank, provedAt, stake) {
  const until = provedAt + info.validity;
  const now = Date.now() / 1000;
  const fresh = rank > 0 && now <= until;
  const staked = stake >= info.needStake;
  return { rank, until, stake, active: fresh && staked, expired: rank > 0 && !fresh, lowStake: rank > 0 && !staked, endDay: Math.floor((until - info.poolStart) / DAY) };
}

async function chunks(list, size, fn) {
  const out = [];
  for (let i = 0; i < list.length; i += size) out.push(...(await Promise.all(list.slice(i, i + size).map(fn))));
  return out;
}

/** Everyone under `wallet`: [{ addr, up, stake }]. */
async function readTeam(p, wallet) {
  const lens = new Contract(ADDRESSES.referralLensV6, REFERRAL_LENS_ABI, p);
  const row = (n) => ({ addr: n.wallet, up: n.referrer, stake: n.stake });
  try {
    const all = [];
    let cut = false;
    for (let lv = 1; lv <= MAX_LEVEL; lv += 5) {
      const lvs = [lv, lv + 1, lv + 2, lv + 3, lv + 4];
      const got = await Promise.all(lvs.map((l) => lens.downlineAtLevel(wallet, l, 0, PAGE, MAX_NODES)));
      for (let i = 0; i < got.length; i++) {
        all.push(...got[i].page.map(row));
        cut = cut || Boolean(got[i].truncated);
        for (let off = PAGE; off < Number(got[i].totalAtLevel); off += PAGE)
          all.push(...(await lens.downlineAtLevel(wallet, lvs[i], off, PAGE, MAX_NODES)).page.map(row));
      }
      if (Number(got[4].totalAtLevel) === 0) break;
    }
    return { all, cut };
  } catch (e) {
    // A very large team can be too much for one call: walk it direct by direct.
    const all = [], seen = new Set([wallet]);
    let front = [wallet];
    for (let lv = 1; lv <= MAX_LEVEL && front.length && all.length < MAX_NODES; lv++) {
      const lists = await chunks(front, 40, (w) => lens.directsView(w));
      const next = [];
      lists.forEach((l) => l.forEach((n) => { if (!seen.has(n.wallet)) { seen.add(n.wallet); all.push(row(n)); next.push(n.wallet); } }));
      front = next;
    }
    return { all, cut: all.length >= MAX_NODES };
  }
}

/** The legs that hold a ranked wallet or a Star: [{ direct, ranks: [], stars: [] }]. */
export async function readLegs(p, who, info) {
  // Some wallets hand over their address in small letters; the chain's
  // answers are checksummed, and the two are compared below.
  const wallet = getAddress(who);
  const { all, cut } = await readTeam(p, wallet);
  const legOf = new Map(), kids = new Map();
  // Parents come before their children, so one pass finds each wallet's leg.
  for (const n of all) {
    legOf.set(n.addr, n.up === wallet ? n.addr : legOf.get(n.up));
    kids.set(n.up, (kids.get(n.up) || 0) + 1);
  }
  const s = starContract(p), r = v6(p);
  const staked = all.filter((n) => legOf.get(n.addr) && n.stake >= info.needStake);
  const ranks = await chunks(staked, 60, (n) => r.rankOf(n.addr));
  const ranked = staked.filter((_, i) => Number(ranks[i]) > 0);
  const rankNo = new Map(staked.map((n, i) => [n.addr, Number(ranks[i])]));
  const proved = await chunks(ranked, 60, (n) => r.rankProvedAt(n.addr));
  // Any Star rests on three legs of its own.
  const wide = all.filter((n) => legOf.get(n.addr) && (kids.get(n.addr) || 0) >= 3);
  const stars = await chunks(wide, 60, (n) => s.starOf(n.addr));

  const legs = new Map();
  const leg = (a) => { const d = legOf.get(a); if (!legs.has(d)) legs.set(d, { direct: d, ranks: [], stars: [] }); return legs.get(d); };
  ranked.forEach((n, i) => leg(n.addr).ranks.push({ addr: n.addr, ...rankRow(info, rankNo.get(n.addr), Number(proved[i]), n.stake) }));
  wide.forEach((n, i) => { const x = starRow(stars[i]); if (x.active) leg(n.addr).stars.push({ addr: n.addr, ...x }); });
  return { legs: [...legs.values()], cut };
}

const latest = (a, b) => b.endDay - a.endDay;

/** The best wallet of each leg for Star `n`, longest lasting first. */
export function legsFor(n, legs) {
  return legs
    .map((l) => (n === 1 ? l.ranks.filter((x) => x.active) : l.stars.filter((x) => x.star >= n - 1)).sort(latest)[0])
    .filter(Boolean)
    .sort(latest);
}

/** What Star `n` would need and give now. ok = the contract would take it. */
export function planStar(n, info, legs) {
  const best = legsFor(n, legs), use = best.slice(0, 3);
  const all = n === 1 ? [info.own, ...use] : use;
  const ownOk = n > 1 || info.own.active;
  const endDay = all.length ? Math.min(...all.map((x) => x.endDay)) : 0;
  const complete = ownOk && use.length === 3;
  // Earning starts tomorrow, so a proof must last beyond tomorrow's start.
  const short = complete && endDay <= info.today + 1;
  return { n, use, ownOk, complete, short, ok: complete && !short, endDay, days: Math.max(0, endDay - info.today - 1) };
}

/** What to offer: the highest Star that can be proved now, a renewal, or the next goal. */
export function nextMove(info, legs) {
  const now = info.mine.active ? info.mine.star : 0;
  let best = null;
  for (let n = 5; n > now && !best; n--) { const x = planStar(n, info, legs); if (x.ok) best = x; }
  const again = now ? planStar(now, info, legs) : null;
  const renew = again && again.ok && again.endDay > info.mine.endDay ? again : null;
  const goalNo = best ? best.n : Math.min(5, now + 1);
  return { now, prove: best, renew, again, goal: now === 5 && !best ? null : planStar(goalNo, info, legs) };
}

/** Clock time at which pool day `d` begins. */
export const dayStart = (info, d) => (info.poolStart + d * DAY) * 1000;
