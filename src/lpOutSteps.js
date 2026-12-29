// ======================================================================
//  lpOutSteps.js -- take LP out of the pool, stake it, or make it from OSG only
//
//  Take out: 1 approve LP (exact)  2 remove liquidity -> OSG + POL
//            3 approve OSG (exact) 4 swap that OSG to POL
//            5 send that POL to BNB Chain as USDT through LI.FI
//            ("OSG + POL" stops after 2)
//  Stake:    1 approve LP (exact)  2 deposit into the chosen Miner lock
//  OSG only: 1 approve OSG (exact)  2 sell about half of it for POL
//            3 add both to the pool; the LP lands in the member's own wallet
//
//  Same rules as makeLpSteps.js: only what came out of this LP is used,
//  every write is simulated first, nothing is sent a second time.
// ======================================================================
import { Contract, Interface, formatUnits } from "ethers";
import { ADDRESSES, LP_TOKEN_ABI, ROUTER_ABI, TOKEN_ABI } from "./contracts.js";
import {
  ADD_SLIP_BPS, ERC20, MAX_IMPACT, POLYGON_ID, SWAP_SLIP_BPS, Stop, checkQuote, covers, deadline, feeFor, gasKeep, getQuote, mayAsk, mined,
  outFor, plan, readMine, reserves, same, sendOnce, signerOn, unwrapped, lpWorth, STAKE_USD,
} from "./makeLpSteps.js";

const hashOf = (ctx, name) => ((ctx.job().sent || {})[name] || {}).hash;
const put = (ctx, more) => ctx.save(Object.assign({}, ctx.job(), more));
// The transaction failed on chain, so the step may be done again.
const failed = (ctx, name, msg) => {
  put(ctx, { sent: Object.assign({}, ctx.job().sent, { [name]: null }) });
  return new Stop(msg);
};

export async function readLp(read, wallet) {
  const lp = new Contract(ADDRESSES.lpPair, LP_TOKEN_ABI, read);
  const [bal, total, rv] = await Promise.all([lp.balanceOf(wallet), lp.totalSupply(), reserves(read)]);
  return { bal, total, rv };
}

// What an amount of LP gives back, and what its OSG sells for afterwards.
export function outPlan(lp, total, rv) {
  const osg = (lp * rv.osg) / total;
  const pol = (lp * rv.pol) / total;
  const left = { osg: rv.osg - osg, pol: rv.pol - pol };
  if (left.osg <= 0n || left.pol <= 0n) return { osg, pol, sold: 0n, impact: 1 };
  const sold = outFor(osg, left.osg, left.pol);
  const impact = 1 - Number(left.pol - sold) / Number(left.osg + osg) / (Number(left.pol) / Number(left.osg));
  return { osg, pol, sold, impact };
}

// Says so before anything is signed when the wallet cannot pay the fees.
async function canPay(read, wallet, gas) {
  const [bal, need] = await Promise.all([read.getBalance(wallet), feeFor(read, gas)]);
  if (bal >= need) return;
  const pol = Math.ceil(Number(formatUnits(need, 18)) * 10) / 10;
  throw new Stop("Keep about " + pol + " POL in this wallet for the network fee, then try again. Most of it is not used.");
}
const STAKE_GAS = 1500000n, OUT_GAS = 500000n;

async function approveExact(ctx, name, coin, spender, amount) {
  const read = ctx.read;
  if ((await coin.allowance(ctx.wallet, spender)) >= amount) return;
  const signer = await signerOn(POLYGON_ID, ctx.wallet);
  await coin.approve.staticCall(spender, amount, { from: ctx.wallet });
  const h = await sendOnce(ctx, name, read, () => coin.connect(signer).approve(spender, amount));
  const r = await mined(read, h, "Polygon");
  if (r.status !== 1 || !(await covers(coin, ctx.wallet, spender, amount)))
    throw failed(ctx, name, "The permission did not cover the full amount. Try again, and keep the amount the wallet shows.");
}

