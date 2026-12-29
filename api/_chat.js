// ══════════════════════════════════════════════════════════
//  Free chat, reached through /api/ipfs-fetch?chat=1 (the plan allows
//  twelve functions and all twelve are in use).
//
//  What is kept here: encrypted text, who wrote to whom, and when. The text
//  can be read only with a key that is made in the member's wallet and never
//  leaves the phone.
//
//  Sign-in: the phone proves it holds the wallet's chat key. That key is the
//  one the wallet registered on chain, or one it signed for here once.
//
//  Keys in Redis: chat:keys (hash wallet -> chat key), chat:m:a:b (messages
//  of two wallets), chat:i:w (partners by last message), chat:n:w (partners by
//  last message received), chat:b:w (blocked), chat:v:w (goes up with every
//  message received), chat:r:* (limits).
// ══════════════════════════════════════════════════════════
import { createHash, createHmac, randomBytes, timingSafeEqual } from "crypto";
import { x25519 } from "@noble/curves/ed25519";
import { verifyMessage, JsonRpcProvider, Contract } from "ethers";

const RPCS = ["https://polygon-bor-rpc.publicnode.com", "https://polygon.drpc.org"];
const TOKEN = "0xba05176748347944CC26900c821AbFeBeBC57415";
const REFERRAL = "0x58383A8171014a8008d28e7CbB509e21412ec52A";
const MESSENGER = "0x29c63cd4C3F03B1f64e929b0b8baC691DEB5FA5c";
const TERM = "0xb3DE3956DF62a069c9AC428Ec58120b3d9CD7cCc";
const MIN_OSG = 100000000000000000n; // 0.1 OSG, same rule as uploads

const KEEP = 300; // messages kept for each pair of wallets
const LIFE = 180 * 86400; // a chat unused for this long is removed
const PASS = 86400; // a sign-in lasts a day
const PER_MINUTE = 20, PER_DAY = 300, NEW_PER_DAY = 15, ALL_PER_DAY = 8000;
const MAX_TEXT = 6000; // encrypted; the app allows 1,000 characters

const isW = (w) => /^0x[0-9a-f]{40}$/.test(w);
const isPub = (p) => /^0x[0-9a-f]{64}$/.test(p);
const now = () => Math.floor(Date.now() / 1000);
const pair = (a, b) => "chat:m:" + (a < b ? a + ":" + b : b + ":" + a);

async function redis(cmds) {
  const url = process.env.UPSTASH_REDIS_REST_URL, token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) throw new Error("chat store not configured");
  const r = await fetch(url.replace(/\/$/, "") + "/pipeline", {
    method: "POST",
    headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
    body: JSON.stringify(cmds),
  });
  if (!r.ok) throw new Error("chat store responded " + r.status);
  return (await r.json()).map((x) => {
    if (x.error) throw new Error(x.error);
    return x.result;
  });
}

// Signs passes. Made from the store's own token, so it needs no new setting.
const secret = () => createHash("sha256").update("osg-chat-v1|" + process.env.UPSTASH_REDIS_REST_TOKEN).digest();
const mac = (key, text) => createHmac("sha256", key).update(text).digest();
const same = (a, b) => a.length === b.length && timingSafeEqual(a, b);

// "wallet.expiry.member.mac" -> { w, m } or null.
export function readPass(t) {
  const x = String(t || "").split(".");
  if (x.length !== 4 || !isW(x[0]) || !(Number(x[1]) > now())) return null;
  let got;
  try { got = Buffer.from(x[3], "hex"); } catch (e) { return null; }
  return same(got, mac(secret(), "pass|" + x.slice(0, 3).join("."))) ? { w: x[0], m: x[2] === "1" } : null;
}

