// Free chat, browser side: one sign-in while the wallet is open, then messages
// go to our own server, encrypted here first. The key made from the wallet's
// signature stays on this phone (sessionStorage: gone when the wallet closes).
import { x25519 } from "@noble/curves/ed25519";
import { hmac } from "@noble/hashes/hmac";
import { sha256 } from "@noble/hashes/sha256";
import { bytesToHex, hexToBytes, utf8ToBytes } from "@noble/hashes/utils";
import { deriveKeypair, encryptMessage, decryptMessage } from "./crypto.js";

const low = (w) => String(w).toLowerCase();
const slot = (w) => "osg:chat:" + low(w);

async function ask(body) {
  let r;
  try {
    r = await fetch("/api/ipfs-fetch?chat=1", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  } catch (e) {
    throw new Error("No answer from chat. Check your internet and try again.");
  }
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(d.error || "Chat did not answer. Try again."), { status: r.status });
  return d;
}

// The text must match bindText in api/_chat.js.
const bindText = (w, pub) =>
  "OSG Chat sign-in\n\nThis links your chat key to your wallet, once.\nIt is FREE and does NOT send a transaction.\n\nWallet: " + w + "\nChat key: " + pub;

const memory = {};
export function loadSession(wallet) {
  if (!wallet) return null;
  const w = low(wallet);
  if (memory[w]) return memory[w];
  try {
    const s = JSON.parse(sessionStorage.getItem(slot(w)) || "null");
    if (s && s.t && s.priv) return (memory[w] = { w, t: s.t, member: s.member, pub: s.pub, priv: hexToBytes(s.priv) });
  } catch (e) {}
  return null;
}
function keep(s) {
  memory[s.w] = s;
  try { sessionStorage.setItem(slot(s.w), JSON.stringify({ t: s.t, member: s.member, pub: s.pub, priv: bytesToHex(s.priv) })); } catch (e) {}
  return s;
}

async function enter(w, kp, sig) {
  const h = await ask({ a: "hello", w });
  const shared = x25519.getSharedSecret(kp.priv, hexToBytes(h.e.slice(2)));
  const proof = bytesToHex(hmac(sha256, shared, utf8ToBytes("OSG-CHAT-IN|" + w + "|" + h.id)));
  return ask({ a: "in", w, id: h.id, pub: kp.pubHex, proof, sig });
}

// One signature; the very first time on a wallet with no chat key yet, two.
export async function signIn(signer, wallet, onSecond) {
  const w = low(wallet), kp = await deriveKeypair(signer);
  let r = await enter(w, kp);
  if (r.need) {
    if (onSecond) onSecond();
    r = await enter(w, kp, await signer.signMessage(bindText(w, kp.pubHex.toLowerCase())));
  }
  if (!r.t) throw new Error("Sign-in did not finish. Try again.");
  return keep({ w, t: r.t, member: r.member, pub: kp.pubHex, priv: kp.priv });
}

// The pass lasts a day; the key is still here, so a new pass needs no signature.
const renewing = {};
async function call(s, body) {
  try {
    return await ask({ ...body, t: s.t });
  } catch (e) {
    if (e.status !== 401) throw e;
    renewing[s.w] = renewing[s.w] || enter(s.w, { priv: s.priv, pubHex: s.pub }).finally(() => { delete renewing[s.w]; });
    const r = await renewing[s.w];
    if (!r.t) throw new Error("Sign in to chat again.");
    keep(Object.assign(s, { t: r.t, member: r.member }));
    return ask({ ...body, t: s.t });
  }
}

const keys = {};
export async function chatKey(s, peer) {
  const p = low(peer);
  if (keys[p]) return keys[p];
  const { k } = await call(s, { a: "key", p });
  if (k) keys[p] = k;
  return k || "";
}
// file: { kind, dataUrl, name }. upload(encrypted, pass) returns its address.
export async function sendFree(s, peer, text, file, upload) {
  const pub = await chatKey(s, peer);
  if (!pub) throw Object.assign(new Error("no key"), { noKey: true });
  let k = "text", c;
  if (file) {
    k = file.kind;
    c = "e2:" + (await upload(encryptMessage(JSON.stringify({ t: text, d: file.dataUrl, n: file.name }), s.priv, pub), s.t));
  } else c = encryptMessage(text, s.priv, pub);
  const r = await call(s, { a: "send", p: low(peer), k, c });
  return { id: r.i, ts: r.t, to: low(peer), from: s.w, mine: true, text, media: file || null, enc: true, status: "sent" };
}
const bodies = {};
async function open(s, p, k, m, getFile) {
  const at = s.w + m.i;
  if (bodies[at]) return bodies[at];
  const mine = m.f === s.w, base = { id: m.i, from: m.f, to: mine ? p : s.w, mine, ts: m.t, enc: true, status: mine ? "sent" : undefined };
  let out;
  try {
    // getFile gives the stored text, which already starts with e1:
    const d = decryptMessage(m.k === "text" ? m.c : await getFile(m.c.slice(3)), s.priv, k);
    if (/^🔒 \(/.test(d.text)) throw new Error("locked");
    if (m.k === "text") out = { ...base, text: d.text };
    else { const f = JSON.parse(d.text); out = { ...base, text: f.t || "", media: { kind: m.k, dataUrl: safeData(f.d), name: String(f.n || "") } }; }
    bodies[at] = out;
  } catch (e) {
    out = { ...base, text: m.k === "text" ? "🔒 This message could not be opened" : "📎 The photo or file did not load. It is tried again.", bad: true };
  }
  return out;
}
// Only embedded data may be shown or saved, never a link or script.
function safeData(d) {
  return typeof d === "string" && /^data:[\w.+/-]+(;[\w=-]+)*;base64,/.test(d) && !/^data:(text\/html|image\/svg)/i.test(d) ? d : "";
}

// at: { v, s } from the last answer. Returns null when nothing changed.
export async function syncChat(s, at, getFile) {
  const r = await call(s, { a: "sync", v: at.v, s: at.s });
  if (!r.chats) return null;
  const msgs = [];
  let last = at.s || 0;
  for (const ch of r.chats) {
    const k = ch.k || (await chatKey(s, ch.p));
    if (ch.k) keys[ch.p] = ch.k;
    for (const m of ch.m) { last = Math.max(last, m.t); msgs.push(open(s, ch.p, k, m, getFile)); }
  }
  return { at: { v: r.v, s: last }, blocked: r.blocked, msgs: await Promise.all(msgs) };
}
export const headsOf = async (s) => (await call(s, { a: "heads" })).h;
export const blockOf = (s, peer, on) => call(s, { a: "block", p: low(peer), on });