export async function stepAllowLp(ctx) {
  const amount = BigInt(ctx.job().lp);
  const lp = new Contract(ADDRESSES.lpPair, LP_TOKEN_ABI, ctx.read);
  if ((await lp.balanceOf(ctx.wallet)) < amount) throw new Stop("There is less LP in your wallet than you chose. Cancel and choose again.");
  if (ctx.job().kind === "stake") await checkStake(ctx.read, ctx.wallet, ctx.job().days, amount, ctx.polUsd, STAKE_USD * 0.98);
  else if (!hashOf(ctx, "approveLp")) await canPay(ctx.read, ctx.wallet, OUT_GAS);
  await approveExact(ctx, "approveLp", lp, ctx.job().kind === "stake" ? lockAddress(ctx.job().days) : ADDRESSES.quickswapRouter, amount);
  put(ctx, { step: 1 });
}

export async function stepRemove(ctx) {
  const read = ctx.read;
  const router = new Contract(ADDRESSES.quickswapRouter, ROUTER_ABI, read);
  if (!hashOf(ctx, "remove")) {
    await mayAsk(ctx, "remove", read);
    const lp = BigInt(ctx.job().lp);
    const now = await readLp(read, ctx.wallet);
    const p = outPlan(lp, now.total, now.rv);
    if (ctx.job().want === "usdt" && p.impact > MAX_IMPACT)
      throw new Stop("Selling this OSG would move its price by more than 5%, so nothing was sent. Cancel and take out a smaller part, or choose OSG + POL.");
    const low = (x) => (x * (10000n - ADD_SLIP_BPS)) / 10000n;
    const args = [ADDRESSES.token, lp, low(p.osg), low(p.pol), ctx.wallet, deadline()];
    const signer = await signerOn(POLYGON_ID, ctx.wallet);
    await router.removeLiquidityETH.staticCall(...args, { from: ctx.wallet });
    await sendOnce(ctx, "remove", read, () => router.connect(signer).removeLiquidityETH(...args));
  }
  const r = await mined(read, hashOf(ctx, "remove"), "Polygon");
  if (r.status !== 1) throw failed(ctx, "remove", "The price moved, so the LP was not taken out. It is still in your wallet. Try again.");
  const osg = received(r, ctx.wallet);
  const pol = unwrapped(r);
  if (osg <= 0n || pol <= 0n) throw new Stop("Your LP is out, but the amounts could not be read. Your OSG and POL are in your wallet.");
  put(ctx, { osgGot: osg.toString(), polGot: pol.toString(), step: ctx.job().want === "usdt" ? 2 : 6 });
}

// OSG that reached the wallet, or left it, in this transaction.
const received = (r, wallet) => movedOsg(r, "to", wallet);
function movedOsg(r, side, wallet) {
  const itf = new Interface(ERC20);
  let sum = 0n;
  for (const l of r.logs) {
    if (!same(l.address, ADDRESSES.token)) continue;
    let d = null;
    try {
      d = itf.parseLog(l);
    } catch (e) {}
    if (d && d.name === "Transfer" && same(d.args[side], wallet)) sum += d.args.value;
  }
  return sum;
}
export async function stepAllowSell(ctx) {
  await approveExact(ctx, "approveSell", new Contract(ADDRESSES.token, TOKEN_ABI, ctx.read), ADDRESSES.quickswapRouter, BigInt(ctx.job().osgGot));
  put(ctx, { step: 3 });
}