async function onChain(fn) {
  for (const url of RPCS) {
    try { return await fn(new JsonRpcProvider(url, 137, { staticNetwork: true })); } catch (e) {}
  }
  throw new Error("Polygon did not answer");
}
async function chainKey(w) {
  const k = await onChain((p) => new Contract(MESSENGER, ["function publicKeys(address) view returns (string)"], p).publicKeys(w));
  return isPub(String(k).toLowerCase()) ? String(k).toLowerCase() : "";
}
// Holding a little OSG or having a stake keeps strangers from sending in bulk.
const isMember = (w) => onChain(async (p) => {
  const one = ["function balanceOf(address) view returns (uint256)", "function stakeOf(address) view returns (uint256)", "function stakedOf(address) view returns (uint256)"];
  if ((await new Contract(TOKEN, one, p).balanceOf(w)) >= MIN_OSG) return true;
  if ((await new Contract(REFERRAL, one, p).stakeOf(w)) > 0n) return true;
  return (await new Contract(TERM, one, p).stakedOf(w)) > 0n;
});
async function keyOf(w) {
  const [k] = await redis([["HGET", "chat:keys", w]]);
  if (k) return k;
  const c = await chainKey(w);
  if (c) await redis([["HSET", "chat:keys", w, c]]);
  return c;
}

export const bindText = (w, pub) =>
  "OSG Chat sign-in\n\nThis links your chat key to your wallet, once.\nIt is FREE and does NOT send a transaction.\n\nWallet: " + w + "\nChat key: " + pub;

// A one-time server key for a sign-in, worked out from its id, so nothing is stored.
const onceKey = (w, id) => new Uint8Array(mac(secret(), "once|" + w + "|" + id));

const no = (res, code, error) => res.status(code).json({ error });

