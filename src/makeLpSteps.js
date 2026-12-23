// ======================================================================
//  makeLpSteps.js -- BNB Chain USDT -> OSG/POL LP, step by step
//
//  1. approve USDT (BNB Chain, exact amount only)
//  2. bridge USDT to native POL on Polygon through LI.FI
//  3. swap part of that POL to OSG on our own QuickSwap pair
//  4. approve OSG for the QuickSwap router (exact amount only)
//  5. add liquidity; the LP lands in the member's own wallet
//
//  Only the POL that arrived from step 2 is ever used. POL and OSG the
//  member already held are never touched.
//
//  Nothing here holds keys or funds. Every write is simulated first and
//  signed by the member. A transfer that may already have gone out is
//  never sent a second time (see sendOnce).
// ======================================================================
import { BrowserProvider, Contract, FallbackProvider, Interface, JsonRpcProvider, formatUnits, parseUnits } from "ethers";
import { ADDRESSES, PAIR_ABI, ROUTER_ABI, TOKEN_ABI, LP_TOKEN_ABI } from "./contracts.js";

export const BSC_ID = 56;
export const POLYGON_ID = 137;
export const BSC_USDT = "0x55d398326f99059fF775485246999027B3197955"; // 18 decimals on BNB Chain
export const NATIVE = "0x0000000000000000000000000000000000000000";

// LI.FI's entry contract, the same on BNB Chain and Polygon (docs.li.fi, smart contract
// addresses). Pinned on purpose: an answer that names any other contract
// is refused, so a wrong or tampered answer cannot move a member's USDT.
export const LIFI_DIAMOND = "0x1231DEB6f5749EF6cE6943a275A1D3E7486F4EaE";
export const LIFI = "https://li.quest/v1";

export const MIN_USDT = 10;
export const MAX_USDT = 500;
export const BRIDGE_SLIPPAGE = 0.01;          // 1%
export const MAX_BRIDGE_LOSS = 0.05;          // refuse if the guaranteed POL is worth 5% less
const MAX_NATIVE_FEE = parseUnits("0.01", 18); // most BNB a bridge may ask for on top
export const SWAP_SLIP_BPS = 100n;            // 1%
export const ADD_SLIP_BPS = 150n;             // 1.5%, as in addLiquidity.js
export const MAX_IMPACT = 0.05;               // refuse a swap that moves the price more than 5%
const DEADLINE = 20 * 60;

export const ERC20 = [
  "function balanceOf(address) view returns (uint256)",
  "function allowance(address,address) view returns (uint256)",
  "function approve(address,uint256) returns (bool)",
  "event Transfer(address indexed from, address indexed to, uint256 value)",
];
const BSC_RPCS = ["https://bsc-rpc.publicnode.com", "https://bsc-dataseed.bnbchain.org", "https://1rpc.io/bnb"];
const BSC_PARAMS = {
  chainId: "0x38",
  chainName: "BNB Smart Chain",
  nativeCurrency: { name: "BNB", symbol: "BNB", decimals: 18 },
  rpcUrls: ["https://bsc-dataseed.bnbchain.org"],
  blockExplorerUrls: ["https://bscscan.com"],
};

export const same = (a, b) => String(a || "").toLowerCase() === String(b || "").toLowerCase();
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
export class Stop extends Error {}     // a plain sentence for the member

let bscRead = null;
export function bscProvider() {
  if (!bscRead) {
    bscRead = new FallbackProvider(
      BSC_RPCS.map((u, i) => ({
        provider: new JsonRpcProvider(u, BSC_ID, { staticNetwork: true, batchMaxCount: 1 }),
        priority: i + 1,
        weight: 1,
        stallTimeout: 1200,
      })),
      BSC_ID,
      { quorum: 1 },
    );
  }
  return bscRead;
}

export async function readBsc(wallet) {
  const p = bscProvider();
  const [usdt, bnb] = await Promise.all([new Contract(BSC_USDT, ERC20, p).balanceOf(wallet), p.getBalance(wallet)]);
  return { usdt, bnb };
}

// ---- saved progress: one job per wallet, kept on this device ----------
const keyOf = (w) => "osg:makelp:" + String(w).toLowerCase();
export function loadJob(w) {
  try {
    const raw = localStorage.getItem(keyOf(w));
    return raw ? JSON.parse(raw) : null;
  } catch (e) {
    return null;
  }
}
export function saveJob(w, job) {
  // Progress is what stops a second send, so a browser that cannot keep it
  // must not start.
  localStorage.setItem(keyOf(w), JSON.stringify(job));
  return job;
}
export function clearJob(w) {
  try {
    localStorage.removeItem(keyOf(w));
  } catch (e) {}
}