export async function stepSell(ctx) {
  const read = ctx.read;
  const router = new Contract(ADDRESSES.quickswapRouter, ROUTER_ABI, read);
  if (!hashOf(ctx, "sell")) {
    await mayAsk(ctx, "sell", read);
    const osg = BigInt(ctx.job().osgGot);
    const rv = await reserves(read);
    const out = outFor(osg, rv.osg, rv.pol);
    if (1 - Number(rv.pol - out) / Number(rv.osg + osg) / (Number(rv.pol) / Number(rv.osg)) > MAX_IMPACT)
      throw new Stop("Selling this OSG would move its price by more than 5%, so it was not sent. Your OSG and POL are in your wallet.");
    const args = [osg, (out * (10000n - SWAP_SLIP_BPS)) / 10000n, [ADDRESSES.token, ADDRESSES.wpol], ctx.wallet, deadline()];
    const signer = await signerOn(POLYGON_ID, ctx.wallet);
    await router.swapExactTokensForETH.staticCall(...args, { from: ctx.wallet });
    await sendOnce(ctx, "sell", read, () => router.connect(signer).swapExactTokensForETH(...args));
  }
  const r = await mined(read, hashOf(ctx, "sell"), "Polygon");
  if (r.status !== 1) throw failed(ctx, "sell", "The price moved, so the swap did not go through. Your OSG and POL are still in your wallet. Try again.");
  const pol = unwrapped(r);
  if (pol <= 0n) throw new Stop("The swap is confirmed but its POL amount could not be read. Your POL is in your wallet.");
  put(ctx, { polSold: pol.toString(), step: 4 });
}

export async function stepSendBack(ctx) {
  const read = ctx.read;
  if (!hashOf(ctx, "bridge")) {
    await mayAsk(ctx, "bridge", read);
    const got = BigInt(ctx.job().polGot) + BigInt(ctx.job().polSold);
    const bal = await read.getBalance(ctx.wallet);
    const room = bal - (await gasKeep(read));
    const amount = got < room ? got : room;
    if (amount <= 0n) throw new Stop("Not enough POL left after keeping some for the network fee.");
    const q = checkQuote(await getQuote(ctx.wallet, amount, true), ctx.wallet, amount, ctx.polUsd, true);
    const signer = await signerOn(POLYGON_ID, ctx.wallet);
    const tx = { to: q.to, data: q.data, value: q.value };
    let gas;
    try {
      gas = await read.estimateGas(Object.assign({ from: ctx.wallet }, tx));
    } catch (e) {
      throw new Stop("The bridge refused this in a test run, so nothing was sent. Your POL is in your wallet. Try again in a minute.");
    }
    put(ctx, { polSent: amount.toString(), usdtOut: q.out.toString() });
    await sendOnce(ctx, "bridge", read, () => signer.sendTransaction(Object.assign({ gasLimit: (gas * 13n) / 10n }, tx)));
  }
  const r = await mined(read, hashOf(ctx, "bridge"), "Polygon");
  if (r.status !== 1) throw failed(ctx, "bridge", "The bridge transaction failed on Polygon. Your POL did not leave your wallet. You can try again.");
  put(ctx, { step: 5 });
}

// ---- LP from OSG only --------------------------------------------------
// Owner's rule: selling the half may lower the OSG price by 1.8% at most.
export const MAX_SELL_IMPACT = 0.018;
const MAX_WORSE = 97n;           // stop if the half sells for 3% less than was shown
const OSG_GAS = 900000n;         // approve, swap and add together
const ADD_GAS = 600000n;

