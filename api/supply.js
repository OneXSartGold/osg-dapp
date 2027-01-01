// ══════════════════════════════════════════════════════════
//  /api/supply.js   — Vercel serverless function
//  Public OSG supply figures for data aggregators (CoinGecko, CMC).
//
//    GET /api/supply?q=circulating   (default)
//    GET /api/supply?q=total
//    GET /api/supply?q=max
//    GET /api/supply?q=claimed24h    OSG minted into wallets in the last 24 hours
//
//  Answers text/plain: the bare number, up to 6 decimals, no thousands
//  separator (e.g. 640418.123456). Errors answer 503 "unavailable".
//
//  circulating = totalSupply - balanceOf(Treasury) - balanceOf(Reward
//  Storage), the same method as the whitepaper. Read-only and public,
//  so there is no same-site check. The dRPC key (Vercel env DRPC_KEY)
//  is used on the server only, with public nodes as fallback.
// ══════════════════════════════════════════════════════════

const TOKEN = "0xba05176748347944CC26900c821AbFeBeBC57415";
const TREASURY = "0x4669b2d38098Ae28D0332F03D1630B334aDDDF50";
const REWARD_STORAGE = "0xa0b2DcB18Cf0BdF61bcB9D33F538167dF501BEcB";
const MAX_SUPPLY = "23000000";
const PUBLIC_RPCS = ["https://polygon-bor-rpc.publicnode.com", "https://polygon.drpc.org"];
const TIMEOUT_MS = 4000;

const SEL_TOTAL_SUPPLY = "0x18160ddd";
const SEL_BALANCE_OF = "0x70a08231";

function balanceOfData(addr) {
  return SEL_BALANCE_OF + addr.toLowerCase().replace(/^0x/, "").padStart(64, "0");
}

/** 18-decimal integer -> plain decimal string, cut (not rounded) to 6 decimals. */
export function formatUnits6(v) {
  const neg = v < 0n;
  if (neg) v = -v;
  const whole = v / 10n ** 18n;
  const frac = ((v % 10n ** 18n) / 10n ** 12n).toString().padStart(6, "0").replace(/0+$/, "");
  return (neg ? "-" : "") + whole.toString() + (frac ? "." + frac : "");
}

function rpcUrls() {
  const key = process.env.DRPC_KEY || "";
  return (key ? ["https://lb.drpc.live/polygon/" + key] : []).concat(PUBLIC_RPCS);
}

/** One batch of three eth_calls; tries each RPC in turn. */
async function readSupply() {
  const calls = [
    { jsonrpc: "2.0", id: 1, method: "eth_call", params: [{ to: TOKEN, data: SEL_TOTAL_SUPPLY }, "latest"] },
    { jsonrpc: "2.0", id: 2, method: "eth_call", params: [{ to: TOKEN, data: balanceOfData(TREASURY) }, "latest"] },
    { jsonrpc: "2.0", id: 3, method: "eth_call", params: [{ to: TOKEN, data: balanceOfData(REWARD_STORAGE) }, "latest"] },
  ];
  for (const url of rpcUrls()) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
    try {
      const r = await fetch(url, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(calls),
        signal: ctrl.signal,
      });
      if (!r.ok) continue;
      const out = await r.json();
      if (!Array.isArray(out)) continue;
      const byId = {};
      for (const o of out) if (o && typeof o.result === "string" && /^0x[0-9a-f]+$/i.test(o.result)) byId[o.id] = BigInt(o.result);
      if (byId[1] === undefined || byId[2] === undefined || byId[3] === undefined) continue;
      return { total: byId[1], treasury: byId[2], storage: byId[3] };
    } catch (e) {
      // try the next RPC
    } finally {
      clearTimeout(timer);
    }
  }
  throw new Error("RPC unavailable");
}

// Reward Storage logs one RewardClaimed for every claim, and one RewardRestored
// when the mint behind a claim failed and the amount went back.
const T_CLAIMED = "0x106f923f993c2149d49b4255ff723acafa1f2d94393f561d3eda32ae348f7241";
const T_RESTORED = "0xcc4ee11f73cca94b4487da4c09125de94ce0cb9e61bff8027455cc0001e7abd9";
const DAY_S = 86400;
const GUESS_BLOCKS = 57600;   // about a day of Polygon blocks; the real pace is measured below
const LOG_SPAN = 10000;       // blocks per eth_getLogs
const hex = (n) => "0x" + n.toString(16);

