// Everything one wallet has staked, read from the staking contracts.
// All or nothing: one failed read throws, so a total is never short.
import { Contract, formatUnits } from "ethers";
import { ADDRESSES, LP_MINING_ABI, LP_TIERS_ABI, LP_TOKEN_ABI, PAIR_ABI, STAKING_ABI, TERM_STAKING_ABI } from "./contracts.js";

const DAY = 86400;
const n18 = (v) => Number(formatUnits(v, 18));

async function each(count, read) {
  return Promise.all(Array.from({ length: Number(count) }, (_, i) => read(i)));
}

export async function readStakes(p, wallet) {
  const lp365 = new Contract(ADDRESSES.lpMining, LP_MINING_ABI, p);
  const old = new Contract(ADDRESSES.lpMiningLegacy, LP_MINING_ABI, p);
  const tiers = new Contract(ADDRESSES.lpTiers, LP_TIERS_ABI, p);
  const term = new Contract(ADDRESSES.termStaking, TERM_STAKING_ABI, p);
  const flexi = new Contract(ADDRESSES.staking, STAKING_ABI, p);
  const pair = new Contract(ADDRESSES.lpPair, PAIR_ABI, p);
  const [nLp, nOld, nTier, nTerm, fx, res, t0, supply] = await Promise.all([
    lp365.positionCount(wallet), old.positionCount(wallet), tiers.positionCount(wallet), term.positionCount(wallet),
    flexi.getUserStakingInfo(wallet), pair.getReserves(), pair.token0(), new Contract(ADDRESSES.lpPair, LP_TOKEN_ABI, p).totalSupply(),
  ]);
  const read = (c) => async (i) => {
    const pos = await c.positions(wallet, i);
    // The earlier pool may refuse this read; its page shows 0 then, and so does this.
    // A closed Term stake can still be owed reward; the contract pays it with the rest.
    const pend = pos.closed && c !== term ? 0n : c === old ? await c.pendingReward(wallet, i).catch(() => 0n) : await c.pendingReward(wallet, i);
    return { pos, pending: n18(pend) };
  };
  const [a, b, c, d] = await Promise.all([each(nLp, read(lp365)), each(nOld, read(old)), each(nTier, read(tiers)), each(nTerm, read(term))]);

  const all = [];
  const add = (key, x, amount, unlock) => all.push({ key, amount: n18(amount), pending: x.pending, paid: n18(x.pos.rewardPaid), start: Number(x.pos.startTime), unlock, closed: x.pos.closed });
  a.forEach((x) => add("lp365", x, x.pos.lpAmount, Number(x.pos.startTime) + 365 * DAY)); // LOCK_PERIOD = 365 days
  b.forEach((x) => add("old", x, x.pos.lpAmount, 0));
  c.forEach((x) => add(Number(x.pos.tier) === 1 ? "lp540" : "lp180", x, x.pos.lpAmount, Number(x.pos.unlockAt)));
  d.forEach((x) => add("term", x, x.pos.amount, Number(x.pos.startTime) + 180 * DAY)); // LOCK_PERIOD = 180 days

  const kinds = [
    { key: "lp540", unit: "LP", name: "LP, 540 days", days: 540, tab: "mining" },
    { key: "lp365", unit: "LP", name: "LP, 365 days", days: 365, tab: "mining" },
    { key: "lp180", unit: "LP", name: "LP, 180 days", days: 180, tab: "mining" },
    { key: "old", unit: "LP", name: "LP, earlier pool", days: 0, tab: "mining" },
    { key: "term", unit: "OSG", name: "Term stake", days: 180, tab: "earn" },
    { key: "flexi", unit: "OSG", name: "Flexi stake", days: 0, tab: "staking" },
  ];
  const now = Date.now() / 1000;
  const rows = [];
  for (const k of kinds) {
    const open = all.filter((x) => x.key === k.key && !x.closed);
    if (!open.length) continue;
    // The next one to open; if all are open already, the newest of them.
    const next = open.filter((x) => x.unlock > now).sort((x, y) => x.unlock - y.unlock)[0] || open[open.length - 1];
    rows.push(Object.assign({}, k, {
      amount: open.reduce((t, x) => t + x.amount, 0), pending: open.reduce((t, x) => t + x.pending, 0),
      count: open.length, start: next.start, unlock: next.unlock,
    }));
  }
  if (fx.staked > 0n) rows.push(Object.assign({}, kinds[5], { amount: n18(fx.staked), pending: 0, count: 1, start: Number(fx.stakedAt), unlock: 0 }));

  // Every open stake by itself, the newest first: what was staked, and when.
  const list = kinds.slice(0, 5).flatMap((k) => all.filter((x) => x.key === k.key && !x.closed).map((x) => ({ key: k.key, unit: k.unit, name: k.name, amount: x.amount, start: x.start })))
    .concat(fx.staked > 0n ? [{ key: "flexi", unit: "OSG", name: kinds[5].name, amount: n18(fx.staked), start: Number(fx.stakedAt) }] : [])
    .sort((x, y) => y.start - x.start);

  const osgFirst = String(t0).toLowerCase() === ADDRESSES.token.toLowerCase();
  const [osg, pol, sup] = [n18(osgFirst ? res[0] : res[1]), n18(osgFirst ? res[1] : res[0]), n18(supply)];
  const starts = all.map((x) => x.start).concat(Number(fx.stakedAt)).filter((x) => x > 0);
  const owed = (...keys) => all.filter((x) => keys.includes(x.key)).reduce((t, x) => t + x.pending, 0);
  return {
    wallet, rows, list,
    // What one Collect takes, by contract.
    due: { lp365: owed("lp365"), tiers: owed("lp180", "lp540"), term: owed("term") },
    // POL value of one OSG and of one LP (an LP holds both sides, worth the same).
    osgPol: osg > 0 ? pol / osg : 0, lpPol: sup > 0 ? (2 * pol) / sup : 0,
    first: starts.length ? Math.min(...starts) : 0,
    paid: all.reduce((t, x) => t + x.paid, 0),
  };
}