// How much of this OSG is sold, what it brings, and what is left to pair with it.
export function sellPlan(osg, rv) {
  const p = plan(osg, { pol: rv.osg, osg: rv.pol });   // the same sum, with the two coins changed over
  return { sell: p.swap, pol: p.osg, rest: p.rest, impact: 1 - 1 / (1 + p.impact) };
}
// The most OSG one go can use within the rule, with a little spare because the pool moves.
export function mostOsg(rv) {
  let lo = 0n, hi = rv.osg;
  for (let i = 0; i < 100 && hi - lo > 1n; i++) {
    const mid = (lo + hi) / 2n;
    if (sellPlan(mid, rv).impact > MAX_SELL_IMPACT) hi = mid;
    else lo = mid;
  }
  return (lo * 995n) / 1000n;
}
export async function readOsg(read, wallet) {
  const [me, fee] = await Promise.all([readMine(read, wallet), feeFor(read, OSG_GAS)]);
  return Object.assign(me, { fee });
}
// The plan with the pool as it is now. Refuses if it is no longer what the member saw.
async function sellNow(ctx) {
  const p = sellPlan(BigInt(ctx.job().osgAll), await reserves(ctx.read));
  if (p.impact > MAX_SELL_IMPACT)
    throw new Stop("This would lower the OSG price by more than " + Number((MAX_SELL_IMPACT * 100).toFixed(2)) + "%, so it was not sent. Stop here and use a smaller amount.");
  if (p.sell <= 0n || p.pol <= 0n) throw new Stop("This amount is too small. Stop here and use a larger one.");
  if (p.pol * 100n < BigInt(ctx.job().polEst) * MAX_WORSE)
    throw new Stop("The OSG price has moved since you chose this amount, so nothing was sold. Stop here and choose again to see the new numbers.");
  return p;
}
export async function stepAllowOsg(ctx) {
  const amount = BigInt(ctx.job().osgAll);
  const osg = new Contract(ADDRESSES.token, TOKEN_ABI, ctx.read);
  if ((await osg.balanceOf(ctx.wallet)) < amount) throw new Stop("There is less OSG in your wallet than you chose. Cancel and choose again.");
  if (!hashOf(ctx, "approveOsgAll")) {
    await canPay(ctx.read, ctx.wallet, OSG_GAS);
    await sellNow(ctx);
  }
  await approveExact(ctx, "approveOsgAll", osg, ADDRESSES.quickswapRouter, amount);
  put(ctx, { step: 1 });
}
export async function stepSellHalf(ctx) {
  const read = ctx.read;
  const router = new Contract(ADDRESSES.quickswapRouter, ROUTER_ABI, read);
  if (!hashOf(ctx, "sellHalf")) {
    await mayAsk(ctx, "sellHalf", read);
    const p = await sellNow(ctx);
    const args = [p.sell, (p.pol * (10000n - SWAP_SLIP_BPS)) / 10000n, [ADDRESSES.token, ADDRESSES.wpol], ctx.wallet, deadline()];
    const signer = await signerOn(POLYGON_ID, ctx.wallet);
    await router.swapExactTokensForETH.staticCall(...args, { from: ctx.wallet });
    await sendOnce(ctx, "sellHalf", read, () => router.connect(signer).swapExactTokensForETH(...args));
  }
  const r = await mined(read, hashOf(ctx, "sellHalf"), "Polygon");
  if (r.status !== 1) throw failed(ctx, "sellHalf", "The price moved, so the swap did not go through. Your OSG is still in your wallet. Try again.");
  // Both numbers come from the receipt, not from the plan.
  const pol = unwrapped(r), sold = movedOsg(r, "from", ctx.wallet), left = BigInt(ctx.job().osgAll) - sold;
  if (pol <= 0n || sold <= 0n || left <= 0n) throw new Stop("The swap is confirmed but its amounts could not be read. Tap Continue in a minute.");
  put(ctx, { osgSold: sold.toString(), polGot: pol.toString(), osgGot: left.toString(), step: 3 });
}
// Fixes the most POL the LP may use: only what the sale brought. When the
// wallet has almost no other POL, up to 2% of it stays for network fees.
export async function stepPair(ctx) {
  const read = ctx.read, got = BigInt(ctx.job().polGot);
  const [have, bal, keep, fee] = await Promise.all([
    new Contract(ADDRESSES.token, TOKEN_ABI, read).balanceOf(ctx.wallet), read.getBalance(ctx.wallet), gasKeep(read, 3000000n), feeFor(read, ADD_GAS),
  ]);
  if (have < BigInt(ctx.job().osgGot)) throw new Stop("The other half of the OSG is not in your wallet any more. Stop here; what you have stays in your wallet.");
  const least = (got * 98n) / 100n, room = bal - keep;
  const rest = room >= got ? got : room > least ? room : least;
  if (rest > bal - fee) throw new Stop("Your wallet does not show enough POL for the LP and its network fee yet. Tap Continue in a minute, or add a little POL.");
  put(ctx, { polRest: rest.toString(), step: 4 });
}