/** One JSON-RPC batch; tries each RPC in turn. Every call must come back with a result. */
async function rpcBatch(calls, ms) {
  for (const url of rpcUrls()) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), ms);
    try {
      const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(calls), signal: ctrl.signal });
      if (!r.ok) continue;
      const out = await r.json();
      if (!Array.isArray(out)) continue;
      const byId = {};
      for (const o of out) if (o && !o.error && o.result !== undefined && o.result !== null) byId[o.id] = o.result;
      if (calls.some((c) => byId[c.id] === undefined)) continue;
      return byId;
    } catch (e) {
      // try the next RPC
    } finally {
      clearTimeout(timer);
    }
  }
  throw new Error("RPC unavailable");
}

/** OSG claimed into wallets over the last 24 hours, from the Reward Storage logs. */
export async function readClaimedDay() {
  const call = (id, method, params) => ({ jsonrpc: "2.0", id, method, params });
  const now = (await rpcBatch([call(1, "eth_getBlockByNumber", ["latest", false])], TIMEOUT_MS))[1];
  const n = Number(BigInt(now.number));
  const old = (await rpcBatch([call(1, "eth_getBlockByNumber", [hex(n - GUESS_BLOCKS), false])], TIMEOUT_MS))[1];
  const perBlock = (Number(BigInt(now.timestamp)) - Number(BigInt(old.timestamp))) / GUESS_BLOCKS;
  if (!(perBlock > 0.2 && perBlock < 20)) throw new Error("block pace");
  const from = n - Math.round(DAY_S / perBlock) + 1;
  const calls = [];
  for (let lo = from; lo <= n; lo += LOG_SPAN)
    calls.push(call(calls.length + 1, "eth_getLogs", [{ address: REWARD_STORAGE, fromBlock: hex(lo), toBlock: hex(Math.min(lo + LOG_SPAN - 1, n)), topics: [[T_CLAIMED, T_RESTORED]] }]));
  if (calls.length > 60) throw new Error("range");
  const out = await rpcBatch(calls, 2 * TIMEOUT_MS);
  let sum = 0n;
  for (const c of calls)
    for (const l of out[c.id]) {
      const t = String(l.topics[0]).toLowerCase();
      if (t === T_CLAIMED) sum += BigInt(l.data);
      else if (t === T_RESTORED) sum -= BigInt(l.data);
    }
  return sum < 0n ? 0n : sum;
}

// The edge cache is keyed by the whole URL, so extra query text would reach
// this function every time and each run costs RPC calls. A warm instance
// therefore keeps the last answer for five minutes, shares one read between
// requests that arrive together, and on a failed read gives the last answer
// again while it is under fifteen minutes old.
const FRESH_MS = 300000;
const STALE_MS = 900000;
const keptAnswers = new Map();
export function forgetKept() {
  keptAnswers.clear();
}
export async function kept(key, read) {
  let k = keptAnswers.get(key);
  if (!k) keptAnswers.set(key, (k = { t: 0, v: undefined, p: null }));
  if (k.v !== undefined && Date.now() - k.t < FRESH_MS) return k.v;
  if (!k.p)
    k.p = read()
      .then((v) => {
        k.v = v;
        k.t = Date.now();
        return v;
      })
      .finally(() => {
        k.p = null;
      });
  try {
    return await k.p;
  } catch (e) {
    if (k.v !== undefined && Date.now() - k.t < STALE_MS) return k.v;
    throw e;
  }
}

export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Content-Type", "text/plain; charset=utf-8");
  if (req.method !== "GET") {
    res.setHeader("Cache-Control", "no-store");
    return res.status(405).send("GET only");
  }
  const q = String((req.query && req.query.q) || "circulating").toLowerCase();
  if (q !== "total" && q !== "circulating" && q !== "max" && q !== "claimed24h") {
    res.setHeader("Cache-Control", "no-store");
    return res.status(400).send("q must be total, circulating, max or claimed24h");
  }
  if (q === "claimed24h") {
    try {
      const v = await kept("claimed24h", readClaimedDay);
      res.setHeader("Cache-Control", "public, s-maxage=300, stale-while-revalidate=900");
      return res.status(200).send(formatUnits6(v));
    } catch (e) {
      res.setHeader("Cache-Control", "no-store");
      return res.status(503).send("unavailable");
    }
  }
  if (q === "max") {
    res.setHeader("Cache-Control", "public, s-maxage=300, stale-while-revalidate=600");
    return res.status(200).send(MAX_SUPPLY);
  }
  try {
    const s = await kept("supply", readSupply);
    const value = q === "total" ? s.total : s.total - s.treasury - s.storage;
    res.setHeader("Cache-Control", "public, s-maxage=300, stale-while-revalidate=600");
    return res.status(200).send(formatUnits6(value));
  } catch (e) {
    res.setHeader("Cache-Control", "no-store");
    return res.status(503).send("unavailable");
  }
}