// ---- wallet -----------------------------------------------------------
export async function signerOn(chainId, wallet) {
  const eth = window.ethereum;
  if (!eth) throw new Stop("No wallet found in this browser.");
  const hex = "0x" + chainId.toString(16);
  if ((await eth.request({ method: "eth_chainId" })) !== hex) {
    try {
      await eth.request({ method: "wallet_switchEthereumChain", params: [{ chainId: hex }] });
    } catch (e) {
      const code = e && (e.code || (e.data && e.data.originalError && e.data.originalError.code));
      if (code === 4902 && chainId === BSC_ID) {
        await eth.request({ method: "wallet_addEthereumChain", params: [BSC_PARAMS] });
      } else throw e;
    }
    if ((await eth.request({ method: "eth_chainId" })) !== hex)
      throw new Stop("Switch your wallet to " + (chainId === BSC_ID ? "BNB Chain" : "Polygon") + " and try again.");
  }
  const signer = await new BrowserProvider(eth).getSigner();
  if (!same(await signer.getAddress(), wallet))
    throw new Stop("Your wallet is on a different account now. Go back to the account you started with.");
  return signer;
}

const rejected = (e) => {
  const c = e && (e.code || (e.info && e.info.error && e.info.error.code));
  return c === 4001 || c === "ACTION_REJECTED" || /user (rejected|denied)/i.test(String((e && e.message) || ""));
};

// Sends once. The account's transaction count is saved before the wallet
// opens. If the wallet gives no answer, a later try goes ahead only when
// that count has not moved, i.e. nothing went out.
export async function mayAsk(ctx, name, provider) {
  const old = (ctx.job().sent || {})[name];
  if (old && !old.hash && Date.now() - (old.at || 0) < 60000)
    throw new Stop("Your wallet may still have this request open. Look there first, then try again in a minute.");
  const count = await provider.getTransactionCount(ctx.wallet, "pending");
  if (old && !old.hash && count > old.count)
    throw new Stop(
      "A transaction may already have gone out from your wallet, so this was not sent again. Open your wallet's activity and check the last transaction.",
    );
  return count;
}

export async function sendOnce(ctx, name, provider, send) {
  const old = (ctx.job().sent || {})[name];
  if (old && old.hash) return old.hash;
  const count = await mayAsk(ctx, name, provider);
  const mark = (v) => ctx.save(Object.assign({}, ctx.job(), { sent: Object.assign({}, ctx.job().sent, { [name]: v }) }));
  mark({ count, at: Date.now() });
  try {
    const tx = await send();
    mark({ count, at: Date.now(), hash: tx.hash });
    return tx.hash;
  } catch (e) {
    if (rejected(e)) mark(null);
    throw e;
  }
}

// A node can lag a moment behind the receipt, so look a few times.
export async function covers(coin, owner, spender, amount) {
  for (let i = 0; i < 5; i++) {
    if ((await coin.allowance(owner, spender)) >= amount) return true;
    await wait(1500);
  }
  return false;
}

export async function mined(provider, hash, chainName) {
  let r = null;
  try {
    r = await provider.waitForTransaction(hash, 1, 180000);
  } catch (e) {}
  if (!r) throw new Stop("Still waiting for " + chainName + " to confirm. Tap Continue in a minute; it will not be sent twice.");
  return r;
}

// ---- step 1 + 2: BNB Chain -------------------------------------------
// back = false: USDT on BNB Chain -> POL on Polygon. back = true: the other way.
export async function getQuote(wallet, amount, back) {
  const q = new URLSearchParams({
    fromChain: String(back ? POLYGON_ID : BSC_ID),
    toChain: String(back ? BSC_ID : POLYGON_ID),
    fromToken: back ? NATIVE : BSC_USDT,
    toToken: back ? BSC_USDT : NATIVE,
    fromAmount: amount.toString(),
    fromAddress: wallet,
    toAddress: wallet,
    slippage: String(BRIDGE_SLIPPAGE),
  });
  let res;
  try {
    res = await fetch(LIFI + "/quote?" + q.toString());
  } catch (e) {
    throw new Stop("The bridge service did not answer. Check your connection and try again.");
  }
  if (res.status === 429) throw new Stop("The bridge service is busy for this connection. Try again later.");
  if (!res.ok) throw new Stop("The bridge has no route for this amount right now. Try again later or change the amount.");
  return res.json();
}