// ---- stake ------------------------------------------------------------
// 365 days is OSGLPMiningV81; 180 and 540 are the two locks of OSGLPMiningTiers.
const LOCK_ABI = [
  "function paused() view returns (bool)",
  "function minDeposit() view returns (uint256)",
  "function capacityLeft() view returns (uint256)",
  "function openPositionCount(address) view returns (uint256)",
  "function depositDeadline() view returns (uint256)",
];
export const lockAddress = (days) => (days === 365 ? ADDRESSES.lpMining : ADDRESSES.lpTiers);

// The contract's own limits, read before the member signs anything.
// floor: once the member has started, a 2% price move does not stop them halfway.
export async function checkStake(read, wallet, days, amount, polUsd, floor = STAKE_USD) {
  const c = new Contract(lockAddress(days), LOCK_ABI, read);
  const [paused, min, left, open, until] = await Promise.all([
    c.paused(), c.minDeposit(), c.capacityLeft(), c.openPositionCount(wallet), days === 365 ? c.depositDeadline() : 0n,
  ]);
  if (paused || (until > 0n && BigInt(Math.floor(Date.now() / 1000)) >= until)) throw new Stop("This lock is not open for new LP right now. Choose another one.");
  if (!(polUsd > 0)) throw new Stop("The POL price has not loaded yet. Try again in a moment.");
  const worth = await lpWorth(read, amount, polUsd);
  if (worth < floor)
    throw new Stop("Staking needs LP worth $" + STAKE_USD + " or more. This is worth about $" + (Math.floor(worth * 100) / 100).toFixed(2) + ".");
  if (amount < min) throw new Stop("This is less LP than this lock accepts.");
  if (amount > left) throw new Stop("There is not enough room left in this lock. Choose another one.");
  if (Number(open) >= (days === 365 ? 5 : 10)) throw new Stop("You already have the most open positions this lock allows.");
  await canPay(read, wallet, STAKE_GAS);
}

export async function stepStake(ctx) {
  const read = ctx.read;
  const { days } = ctx.job();
  if (!hashOf(ctx, "stake")) {
    await mayAsk(ctx, "stake", read);
    const amount = BigInt(ctx.job().lp);
    await checkStake(read, ctx.wallet, days, amount, ctx.polUsd, STAKE_USD * 0.98);
    const one = days === 365;
    const c = new Contract(lockAddress(days), [one ? "function deposit(uint256)" : "function deposit(uint256,uint8)"], read);
    const args = one ? [amount] : [amount, days === 540 ? 1 : 0];
    const signer = await signerOn(POLYGON_ID, ctx.wallet);
    await c.deposit.staticCall(...args, { from: ctx.wallet });
    const gas = await c.deposit.estimateGas(...args, { from: ctx.wallet });
    // Same allowance as the Miner tab: the referral hook inside needs room.
    await sendOnce(ctx, "stake", read, () => c.connect(signer).deposit(...args, { gasLimit: gas + 900000n }));
  }
  const r = await mined(read, hashOf(ctx, "stake"), "Polygon");
  if (r.status !== 1) throw failed(ctx, "stake", "The stake did not go through. Your LP is still in your wallet. Try again.");
  const b = await read.getBlock(r.blockNumber);
  put(ctx, { until: ((b && b.timestamp) || Math.floor(Date.now() / 1000)) + days * 86400, step: 6 });
}
