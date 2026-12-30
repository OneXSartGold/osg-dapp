// ======================================================================
//  makeLpSteps.js -- one coin -> OSG/POL LP, step by step
//
//  The coin can be USDT or BNB on BNB Chain, ETH on Ethereum, or USDT or
//  POL on Polygon (see SRC). USDT on BNB Chain takes all of these steps:
//
//  1. approve USDT (BNB Chain, exact amount only)
//  2. bridge USDT to native POL on Polygon through LI.FI
//  3. swap part of that POL to OSG on our own QuickSwap pair
//  4. approve OSG for the QuickSwap router (exact amount only)
//  5. add liquidity; the LP lands in the member's own wallet
//
//  BNB and ETH need no step 1. USDT on Polygon is swapped to POL on
//  QuickSwap instead of steps 1 and 2. POL starts at step 3.
//
//  Only the amount the member typed, or the POL it turned into, is ever
//  used. Other POL and OSG in the wallet are never touched.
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

// What a member can pay with. local = already on Polygon, no bridge.
// feeCap is the most a bridge may ask for on top, in the
// chain's own coin. price = where a dollar price is read on chain.
export const SRC = {
  usdt: { name: "USDT", on: "BNB Chain", gas: "BNB", chain: 56, coin: BSC_USDT, dec: 18, feeCap: parseUnits("0.01", 18) },
  bnb: {
    name: "BNB", on: "BNB Chain", gas: "BNB", chain: 56, coin: NATIVE, dec: 18, feeCap: parseUnits("0.01", 18),
    price: { router: "0x10ED43C718714eb63d5aA57B78B54704E256024E", path: ["0xbb4CdB9CBd36B01bD1cBaEBF2De08d9173bc095c", BSC_USDT], dec: 18 },
  },
  usdtp: { name: "USDT", on: "Polygon", gas: "POL", chain: 137, coin: ADDRESSES.usdt, dec: 6, local: true },
  pol: { name: "POL", on: "Polygon", gas: "POL", chain: 137, coin: NATIVE, dec: 18, local: true },
  usdte: { name: "USDT", on: "Ethereum", gas: "ETH", chain: 1, coin: "0xdAC17F958D2ee523a2206206994597C13D831ec7", dec: 6, feeCap: parseUnits("0.002", 18) },
  eth: {
    name: "ETH", on: "Ethereum", gas: "ETH", chain: 1, coin: NATIVE, dec: 18, feeCap: parseUnits("0.002", 18),
    price: {
      router: "0x7a250d5630B4cF539739dF2C5dAcb4c659F2488D",
      path: ["0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2", "0xdAC17F958D2ee523a2206206994597C13D831ec7"], dec: 6,
    },
  },
};
export const srcOf = (job) => SRC[(job && job.src) || "usdt"];

// LI.FI's entry contract, the same on BNB Chain and Polygon (docs.li.fi, smart contract
// addresses). Pinned on purpose: an answer that names any other contract
// is refused, so a wrong or tampered answer cannot move a member's USDT.
export const LIFI_DIAMOND = "0x1231DEB6f5749EF6cE6943a275A1D3E7486F4EaE";
export const LIFI = "https://li.quest/v1";

// Owner's rule: any amount of LP can be made, but one stake must be LP worth
// this many OSG, the OSG side and the POL side together, at the pool's price now.
// The contracts only know a minimum in LP, so this is checked in the app: here,
// and in the Miner tab (App.jsx). STAKE_MIN is the check itself: adding exactly
// 50 OSG and its POL gives a hair less than 100, and that must pass.
export const STAKE_OSG = 100;
export const STAKE_MIN = STAKE_OSG * 0.995;
export const BRIDGE_SLIPPAGE = 0.01;          // 1%
export const MAX_BRIDGE_LOSS = 0.05;          // refuse if the guaranteed POL is worth 5% less
export const SWAP_SLIP_BPS = 100n;            // 1%
export const ADD_SLIP_BPS = 150n;             // 1.5%, as in addLiquidity.js
export const MAX_IMPACT = 0.05;               // refuse a swap that moves the price more than 5%
const DEADLINE = 20 * 60;

export const ERC20 = [
  "function balanceOf(address) view returns (uint256)",
  "function allowance(address,address) view returns (uint256)",
  // No return value here: USDT on Ethereum gives none, and nothing reads it.
  "function approve(address,uint256)",
  "event Transfer(address indexed from, address indexed to, uint256 value)",
];
const BSC_RPCS = ["https://bsc-rpc.publicnode.com", "https://bsc-dataseed.bnbchain.org", "https://1rpc.io/bnb"];
const ETH_RPCS = ["https://ethereum-rpc.publicnode.com", "https://1rpc.io/eth", "https://eth.llamarpc.com"];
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