// Refuses any answer that is not exactly what was asked for.
export function checkQuote(q, wallet, amount, polUsd, back) {
  const fromId = back ? POLYGON_ID : BSC_ID, toId = back ? BSC_ID : POLYGON_ID;
  const fromCoin = back ? NATIVE : BSC_USDT, toCoin = back ? BSC_USDT : NATIVE;
  const bad = (why) => new Stop("The bridge's answer did not pass our safety check (" + why + "), so nothing was sent.");
  const a = (q && q.action) || {}, e = (q && q.estimate) || {}, t = (q && q.transactionRequest) || {};
  if (Number(t.chainId) !== fromId || Number(a.fromChainId) !== fromId || Number(a.toChainId) !== toId) throw bad("network");
  if (!same(t.to, LIFI_DIAMOND) || (!back && !same(e.approvalAddress, LIFI_DIAMOND))) throw bad("contract");
  if (!a.fromToken || !same(a.fromToken.address, fromCoin) || !a.toToken || !same(a.toToken.address, toCoin)) throw bad("coin");
  if (BigInt(a.fromAmount || 0) !== amount) throw bad("amount");
  if (!same(a.toAddress, wallet) || (t.from && !same(t.from, wallet))) throw bad("receiver");
  // The receiver is written inside the call itself; it must be this wallet.
  if (String(t.data || "").toLowerCase().indexOf(String(wallet).toLowerCase().slice(2)) === -1) throw bad("receiver");
  const value = BigInt(t.value || 0);
  // POL is sent as the value itself; anything on top of it is a fee.
  if (back ? value < amount || value > amount + amount / 50n : value > MAX_NATIVE_FEE) throw bad("fee");
  const min = BigInt(e.toAmountMin || 0), out = BigInt(e.toAmount || 0);
  if (min <= 0n || out < min) throw bad("result");
  if (!(polUsd > 0)) throw new Stop("The POL price has not loaded yet. Try again in a moment.");
  const paid = Number(formatUnits(back ? value : amount, 18)) * (back ? polUsd : 1);
  if (Number(formatUnits(min, 18)) * (back ? 1 : polUsd) < paid * (1 - MAX_BRIDGE_LOSS))
    throw new Stop("The bridge would give back more than 5% less than you send. Nothing was sent. Try again later.");
  return { to: t.to, data: t.data, value, gasLimit: t.gasLimit ? BigInt(t.gasLimit) : undefined, min, out, tool: q.tool || "" };
}

export async function stepApproveUsdt(ctx) {
  const amount = BigInt(ctx.job().amount);
  const read = bscProvider();
  const usdt = new Contract(BSC_USDT, ERC20, read);
  if ((await usdt.balanceOf(ctx.wallet)) < amount) throw new Stop("Not enough USDT on BNB Chain in this wallet.");
  if ((await usdt.allowance(ctx.wallet, LIFI_DIAMOND)) < amount) {
    const signer = await signerOn(BSC_ID, ctx.wallet);
    const c = new Contract(BSC_USDT, ERC20, signer);
    await usdt.approve.staticCall(LIFI_DIAMOND, amount, { from: ctx.wallet });
    const h = await sendOnce(ctx, "approveUsdt", read, () => c.approve(LIFI_DIAMOND, amount));
    const r = await mined(read, h, "BNB Chain");
    if (r.status !== 1 || !(await covers(usdt, ctx.wallet, LIFI_DIAMOND, amount))) {
      ctx.save(Object.assign({}, ctx.job(), { sent: Object.assign({}, ctx.job().sent, { approveUsdt: null }) }));
      throw new Stop("The permission did not cover the full amount. Try again, and keep the amount the wallet shows.");
    }
  }
  ctx.save(Object.assign({}, ctx.job(), { step: 1 }));
}