export default async function chat(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") return no(res, 405, "Method not allowed");
  const b = req.body && typeof req.body === "object" ? req.body : {};
  try {
    if (b.a === "hello") {
      const w = String(b.w || "").toLowerCase();
      if (!isW(w)) return no(res, 400, "Bad wallet");
      const id = now() + 120 + "-" + randomBytes(12).toString("hex");
      return res.status(200).json({ id, e: "0x" + Buffer.from(x25519.getPublicKey(onceKey(w, id))).toString("hex") });
    }

    if (b.a === "in") {
      const w = String(b.w || "").toLowerCase(), pub = String(b.pub || "").toLowerCase(), id = String(b.id || "");
      if (!isW(w) || !isPub(pub) || !/^\d{10}-[0-9a-f]{24}$/.test(id)) return no(res, 400, "Bad sign-in");
      if (Number(id.slice(0, 10)) < now()) return no(res, 401, "Sign-in expired, try again");
      // The proof first: it costs nothing to check, and a stranger cannot pass it.
      let shared;
      try { shared = x25519.getSharedSecret(onceKey(w, id), Buffer.from(pub.slice(2), "hex")); } catch (e) { return no(res, 401, "Bad key"); }
      const proof = Buffer.from(String(b.proof || ""), "hex");
      if (!same(proof, mac(Buffer.from(shared), "OSG-CHAT-IN|" + w + "|" + id))) return no(res, 401, "Sign-in not valid");
      if (typeof b.sig === "string") {
        let who = "";
        try { who = verifyMessage(bindText(w, pub), b.sig).toLowerCase(); } catch (e) {}
        if (who !== w) return no(res, 401, "Signature not valid");
        await redis([["HSET", "chat:keys", w, pub]]);
      } else if ((await keyOf(w)) !== pub) return res.status(200).json({ need: true });
      const m = (await isMember(w)) ? "1" : "0", head = w + "." + (now() + PASS) + "." + m;
      return res.status(200).json({ t: head + "." + mac(secret(), "pass|" + head).toString("hex"), member: m === "1" });
    }

    const me = readPass(b.t);
    if (!me) return no(res, 401, "Sign in again");
    const w = me.w;

    if (b.a === "key") {
      const p = String(b.p || "").toLowerCase();
      if (!isW(p)) return no(res, 400, "Bad wallet");
      return res.status(200).json({ k: await keyOf(p) });
    }

    if (b.a === "send") {
      const p = String(b.p || "").toLowerCase(), c = String(b.c || ""), k = String(b.k || "text");
      if (!isW(p) || p === w) return no(res, 400, "Bad wallet");
      const text = k === "text" && /^e1:[A-Za-z0-9+/=]+$/.test(c) && c.length <= MAX_TEXT;
      const file = (k === "image" || k === "file") && /^e2:[a-zA-Z0-9]{20,80}$/.test(c);
      if (!text && !file) return no(res, 400, "Bad message");
      const t = now(), min = "chat:r:m:" + w + ":" + Math.floor(t / 60), day = Math.floor(t / 86400), daily = "chat:r:d:" + w + ":" + day, all = "chat:r:a:" + day;
      const [n1, , n2, , n3, , blocked, met] = await redis([
        ["INCR", min], ["EXPIRE", min, 120], ["INCR", daily], ["EXPIRE", daily, 90000], ["INCR", all], ["EXPIRE", all, 90000],
        ["SISMEMBER", "chat:b:" + p, w], ["ZSCORE", "chat:i:" + w, p],
      ]);
      if (n1 > PER_MINUTE) return no(res, 429, "Too fast. Wait a minute.");
      if (n2 > PER_DAY) return no(res, 429, "You have sent " + PER_DAY + " messages today. More after 05:30 IST.");
      if (n3 > ALL_PER_DAY) return no(res, 429, "Chat is full for today. It opens again at 05:30 IST.");
      if (blocked) return no(res, 403, "This member does not take your messages.");
      if (!met) {
        if (!me.m) return no(res, 403, "To start a new chat, hold at least 0.1 OSG or have a stake. You can always answer.");
        const fresh = "chat:r:n:" + w + ":" + day;
        const [n4] = await redis([["INCR", fresh], ["EXPIRE", fresh, 90000]]);
        if (n4 > NEW_PER_DAY) return no(res, 429, "You can start " + NEW_PER_DAY + " new chats a day.");
      }
      const msg = { i: Date.now().toString(36) + randomBytes(4).toString("hex"), f: w, k, c, t }, key = pair(w, p);
      await redis([
        ["RPUSH", key, JSON.stringify(msg)], ["LTRIM", key, -KEEP, -1], ["EXPIRE", key, LIFE],
        ["ZADD", "chat:i:" + w, t, p], ["ZADD", "chat:i:" + p, t, w], ["ZADD", "chat:n:" + p, t, w],
        ["EXPIRE", "chat:i:" + w, LIFE], ["EXPIRE", "chat:i:" + p, LIFE], ["EXPIRE", "chat:n:" + p, LIFE], ["INCR", "chat:v:" + p],
      ]);
      return res.status(200).json({ i: msg.i, t });
    }

    // Anything new? One small read; the messages only when there is.
    if (b.a === "sync") {
      const [v0] = await redis([["GET", "chat:v:" + w]]), v = Number(v0) || 0;
      if (b.v === v) return res.status(200).json({ v });
      const since = Math.max(0, Number(b.s) || 0);
      const [z, bl] = await redis([["ZREVRANGE", "chat:i:" + w, 0, 39, "WITHSCORES"], ["SMEMBERS", "chat:b:" + w]]);
      const ps = [];
      for (let i = 0; i < z.length; i += 2) if (Number(z[i + 1]) >= since && !bl.includes(z[i])) ps.push(z[i]);
      const got = ps.length ? await redis(ps.map((p) => ["LRANGE", pair(w, p), -100, -1])) : [];
      const pk = ps.length ? await redis([["HMGET", "chat:keys", ...ps]]) : [[]];
      const parse = (x) => (typeof x === "string" ? JSON.parse(x) : x);
      return res.status(200).json({ v, blocked: bl, chats: ps.map((p, i) => ({ p, k: pk[0][i] || "", m: got[i].map(parse) })) });
    }

    // Who wrote last, for the number on the Menu.
    if (b.a === "heads") {
      const [z, bl] = await redis([["ZREVRANGE", "chat:n:" + w, 0, 29, "WITHSCORES"], ["SMEMBERS", "chat:b:" + w]]);
      const h = [];
      for (let i = 0; i < z.length; i += 2) if (!bl.includes(z[i])) h.push([z[i], Number(z[i + 1])]);
      return res.status(200).json({ h });
    }

    if (b.a === "block") {
      const p = String(b.p || "").toLowerCase();
      if (!isW(p)) return no(res, 400, "Bad wallet");
      await redis([[b.on ? "SADD" : "SREM", "chat:b:" + w, p]]);
      return res.status(200).json({ ok: true });
    }
    return no(res, 400, "Unknown request");
  } catch (e) {
    console.error("chat", e && e.message);
    return no(res, 503, "Chat did not answer. Try again.");
  }
}