const reads = {};
function outside(id, urls) {
  if (!reads[id]) {
    reads[id] = new FallbackProvider(
      urls.map((u, i) => ({
        provider: new JsonRpcProvider(u, id, { staticNetwork: true, batchMaxCount: 1 }),
        priority: i + 1,
        weight: 1,
        stallTimeout: 1200,
      })),
      id,
      { quorum: 1 },
    );
  }
  return reads[id];
}
export const bscProvider = () => outside(BSC_ID, BSC_RPCS);
// Where a source coin is read. poly is the app's own Polygon reader.
export const readOf = (src, poly) => (src.chain === BSC_ID ? bscProvider() : src.chain === 1 ? outside(1, ETH_RPCS) : poly);

// Dollars for one coin, from a large on-chain pool. It is also what the
// bridge's answer is checked against, so it never comes from the bridge.
export async function coinPrice(key, polUsd) {
  const src = SRC[key];
  if (key === "pol") return polUsd;
  if (!src.price) return 1;
  const r = new Contract(src.price.router, ROUTER_ABI, readOf(src));
  const out = (await r.getAmountsOut(parseUnits("0.1", 18), src.price.path))[1];
  return Number(formatUnits(out, src.price.dec)) * 10;
}
// What some gas can cost at most on the source chain, in its own coin.
export async function srcFee(src, poly, gas) {
  const read = readOf(src, poly);
  if (src.chain === POLYGON_ID) return feeFor(read, gas);
  return ((await gasPrice(read)) * gas * 3n) / 2n;
}
async function gasPrice(read) {
  const f = await read.getFeeData();
  return f.gasPrice || f.maxFeePerGas || 0n;
}
const KEEP_GAS = 600000n;  // a bridge call is well under this
// Balance, price and the part of it that must stay for the network fee.
export async function readSource(key, wallet, poly, polUsd) {
  const src = SRC[key], read = readOf(src, poly);
  const native = src.coin === NATIVE;
  const [bal, own, price, keep, eth] = await Promise.all([
    native ? 0n : new Contract(src.coin, ERC20, read).balanceOf(wallet),
    read.getBalance(wallet),
    coinPrice(key, polUsd),
    key === "pol" ? gasKeep(read, 3000000n) : key === "usdtp" ? gasKeep(read, 1200000n) : srcFee(src, poly, KEEP_GAS),
    src.chain === 1 ? coinPrice("eth") : 0,
  ]);
  return { bal: native ? own : bal, own, price, keep, native, eth };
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
      throw new Stop("Switch your wallet to " + (chainId === BSC_ID ? "BNB Chain" : chainId === 1 ? "Ethereum" : "Polygon") + " and try again.");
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

// The guard below stands on this number, and one read can be old: ethers
// repeats an answer for 250 ms, and a node can lag. Read twice, keep the higher.
async function countNow(provider, wallet) {
  const a = await provider.getTransactionCount(wallet, "pending");
  await wait(400);
  return Math.max(a, await provider.getTransactionCount(wallet, "pending"));
}

// Sends once. The account's transaction count is saved before the wallet
// opens. If the wallet gives no answer, a later try goes ahead only when
// that count has not moved, i.e. nothing went out.
export async function mayAsk(ctx, name, provider) {
  const old = (ctx.job().sent || {})[name];
  if (old && !old.hash && Date.now() - (old.at || 0) < 60000)
    throw new Stop("Your wallet may still have this request open. Look there first, then try again in a minute.");
  const count = await countNow(provider, ctx.wallet);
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
  // Asks for the receipt itself every 2 seconds. waitForTransaction() looks
  // again only when a new block is seen, so it can miss one already mined.
  let r = null;
  for (const end = Date.now() + 180000; !r && Date.now() < end; ) {
    r = await provider.getTransactionReceipt(hash).catch(() => null);
    if (!r) await wait(2000);
  }
  if (!r) throw new Stop("Still waiting for " + chainName + " to confirm. Tap Continue in a minute; it will not be sent twice.");
  // The receipt can be there before the balances and the count are. Let the
  // node catch up, so the next step never starts from numbers before this one.
  await wait(1200);
  const tx = await provider.getTransaction(hash).catch(() => null);
  for (let i = 0; tx && i < 6; i++) {
    const n = await provider.getTransactionCount(r.from).catch(() => tx.nonce + 1);
    if (n > tx.nonce) break;
    await wait(1000);
  }
  return r;
}

// ---- step 1 + 2: the coin's own chain ---------------------------------
// back = false: src -> POL on Polygon. back = true: POL -> USDT on BNB Chain.
export async function getQuote(wallet, amount, back, src = SRC.usdt) {
  const q = new URLSearchParams({
    fromChain: String(back ? POLYGON_ID : src.chain),
    toChain: String(back ? BSC_ID : POLYGON_ID),
    fromToken: back ? NATIVE : src.coin,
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
export function checkQuote(q, wallet, amount, polUsd, back, src = SRC.usdt, usd = 1) {
  const fromId = back ? POLYGON_ID : src.chain, toId = back ? BSC_ID : POLYGON_ID;
  const fromCoin = back ? NATIVE : src.coin, toCoin = back ? BSC_USDT : NATIVE;
  const bad = (why) => new Stop("The bridge's answer did not pass our safety check (" + why + "), so nothing was sent.");
  const a = (q && q.action) || {}, e = (q && q.estimate) || {}, t = (q && q.transactionRequest) || {};
  if (Number(t.chainId) !== fromId || Number(a.fromChainId) !== fromId || Number(a.toChainId) !== toId) throw bad("network");
  if (!same(t.to, LIFI_DIAMOND) || (fromCoin !== NATIVE && !same(e.approvalAddress, LIFI_DIAMOND))) throw bad("contract");
  if (!a.fromToken || !same(a.fromToken.address, fromCoin) || !a.toToken || !same(a.toToken.address, toCoin)) throw bad("coin");
  if (BigInt(a.fromAmount || 0) !== amount) throw bad("amount");
  if (!same(a.toAddress, wallet) || (t.from && !same(t.from, wallet))) throw bad("receiver");
  // The receiver is written inside the call itself; it must be this wallet.
  if (String(t.data || "").toLowerCase().indexOf(String(wallet).toLowerCase().slice(2)) === -1) throw bad("receiver");
  const value = BigInt(t.value || 0);
  // A chain's own coin is sent as the value itself; anything on top is a fee.
  const fee = value - (fromCoin === NATIVE ? amount : 0n);
  if (fee < 0n || fee > (back ? amount / 50n : src.feeCap)) throw bad("fee");
  const min = BigInt(e.toAmountMin || 0), out = BigInt(e.toAmount || 0);
  if (min <= 0n || out < min) throw bad("result");
  if (!(polUsd > 0)) throw new Stop("The POL price has not loaded yet. Try again in a moment.");
  if (!back && !(usd > 0)) throw new Stop("The " + src.name + " price has not loaded yet. Try again in a moment.");
  const paid = Number(formatUnits(back ? value : amount, back ? 18 : src.dec)) * (back ? polUsd : usd);
  if (Number(formatUnits(min, 18)) * (back ? 1 : polUsd) < paid * (1 - MAX_BRIDGE_LOSS))
    throw new Stop("The bridge would give back more than 5% less than you send. Nothing was sent. A larger amount usually costs less; or try again later.");
  return { to: t.to, data: t.data, value, fee, gasLimit: t.gasLimit ? BigInt(t.gasLimit) : undefined, min, out, tool: q.tool || "" };
}

export async function stepApproveUsdt(ctx) {
  const amount = BigInt(ctx.job().amount);
  const src = srcOf(ctx.job());
  const read = readOf(src, ctx.read);
  if (src.coin === NATIVE) {
    // Nothing to allow. The bridge step checks the balance with the fee added.
    if ((await read.getBalance(ctx.wallet)) <= amount) throw new Stop("Not enough " + src.name + " on " + src.on + " for this amount and the network fee.");
    ctx.save(Object.assign({}, ctx.job(), { step: 1 }));
    return;
  }
  const usdt = new Contract(src.coin, ERC20, read);
  const again = (name) => ctx.save(Object.assign({}, ctx.job(), { sent: Object.assign({}, ctx.job().sent, { [name]: null }) }));
  if ((await usdt.balanceOf(ctx.wallet)) < amount) throw new Stop("Not enough USDT on " + src.on + " in this wallet.");
  const has = await usdt.allowance(ctx.wallet, LIFI_DIAMOND);
  if (has < amount) {
    const signer = await signerOn(src.chain, ctx.wallet);
    const c = usdt.connect(signer);
    // USDT on Ethereum refuses to change an old permission. It has to be 0 first.
    if (src.chain === 1 && has > 0n) {
      const z = await sendOnce(ctx, "clearUsdt", read, () => c.approve(LIFI_DIAMOND, 0n));
      if ((await mined(read, z, src.on)).status !== 1) {
        again("clearUsdt");
        throw new Stop("The old permission was not cleared. Try again.");
      }
    }
    await usdt.approve.staticCall(LIFI_DIAMOND, amount, { from: ctx.wallet });
    const h = await sendOnce(ctx, "approveUsdt", read, () => c.approve(LIFI_DIAMOND, amount));
    const r = await mined(read, h, src.on);
    if (r.status !== 1 || !(await covers(usdt, ctx.wallet, LIFI_DIAMOND, amount))) {
      again("approveUsdt");
      throw new Stop("The permission did not cover the full amount. Try again, and keep the amount the wallet shows.");
    }
  }
  ctx.save(Object.assign({}, ctx.job(), { step: 1 }));
}

export async function stepBridge(ctx) {
  let job = ctx.job();
  const src = srcOf(job);
  const read = readOf(src, ctx.read);
  if (!(job.sent && job.sent.bridge && job.sent.bridge.hash)) {
    await mayAsk(ctx, "bridge", read);
    const amount = BigInt(job.amount);
    const [answer, usd] = await Promise.all([getQuote(ctx.wallet, amount, false, src), coinPrice(job.src || "usdt", ctx.polUsd)]);
    const q = checkQuote(answer, ctx.wallet, amount, ctx.polUsd, false, src, usd);
    const signer = await signerOn(src.chain, ctx.wallet);
    const tx = { to: q.to, data: q.data, value: q.value };
    let gas;
    try {
      gas = await read.estimateGas(Object.assign({ from: ctx.wallet }, tx));
    } catch (e) {
      if (/insufficient funds/i.test(String((e && e.message) || ""))) throw new Stop("Not enough " + src.gas + " for the network fee.");
      throw new Stop("The bridge refused this in a test run, so nothing was sent. Try again in a minute.");
    }
    if ((await read.getBalance(ctx.wallet)) < q.value + (await srcFee(src, ctx.read, (gas * 13n) / 10n)))
      throw new Stop("Not enough " + src.gas + " for " + (src.coin === NATIVE ? "this amount and " : "") + "the network fee, so nothing was sent." + (src.coin === NATIVE ? " Cancel and use a smaller amount." : ""));
    ctx.save(Object.assign({}, ctx.job(), { tool: q.tool, polMin: q.min.toString(), polOut: q.out.toString() }));
    await sendOnce(ctx, "bridge", read, () => signer.sendTransaction(Object.assign({ gasLimit: (gas * 13n) / 10n }, tx)));
  }
  const r = await mined(read, ctx.job().sent.bridge.hash, src.on);
  if (r.status !== 1) {
    ctx.save(Object.assign({}, ctx.job(), { sent: Object.assign({}, ctx.job().sent, { bridge: null }) }));
    throw new Stop("The bridge transaction failed on " + src.on + ". Your " + src.name + " did not leave your wallet. You can try again.");
  }
  ctx.save(Object.assign({}, ctx.job(), { step: 2 }));
}

// One look at the transfer. { state: "wait" | "done" | "refunded" | "other" | "failed" }
export async function bridgeStatus(job) {
  const back = job.kind === "out";
  const toId = back ? BSC_ID : POLYGON_ID;
  const q = new URLSearchParams({ txHash: job.sent.bridge.hash, fromChain: String(back ? POLYGON_ID : srcOf(job).chain), toChain: String(toId) });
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

// ---- USDT on Polygon: allow, then swap all of it to POL on QuickSwap ---
export async function stepAllowFirst(ctx) {
  const read = ctx.read, amount = BigInt(ctx.job().amount);
  const usdt = new Contract(ADDRESSES.usdt, ERC20, read);
  const [have, pol, fee] = await Promise.all([usdt.balanceOf(ctx.wallet), read.getBalance(ctx.wallet), feeFor(read, 400000n)]);
  if (have < amount) throw new Stop("Not enough USDT on Polygon in this wallet.");
  if (pol < fee) throw new Stop("You need a little POL in this wallet for the network fee.");
  if ((await usdt.allowance(ctx.wallet, ADDRESSES.quickswapRouter)) < amount) {
    const signer = await signerOn(POLYGON_ID, ctx.wallet);
    await usdt.approve.staticCall(ADDRESSES.quickswapRouter, amount, { from: ctx.wallet });
    const h = await sendOnce(ctx, "approveFirst", read, () => usdt.connect(signer).approve(ADDRESSES.quickswapRouter, amount));
    const r = await mined(read, h, "Polygon");
    if (r.status !== 1 || !(await covers(usdt, ctx.wallet, ADDRESSES.quickswapRouter, amount))) {
      ctx.save(Object.assign({}, ctx.job(), { sent: Object.assign({}, ctx.job().sent, { approveFirst: null }) }));
      throw new Stop("The permission did not cover the full amount. Try again, and keep the amount the wallet shows.");
    }
  }
  ctx.save(Object.assign({}, ctx.job(), { step: 1 }));
}

export const MAX_FIRST_LOSS = 0.03;  // refuse a USDT swap that gives 3% less than the POL price
export async function firstOut(read, amount) {
  return (await new Contract(ADDRESSES.quickswapRouter, ROUTER_ABI, read).getAmountsOut(amount, [ADDRESSES.usdt, ADDRESSES.wpol]))[1];
}
export async function stepFirst(ctx) {
  const read = ctx.read;
  const router = new Contract(ADDRESSES.quickswapRouter, ROUTER_ABI, read);
  if (!(ctx.job().sent && ctx.job().sent.first && ctx.job().sent.first.hash)) {
    await mayAsk(ctx, "first", read);
    const amount = BigInt(ctx.job().amount);
    if (!(ctx.polUsd > 0)) throw new Stop("The POL price has not loaded yet. Try again in a moment.");
    const out = await firstOut(read, amount);
    if (Number(formatUnits(out, 18)) * ctx.polUsd < Number(formatUnits(amount, 6)) * (1 - MAX_FIRST_LOSS))
      throw new Stop("This swap would give more than 3% less than your USDT is worth, so it was not sent. Try later or use a smaller amount.");
    const args = [amount, (out * (10000n - SWAP_SLIP_BPS)) / 10000n, [ADDRESSES.usdt, ADDRESSES.wpol], ctx.wallet, deadline()];
    const signer = await signerOn(POLYGON_ID, ctx.wallet);
    await router.swapExactTokensForETH.staticCall(...args, { from: ctx.wallet });
    await sendOnce(ctx, "first", read, () => router.connect(signer).swapExactTokensForETH(...args));
  }
  const r = await mined(read, ctx.job().sent.first.hash, "Polygon");
  if (r.status !== 1) {
    ctx.save(Object.assign({}, ctx.job(), { sent: Object.assign({}, ctx.job().sent, { first: null }) }));
    throw new Stop("The price moved, so the swap did not go through. Your USDT is still in your wallet. Try again.");
  }
  const pol = unwrapped(r);
  if (pol <= 0n) throw new Stop("The swap is confirmed but its POL amount could not be read. Tap Continue in a minute.");
  ctx.save(Object.assign({}, ctx.job(), { polGot: pol.toString(), step: 3 }));
}
// POL the router unwrapped for the wallet in this transaction.
export function unwrapped(r) {
  const itf = new Interface(["event Withdrawal(address indexed src, uint256 wad)"]);
  let sum = 0n;
  for (const l of r.logs) {
    if (!same(l.address, ADDRESSES.wpol)) continue;
    let d = null;
    try {
      d = itf.parseLog(l);
    } catch (e) {}
    if (d && same(d.args.src, ADDRESSES.quickswapRouter)) sum += d.args.wad;
  }
  return sum;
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
    // Someone who paid from Polygon already has fee money besides this.
    let use = srcOf(ctx.job()).local ? got : got - keep;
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

// What an amount of LP is worth now, in dollars.
// What this LP is worth in OSG now, both coins together.
export async function lpWorth(read, lp) {
  const [rv, total] = await Promise.all([reserves(read), new Contract(ADDRESSES.lpPair, LP_TOKEN_ABI, read).totalSupply()]);
  return Number(formatUnits((lp * rv.osg * 2n) / total, 18));
}
// Smallest LP the 180/540-day miner accepts.
export async function minLp(read) {
  const t = new Contract(ADDRESSES.lpTiers, ["function minDeposit() view returns (uint256)"], read);
  return t.minDeposit();
}
export async function lpFor(read, polSide) {
  const rv = await reserves(read);
  const total = await new Contract(ADDRESSES.lpPair, LP_TOKEN_ABI, read).totalSupply();
  return (polSide * total) / rv.pol;
}