export async function stepBridge(ctx) {
  const read = bscProvider();
  let job = ctx.job();
  if (!(job.sent && job.sent.bridge && job.sent.bridge.hash)) {
    await mayAsk(ctx, "bridge", read);
    const amount = BigInt(job.amount);
    const q = checkQuote(await getQuote(ctx.wallet, amount), ctx.wallet, amount, ctx.polUsd);
    const signer = await signerOn(BSC_ID, ctx.wallet);
    const tx = { to: q.to, data: q.data, value: q.value };
    let gas;
    try {
      gas = await read.estimateGas(Object.assign({ from: ctx.wallet }, tx));
    } catch (e) {
      if (/insufficient funds/i.test(String((e && e.message) || ""))) throw new Stop("Not enough BNB for the network fee.");
      throw new Stop("The bridge refused this in a test run, so nothing was sent. Try again in a minute.");
    }
    ctx.save(Object.assign({}, ctx.job(), { tool: q.tool, polMin: q.min.toString(), polOut: q.out.toString() }));
    await sendOnce(ctx, "bridge", read, () => signer.sendTransaction(Object.assign({ gasLimit: (gas * 13n) / 10n }, tx)));
  }
  const r = await mined(read, ctx.job().sent.bridge.hash, "BNB Chain");
  if (r.status !== 1) {
    ctx.save(Object.assign({}, ctx.job(), { sent: Object.assign({}, ctx.job().sent, { bridge: null }) }));
    throw new Stop("The bridge transaction failed on BNB Chain. Your USDT did not leave your wallet. You can try again.");
  }
  ctx.save(Object.assign({}, ctx.job(), { step: 2 }));
}

// One look at the transfer. { state: "wait" | "done" | "refunded" | "other" | "failed" }
export async function bridgeStatus(job) {
  const back = job.kind === "out";
  const toId = back ? BSC_ID : POLYGON_ID;
  const q = new URLSearchParams({ txHash: job.sent.bridge.hash, fromChain: String(back ? POLYGON_ID : BSC_ID), toChain: String(toId) });
  // Never a stored answer, and never stuck on one that does not come.
  const cut = new AbortController();
  const id = setTimeout(() => cut.abort(), 10000);
  let res;
  try {
    res = await fetch(LIFI + "/status?" + q.toString(), { cache: "no-store", signal: cut.signal });
  } finally {
    clearTimeout(id);
  }
  if (!res.ok) return { state: "wait" };   // not indexed yet: unknown, never "failed"
  const s = await res.json();
  const link = /^https:\/\/([a-z0-9-]+\.)?li\.fi\//.test(s.lifiExplorerLink || "") ? s.lifiExplorerLink : "";
  if (s.status === "FAILED") return { state: "failed", link };
  if (s.status !== "DONE") return { state: "wait", link };
  if (s.substatus === "REFUNDED") return { state: "refunded", link };
  const rc = s.receiving || {};
  if (Number(rc.chainId) !== toId || !rc.token || !same(rc.token.address, back ? BSC_USDT : NATIVE) || !(BigInt(rc.amount || 0) > 0n))
    return { state: "other", link };
  return { state: "done", link, amount: BigInt(rc.amount) };
}

// ---- step 3, 4, 5: Polygon -------------------------------------------
function sqrt(n) {
  if (n < 2n) return n;
  let x = n, y = (x + 1n) / 2n;
  while (y < x) {
    x = y;
    y = (x + n / x) / 2n;
  }
  return x;
}
// How much POL to swap so the rest pairs with the OSG bought (V2, 0.3% fee).
export function swapPart(reservePol, pol) {
  return (sqrt(reservePol * (reservePol * 3988009n + pol * 3988000n)) - reservePol * 1997n) / 1994n;
}
export function outFor(inAmt, rIn, rOut) {
  const f = inAmt * 997n;
  return (f * rOut) / (rIn * 1000n + f);
}
export async function reserves(read) {
  const pair = new Contract(ADDRESSES.lpPair, PAIR_ABI, read);
  const [r, t0] = await Promise.all([pair.getReserves(), pair.token0()]);
  return same(t0, ADDRESSES.token) ? { osg: r[0], pol: r[1] } : { osg: r[1], pol: r[0] };
}
// What a given amount of POL turns into. Used for the preview and step 3.
export function plan(pol, rv) {
  const swap = swapPart(rv.pol, pol);
  const osg = outFor(swap, rv.pol, rv.osg);
  const before = Number(rv.pol) / Number(rv.osg);
  const after = Number(rv.pol + swap) / Number(rv.osg - osg);
  return { swap, osg, rest: pol - swap, impact: after / before - 1 };
}
// What some gas can cost at most, and the POL kept back for steps still to come.
export async function feeFor(read, gas) {
  // From the latest block, not getFeeData(): on Polygon that asks a separate
  // gas-station website, and this must not depend on it.
  const b = await read.getBlock("latest");
  const price = ((b && b.baseFeePerGas) || 0n) * 2n + 60000000000n;
  return price * gas;
}
export async function gasKeep(read, gas) {
  const need = await feeFor(read, gas || 1500000n);
  const floor = parseUnits("0.5", 18);
  return need > floor ? need : floor;
}
export const deadline = () => Math.floor(Date.now() / 1000) + DEADLINE;

export async function stepSwap(ctx) {
  const read = ctx.read;
  const router = new Contract(ADDRESSES.quickswapRouter, ROUTER_ABI, read);
  if (!(ctx.job().sent && ctx.job().sent.swap && ctx.job().sent.swap.hash)) {
    await mayAsk(ctx, "swap", read);
    const got = BigInt(ctx.job().polGot);
    // Enough for these steps and for staking the LP afterwards: a wallet asks
    // for the whole gas limit up front, and a stake needs a large one.
    const keep = await gasKeep(read, 3000000n);
    const bal = await read.getBalance(ctx.wallet);
    // Never more than arrived, and always leave the fee money in the wallet.
    let use = got - keep;
    if (bal - keep < use) use = bal - keep;
    if (use <= 0n) throw new Stop("Not enough POL left after keeping some for the network fee.");
    const pl = plan(use, await reserves(read));
    if (pl.impact > MAX_IMPACT)
      throw new Stop("This would move the OSG price by more than 5%, so it was not sent. Your POL is safe in your wallet. Try later or use a smaller amount.");
    const path = [ADDRESSES.wpol, ADDRESSES.token];
    const out = (await router.getAmountsOut(pl.swap, path))[1];
    const min = (out * (10000n - SWAP_SLIP_BPS)) / 10000n;
    const signer = await signerOn(POLYGON_ID, ctx.wallet);
    const args = [min, path, ctx.wallet, deadline()];
    await router.swapExactETHForTokens.staticCall(...args, { value: pl.swap, from: ctx.wallet });
    ctx.save(Object.assign({}, ctx.job(), { polRest: (use - pl.swap).toString(), polSwap: pl.swap.toString() }));
    await sendOnce(ctx, "swap", read, () => router.connect(signer).swapExactETHForTokens(...args, { value: pl.swap }));
  }
  const r = await mined(read, ctx.job().sent.swap.hash, "Polygon");
  if (r.status !== 1) {
    ctx.save(Object.assign({}, ctx.job(), { sent: Object.assign({}, ctx.job().sent, { swap: null }) }));
    throw new Stop("The price moved, so the swap did not go through. Your POL is still in your wallet. Try again.");
  }
  const itf = new Interface(ERC20);
  let osg = 0n;
  for (const l of r.logs) {
    if (!same(l.address, ADDRESSES.token)) continue;
    let d = null;
    try {
      d = itf.parseLog(l);
    } catch (e) {}
    if (d && d.name === "Transfer" && same(d.args.to, ctx.wallet)) osg += d.args.value;
  }
  if (osg <= 0n) throw new Stop("The swap is confirmed but its OSG amount could not be read. Tap Continue in a minute.");
  ctx.save(Object.assign({}, ctx.job(), { osgGot: osg.toString(), step: 4 }));
}

// "Use my coins": nothing is swapped. Checks what the member chose against
// the wallet as it is now, and fixes the most POL the LP may use. Sends nothing.
export async function readMine(read, wallet) {
  const [osg, pol, keep, rv, min] = await Promise.all([
    new Contract(ADDRESSES.token, TOKEN_ABI, read).balanceOf(wallet), read.getBalance(wallet), gasKeep(read, 2500000n), reserves(read), minLp(read),
  ]);
  const total = await new Contract(ADDRESSES.lpPair, LP_TOKEN_ABI, read).totalSupply();
  return { osg, pol, keep, rv, min, total };
}
export async function stepReady(ctx) {
  const read = ctx.read;
  const osg = BigInt(ctx.job().osgWant);
  const [have, bal, keep, rv] = await Promise.all([
    new Contract(ADDRESSES.token, TOKEN_ABI, read).balanceOf(ctx.wallet), read.getBalance(ctx.wallet), gasKeep(read, 1000000n), reserves(read),
  ]);
  if (have < osg) throw new Stop("There is less OSG in your wallet than you chose. Stop here and choose again.");
  const need = (osg * rv.pol) / rv.osg;
  // Never more than the amount the member saw, plus 3% for a price move.
  const cap = (BigInt(ctx.job().polWant) * 103n) / 100n;
  let rest = need < cap ? need + need / 100n : cap;
  if (rest > cap) rest = cap;
  if (rest > bal - keep) rest = bal - keep;
  if (rest < (need * 97n) / 100n)
    throw new Stop("The POL for this LP is not enough any more, or the price has moved. Nothing was sent. Stop here and choose again.");
  ctx.save(Object.assign({}, ctx.job(), { osgGot: osg.toString(), polRest: rest.toString(), step: 4 }));
}

export async function stepApproveOsg(ctx) {
  const read = ctx.read;
  const amount = BigInt(ctx.job().osgGot);
  const osg = new Contract(ADDRESSES.token, TOKEN_ABI, read);
  if ((await osg.allowance(ctx.wallet, ADDRESSES.quickswapRouter)) < amount) {
    const signer = await signerOn(POLYGON_ID, ctx.wallet);
    await osg.approve.staticCall(ADDRESSES.quickswapRouter, amount, { from: ctx.wallet });
    const h = await sendOnce(ctx, "approveOsg", read, () => osg.connect(signer).approve(ADDRESSES.quickswapRouter, amount));
    const r = await mined(read, h, "Polygon");
    if (r.status !== 1 || !(await covers(osg, ctx.wallet, ADDRESSES.quickswapRouter, amount))) {
      ctx.save(Object.assign({}, ctx.job(), { sent: Object.assign({}, ctx.job().sent, { approveOsg: null }) }));
      throw new Stop("The permission did not cover the full amount. Try again, and keep the amount the wallet shows.");
    }
  }
  ctx.save(Object.assign({}, ctx.job(), { step: 5 }));
}

export async function stepAdd(ctx) {
  const read = ctx.read;
  const router = new Contract(ADDRESSES.quickswapRouter, ROUTER_ABI, read);
  if (!(ctx.job().sent && ctx.job().sent.add && ctx.job().sent.add.hash)) {
    await mayAsk(ctx, "add", read);
    const rv = await reserves(read);
    let osg = BigInt(ctx.job().osgGot);
    const rest = BigInt(ctx.job().polRest);
    let pol = (osg * rv.pol) / rv.osg;
    if (pol > rest) {
      pol = rest;
      osg = (rest * rv.osg) / rv.pol;
    }
    const low = (x) => (x * (10000n - ADD_SLIP_BPS)) / 10000n;
    const args = [ADDRESSES.token, osg, low(osg), low(pol), ctx.wallet, deadline()];
    const signer = await signerOn(POLYGON_ID, ctx.wallet);
    await router.addLiquidityETH.staticCall(...args, { value: pol, from: ctx.wallet });
    await sendOnce(ctx, "add", read, () => router.connect(signer).addLiquidityETH(...args, { value: pol }));
  }
  const r = await mined(read, ctx.job().sent.add.hash, "Polygon");
  if (r.status !== 1) {
    ctx.save(Object.assign({}, ctx.job(), { sent: Object.assign({}, ctx.job().sent, { add: null }) }));
    throw new Stop("The price moved, so the LP was not made. Your OSG and POL are still in your wallet. Try again.");
  }
  let lp = 0n;
  const itf = new Interface(ERC20);
  for (const l of r.logs) {
    if (!same(l.address, ADDRESSES.lpPair)) continue;
    let d = null;
    try {
      d = itf.parseLog(l);
    } catch (e) {}
    if (d && d.name === "Transfer" && same(d.args.to, ctx.wallet)) lp += d.args.value;
  }
  ctx.save(Object.assign({}, ctx.job(), { lpGot: lp.toString(), step: 6 }));
}

// Smallest LP the 180/540-day miner accepts, to warn before anything is sent.
export async function minLp(read) {
  const t = new Contract(ADDRESSES.lpTiers, ["function minDeposit() view returns (uint256)"], read);
  return t.minDeposit();
}
export async function lpFor(read, polSide) {
  const rv = await reserves(read);
  const total = await new Contract(ADDRESSES.lpPair, LP_TOKEN_ABI, read).totalSupply();
  return (polSide * total) / rv.pol;
}
