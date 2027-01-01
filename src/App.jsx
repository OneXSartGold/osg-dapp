import { useState, useEffect, useCallback, useRef, Component } from "react";
import { createPortal } from "react-dom";
import qrcode from "qrcode-generator";
import SafetyCheck from "./SafetyCheck.jsx";
import { MakeLpCard, LpPage, makeLpOn } from "./MakeLp.jsx";
import { useStar, useLegs } from "./StarBonus.jsx";
import ReferralPage from "./ReferralPage.jsx";
import { NEW_HOME_CSS, ChainHero, RoundMenu, Welcome, YourOsg, menuNews, newHomeOn, useStakes, useWalletName, welcomeStep } from "./NewHome.jsx";
import { blockOf, headsOf, loadSession, sendFree, signIn, syncChat } from "./freeChat.js";
import { starContract, readStar, readLegs, nextMove } from "./starSteps.js";
import {
  BrowserProvider,
  JsonRpcProvider,
  FetchRequest,
  Contract,
  AbiCoder,
  keccak256,
  formatUnits,
  parseUnits,
  isAddress,
} from "ethers";
import {
  ADDRESSES,
  ZERO,
  POLYGON_CHAIN_ID,
  POLYGON_PARAMS,
  RPC_URLS,
  TOKEN_ABI,
  STAKING_ABI,
  POOL_ABI,
  STORAGE_ABI,
  MESSENGER_ABI,
  QUICKSWAP_URL,
  P2P_ABI,
  LP_MINING_ABI,
  LP_TIERS_ABI,
  LP_TOKEN_ABI,
PAIR_ABI,
  ROUTER_ABI,
  TERM_STAKING_ABI,
  REFERRAL_V4_ABI,
  REFERRAL_V42_ABI,
  REFERRAL_LENS_ABI,
  REFERRAL_HEALTH_ABI,
  REF_V6,
  SPOT_V6_ABI,
  REFERRAL_V6_SLOTS,
} from "./contracts.js";
import {
  calculateRequiredPOL,
  ensureOSGApproval,
  addLiquidity as addLiquidityTx,
} from "./addLiquidity.js";
import {
  deriveKeypair,
  encryptMessage,
  decryptMessage,
  MAX_PLAINTEXT_CHARS,
} from "./crypto.js";

// Polling that pauses while the tab is hidden (phone locked, another app or
// tab in front). Each tick is a set of RPC reads through /api/rpc, so a
// DApp left open in the background used to keep calling the server every
// few seconds. When the member comes back, the data refreshes once at
// once if the last refresh is older than the interval.
function setVisibleInterval(fn, ms) {
  var last = Date.now();
  function hidden() {
    return typeof document !== "undefined" && document.hidden;
  }
  function tick() {
    if (hidden()) return;
    last = Date.now();
    fn();
  }
  function onVisible() {
    if (!hidden() && Date.now() - last >= ms) tick();
  }
  var id = setInterval(tick, ms);
  if (typeof document !== "undefined") document.addEventListener("visibilitychange", onVisible);
  return { id: id, onVisible: onVisible };
}
// Kept for the life of the page: see loadData.
var pairToken0Kept = null;
function clearVisibleInterval(h) {
  if (!h) return;
  clearInterval(h.id);
  if (typeof document !== "undefined") document.removeEventListener("visibilitychange", h.onVisible);
}



// ══════════════════════════════════════════════════════════
//  OSG logo (base64). Replace this string anytime with your
//  own logo data-URI or an imported image URL.
// ══════════════════════════════════════════════════════════
const LOGO =
  "data:image/jpeg;base64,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";

// ── helpers ──────────────────────────────────────────────
const short = (a) => (a ? `${a.slice(0, 6)}…${a.slice(-4)}` : "");
// One shared read provider for the whole app. It tries RPC_URLS in order
// and moves to the next node when one answers with an HTTP error
// (429 / 529 / 5xx), a rate-limit reply, or no answer, then sticks with
// the node that worked. ethers' FallbackProvider with quorum 1 took the
// first error as the answer and never tried the next node.
class FailoverRpcProvider extends JsonRpcProvider {
  constructor(urls) {
    super(urls[0], 137, { staticNetwork: true, batchMaxCount: 10 });
    this._urls = urls;
    this._at = 0;
  }
  async _send(payload) {
    var lastErr = null;
    for (var k = 0; k < this._urls.length; k++) {
      var idx = (this._at + k) % this._urls.length;
      try {
        var req = new FetchRequest(this._urls[idx]);
        req.body = JSON.stringify(payload);
        req.setHeader("content-type", "application/json");
        req.timeout = 4000;
        req.setThrottleParams({ maxAttempts: 1 });
        var res = await req.send();
        res.assertOk();
        var out = res.bodyJson;
        var arr = Array.isArray(out) ? out : [out];
        var limited = arr.some(function (r) {
          return r && r.error && /rate|limit|capacity|too many/i.test(String(r.error.message || ""));
        });
        if (limited) throw new Error("rpc limited");
        this._at = idx;
        return arr;
      } catch (e) {
        lastErr = e;
      }
    }
    throw lastErr;
  }
}
var sharedReadProvider = null;
// Every "new FallbackProvider(...)" below returns the one shared failover
// provider; the arguments are ignored on purpose.
class FallbackProvider {
  constructor() {
    if (!sharedReadProvider) sharedReadProvider = new FailoverRpcProvider(RPC_URLS);
    return sharedReadProvider;
  }
}
const fmt = (v, d = 2) =>
  Number(v).toLocaleString("en-US", { maximumFractionDigits: d });
const f18 = (bn) => {
  try {
    return formatUnits(bn ?? 0n, 18);
  } catch {
    return "0";
  }
};

// ── i18n ─────────────────────────────────────────────────
const I18N = {
  en: {
    lbl: "EN",
    connect: "Connect",
    connectWallet: "Connect Wallet",
    switchNet: "Switch Network",
    dashboard: "Home",
    staking: "Stake",
    referral: "Referral",
    swap: "Swap",
    messenger: "Chat",
    osgBalance: "OSG Balance",
    yourStaked: "Your Staked",
    pendingReward: "Pending Reward",
    poolStaked: "Pool Total Staked",
    currentlyLocked: "Currently locked",
    claimable: "Claimable",
    allUsers: "All users",
    poolEmission: "Pool & Emission",
    activeStakers: "Active Stakers",
    dailyEmission: "Daily Emission",
    yourEarned: "Your Total Earned",
    yourShare: "Your Share",
    halving: "Halving #",
    rewardDist: "Distributed · old pool",
    verified: "Verified Contracts",
    amtStake: "Amount to Stake",
    balance: "Balance",
    referrerOpt: "Referrer (first stake only)",
    twoStep:
      "Staking has two steps: first Approve the token, then Stake. Rewards are earned daily from emissions.",
    addToStake: "Add to Stake",
    stakeBtn: "Stake",
    unstakeTab: "Unstake",
    claimTab: "Claim",
    currentlyStaked: "Currently Staked",
    reqUnstakeInfo:
      "To unstake, first send a Request → tokens become withdrawable after the cooldown.",
    requestUnstake: "Request Unstake",
    cooldownDone: "Cooldown complete — you can withdraw now!",
    cooldownWait: "Cooldown in progress — please wait a little longer.",
    withdrawNow: "Withdraw Now",
    cancel: "Cancel",
    claimableReward: "Claimable Reward",
    thisChunk: "OSG (this chunk)",
    totalPending: "Total pending",
    claimReward: "Claim Reward",
    refEarned: "Referral Earned",
    totalRefs: "Total Referrals",
    pendingRef: "Pending Referral",
    teamBonus: "Team Bonus",
    osgTotal: "OSG total",
    directTeam: "Direct + team",
    yourRefLink: "Your Referral Link",
    copy: "Copy",
    shareLink:
      "Share this link. Whoever opens it joins your team from the Stake page — they bind to you first, then stake.",
    upline: "Your Upline",
    empty: "— empty —",
    yourReferrer: "Your Referrer",
    noReferrer: "No referrer set",
    swapTitle: "Swap POL → OSG",
    swapDesc:
      "The OSG liquidity pool is now LIVE on QuickSwap. In-app swap is coming soon — for now, swap securely on QuickSwap below.",
    swapMeanwhile: "In the meantime, you can swap directly on QuickSwap below.",
    openQuickswap: "Open QuickSwap",
    comingSoon: "Coming Soon",
    msgTitle: "OSG MESSENGER",
    targetLaunch: "Target launch: Q3 2026",
    connectSee: "Connect your wallet to see real data",
    tEnterAmt: "Enter an amount!",
    tConnFirst: "Connect wallet first!",
    tSwitchPoly: "Switch to Polygon!",
    tInstall: "No wallet found. Open this page in your wallet's browser.",
    tApproving: "1/2 — Approving…",
    tStaking: "2/2 — Staking…",
    tStakeOk: "Stake successful!",
    tStakeFail: "Stake failed",
    tUnstakeReq: "Unstake requested — cooldown started!",
    tUnstakeOk: "Unstaked — tokens returned!",
    tCancelled: "Unstake cancelled",
    tClaimed: "Reward claimed!",
    tClaimFail: "Claim failed",
    tConnected: "Wallet connected!",
    tConnFail: "Connection failed",
    tCopied: "Referral link copied!",
    tFailed: "Failed",
    chatTitle: "Messages",
    chatSub: "Wallet-to-wallet chat on Polygon.",
    recipient: "Recipient address",
    typeMsg: "Type a message…",
    send: "Send",
    noMsgs: "No messages yet. Start the conversation!",
    you: "You",
    inbox: "Inbox",
    feeNote: "A small network fee may apply per message.",
    tSent: "Message sent!",
    tBadAddr: "Enter a valid recipient address!",
    tEmptyMsg: "Type a message first!",
    loadingMsgs: "Loading messages…",
  },
  hi: {
    lbl: "हिं",
    connect: "कनेक्ट",
    connectWallet: "वॉलेट कनेक्ट करें",
    switchNet: "नेटवर्क बदलें",
    dashboard: "होम",
    staking: "स्टेक",
    referral: "रेफरल",
    swap: "स्वैप",
    messenger: "चैट",
    osgBalance: "OSG बैलेंस",
    yourStaked: "आपका स्टेक",
    pendingReward: "लंबित इनाम",
    poolStaked: "पूल कुल स्टेक",
    currentlyLocked: "वर्तमान में लॉक",
    claimable: "क्लेम योग्य",
    allUsers: "सभी यूज़र",
    poolEmission: "पूल और एमिशन",
    activeStakers: "सक्रिय स्टेकर",
    dailyEmission: "दैनिक एमिशन",
    yourEarned: "आपकी कुल कमाई",
    yourShare: "आपका हिस्सा",
    halving: "हाविंग #",
    rewardDist: "इनाम वितरित · पुराना पूल",
    verified: "सत्यापित कॉन्ट्रैक्ट",
    amtStake: "स्टेक राशि",
    balance: "बैलेंस",
    referrerOpt: "रेफरर (केवल पहली स्टेक)",
    twoStep:
      "स्टेकिंग के दो चरण: पहले टोकन Approve करें, फिर Stake। इनाम रोज़ एमिशन से मिलते हैं।",
    addToStake: "स्टेक में जोड़ें",
    stakeBtn: "स्टेक करें",
    unstakeTab: "अनस्टेक",
    claimTab: "क्लेम",
    currentlyStaked: "वर्तमान स्टेक",
    reqUnstakeInfo:
      "अनस्टेक के लिए पहले Request भेजें → कूलडाउन के बाद टोकन निकाले जा सकते हैं।",
    requestUnstake: "अनस्टेक अनुरोध",
    cooldownDone: "कूलडाउन पूरा — अब निकाल सकते हैं!",
    cooldownWait: "कूलडाउन जारी — कृपया थोड़ा इंतज़ार करें।",
    withdrawNow: "अभी निकालें",
    cancel: "रद्द करें",
    claimableReward: "क्लेम योग्य इनाम",
    thisChunk: "OSG (यह चंक)",
    totalPending: "कुल लंबित",
    claimReward: "इनाम क्लेम करें",
    refEarned: "रेफरल कमाई",
    totalRefs: "कुल रेफरल",
    pendingRef: "लंबित रेफरल",
    teamBonus: "टीम बोनस",
    osgTotal: "OSG कुल",
    directTeam: "प्रत्यक्ष + टीम",
    yourRefLink: "आपका रेफरल लिंक",
    copy: "कॉपी",
    shareLink:
      "यह लिंक शेयर करें। इससे आने वाला Stake पेज पर आपकी टीम से जुड़ता है — पहले जुड़ाव, फिर स्टेक।",
    upline: "आपकी अपलाइन",
    empty: "— खाली —",
    yourReferrer: "आपका रेफरर",
    noReferrer: "कोई रेफरर नहीं",
    swapTitle: "POL → OSG स्वैप",
    swapDesc:
      "लिक्विडिटी पूल अभी लाइव नहीं है। जुड़ते ही इन-ऐप स्वैप यहीं उपलब्ध होगा।",
    swapMeanwhile: "तब तक आप QuickSwap पर सीधे स्वैप कर सकते हैं।",
    openQuickswap: "QuickSwap खोलें",
    comingSoon: "जल्द आ रहा है",
    msgTitle: "OSG मैसेंजर",
    targetLaunch: "लक्षित लॉन्च: Q3 2026",
    connectSee: "असली डेटा देखने के लिए वॉलेट कनेक्ट करें",
    tEnterAmt: "राशि दर्ज करें!",
    tConnFirst: "पहले वॉलेट कनेक्ट करें!",
    tSwitchPoly: "Polygon पर स्विच करें!",
    tInstall: "वॉलेट नहीं मिला। यह पेज अपने वॉलेट के ब्राउज़र में खोलें।",
    tApproving: "1/2 — Approve हो रहा है…",
    tStaking: "2/2 — स्टेक हो रहा है…",
    tStakeOk: "स्टेक सफल!",
    tStakeFail: "स्टेक विफल",
    tUnstakeReq: "अनस्टेक अनुरोध — कूलडाउन शुरू!",
    tUnstakeOk: "अनस्टेक — टोकन वापस!",
    tCancelled: "अनस्टेक रद्द",
    tClaimed: "इनाम क्लेम हुआ!",
    tClaimFail: "क्लेम विफल",
    tConnected: "वॉलेट कनेक्ट!",
    tConnFail: "कनेक्शन विफल",
    tCopied: "रेफरल लिंक कॉपी हुआ!",
    tFailed: "विफल",
    chatTitle: "संदेश",
    chatSub: "Polygon पर वॉलेट-टू-वॉलेट चैट।",
    recipient: "प्राप्तकर्ता पता",
    typeMsg: "संदेश लिखें…",
    send: "भेजें",
    noMsgs: "अभी कोई संदेश नहीं। बातचीत शुरू करें!",
    you: "आप",
    inbox: "इनबॉक्स",
    feeNote: "प्रति संदेश थोड़ा नेटवर्क शुल्क लग सकता है।",
    tSent: "संदेश भेजा गया!",
    tBadAddr: "सही प्राप्तकर्ता पता डालें!",
    tEmptyMsg: "पहले संदेश लिखें!",
    loadingMsgs: "संदेश लोड हो रहे हैं…",
  },
  zh: {
    lbl: "中文",
    connect: "连接",
    connectWallet: "连接钱包",
    switchNet: "切换网络",
    dashboard: "首页",
    staking: "质押",
    referral: "推荐",
    swap: "兑换",
    messenger: "聊天",
    osgBalance: "OSG 余额",
    yourStaked: "已质押",
    pendingReward: "待领奖励",
    poolStaked: "质押池总量",
    currentlyLocked: "当前锁定",
    claimable: "可领取",
    allUsers: "所有用户",
    poolEmission: "池与释放",
    activeStakers: "活跃质押者",
    dailyEmission: "每日释放",
    yourEarned: "累计收益",
    yourShare: "我的占比",
    halving: "减半 #",
    rewardDist: "已分配奖励 · 旧池",
    verified: "已验证合约",
    amtStake: "质押金额",
    balance: "余额",
    referrerOpt: "推荐人（仅首次质押）",
    twoStep: "质押分两步：先授权代币，再质押。奖励每日从释放中获得。",
    addToStake: "追加质押",
    stakeBtn: "质押",
    unstakeTab: "解押",
    claimTab: "领取",
    currentlyStaked: "当前质押",
    reqUnstakeInfo: "解押需先发送请求 → 冷却期后可提取代币。",
    requestUnstake: "申请解押",
    cooldownDone: "冷却完成 — 现在可提取！",
    cooldownWait: "冷却中 — 请稍候。",
    withdrawNow: "立即提取",
    cancel: "取消",
    claimableReward: "可领取奖励",
    thisChunk: "OSG（本期）",
    totalPending: "待领总额",
    claimReward: "领取奖励",
    refEarned: "推荐收益",
    totalRefs: "推荐总数",
    pendingRef: "待领推荐",
    teamBonus: "团队奖励",
    osgTotal: "OSG 总计",
    directTeam: "直推 + 团队",
    yourRefLink: "你的推荐链接",
    copy: "复制",
    shareLink: "分享此链接。打开它的人可在质押页面加入你的团队 — 先绑定，再质押。",
    upline: "你的上线（5级）",
    empty: "— 空 —",
    yourReferrer: "你的推荐人",
    noReferrer: "未设置推荐人",
    swapTitle: "POL → OSG 兑换",
    swapDesc: "流动性池尚未上线。添加后，应用内兑换将在此处提供。",
    swapMeanwhile: "在此期间，你可在 QuickSwap 直接兑换。",
    openQuickswap: "打开 QuickSwap",
    comingSoon: "即将推出",
    msgTitle: "OSG 通讯",
    targetLaunch: "预计上线：2026 Q3",
    connectSee: "连接钱包以查看真实数据",
    tEnterAmt: "请输入金额！",
    tConnFirst: "请先连接钱包！",
    tSwitchPoly: "请切换到 Polygon！",
    tInstall: "未找到钱包。请在钱包的浏览器中打开此页面。",
    tApproving: "1/2 — 授权中…",
    tStaking: "2/2 — 质押中…",
    tStakeOk: "质押成功！",
    tStakeFail: "质押失败",
    tUnstakeReq: "已申请解押 — 冷却开始！",
    tUnstakeOk: "已解押 — 代币已返还！",
    tCancelled: "解押已取消",
    tClaimed: "奖励已领取！",
    tClaimFail: "领取失败",
    tConnected: "钱包已连接！",
    tConnFail: "连接失败",
    tCopied: "推荐链接已复制！",
    tFailed: "失败",
    chatTitle: "消息",
    chatSub: "Polygon 上的钱包间聊天。",
    recipient: "接收方地址",
    typeMsg: "输入消息…",
    send: "发送",
    noMsgs: "还没有消息。开始对话吧！",
    you: "你",
    inbox: "收件箱",
    feeNote: "每条消息可能收取少量网络费用。",
    tSent: "消息已发送！",
    tBadAddr: "请输入有效的接收方地址！",
    tEmptyMsg: "请先输入消息！",
    loadingMsgs: "正在加载消息…",
  },
  mr: {
    lbl: "मरा",
    connect: "कनेक्ट",
    connectWallet: "वॉलेट कनेक्ट करा",
    switchNet: "नेटवर्क बदला",
    dashboard: "होम",
    staking: "स्टेक",
    referral: "रेफरल",
    swap: "स्वॅप",
    messenger: "चॅट",
    osgBalance: "OSG बॅलन्स",
    yourStaked: "तुमचा स्टेक",
    pendingReward: "प्रलंबित बक्षीस",
    poolStaked: "पूल एकूण स्टेक",
    currentlyLocked: "सध्या लॉक",
    claimable: "क्लेम करण्यायोग्य",
    allUsers: "सर्व यूझर",
    poolEmission: "पूल आणि एमिशन",
    activeStakers: "सक्रिय स्टेकर",
    dailyEmission: "दैनिक एमिशन",
    yourEarned: "तुमची एकूण कमाई",
    yourShare: "तुमचा हिस्सा",
    halving: "हाविंग #",
    rewardDist: "बक्षीस वितरित · जुना पूल",
    verified: "सत्यापित कॉन्ट्रॅक्ट",
    amtStake: "स्टेक रक्कम",
    balance: "बॅलन्स",
    referrerOpt: "रेफरर (फक्त पहिली स्टेक)",
    twoStep:
      "स्टेकिंगचे दोन टप्पे: आधी टोकन Approve करा, मग Stake. बक्षीस रोज एमिशनमधून मिळते.",
    addToStake: "स्टेकमध्ये जोडा",
    stakeBtn: "स्टेक करा",
    unstakeTab: "अनस्टेक",
    claimTab: "क्लेम",
    currentlyStaked: "सध्याचा स्टेक",
    reqUnstakeInfo:
      "अनस्टेकसाठी आधी Request पाठवा → कूलडाउननंतर टोकन काढता येतील.",
    requestUnstake: "अनस्टेक विनंती",
    cooldownDone: "कूलडाउन पूर्ण — आता काढू शकता!",
    cooldownWait: "कूलडाउन चालू — कृपया थोडं थांबा.",
    withdrawNow: "आता काढा",
    cancel: "रद्द करा",
    claimableReward: "क्लेम करण्यायोग्य बक्षीस",
    thisChunk: "OSG (हा चंक)",
    totalPending: "एकूण प्रलंबित",
    claimReward: "बक्षीस क्लेम करा",
    refEarned: "रेफरल कमाई",
    totalRefs: "एकूण रेफरल",
    pendingRef: "प्रलंबित रेफरल",
    teamBonus: "टीम बोनस",
    osgTotal: "OSG एकूण",
    directTeam: "थेट + टीम",
    yourRefLink: "तुमचा रेफरल लिंक",
    copy: "कॉपी",
    shareLink:
      "हा लिंक शेअर करा. यातून येणारा Stake पानावर तुमच्या टीममध्ये जोडला जातो — आधी जोडणी, मग स्टेक.",
    upline: "तुमची अपलाइन",
    empty: "— रिकामे —",
    yourReferrer: "तुमचा रेफरर",
    noReferrer: "रेफरर सेट नाही",
    swapTitle: "POL → OSG स्वॅप",
    swapDesc:
      "लिक्विडिटी पूल अजून लाइव्ह नाही. जोडल्यावर इन-अॅप स्वॅप इथेच मिळेल.",
    swapMeanwhile: "तोवर तुम्ही QuickSwap वर थेट स्वॅप करू शकता.",
    openQuickswap: "QuickSwap उघडा",
    comingSoon: "लवकरच येत आहे",
    msgTitle: "OSG मेसेंजर",
    targetLaunch: "लक्ष्य लॉन्च: Q3 2026",
    connectSee: "खरा डेटा पाहण्यासाठी वॉलेट कनेक्ट करा",
    tEnterAmt: "रक्कम टाका!",
    tConnFirst: "आधी वॉलेट कनेक्ट करा!",
    tSwitchPoly: "Polygon वर स्विच करा!",
    tInstall: "वॉलेट सापडलं नाही. हे पान तुमच्या वॉलेटच्या ब्राउझरमध्ये उघडा.",
    tApproving: "1/2 — Approve होत आहे…",
    tStaking: "2/2 — स्टेक होत आहे…",
    tStakeOk: "स्टेक यशस्वी!",
    tStakeFail: "स्टेक अयशस्वी",
    tUnstakeReq: "अनस्टेक विनंती — कूलडाउन सुरू!",
    tUnstakeOk: "अनस्टेक — टोकन परत!",
    tCancelled: "अनस्टेक रद्द",
    tClaimed: "बक्षीस क्लेम झाले!",
    tClaimFail: "क्लेम अयशस्वी",
    tConnected: "वॉलेट कनेक्ट!",
    tConnFail: "कनेक्शन अयशस्वी",
    tCopied: "रेफरल लिंक कॉपी झाला!",
    tFailed: "अयशस्वी",
    chatTitle: "संदेश",
    chatSub: "Polygon वर वॉलेट-टू-वॉलेट चॅट.",
    recipient: "प्राप्तकर्ता पत्ता",
    typeMsg: "संदेश लिहा…",
    send: "पाठवा",
    noMsgs: "अजून संदेश नाहीत. संवाद सुरू करा!",
    you: "तुम्ही",
    inbox: "इनबॉक्स",
    feeNote: "प्रत्येक संदेशासाठी थोडं नेटवर्क शुल्क लागू शकतं.",
    tSent: "संदेश पाठवला!",
    tBadAddr: "वैध प्राप्तकर्ता पत्ता टाका!",
    tEmptyMsg: "आधी संदेश लिहा!",
    loadingMsgs: "संदेश लोड होत आहेत…",
  },
  es: {
    lbl: "ES",
    connect: "Conectar",
    connectWallet: "Conectar billetera",
    switchNet: "Cambiar red",
    dashboard: "Inicio",
    staking: "Staking",
    referral: "Referido",
    swap: "Cambiar",
    messenger: "Chat",
    osgBalance: "Saldo OSG",
    yourStaked: "En staking",
    pendingReward: "Recompensa pendiente",
    poolStaked: "Total del pool",
    currentlyLocked: "Bloqueado actualmente",
    claimable: "Reclamable",
    allUsers: "Todos los usuarios",
    poolEmission: "Pool y emisión",
    activeStakers: "Stakers activos",
    dailyEmission: "Emisión diaria",
    yourEarned: "Total ganado",
    yourShare: "Tu parte",
    halving: "Halving #",
    rewardDist: "Distribuida · pool antiguo",
    verified: "Contratos verificados",
    amtStake: "Cantidad a stakear",
    balance: "Saldo",
    referrerOpt: "Referidor (solo primer stake)",
    twoStep:
      "El staking tiene dos pasos: primero Aprobar el token, luego Stakear. Las recompensas se ganan a diario.",
    addToStake: "Añadir al stake",
    stakeBtn: "Stakear",
    unstakeTab: "Retirar",
    claimTab: "Reclamar",
    currentlyStaked: "En staking",
    reqUnstakeInfo:
      "Para retirar, primero envía una Solicitud → los tokens se podrán retirar tras el enfriamiento.",
    requestUnstake: "Solicitar retiro",
    cooldownDone: "¡Enfriamiento completo — ya puedes retirar!",
    cooldownWait: "Enfriamiento en curso — espera un poco más.",
    withdrawNow: "Retirar ahora",
    cancel: "Cancelar",
    claimableReward: "Recompensa reclamable",
    thisChunk: "OSG (este tramo)",
    totalPending: "Total pendiente",
    claimReward: "Reclamar recompensa",
    refEarned: "Ganado por referidos",
    totalRefs: "Total referidos",
    pendingRef: "Referido pendiente",
    teamBonus: "Bono de equipo",
    osgTotal: "OSG total",
    directTeam: "Directo + equipo",
    yourRefLink: "Tu enlace de referido",
    copy: "Copiar",
    shareLink:
      "Comparte este enlace. Quien lo abra se une a tu equipo desde la página Stake — primero se vincula, luego hace staking.",
    upline: "Tu línea ascendente",
    empty: "— vacío —",
    yourReferrer: "Tu referidor",
    noReferrer: "Sin referidor",
    swapTitle: "Cambiar POL → OSG",
    swapDesc:
      "El pool de liquidez aún no está activo. Cuando se añada, el cambio in-app estará aquí.",
    swapMeanwhile:
      "Mientras tanto, puedes cambiar directamente en QuickSwap abajo.",
    openQuickswap: "Abrir QuickSwap",
    comingSoon: "Próximamente",
    msgTitle: "OSG MENSAJERO",
    targetLaunch: "Lanzamiento previsto: Q3 2026",
    connectSee: "Conecta tu billetera para ver datos reales",
    tEnterAmt: "¡Ingresa una cantidad!",
    tConnFirst: "¡Conecta la billetera primero!",
    tSwitchPoly: "¡Cambia a Polygon!",
    tInstall: "No se encontró una billetera. Abre esta página en el navegador de tu billetera.",
    tApproving: "1/2 — Aprobando…",
    tStaking: "2/2 — Stakeando…",
    tStakeOk: "¡Stake exitoso!",
    tStakeFail: "Stake fallido",
    tUnstakeReq: "Retiro solicitado — ¡enfriamiento iniciado!",
    tUnstakeOk: "Retirado — ¡tokens devueltos!",
    tCancelled: "Retiro cancelado",
    tClaimed: "¡Recompensa reclamada!",
    tClaimFail: "Reclamo fallido",
    tConnected: "¡Billetera conectada!",
    tConnFail: "Conexión fallida",
    tCopied: "¡Enlace de referido copiado!",
    tFailed: "Fallido",
    chatTitle: "Mensajes",
    chatSub: "Chat de billetera a billetera en Polygon.",
    recipient: "Dirección del destinatario",
    typeMsg: "Escribe un mensaje…",
    send: "Enviar",
    noMsgs: "Aún no hay mensajes. ¡Inicia la conversación!",
    you: "Tú",
    inbox: "Bandeja",
    feeNote: "Puede aplicarse una pequeña tarifa de red por mensaje.",
    tSent: "¡Mensaje enviado!",
    tBadAddr: "¡Ingresa una dirección de destinatario válida!",
    tEmptyMsg: "¡Escribe un mensaje primero!",
    loadingMsgs: "Cargando mensajes…",
  },
};
const LANGS = [
  { id: "en", fl: "🇬🇧", name: "English" },
  { id: "hi", fl: "🇮🇳", name: "हिंदी" },
  { id: "zh", fl: "🇨🇳", name: "中文" },
  { id: "mr", fl: "🇮🇳", name: "मराठी" },
  { id: "es", fl: "🇪🇸", name: "Español" },
];

// ── theme tokens ─────────────────────────────────────────
const C = {
  bg: "var(--bg)",
  bg2: "var(--bg2)",
  card: "var(--card)",
  card2: "var(--card2)",
  line: "var(--line)",
  line2: "var(--line2)",
  txt: "var(--txt)",
  txt2: "var(--txt2)",
  txt3: "var(--txt3)",
  gold1: "var(--gold1)",
  gold2: "var(--gold2)",
  gold3: "var(--gold3)",
  green: "var(--green)",
  red: "var(--red)",
  blue: "var(--blue)",
  purple: "var(--purple)",
  grad: "var(--grad)",
};

// Colour meaning, the same on every page (colour the value, never the label;
// the words always stay, colour only adds to them):
//   good  green  ready / positive: claimable > 0, Active, Open, Done, up / day
//   bad   red    stop / attention: Closed, Paused, blocking locks, errors, <= 2 days left
//   osg   gold   OSG amounts and a card's main number, rank name, next-step hints
//   team  purple directs, levels, team size / stake, rank badges, event-pass steps
//   info  blue   POL / USDT amounts, prices, dates, links, volume
//   muted txt2   any value that is 0 or "—", and all labels
function tone(kind) {
  return { good: C.green, bad: C.red, osg: C.gold1, team: C.purple, info: C.blue, muted: C.txt2 }[kind] || C.txt;
}
function isZeroish(v) {
  if (v === null || v === undefined || v === "—" || v === "") return true;
  // The first number in the text decides ("0 of 15" is zero, "1,250 OSG" is not).
  var m = String(v).replace(/,/g, "").match(/-?\d*\.?\d+/);
  if (!m) return true;
  var n = Number(m[0]);
  return !isFinite(n) || n === 0;
}
// A value's colour: muted for 0 / NaN / "—", otherwise the kind's colour.
function toneNum(value, kind) {
  return isZeroish(value) ? C.txt2 : tone(kind);
}
// Days-left countdown: > 7 normal, 3–7 gold, <= 2 red, ended muted.
function daysTone(daysLeft) {
  var d = Number(daysLeft);
  if (!isFinite(d) || d <= 0) return C.txt3;
  if (d <= 2) return C.red;
  if (d <= 7) return C.gold1;
  return C.txt;
}
// Class for a .mini stat box: adds the left accent only when the value is not 0.
function miniCls(value, kind) {
  return isZeroish(value) ? "mini" : "mini " + kind;
}

const STYLES = `
:root{--gradtext:linear-gradient(135deg,#F7D27A 0%,#E9B949 45%,#C4912E 100%);--bg:#08080B;--bg2:#0E0E14;--card:#15151E;--card2:#1B1B26;--line:rgba(255,255,255,.07);--line2:rgba(255,255,255,.12);--txt:#F4F4F5;--txt2:#9A9AA8;--txt3:#5E5E6E;--gold1:#F7D27A;--gold2:#E9B949;--gold3:#C4912E;--green:#46D08A;--red:#F2675C;--blue:#38BDF8;--purple:#A78BFA;--grad:linear-gradient(135deg,#F7D27A 0%,#E9B949 45%,#C4912E 100%);}
:root[data-theme="light"]{
  --gradtext:linear-gradient(135deg,#B8741A 0%,#A8650F 45%,#7A4A0C 100%);
  --k-green-33:rgba(21,128,61,.33);
  --k-green-09:rgba(21,128,61,.09);
  --bg:#F3F6FC;
  --bg2:#E9EFF9;
  --card:#FFFFFF;
  --card2:#F4F7FD;
  --line:rgba(10,31,102,.10);
  --line2:rgba(10,31,102,.17);
  --txt:#0B1B3F;
  --txt2:#4A5D86;
  --txt3:#58688C;
  --gold1:#94570B;
  --gold2:#9A5F0C;
  --gold3:#8A5410;
  --green:#15803D;
  --red:#DC2626;
  --blue:#1D4ED8;
  --purple:#7C3AED;
  --grad:linear-gradient(135deg,#FBD978 0%,#F0B43C 45%,#D18E22 100%);
  --k-000:#F7F7F7;
  --k-04283f:#E7F1F7;
  --k-05172b:#EBF1F8;
  --k-08080b:#F3F3F7;
  --k-080a10:#F1F3F8;
  --k-08150e:#EFF9F3;
  --k-0a1420:#ECF2F9;
  --k-0a2a4a:#E4EDF6;
  --k-0a2e8a:#0A2E8A;
  --k-0b0c12:#F1F2F6;
  --k-0b2a6b:#0B2A6B;
  --k-0b6b30:#0B6B30;
  --k-0c0c12:#F1F1F6;
  --k-0c111c:#EDF0F7;
  --k-0c1512:#F0F6F4;
  --k-0d0d13:#F1F1F6;
  --k-0d1220:#ECEFF7;
  --k-0e0c14:#F2F0F6;
  --k-0e0e14:#F1F1F5;
  --k-0e0e16:#F0F0F6;
  --k-0e3c6b:#0E3C6B;
  --k-0e7a36:#0E7A36;
  --k-0f1d16:#EEF6F2;
  --k-121118:#F1F0F4;
  --k-121219:#F0F0F4;
  --k-12853f:#12853F;
  --k-131120:#EEEDF5;
  --k-14110d:#F6F4F1;
  --k-1447c8:#1447C8;
  --k-160724:#F2EBF8;
  --k-16140c:#F7F5F0;
  --k-17150d:#F6F5EF;
  --k-17a34a:#17A34A;
  --k-181820:#EEEEF2;
  --k-191921:#EEEEF2;
  --k-1b2029:#ECEEF2;
  --k-1b2130:#E9ECF3;
  --k-1c1404:#F9F5EE;
  --k-1c1a16:#F3F2EF;
  --k-1d1812:#F5F2EE;
  --k-1e1208:#F9F2EC;
  --k-1e5bff:#1E5BFF;
  --k-1e76c6:#1E76C6;
  --k-230c39:#EFE7F7;
  --k-23232e:#EBEBF0;
  --k-2a0906:#F8ECEB;
  --k-2a1240:#EDE4F6;
  --k-2a1e04:#F8F4EB;
  --k-2a2a36:#E9E9EE;
  --k-2a9e67:#2A9E67;
  --k-2cc46a:#2CC46A;
  --k-2e1b06:#F8F1EA;
  --k-38bdf8:#38BDF8;
  --k-3a2600:#F8F2E9;
  --k-3b4f7d:#3B4F7D;
  --k-3c2c08:#F7F2E7;
  --k-3e2410:#F6ECE5;
  --k-3f4652:#ADB4C0;
  --k-43206e:#43206E;
  --k-46d08a:#46D08A;
  --k-4a2b0c:#F6EDE3;
  --k-4f86ff:#0043D6;
  --k-5570a8:#5570A8;
  --k-5a2a26:#5a2a26;
  --k-5a4a20:#5A4A20;
  --k-5e420c:#F5EDE0;
  --k-5e5e6e:#9191A1;
  --k-5ee0a8:#1FB776;
  --k-6b7280:#7F8694;
  --k-6fc8ff:#0084D6;
  --k-767f8c:#737C89;
  --k-7a46b8:#7A46B8;
  --k-7a6630:#7A6630;
  --k-7a8bb5:#7A8BB5;
  --k-7dd3fc:#0091D6;
  --k-84501b:#84501B;
  --k-8ab4ff:#004DD6;
  --k-8fc7ff:#006BD6;
  --k-8ff0be:#15C168;
  --k-9a9aa8:#575765;
  --k-9aa3b5:#4A5365;
  --k-9aa8c8:#4A5E8C;
  --k-9fd8ff:#007FD6;
  --k-aa7c1e:#AA7C1E;
  --k-bbd2ff:#0048D6;
  --k-c0c0c0:#3F3F3F;
  --k-c21c24:#C21C24;
  --k-c4912e:#C4912E;
  --k-c4b5fd:#2D01D6;
  --k-c79bef:#6F1ABD;
  --k-c9cfd8:#272D36;
  --k-cd7f32:#CD7F32;
  --k-cdebff:#0081D6;
  --k-ce8c45:#CE8C45;
  --k-cfe0ff:#004CD6;
  --k-cff5dc:#21B554;
  --k-d7f4e1:#2BAB57;
  --k-dde5f3:#355CA1;
  --k-e0bd6d:#B48822;
  --k-e1e8f5:#335AA3;
  --k-e2e5ec:#546283;
  --k-e3262e:#E3262E;
  --k-e3ebfa:#1D53B9;
  --k-e3ecff:#0045D6;
  --k-e3f7ea:#2DAA58;
  --k-e4f5ff:#0087D6;
  --k-e9b949:#E9B949;
  --k-e9faef:#24B256;
  --k-edf9ff:#008FD6;
  --k-eef0f4:#536383;
  --k-f0fbf4:#2AAC59;
  --k-f2c64e:#CC980A;
  --k-f2f6ff:#0042D6;
  --k-f3b7b9:#BB1B20;
  --k-f4f5f8:#525F84;
  --k-f6eaff:#7A00D6;
  --k-f7d27a:#94570B;
  --k-f7faff:#0050D6;
  --k-fce9b0:#D39F03;
  --k-fceab0:#D3A203;
  --k-fde2e3:#CD0910;
  --k-ff6a70:#D60009;
  --k-ff8f86:#D61000;
  --k-ffe6c0:#D68100;
  --k-fff:#000000;
  --k-fff3c2:#D6AC00;
  --k-fff6e0:#D69800;
  --k-fff6f6:#D60000;
  --k-fff7e0:#D69F00;
  --k-fffbf0:#D69D00;
  --k-ffffff:#000000;
  --k-rgba_0_0_0_0_6:rgba(10,31,102,0.21);
  --k-rgba_0_0_0_25:rgba(10,31,102,0.087);
  --k-rgba_0_0_0_35:rgba(10,31,102,0.122);
  --k-rgba_0_0_0_4:rgba(10,31,102,0.14);
  --k-rgba_0_0_0_45:rgba(10,31,102,0.158);
  --k-rgba_0_0_0_5:rgba(10,31,102,0.175);
  --k-rgba_0_0_0_55:rgba(10,31,102,0.193);
  --k-rgba_0_0_0_6:rgba(10,31,102,0.21);
  --k-rgba_0_0_0_7:rgba(10,31,102,0.245);
  --k-rgba_10_10_14_85:rgba(255,255,255,.94);
  --k-rgba_11_42_107_22:rgba(11,42,107,.22);
  --k-rgba_120_80_10_4:rgba(120,80,10,.4);
  --k-rgba_125_211_252_25:rgba(122,212,255,0.25);
  --k-rgba_125_211_252_58:rgba(122,212,255,0.58);
  --k-rgba_125_211_252_6:rgba(122,212,255,0.6);
  --k-rgba_125_211_252_72:rgba(122,212,255,0.72);
  --k-rgba_125_211_252_95:rgba(122,212,255,0.95);
  --k-rgba_143_240_190_0:rgba(141,242,190,0);
  --k-rgba_143_240_190_5:rgba(141,242,190,0.5);
  --k-rgba_143_240_190_55:rgba(141,242,190,0.55);
  --k-rgba_143_240_190_85:rgba(141,242,190,0.85);
  --k-rgba_154_154_168_9:rgba(87,87,101,0.9);
  --k-rgba_167_139_250_09:rgba(166,136,253,0.09);
  --k-rgba_167_139_250_12:rgba(166,136,253,0.12);
  --k-rgba_167_139_250_14:rgba(166,136,253,0.14);
  --k-rgba_167_139_250_2:rgba(166,136,253,0.2);
  --k-rgba_167_139_250_3:rgba(166,136,253,0.3);
  --k-rgba_167_139_250_32:rgba(166,136,253,0.32);
  --k-rgba_167_139_250_55:rgba(166,136,253,0.55);
  --k-rgba_201_145_46_3:rgba(201,145,46,.3);
  --k-rgba_20_71_200_3:rgba(20,71,200,.3);
  --k-rgba_233_185_73_022:rgba(233,185,73,.022);
  --k-rgba_233_185_73_04:rgba(233,185,73,.04);
  --k-rgba_233_185_73_05:rgba(233,185,73,.05);
  --k-rgba_233_185_73_06:rgba(233,185,73,.06);
  --k-rgba_233_185_73_07:rgba(233,185,73,.07);
  --k-rgba_233_185_73_08:rgba(233,185,73,.08);
  --k-rgba_233_185_73_10:rgba(233,185,73,.10);
  --k-rgba_233_185_73_12:rgba(233,185,73,.12);
  --k-rgba_233_185_73_14:rgba(233,185,73,.14);
  --k-rgba_233_185_73_15:rgba(233,185,73,.15);
  --k-rgba_233_185_73_18:rgba(233,185,73,.18);
  --k-rgba_233_185_73_2:rgba(233,185,73,.2);
  --k-rgba_233_185_73_20:rgba(233,185,73,.20);
  --k-rgba_233_185_73_22:rgba(233,185,73,.22);
  --k-rgba_233_185_73_24:rgba(233,185,73,.24);
  --k-rgba_233_185_73_25:rgba(233,185,73,.25);
  --k-rgba_233_185_73_28:rgba(233,185,73,.28);
  --k-rgba_233_185_73_3:rgba(233,185,73,.3);
  --k-rgba_233_185_73_30:rgba(233,185,73,.30);
  --k-rgba_233_185_73_32:rgba(233,185,73,.32);
  --k-rgba_233_185_73_33:rgba(233,185,73,.33);
  --k-rgba_233_185_73_35:rgba(233,185,73,.35);
  --k-rgba_233_185_73_38:rgba(233,185,73,.38);
  --k-rgba_233_185_73_4:rgba(233,185,73,.4);
  --k-rgba_233_185_73_45:rgba(233,185,73,.45);
  --k-rgba_233_185_73_5:rgba(233,185,73,.5);
  --k-rgba_233_185_73_55:rgba(233,185,73,.55);
  --k-rgba_233_185_73_6:rgba(233,185,73,.6);
  --k-rgba_242_103_92_08:rgba(246,100,88,0.08);
  --k-rgba_242_103_92_12:rgba(246,100,88,0.12);
  --k-rgba_242_103_92_15:rgba(246,100,88,0.15);
  --k-rgba_242_103_92_25:rgba(246,100,88,0.25);
  --k-rgba_242_103_92_3:rgba(246,100,88,0.3);
  --k-rgba_242_103_92_4:rgba(246,100,88,0.4);
  --k-rgba_244_244_245_28:rgba(10,31,102,0.252);
  --k-rgba_247_210_122_07:rgba(250,211,119,0.07);
  --k-rgba_247_210_122_22:rgba(250,211,119,0.22);
  --k-rgba_247_210_122_35:rgba(250,211,119,0.35);
  --k-rgba_247_210_122_55:rgba(250,211,119,0.55);
  --k-rgba_255_255_255_012:rgba(10,31,102,0.011);
  --k-rgba_255_255_255_02:rgba(10,31,102,0.018);
  --k-rgba_255_255_255_03:rgba(10,31,102,0.027);
  --k-rgba_255_255_255_035:rgba(10,31,102,0.032);
  --k-rgba_255_255_255_04:rgba(10,31,102,0.036);
  --k-rgba_255_255_255_05:rgba(10,31,102,0.045);
  --k-rgba_255_255_255_06:rgba(10,31,102,0.054);
  --k-rgba_255_255_255_07:rgba(10,31,102,0.063);
  --k-rgba_255_255_255_08:rgba(10,31,102,0.072);
  --k-rgba_255_255_255_0_035:rgba(10,31,102,0.032);
  --k-rgba_255_255_255_12:rgba(10,31,102,0.108);
  --k-rgba_255_255_255_16:rgba(10,31,102,0.144);
  --k-rgba_255_255_255_30:rgba(10,31,102,0.27);
  --k-rgba_255_255_255_35:rgba(10,31,102,0.315);
  --k-rgba_255_255_255_45:rgba(10,31,102,0.405);
  --k-rgba_255_255_255_5:rgba(10,31,102,0.45);
  --k-rgba_56_163_255_18:rgba(56,163,255,.18);
  --k-rgba_56_189_248_04:rgba(56,189,248,.04);
  --k-rgba_56_189_248_06:rgba(56,189,248,.06);
  --k-rgba_56_189_248_08:rgba(56,189,248,.08);
  --k-rgba_56_189_248_12:rgba(56,189,248,.12);
  --k-rgba_56_189_248_16:rgba(56,189,248,.16);
  --k-rgba_56_189_248_2:rgba(56,189,248,.2);
  --k-rgba_56_189_248_24:rgba(56,189,248,.24);
  --k-rgba_56_189_248_25:rgba(56,189,248,.25);
  --k-rgba_56_189_248_26:rgba(56,189,248,.26);
  --k-rgba_56_189_248_3:rgba(56,189,248,.3);
  --k-rgba_56_189_248_34:rgba(56,189,248,.34);
  --k-rgba_56_189_248_5:rgba(56,189,248,.5);
  --k-rgba_56_189_248_55:rgba(56,189,248,.55);
  --k-rgba_56_189_248_6:rgba(56,189,248,.6);
  --k-rgba_70_208_138_0:rgba(70,208,138,0);
  --k-rgba_70_208_138_022:rgba(70,208,138,.022);
  --k-rgba_70_208_138_05:rgba(70,208,138,.05);
  --k-rgba_70_208_138_06:rgba(70,208,138,.06);
  --k-rgba_70_208_138_08:rgba(70,208,138,.08);
  --k-rgba_70_208_138_09:rgba(70,208,138,.09);
  --k-rgba_70_208_138_1:rgba(70,208,138,.1);
  --k-rgba_70_208_138_11:rgba(70,208,138,.11);
  --k-rgba_70_208_138_12:rgba(70,208,138,.12);
  --k-rgba_70_208_138_15:rgba(70,208,138,.15);
  --k-rgba_70_208_138_25:rgba(70,208,138,.25);
  --k-rgba_70_208_138_26:rgba(70,208,138,.26);
  --k-rgba_70_208_138_3:rgba(70,208,138,.3);
  --k-rgba_70_208_138_32:rgba(70,208,138,.32);
  --k-rgba_70_208_138_34:rgba(70,208,138,.34);
  --k-rgba_70_208_138_35:rgba(70,208,138,.35);
  --k-rgba_70_208_138_4:rgba(70,208,138,.4);
  --k-rgba_70_208_138_45:rgba(70,208,138,.45);
  --k-rgba_70_208_138_5:rgba(70,208,138,.5);
  --k-rgba_70_208_138_55:rgba(70,208,138,.55);
  --k-rgba_70_208_138_6:rgba(70,208,138,.6);
  --k-rgba_80_180_255_24:rgba(80,180,255,0.24);
  --k-rgba_80_180_255_42:rgba(80,180,255,0.42);
  --k-rgba_8_8_11_5:rgba(10,31,102,0.175);
  --k-rgba_8_8_11_78:rgba(255,255,255,.9);
  --k-rgba_8_8_11_88:rgba(10,31,102,0.308);
  --k-rgba_90_150_255_12:rgba(90,150,255,0.12);
  --k-rgba_90_150_255_45:rgba(90,150,255,0.45);
  --k-rgba_94_94_110_8:rgba(145,145,161,0.8);
  --k-0d0c12:#F2F1F6;
  --k-rgba_70_208_138_18:rgba(70,208,138,.18);
  --k-232330:#EAEAF0;
  --k-9aa:#556666;
  --k-c9962f:#c9962f;
  --k-f3d27a:#C9960D;
  --k-rgba_242_103_92_28:rgba(246,100,88,0.28);
  --k-rgba_70_208_138_10:rgba(70,208,138,.10);
}

/* ---- emission hero (Home) ---- */
.emit-hero{position:relative;height:318px;overflow:hidden;margin:-2px -2px 12px;
  border-radius:18px;border:1px solid rgba(56,189,248,.16);
  background:radial-gradient(120% 100% at 50% 0%,#0a1420 0%,#080A10 55%,#08080B 100%)}
.emit-rain{position:absolute;inset:0;width:100%;height:100%}
.emit-veil{position:absolute;inset:0;
  background:radial-gradient(78% 58% at 50% 40%,rgba(8,8,11,.88) 0%,rgba(8,8,11,.5) 55%,transparent 100%)}
.emit-mid{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;
  justify-content:center;padding:0 18px 44px;text-align:center}
.emit-eyebrow{font-family:'JetBrains Mono',monospace;font-size:9px;letter-spacing:.24em;
  text-transform:uppercase;color:rgba(125,211,252,.72);margin-bottom:9px}
.emit-big{font-family:'JetBrains Mono',monospace;font-weight:700;font-size:36px;line-height:1;
  letter-spacing:-.02em;color:#CDEBFF;
  text-shadow:0 0 14px rgba(56,189,248,.5),0 0 42px rgba(56,189,248,.24)}
.emit-big.hit{text-shadow:0 0 22px rgba(125,211,252,.95),0 0 58px rgba(56,189,248,.5)}
.emit-big{transition:text-shadow .4s}
.emit-dec{font-size:20px;color:rgba(125,211,252,.58)}
.emit-unit{font-family:inherit;font-size:12.5px;font-weight:700;color:rgba(154,154,168,.9);
  margin-left:7px;text-shadow:none}
.emit-skel{color:rgba(125,211,252,.25);letter-spacing:.12em;text-shadow:none}
.emit-sub{font-size:11.5px;color:#9A9AA8;margin-top:9px;line-height:1.5;max-width:280px}
.emit-sub b{color:#CDEBFF;font-weight:600}
.emit-today{font-family:'JetBrains Mono',monospace;font-size:10px;
  color:rgba(125,211,252,.6);margin-top:8px}
.emit-supply{width:228px;margin-top:12px}
.emit-track{height:5px;border-radius:3px;background:rgba(255,255,255,.07);overflow:hidden}
.emit-fill{height:100%;background:linear-gradient(90deg,#7DD3FC,#38BDF8)}
.emit-line{display:flex;justify-content:space-between;font-family:'JetBrains Mono',monospace;
  font-size:11px;color:#5E5E6E;margin-top:6px;letter-spacing:.03em}
.emit-chain{position:absolute;left:0;right:0;bottom:14px;display:flex;gap:5px;
  justify-content:center;align-items:flex-end;height:28px}
.emit-blk{width:24px;height:24px;border-radius:5px;
  background:linear-gradient(180deg,rgba(56,189,248,.2),rgba(56,189,248,.04));
  border:1px solid rgba(56,189,248,.34);display:flex;align-items:center;justify-content:center;
  font-family:'JetBrains Mono',monospace;font-size:7.5px;color:#9FD8FF;
  animation:emitpop .45s cubic-bezier(.2,1.4,.4,1)}
.emit-blk.fresh{border-color:rgba(125,211,252,.95);color:#E4F5FF;
  box-shadow:0 0 12px rgba(56,189,248,.6),0 0 26px rgba(56,189,248,.26)}
@keyframes emitpop{0%{transform:translateY(9px) scale(.6);opacity:0}100%{transform:none;opacity:1}}
.emit-blabel{position:absolute;left:0;right:0;bottom:-1px;text-align:center;
  font-family:'JetBrains Mono',monospace;font-size:7.5px;letter-spacing:.14em;
  color:rgba(94,94,110,.8)}
@media (prefers-reduced-motion:reduce){.emit-rain{opacity:.22}.emit-blk{animation:none}}
/* Fonts served from our own site (public/fonts, SIL Open Font License).
 The old @import came after other rules, so browsers ignored it and the
 app fell back to the phone's default fonts. */
@font-face{font-family:'Hanken Grotesk';font-style:normal;font-weight:400;font-display:swap;src:url(/fonts/hanken-grotesk-latin-400-normal.woff2) format('woff2')}
@font-face{font-family:'Hanken Grotesk';font-style:normal;font-weight:500;font-display:swap;src:url(/fonts/hanken-grotesk-latin-500-normal.woff2) format('woff2')}
@font-face{font-family:'Hanken Grotesk';font-style:normal;font-weight:600;font-display:swap;src:url(/fonts/hanken-grotesk-latin-600-normal.woff2) format('woff2')}
@font-face{font-family:'Hanken Grotesk';font-style:normal;font-weight:700;font-display:swap;src:url(/fonts/hanken-grotesk-latin-700-normal.woff2) format('woff2')}
@font-face{font-family:'JetBrains Mono';font-style:normal;font-weight:400;font-display:swap;src:url(/fonts/jetbrains-mono-latin-400-normal.woff2) format('woff2')}
@font-face{font-family:'JetBrains Mono';font-style:normal;font-weight:500;font-display:swap;src:url(/fonts/jetbrains-mono-latin-500-normal.woff2) format('woff2')}
@font-face{font-family:'JetBrains Mono';font-style:normal;font-weight:600;font-display:swap;src:url(/fonts/jetbrains-mono-latin-600-normal.woff2) format('woff2')}
@font-face{font-family:'Bricolage Grotesque';font-style:normal;font-weight:200 800;font-display:swap;src:url(/fonts/bricolage-grotesque-latin-opsz-normal.woff2) format('woff2-variations'),url(/fonts/bricolage-grotesque-latin-opsz-normal.woff2) format('woff2')}
@keyframes osgpulse{0%{box-shadow:0 0 0 0 var(--k-rgba_70_208_138_5, rgba(70,208,138,.5)),0 0 8px var(--k-rgba_70_208_138_6, rgba(70,208,138,.6))}70%{box-shadow:0 0 0 7px var(--k-rgba_70_208_138_0, rgba(70,208,138,0)),0 0 8px var(--k-rgba_70_208_138_6, rgba(70,208,138,.6))}100%{box-shadow:0 0 0 0 var(--k-rgba_70_208_138_0, rgba(70,208,138,0)),0 0 8px var(--k-rgba_70_208_138_6, rgba(70,208,138,.6))}}@keyframes shine{0%{background-position:120% 0}100%{background-position:-120% 0}}@keyframes osgping{0%{transform:scale(.6);opacity:.9}100%{transform:scale(2);opacity:0}}
*{margin:0;padding:0;box-sizing:border-box;-webkit-tap-highlight-color:transparent}
/* ===== Assay Certificate ===== */
.cert{position:relative;border-radius:20px;padding:24px 22px 22px;overflow:hidden;background:repeating-linear-gradient(45deg,var(--k-rgba_233_185_73_022, rgba(233,185,73,.022)) 0 1px,transparent 1px 8px),repeating-linear-gradient(-45deg,var(--k-rgba_233_185_73_022, rgba(233,185,73,.022)) 0 1px,transparent 1px 8px),radial-gradient(130% 80% at 50% -10%,var(--k-1d1812, #1d1812) 0%,var(--k-14110d, #14110d) 45%,var(--k-0e0c14, #0e0c14) 100%);border:1px solid var(--k-rgba_233_185_73_30, rgba(233,185,73,.30));box-shadow:0 0 0 1px var(--k-rgba_0_0_0_7, rgba(0,0,0,.7)) inset,0 0 60px var(--k-rgba_233_185_73_04, rgba(233,185,73,.04)) inset,0 22px 50px var(--k-rgba_0_0_0_5, rgba(0,0,0,.5))}
.cert-frame1,.cert-frame2{position:absolute;border-radius:13px;pointer-events:none}
.cert-frame1{inset:8px;border:1px solid var(--k-rgba_233_185_73_24, rgba(233,185,73,.24))}
.cert-frame2{inset:12px;border:1px solid var(--k-rgba_233_185_73_10, rgba(233,185,73,.10))}
.cert-corner{position:absolute;color:${C.gold3};font-size:11px;opacity:.7;z-index:2}
.cert-corner.tl{top:14px;left:16px}.cert-corner.tr{top:14px;right:16px}.cert-corner.bl{bottom:14px;left:16px}.cert-corner.br{bottom:14px;right:16px}
.cert-in{position:relative;z-index:1}
.cert-eyebrow{text-align:center;font-size:11px;letter-spacing:3.5px;text-transform:uppercase;color:${C.gold3};font-weight:700}
.cert-medal{margin:13px auto 0;width:104px;height:104px;position:relative;display:flex;align-items:center;justify-content:center}
.cert-medal::before{content:"";position:absolute;inset:-6px;border-radius:50%;z-index:0;background:radial-gradient(circle,var(--k-rgba_233_185_73_30, rgba(233,185,73,.30)) 0%,var(--k-rgba_233_185_73_08, rgba(233,185,73,.08)) 45%,transparent 72%)}
.cert-medal img{width:104px;height:104px;object-fit:contain;position:relative;z-index:1;filter:drop-shadow(0 6px 14px var(--k-rgba_0_0_0_55, rgba(0,0,0,.55)))}
.cert-shine{position:absolute;inset:0;border-radius:50%;overflow:hidden;z-index:2;pointer-events:none}
.cert-shine::after{content:"";position:absolute;top:-60%;left:-30%;width:40%;height:220%;background:linear-gradient(90deg,transparent,var(--k-rgba_255_255_255_30, rgba(255,255,255,.30)),transparent);transform:rotate(18deg);animation:certsweep 4.5s ease-in-out infinite}
@keyframes certsweep{0%,72%{left:-40%}86%,100%{left:130%}}
.cert-title{text-align:center;font-family:'Bricolage Grotesque';font-size:23px;font-weight:800;margin-top:13px;letter-spacing:.2px;background:var(--gradtext);-webkit-background-clip:text;background-clip:text;-webkit-text-fill-color:transparent}
.cert-ticker{text-align:center;font-size:11px;letter-spacing:5px;color:${C.txt3};margin-top:4px;font-weight:600}
.cert-rule{display:flex;align-items:center;gap:10px;margin:18px 4px}
.cert-rule .ln{flex:1;height:1px;background:linear-gradient(90deg,transparent,var(--k-rgba_233_185_73_32, rgba(233,185,73,.32)),transparent)}
.cert-rule .dot{color:${C.gold3};font-size:11px}
.cert-fine{display:flex;align-items:stretch;margin:2px 0 4px}
.cert-fine .col{flex:1;text-align:center;padding:2px 4px}
.cert-fine .k{font-size:11px;letter-spacing:1.5px;text-transform:uppercase;color:${C.txt3};font-weight:700}
.cert-fine .v{font-size:15px;font-weight:700;margin-top:6px}
.cert-fine .v.gr{color:${C.green}}
.cert-fine .vline{width:1px;background:linear-gradient(180deg,transparent,var(--k-rgba_233_185_73_22, rgba(233,185,73,.22)),transparent)}
.cert-serial{margin:16px 0 0;text-align:center}
.cert-serial .k{font-size:11px;letter-spacing:2.5px;text-transform:uppercase;color:${C.txt3};margin-bottom:8px}
.cert-serial .row{display:inline-flex;align-items:center;gap:11px;background:linear-gradient(180deg,var(--k-rgba_0_0_0_45, rgba(0,0,0,.45)),var(--k-rgba_0_0_0_25, rgba(0,0,0,.25)));border:1px solid var(--k-rgba_233_185_73_22, rgba(233,185,73,.22));border-radius:10px;padding:9px 9px 9px 14px}
.cert-serial .v{font-family:'JetBrains Mono';font-size:13px;color:${C.gold1};letter-spacing:.5px}
.cert-cp{font-size:11px;font-weight:800;letter-spacing:.5px;color:var(--k-2a1d04, #2a1d04);border:none;cursor:pointer;border-radius:7px;padding:6px 11px;background:linear-gradient(180deg,var(--k-fceab0, #FCEAB0),${C.gold2});box-shadow:0 1px 0 var(--k-rgba_255_255_255_5, rgba(255,255,255,.5)) inset}
.cert-issued{text-align:center;font-size:11px;color:${C.txt3};margin-top:11px;letter-spacing:.4px}
.cert-issued b{color:${C.green};font-weight:700}
.cert-issued .pipe{color:var(--k-rgba_233_185_73_3, rgba(233,185,73,.3));margin:0 7px}
.cert-acts{display:flex;flex-direction:column;gap:9px;margin-top:18px}
.cert-mm{display:flex;align-items:center;justify-content:center;gap:9px;width:100%;background:linear-gradient(180deg,var(--k-23232e, #23232e),var(--k-181820, #181820));border:1px solid var(--k-rgba_255_255_255_12, rgba(255,255,255,.12));color:${C.txt};font-weight:700;font-size:13.5px;padding:13px;border-radius:12px;cursor:pointer}
.cert-mm:hover{filter:brightness(1.15)}
.cert-q{display:flex;align-items:center;justify-content:center;gap:8px;width:100%;border:none;cursor:pointer;font-weight:800;font-size:15px;padding:14px;border-radius:12px;color:var(--k-2a1d04, #2a1d04);background:linear-gradient(180deg,var(--k-fceab0, #FCEAB0),var(--k-e9b949, #E9B949) 55%,var(--k-c4912e, #C4912E));box-shadow:0 1px 0 var(--k-rgba_255_255_255_45, rgba(255,255,255,.45)) inset,0 -2px 7px var(--k-rgba_120_80_10_4, rgba(120,80,10,.4)) inset,0 7px 20px var(--k-rgba_201_145_46_3, rgba(201,145,46,.3))}
.cert-q:hover{filter:brightness(1.06)}
.cert-mm svg,.cert-q svg{width:18px;height:18px;flex:none}
.cert-links{display:flex;gap:7px;margin-top:13px}
.cert-links a{flex:1;text-align:center;font-size:11px;font-weight:600;color:${C.gold1};text-decoration:none;border:1px solid var(--k-rgba_233_185_73_20, rgba(233,185,73,.20));border-radius:9px;padding:9px 4px;background:var(--k-rgba_233_185_73_04, rgba(233,185,73,.04))}
.cert-links a:hover{background:var(--k-rgba_233_185_73_10, rgba(233,185,73,.10))}
/* ===== OSGScan (mobile-first + website-ready) ===== */
.scan{position:relative;width:100%}
.scan-head{display:flex;align-items:center;gap:13px;padding:6px 4px 6px}
.scan-head img{width:48px;height:48px;border-radius:12px;flex:none;box-shadow:0 6px 16px var(--k-rgba_0_0_0_5, rgba(0,0,0,.5))}
.scan-eyebrow{font-size:11px;letter-spacing:3.5px;text-transform:uppercase;color:${C.gold3};font-weight:700}
.scan-h1{font-family:'Bricolage Grotesque';font-size:25px;font-weight:800;margin:4px 0 2px;background:var(--gradtext);-webkit-background-clip:text;background-clip:text;-webkit-text-fill-color:transparent}
.scan-sub{font-size:12px;color:${C.txt2};display:flex;align-items:center;gap:7px}
.scan-dot{width:7px;height:7px;border-radius:50%;background:${C.green};animation:scanpulse 2.2s infinite}
@keyframes scanpulse{0%{box-shadow:0 0 0 0 var(--k-rgba_70_208_138_45, rgba(70,208,138,.45))}70%{box-shadow:0 0 0 7px var(--k-rgba_70_208_138_0, rgba(70,208,138,0))}100%{box-shadow:0 0 0 0 var(--k-rgba_70_208_138_0, rgba(70,208,138,0))}}

.scan-trio{display:flex;gap:8px;margin:16px 0 12px}
.scan-stat{flex:1;background:linear-gradient(180deg,${C.card},var(--k-121219, #121219));border:1px solid ${C.line};border-radius:14px;padding:13px 10px;text-align:center}
.scan-stat .k{font-size:11px;letter-spacing:1.2px;text-transform:uppercase;color:${C.txt3};font-weight:700}
.scan-stat .v{font-family:'JetBrains Mono';font-size:16px;font-weight:700;margin-top:7px}
.scan-stat .v.g{color:${C.green}}
.scan-spark{height:18px;margin-top:7px;display:flex;align-items:flex-end;gap:2px;justify-content:center}
.scan-spark i{width:3px;border-radius:2px;background:linear-gradient(180deg,${C.gold1},${C.gold3});opacity:.8}

.scan-card{background:linear-gradient(180deg,${C.card},var(--k-121219, #121219));border:1px solid ${C.line};border-radius:16px;padding:16px;margin-bottom:12px}
.scan-ctitle{display:flex;align-items:center;justify-content:space-between;margin-bottom:13px}
.scan-ctitle .t{font-family:'Bricolage Grotesque';font-size:14px;font-weight:700}
.scan-ctitle .tag{font-size:11px;letter-spacing:1px;text-transform:uppercase;color:${C.gold3};font-weight:700;border:1px solid var(--k-rgba_233_185_73_22, rgba(233,185,73,.22));border-radius:6px;padding:3px 7px}
.scan-ctitle .tag.soon{color:${C.blue};border-color:var(--k-rgba_56_189_248_3, rgba(56,189,248,.3))}

.scan-supwrap{display:flex;align-items:flex-end;justify-content:space-between;margin-bottom:12px}
.scan-big{font-family:'JetBrains Mono';font-size:25px;font-weight:700;background:var(--gradtext);-webkit-background-clip:text;background-clip:text;-webkit-text-fill-color:transparent}
.scan-supmeta{text-align:right;font-size:11px;color:${C.txt3}}
.scan-bar{height:9px;border-radius:99px;background:var(--k-0e0e16, #0e0e16);border:1px solid ${C.line};overflow:hidden;display:flex}
.scan-bar .circ{background:linear-gradient(90deg,${C.gold3},${C.gold1})}
.scan-bar .burn{background:linear-gradient(90deg,var(--k-5a2a26, #5a2a26),${C.red})}
.scan-legend{display:flex;gap:14px;margin-top:10px;font-size:11px;color:${C.txt2}}
.scan-legend i{display:inline-block;width:9px;height:9px;border-radius:3px;margin-right:5px;vertical-align:-1px}
.scan-sg{flex:1}
.scan-sg .n{font-family:'JetBrains Mono';font-size:13px;color:${C.txt};margin-top:3px}

.scan-donutwrap{display:flex;gap:15px;align-items:center}
.scan-donut{width:104px;height:104px;border-radius:50%;flex:none;background:conic-gradient(${C.gold1} 0 22%,${C.gold2} 22% 38%,${C.gold3} 38% 50%,${C.purple} 50% 60%,${C.blue} 60% 68%,var(--k-2a2a36, #2a2a36) 68% 100%);-webkit-mask:radial-gradient(circle 32px at center,transparent 98%,var(--k-000, #000) 100%);mask:radial-gradient(circle 32px at center,transparent 98%,var(--k-000, #000) 100%);filter:saturate(.5) opacity(.6)}
.scan-dleg{flex:1;font-size:11px}
.scan-dleg .r{display:flex;align-items:center;justify-content:space-between;padding:3px 0}
.scan-dleg i{display:inline-block;width:9px;height:9px;border-radius:3px;margin-right:7px;vertical-align:-1px}
.scan-dleg .a{color:${C.txt2}}
.scan-dleg .p{font-family:'JetBrains Mono';color:${C.txt2};font-weight:700} .scan-hrow{display:flex;align-items:center;gap:11px;padding:9px 0;border-bottom:1px solid ${C.line}} .scan-hrow:last-child{border-bottom:none} .scan-hbadge{width:22px;height:22px;border-radius:7px;display:flex;align-items:center;justify-content:center;font-family:'JetBrains Mono';font-size:11px;font-weight:700;color:var(--k-08080b, #08080B);flex:none} .scan-hinfo{flex:1;min-width:0} .scan-htop{display:flex;justify-content:space-between;align-items:baseline;font-size:11.5px;margin-bottom:6px;gap:8px} .scan-hlab{color:${C.txt};font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap} .scan-hlab small{color:${C.txt3};font-weight:400;font-family:'JetBrains Mono';margin-left:5px} .scan-hpct{font-family:'JetBrains Mono';font-weight:700;color:${C.txt};flex:none} .scan-hbar{height:6px;border-radius:99px;background:var(--k-0d0d13, #0d0d13);overflow:hidden} .scan-hbar i{display:block;height:100%;border-radius:99px}
.scan-soonpill{display:inline-block;margin-top:11px;font-size:11px;color:${C.blue};background:var(--k-rgba_56_189_248_08, rgba(56,189,248,.08));border:1px solid var(--k-rgba_56_189_248_25, rgba(56,189,248,.25));border-radius:8px;padding:7px 10px;text-align:center;width:100%}

.scan-inpwrap{display:flex;gap:8px;margin-bottom:13px}
.scan-inp{flex:1;background:var(--k-0e0e16, #0e0e16);border:1px solid ${C.line2};border-radius:10px;padding:12px 13px;color:${C.txt};font-family:'JetBrains Mono';font-size:12px}
.scan-inp::placeholder{color:${C.txt3}}
.scan-btn{border:none;cursor:pointer;border-radius:10px;padding:0 16px;font-weight:800;font-size:13px;color:var(--k-2a1d04, #2a1d04);background:linear-gradient(180deg,var(--k-fceab0, #FCEAB0),${C.gold2} 55%,${C.gold3})}
.scan-res{background:var(--k-0e0e16, #0e0e16);border:1px solid ${C.line};border-radius:12px;padding:14px}
.scan-res .top{display:flex;align-items:center;justify-content:space-between;margin-bottom:12px}
.scan-res .top .a{font-family:'JetBrains Mono';font-size:12px;color:${C.txt2}}
.scan-pill{font-size:11px;font-weight:700;border-radius:99px;padding:4px 9px;color:${C.green};background:var(--k-rgba_70_208_138_12, rgba(70,208,138,.12));border:1px solid var(--k-rgba_70_208_138_3, rgba(70,208,138,.3))}
.scan-res .grid{display:flex;gap:10px}
.scan-res .cell{flex:1;text-align:center;background:var(--k-rgba_255_255_255_02, rgba(255,255,255,.02));border:1px solid ${C.line};border-radius:10px;padding:11px 6px}
.scan-res .cell .k{font-size:11px;letter-spacing:1px;text-transform:uppercase;color:${C.txt3};font-weight:700}
.scan-res .cell .v{font-family:'JetBrains Mono';font-size:16px;font-weight:700;margin-top:6px}
.scan-res .cell .v.gold{color:${C.gold1}}
.scan-res .cell.b{opacity:.45}
.scan-note{font-size:11px;color:${C.txt3};margin-top:10px;text-align:center}

.scan-row .addr{white-space:nowrap}
.scan-group{margin:16px 0 2px;font-size:11px;font-weight:800;letter-spacing:.12em;text-transform:uppercase;color:${C.gold1}}
.scan-row{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:11px 0;border-bottom:1px solid ${C.line}}
.scan-row:last-child{border-bottom:none}
.scan-row .lbl{font-size:11.5px;color:${C.txt2};font-weight:600;min-width:104px}
.scan-row .addr{font-family:'JetBrains Mono';font-size:11.5px;color:${C.gold1};flex:1;text-align:right;word-break:break-all}
.scan-row .acts{display:flex;gap:6px;flex:none}
.scan-ic{width:26px;height:26px;border-radius:7px;border:1px solid ${C.line2};background:var(--k-rgba_255_255_255_03, rgba(255,255,255,.03));display:flex;align-items:center;justify-content:center;font-size:11px;color:${C.txt2};cursor:pointer}
.scan-ic:hover{background:var(--k-rgba_233_185_73_10, rgba(233,185,73,.10));color:${C.gold1}}

.scan-txr{display:flex;align-items:center;gap:9px;padding:10px 0;border-bottom:1px solid ${C.line};font-size:11px;filter:blur(2px);opacity:.5}
.scan-txr:last-child{border-bottom:none}
.scan-txr .ty{font-size:11px;font-weight:700;border-radius:5px;padding:2px 7px;color:${C.green};background:var(--k-rgba_70_208_138_12, rgba(70,208,138,.12))}
.scan-txr .who{font-family:'JetBrains Mono';color:${C.txt2};flex:1}
.scan-txr .amt{font-family:'JetBrains Mono';color:${C.txt};font-weight:700}

.scan-links{display:flex;gap:7px;flex-wrap:wrap}
.scan-links a{flex:1;min-width:46%;text-align:center;font-size:11px;font-weight:600;color:${C.gold1};text-decoration:none;border:1px solid var(--k-rgba_233_185_73_20, rgba(233,185,73,.20));border-radius:10px;padding:11px 6px;background:var(--k-rgba_233_185_73_04, rgba(233,185,73,.04))}
.scan-links a:hover{background:var(--k-rgba_233_185_73_10, rgba(233,185,73,.10))}

.scan-foot{text-align:center;font-size:11px;color:${C.txt3};padding:6px 0 2px}

/* website-ready: on wide screens layout widens + cards can sit 2-up (used later when wrapper max-width is raised) */
.scan-cols{display:grid;grid-template-columns:1fr;gap:12px}
@media(min-width:760px){
  .scan-cols{grid-template-columns:1fr 1fr}
  .scan-h1{font-size:30px}
  .scan-big{font-size:30px}
  .scan-links a{min-width:22%}
}
body{font-family:'Hanken Grotesk',sans-serif;background:${C.bg};color:${C.txt};-webkit-font-smoothing:antialiased;-moz-osx-font-smoothing:grayscale;text-rendering:optimizeLegibility}
:lang(zh){font-family:'Noto Sans SC','Hanken Grotesk',sans-serif}
.osg-app{position:relative;width:100%;max-width:460px;margin:0 auto;min-height:100dvh;
  background:radial-gradient(120% 60% at 80% -5%,var(--k-rgba_233_185_73_12, rgba(233,185,73,.12)),transparent 60%),radial-gradient(90% 50% at -10% 8%,var(--k-rgba_56_189_248_06, rgba(56,189,248,.06)),transparent 55%),${C.bg};
  display:flex;flex-direction:column;overflow-x:hidden}
.osg-app::-webkit-scrollbar{width:0}
.disp{font-family:'Bricolage Grotesque',sans-serif}
.mono{font-family:'JetBrains Mono',monospace}
.topbar{position:sticky;top:0;z-index:50;display:flex;align-items:center;justify-content:space-between;padding:14px 16px;background:var(--k-rgba_8_8_11_78, rgba(8,8,11,.78));backdrop-filter:blur(18px);-webkit-backdrop-filter:blur(18px);border-bottom:1px solid ${C.line}}
.brand{display:flex;flex-direction:column;align-items:center;gap:5px}
.logo-img{width:42px;height:42px;border-radius:12px;object-fit:cover;border:1px solid var(--k-rgba_233_185_73_25, rgba(233,185,73,.25));box-shadow:0 6px 22px -6px var(--k-rgba_233_185_73_45, rgba(233,185,73,.45))}
.brand .name{font-family:'Bricolage Grotesque';font-weight:800;font-size:15px;letter-spacing:-.3px}
.brand .sub{font-size:11px;color:${C.txt3};letter-spacing:1.5px;text-transform:uppercase;margin-top:2px}
.theme-btn{width:42px;height:42px;flex:0 0 42px;border-radius:12px;border:1px solid ${C.line2};background:${C.card};color:${C.gold1};font-size:19px;line-height:1;cursor:pointer;display:flex;align-items:center;justify-content:center}
.top-right{display:flex;align-items:center;gap:8px;height:42px;align-self:flex-start;min-width:0}
.wallet-pill{white-space:nowrap;flex:0 0 auto}
.skel{background:${C.line2};border-radius:8px;animation:skelp 1.2s ease-in-out infinite}
@keyframes skelp{0%,100%{opacity:.45}50%{opacity:1}}
@media(max-width:419px){.top-right{gap:6px}.rk-txt{display:none!important}.rk-chip{padding:0 3px!important}.conn-w{display:none}.theme-btn{width:36px;flex-basis:36px;font-size:17px}.wallet-pill{flex-direction:row!important;align-items:center!important;gap:6px!important;padding:0 9px!important}.wallet-pill .addr{font-size:11px}}
.lang{position:relative}
.lang-btn{display:flex;align-items:center;gap:6px;background:${C.card};border:1px solid ${C.line2};height:42px;padding:0 14px;border-radius:12px;cursor:pointer;font-size:12px;font-weight:600;color:${C.txt};font-family:'Hanken Grotesk'}
.lang-btn svg{width:14px;height:14px;color:var(--k-38bdf8, #38BDF8)}
.lang-menu{position:absolute;top:44px;right:0;background:${C.card2};border:1px solid ${C.line2};border-radius:14px;padding:6px;min-width:150px;z-index:60;box-shadow:0 18px 40px -12px var(--k-rgba_0_0_0_7, rgba(0,0,0,.7))}
.lang-menu button{display:flex;align-items:center;gap:9px;width:100%;background:none;border:none;color:${C.txt2};font-size:13.5px;font-weight:600;padding:10px 11px;border-radius:9px;cursor:pointer;text-align:left;font-family:'Hanken Grotesk'}
.lang-menu button:hover{background:${C.card};color:${C.txt}}
.lang-menu button.sel{color:${C.gold1}}
.net-pill{padding:5px 10px;border-radius:99px;font-size:11px;font-weight:700;cursor:pointer;border:1px solid}
.wallet-pill{display:flex;align-items:center;gap:7px;background:${C.card};border:1px solid ${C.line2};height:42px;padding:0 14px;border-radius:12px;cursor:pointer}
.wallet-pill .dot{width:7px;height:7px;border-radius:50%}
.wallet-pill .addr{font-family:'JetBrains Mono';font-size:11.5px;font-weight:500}
.btn-gold{width:100%;border:none;cursor:pointer;font-family:'Hanken Grotesk';font-weight:700;font-size:15px;color:var(--k-1a1407, #1A1407);background:${C.grad};border-radius:14px;padding:15px;letter-spacing:.2px;transition:.18s;box-shadow:0 10px 30px -10px var(--k-rgba_233_185_73_55, rgba(233,185,73,.55))}
.btn-gold:active{transform:scale(.98)}
.btn-gold:disabled{opacity:.45;cursor:not-allowed;box-shadow:none;filter:none}
.btn-ghost{width:100%;background:transparent;color:${C.gold1};border:1px solid var(--k-rgba_233_185_73_35, rgba(233,185,73,.35));border-radius:14px;padding:14px;font-family:'Hanken Grotesk';font-weight:700;font-size:14px;cursor:pointer}
.btn-ghost:disabled{opacity:.4;cursor:not-allowed}
.btn-danger{width:100%;background:transparent;color:${C.red};border:1px solid var(--k-rgba_242_103_92_4, rgba(242,103,92,.4));border-radius:14px;padding:14px;font-family:'Hanken Grotesk';font-weight:700;font-size:14px;cursor:pointer}
.btn-danger:disabled{opacity:.4;cursor:not-allowed}
.screen{flex:1;padding:8px 16px 110px}
.page{animation:fade .4s ease both}
@keyframes fade{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:none}}
.stag>*{opacity:0;animation:rise .5s cubic-bezier(.2,.7,.3,1) forwards}
.stag>*:nth-child(1){animation-delay:.04s}.stag>*:nth-child(2){animation-delay:.10s}
.stag>*:nth-child(3){animation-delay:.16s}.stag>*:nth-child(4){animation-delay:.22s}
@keyframes rise{from{opacity:0;transform:translateY(16px)}to{opacity:1;transform:none}}
.card{position:relative;background:linear-gradient(165deg,var(--k-16140c, #16140C) 0%,var(--k-121118, #121118) 60%);border:1px solid var(--k-rgba_233_185_73_2, rgba(233,185,73,.2));border-radius:20px;padding:18px 16px 16px;box-shadow:0 8px 34px var(--k-rgba_0_0_0_4, rgba(0,0,0,.4))}
.card::before{content:"";position:absolute;top:0;left:14px;right:14px;height:1px;background:linear-gradient(90deg,transparent,${C.gold2},transparent);pointer-events:none}
.card .card{box-shadow:none;background:var(--k-rgba_255_255_255_02, rgba(255,255,255,.02))}
.card .card::before{display:none}
.seal{position:relative;border-radius:20px;padding:22px 20px 20px;margin-top:14px;overflow:hidden;background:repeating-linear-gradient(45deg,var(--tex) 0 1px,transparent 1px 8px),repeating-linear-gradient(-45deg,var(--tex) 0 1px,transparent 1px 8px),radial-gradient(130% 80% at 50% -10%,var(--bg1) 0%,var(--bg2) 45%,var(--k-0e0c14, #0e0c14) 100%);border:1px solid var(--edge);box-shadow:0 0 0 1px var(--k-rgba_0_0_0_7, rgba(0,0,0,.7)) inset,0 0 60px var(--inglow) inset,0 22px 50px var(--k-rgba_0_0_0_5, rgba(0,0,0,.5));transition:border-color .7s ease,box-shadow .7s ease,background .7s ease;--tex:var(--k-rgba_233_185_73_022, rgba(233,185,73,.022));--bg1:var(--k-1d1812, #1d1812);--bg2:var(--k-14110d, #14110d);--edge:var(--k-rgba_233_185_73_30, rgba(233,185,73,.30));--inglow:var(--k-rgba_233_185_73_04, rgba(233,185,73,.04));--ink:${C.gold1};--ink3:${C.gold3};--gradnow:${C.grad};--frame1:var(--k-rgba_233_185_73_24, rgba(233,185,73,.24));--frame2:var(--k-rgba_233_185_73_10, rgba(233,185,73,.10));--rule:var(--k-rgba_233_185_73_32, rgba(233,185,73,.32));--halo:var(--k-rgba_233_185_73_30, rgba(233,185,73,.30));--halo2:var(--k-rgba_233_185_73_08, rgba(233,185,73,.08))}
.seal.done{--tex:var(--k-rgba_70_208_138_022, rgba(70,208,138,.022));--bg1:var(--k-0f1d16, #0f1d16);--bg2:var(--k-0c1512, #0c1512);--edge:var(--k-rgba_70_208_138_34, rgba(70,208,138,.34));--inglow:var(--k-rgba_70_208_138_05, rgba(70,208,138,.05));--ink:var(--k-8ff0be, #8FF0BE);--ink3:var(--k-2a9e67, #2A9E67);--gradnow:linear-gradient(135deg,var(--k-8ff0be, #8FF0BE) 0%,var(--k-46d08a, #46D08A) 45%,var(--k-2a9e67, #2A9E67) 100%);--frame1:var(--k-rgba_70_208_138_26, rgba(70,208,138,.26));--frame2:var(--k-rgba_70_208_138_11, rgba(70,208,138,.11));--rule:var(--k-rgba_70_208_138_34, rgba(70,208,138,.34));--halo:var(--k-rgba_70_208_138_32, rgba(70,208,138,.32));--halo2:var(--k-rgba_70_208_138_09, rgba(70,208,138,.09))}
.seal .f1{position:absolute;inset:8px;border-radius:13px;border:1px solid var(--frame1);pointer-events:none;transition:border-color .7s ease}
.seal .f2{position:absolute;inset:12px;border-radius:11px;border:1px solid var(--frame2);pointer-events:none;transition:border-color .7s ease}
.seal .cn{position:absolute;color:var(--ink3);font-size:11px;opacity:.7;z-index:2;transition:color .7s ease}
.seal .tl{top:14px;left:16px}.seal .tr{top:14px;right:16px}.seal .bl{bottom:14px;left:16px}.seal .br{bottom:14px;right:16px}
.seal .in{position:relative;z-index:1;text-align:center}
.seal .eb{font-family:'JetBrains Mono';font-size:11px;letter-spacing:3.5px;text-transform:uppercase;color:var(--ink3);font-weight:700;transition:color .7s ease}
.seal .medal{margin:14px auto 0;width:64px;height:64px;position:relative;display:flex;align-items:center;justify-content:center;color:var(--ink);transition:color .7s ease}
.seal .medal::before{content:"";position:absolute;inset:-8px;border-radius:50%;background:radial-gradient(circle,var(--halo) 0%,var(--halo2) 45%,transparent 72%);transition:background .7s ease}
.seal .medal svg{width:34px;height:34px;stroke:currentColor;fill:none;stroke-width:1.5;stroke-linecap:round;stroke-linejoin:round;position:relative;z-index:1}
.seal .tick{stroke-dasharray:26;stroke-dashoffset:26;animation:sealdraw .5s .35s ease forwards}
@keyframes sealdraw{to{stroke-dashoffset:0}}
.seal h3{font-family:'Bricolage Grotesque';font-size:21px;font-weight:800;margin-top:12px;background:var(--gradnow);-webkit-background-clip:text;background-clip:text;-webkit-text-fill-color:transparent}
.seal .rule{display:flex;align-items:center;gap:10px;margin:15px 4px}
.seal .rule .ln{flex:1;height:1px;background:linear-gradient(90deg,transparent,var(--rule),transparent);transition:background .7s ease}
.seal .rule .dot{color:var(--ink3);font-size:11px;transition:color .7s ease}
.seal .k{font-size:11px;letter-spacing:2.5px;text-transform:uppercase;color:${C.txt3};font-weight:700}
.seal .v{font-family:'JetBrains Mono';font-size:11px;color:var(--ink);margin-top:7px;word-break:break-all;line-height:1.6;transition:color .7s ease}
.seal .go{position:relative;overflow:hidden;width:100%;border:none;cursor:pointer;margin-top:16px;font-family:'Hanken Grotesk';font-weight:700;font-size:14.5px;color:var(--k-1a1407, #1A1407);background:${C.grad};border-radius:14px;padding:14px;box-shadow:0 10px 30px -10px var(--k-rgba_233_185_73_55, rgba(233,185,73,.55));transition:.18s}
.seal .go:active{transform:scale(.98)}
.seal .go:disabled{opacity:.6;cursor:progress}
.seal .go.shut{background:${C.line2};color:${C.txt2};box-shadow:none}
.seal .go.shut::after{display:none}
.seal .go::after{content:"";position:absolute;top:-60%;left:-40%;width:38%;height:220%;background:linear-gradient(90deg,transparent,var(--k-rgba_255_255_255_45, rgba(255,255,255,.45)),transparent);transform:rotate(18deg);animation:sealsweep 4.5s ease-in-out infinite}
@keyframes sealsweep{0%,72%{left:-40%}86%,100%{left:130%}}
.seal .badge{margin-top:16px;display:inline-flex;align-items:center;gap:8px;font-family:'JetBrains Mono';font-size:11px;font-weight:700;letter-spacing:.12em;text-transform:uppercase;color:${C.green};padding:10px 16px;border-radius:99px;background:var(--k-rgba_70_208_138_1, rgba(70,208,138,.1));border:1px solid var(--k-rgba_70_208_138_34, rgba(70,208,138,.34))}
.seal .badge i{width:6px;height:6px;border-radius:50%;background:${C.green};box-shadow:0 0 8px ${C.green};animation:osgpulse 2.4s infinite;font-style:normal}
.seal .fine{font-size:11px;color:${C.txt3};margin-top:12px;line-height:1.6}
.seal .burst{position:absolute;inset:0;z-index:3;pointer-events:none;opacity:0}
.seal .burst.on{animation:sealburst 1s ease-out forwards}
@keyframes sealburst{0%{opacity:0;background:radial-gradient(circle at 50% 34%,var(--k-rgba_143_240_190_55, rgba(143,240,190,.55)) 0%,transparent 22%)}22%{opacity:1;background:radial-gradient(circle at 50% 34%,var(--k-rgba_143_240_190_5, rgba(143,240,190,.5)) 0%,transparent 46%)}100%{opacity:0;background:radial-gradient(circle at 50% 34%,var(--k-rgba_143_240_190_0, rgba(143,240,190,0)) 0%,transparent 100%)}}
.seal .ring{position:absolute;left:50%;top:34%;width:70px;height:70px;margin:-35px 0 0 -35px;border-radius:50%;border:2px solid var(--k-rgba_143_240_190_85, rgba(143,240,190,.85));opacity:0;z-index:3;pointer-events:none}
.seal .ring.on{animation:sealring .95s cubic-bezier(.2,.8,.3,1) forwards}
@keyframes sealring{0%{transform:scale(.5);opacity:.95}100%{transform:scale(3.4);opacity:0}}
.page-head{margin:12px 2px 16px}
.page-head h1{font-family:'Bricolage Grotesque';font-size:25px;font-weight:700;letter-spacing:-.6px}
.hero{position:relative;overflow:hidden;background:radial-gradient(140% 120% at 100% 0%,var(--k-rgba_233_185_73_18, rgba(233,185,73,.18)),transparent 55%),linear-gradient(160deg,var(--k-1c1a16, #1C1A16),var(--k-121118, #121118));border:1px solid var(--k-rgba_233_185_73_22, rgba(233,185,73,.22));border-radius:24px;padding:22px}
.hero::after{content:"";position:absolute;right:-40px;top:-40px;width:160px;height:160px;background:${C.grad};filter:blur(60px);opacity:.18;border-radius:50%}
.hero .label{font-size:12px;color:${C.txt2};letter-spacing:.3px;display:flex;align-items:center;gap:7px}
.hero .big{font-family:'JetBrains Mono';font-weight:600;font-size:34px;letter-spacing:-1.2px;margin-top:8px;line-height:1}
.hero .big small{font-family:'Hanken Grotesk';font-size:15px;color:${C.gold2};font-weight:600;margin-left:6px}
.stat-grid{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-top:14px}
.stat{background:${C.card};border:1px solid ${C.line};border-radius:14px;padding:12px 10px;position:relative;overflow:hidden}
.stat .bar{position:absolute;top:0;left:0;right:0;height:2px}
.stat .t{font-size:11px;color:${C.txt3};letter-spacing:.4px;text-transform:uppercase}
.stat .v{font-family:'JetBrains Mono';font-size:14px;font-weight:600;margin-top:8px;letter-spacing:-.2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.stat .s{font-size:11px;color:${C.txt3};margin-top:3px}
.sec{font-size:11px;color:${C.txt3};text-transform:uppercase;letter-spacing:1px;font-weight:700;font-family:'Bricolage Grotesque';margin-bottom:12px}
.mini-grid{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.mini{background:${C.card2};border:1px solid ${C.line};border-radius:12px;padding:10px 12px}
.mini .k{font-size:11px;color:${C.txt3};text-transform:uppercase;letter-spacing:.4px}
.mini .vv{font-family:'JetBrains Mono';font-size:14px;font-weight:600;margin-top:3px;color:${C.txt}}
.mini.good{box-shadow:inset 2px 0 0 var(--k-rgba_70_208_138_55, rgba(70,208,138,.55))}.mini.good .vv{color:${C.green}}
.mini.osg{box-shadow:inset 2px 0 0 var(--k-rgba_247_210_122_55, rgba(247,210,122,.55))}.mini.osg .vv{color:${C.gold1}}
.mini.team{box-shadow:inset 2px 0 0 var(--k-rgba_167_139_250_55, rgba(167,139,250,.55))}.mini.team .vv{color:${C.purple}}
.mini.info{box-shadow:inset 2px 0 0 var(--k-rgba_56_189_248_55, rgba(56,189,248,.55))}.mini.info .vv{color:${C.blue}}
.chip{display:inline-flex;align-items:center;gap:6px;padding:3px 9px;border-radius:999px;font-size:11px;font-weight:700;letter-spacing:.3px}
.chip.good{color:${C.green};background:var(--k-rgba_70_208_138_12, rgba(70,208,138,.12));border:1px solid var(--k-rgba_70_208_138_3, rgba(70,208,138,.3))}
.chip.bad{color:${C.red};background:var(--k-rgba_242_103_92_12, rgba(242,103,92,.12));border:1px solid var(--k-rgba_242_103_92_3, rgba(242,103,92,.3))}
.chip.osg{color:${C.gold1};background:var(--k-rgba_233_185_73_12, rgba(233,185,73,.12));border:1px solid var(--k-rgba_233_185_73_3, rgba(233,185,73,.3))}
.chip.team{color:${C.purple};background:var(--k-rgba_167_139_250_12, rgba(167,139,250,.12));border:1px solid var(--k-rgba_167_139_250_3, rgba(167,139,250,.3))}
.chip.info{color:${C.blue};background:var(--k-rgba_56_189_248_12, rgba(56,189,248,.12));border:1px solid var(--k-rgba_56_189_248_3, rgba(56,189,248,.3))}
.chip.muted{color:${C.txt2};background:var(--k-rgba_255_255_255_04, rgba(255,255,255,.04));border:1px solid ${C.line2}}
.link-row{display:flex;justify-content:space-between;align-items:center;padding:11px 0;border-bottom:1px solid ${C.line};text-decoration:none;color:inherit}
.link-row:last-child{border-bottom:none}
.link-row .ln{font-size:13px;color:${C.txt2}}
.link-row .la{font-family:'JetBrains Mono';font-size:11px;color:${C.txt3}}
.tabs2{display:flex;gap:4px;background:${C.card2};border:1px solid ${C.line};border-radius:13px;padding:4px;margin-bottom:14px}
.tab2{flex:1;padding:11px 4px;border:none;border-radius:9px;cursor:pointer;background:transparent;color:${C.txt3};font-family:'Hanken Grotesk';font-weight:700;font-size:13px;transition:.18s}
.tab2.on{background:var(--k-rgba_233_185_73_12, rgba(233,185,73,.12));color:${C.gold1};border:1px solid var(--k-rgba_233_185_73_35, rgba(233,185,73,.35))}
.field{background:${C.bg2};border:1px solid ${C.line};border-radius:14px;padding:15px 16px}
.field .row{display:flex;justify-content:space-between;align-items:center}
.field label{font-size:11px;color:${C.txt3};text-transform:uppercase;letter-spacing:.4px}
.field .bal{font-size:11px;color:${C.txt3}}
.inp{width:100%;background:none;border:none;outline:none;color:${C.txt};font-family:'JetBrains Mono';font-size:22px;font-weight:600;letter-spacing:-.5px;margin-top:8px}
.inp::placeholder{color:${C.txt3}}
.inp-sm{width:100%;background:${C.bg2};border:1px solid ${C.line};border-radius:12px;color:${C.txt};font-family:'JetBrains Mono';font-size:12px;padding:12px 13px;outline:none;margin-top:8px}
.inp-sm:focus{border-color:var(--k-rgba_233_185_73_5, rgba(233,185,73,.5))}
.inp-sm::placeholder{color:${C.txt3}}
.maxb{background:var(--k-rgba_233_185_73_15, rgba(233,185,73,.15));border:1px solid var(--k-rgba_233_185_73_33, rgba(233,185,73,.33));color:${C.gold1};border-radius:6px;padding:3px 9px;font-size:11px;cursor:pointer;font-weight:700}
.note{display:flex;gap:10px;align-items:flex-start;background:var(--k-rgba_233_185_73_07, rgba(233,185,73,.07));border:1px solid var(--k-rgba_233_185_73_2, rgba(233,185,73,.2));border-radius:13px;padding:13px;font-size:12px;color:${C.txt2};line-height:1.5}
.lvl{display:flex;align-items:center;gap:12px;padding:12px 0;border-bottom:1px solid ${C.line}}
.lvl:last-child{border-bottom:none}
.lvl .n{width:30px;height:30px;border-radius:9px;display:grid;place-items:center;font-family:'JetBrains Mono';font-weight:600;font-size:12px;border:1px solid}
.lvl .ad{flex:1;font-family:'JetBrains Mono';font-size:12.5px}
.ref-link{display:flex;gap:8px;align-items:center;margin-top:8px}
.ref-link .code{flex:1;background:${C.bg2};border:1px dashed var(--k-rgba_233_185_73_4, rgba(233,185,73,.4));border-radius:11px;padding:11px 13px;font-family:'JetBrains Mono';font-size:11px;color:${C.txt2};overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.copy-btn{background:${C.grad};color:var(--k-1a1407, #1A1407);border:none;border-radius:11px;padding:0 16px;height:44px;display:flex;align-items:center;justify-content:center;gap:6px;font-weight:800;font-size:13px;cursor:pointer;white-space:nowrap;flex-shrink:0;box-shadow:0 4px 14px var(--k-rgba_233_185_73_3, rgba(233,185,73,.3))}
.msg-wrap{position:relative;overflow:hidden;border-radius:20px;min-height:430px;background:${C.bg2};border:1px solid var(--k-rgba_233_185_73_18, rgba(233,185,73,.18))} .p2p-book{display:grid;grid-template-columns:1fr 1fr;gap:10px} .p2p-blabel{font-size:11px;letter-spacing:1px;text-transform:uppercase;font-weight:700;margin-bottom:8px} .p2p-blabel.buy{color:${C.green}} .p2p-blabel.sell{color:${C.red}} .p2p-brow{display:flex;justify-content:space-between;padding:6px 2px;font-size:11.5px;position:relative;border-radius:4px} .p2p-brow .p2p-depth{position:absolute;top:0;bottom:0;right:0;opacity:.08;border-radius:4px} .p2p-brow.buy .p2p-depth{background:${C.green}} .p2p-brow.sell .p2p-depth{background:${C.red}} .p2p-brow .price{font-family:'JetBrains Mono';font-weight:600;position:relative} .p2p-brow.buy .price{color:${C.green}} .p2p-brow.sell .price{color:${C.red}} .p2p-brow .amt{font-family:'JetBrains Mono';color:${C.txt2};position:relative} .p2p-bmid{text-align:center;padding:10px 0 6px;border-top:1px solid ${C.line};border-bottom:1px solid ${C.line};margin:8px 0} .p2p-bmid .p{font-family:'JetBrains Mono';font-size:17px;font-weight:700;color:${C.gold1}} .p2p-bmid .s{font-size:11px;color:${C.txt3};letter-spacing:1px;text-transform:uppercase;margin-top:2px} .p2p-sidebtns{display:flex;gap:4px;background:${C.card2};border-radius:10px;padding:3px;margin-bottom:12px} .p2p-sidebtn{flex:1;padding:10px;border:none;border-radius:8px;cursor:pointer;font-weight:700;font-size:13px;background:transparent;color:${C.txt3}} .p2p-sidebtn.buy.on{background:var(--k-rgba_70_208_138_15, rgba(70,208,138,.15));color:${C.green};border:1px solid var(--k-rgba_70_208_138_4, rgba(70,208,138,.4))} .p2p-sidebtn.sell.on{background:var(--k-rgba_242_103_92_15, rgba(242,103,92,.15));color:${C.red};border:1px solid var(--k-rgba_242_103_92_4, rgba(242,103,92,.4))} .p2p-btn-buy{width:100%;border:none;cursor:pointer;font-weight:700;font-size:15px;color:var(--k-08150e, #08150E);background:linear-gradient(135deg,var(--k-5ee0a8, #5EE0A8),${C.green});border-radius:14px;padding:15px;margin-top:6px} .p2p-btn-sell{width:100%;border:none;cursor:pointer;font-weight:700;font-size:15px;color:var(--k-2a0906, #2A0906);background:linear-gradient(135deg,var(--k-ff8f86, #FF8F86),${C.red});border-radius:14px;padding:15px;margin-top:6px}
.msg-grid{position:absolute;inset:0;background-image:linear-gradient(var(--k-rgba_233_185_73_05, rgba(233,185,73,.05)) 1px,transparent 1px),linear-gradient(90deg,var(--k-rgba_233_185_73_05, rgba(233,185,73,.05)) 1px,transparent 1px);background-size:40px 40px;animation:gm 20s linear infinite}
@keyframes gm{to{background-position:40px 40px}}
.cs-badge{display:inline-flex;align-items:center;gap:6px;background:linear-gradient(135deg,var(--k-rgba_233_185_73_2, rgba(233,185,73,.2)),var(--k-rgba_233_185_73_05, rgba(233,185,73,.05)));border:1px solid var(--k-rgba_233_185_73_4, rgba(233,185,73,.4));border-radius:99px;padding:6px 15px;font-size:11px;font-weight:700;color:${C.gold1};letter-spacing:1.4px}
.feat{display:inline-flex;align-items:center;gap:5px;background:var(--k-rgba_233_185_73_06, rgba(233,185,73,.06));border:1px solid var(--k-rgba_233_185_73_18, rgba(233,185,73,.18));border-radius:99px;padding:6px 12px;font-size:11.5px;color:${C.txt2};font-weight:600}
.cd{background:${C.card2};border:1px solid var(--k-rgba_233_185_73_2, rgba(233,185,73,.2));border-radius:12px;padding:12px 6px;text-align:center}
.cd .cv{font-family:'JetBrains Mono';font-size:24px;font-weight:600;color:${C.gold1}}
.cd .cl{font-size:11px;color:${C.txt3};margin-top:4px;text-transform:uppercase;letter-spacing:1px}
.nav{position:fixed;bottom:0;left:50%;transform:translateX(-50%);width:100%;max-width:460px;z-index:50;display:flex;justify-content:space-around;align-items:center;padding:10px 8px calc(10px + env(safe-area-inset-bottom));background:var(--k-rgba_10_10_14_85, rgba(10,10,14,.85));backdrop-filter:blur(22px);-webkit-backdrop-filter:blur(22px);border-top:1px solid ${C.line}}
.nav button{background:none;border:none;cursor:pointer;color:${C.txt3};display:flex;flex-direction:column;align-items:center;gap:5px;font-family:'Hanken Grotesk';font-size:11px;font-weight:600;padding:5px 9px;border-radius:12px}
.nav button svg{width:21px;height:21px}
.nav button.on{color:${C.gold1}}
.nav button.on svg{filter:drop-shadow(0 2px 8px var(--k-rgba_233_185_73_5, rgba(233,185,73,.5)))}
.toast{position:fixed;bottom:88px;left:50%;transform:translateX(-50%);background:${C.card2};border:1px solid var(--k-rgba_233_185_73_4, rgba(233,185,73,.4));border-radius:13px;padding:13px 22px;font-size:13.5px;color:${C.gold1};z-index:9999;font-weight:600;max-width:90%;text-align:center;box-shadow:0 12px 36px var(--k-rgba_0_0_0_6, rgba(0,0,0,.6));animation:tIn .3s ease;cursor:pointer;padding-right:34px}
main.screen button{min-height:40px}
.cert-links a{min-height:40px;display:inline-flex;align-items:center;justify-content:center}
.page a.touch{display:inline-flex;align-items:center;min-height:40px;padding:0 4px}
.toast-x{position:absolute;top:6px;right:10px;font-size:18px;line-height:1;color:${C.txt3};font-weight:400}
@keyframes tIn{from{transform:translate(-50%,16px);opacity:0}to{transform:translate(-50%,0);opacity:1}}
.spin{display:inline-block;width:15px;height:15px;border:2px solid var(--k-rgba_0_0_0_25, rgba(0,0,0,.25));border-top-color:var(--k-1a1407, #1A1407);border-radius:50%;animation:sp .7s linear infinite;vertical-align:middle}
@keyframes sp{to{transform:rotate(360deg)}}
.capmeter{position:relative;height:30px;background:var(--k-0e0e14, #0E0E14);border:1px solid var(--k-rgba_255_255_255_07, rgba(255,255,255,.07));border-radius:9px;overflow:hidden}
.capfill{position:absolute;top:0;bottom:0;left:0;width:0;background:linear-gradient(135deg,var(--k-f7d27a, #F7D27A) 0%,var(--k-e9b949, #E9B949) 45%,var(--k-c4912e, #C4912E) 100%);transition:width .9s cubic-bezier(.22,1,.36,1)}
.capfill.past{background:linear-gradient(90deg,var(--k-c4912e, #C4912E),var(--k-e9b949, #E9B949) 40%,var(--k-46d08a, #46D08A) 100%)}
.capnotch{position:absolute;top:-1px;bottom:-1px;left:50%;width:2px;background:var(--k-08080b, #08080B);box-shadow:0 0 0 1px var(--k-rgba_244_244_245_28, rgba(244,244,245,.28))}
`;

// ── icons ────────────────────────────────────────────────
const Ico = {
  home: (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
      <path d="M9 22V12h6v10" />
    </svg>
  ),
  stake: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <rect x="3" y="11" width="18" height="11" rx="2" />
      <path d="M7 11V7a5 5 0 0 1 10 0v4" />
    </svg>
  ),
  ref: (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
    >
      <path d="M16 7a4 4 0 1 0-8 0" />
      <circle cx="12" cy="7" r="4" />
      <path d="M5.3 20a8 8 0 0 1 13.4 0" />
    </svg>
  ),
  swap: (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="m16 3 4 4-4 4" />
      <path d="M20 7H4" />
      <path d="m8 21-4-4 4-4" />
      <path d="M4 17h16" />
    </svg>
  ),
  chat: (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8z" />
    </svg>
  ),
  scan: (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <circle cx="11" cy="11" r="7" />
      <path d="m21 21-4.35-4.35" />
    </svg>
  ),
    pick: (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path
        d="M9.2 5.5C14.4 6.1 18.3 10.1 18.9 15.8L16.4 14.6C15.6 10.5 13.2 8.1 9.9 7.7Z"
        fill="currentColor"
        stroke="none"
      />
      <path d="M4.5 20 14.6 9.9" />
    </svg>
  ),
  mining: (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M7 5h10l3.5 5-8.5 10.5L3.5 10z" />
      <path d="M3.5 10h17" strokeOpacity="0.55" />
      <path d="M10 10l2 10.5 2-10.5" strokeOpacity="0.55" />
      <path
        d="M20.5 2.2c.25 1.1.6 1.45 1.7 1.7-1.1.25-1.45.6-1.7 1.7-.25-1.1-.6-1.45-1.7-1.7 1.1-.25 1.45-.6 1.7-1.7z"
        fill="currentColor"
        stroke="none"
      />
    </svg>
  ),
};

// ── reusable Stat ────────────────────────────────────────
function Stat({ label, value, sub, accent }) {
  return (
    <div className="stat">
      <div
        className="bar"
        style={{ background: `linear-gradient(90deg,${accent},transparent)` }}
      />
      <div className="t">{label}</div>
      <div className="v" style={{ color: isZeroish(value) ? C.txt2 : accent }}>
        {value}
      </div>
      {sub && <div className="s">{sub}</div>}
    </div>
  );
}

// ══════════════ PAGES ══════════════
/* ======================================================================
 *  EmissionHero
 *
 *  Everything on screen here is read from the chain and nothing is
 *  hardcoded, because the two obvious shortcuts are both wrong:
 *
 *  - The 5,881 figure is getDailyBase(), which is BASE_DAILY >> halving.
 *    Write 5,881 into the page and it becomes a lie at the first halving.
 *
 *  - The lifetime total is NOT RewardPool.totalAllocated. RewardPool has
 *    been deployed twice and v2's counters start from 6 June 2026, so it
 *    is 23,885.82 OSG short. RewardStorage was never replaced and both
 *    pools were authorised against it, so getStats() there is the whole
 *    history. Its pendingTotal is also the honest headline nobody has
 *    been shown: reward that has been earned and never collected.
 *
 *  The block counter is read once and then advanced locally at Polygon's
 *  two-second cadence, resyncing every sixty seconds. Asking the RPC
 *  every two seconds would be forty thousand calls a day for a decoration.
 *
 *  The rain stops whenever it is not on screen. Home is the most-opened
 *  page in the app and this runs on phones.
 * ====================================================================== */
// Can a RewardPool.claim() mint right now? The OSG token allows 500 OSG
// a clock hour (UTC) and 9,000 OSG a UTC day for everyone together, and the
// pool mints one chunk (up to claimChunk, 500 OSG) per claim, all or nothing.
// So the whole chunk must fit in what is left of the hour and the day.
// extraWei: reward that the claim's earlier steps will add before the mint.
// Reads go through our own nodes first, the wallet's node only as a backup.
async function mintPreflight(runner, who, extraWei) {
  async function read(r) {
    const tk = new Contract(ADDRESSES.token, TOKEN_ABI, r);
    const pl = new Contract(ADDRESSES.pool, POOL_ABI, r);
    return Promise.all([
      pl.getUserReward(who),
      tk.mintedThisHour(),
      tk.hourStart(),
      tk.dailyMinted(),
      tk.mintDay(),
      tk.HARD_HOURLY_CAP(),
      tk.HARD_DAILY_CAP(),
      pl.claimChunk().catch(function () {
        return 500n * 10n ** 18n;
      }),
    ]);
  }
  try {
    let v;
    try {
      v = await read(new FallbackProvider());
    } catch (e) {
      v = await read(runner);
    }
    const [owed0, mh, hs, dm, md, hCap, dCap, chunkMax] = v;
    const owed = owed0 + (extraWei && extraWei > 0n ? extraWei : 0n);
    const now = Math.floor(Date.now() / 1000);
    const freshHour = now >= Number(hs) + 3600;
    const freshDay = Math.floor(now / 86400) > Number(md);
    const usedHour = freshHour ? 0n : mh;
    const usedDay = freshDay ? 0n : dm;
    const hourLeft = hCap > usedHour ? hCap - usedHour : 0n;
    const dayLeft = dCap > usedDay ? dCap - usedDay : 0n;
    const chunk = owed > chunkMax ? chunkMax : owed;
    const fitsDay = chunk <= dayLeft;
    const fits = owed > 0n && chunk <= hourLeft && fitsDay;
    // A minute after the reset, so the block clock has passed it too.
    const hourResetAt = ((Math.floor(now / 3600) + 1) * 3600 + 60) * 1000;
    const dayResetAt = ((Math.floor(now / 86400) + 1) * 86400 + 60) * 1000;
    return {
      ok: true,
      owed: Number(owed) / 1e18,
      chunk: Number(chunk) / 1e18,
      hourLeft: Number(hourLeft) / 1e18,
      dayLeft: Number(dayLeft) / 1e18,
      fits: fits,
      fitsDay: fitsDay,
      hourResetAt: hourResetAt,
      dayResetAt: dayResetAt,
      mintable: fits ? Number(chunk) / 1e18 : 0,
      waitMin: Math.max(1, Math.ceil(((fitsDay ? hourResetAt : dayResetAt) - Date.now()) / 60000)),
    };
  } catch (e) {
    return { ok: false };
  }
}

// The lens wallet card. On Referral v6, "paid" and "bonusPaidTotal" have
// no public getter, so they are read straight from v6 storage (slots from
// the compiler's storage layout) and put back into a plain copy.
async function walletCardOf(lens, wallet) {
  const c = await lens.walletCard(wallet);
  if (!REF_V6) return c;
  const o = c.toObject();
  try {
    const r = lens.runner;
    const p = (r && r.provider) || r;
    const at = function (slot) {
      return p.getStorage(ADDRESSES.referralV6, keccak256(AbiCoder.defaultAbiCoder().encode(["address", "uint256"], [wallet, slot])));
    };
    const [pd, bp] = await Promise.all([at(REFERRAL_V6_SLOTS.paid), at(REFERRAL_V6_SLOTS.bonusPaidTotal)]);
    o.paid = BigInt(pd);
    o.bonusPaidTotal = BigInt(bp);
  } catch (e) {}
  return o;
}
// How many commission levels the live referral contract has.
function refLevels() {
  return REF_V6 ? 50 : 15;
}

// Retry a read a few times: one slow or failed RPC answer must not hide a pass.
async function passRetry(fn) {
  let last;
  for (let i = 0; i < 3; i++) {
    try { return await fn(); } catch (e) { last = e; await new Promise(function (r) { setTimeout(r, 500 * (i + 1)); }); }
  }
  throw last;
}
const PASS_CACHE = "osgpass:qualified:";
// Event pass. Rules live in /event-pass.json, so windows and amounts can
// change without touching this file. Three kinds of step, any one is enough:
//   "self"    -- the wallet's OWN new stake inside the window (minSelf)
//   "team"    -- new stake by the wallet's directs inside the window (minNew)
//   "directs" -- at least minDirects directs who themselves met one of the
//                "of" steps ("self" or "team")
// A step may name "sources": ["term"], ["lp"] or both (default both). "lp"
// means LP Mining 365 plus the LP 180 / 540 tiers. Open positions only.
// LP counts the OSG side only: a position's osgValue values BOTH sides of
// the pair in OSG (lpWeight = 2 x OSG reserve / LP supply), so the OSG the
// member put in is osgValue / 2.
// Returns the best step plus every step in .steps; { error: true } if the
// rules file could not be read. Never throws.
async function eventPassCheck(runner, who) {
  try {
    const res = await passRetry(function () { return fetch("/event-pass.json?t=" + Date.now()); });
    const cfg = await res.json();
    const lens = new Contract(ADDRESSES.referralLens, REFERRAL_LENS_ABI, runner);
    const term = new Contract(ADDRESSES.termStaking, TERM_STAKING_ABI, runner);
    const lp = new Contract(ADDRESSES.lpMining, LP_MINING_ABI, runner);
    const tiers = new Contract(ADDRESSES.lpTiers, LP_TIERS_ABI, runner);
    const ONE = 10n ** 18n;
    const cache = {};
    const dcache = {};
    async function openPos(w) {
      const k = String(w).toLowerCase();
      if (cache[k]) return cache[k];
      const out = [];
      for (const p of await passRetry(function () { return term.getPositions(w); })) {
        if (!p.closed) out.push({ t: Number(p.startTime), a: p.amount, src: "term" });
      }
      const n = Number(await passRetry(function () { return lp.positionCount(w); }));
      for (let i = 0; i < n; i++) {
        const p = await passRetry(function () { return lp.positions(w, i); });
        if (!p.closed) out.push({ t: Number(p.startTime), a: p.osgValue, src: "lp" });
      }
      // LP 180 / 540 day locks. A failed read counts as none, never blocks.
      try {
        const tn = Number(await passRetry(function () { return tiers.positionCount(w); }));
        for (let i = 0; i < tn; i++) {
          const p = await passRetry(function () { return tiers.positions(w, i); });
          if (!p.closed) out.push({ t: Number(p.startTime), a: p.osgValue, src: "lp" });
        }
      } catch (e) {}
      cache[k] = out;
      return out;
    }
    async function directsOf(w) {
      const k = String(w).toLowerCase();
      if (!dcache[k]) dcache[k] = await passRetry(function () { return lens.directsView(w); });
      return dcache[k];
    }
    function srcOf(b) { return b.sources && b.sources.length ? b.sources : ["term", "lp"]; }
    // LP counts the OSG side (osgValue / 2) unless the batch sets lpFull
    // (the Goa batches were measured on the full osgValue).
    function sumIn(list, s, e, b) {
      const src = srcOf(b);
      let t = 0n;
      for (const x of list) if (x.t >= s && x.t < e && src.indexOf(x.src) >= 0) t += x.src === "lp" && !b.lpFull ? x.a / 2n : x.a;
      return t;
    }
    function win(b) {
      return [Math.floor(Date.parse(b.start) / 1000), Math.floor(Date.parse(b.end) / 1000)];
    }
    // New stake by w's directs in batch b's window.
    async function teamNew(w, b, stopAt) {
      const [s, e] = win(b);
      let t = 0n;
      for (const d of await directsOf(w)) {
        t += sumIn(await openPos(d.wallet), s, e, b);
        if (stopAt && t >= stopAt) break;
      }
      return t;
    }
    // Did wallet w meet batch r ("self" or "team") on its own?
    async function meets(w, r) {
      if (r.type === "self") {
        const [s, e] = win(r);
        return sumIn(await openPos(w), s, e, r) >= parseUnits(String(r.minSelf), 18);
      }
      const need = parseUnits(String(r.minNew), 18);
      return (await teamNew(w, r, need)) >= need;
    }
    const now = Math.floor(Date.now() / 1000);
    // validUntil: a batch that is switched on only until that moment.
    const open = (cfg.batches || []).filter(function (b) {
      return b.open && (!b.validUntil || now < Math.floor(Date.parse(b.validUntil) / 1000));
    });
    const steps = [];
    // Cheapest steps first ("self", then "team", then "directs"), so a member
    // who already qualifies never waits on (or fails on) the longest walk.
    const rank = { self: 0, team: 1, directs: 2 };
    const ordered = open.slice().sort(function (a, b) { return (rank[a.type || "team"] || 1) - (rank[b.type || "team"] || 1); });
    for (const b of ordered) {
      const [s, e] = win(b);
      const kind = b.type || "team";
      let total = 0n;
      let need = kind === "directs" ? BigInt(b.minDirects || 3) * ONE : parseUnits(String(kind === "self" ? b.minSelf : b.minNew), 18);
      let failed = false;
      let skipped = false;
      try {
        if (kind !== "self" && steps.some(function (x) { return x.qualified; })) {
          skipped = true;
        } else if (now < s) {
          // Not started yet: nothing can count, so do not spend reads on it.
        } else if (kind === "self") {
          total = sumIn(await openPos(who), s, e, b);
        } else if (kind === "directs") {
          const refs = open.filter(function (x) { return (b.of || []).indexOf(x.id) >= 0 && x.type !== "directs"; });
          let count = 0n;
          for (const d of await directsOf(who)) {
            for (const r of refs) {
              if (await meets(d.wallet, r)) { count += 1n; break; }
            }
            if (count * ONE >= need) break;
          }
          total = count * ONE;
        } else {
          total = await teamNew(who, b);
        }
      } catch (stepErr) {
        failed = true;
      }
      steps.push({
        batch: b.id,
        hidden: !!b.hidden,
        kind: kind,
        lpOnly: srcOf(b).length === 1 && srcOf(b)[0] === "lp",
        label: b.label || "",
        total: total,
        need: need,
        left: total >= need ? 0n : need - total,
        qualified: !failed && !skipped && total >= need,
        failed: failed,
        skipped: skipped,
        started: now >= s,
        closed: now >= e,
        startsAt: s,
        endsAt: e,
      });
    }
    if (!steps.length) return null;
    const order = open.map(function (b) { return b.id; });
    steps.sort(function (a, b) { return order.indexOf(a.batch) - order.indexOf(b.batch); });
    // Remember a qualified batch on this device. If the network fails later,
    // the pass still opens; the gate scanner checks the chain again anyway.
    const key = PASS_CACHE + String(who).toLowerCase();
    const hit = steps.find(function (x) { return x.qualified; });
    try {
      if (hit) localStorage.setItem(key, hit.batch);
      else if (steps.some(function (x) { return x.failed; })) {
        const cached = localStorage.getItem(key);
        const st = cached && steps.find(function (x) { return x.batch === cached; });
        if (st) { st.qualified = true; st.cached = true; st.failed = false; }
      }
    } catch (e) {}
    const best =
      steps.find(function (x) { return x.qualified; }) ||
      steps.find(function (x) { return x.started && !x.closed; }) ||
      steps.find(function (x) { return !x.started; }) ||
      steps[steps.length - 1];
    // "next" switches the title and note at a set moment (e.g. a new pass month).
    const nx = cfg.next && cfg.next.from && now >= Math.floor(Date.parse(cfg.next.from) / 1000) ? cfg.next : null;
    return Object.assign({}, best, { steps: steps, title: (nx && nx.title) || cfg.title || "Event pass", nextTitle: !nx && cfg.next ? cfg.next.title || "" : "", image: (nx && nx.image) || cfg.image || "", nextImage: !nx && cfg.next ? cfg.next.image || "" : "", note: (nx && nx.note) || cfg.note || "", failed: steps.some(function (x) { return x.failed; }) });
  } catch (err) {
    return { error: true };
  }
}

// If one tab's code fails while drawing, show a calm card in its place
// instead of a blank screen. The header and bottom bar keep working, so
// the member can switch tabs; switching resets the card.
class TabGuard extends Component {
  constructor(props) {
    super(props);
    this.state = { failed: false };
  }
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(err, info) {
    try {
      console.error("[OSG] page error", err, info && info.componentStack);
    } catch (e) {}
  }
  componentDidUpdate(prev) {
    if (prev.tabKey !== this.props.tabKey && this.state.failed) this.setState({ failed: false });
  }
  render() {
    if (!this.state.failed) return this.props.children;
    const btn = { minHeight: 44, padding: "0 18px", borderRadius: 14, fontWeight: 800, fontSize: 14, cursor: "pointer", fontFamily: "inherit" };
    return (
      <div className="card" role="alert" style={{ marginTop: 20, textAlign: "center", padding: "26px 18px" }}>
        <div style={{ fontSize: 30 }}>⚠️</div>
        <div style={{ fontSize: 17, fontWeight: 800, color: C.txt, marginTop: 8 }}>This page could not open</div>
        <div style={{ fontSize: 13, color: C.txt2, marginTop: 8, lineHeight: 1.55 }}>
          Your funds are safe: nothing was sent from your wallet. Reload the app, or go back to Home.
        </div>
        <div style={{ display: "flex", gap: 10, justifyContent: "center", marginTop: 16, flexWrap: "wrap" }}>
          <button type="button" className="btn-gold" style={btn} onClick={() => location.reload()}>
            Reload
          </button>
          <button type="button" className="btn-ghost" style={btn} onClick={() => this.props.onHome && this.props.onHome()}>
            Go to Home
          </button>
        </div>
      </div>
    );
  }
}

// One plain sentence for a transaction that did not go through. Every
// write is simulated first, so in most cases nothing was sent and no gas
// was spent; the sentence says what the wallet or the contract answered.
function txErr(e, fallback) {
  var code = e && (e.code || (e.info && e.info.error && e.info.error.code));
  var m = String((e && (e.shortMessage || e.reason || e.message)) || "");
  var low = m.toLowerCase();
  if (code === 4001 || code === "ACTION_REJECTED" || low.indexOf("user rejected") !== -1 || low.indexOf("user denied") !== -1)
    return "Cancelled in your wallet. Nothing was sent.";
  if (code === "INSUFFICIENT_FUNDS" || low.indexOf("insufficient funds") !== -1)
    return "Not enough POL in your wallet for this and its gas fee.";
  var why = (e && (e.reason || (e.revert && e.revert.name))) || "";
  // A receipt means it did go out and failed on-chain (gas was spent).
  if (e && e.receipt) return "Sent, but it failed on-chain" + (why ? ": " + (REVERT_TEXT[why] || why) : "") + ". Check it on Polygonscan.";
  if (isRpcTrouble(e))
    return "Your wallet's network connection (RPC) did not answer. Refresh in a minute to see whether it went through before trying again. " + RPC_HELP;
  if (why) return "Not sent. " + (REVERT_TEXT[why] || "The contract says: " + why);
  if (low.indexOf("missing revert data") !== -1 || low.indexOf("execution reverted") !== -1)
    return (fallback || "Not sent") + ". The contract refused it without giving a reason.";
  return m || fallback || "Not sent";
}

// Contract error names (Referral v6, Spot v6, OpenZeppelin) in plain words.
var REVERT_TEXT = {
  AlreadyRegistered: "This wallet is already on a team, so it cannot join another one.",
  CannotReferSelf: "Your own wallet cannot be your sponsor.",
  UplineInLegacy: "This wallet already has an upline from the earlier referral programme.",
  ReferrerStakeTooLow: "This sponsor's stake is below the minimum, so they cannot add members yet. Ask them to stake first.",
  WouldLoop: "This sponsor is already in your own team, so they cannot be your upline.",
  ZeroAddress: "The address is missing or not valid.",
  NoBudget: "Today's referral budget is used up. What you are owed stays safe.",
  PartPaused: "This part is paused right now.",
  Frozen: "Rewards are on hold right now.",
  EnforcedPause: "This contract is paused right now.",
  RankHoldNotMet: "Your rank must be held for 24 hours before its bonus starts.",
  RankNoLongerMet: "Your directs no longer meet this rank. Update your rank first.",
  NoRank: "You do not have a rank yet.",
  NothingAccrued: "Nothing new has built up yet.",
  NothingOwed: "There is nothing to collect yet.",
  NotYourDirect: "One of these wallets is not your direct.",
  TooMany: "Too many wallets in one go.",
  SpotOff: "The spot bonus is switched off right now.",
  NotEligible: "These stakes do not pay a spot bonus to this wallet.",
  AfterRank: "You have reached Rank 2, so these stakes no longer pay a spot bonus.",
  BeforeStart: "These stakes were made before the spot bonus started.",
  RankNotActive: "A rank in this proof has run out. It must be renewed first.",
  StakeTooLow: "A wallet in this proof no longer holds the R1 stake.",
  StarNotActive: "A leg's Star is no longer active.",
  NotInYourTeam: "One of these wallets is not in your team.",
  TooDeep: "One of these wallets is more than 50 levels below you.",
  SameLeg: "Two of these wallets are in the same leg.",
  ExpiresTooSoon: "A rank or Star in this proof runs out within a day. Renew it first.",
  NotPermitted: "The Star bonus is not open for collecting yet. What you have earned stays safe.",
};

var RPC_HELP = "If this keeps happening, set the Polygon RPC in your wallet to https://polygon-bor-rpc.publicnode.com";

// The wallet's own node failed (no answer, rate limit, bad reply) - this is
// not an answer from the contract.
function isRpcTrouble(e) {
  if (!e) return false;
  if (e.reason || (e.revert && e.revert.name)) return false;
  if (typeof e.data === "string" && e.data.length > 2) return false;
  var code = e.code || (e.info && e.info.error && e.info.error.code);
  if (code === "NETWORK_ERROR" || code === "TIMEOUT" || code === "SERVER_ERROR") return true;
  var m = (
    String(e.shortMessage || e.message || "") +
    " " +
    String((e.info && e.info.error && e.info.error.message) || "") +
    " " +
    String((e.error && e.error.message) || "")
  ).toLowerCase();
  return /could not coalesce|failed to fetch|internal json-rpc error|header not found|rate limit|too many requests|\b429\b|\b502\b|\b503\b|timed? ?out|network error|econnreset|request failed|missing response|bad response|could not detect network/.test(m);
}

function isRejected(e) {
  var code = e && (e.code || (e.info && e.info.error && e.info.error.code));
  var low = String((e && (e.shortMessage || e.message)) || "").toLowerCase();
  return code === 4001 || code === "ACTION_REJECTED" || low.indexOf("user rejected") !== -1 || low.indexOf("user denied") !== -1;
}

// "16:30 (in 42 min)" in the phone's own time.
function whenText(ms) {
  var d = new Date(ms);
  var hm = String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0");
  var mins = Math.max(1, Math.ceil((ms - Date.now()) / 60000));
  var h = Math.floor(mins / 60);
  var m = mins % 60;
  return hm + " (in " + (h ? h + " h" + (m ? " " + m + " min" : "") : m + " min") + ")";
}

// The sentence for a claim that cannot mint now, from mintPreflight().
function capMsg(pf, lead) {
  if (lead) return lead + capMsg(pf).replace(/^⏳ /, "");
  if (!pf || !pf.ok) return "⏳ Could not mint just now. Your reward stays safe on-chain. Try again in a few minutes.";
  if (!(pf.owed > 0)) return "ℹ️ Nothing to mint right now.";
  var safe = " Your " + fmt(pf.owed, 2) + " OSG stays safe on-chain.";
  if (!pf.fitsDay)
    return "⏳ Today's 9,000 OSG mint limit (shared by everyone) is used up." + safe + " Try again after " + whenText(pf.dayResetAt) + ".";
  if (!(pf.hourLeft > 0))
    return "⏳ This hour's 500 OSG mint limit (shared by everyone) is used up." + safe + " Try again after " + whenText(pf.hourResetAt) + ".";
  return (
    "⏳ Only " + fmt(pf.hourLeft, 2) + " OSG of this hour's 500 OSG mint limit is left, and this claim mints " + fmt(pf.chunk, 2) + " OSG." +
    safe + " Try again after " + whenText(pf.hourResetAt) + "."
  );
}

// A sponsor can add members only with at least minReferrerStake staked.
// Read both live, so a new member is told before the wallet opens.
async function sponsorCanAdd(sponsor, showToast) {
  try {
    const r = new Contract(ADDRESSES.referralV42, REFERRAL_V42_ABI, new FallbackProvider());
    const [min, have] = await Promise.all([r.minReferrerStake(), r.stakeOf(sponsor)]);
    if (have < min) {
      showToast(
        "❌ Not sent. This sponsor needs at least " + fmt(Number(min) / 1e18, 0) +
          " OSG staked before they can add members. Ask them to stake first.",
      );
      return false;
    }
  } catch (e) {
    /* could not read: the simulated call below still guards */
  }
  return true;
}

// When the RewardPool's daily budgets (staking, mining, referral) start
// again: its day counts from its own start time, not from midnight.
async function poolDayResetText() {
  try {
    const pl = new Contract(ADDRESSES.pool, ["function startTime() view returns (uint256)"], new FallbackProvider());
    const st = Number(await pl.startTime());
    const now = Math.floor(Date.now() / 1000);
    return whenText((st + (Math.floor((now - st) / 86400) + 1) * 86400 + 60) * 1000);
  } catch (e) {
    return "";
  }
}

// RewardPool.claim() did not go through: say why, with the wait time when
// it was the mint limit.
async function mintFailText(runner, who, e) {
  if (isRejected(e)) return "Cancelled in your wallet. Nothing was sent.";
  var pf = await mintPreflight(runner, who);
  if (pf.ok && !(pf.owed > 0)) return "ℹ️ Moved to your secured rewards. Nothing to mint right now.";
  if (pf.ok && !pf.fits) return capMsg(pf);
  var m = String((e && (e.reason || e.shortMessage || e.message)) || "");
  if (/mint failed|hourly hard cap|daily hard cap|reward restored/i.test(m))
    return "⏳ The mint limit filled up at the same moment. Your reward stays safe on-chain. Try again in a minute.";
  return "❌ " + txErr(e, "Could not mint");
}

// A write that failed while asking the wallet's node. When the reason is
// unclear, ask our own nodes the same question from the same wallet: if
// they say it would work, the wallet's node is at fault, not the contract.
// stage: { addr, abi, fn, args, sent } for the step that was running.
async function txFailText(e, fallback, stage, from) {
  if (isRejected(e)) return "Cancelled in your wallet. Nothing was sent.";
  if (stage && stage.sent && !(e && e.receipt) && isRpcTrouble(e))
    return "It was sent, but your wallet's network did not confirm it. Check Polygonscan or refresh in a minute before trying again.";
  var plain = txErr(e, fallback);
  var unclear = isRpcTrouble(e) || /refused it without giving a reason/.test(plain);
  if (!stage || stage.sent || !unclear || !from) return plain;
  try {
    var c = new Contract(stage.addr, stage.abi, new FallbackProvider());
    await c.getFunction(stage.fn).staticCall(...(stage.args || []), { from: from });
    return "Nothing was sent. Your wallet's network connection (RPC) gave a wrong answer; the OSG network check says this would work. Try again in a minute. " + RPC_HELP;
  } catch (e2) {
    if (isRpcTrouble(e2)) return "Nothing was sent. The Polygon network is not answering right now. Check your internet and try again in a minute.";
    var why = e2 && (e2.reason || (e2.revert && e2.revert.name));
    if (why) return "Not sent. " + (REVERT_TEXT[why] || "The contract says: " + why);
    return plain;
  }
}

// Ask the contract first (free, nothing sent), then send and wait. `stage`
// is filled in as it goes, so txFailText can tell a refusal from a node
// problem and a sent step from an unsent one.
async function sendChecked(c, fn, args, stage, extra) {
  const f = c.getFunction(fn);
  const a = args || [];
  const tail = extra ? [extra] : [];
  if (stage) {
    stage.addr = await c.getAddress();
    stage.abi = c.interface;
    stage.fn = fn;
    stage.args = a;
    stage.sent = false;
  }
  await f.staticCall(...a, ...tail);
  const gas = await f.estimateGas(...a, ...tail);
  const tx = await f(...a, Object.assign({}, extra || {}, { gasLimit: gas + 900000n }));
  if (stage) stage.sent = true;
  return await tx.wait();
}

// Last PUBLIC chain figures (rates, pool totals, prices), kept in this
// browser for a day so a page opens with them already in place and then
// refreshes, instead of being built up piece by piece. Never used for a
// wallet's own balances, and never for a transaction: every write still
// takes its numbers from a fresh chain read. A kept object carries
// _old: true until the first fresh read replaces it.
function useKept(key, initial, drop) {
  const state = useState(function () {
    try {
      var raw = localStorage.getItem("osg:k1:" + key);
      if (raw) {
        var o = JSON.parse(raw);
        if (o && Date.now() - o.t < 86400000 && o.v != null) {
          return typeof o.v === "object" && !Array.isArray(o.v) ? Object.assign({}, o.v, { _old: true }) : o.v;
        }
      }
    } catch (e) {}
    return initial;
  });
  const v = state[0];
  const first = useRef(true);
  useEffect(
    function () {
      // Skip the value the page started with; only a fresh read is kept.
      if (first.current) {
        first.current = false;
        return;
      }
      if (v == null || (typeof v === "object" && v._old)) return;
      try {
        localStorage.setItem(
          "osg:k1:" + key,
          JSON.stringify({ t: Date.now(), v: v }, function (k, x) {
            if (drop && drop.indexOf(k) !== -1) return undefined;
            return typeof x === "bigint" ? x.toString() : x;
          }),
        );
      } catch (e) {}
    },
    [v],
  );
  return state;
}

// Public figures on Home are read through the app's own nodes (/api/rpc
// first, then public ones), never through the wallet's node: a slow or
// broken wallet node must not hide or freeze them.
function EmissionHero() {
  const EMISSION_SUPPLY = 22540000;

  const [s, setS] = useKept("emit", {
    ready: false,
    rewarded: 0,
    claimed: 0,
    pending: 0,
    dailyBase: 0,
    halving: 0,
  });
  const [blk, setBlk] = useState(0);
  // The big figure only moves when somebody claims, so it can sit still for
  // hours. Rather than fake a ticker, flash it at the moment it does change.
  const [hit, setHit] = useState(false);
  const prevRef = useRef(0);

  const wrapRef = useRef(null);
  const canvasRef = useRef(null);
  const seenRef = useRef(true);

  /* ---- chain reads ---- */
  useEffect(() => {
    let dead = false;
    async function load() {
      try {
        const p = new FallbackProvider();
        const store = new Contract(
          ADDRESSES.rewardStorage,
          STORAGE_ABI,
          p,
        );
        const pool = new Contract(ADDRESSES.pool, POOL_ABI, p);
        const [st, base, halv, bn] = await Promise.all([
          store.getStats(),
          pool.getDailyBase(),
          pool.getHalving(),
          p.getBlockNumber(),
        ]);
        if (dead) return;
        const rewarded = Number(st.rewarded) / 1e18;
        if (prevRef.current > 0 && rewarded > prevRef.current) {
          setHit(true);
          setTimeout(() => setHit(false), 900);
        }
        prevRef.current = rewarded;
        setS({
          ready: true,
          rewarded: rewarded,
          claimed: Number(st.claimed) / 1e18,
          pending: Number(st.pendingTotal) / 1e18,
          dailyBase: Number(base) / 1e18,
          halving: Number(halv),
        });
        setBlk(Number(bn));
      } catch (e) {
        /* leave the skeleton up rather than showing a zero that looks real */
      }
    }
    load();
    const t = setVisibleInterval(load, 30000);
    return () => {
      dead = true;
      clearVisibleInterval(t);
    };
  }, []);

  /* ---- a block every two seconds, between resyncs ---- */
  useEffect(() => {
    if (!blk) return;
    const t = setInterval(() => setBlk((b) => b + 1), 2000);
    return () => clearInterval(t);
  }, [blk > 0]);

  /* ---- the rain ---- */
  useEffect(() => {
    const cv = canvasRef.current;
    const wrap = wrapRef.current;
    if (!cv || !wrap) return;

    const reduce =
      typeof window !== "undefined" &&
      window.matchMedia &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const cx = cv.getContext("2d");
    const GL = "0123456789ABCDEF";
    let W = 0,
      H = 0,
      cols = 0,
      drops = [],
      raf = 0;
    const DPR = Math.min(window.devicePixelRatio || 1, 2);

    function size() {
      const r = cv.getBoundingClientRect();
      W = r.width;
      H = r.height;
      if (!W || !H) return;
      cv.width = W * DPR;
      cv.height = H * DPR;
      cx.setTransform(DPR, 0, 0, DPR, 0, 0);
      cols = Math.floor(W / 13);
      drops = [];
      for (let i = 0; i < cols; i++) {
        drops.push({
          y: Math.random() * H,
          sp: 0.5 + Math.random() * 1.1,
          len: 6 + Math.floor(Math.random() * 10),
        });
      }
    }
    size();
    window.addEventListener("resize", size);

    if (reduce) {
      cx.fillStyle = "#080A10";
      cx.fillRect(0, 0, W, H);
      return () => window.removeEventListener("resize", size);
    }

    function draw() {
      if (!seenRef.current || document.hidden) {
        raf = requestAnimationFrame(draw);
        return;
      }
      cx.fillStyle = "rgba(8,10,16,.14)";
      cx.fillRect(0, 0, W, H);
      cx.font = "500 11px 'JetBrains Mono', monospace";
      for (let i = 0; i < cols; i++) {
        const d = drops[i];
        const x = i * 13 + 4;
        for (let j = 0; j < d.len; j++) {
          const y = d.y - j * 13;
          if (y < -13 || y > H + 13) continue;
          const a = 1 - j / d.len;
          cx.fillStyle =
            j === 0
              ? "rgba(224,245,255," + (0.85 * a + 0.15) + ")"
              : (i * 7 + j) % 19 === 0
                ? // one glyph in nineteen carries OSG's gold, so the stream
                  // reads as OSG moving through the chain, not as code
                  "rgba(233,185,73," + 0.5 * a + ")"
                : "rgba(56,189,248," + 0.42 * a + ")";
          cx.fillText(GL[(Math.random() * 16) | 0], x, y);
        }
        d.y += d.sp * 1.9;
        if (d.y - d.len * 13 > H) {
          d.y = -Math.random() * 60;
          d.sp = 0.5 + Math.random() * 1.1;
        }
      }
      raf = requestAnimationFrame(draw);
    }
    raf = requestAnimationFrame(draw);

    let io = null;
    if (typeof IntersectionObserver !== "undefined") {
      io = new IntersectionObserver(
        (ents) => {
          seenRef.current = ents[0] && ents[0].isIntersecting;
        },
        { threshold: 0.01 },
      );
      io.observe(wrap);
    }

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", size);
      if (io) io.disconnect();
    };
  }, []);

  const pc = s.ready ? (s.rewarded / EMISSION_SUPPLY) * 100 : 0;
  const blocks = [];
  for (let i = 8; i >= 0; i--) blocks.push(blk - i);

  return (
    <div className="emit-hero" ref={wrapRef}>
      <canvas className="emit-rain" ref={canvasRef} />
      <div className="emit-veil" />
      <div className="emit-mid">
        <div className="emit-eyebrow">Earned by the community</div>
        <div className={"emit-big" + (hit ? " hit" : "")}>
          {s.ready ? (
            <>
              {Math.floor(s.rewarded).toLocaleString("en-US")}
              <span className="emit-dec">
                {"." +
                  String(Math.floor((s.rewarded % 1) * 100)).padStart(2, "0")}
              </span>
              <span className="emit-unit">OSG</span>
            </>
          ) : (
            <span className="emit-skel">— — —</span>
          )}
        </div>
        {s.ready && (
          <>
            <div className="emit-sub">
              {Math.round(s.claimed).toLocaleString("en-US")} already in
              wallets · <b>{Math.round(s.pending).toLocaleString("en-US")} still
              unclaimed</b> across every wallet
            </div>
            <div className="emit-today">
              {Math.round(s.dailyBase).toLocaleString("en-US")} OSG released a
              day{s.halving > 0 ? " · halving " + s.halving : ""}
            </div>
            <div className="emit-supply">
              <div className="emit-track">
                <div
                  className="emit-fill"
                  style={{ width: Math.max(pc, 0.6) + "%" }}
                />
              </div>
              <div className="emit-line">
                <span>{pc.toFixed(2)}% of 22,540,000</span>
                <span>
                  {Math.round(EMISSION_SUPPLY - s.rewarded).toLocaleString(
                    "en-US",
                  )}{" "}
                  left
                </span>
              </div>
            </div>
          </>
        )}
      </div>
      {blk > 0 && (
        <>
          <div className="emit-chain">
            {blocks.map((n, i) => (
              <div
                key={n}
                className={"emit-blk" + (i === blocks.length - 1 ? " fresh" : "")}
              >
                {String(n).slice(-3)}
              </div>
            ))}
          </div>
          <div className="emit-blabel">
            POLYGON · BLOCK {blk.toLocaleString("en-US")}
          </div>
        </>
      )}
    </div>
  );
}

function TeamJoin({ wallet, refParam, ensureReady, showToast, openTeam }) {
  /* register() binds a new member. Term v2's deposit() takes no referrer, so
     a wallet that goes straight there can never gain an upline afterwards --
     this has to happen BEFORE they stake anywhere. The sponsor comes from the
     link and is never typed: a bond is permanent after 24 hours. */
  const sponsor = refParam && isAddress(refParam) ? refParam : null;
  const [upline, setUpline] = useState({
    loading: true,
    referrer: ZERO,
    isLegacy: false,
    exists: false,
  });
  const [reg, setReg] = useState({ ok: false, reason: "", busy: false });
  const [flash, setFlash] = useState(false);

  // Read through the app's own nodes, not the wallet's: with a broken
  // wallet node this card used to vanish. A failed read keeps the card
  // in "checking" and tries again, it never counts as "not on a team".
  const [tries, setTries] = useState(0);
  const loadUpline = useCallback(
    async function () {
      if (!wallet) {
        setUpline({ loading: false, referrer: ZERO, isLegacy: false, exists: false });
        return;
      }
      try {
        const p = new FallbackProvider();
        const lens = new Contract(ADDRESSES.referralLens, REFERRAL_LENS_ABI, p);
        const u = await lens.uplineOf(wallet);
        setUpline({
          loading: false,
          failed: false,
          referrer: u.referrer,
          isLegacy: Boolean(u.isLegacy),
          exists: Boolean(u.exists),
        });
        if (!u.exists && sponsor) {
          const diag = new Contract(ADDRESSES.referralHealth, REFERRAL_HEALTH_ABI, p);
          const h = await diag.registerHealth(wallet, sponsor);
          setReg(function (s) {
            return { ...s, ok: Boolean(h.ok), reason: h.reason };
          });
        }
        setTries(0);
      } catch (e) {
        setReg(function (s) {
          return { ...s, ok: false, reason: "Checking your team… the network is slow, trying again." };
        });
        setUpline(function (u) {
          return { ...u, loading: false, failed: true };
        });
        setTries(function (n) {
          return n + 1;
        });
      }
    },
    [wallet, sponsor],
  );

  useEffect(
    function () {
      loadUpline();
    },
    [loadUpline],
  );

  // After a failed read: try again in 4, 8, 16, then every 30 seconds.
  useEffect(
    function () {
      if (!tries || !upline.failed) return;
      var id = setTimeout(loadUpline, Math.min(30000, 2000 * Math.pow(2, tries)));
      return function () {
        clearTimeout(id);
      };
    },
    [tries, upline.failed, loadUpline],
  );

  async function doRegister() {
    if (!sponsor) return;
    const signer = await ensureReady();
    if (!signer) return;
    setReg(function (s) {
      return { ...s, busy: true };
    });
    const stage = {};
    try {
      const core = new Contract(ADDRESSES.referralV42, REFERRAL_V42_ABI, signer);
      if (!(await sponsorCanAdd(sponsor, showToast))) return;
      showToast("Joining…");
      // Legacy transaction type, as on the claim steps. Some in-app browsers
      // do not build a valid EIP-1559 transaction, and this is the first
      // write a brand new member ever makes.
      await sendChecked(core, "register", [sponsor], stage, { type: 0 });
      showToast("✓ You are on their team");
      await loadUpline();
    } catch (e) {
      showToast("❌ " + (await txFailText(e, "Joining failed", stage.fn ? stage : null, wallet)));
    } finally {
      setReg(function (s) {
        return { ...s, busy: false };
      });
    }
  }

  /* Nothing to show unless a sponsor link brought them here and the wallet
     is not on a team yet. Everyone else sees a clean Home. */
  if (!wallet || upline.loading) return null;
  if (!upline.exists && !sponsor) return null;

  const joined = upline.exists;
  // Why the button is shut, shown on the button itself.
  const shutText = reg.ok ? "" : upline.failed ? "Checking…" : reg.reason ? "Can't join yet" : "Checking…";

  if (joined && !flash && newHomeOn())
    return (
      <div className="nh-team">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.6l4.4 4.4L19 7.4" /></svg>
        <span><b>You are on the team</b><small>Sponsor {upline.referrer.slice(0, 6) + "…" + upline.referrer.slice(-4)}</small></span>
        <button onClick={openTeam}>Open Referral</button>
      </div>
    );

  async function joinAndFlash() {
    const before = upline.exists;
    await doRegister();
    if (!before) {
      setFlash(true);
      setTimeout(function () {
        setFlash(false);
      }, 1100);
    }
  }

  const BOND = (
    <>
      <path d="M9.4 15.6a3.6 3.6 0 0 1 0-5.1l2.1-2.1a3.6 3.6 0 0 1 5.1 5.1l-.9.9" />
      <path d="M14.6 8.4a3.6 3.6 0 0 1 0 5.1l-2.1 2.1a3.6 3.6 0 0 1-5.1-5.1l.9-.9" />
    </>
  );

  return (
    <div className={joined ? "seal done" : "seal"}>
      <div className="f1"></div>
      <div className="f2"></div>
      <span className="cn tl">◤</span>
      <span className="cn tr">◥</span>
      <span className="cn bl">◣</span>
      <span className="cn br">◢</span>
      {flash && <div className="burst on"></div>}
      {flash && <div className="ring on"></div>}
      <div className="in">
        <div className="eb">
          {joined ? "Step 1 complete" : "Step 1 · you were invited"}
        </div>
        <div className="medal">
          <svg viewBox="0 0 24 24">
            {BOND}
            {joined && <path className="tick" d="M8.2 12.4l2.6 2.6 5.2-5.6" />}
          </svg>
        </div>
        <h3>{joined ? "You are on the team" : "Join this team"}</h3>
        <div className="rule">
          <span className="ln"></span>
          <span className="dot">◆</span>
          <span className="ln"></span>
        </div>
        <div className="k">Your sponsor</div>
        <div className="v">{joined ? upline.referrer : sponsor}</div>
        {joined ? (
          <span className="badge">
            <i></i>
            Bonded on-chain
          </span>
        ) : (
          <button
            className={"go" + (reg.ok || reg.busy ? "" : " shut")}
            disabled={reg.busy}
            aria-disabled={!reg.ok}
            onClick={function () {
              if (reg.ok) {
                joinAndFlash();
                return;
              }
              // Tapping a shut button says why, and checks again.
              showToast((upline.failed ? "⏳ " : "⚠️ ") + (reg.reason || "Checking…"));
              loadUpline();
            }}
          >
            {reg.busy ? <span className="spin" /> : reg.ok ? "Join this team" : shutText}
          </button>
        )}
        <div className="fine">
          {joined
            ? upline.isLegacy
              ? "Carried over from the old Staking contract. Your line is intact. Stake LP in the Miner tab whenever you are ready."
              : "The bond is permanent and it is what carries commission up to your sponsor. Stake LP in the Miner tab whenever you are ready."
            : reg.ok
              ? "Join before you stake. The bond is permanent, and it is what carries commission up to your sponsor."
              : <b style={{ color: C.txt, fontWeight: 600, fontSize: 12.5 }}>{reg.reason || "Checking…"}</b>}
        </div>
      </div>
    </div>
  );
}

function PoolCards({ wallet, oldStaked, setTab }) {
  const [p, setP] = useState({
    ready: false, base: 0,
    lpDaily: 0, lpTotal: 0, lpMine: 0,
    termDaily: 0, termTotal: 0, termMine: 0,
  });

  useEffect(() => {
    let dead = false;
    async function load() {
      try {
        const pv = new FallbackProvider();
        const term = new Contract(ADDRESSES.termStaking, TERM_STAKING_ABI, pv);
        const mine = new Contract(ADDRESSES.lpMining, LP_MINING_ABI, pv);
        const pool = new Contract(ADDRESSES.pool, POOL_ABI, pv);
        const [base, tD, tT, lD, lT, tM, lM] = await Promise.all([
          pool.getDailyBase(),
          term.getTermStakingDailyBudget(),
          term.totalStaked(),
          mine.getLpMiningDailyBudget(),
          mine.totalLp(),
          wallet ? term.stakedOf(wallet) : Promise.resolve(0n),
          wallet ? mine.stakedLpOf(wallet) : Promise.resolve(0n),
        ]);
        if (dead) return;
        setP({
          ready: true,
          base: Number(base) / 1e18,
          termDaily: Number(tD) / 1e18,
          termTotal: Number(tT) / 1e18,
          termMine: Number(tM) / 1e18,
          lpDaily: Number(lD) / 1e18,
          lpTotal: Number(lT) / 1e18,
          lpMine: Number(lM) / 1e18,
        });
      } catch (e) {
        /* leave the last good figures on screen rather than flashing zeros */
      }
    }
    load();
    const t = setVisibleInterval(load, 60000);
    return () => {
      dead = true;
      clearVisibleInterval(t);
    };
  }, [wallet]);

  const pct = (d) => (p.base > 0 ? Math.round((d / p.base) * 100) : 0);

  /* two circles with a gem forming = the OSG/POL pair producing reward
     closed padlock = shut for 180 days
     arrows in and out = no fixed term
     open padlock = the pool people are leaving                        */
  const ICO = {
    lp: (
      <g>
        <circle cx="8.9" cy="12" r="5.3" />
        <circle cx="15.1" cy="12" r="5.3" />
        <path d="M12 9.2l2 2.8-2 2.8-2-2.8z" />
      </g>
    ),
    term: (
      <g>
        <rect x="4.4" y="10.8" width="15.2" height="9.9" rx="2.6" />
        <path d="M8.1 10.8V7.5a3.9 3.9 0 0 1 7.8 0v3.3" />
        <circle cx="12" cy="14.9" r="1.15" />
        <path d="M12 16.5v1.7" />
      </g>
    ),
    flexi: (
      <g>
        <path d="M4.6 9.6h11.6a3.4 3.4 0 0 1 0 6.8H4.6" />
        <path d="M7.4 6.4L4.3 9.6l3.1 3.2" />
        <path d="M16.6 19.6l3.1-3.2-3.1-3.2" />
      </g>
    ),
    old: (
      <g>
        <rect x="4.4" y="10.8" width="15.2" height="9.9" rx="2.6" />
        <path d="M8.1 10.8V7.5a3.9 3.9 0 0 1 7.5-1.4" />
        <circle cx="12" cy="14.9" r="1.15" />
        <path d="M12 16.5v1.7" />
      </g>
    ),
  };

  const SHOW_POOL_CARDS = false;
  const Card = (o) => SHOW_POOL_CARDS && (
    <div
      onClick={o.soon ? undefined : o.go}
      style={{
        position: "relative",
        overflow: "hidden",
        cursor: o.soon ? "default" : "pointer",
        borderRadius: 20,
        padding: "17px 16px",
        marginBottom: 12,
        background: "linear-gradient(158deg," + o.tint + " 0%,var(--k-0b0c12, #0b0c12) 64%)",
        border: "1px solid " + o.edge,
        boxShadow: "0 1px 0 var(--k-rgba_255_255_255_035, rgba(255,255,255,.035)) inset",
      }}
    >
      <div
        style={{
          position: "absolute",
          top: 0,
          left: 18,
          right: 18,
          height: 1,
          background:
            "linear-gradient(90deg,transparent," + o.ink + ",transparent)",
          opacity: 0.45,
        }}
      ></div>
      <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
        <div
          style={{
            width: 54,
            height: 54,
            borderRadius: 16,
            flex: "none",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            color: o.ink,
            background:
              "linear-gradient(158deg," + o.tint2 + ",var(--k-rgba_255_255_255_012, rgba(255,255,255,.012)))",
            border: "1px solid " + o.edge2,
            boxShadow: "0 1px 0 var(--k-rgba_255_255_255_08, rgba(255,255,255,.08)) inset",
          }}
        >
          <svg
            viewBox="0 0 24 24"
            width="27"
            height="27"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            {o.icon}
          </svg>
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div
            className="disp"
            style={{
              fontWeight: 700,
              fontSize: 16,
              letterSpacing: "-.25px",
              display: "flex",
              alignItems: "center",
              gap: 8,
              flexWrap: "wrap",
            }}
          >
            {o.name}
            <span
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 5,
                fontFamily: "'JetBrains Mono'",
                fontSize: 11,
                fontWeight: 800,
                letterSpacing: ".14em",
                borderRadius: 99,
                padding: "3px 8px",
                color: o.soon ? C.purple : C.green,
                background: o.soon
                  ? "var(--k-rgba_167_139_250_09, rgba(167,139,250,.09))"
                  : "var(--k-rgba_70_208_138_1, rgba(70,208,138,.1))",
                border: o.soon
                  ? "1px solid var(--k-rgba_167_139_250_3, rgba(167,139,250,.3))"
                  : "1px solid var(--k-rgba_70_208_138_32, rgba(70,208,138,.32))",
              }}
            >
              {!o.soon && (
                <i
                  style={{
                    width: 5,
                    height: 5,
                    borderRadius: "50%",
                    background: C.green,
                    boxShadow: "0 0 7px " + C.green,
                    animation: "scanpulse 2.2s infinite",
                  }}
                ></i>
              )}
              {o.tag}
            </span>
          </div>
          <div
            style={{
              fontSize: 11.5,
              color: C.txt3,
              marginTop: 4,
              lineHeight: 1.45,
            }}
          >
            {o.sub}
          </div>
        </div>
      </div>

      {o.soon ? (
        <div style={{ marginTop: 16 }}>
          <div
            className="mono"
            style={{
              fontSize: 20,
              fontWeight: 700,
              letterSpacing: "-.4px",
              color: o.ink,
            }}
          >
            Not live yet
          </div>
          <div
            style={{
              fontSize: 11,
              color: C.txt3,
              marginTop: 7,
              letterSpacing: ".1em",
              textTransform: "uppercase",
              fontWeight: 700,
            }}
          >
            Details to follow
          </div>
        </div>
      ) : (
        <div>
          <div
            style={{
              marginTop: 16,
              display: "flex",
              alignItems: "flex-end",
              gap: 12,
            }}
          >
            <div style={{ flex: 1, minWidth: 0 }}>
              <div
                className="mono"
                style={{
                  fontSize: 27,
                  fontWeight: 700,
                  lineHeight: 1,
                  letterSpacing: "-1.1px",
                  color: o.ink,
                }}
              >
                {p.ready ? fmt(o.daily, 0) : "—"}
              </div>
              <div
                style={{
                  fontSize: 11,
                  color: C.txt3,
                  marginTop: 7,
                  letterSpacing: ".1em",
                  textTransform: "uppercase",
                  fontWeight: 700,
                }}
              >
                OSG shared each day
              </div>
            </div>
            <div style={{ width: 98, flex: "none", textAlign: "right" }}>
              <div
                className="mono"
                style={{ fontSize: 11, fontWeight: 700, color: C.txt2 }}
              >
                {p.ready ? pct(o.daily) + "% of today" : ""}
              </div>
              <div
                style={{
                  height: 5,
                  borderRadius: 99,
                  background: "var(--k-0d0d13, #0d0d13)",
                  border: "1px solid " + C.line,
                  overflow: "hidden",
                  marginTop: 7,
                }}
              >
                <div
                  style={{
                    height: "100%",
                    borderRadius: 99,
                    background: o.ink,
                    width: pct(o.daily) + "%",
                  }}
                ></div>
              </div>
            </div>
          </div>
          <div
            className="mono"
            style={{ fontSize: 11, color: C.txt3, marginTop: 12 }}
          >
            {o.meta}
          </div>
        </div>
      )}

      <div
        style={{
          marginTop: 14,
          paddingTop: 13,
          borderTop: "1px solid " + C.line,
          display: "flex",
          alignItems: "center",
          gap: 10,
        }}
      >
        <span
          style={{
            fontSize: 12.5,
            color: C.txt2,
            flex: 1,
            minWidth: 0,
            lineHeight: 1.4,
          }}
        >
          {o.you}
        </span>
        <span
          style={{
            flex: "none",
            fontSize: 11.5,
            fontWeight: 700,
            color: o.soon ? C.txt3 : o.ink,
            border: "1px solid " + (o.soon ? C.line2 : o.edge2),
            background: "var(--k-rgba_255_255_255_03, rgba(255,255,255,.03))",
            borderRadius: 99,
            padding: "8px 13px",
          }}
        >
          {o.chip}
          {o.soon ? "" : " →"}
        </span>
      </div>
    </div>
  );

  return (
    <div style={{ marginTop: 14 }}>
      <div className="sec" style={{ display: "none" }}>
        Pools
      </div>

      {Card({
        name: "LP Mining",
        icon: ICO.lp,
        tag: "OPEN",
        sub: "Supply OSG/POL liquidity, then stake the LP token",
        ink: "var(--k-8fc7ff, #8FC7FF)",
        tint: "var(--k-0d1220, #0D1220)",
        tint2: "var(--k-rgba_56_163_255_18, rgba(56,163,255,.18))",
        edge: "var(--k-rgba_80_180_255_24, rgba(80,180,255,.24))",
        edge2: "var(--k-rgba_80_180_255_42, rgba(80,180,255,.42))",
        daily: p.lpDaily,
        meta:
          p.lpTotal > 0
            ? fmt(p.lpTotal, 2) + " LP staked in this pool"
            : "Almost nothing staked here yet",
        you:
          wallet && p.lpMine > 0
            ? "You have " + fmt(p.lpMine, 2) + " LP here"
            : "The largest daily share, barely claimed",
        chip: wallet && p.lpMine > 0 ? "View" : "Open",
        go: function () {
          setTab("mining");
        },
      })}

      {Card({
        name: "Term Staking",
        icon: ICO.term,
        tag: "OPEN",
        sub: REF_V6 ? "Locked 180 days · referral across 50 levels" : "Locked 180 days · 45% referral across 15 levels",
        ink: "var(--k-f7d27a, #F7D27A)",
        tint: "var(--k-17150d, #17150D)",
        tint2: "var(--k-rgba_233_185_73_14, rgba(233,185,73,.14))",
        edge: "var(--k-rgba_233_185_73_22, rgba(233,185,73,.22))",
        edge2: "var(--k-rgba_233_185_73_38, rgba(233,185,73,.38))",
        daily: p.termDaily,
        meta: fmt(p.termTotal, 0) + " OSG staked in this pool",
        you:
          wallet && p.termMine > 0
            ? "You have " + fmt(p.termMine, 0) + " OSG here"
            : "Open to anyone holding OSG",
        chip: wallet && p.termMine > 0 ? "View" : "Open",
        go: function () {
          setTab("earn");
        },
      })}

      {Card({
        name: "Flexi Staking",
        icon: ICO.flexi,
        tag: "COMING SOON",
        soon: true,
        sub: "Stake and unstake whenever you like — no fixed term",
        ink: "var(--k-c4b5fd, #C4B5FD)",
        tint: "var(--k-131120, #131120)",
        tint2: "var(--k-rgba_167_139_250_14, rgba(167,139,250,.14))",
        edge: "var(--k-rgba_167_139_250_2, rgba(167,139,250,.2))",
        edge2: "var(--k-rgba_167_139_250_32, rgba(167,139,250,.32))",
        you: "Being designed now",
        chip: "Soon",
      })}      
    </div>
  );
}

// LP calculator body shared by Home and Mining: unit switch, amount, the
// OSG + POL needed, total value and "Counted as". Live prices only:
// polPerOsg from the pair reserves, polUsd from the market feed; either at 0
// shows "Price loading…". An LP deposit is 50 / 50 by value. renderRates
// draws the per-lock estimate from cCounted; the footer line follows it.
function LpCalcBody({ polPerOsg, polUsd, unit, setUnit, amt, setAmt, scrollId, pool, lpW, bps, unlockLabel, onUse, minLp, capLeft }) {
  var calcUnit = unit;
  var calcAmt = amt;
  var setCalcUnit = setUnit;
  var setCalcAmt = setAmt;
  var cnum = function (s) {
    var n = parseFloat(String(s).replace(/,/g, ""));
    return n > 0 ? n : 0;
  };
  var cfmt = function (n, dp) {
    var d = dp == null ? 2 : dp;
    return Number(n).toLocaleString("en-US", {
      minimumFractionDigits: d,
      maximumFractionDigits: d,
    });
  };
  polPerOsg = Number(polPerOsg) > 0 ? Number(polPerOsg) : 0;
  var polUsdLive = typeof polUsd === "number" && polUsd > 0 ? polUsd : 0;
  var osgUsd = polPerOsg * polUsdLive;
  var calcReady = polPerOsg > 0 && polUsdLive > 0;
  // The amount is everything the member has, in one token. An LP deposit
  // is half OSG and half POL by value, so half of it is swapped first. A
  // swap inside the OSG / WPOL pair pays that pair's 0.3% fee.
  var SWAP_FEE = 0.003;
  var a = cnum(calcAmt);
  var half = a / 2;
  var cOsg = 0,
    cPol = 0;
  var steps = [];
  if (calcReady && a > 0) {
    if (calcUnit === "USD") {
      cOsg = half / osgUsd;
      cPol = half / polUsdLive;
      steps = [
        ["Buy OSG with $" + cfmt(half), "≈ " + cfmt(cOsg) + " OSG"],
        ["Buy POL with $" + cfmt(half), "≈ " + cfmt(cPol) + " POL"],
      ];
    } else if (calcUnit === "OSG") {
      cPol = half * (1 - SWAP_FEE) * polPerOsg;
      cOsg = cPol / polPerOsg;
      steps = [
        ["Keep as OSG", cfmt(half) + " OSG"],
        ["Swap " + cfmt(half) + " OSG to POL", "≈ " + cfmt(cPol) + " POL"],
      ];
    } else {
      cOsg = (half * (1 - SWAP_FEE)) / polPerOsg;
      cPol = cOsg * polPerOsg;
      steps = [
        ["Keep as POL", cfmt(half) + " POL"],
        ["Swap " + cfmt(half) + " POL to OSG", "≈ " + cfmt(cOsg) + " OSG"],
      ];
    }
  }
  var cTotalUsd = cOsg * osgUsd + cPol * polUsdLive;
  // LP minted and its counted value, the way the Add liquidity card and
  // the mining contract work them out: share of the pool, then lpWeight.
  var osgRes = pool && Number(pool.osgRes) > 0 ? Number(pool.osgRes) : 0;
  var lpSupply = pool && Number(pool.lpSupply) > 0 ? Number(pool.lpSupply) : 0;
  var cLp = osgRes > 0 && lpSupply > 0 ? (cOsg / osgRes) * lpSupply : null;
  var w = Number(lpW) > 0 ? Number(lpW) : 0;
  var cCounted = cLp != null && w > 0 ? cLp * w : null;
  var perDay = cCounted != null && bps != null ? (cCounted * bps) / 10000 : null;
  var calcLabels = {
    USD: "USDT I have in total",
    OSG: "OSG I have in total",
    POL: "POL I have in total",
  };
  var stepHead = function (n, text) {
    return (
      <div style={{ display: "flex", alignItems: "center", gap: 8, margin: "16px 0 8px", fontSize: 13, fontWeight: 800, color: C.txt }}>
        <span style={{ width: 20, height: 20, flex: "0 0 20px", borderRadius: "50%", background: C.gold2, color: C.bg, fontSize: 11.5, display: "flex", alignItems: "center", justifyContent: "center" }}>
          {n}
        </span>
        {text}
      </div>
    );
  };
  var boxStyle = { background: C.bg2, border: "1px solid " + C.line2, borderRadius: 12, padding: "10px 10px 9px", minWidth: 0 };
  var calcDefaults = { USD: "100", OSG: "100", POL: "1000" };
  // Shown unit names; the mode value stays "USD" so the maths is unchanged.
  var unitNames = { USD: "USDT", OSG: "OSG", POL: "POL" };
  var kStyle = {
    fontSize: 11,
    letterSpacing: "1px",
    textTransform: "uppercase",
    color: C.txt3,
    fontWeight: 700,
  };
  return (
    <>
      {stepHead(1, "What do you have?")}
      <div
        role="group"
        aria-label="I have"
        style={{
          display: "flex",
          background: C.bg2,
          border: "1px solid " + C.line2,
          borderRadius: 999,
          padding: 3,
          gap: 2,
          marginTop: 0,
        }}
      >
        {[
          ["USD", "USDT"],
          ["OSG", "OSG"],
          ["POL", "POL"],
        ].map(function (m) {
          var on = calcUnit === m[0];
          return (
            <button
              key={m[0]}
              aria-pressed={on}
              onClick={function () {
                setCalcUnit(m[0]);
                setCalcAmt(calcDefaults[m[0]]);
              }}
              style={{
                flex: 1,
                fontSize: 12.5,
                fontWeight: 700,
                border: 0,
                borderRadius: 999,
                padding: "7px 0",
                cursor: "pointer",
                background: on ? C.gold2 : "none",
                color: on ? C.bg : C.txt2,
              }}
            >
              {m[1]}
            </button>
          );
        })}
      </div>
      <div style={Object.assign({}, kStyle, { margin: "12px 0 5px" })}>
        {calcLabels[calcUnit]}
      </div>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 8,
          background: "var(--k-000, #000)",
          border: "1px solid " + C.line2,
          borderRadius: 11,
          padding: "9px 12px",
        }}
      >
        <input
          className="mono"
          inputMode="decimal"
          autoComplete="off"
          placeholder="0.00"
          aria-label={calcLabels[calcUnit]}
          onFocus={function () {
            setTimeout(function () {
              var el = document.getElementById(scrollId);
              if (el)
                el.scrollIntoView({
                  behavior: "smooth",
                  block: "center",
                });
            }, 300);
          }}
          value={calcAmt}
          onChange={function (e) {
            setCalcAmt(e.target.value.replace(/[^0-9.]/g, ""));
          }}
          style={{
            flex: 1,
            width: "100%",
            minWidth: 0,
            background: "none",
            border: "none",
            outline: "none",
            color: C.txt,
            fontSize: 19,
            fontWeight: 700,
          }}
        />
        <span style={{ fontWeight: 800, color: C.gold2, fontSize: 13 }}>
          {unitNames[calcUnit]}
        </span>
      </div>
      {!calcReady ? (
        <div style={{ marginTop: 12, fontSize: 12, color: C.txt3, textAlign: "center" }}>Price loading…</div>
      ) : !(a > 0) ? (
        <div style={{ marginTop: 12, fontSize: 12, color: C.txt3, textAlign: "center" }}>Enter an amount to see the steps.</div>
      ) : (
        <div>
          {stepHead(2, "LP needs half OSG, half POL")}
          <div style={Object.assign({}, boxStyle, { padding: "2px 12px" })}>
            {steps.map(function (st, i) {
              return (
                <div
                  key={i}
                  style={{ display: "flex", justifyContent: "space-between", gap: 10, padding: "9px 0", fontSize: 13, color: C.txt2, borderTop: i ? "1px solid " + C.line : "none" }}
                >
                  <span>{st[0]}</span>
                  <b className="mono" style={{ color: C.txt, whiteSpace: "nowrap" }}>{st[1]}</b>
                </div>
              );
            })}
          </div>
          <div style={{ fontSize: 11, color: C.txt3, lineHeight: 1.5, marginTop: 5 }}>
            {calcUnit === "USD"
              ? "Swap fees and price movement make the amounts a little smaller."
              : "The swap's 0.3% fee is already taken off, so the pair below is a little under half. Do the swap on QuickSwap first."}
          </div>

          {stepHead(3, "Your LP")}
          <div style={{ display: "grid", gridTemplateColumns: "1fr auto 1fr", gap: 8, alignItems: "stretch" }}>
            <div style={boxStyle}>
              <div style={kStyle}>OSG</div>
              <div className="mono" style={{ fontSize: 18, fontWeight: 700, marginTop: 4, color: toneNum(cOsg, "osg"), overflowWrap: "anywhere" }}>{cfmt(cOsg)}</div>
              <div style={{ fontSize: 11, color: toneNum(cOsg * osgUsd, "info"), marginTop: 2 }}>{"≈ $" + cfmt(cOsg * osgUsd)}</div>
            </div>
            <div style={{ display: "flex", alignItems: "center", color: C.gold2, fontWeight: 800, fontSize: 18 }}>+</div>
            <div style={boxStyle}>
              <div style={kStyle}>POL</div>
              <div className="mono" style={{ fontSize: 18, fontWeight: 700, marginTop: 4, color: toneNum(cPol, "info"), overflowWrap: "anywhere" }}>{cfmt(cPol)}</div>
              <div style={{ fontSize: 11, color: toneNum(cPol * polUsdLive, "info"), marginTop: 2 }}>{"≈ $" + cfmt(cPol * polUsdLive)}</div>
            </div>
          </div>
          <div style={Object.assign({}, boxStyle, { marginTop: 8, textAlign: "center", borderColor: C.gold2 })}>
            <div style={kStyle}>You get</div>
            <div className="mono" style={{ fontSize: 22, fontWeight: 700, marginTop: 3, color: C.gold1 }}>
              {cLp != null ? "≈ " + cfmt(cLp) + " LP" : "—"}
            </div>
            <div style={{ fontSize: 11.5, color: C.txt3, marginTop: 3 }}>
              {"Value ≈ $" + cfmt(cTotalUsd) + (cCounted != null ? " = " + cfmt(cCounted) + " OSG" : "")}
            </div>
            {cCounted != null ? (
              <div style={{ fontSize: 11, color: C.txt3, marginTop: 2 }}>The same LP, measured in OSG. Reward is counted on this.</div>
            ) : null}
          </div>
          {cLp != null && Number(minLp) > 0 && cLp < Number(minLp) ? (
            <div style={{ fontSize: 11.5, color: C.red, marginTop: 6, lineHeight: 1.5 }}>
              {"This is below the minimum of " + cfmt(Number(minLp)) + " LP for this lock."}
            </div>
          ) : null}
          {cLp != null && capLeft != null && cLp > Number(capLeft) ? (
            <div style={{ fontSize: 11.5, color: C.red, marginTop: 6, lineHeight: 1.5 }}>
              {"Only " + cfmt(Math.max(0, Number(capLeft))) + " LP of space is left in this lock."}
            </div>
          ) : null}

          {stepHead(4, "Reward on this LP")}
          <div style={Object.assign({}, boxStyle, { textAlign: "center" })}>
            <div style={kStyle}>Up to, per day</div>
            <div className="mono" style={{ fontSize: 24, fontWeight: 700, marginTop: 3, color: toneNum(perDay != null ? perDay : "—", "good") }}>
              {perDay != null ? cfmt(perDay, perDay < 10 ? 3 : 2) + " OSG" : "—"}
            </div>
            <div style={{ fontSize: 11.5, color: C.txt3, marginTop: 3 }}>
              {bps != null && cCounted != null ? (bps / 100).toFixed(2) + "% of " + cfmt(cCounted) + " OSG" : "Reading the rate…"}
            </div>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginTop: 8 }}>
            <div style={Object.assign({}, boxStyle, { textAlign: "center" })}>
              <div style={kStyle}>Up to / 30 days</div>
              <div className="mono" style={{ fontSize: 14, fontWeight: 700, marginTop: 4, color: toneNum(perDay != null ? perDay : "—", "good") }}>
                {perDay != null ? cfmt(perDay * 30) + " OSG" : "—"}
              </div>
            </div>
            <div style={Object.assign({}, boxStyle, { textAlign: "center" })}>
              <div style={kStyle}>LP unlocks</div>
              <div className="mono" style={{ fontSize: 14, fontWeight: 700, marginTop: 4, color: C.txt }}>{unlockLabel || "—"}</div>
            </div>
          </div>
          <div style={{ marginTop: 10, fontSize: 11.5, color: C.gold1, lineHeight: 1.5 }}>
            Reward is not fixed. "Up to" is the ceiling; it falls when more stake shares the daily budget. LP value can go down as well as up. DYOR.
          </div>
          {onUse ? (
            <button
              type="button"
              className="btn-ghost"
              style={{ marginTop: 12, minHeight: 44 }}
              onClick={function () {
                onUse(Math.floor(cOsg * 100) / 100);
              }}
            >
              Use these amounts ↓
            </button>
          ) : null}
          <details style={{ marginTop: 10 }}>
            <summary style={{ fontSize: 12, color: C.gold1, fontWeight: 700, cursor: "pointer" }}>How is this calculated?</summary>
            <div style={{ marginTop: 6, fontSize: 11, color: C.txt3, lineHeight: 1.6 }}>
              {"1 OSG ≈ " + cfmt(polPerOsg) + " POL ($" + cfmt(osgUsd, 3) + ") · 1 POL ≈ $" + cfmt(polUsdLive, 4) + ". "}
              LP is your share of the OSG / POL pool. The mining contract counts each LP token at a set weight in OSG, and the daily rate is taken on that
              counted value. Keep about 1% extra POL for price movement and 2 POL for gas.
            </div>
          </details>
        </div>
      )}
    </>
  );
}

// OSG supply for Home and Scan, from this site's own /api/supply — the same
// figures given to CoinGecko and CoinMarketCap. circulating = total minus
// the Treasury and Reward Storage balances. MAX_SUPPLY is the constant in
// contracts/OSGToken.sol. A failed or odd answer keeps the last good value.
const OSG_MAX_SUPPLY = 23000000;
function useSupply() {
  const [supply, setSupply] = useKept("supply", null);
  useEffect(function () {
    var alive = true;
    function one(q) {
      return fetch("/api/supply?q=" + q).then(function (r) {
        if (!r.ok) throw new Error("supply " + r.status);
        return r.text();
      });
    }
    function load() {
      Promise.all([one("circulating"), one("total")])
        .then(function (r) {
          if (!alive) return;
          var circ = Number(r[0]),
            total = Number(r[1]);
          if (!(circ > 0) || !(total > 0) || circ > total || total > OSG_MAX_SUPPLY) return;
          setSupply({ circ: circ, total: total });
        })
        .catch(function () {});
    }
    load();
    var id = setVisibleInterval(load, 300000);
    return function () {
      alive = false;
      clearVisibleInterval(id);
    };
  }, []);
  return supply;
}
// "$435.1K" style; null / not a number shows "—".
function usdShort(n) {
  if (n == null || !isFinite(n)) return "—";
  if (n >= 1e9) return "$" + (n / 1e9).toFixed(2) + "B";
  if (n >= 1e6) return "$" + (n / 1e6).toFixed(2) + "M";
  if (n >= 1e4) return "$" + (n / 1e3).toFixed(1) + "K";
  return "$" + n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
// Whole coins with commas; from ten million up, "12.35M" so it still fits a tile.
function supplyNum(n) {
  return n >= 1e7 ? (n / 1e6).toFixed(2) + "M" : fmt(n, 0);
}
const homeTile = { background: C.bg, border: "1px solid " + C.line, borderRadius: 12, padding: "9px 7px", minWidth: 0 };
const homeTileK = { fontSize: 11, fontWeight: 600, color: C.txt3, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" };
// Tile numbers shrink a little on narrow phones so they are never cut off.
const homeTileV = { fontSize: "clamp(11.5px,3.7vw,14px)", fontWeight: 600, color: C.txt, marginTop: 3, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" };

function Dashboard({ data, wallet, polUsd, holders, chg24, liqUsd, onConnect, t, network, getProvider, getReadProvider, ensureReady, showToast, setTab, refParam, stakes, welcome, walletName, setWalletName, onCollect, collecting }) {

  // Next halving, from RewardPool.getEmissionInfo(). Read on mount and at
  // most every 10 minutes; the countdown itself ticks locally. A failed
  // first read leaves halv null and the strip hidden (no made-up figure).
  const [halv, setHalv] = useKept("halv", null);
  const [nowMs, setNowMs] = useState(Date.now());
  useEffect(function () {
    var alive = true;
    function loadHalving() {
      if (!getReadProvider) return;
      var pool = new Contract(ADDRESSES.pool, POOL_ABI, getReadProvider());
      pool
        .getEmissionInfo()
        .then(function (r) {
          if (!alive) return;
          setHalv({
            nextAt: Date.now() + Number(r.nextHalvingIn) * 1000,
            nextIn: Number(r.nextHalvingIn),
            dailyBase: r.dailyBase,
            halving: Number(r.halving),
            stopped: Boolean(r.stopped),
          });
        })
        .catch(function () {});
    }
    loadHalving();
    var id = setVisibleInterval(loadHalving, 600000);
    return function () {
      alive = false;
      clearVisibleInterval(id);
    };
  }, []);
  useEffect(
    function () {
      if (!halv) return;
      var id = setInterval(function () {
        setNowMs(Date.now());
      }, 1000);
      return function () {
        clearInterval(id);
      };
    },
    [halv],
  );

  // Pair price for visitors without a wallet. data.osgPerPol is filled by
  // loadData, which only runs once a wallet is connected, so read the pair
  // here with the same read provider, using the same maths as loadData.
  // A failed read leaves 0, which shows as "Price loading…" / "0.00".
  const [fallbackPolPerOsg, setFallbackPolPerOsg] = useState(0);
  useEffect(
    function () {
      if (wallet || !getReadProvider) return;
      var alive = true;
      function loadPairPrice() {
        var pair = new Contract(ADDRESSES.lpPair, PAIR_ABI, getReadProvider());
        Promise.all([pair.getReserves(), pair.token0()])
          .then(function (r) {
            if (!alive) return;
            var r0 = Number(formatUnits(r[0][0], 18));
            var r1 = Number(formatUnits(r[0][1], 18));
            var osgIsToken0 = r[1].toLowerCase() === ADDRESSES.token.toLowerCase();
            var osgRes = osgIsToken0 ? r0 : r1;
            var polRes = osgIsToken0 ? r1 : r0;
            if (osgRes > 0 && polRes > 0) setFallbackPolPerOsg(polRes / osgRes);
          })
          .catch(function () {});
      }
      loadPairPrice();
      var id = setVisibleInterval(loadPairPrice, 60000);
      return function () {
        alive = false;
        clearVisibleInterval(id);
      };
    },
    [wallet],
  );
  var effectivePolPerOsg =
    data && Number(data.osgPerPol) > 0 ? Number(data.osgPerPol) : fallbackPolPerOsg;

  // ============================================================
  //  OSG MARKET RATE
  //  When the liquidity pool is live, change only the 5 fields below:
  //  set live: true, and fill price / change / vol / liq with real
  //  data (or fetch them here from a DEX / contract).
  //  Give "change" a number and the green/red styling is automatic.
  // ============================================================
  var mkt = {
    live: true, // set true when the pool is live
    price:
      "1 OSG = " +
      (function () {
        if (!(effectivePolPerOsg > 0)) return "0.00";
        var x = effectivePolPerOsg;
        return x >= 1 ? x.toFixed(x >= 100 ? 0 : 2) : x.toFixed(4);
      })() +
      " POL",
    change: typeof chg24 === "number" ? chg24 : null, // live 24h %: e.g. 2.34 or -1.2  (null = pre-market)
    vol: "—", // live e.g. "12.3K"
    liq: "~3,160 POL",
    priceNum: (function () {
      if (!(effectivePolPerOsg > 0)) return "0.00";
      var x = effectivePolPerOsg;
      return x >= 1 ? x.toFixed(x >= 100 ? 0 : 2) : x.toFixed(4);
    })(),
    holders: wallet && holders ? String(holders) : "—",
  };
  // ============================================================
  var _ch = mkt.change,
    _up = typeof _ch === "number" && _ch > 0,
    _dn = typeof _ch === "number" && _ch < 0;
  var _chCol = _up ? C.green : _dn ? C.red : C.txt3;
  var _chBg = _up
    ? "var(--k-rgba_70_208_138_12, rgba(70,208,138,.12))"
    : _dn
      ? "var(--k-rgba_242_103_92_12, rgba(242,103,92,.12))"
      : "var(--k-rgba_255_255_255_05, rgba(255,255,255,.05))";
  var _chBd = _up
    ? "var(--k-rgba_70_208_138_3, rgba(70,208,138,.3))"
    : _dn
      ? "var(--k-rgba_242_103_92_3, rgba(242,103,92,.3))"
      : "transparent";
  var _chTxt =
    typeof _ch === "number"
      ? (_up ? "▲ +" : _dn ? "▼ " : "") + _ch.toFixed(2) + "%"
      : "— New";

  // Price hero line and the figures under it. Nothing is shown as a number
  // until it has really been read: "—" stands for "not loaded yet".
  var polNow = typeof polUsd === "number" && polUsd > 0 ? polUsd : 0;
  var priceUsdNow = effectivePolPerOsg > 0 && polNow > 0 ? effectivePolPerOsg * polNow : 0;
  var priceTxt = effectivePolPerOsg > 0 ? mkt.priceNum : "—";
  var usdTxt = priceUsdNow > 0 ? "$" + (priceUsdNow >= 1 ? priceUsdNow.toFixed(2) : priceUsdNow >= 0.01 ? priceUsdNow.toFixed(2) : priceUsdNow.toFixed(4)) : "$ —";
  var supply = useSupply();
  var mcapUsd = supply && supply.circ && priceUsdNow > 0 ? supply.circ * priceUsdNow : null;
  // Kept in state: the line moves into Your OSG once a wallet connects, and must be fitted again there.
  const [eqEl, eqRef] = useState(null);
  useEffect(
    function () {
      var el = eqEl;
      if (!el) return;
      function fit() {
        el.style.fontSize = "27px";
        var w = el.clientWidth,
          sw = el.scrollWidth;
        // Step down until the line fits (the gaps do not shrink with the font).
        for (var f = 26.5; w > 0 && sw > w && f >= 14; f -= 0.5) {
          el.style.fontSize = f + "px";
          sw = el.scrollWidth;
        }
      }
      fit();
      window.addEventListener("resize", fit);
      var ro = window.ResizeObserver && el.parentElement ? new ResizeObserver(fit) : null;
      if (ro) ro.observe(el.parentElement);
      if (document.fonts && document.fonts.ready) document.fonts.ready.then(fit).catch(function () {});
      return function () {
        window.removeEventListener("resize", fit);
        if (ro) ro.disconnect();
      };
    },
    [priceTxt, usdTxt, eqEl],
  );

  // halving countdown (seconds -> "2y 114d" / "30d" / "5h")
  var hsecs = Number(data.timeNextHalving) || 0;
  var hc = "";
  if (hsecs > 0) {
    var hd = Math.floor(hsecs / 86400),
      hy = Math.floor(hd / 365),
      hrd = hd % 365;
    hc =
      hy > 0
        ? hy + "y " + hrd + "d"
        : hd > 0
          ? hd + "d"
          : Math.floor(hsecs / 3600) + "h";
  }
  var halvingVal = fmt(data.halving, 0) + (hc ? "  ·  " + hc : "");

  // The OSG price on the new Home: inside Your OSG, or on its own before a wallet is connected.
  const priceBox = (
    <section className="nh-price" aria-label="OSG price">
      <div className="top"><span>OSG market price</span><span className="mono">{polNow > 0 ? "1 POL ≈ $" + polNow.toFixed(4) : ""}</span></div>
      <div className="line">
        <div ref={eqRef}>
          <b style={{ color: C.gold1 }}>1 OSG</b><i>=</i><b>{priceTxt} POL</b><i>=</i><b style={{ color: C.green }}>{usdTxt}</b>
        </div>
        <span className="mono" style={{ color: _chCol, background: _chBg, border: "1px solid " + _chBd }}>{_chTxt}</span>
      </div>
    </section>
  );

  return (
    <div className="page stag">
      {newHomeOn() ? (
        <>
          <ChainHero stakes={stakes} getReadProvider={getReadProvider} paused={welcome} plain={<EmissionHero />} />
          {wallet ? (
            <YourOsg
              wallet={wallet} stakes={stakes} polUsd={polNow} name={walletName} onName={setWalletName} onOpen={setTab}
              osg={isFinite(Number(data.balance)) ? fmt(data.balance) : "—"}
              pol={isFinite(Number(data.polBalance)) ? fmt(data.polBalance) : "—"}
              secured={Number(data.storageReward) || 0} onCollect={onCollect} collecting={collecting} price={priceBox}
            />
          ) : priceBox}
          <MakeLpCard
            key={wallet || "none"} fresh own={{ osg: Number(data.balance) || 0, pol: Number(data.polBalance) || 0 }}
            C={C} wallet={wallet} polUsd={polUsd} getReadProvider={getReadProvider} onConnect={onConnect}
            onOpen={function (view) { setTab(view || "makelp"); }}
          />
        </>
      ) : (
        <EmissionHero />
      )}
      {/* MARKET HERO — balance + market */}
      {(function () {
        // Live POL price only; 0 means not loaded yet and shows "—".
        var pol = typeof polUsd === "number" && polUsd > 0 ? polUsd : 0;
        return (
          <div
            style={{
              position: "relative",
              overflow: "hidden",
              background: "linear-gradient(165deg,var(--k-16140c, #16140C) 0%,var(--k-121118, #121118) 60%)",
              border: "1px solid var(--k-rgba_233_185_73_2, rgba(233,185,73,.2))",
              borderRadius: 20,
              padding: "18px 16px 16px",
              boxShadow: "0 8px 34px var(--k-rgba_0_0_0_4, rgba(0,0,0,.4))",
            }}
          >
            <div
              style={{
                position: "absolute",
                top: 0,
                left: 0,
                right: 0,
                height: 1,
                background:
                  "linear-gradient(90deg,transparent," +
                  C.gold2 +
                  ",transparent)",
              }}
            ></div>
            {newHomeOn() ? null : (
            <div
              style={{
                margin: "-18px -16px 0",
                padding: "16px 16px 14px",
                background:
                  "radial-gradient(120% 90% at 50% 0%,var(--k-rgba_233_185_73_12, rgba(233,185,73,.12)) 0%,transparent 70%)",
                borderBottom: "1px solid var(--k-rgba_233_185_73_2, rgba(233,185,73,.2))",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <img
                  src={LOGO}
                  alt="OSG"
                  style={{
                    width: 38,
                    height: 38,
                    borderRadius: "50%",
                    flex: "none",
                    boxShadow: "0 0 0 2px var(--k-rgba_233_185_73_2, rgba(233,185,73,.2))",
                  }}
                />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div
                    style={{
                      fontFamily: "'Bricolage Grotesque',sans-serif",
                      fontWeight: 800,
                      fontSize: 17,
                      color: C.txt,
                      whiteSpace: "nowrap",
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                    }}
                  >
                    OSG{" "}
                    <span
                      style={{
                        fontFamily: "'Hanken Grotesk',sans-serif",
                        fontWeight: 500,
                        fontSize: 12,
                        color: C.txt2,
                      }}
                    >
                      OneX Smart Gold
                    </span>
                  </div>
                  <div style={{ fontSize: 11.5, fontWeight: 600, color: C.txt3, marginTop: 1, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                    OSG / WPOL · QuickSwap V2
                  </div>
                </div>
                <span
                  style={{
                    flex: "none",
                    fontSize: 11,
                    fontWeight: 700,
                    letterSpacing: ".5px",
                    color: mkt.live ? C.green : C.gold1,
                    background: mkt.live
                      ? "var(--k-rgba_70_208_138_12, rgba(70,208,138,.12))"
                      : "var(--k-rgba_233_185_73_12, rgba(233,185,73,.12))",
                    border:
                      "1px solid " +
                      (mkt.live ? "var(--k-rgba_70_208_138_35, rgba(70,208,138,.35))" : "var(--k-rgba_233_185_73_3, rgba(233,185,73,.3))"),
                    padding: "4px 9px",
                    borderRadius: 30,
                  }}
                >
                  {mkt.live ? "● LIVE" : "PRE-MARKET"}
                </span>
              </div>
              {/* 1 OSG = x POL = $y, one line, one size; shrinks to fit narrow phones */}
              <div
                ref={eqRef}
                style={{
                  display: "flex",
                  alignItems: "baseline",
                  justifyContent: "space-between",
                  gap: 6,
                  marginTop: 16,
                  fontFamily: "'Bricolage Grotesque',sans-serif",
                  fontWeight: 800,
                  fontSize: 27,
                  letterSpacing: "-.8px",
                  lineHeight: 1.1,
                  whiteSpace: "nowrap",
                  overflow: "hidden",
                }}
              >
                <span style={{ color: C.gold1 }}>1 OSG</span>
                <span style={{ color: C.txt3, fontWeight: 600 }}>=</span>
                <span style={{ color: C.txt }}>{priceTxt} POL</span>
                <span style={{ color: C.txt3, fontWeight: 600 }}>=</span>
                <span style={{ color: C.green }}>{usdTxt}</span>
              </div>
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 8,
                  marginTop: 12,
                }}
              >
                <span
                  className="mono"
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 6,
                    fontSize: 13,
                    fontWeight: 700,
                    color: _chCol,
                    background: _chBg,
                    border: "1px solid " + _chBd,
                    borderRadius: 8,
                    padding: "4px 9px",
                  }}
                >
                  {_chTxt}
                  <span style={{ fontFamily: "'Hanken Grotesk',sans-serif", fontSize: 11, fontWeight: 600, color: C.txt2 }}>
                    24h
                  </span>
                </span>
                <span style={{ fontSize: 12, color: C.txt2 }}>
                  {pol > 0 ? "1 POL ≈ $" + pol.toFixed(4) : "POL price loading…"}
                </span>
              </div>
            </div>
            )}
            {halv && halv.nextIn > 0 && !halv.stopped
              ? (function () {
                  var s = Math.max(0, Math.floor((halv.nextAt - nowMs) / 1000));
                  var pad = function (n) {
                    return n < 10 ? "0" + n : String(n);
                  };
                  var boxes = [
                    [Math.floor(s / 86400).toLocaleString("en-US"), "days"],
                    [pad(Math.floor((s % 86400) / 3600)), "hrs"],
                    [pad(Math.floor((s % 3600) / 60)), "min"],
                    [pad(s % 60), "sec"],
                  ];
                  return (
                    <div
                      style={{
                        marginTop: 12,
                        border: "1px solid var(--k-rgba_233_185_73_35, rgba(233,185,73,.35))",
                        background: "var(--k-rgba_233_185_73_06, rgba(233,185,73,.06))",
                        borderRadius: 14,
                        padding: "12px 12px 11px",
                      }}
                    >
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "baseline",
                          gap: 8,
                          fontSize: 11,
                          letterSpacing: "1.4px",
                          textTransform: "uppercase",
                          color: C.gold2,
                          fontWeight: 800,
                        }}
                      >
                        <span>Next halving</span>
                        <span
                          style={{
                            color: C.txt3,
                            letterSpacing: ".4px",
                            textTransform: "none",
                            fontWeight: 600,
                          }}
                        >
                          {new Date(halv.nextAt).toLocaleDateString("en-GB", {
                            day: "numeric",
                            month: "short",
                            year: "numeric",
                          })}
                        </span>
                      </div>
                      <div
                        style={{
                          display: "grid",
                          gridTemplateColumns: "repeat(4,minmax(0,1fr))",
                          gap: 6,
                          marginTop: 9,
                        }}
                      >
                        {boxes.map(function (b) {
                          return (
                            <div
                              key={b[1]}
                              style={{
                                background: C.bg,
                                border: "1px solid " + C.line2,
                                borderRadius: 10,
                                padding: "7px 0 6px",
                                textAlign: "center",
                              }}
                            >
                              <div
                                className="mono"
                                style={{
                                  fontSize: 21,
                                  fontWeight: 700,
                                  color: b[1] === "days" ? daysTone(Math.ceil(s / 86400)) : C.txt,
                                  fontVariantNumeric: "tabular-nums",
                                }}
                              >
                                {b[0]}
                              </div>
                              <div
                                style={{
                                  fontSize: 11,
                                  letterSpacing: "1px",
                                  color: C.txt3,
                                  textTransform: "uppercase",
                                }}
                              >
                                {b[1]}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })()
              : null}
            <div style={{ display: "grid", gridTemplateColumns: "repeat(3,minmax(0,1fr))", gap: 6, marginTop: 12 }}>
              {[
                ["Market cap", usdShort(mcapUsd)],
                ["Liquidity", usdShort(liqUsd)],
                ["Holders", holders ? Number(holders).toLocaleString("en-US") : "—"],
              ].map(function (x) {
                return (
                  <div key={x[0]} style={homeTile}>
                    <div style={homeTileK}>{x[0]}</div>
                    <div className="mono" style={homeTileV}>{x[1]}</div>
                  </div>
                );
              })}
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) minmax(0,1.05fr) minmax(0,1.2fr)", gap: 6, marginTop: 6 }}>
              <div style={homeTile}>
                <div style={homeTileK}>Circulating</div>
                <div className="mono" style={Object.assign({}, homeTileV, { color: supply && supply.circ ? C.gold1 : C.txt2 })}>
                  {supply && supply.circ ? supplyNum(supply.circ) : "—"}
                </div>
              </div>
              <div style={homeTile}>
                <div style={homeTileK}>Total supply</div>
                <div className="mono" style={homeTileV}>{supply && supply.total ? supplyNum(supply.total) : "—"}</div>
              </div>
              <div style={homeTile}>
                <div style={homeTileK}>Max supply</div>
                <div className="mono" style={homeTileV}>{OSG_MAX_SUPPLY.toLocaleString("en-US")}</div>
                <div style={{ fontSize: 11, color: C.txt2, marginTop: 2 }}>
                  {supply && supply.total ? ((supply.total / OSG_MAX_SUPPLY) * 100).toFixed(2) + "% created" : "—"}
                </div>
              </div>
            </div>
            {newHomeOn() ? null : wallet ? (
              <div style={Object.assign({}, homeTile, { marginTop: 6, padding: "9px 10px" })}>
                <div style={{ fontSize: 11, fontWeight: 700, color: C.txt2 }}>Your wallet</div>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginTop: 6 }}>
                  <div>
                    <div style={homeTileK}>OSG</div>
                    <div className="mono" style={{ fontSize: 15, fontWeight: 600, marginTop: 3, color: toneNum(data.balance, "osg") }}>
                      {isFinite(Number(data.balance)) ? fmt(data.balance) : "—"}
                    </div>
                    <div className="mono" style={{ fontSize: 11, color: C.txt2, marginTop: 2 }}>
                      {priceUsdNow > 0 ? "≈ " + usdShort(Number(data.balance) * priceUsdNow) : "≈ $ —"}
                    </div>
                  </div>
                  <div>
                    <div style={homeTileK}>POL</div>
                    <div className="mono" style={{ fontSize: 15, fontWeight: 600, marginTop: 3, color: toneNum(data.polBalance, "info") }}>
                      {isFinite(Number(data.polBalance)) ? fmt(data.polBalance) : "—"}
                    </div>
                    <div className="mono" style={{ fontSize: 11, color: C.txt2, marginTop: 2 }}>
                      {pol > 0 ? "≈ " + usdShort(Number(data.polBalance) * pol) : "≈ $ —"}
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 10,
                  marginTop: 6,
                  border: "1px dashed " + C.line2,
                  borderRadius: 12,
                  padding: "10px 12px",
                }}
              >
                <div>
                  <div style={{ fontSize: 13, fontWeight: 700, color: C.txt }}>Your wallet</div>
                  <div style={{ fontSize: 11.5, color: C.txt2, marginTop: 2 }}>Connect to see your OSG and POL</div>
                </div>
                {onConnect ? (
                  <button
                    onClick={onConnect}
                    style={{
                      flex: "none",
                      background: "transparent",
                      color: C.gold1,
                      border: "1px solid var(--k-rgba_233_185_73_35, rgba(233,185,73,.35))",
                      borderRadius: 30,
                      padding: "0 14px",
                      fontSize: 13,
                      fontWeight: 700,
                      whiteSpace: "nowrap",
                      cursor: "pointer",
                    }}
                  >
                    Connect
                  </button>
                ) : null}
              </div>
            )}
            {newHomeOn() ? null : makeLpOn(wallet) ? (
              <MakeLpCard
                key={wallet || "none"}
                C={C} wallet={wallet} polUsd={polUsd} getReadProvider={getReadProvider} onConnect={onConnect}
                onOpen={function (view) { setTab(view || "makelp"); }}
              />
            ) : (
              <button
                className="btn-gold"
                onClick={function () {
                  setTab("mining");
                }}
                style={{ marginTop: 12 }}
              >
                Start LP mining →
              </button>
            )}
          </div>
        );
      })()}

      {newHomeOn() ? <TeamJoin wallet={wallet} refParam={refParam} ensureReady={ensureReady} showToast={showToast} openTeam={function () { setTab("referral"); window.scrollTo(0, 0); }} /> : null}
      {/* OneX Wallet for Android: one link to the official download page (the APK and its SHA-256 live only there). */}
      <div className="card" style={{ marginTop: 14, padding: "14px 16px" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <img src="/onex-wallet.png" alt="" width={44} height={44} style={{ borderRadius: "50%", flex: "none" }} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontWeight: 800, fontSize: 15, color: C.txt }}>OneX Wallet for Android</div>
            <div style={{ fontSize: 12.5, color: C.txt2, marginTop: 2, lineHeight: 1.4 }}>Hold, send and swap OSG on your phone.</div>
          </div>
        </div>
        <a
          href="https://onexsmartchain.com/download"
          target="_blank"
          rel="noopener noreferrer"
          style={{ display: "flex", alignItems: "center", justifyContent: "center", minHeight: 44, marginTop: 12, textDecoration: "none", borderRadius: 12, fontWeight: 800, fontSize: 14, background: C.grad, color: "#1A1205" }}
        >
          Download from onexsmartchain.com
        </a>
      </div>

      {/* compact Reward Secured */}
      {!newHomeOn() && wallet && Number(data.storageReward) > 1 && (
        <div
          style={{
            marginTop: 10,
            background: "var(--k-rgba_70_208_138_06, rgba(70,208,138,.06))",
            border: "1px solid var(--k-rgba_70_208_138_25, rgba(70,208,138,.25))",
            borderRadius: 16,
            padding: "13px 15px",
          }}
        >
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              marginBottom: 6,
            }}
          >
            <span
              style={{ fontSize: 11, color: C.txt2, letterSpacing: ".3px" }}
            >
              {t.rewardSafe || "Reward Secured"}
            </span>
            <span
              style={{
                fontSize: 11,
                fontWeight: 700,
                color: C.green,
                background: "var(--k-rgba_70_208_138_12, rgba(70,208,138,.12))",
                border: "1px solid var(--k-rgba_70_208_138_35, rgba(70,208,138,.35))",
                padding: "3px 9px",
                borderRadius: 99,
                letterSpacing: ".4px",
              }}
            >
              {t.safeTag || "SAFE"}
            </span>
          </div>
          <div
            className="mono"
            style={{
              fontSize: 22,
              fontWeight: 700,
              color: C.green,
              letterSpacing: "-.5px",
              lineHeight: 1,
            }}
          >
            {fmt(data.storageReward, 2)}
            <span
              style={{
                fontSize: 12,
                color: C.txt2,
                fontWeight: 600,
                marginLeft: 5,
              }}
            >
              OSG
            </span>
          </div>
          <div
            style={{
              fontSize: 11,
              color: C.txt3,
              marginTop: 6,
              lineHeight: 1.4,
            }}
          >
            ⓘ{" "}
            {t.rewardSafeNote ||
              "Safe & held on-chain. Up to 500 OSG/hr mints to your wallet — keep claiming, arrives in full."}
          </div>
        </div>
      )}

      
      {newHomeOn() ? null : <TeamJoin wallet={wallet} refParam={refParam} ensureReady={ensureReady} showToast={showToast} />}
      <PoolCards wallet={wallet} oldStaked={data.staked} setTab={setTab} />
    </div>
  );
}

function Staking({
  goTo,
  wallet,
  data,
  refParam,
  actions,
  busy,
  t,
  getReadProvider,
  ensureReady,
  showToast,
}) {
  const [tab, setTab] = useState("unstake");
  const [amount, setAmount] = useState("");
  const [refInput, setRefInput] = useState("");
  useEffect(() => {
    if (refParam && isAddress(refParam)) setRefInput(refParam);
  }, [refParam]);

  /* ---- joining a team, v4.2 ----
   * Term v2 deposit() takes no referrer, so a wallet that goes straight
   * there can never have an upline -- OSGStaking writes one only on a first
   * stake made through it. register() is what binds a new member now, and it
   * has to happen BEFORE they stake anywhere.
   *
   * The sponsor is taken from the link and not editable. A bond is permanent
   * after 24 hours and cannot be moved once the wallet counts as a direct, so
   * a typed address is a mistake nobody can undo.
   */
  const sponsor = refParam && isAddress(refParam) ? refParam : null;
  const [upline, setUpline] = useState({
    loading: true,
    referrer: ZERO,
    isLegacy: false,
    exists: false,
  });
  const [reg, setReg] = useState({ ok: false, reason: "", busy: false });

  const loadUpline = useCallback(
    async function () {
      if (!wallet || !getReadProvider) {
        setUpline({
          loading: false,
          referrer: ZERO,
          isLegacy: false,
          exists: false,
        });
        return;
      }
      try {
        const p = getReadProvider();
        const lens = new Contract(
          ADDRESSES.referralLens,
          REFERRAL_LENS_ABI,
          p,
        );
        const u = await lens.uplineOf(wallet);
        setUpline({
          loading: false,
          referrer: u.referrer,
          isLegacy: Boolean(u.isLegacy),
          exists: Boolean(u.exists),
        });
        if (!u.exists && sponsor) {
          const diag = new Contract(
            ADDRESSES.referralHealth,
            REFERRAL_HEALTH_ABI,
            p,
          );
          const h = await diag.registerHealth(wallet, sponsor);
          setReg(function (s) {
            return { ...s, ok: Boolean(h.ok), reason: h.reason };
          });
        }
      } catch (e) {
        setReg(function (s) { return { ...s, ok: false, reason: "Couldn't check right now — please try again in a moment." }; });
        setUpline(function (u) {
          return { ...u, loading: false };
        });
      }
    },
    [wallet, sponsor, getReadProvider],
  );
  useEffect(
    function () {
      loadUpline();
    },
    [loadUpline],
  );

  async function doRegister() {
    if (!sponsor) return;
    const signer = await ensureReady();
    if (!signer) return;
    setReg(function (s) {
      return { ...s, busy: true };
    });
    const stage = {};
    try {
      const core = new Contract(
        ADDRESSES.referralV42,
        REFERRAL_V42_ABI,
        signer,
      );
      if (!(await sponsorCanAdd(sponsor, showToast))) return;
      showToast("Joining…");
      // Legacy transaction type, as on the claim steps. Some in-app browsers
      // do not build a valid EIP-1559 transaction, and this is the first
      // write a brand new member ever makes.
      await sendChecked(core, "register", [sponsor], stage, { type: 0 });
      showToast("✓ You are on their team");
      await loadUpline();
    } catch (e) {
      showToast("❌ " + (await txFailText(e, "Joining failed", stage.fn ? stage : null, wallet)));
    } finally {
      setReg(function (s) {
        return { ...s, busy: false };
      });
    }
  }
  const [history, setHistory] = useState(null);
  const [historyLoading, setHistoryLoading] = useState(false);   const [historyFilter, setHistoryFilter] = useState("all");
  useEffect(
    function () {
      setHistory(null);
    },
    [wallet],
  );
  useEffect(
    function () {
      if (tab !== "history" || !wallet || history) return;
      setHistoryLoading(true);
      fetch("/api/osgscan-rewards?wallet=" + wallet)
        .then(function (r) {
          return r.json();
        })
        .then(function (d) {
          setHistory(d && d.entries ? d.entries : []);
        })
        .catch(function () {
          setHistory([]);
        })
        .finally(function () {
          setHistoryLoading(false);
        });
    },
    [tab, wallet, history],
  );
  const info = data.stakingInfo;
  const hasStake = Number(data.staked) > 0;
  return (
    <div className="page">
      <div className="page-head">
        <h1>Old Stake</h1>
          <div style={{ fontSize: 12, color: C.txt3, marginTop: 4 }}>
            Closed to new deposits · claim and unstake stay open
          </div>
          <div
            className="card"
            style={{
              marginTop: 16,
              border: "1px solid var(--k-rgba_247_210_122_35, rgba(247,210,122,.35))",
              padding: "16px 16px 18px",
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 9,
                marginBottom: 10,
              }}
            >
              <span className="chip bad" style={{ textTransform: "uppercase", letterSpacing: ".09em", fontSize: 11 }}>
                Closed
              </span>
              <span style={{ fontSize: 15, fontWeight: 600 }}>
                No longer taking deposits
              </span>
            </div>
            <p
              style={{
                fontSize: 13.5,
                lineHeight: 1.62,
                color: C.txt2,
                margin: "0 0 10px",
              }}
            >
              New deposits into this older pool are closed. Your existing stake
              and rewards are untouched and fully under your control — you can
              claim and unstake here as normal, at any time.
            </p>
            <p
              style={{
                fontSize: 13.5,
                lineHeight: 1.62,
                color: C.txt2,
                margin: "0 0 14px",
              }}
            >
              Stake is where new deposits go now. Moving over is optional and
              entirely your decision.
            </p>
            <div
              style={{
                display: "flex",
                gap: 10,
                alignItems: "flex-start",
                background: C.card2,
                border: "1px dashed " + C.line2,
                borderRadius: 11,
                padding: "11px 12px",
                marginBottom: 14,
              }}
            >
              <span
                style={{
                  flex: "0 0 auto",
                  fontSize: 11,
                  letterSpacing: ".08em",
                  textTransform: "uppercase",
                  color: C.txt2,
                  border: "1px solid " + C.line2,
                  padding: "3px 7px",
                  borderRadius: 999,
                  marginTop: 1,
                  whiteSpace: "nowrap",
                }}
              >
                Coming soon
              </span>
              <span style={{ fontSize: 12.5, lineHeight: 1.6, color: C.txt3 }}>
                Flexi Stake is being built. Its terms are not settled yet, so
                please don't plan around it — it will be announced here once it
                is live.
              </span>
            </div>
            <button
              className="btn-gold"
              onClick={function () {
                if (goTo) goTo("earn");
              }}
            >
              Go to Stake
            </button>
          </div>
      </div>
      <div className="tabs2">
        {[
          
          ["unstake", t.unstakeTab],
         ["claim", t.claimTab],           ["history", t.historyTab || "History"],
        ].map(([k, l]) => (
          <button
            key={k}
            className={`tab2 ${tab === k ? "on" : ""}`}
            onClick={() => setTab(k)}
          >
            {l}
          </button>
        ))}
      </div>

      {tab === "stake" && (
        <>
          
        <div className="card">
          <div className="field">
            <div className="row">
              <label>{t.amtStake}</label>
              <span className="bal">
                {t.balance}: {fmt(data.balance)} OSG
              </span>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <input
                className="inp"
                placeholder="0.0"
                value={amount}
                inputMode="decimal"
                onChange={(e) =>
                  setAmount(e.target.value.replace(/[^0-9.]/g, ""))
                }
              />
              <button
                className="maxb"
                onClick={() =>
                  setAmount(String(data.balance).replace(/,/g, ""))
                }
              >
                MAX
              </button>
            </div>
          </div>
          {!hasStake && !upline.exists && (
            <div style={{ marginTop: 12 }}>
              <label style={{ fontSize: 12, color: C.txt2 }}>
                {t.referrerOpt}
              </label>
              <input
                className="inp-sm"
                placeholder="0x… referrer address"
                value={refInput}
                onChange={(e) => setRefInput(e.target.value.trim())}
              />
            </div>
          )}
          <div className="note" style={{ margin: "14px 0" }}>
            ⓘ {t.twoStep}
          </div>
          <button
            className="btn-gold"
            disabled={
              busy.stake ||
              !wallet ||
              (!hasStake &&
                !upline.exists &&
                !(refInput && isAddress(refInput)))
            }
            onClick={() =>
              actions.stake(
                amount,
                hasStake || upline.exists ? null : refInput,
              )
            }
          >
            {busy.stake ? (
              <span className="spin" />
            ) : (
              `${hasStake ? t.addToStake : t.stakeBtn} ${amount || "0"} OSG`
            )}
          </button>
        </div>
        </>
      )}

      {tab === "unstake" && (
        <div className="card">
          <div className="label" style={{ fontSize: 12, color: C.txt2 }}>
            {t.currentlyStaked}
          </div>
          <div
            className="big mono"
            style={{
              fontSize: 32,
              fontWeight: 600,
              color: toneNum(data.staked, "osg"),
              margin: "6px 0 16px",
            }}
          >
            {fmt(data.staked)}{" "}
            <span style={{ fontSize: 14, color: C.txt3 }}>OSG</span>
          </div>
          {!info.unstakePending ? (
            <>
              <div className="note" style={{ marginBottom: 14 }}>
                ⓘ {t.reqUnstakeInfo}
              </div>
              <button
                className="btn-danger"
                disabled={busy.unstake || !hasStake}
                onClick={actions.requestUnstake}
              >
                {busy.unstake ? <span className="spin" /> : t.requestUnstake}
              </button>
            </>
          ) : (
            <>
              <div
                className="note"
                style={{
                  marginBottom: 14,
                  color: info.canUnstakeNow ? C.green : C.red,
                  borderColor: info.canUnstakeNow
                    ? "var(--k-rgba_70_208_138_3, rgba(70,208,138,.3))"
                    : "var(--k-rgba_242_103_92_3, rgba(242,103,92,.3))",
                  background: info.canUnstakeNow
                    ? "var(--k-rgba_70_208_138_08, rgba(70,208,138,.08))"
                    : "var(--k-rgba_242_103_92_08, rgba(242,103,92,.08))",
                }}
              >
                {info.canUnstakeNow
                  ? "✅ " + t.cooldownDone
                  : "⏳ " + t.cooldownWait}
              </div>
              <div style={{ display: "flex", gap: 10 }}>
                <button
                  className="btn-gold"
                  disabled={busy.unstake || !info.canUnstakeNow}
                  onClick={actions.unstake}
                >
                  {busy.unstake ? <span className="spin" /> : t.withdrawNow}
                </button>
                <button
                  className="btn-ghost"
                  disabled={busy.cancel}
                  onClick={actions.cancelUnstake}
                  style={{ width: "auto", padding: "14px 18px" }}
                >
                  {busy.cancel ? <span className="spin" /> : t.cancel}
                </button>
              </div>
            </>
          )}
        </div>
      )}

      {tab === "claim" &&
        (function () {
          var chunkSize = 500;
          var totalPend = Number(data.claim.total) || Number(data.pending) || 0;
          var thisChunk = Number(data.claim.amount) || 0;
          var claimsLeft = totalPend > 0 ? Math.ceil(totalPend / chunkSize) : 0;
          var moreAfter = totalPend > chunkSize;
          return (
            <div className="card" style={{ textAlign: "center", padding: 24 }}>
              <div className="sec" style={{ marginBottom: 8 }}>
                {t.claimableReward}
              </div>
              <div
                className="mono"
                style={{
                  fontSize: 40,
                  fontWeight: 600,
                  color: toneNum(fmt(thisChunk, 4), "good"),
                  lineHeight: 1,
                }}
              >
                {fmt(thisChunk, 4)}
              </div>
              <div
                style={{ fontSize: 13, color: C.txt3, margin: "6px 0 12px" }}
              >
                {t.thisChunk}
              </div>

              <div style={{ display: "flex", gap: 10, marginBottom: 14 }}>
                <div
                  style={{
                    flex: 1,
                    background: C.card2,
                    border: "1px solid " + C.line,
                    borderRadius: 12,
                    padding: "10px 8px",
                  }}
                >
                  <div
                    style={{
                      fontSize: 11,
                      color: C.txt3,
                      textTransform: "uppercase",
                      letterSpacing: ".4px",
                    }}
                  >
                    {t.totalPending || "Total pending"}
                  </div>
                  <div
                    className="mono"
                    style={{
                      fontSize: 16,
                      fontWeight: 600,
                      color: toneNum(totalPend, "osg"),
                      marginTop: 4,
                    }}
                  >
                    {fmt(totalPend, 2)}
                  </div>
                </div>
                <div
                  style={{
                    flex: 1,
                    background: C.card2,
                    border: "1px solid " + C.line,
                    borderRadius: 12,
                    padding: "10px 8px",
                  }}
                >
                  <div
                    style={{
                      fontSize: 11,
                      color: C.txt3,
                      textTransform: "uppercase",
                      letterSpacing: ".4px",
                    }}
                  >
                    {t.claimsLeft || "Claims left"}
                  </div>
                  <div
                    className="mono"
                    style={{
                      fontSize: 16,
                      fontWeight: 600,
                      color: toneNum(claimsLeft, "info"),
                      marginTop: 4,
                    }}
                  >
                    {claimsLeft > 0 ? "~" + claimsLeft : "0"}
                  </div>
                </div>
              </div>

              {moreAfter && (
                <div
                  className="note"
                  style={{
                    marginBottom: 14,
                    justifyContent: "flex-start",
                    textAlign: "left",
                  }}
                >
                  ⓘ{" "}
                  {t.claimCapNote ||
                    "Up to 500 OSG mints per claim (hourly limit). Claim once, then come back in about 1 hour for the next 500. Your reward stays safe on-chain until fully claimed."}
                </div>
              )}

              {!data.claim.canClaim && data.claim.reason && (
                <div
                  className="note"
                  style={{
                    marginBottom: 14,
                    color: C.red,
                    justifyContent: "center",
                  }}
                >
                  ⓘ {data.claim.reason}
                </div>
              )}

              <button
                className="btn-gold"
                disabled={busy.claim || !data.claim.canClaim}
                onClick={actions.claim}
              >
                {busy.claim ? (
                  <span className="spin" />
                ) : (
                  (t.claimReward || "Claim Reward") +
                  (thisChunk > 0 ? " " + fmt(thisChunk, 2) + " OSG" : "")
                )}
              </button>
            </div>
          );
        })()}
      {tab === "history" && (
        <div className="card">
          <div className="sec">{t.rewardHistory || "Reward History"}</div>
          <div style={{ display: "flex", gap: 6, marginBottom: 12 }}>
            {[
              ["all", t.filterAll || "All"],
              ["staking", t.filterStaking || "Staking"],
              ["referral", t.filterReferral || "Referral"],
              ["claimed", t.filterClaimed || "Claimed"],
            ].map(function (f) {
              return (
                <button
                  key={f[0]}
                  onClick={function () {
                    setHistoryFilter(f[0]);
                  }}
                  style={{
                    flex: 1,
                    border:
                      "1px solid " +
                      (historyFilter === f[0]
                        ? "var(--k-rgba_233_185_73_5, rgba(233,185,73,.5))"
                        : "var(--k-rgba_255_255_255_12, rgba(255,255,255,.12))"),
                    background:
                      historyFilter === f[0]
                        ? "var(--k-rgba_233_185_73_12, rgba(233,185,73,.12))"
                        : "transparent",
                    color: historyFilter === f[0] ? C.gold1 : C.txt3,
                    borderRadius: 9,
                    padding: "7px 4px",
                    fontSize: 11,
                    fontWeight: 700,
                    cursor: "pointer",
                  }}
                >
                  {f[1]}
                </button>
              );
            })}
          </div>
          {!wallet ? (
            <div style={{ fontSize: 12, color: C.txt3, padding: "10px 0" }}>
              {t.connectSee}
            </div>
          ) : historyLoading ? (
            <div style={{ textAlign: "center", padding: "20px 0" }}>
              <span className="spin" />
            </div>
          ) : !history || history.length === 0 ? (
            <div style={{ fontSize: 12, color: C.txt3, padding: "10px 0" }}>
              {t.noHistory || "No reward history yet"}
            </div>
          ) : (
            (function () {
              var filtered =                 historyFilter === "all"                   ? history                   : history.filter(function (e) {                       return e.type === historyFilter;                     });               var groups = {};
              var order = [];
              filtered.forEach(function (e) {
                var d = new Date(e.ts * 1000);
                var key = d.toLocaleDateString();
                if (!groups[key]) {
                  groups[key] = { rows: [], total: 0 };
                  order.push(key);
                }
                groups[key].rows.push(e);
                if (e.type !== "claimed") groups[key].total += Number(e.amount);
              });
              var typeMeta = {
                staking: { label: "Staking Reward", color: C.blue },
                referral: { label: "Referral Reward", color: C.gold1 },
                mining: { label: "Mining Reward", color: C.purple },
                claimed: { label: "Claimed to Wallet", color: C.green },
              };
              if (order.length === 0) {                 return (                   <div                     style={{ fontSize: 12, color: C.txt3, padding: "10px 0" }}                   >                     {t.noHistoryFiltered || "No entries for this filter"}                   </div>                 );               }               return order.map(function (key) {
                var g = groups[key];
                return (
                  <div key={key} style={{ marginBottom: 16 }}>
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 8,
                        fontSize: 11,
                        fontWeight: 700,
                        letterSpacing: ".5px",
                        textTransform: "uppercase",
                        color: C.txt3,
                        marginBottom: 8,
                      }}
                    >
                      <span>{key}</span>
                      <span
                        style={{ flex: 1, height: 1, background: C.line }}
                      ></span>
                      <span
                        className="mono"
                        style={{ color: C.green, fontWeight: 700 }}
                      >
                        +{fmt(g.total, 2)} OSG
                      </span>
                    </div>
                    {g.rows.map(function (e, i) {
                      var meta = typeMeta[e.type] || {
                        label: e.type,
                        color: C.txt3,
                      };
                      var d = new Date(e.ts * 1000);
                      return (
                        <div
                          key={e.txHash + i}
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: 10,
                            padding: "8px 2px",
                            borderBottom: "1px solid " + C.line,
                          }}
                        >
                          <span
                            style={{
                              width: 8,
                              height: 8,
                              borderRadius: "50%",
                              background: meta.color,
                              flex: "none",
                            }}
                          ></span>
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <div
                              style={{
                                fontSize: 12.5,
                                fontWeight: 700,
                                color: C.txt,
                              }}
                            >
                              {meta.label}
                            </div>
                            <div
                              className="mono"
                              style={{
                                fontSize: 11,
                                color: C.txt3,
                                marginTop: 1,
                              }}
                            >
                              {d.toLocaleTimeString([], {
                                hour: "2-digit",
                                minute: "2-digit",
                              })}
                            </div>
                          </div>
                          <div
                            className="mono"
                            style={{
                              fontSize: 13,
                              fontWeight: 700,
                              color: e.type === "claimed" ? C.txt2 : C.green,
                              flex: "none",
                            }}
                          >
                            {e.type === "claimed" ? "" : "+"}
                            {fmt(e.amount, 2)}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                );
              });
            })()
          )}
          <div
            style={{
              fontSize: 11,
              color: C.txt3,
              textAlign: "center",
              marginTop: 8,
            }}
          >
            {t.historyNote || "On-chain reward events · updates on new claims"}
          </div>
        </div>
      )}
    </div>
  );
}

/* Five rank crests. Each tier keeps the same silhouette and gains one
   more piece of ornament, so a higher rank reads as bigger at a glance
   without anyone having to compare the numbers. */
const RANK_META = [
  { nm: "Bronze",   c1: "var(--k-ffe6c0, #FFE6C0)", c2: "var(--k-ce8c45, #CE8C45)", c3: "var(--k-84501b, #84501B)", c4: "var(--k-4a2b0c, #4A2B0C)", d1: "var(--k-3e2410, #3E2410)", d2: "var(--k-1e1208, #1E1208)", ink: "var(--k-2e1b06, #2E1B06)", lau: 0, cro: 0 },
  { nm: "Silver",   c1: "var(--k-ffffff, #FFFFFF)", c2: "var(--k-c9cfd8, #C9CFD8)", c3: "var(--k-767f8c, #767F8C)", c4: "var(--k-3f4652, #3F4652)", d1: "var(--k-1b2130, #1B2130)", d2: "var(--k-0c111c, #0C111C)", ink: "var(--k-1b2029, #1B2029)", lau: 0, cro: 0 },
  { nm: "Gold",     c1: "var(--k-fff3c2, #FFF3C2)", c2: "var(--k-f2c64e, #F2C64E)", c3: "var(--k-aa7c1e, #AA7C1E)", c4: "var(--k-5e420c, #5E420C)", d1: "var(--k-3c2c08, #3C2C08)", d2: "var(--k-1c1404, #1C1404)", ink: "var(--k-2a1e04, #2A1E04)", lau: 1, cro: 0 },
  { nm: "Diamond",  c1: "var(--k-edf9ff, #EDF9FF)", c2: "var(--k-6fc8ff, #6FC8FF)", c3: "var(--k-1e76c6, #1E76C6)", c4: "var(--k-0e3c6b, #0E3C6B)", d1: "var(--k-0a2a4a, #0A2A4A)", d2: "var(--k-05172b, #05172B)", ink: "var(--k-04283f, #04283F)", lau: 1, cro: 1 },
  { nm: "Platinum", c1: "var(--k-f6eaff, #F6EAFF)", c2: "var(--k-c79bef, #C79BEF)", c3: "var(--k-7a46b8, #7A46B8)", c4: "var(--k-43206e, #43206E)", d1: "var(--k-2a1240, #2A1240)", d2: "var(--k-160724, #160724)", ink: "var(--k-230c39, #230C39)", lau: 1, cro: 1 },
];

function RankBadge({ rank, size, lit }) {
  var i = Math.max(1, Math.min(5, Number(rank) || 1));
  var m = RANK_META[i - 1];
  var on = lit !== false;
  var u = "rk" + i + (on ? "a" : "b");
  return (
    <div
      style={{
        width: size, height: size, flex: "none", position: "relative",
         opacity: on ? 1 : 0.55, filter: on ? "none" : "grayscale(.85)",
      }}
    >
      <svg viewBox="0 0 104 104" style={{ width: "100%", height: "100%", display: "block", overflow: "visible" }}>
        <defs>
          <linearGradient id={"mt" + u} x1=".1" y1="0" x2=".9" y2="1">
            <stop offset="0%" stopColor={m.c1} /><stop offset="22%" stopColor={m.c2} />
            <stop offset="52%" stopColor={m.c1} /><stop offset="78%" stopColor={m.c3} />
            <stop offset="100%" stopColor={m.c4} />
          </linearGradient>
          <radialGradient id={"dk" + u} cx="50%" cy="30%" r="78%">
            <stop offset="0%" stopColor={m.d1} /><stop offset="100%" stopColor={m.d2} />
          </radialGradient>
          <linearGradient id={"rd" + u} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#E03A34" /><stop offset="100%" stopColor="#8C1111" />
          </linearGradient>
        </defs>
        <path d="M20 70 4 78l12 5-4 8 24-9z" fill={"url(#rd" + u + ")"} />
        <path d="M84 70 100 78l-12 5 4 8-24-9z" fill={"url(#rd" + u + ")"} />
        <circle cx="52" cy="50" r="40" fill="none" stroke={"url(#mt" + u + ")"} strokeWidth="8" />
        <circle cx="52" cy="50" r="35.5" fill={"url(#dk" + u + ")"} />
        <path d="M16 42a37 37 0 0 1 26-26" fill="none" stroke="#fff" strokeOpacity=".5" strokeWidth="2.4" strokeLinecap="round" />
        {m.lau === 1 && (
          <g fill={"url(#mt" + u + ")"}>
            <ellipse cx="24" cy="44" rx="4" ry="2" transform="rotate(-38 24 44)" />
            <ellipse cx="23" cy="53" rx="4" ry="2" transform="rotate(-16 23 53)" />
            <ellipse cx="25" cy="62" rx="4" ry="2" transform="rotate(8 25 62)" />
            <ellipse cx="80" cy="44" rx="4" ry="2" transform="rotate(38 80 44)" />
            <ellipse cx="81" cy="53" rx="4" ry="2" transform="rotate(16 81 53)" />
            <ellipse cx="79" cy="62" rx="4" ry="2" transform="rotate(-8 79 62)" />
          </g>
        )}
        {m.cro === 1 && (
          <g fill={"url(#mt" + u + ")"} transform="translate(52,14) scale(.9)">
            <path d="M-10.5 6 -6.2-3.2l4.6 5.4L0-6.3l1.6 8.5L6.2-3.2 10.5 6v2h-21z" />
            <circle cx="-6.2" cy="-4.9" r="1.6" /><circle cx="0" cy="-7.9" r="1.8" /><circle cx="6.2" cy="-4.9" r="1.6" />
          </g>
        )}
        <g transform="translate(52,44) scale(.052)">
          <path d="M-300-190h600l-90-120h-420z" fill={m.c1} />
          <path d="M-300-190 0 300-390-190z" fill={m.c2} />
          <path d="M300-190 0 300 390-190z" fill={m.c3} />
          <path d="M-300-190h600L0 300z" fill={m.c2} />
          <path d="M-390-190h90l-90 0z" fill={m.c3} />
          <path d="M-300-190 0 300 0-190z" fill={m.c1} opacity=".55" />
        </g>
        <path d="M12 66h80l-6 10 6 10H12l6-10z" fill={"url(#mt" + u + ")"} />
        <path d="M12 66h80l-6 10H18z" fill="#fff" opacity=".2" />
        <text x="52" y="79" textAnchor="middle" fontFamily="'Bricolage Grotesque',sans-serif"
          fontSize="12.5" fontWeight="800" fill={m.ink}>{size < 60 ? "" : m.nm.toUpperCase()}</text>
      </svg>
      <div
        style={{
          position: "absolute", left: 0, right: 0, top: size * 0.50,
          textAlign: "center", fontFamily: "'JetBrains Mono',monospace",
          fontWeight: 700, fontSize: size * 0.105, letterSpacing: ".1em",
          color: "rgba(255,255,255,.92)", textShadow: "0 1px 3px rgba(0,0,0,.8)",
        }}
      >
        {size < 60 ? "" : "R" + i}
      </div>
    </div>
  );
}

// ── Achiever card: a rank holder's own photo on a share card ──
// The photo is read only in this browser to draw the card. It is never
// uploaded, sent to an API or stored; its object URL is dropped once read.
var ACHIEVER_GREETINGS = [
  { id: "en", name: "English", text: "Congratulations" },
  { id: "mr", name: "मराठी", text: "हार्दिक अभिनंदन" },
  { id: "hi", name: "हिंदी", text: "हार्दिक बधाई" },
  { id: "kn", name: "ಕನ್ನಡ", text: "ಹಾರ್ದಿಕ ಅಭಿನಂದನೆಗಳು" },
  { id: "te", name: "తెలుగు", text: "హృదయపూర్వక అభినందనలు" },
  { id: "gu", name: "ગુજરાતી", text: "હાર્દિક અભિનંદન" },
  { id: "ta", name: "தமிழ்", text: "மனமார்ந்த வாழ்த்துகள்" },
];
function loadCardImg(src) {
  return new Promise(function (ok) {
    var im = new Image();
    im.onload = function () { ok(im); };
    im.onerror = function () { ok(null); };
    im.src = src;
  });
}
// Draws the 1080 x 1350 card. photo: an Image or null (silhouette).
// fit: { zoom 1-3, ox -1..1, oy -1..1 }.
function drawAchieverCard(cv, o) {
  var W = 1080, H = 1350, m = {};
  // A canvas cannot read CSS variables: take the plain colour out of
  // "var(--name, #colour)".
  Object.keys(RANK_META[o.rank - 1]).forEach(function (k) {
    var v = RANK_META[o.rank - 1][k];
    m[k] = typeof v === "string" ? v.replace(/^var\([^,]+,\s*(.+)\)$/, "$1") : v;
  });
  cv.width = W;
  cv.height = H;
  var x = cv.getContext("2d");
  var cx = W / 2, cy = 560, R = 280;
  x.fillStyle = m.d2;
  x.fillRect(0, 0, W, H);
  var g = x.createRadialGradient(cx, cy, 40, cx, cy, 920);
  g.addColorStop(0, m.c3);
  g.addColorStop(0.38, m.d1);
  g.addColorStop(1, m.d2);
  x.fillStyle = g;
  x.fillRect(0, 0, W, H);
  // soft light rays from the centre
  x.save();
  x.globalAlpha = 0.07;
  x.fillStyle = m.c1;
  for (var i = 0; i < 18; i++) {
    var a = (i / 18) * Math.PI * 2;
    x.beginPath();
    x.moveTo(cx, cy);
    x.arc(cx, cy, 1150, a, a + Math.PI / 36);
    x.closePath();
    x.fill();
  }
  x.restore();
  var glow = x.createRadialGradient(cx, cy, R * 0.6, cx, cy, R * 1.9);
  glow.addColorStop(0, m.c2 + "66");
  glow.addColorStop(1, m.c2 + "00");
  x.fillStyle = glow;
  x.fillRect(0, 0, W, H);
  // a few small sparkles
  var sp = [[150, 300, 9], [930, 260, 11], [110, 820, 7], [970, 760, 9], [240, 1010, 6], [860, 1040, 7], [520, 205, 5], [70, 540, 5], [1010, 520, 6]];
  x.fillStyle = m.c1;
  sp.forEach(function (s) {
    x.save();
    x.globalAlpha = 0.75;
    x.beginPath();
    x.moveTo(s[0], s[1] - s[2] * 2);
    x.quadraticCurveTo(s[0], s[1], s[0] + s[2] * 2, s[1]);
    x.quadraticCurveTo(s[0], s[1], s[0], s[1] + s[2] * 2);
    x.quadraticCurveTo(s[0], s[1], s[0] - s[2] * 2, s[1]);
    x.quadraticCurveTo(s[0], s[1], s[0], s[1] - s[2] * 2);
    x.fill();
    x.restore();
  });
  // thin gold-tinted border, inset 24px
  var rr = function (px, py, w, h, r) {
    x.beginPath();
    x.moveTo(px + r, py);
    x.arcTo(px + w, py, px + w, py + h, r);
    x.arcTo(px + w, py + h, px, py + h, r);
    x.arcTo(px, py + h, px, py, r);
    x.arcTo(px, py, px + w, py, r);
    x.closePath();
  };
  x.lineWidth = 3;
  x.strokeStyle = "rgba(233,185,73,0.6)";
  rr(24, 24, W - 48, H - 48, 36);
  x.stroke();
  // top: real logo + name
  x.font = "700 44px " + CAPTION_FONT;
  x.textBaseline = "middle";
  x.textAlign = "left";
  var tw = x.measureText("OneX Smart Gold").width, ls = 72, gx = cx - (ls + 18 + tw) / 2;
  if (o.logo) {
    x.save();
    rr(gx, 64, ls, ls, 18);
    x.clip();
    x.drawImage(o.logo, gx, 64, ls, ls);
    x.restore();
  }
  x.fillStyle = "#F7D27A";
  x.fillText("OneX Smart Gold", gx + ls + 18, 100);
  // photo circle with glow and ring
  x.save();
  x.shadowColor = m.c2;
  x.shadowBlur = 70;
  x.beginPath();
  x.arc(cx, cy, R, 0, Math.PI * 2);
  x.fillStyle = m.d2;
  x.fill();
  x.restore();
  x.save();
  x.beginPath();
  x.arc(cx, cy, R, 0, Math.PI * 2);
  x.clip();
  if (o.photo) {
    var pw = o.photo.naturalWidth, ph = o.photo.naturalHeight;
    var sc = Math.max((2 * R) / pw, (2 * R) / ph) * o.fit.zoom;
    var dw = pw * sc, dh = ph * sc;
    var mx = Math.max(0, (dw - 2 * R) / 2), my = Math.max(0, (dh - 2 * R) / 2);
    x.drawImage(o.photo, cx - dw / 2 + o.fit.ox * mx, cy - dh / 2 + o.fit.oy * my, dw, dh);
  } else {
    x.fillStyle = "rgba(255,255,255,0.08)";
    x.fillRect(cx - R, cy - R, 2 * R, 2 * R);
    x.fillStyle = "rgba(255,255,255,0.28)";
    x.beginPath();
    x.arc(cx, cy - 60, 105, 0, Math.PI * 2);
    x.fill();
    x.beginPath();
    x.ellipse(cx, cy + 230, 210, 170, 0, Math.PI, 0);
    x.fill();
  }
  x.restore();
  var ring = x.createLinearGradient(cx - R, cy - R, cx + R, cy + R);
  ring.addColorStop(0, m.c1);
  ring.addColorStop(0.5, m.c2);
  ring.addColorStop(1, m.c3);
  x.lineWidth = 14;
  x.strokeStyle = ring;
  x.beginPath();
  x.arc(cx, cy, R + 7, 0, Math.PI * 2);
  x.stroke();
  // rank badge overlapping the bottom of the circle
  if (o.badge) {
    x.save();
    x.shadowColor = "rgba(0,0,0,0.55)";
    x.shadowBlur = 30;
    x.drawImage(o.badge, cx - 180, cy + R - 190, 360, 360);
    x.restore();
  }
  // greeting, rank line, name
  x.textAlign = "center";
  var fitFont = function (txt, size, weight, maxW) {
    for (; size > 24; size -= 2) {
      x.font = weight + " " + size + "px " + CAPTION_FONT;
      if (x.measureText(txt).width <= maxW) break;
    }
    return size;
  };
  fitFont(o.greeting, 78, "700", W * 0.9);
  x.save();
  x.shadowColor = "rgba(0,0,0,0.6)";
  x.shadowBlur = 12;
  x.lineJoin = "round";
  x.lineWidth = 5;
  x.strokeStyle = "rgba(0,0,0,0.55)";
  x.strokeText(o.greeting, cx, 1088, W * 0.9);
  x.fillStyle = "#F7D27A";
  x.fillText(o.greeting, cx, 1088, W * 0.9);
  x.restore();
  var rl = "R" + o.rank + " · " + m.nm + " Achiever";
  fitFont(rl, 46, "700", W * 0.9);
  x.fillStyle = m.c1;
  x.fillText(rl, cx, 1160, W * 0.9);
  if (o.name) {
    fitFont(o.name, 48, "700", W * 0.86);
    x.fillStyle = "#FFFFFF";
    x.fillText(o.name, cx, 1224, W * 0.86);
  }
  x.font = "500 26px " + CAPTION_FONT;
  x.fillStyle = "rgba(255,255,255,0.5)";
  x.fillText("Team OSG  ·  onexsmartgold.com", cx, 1294);
}

function AchieverCard({ rank, onClose }) {
  var r = Math.max(1, Math.min(5, Number(rank) || 1));
  var startLang = (function () {
    var l = (typeof document !== "undefined" && document.documentElement.lang) || "en";
    return ACHIEVER_GREETINGS.some(function (g) { return g.id === l; }) ? l : "en";
  })();
  const [photo, setPhoto] = useState(null);
  const [photoErr, setPhotoErr] = useState("");
  const [zoom, setZoom] = useState(1);
  const [ox, setOx] = useState(0);
  const [oy, setOy] = useState(0);
  const [name, setName] = useState("");
  const [gl, setGl] = useState(startLang);
  const [art, setArt] = useState({ logo: null, badge: null });
  const [canShare] = useState(canShareImage);
  const cvRef = useRef(null);

  useEffect(function () {
    var alive = true;
    Promise.all([loadCardImg(LOGO), loadCardImg("/rank/r" + r + ".png")]).then(function (a) {
      if (alive) setArt({ logo: a[0], badge: a[1] });
    });
    return function () { alive = false; };
  }, [r]);

  useEffect(function () {
    if (!cvRef.current) return;
    var g = ACHIEVER_GREETINGS.find(function (x) { return x.id === gl; }) || ACHIEVER_GREETINGS[0];
    drawAchieverCard(cvRef.current, {
      rank: r, photo: photo, fit: { zoom: zoom, ox: ox, oy: oy },
      greeting: g.text, name: name.trim(), logo: art.logo, badge: art.badge,
    });
  }, [r, photo, zoom, ox, oy, name, gl, art]);

  var pick = function (e) {
    var f = e.target.files && e.target.files[0];
    e.target.value = "";
    if (!f) return;
    var url = URL.createObjectURL(f);
    var im = new Image();
    im.onload = function () {
      URL.revokeObjectURL(url);
      setPhoto(im);
      setPhotoErr("");
      setZoom(1); setOx(0); setOy(0);
    };
    im.onerror = function () {
      URL.revokeObjectURL(url);
      setPhoto(null);
      setPhotoErr("Photo could not be read — try another one");
    };
    im.src = url;
  };
  var cardUrl = function () {
    return cvRef.current ? cvRef.current.toDataURL("image/jpeg", 0.92) : "";
  };
  var download = function () {
    var a = document.createElement("a");
    a.href = cardUrl();
    a.download = "osg-achiever-card.jpg";
    document.body.appendChild(a);
    a.click();
    a.remove();
  };
  var lbl = { fontSize: 11.5, color: C.txt2, marginTop: 12, marginBottom: 4, display: "block" };
  var btn = { minHeight: 44, flex: 1, borderRadius: 12, fontSize: 14, fontWeight: 700, cursor: "pointer" };
  var slider = function (label, v, set, min, max, step) {
    return (
      <label style={{ display: "block", fontSize: 11, color: C.txt3, marginTop: 6 }}>
        {label}
        <input type="range" min={min} max={max} step={step} value={v} disabled={!photo}
          onChange={function (e) { set(Number(e.target.value)); }}
          style={{ display: "block", width: "100%", minHeight: 32, accentColor: RANK_META[r - 1].c2 }} />
      </label>
    );
  };
  return (
    <div role="dialog" aria-modal="true" aria-label="Achiever card"
      onClick={onClose}
      style={{ position: "fixed", inset: 0, zIndex: 1000, background: "rgba(0,0,0,0.72)", display: "flex", alignItems: "flex-end", justifyContent: "center" }}>
      <div onClick={function (e) { e.stopPropagation(); }}
        style={{ width: "100%", maxWidth: 440, maxHeight: "94vh", overflowY: "auto", overflowX: "hidden", boxSizing: "border-box", background: C.card, borderRadius: "18px 18px 0 0", padding: "14px 16px 20px" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ fontSize: 15, fontWeight: 800, color: C.txt }}>{"Achiever card · R" + r + " " + RANK_META[r - 1].nm}</div>
          <button type="button" onClick={onClose} aria-label="Close"
            style={{ minWidth: 44, minHeight: 44, background: "none", border: "none", color: C.txt2, fontSize: 20, cursor: "pointer" }}>✕</button>
        </div>
        <canvas ref={cvRef} style={{ display: "block", width: "100%", maxWidth: 300, height: "auto", aspectRatio: "1080 / 1350", borderRadius: 12, margin: "4px auto 0" }} />
        {photoErr ? <div style={{ fontSize: 12, color: "#F87171", marginTop: 8 }}>{photoErr}</div> : null}
        <label style={Object.assign({}, btn, { display: "flex", alignItems: "center", justifyContent: "center", marginTop: 12, border: "1px solid " + C.line2, color: C.gold1 })}>
          {photo ? "Choose another photo" : "Choose photo"}
          <input type="file" accept="image/*" onChange={pick} style={{ display: "none" }} />
        </label>
        <div style={{ fontSize: 11, color: C.txt3, marginTop: 6, lineHeight: 1.5 }}>
          Your photo stays on this phone. It is only used to draw the card and is never uploaded.
        </div>
        {slider("Zoom", zoom, setZoom, 1, 3, 0.01)}
        {slider("Left / Right", ox, setOx, -1, 1, 0.01)}
        {slider("Up / Down", oy, setOy, -1, 1, 0.01)}
        <span style={lbl}>Name on the card (optional)</span>
        <input type="text" maxLength={24} value={name} placeholder="Your name"
          onChange={function (e) { setName(e.target.value.slice(0, 24)); }}
          style={{ width: "100%", boxSizing: "border-box", minHeight: 44, borderRadius: 10, border: "1px solid " + C.line2, background: C.bg2, color: C.txt, padding: "0 12px", fontSize: 14 }} />
        <span style={lbl}>Greeting language</span>
        <select value={gl} onChange={function (e) { setGl(e.target.value); }}
          style={{ width: "100%", boxSizing: "border-box", minHeight: 44, borderRadius: 10, border: "1px solid " + C.line2, background: C.bg2, color: C.txt, padding: "0 10px", fontSize: 14 }}>
          {ACHIEVER_GREETINGS.map(function (g) { return <option key={g.id} value={g.id}>{g.name + " — " + g.text}</option>; })}
        </select>
        <div style={{ display: "flex", gap: 10, marginTop: 16 }}>
          <button type="button" className="btn-gold" onClick={download} style={btn}>Download</button>
          {canShare ? (
            <button type="button" onClick={function () { shareImage(cardUrl()); }}
              style={Object.assign({}, btn, { background: "none", border: "1px solid " + C.gold2, color: C.gold1 })}>Share</button>
          ) : null}
        </div>
      </div>
    </div>
  );
}
// ── Spot bonus (OSGSpotReward, live since 1 Oct 2026) ──────────────────
// The direct sponsor collects a share of every new stake their directs
// open after the start, paid from the Treasury airdrop pool. The
// contract's quote() decides every amount and every "no"; this code only
// finds the stakes to ask about.
const SPOT_ADDR = "0x7Ee98AE2BeAEf2251A8bBB3810006495F62b7C92";
const SPOT_ABI = [
  "function startAt() view returns (uint256)",
  "function paused() view returns (bool)",
  "function rateBps() view returns (uint256)",
  "function minSelfStake() view returns (uint256)",
  "function sourcesCount() view returns (uint256)",
  "function sources(uint256) view returns (address src, uint16 baseBps, bool active)",
  "function quote(address sponsor, uint256 sourceId, address staker, uint256 index) view returns (uint256 amount, uint8 reason)",
  "function sponsorStatus(address sponsor) view returns (uint256 selfStake, bool eligible, uint256 reachedAt, uint256 received)",
  "function todayLeft() view returns (uint256)",
  "function claimMany(uint256[] sourceIds, address[] stakers, uint256[] indexes) returns (uint256 total)",
];
const SPOT_SOURCE_ABI = [
  "function spotPositionCount(address user) view returns (uint256)",
  "function spotPosition(address user, uint256 index) view returns (uint256 amount, uint256 startTime, bool open)",
];
const SPOT_MAX_BATCH = 20;

// Referral v6: spot lives in OSGSpotV6 and is paid inside the referral
// pot. Settings come from the v6 core (spot()); there is no Treasury pool
// and no separate daily limit to show -- the claim test decides.
async function loadSpotStateV6(p, wallet, directs) {
  const core = new Contract(ADDRESSES.referralV6, REFERRAL_V42_ABI, p);
  const spot = new Contract(ADDRESSES.spotV6, SPOT_V6_ABI, p);
  const [cfg, self, n, stop, got, startAt, partOff, allOff] = await Promise.all([
    core.spot(), core.stakeOf(wallet), spot.sourcesCount(), spot.stopAt(wallet), spot.paidTo(wallet), spot.spotStartAt(),
    // PART_SPOT = 2. A read failure here must not hide the card.
    core.partPaused(2).catch(function () { return false; }),
    core.paused().catch(function () { return false; }),
  ]);
  const BIG = 10n ** 30n;
  const out = {
    v6: true, started: true, startAt: startAt, paused: !cfg.enabled || partOff || allOff, partial: false, rateBps: Number(cfg.rateBps), minSelf: cfg.minSelfStake,
    selfStake: self, eligible: self >= cfg.minSelfStake, reachedAt: stop, received: got,
    pool: BIG, todayLeft: BIG, items: [], total: 0n, rankRecorded: stop > 0n, blockedByRank: false,
  };
  if (out.paused || self < cfg.minSelfStake) return out;
  const ids = [];
  for (let i = 0; i < Number(n); i++) ids.push(i);
  const srcs = await Promise.all(ids.map(function (i) { return spot.sources(i); }));
  const live = [];
  srcs.forEach(function (s, i) {
    if (s.active) live.push({ id: i, c: new Contract(s.src, SPOT_SOURCE_ABI, p) });
  });
  const seen = {};
  const people = (directs || []).filter(function (a) {
    const k = String(a).toLowerCase();
    if (seen[k]) return false;
    seen[k] = true;
    return true;
  });
  const jobs = [];
  people.forEach(function (d) {
    live.forEach(function (s) {
      jobs.push((async function () {
        // One slow or failing read must not hide the whole spot card.
        try {
          const cnt = Number(await s.c.spotPositionCount(d));
          for (let k = cnt - 1; k >= 0; k--) {
            const pos = await s.c.spotPosition(d, k);
            if (pos.startTime < startAt) break;
            if (!pos.open) continue;
            const q = await spot.quote(wallet, s.id, d, k);
            if (Number(q.reason) === 0 && q.amount > 0n) {
              out.items.push({ sourceId: s.id, staker: d, index: k, amount: q.amount });
            } else if (Number(q.reason) === 6) {
              out.blockedByRank = true;
            }
          }
        } catch (e) {
          out.partial = true;
        }
      })());
    });
  });
  await Promise.all(jobs);
  out.items.sort(function (a, b) { return a.amount > b.amount ? -1 : a.amount < b.amount ? 1 : 0; });
  out.total = out.items.reduce(function (s, x) { return s + x.amount; }, 0n);
  return out;
}

async function loadSpotState(p, wallet, directs) {
  if (REF_V6) return loadSpotStateV6(p, wallet, directs);
  const spot = new Contract(SPOT_ADDR, SPOT_ABI, p);
  const tre = new Contract(ADDRESSES.treasury, ["function airdropPool() view returns (uint256)"], p);
  const [startAt, paused, rate, minSelf, n, st, pool, today] = await Promise.all([
    spot.startAt(), spot.paused(), spot.rateBps(), spot.minSelfStake(),
    spot.sourcesCount(), spot.sponsorStatus(wallet), tre.airdropPool(), spot.todayLeft(),
  ]);
  const out = {
    started: startAt > 0n, startAt: startAt, paused: paused, rateBps: Number(rate), minSelf: minSelf,
    selfStake: st.selfStake, eligible: st.eligible, reachedAt: st.reachedAt, received: st.received,
    pool: pool, todayLeft: today, items: [], total: 0n,
    rankRecorded: st.reachedAt > 0n, blockedByRank: false,
  };
  if (!out.started || st.selfStake < minSelf) return out;

  const ids = [];
  for (let i = 0; i < Number(n); i++) ids.push(i);
  const srcs = await Promise.all(ids.map(function (i) { return spot.sources(i); }));
  const live = [];
  srcs.forEach(function (s, i) {
    if (s.active) live.push({ id: i, c: new Contract(s.src, SPOT_SOURCE_ABI, p) });
  });
  const seen = {};
  const people = (directs || []).filter(function (a) {
    const k = String(a).toLowerCase();
    if (seen[k]) return false;
    seen[k] = true;
    return true;
  });

  // Walk each direct's positions newest first. Positions are appended in
  // time order, so the first one opened before the start ends the walk.
  const jobs = [];
  people.forEach(function (d) {
    live.forEach(function (s) {
      jobs.push((async function () {
        const cnt = Number(await s.c.spotPositionCount(d));
        for (let k = cnt - 1; k >= 0; k--) {
          const pos = await s.c.spotPosition(d, k);
          if (pos.startTime < startAt) break;
          if (!pos.open) continue;
          const q = await spot.quote(wallet, s.id, d, k);
          if (Number(q.reason) === 0 && q.amount > 0n) {
            out.items.push({ sourceId: s.id, staker: d, index: k, amount: q.amount });
          } else if (Number(q.reason) === 6) {
            out.blockedByRank = true;
          }
        }
      })());
    });
  });
  await Promise.all(jobs);
  out.items.sort(function (a, b) { return a.amount > b.amount ? -1 : a.amount < b.amount ? 1 : 0; });
  out.total = out.items.reduce(function (s, x) { return s + x.amount; }, 0n);
  return out;
}

function Referral({ wallet, data, showToast, getProvider, getReadProvider, ensureReady, onConnect, t }) {
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const refLink = wallet ? `${origin}/?ref=${wallet}` : "—";
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    if (!wallet) {
      showToast("⚠️ " + t.tConnFirst);
      return;
    }
    try {
      await navigator.clipboard.writeText(refLink);
    } catch {}
    setCopied(true);
    showToast("🔗 " + t.tCopied);
    setTimeout(() => setCopied(false), 1800);
  };
  const [levelStats, setLevelStats] = useState(null);
  const [levelsTruncated, setLevelsTruncated] = useState(false);
  const [pass, setPass] = useState(null);
  const [passBusy, setPassBusy] = useState(false);
    const [passQr, setPassQr] = useState(null);
  const [passNow, setPassNow] = useState(Date.now());
  const [passTick, setPassTick] = useState(0);
  useEffect(() => {
    setPassQr(null);
  }, [wallet]);
  useEffect(() => {
    if (!passQr) return;
    var id = setInterval(function () {
      setPassNow(Date.now());
    }, 1000);
    return function () {
      clearInterval(id);
    };
  }, [passQr]);
  const showPass = async () => {
    if (!pass || !pass.qualified) return;
    const signer = await ensureReady();
    if (!signer) return;
    try {
      const ts = Math.floor(Date.now() / 1000);
      const sig = await signer.signMessage("OSG-PASS|137|" + pass.batch + "|" + ts);
      // Level L keeps the code at 41 modules, so each square stays large on a
      // phone screen. The SVG stays sharp at any size, and the 4-module white
      // border is the quiet zone that QR readers need.
      const q = qrcode(0, "L");
      q.addData(("OSGPASS:2:137:" + pass.batch + ":" + ts + ":" + sig.slice(2)).toUpperCase(), "Alphanumeric");
      q.make();
      const svg = q.createSvgTag({ cellSize: 8, margin: 32, scalable: true });
      setPassQr({ src: "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg), exp: (ts + 600) * 1000 });
      setPassNow(Date.now());
    } catch (e) {
      showToast("❌ " + (e.shortMessage || e.reason || "Signature cancelled"));
    }
  };
  useEffect(() => {
    let live = true;
    setPass(null);
    setPassBusy(Boolean(wallet));
    if (!wallet) return;
    eventPassCheck(getReadProvider(), wallet).then(function (r) {
      if (!live) return;
      setPass(r);
      setPassBusy(false);
    });
    return function () {
      live = false;
    };
  }, [wallet, passTick]);
  // The upline and the direct list both used to come from old Staking, which
  // only knows the wallets bonded THERE. A member who registers in v4.2 has no
  // referrer in old Staking by construction -- register() refuses a wallet
  // that already has one -- so that reading would show a brand new member an
  // empty upline card, and would leave them off their sponsor's list while the
  // level table above already counted them.
  const [chainRows, setChainRows] = useState(null);
  const [directRows, setDirectRows] = useState(null);
  const [card, setCard] = useState(null);
  const [cardBusy, setCardBusy] = useState(false);
  // Proved rank straight from Referral v5 rankOf: the Achiever card shows this rank only.
  const [provedRank, setProvedRank] = useState(0);
  // v6 only: when the rank was last proven. Rank-gated levels stay open
  // for RANK_VALIDITY (8 days) after that.
  const [rankValidUntil, setRankValidUntil] = useState(0);
  const [achieverOpen, setAchieverOpen] = useState(false);
  useEffect(() => {
    let alive = true;
    setProvedRank(0);
    setRankValidUntil(0);
    if (!wallet || !getReadProvider) return;
    const core = new Contract(ADDRESSES.referralV42, REFERRAL_V42_ABI, getReadProvider());
    core
      .rankOf(wallet)
      .then((v) => { if (alive) setProvedRank(Number(v)); })
      .catch(() => {});
    if (REF_V6) {
      Promise.all([core.rankProvedAt(wallet), core.RANK_VALIDITY()])
        .then((v) => { if (alive) setRankValidUntil(v[0] > 0n ? Number(v[0] + v[1]) : 0); })
        .catch(() => {});
    }
    return () => { alive = false; };
  }, [wallet, card]);
// Spot bonus: what this wallet can collect from its directs' new stakes.
  const [spot, setSpot] = useState(null);
  const [spotTick, setSpotTick] = useState(0);
  useEffect(() => {
    let cancelled = false;
    if (!wallet || !directRows || !(getReadProvider || getProvider)) {
      setSpot(null);
      return;
    }
    const p = getReadProvider ? getReadProvider() : getProvider();
    loadSpotState(p, wallet, directRows.map(function (d) { return d.addr; }))
      .then(function (r) { if (!cancelled) setSpot(r); })
      .catch(function () { if (!cancelled) setSpot({ error: true }); });
    return function () {
      cancelled = true;
    };
  }, [wallet, directRows, spotTick]);
  const [openLvl, setOpenLvl] = useState(null);
  const [lvlRows, setLvlRows] = useState(null);
  const [lvlErr, setLvlErr] = useState(false);
  useEffect(() => {
    let cancelled = false;
    async function loadLevels() {
      if (!wallet || !getProvider) {
        setLevelStats(null);
        setChainRows(null);
        setDirectRows(null);
        setCard(null);
        setCardBusy(false);
        return;
      }
      setCardBusy(true);
      try {
        const p = getReadProvider ? getReadProvider() : getProvider();
        // This used to be fifteen serial rounds of getDirectReferrals plus a
        // stakeOf for every member, so a team of N cost roughly 2N calls and
        // fifteen round trips. levelSummary walks the whole tree inside one
        // eth_call and merges the legacy children with the v4.2 ones, which
        // the old loop could only do for the first tree it was given.
        const lens = new Contract(ADDRESSES.referralLens, REFERRAL_LENS_ABI, p);
        const ref = new Contract(ADDRESSES.referralV42, REFERRAL_V42_ABI, p);
        const [res, up, dir, wc, bOwed, t1, t2, t3, t4, t5] = await Promise.all([
          lens.levelSummary(wallet, 3000).catch(function () { return null; }),
          lens.uplineView(wallet),
          lens.directsView(wallet),
          walletCardOf(lens, wallet),
          ref.bonusOwed(wallet),
          ref.tiers(1), ref.tiers(2), ref.tiers(3), ref.tiers(4), ref.tiers(5),
        ]);
        // v6 levels can also need a rank; the lens rows carry directs only.
        const minRanks = REF_V6 && res
          ? await Promise.all(res.rows.map(function (_, i) {
              return ref.levels(i).then(function (x) { return Number(x.minRank); }, function () { return 0; });
            }))
          : [];
        const levels = (res ? res.rows : []).map(function (r, i) {
          return {
            minRank: minRanks[i] || 0,
            count: Number(r.members),
            staked: r.totalStake,
            // The contract's own rule for whether a member counts toward
            // this wallet's levels, rather than the old "holds anything at
            // all" test. Legacy members count permanently.
            active: Number(r.qualified),
            legacy: Number(r.legacyMembers),
                        bps: Number(r.levelBps),
            need: Number(r.directsNeeded),
            open: Boolean(r.open),
          };
        });
        if (!cancelled) {
          setLevelStats(res ? levels : null);          
          setLevelsTruncated(Boolean(res && res.truncated));
          setCard(wc);
          setCardBusy(false);
          setBonus(bOwed);
          setTiers([t1, t2, t3, t4, t5]);
          setChainRows(
            up.map(function (e) {
              return { addr: e.wallet, earning: Boolean(e.earning) };
            }),
          );
          setDirectRows(
            dir.map(function (d) {
              return {
                addr: d.wallet,
                isLegacy: Boolean(d.isLegacy),
                stake: d.stake,
              };
            }),
          );
        }
      } catch (e) {
        if (!cancelled) {
          setLevelStats(null);
          setChainRows(null);
          setDirectRows(null);
          setCard(null);
          setCardBusy(false);
          showToast("⚠️ Could not reach the network. Reload the page to try again.");
        }
      }
    }
    loadLevels();
    return function () {
      cancelled = true;
    };
  }, [wallet, getProvider, data.directReferrals]);
  
  useEffect(() => {
    let cancelled = false;
    async function loadOne() {
      if (openLvl === null || !wallet || !getProvider) {
        setLvlRows(null);
        return;
      }
      try {
        const p = getReadProvider ? getReadProvider() : getProvider();
        const lens = new Contract(ADDRESSES.referralLens, REFERRAL_LENS_ABI, p);
        const res = await lens.downlineAtLevel(wallet, openLvl + 1, 0, 50, 3000);
        if (!cancelled) {
          setLvlErr(false);
          setLvlRows(
            res.page.map(function (m) {
              return {
                addr: m.wallet,
                stake: m.stake,
                qualified: Boolean(m.qualified),
              };
            }),
          );
        }
      } catch (e) {
        if (!cancelled) { setLvlErr(true); setLvlRows([]); }
      }
    }
    loadOne();
    return function () {
      cancelled = true;
    };
  }, [openLvl, wallet, getProvider]);
  
  // Prefer the lens, which reads both trees. Fall back to the old five-slot
  // chain only while the lens call is still in flight or has failed.
  const chain = chainRows
    ? chainRows.map(function (x) {
        return x.addr;
      })
    : data.referralChain;
  const directList = directRows
    ? directRows.map(function (x) {
        return x.addr;
      })
    : data.directReferrals || [];
  const labels = Array.from({ length: 50 }, function (_, i) { return "L" + (i + 1); }),
    colors = Array.from({ length: 50 }, function (_, i) { return [C.gold1, "var(--k-c0c0c0, #C0C0C0)", "var(--k-cd7f32, #CD7F32)", C.green, C.blue][i % 5]; });
    const [claiming, setClaiming] = useState(false);
  const [bonus, setBonus] = useState(null);
  const [tiers, setTiers] = useState(null);
    // minDirectStake from chain, so the card's bars and the Prove list use the
  // same bar the contract does. 100 until read, and if the read fails.
  const [minDirect, setMinDirect] = useState(100);
  useEffect(() => {
    if (!wallet || !getProvider) return;
    var off = false;
    (async function () {
      try {
        var ref = new Contract(ADDRESSES.referralV42, REFERRAL_V42_ABI, new FallbackProvider());
        var v = Number(f18(await ref.minDirectStake()));
        if (!off && v > 0) setMinDirect(v);
      } catch (e) {}
    })();
    return function () { off = true; };
  }, [wallet]);
  async function refreshCard() {
    try {
      const p = new FallbackProvider();
      const lens = new Contract(ADDRESSES.referralLens, REFERRAL_LENS_ABI, p);
      setCard(await walletCardOf(lens, wallet));
    } catch {}
  }
    // step 6 -- engine only, no button yet.
  // refreshRank(user, directs) does not look the list up; the caller supplies
  // it. _verifiedDirectVolume reverts unless the list is strictly ascending
  // with no duplicates, every entry really is a direct of `user`, and there
  // are at most MAX_DIRECTS_PER_CALL = 50. Only directs with
  // stake >= minDirectStake count, so the same 100 filter the card's bars use.
  const [proving, setProving] = useState(false);
    // The directs list the rank calls need. refreshRank and accrueRankBonus
  // both take the SAME list, built the same way. One copy, so the two can
  // never quietly drift apart.
  function rankDirects() {
    var ok = (directRows || []).filter(function (d) {
      return Number(f18(d.stake)) >= minDirect;
    });
    // Over 50 the contract reverts TooManyAtOnce. Keep the fifty largest so
    // the volume proved is the highest this wallet can reach in one call.
    if (ok.length > 50) {
      ok = ok
        .slice()
        .sort(function (a, b) {
          return Number(f18(b.stake)) - Number(f18(a.stake));
        })
        .slice(0, 50);
    }
    // Default sort() compares text, so 0xF8.. would land before 0xa1.. and
    // the contract would revert ListMustAscendNoDuplicates. Compare BigInt.
    return ok
      .map(function (d) { return d.addr; })
      .sort(function (a, b) {
        var x = BigInt(a), y = BigInt(b);
        return x < y ? -1 : x > y ? 1 : 0;
      })
      .filter(function (a, i, arr) {
        return i === 0 || BigInt(a) !== BigInt(arr[i - 1]);
      });
  }
  async function proveRank() {
    const signer = await ensureReady();
    if (!signer) return;
    setProving(true);
    const stage = {};
    try {
            var list = rankDirects();
      if (!list.length) {
        showToast("⚠️ No direct holds " + minDirect + " OSG yet, so there is nothing to prove.");
        setProving(false);
        return;
      }
      const ref = new Contract(ADDRESSES.referralV42, REFERRAL_V42_ABI, signer);
      showToast("Proving your rank with " + list.length + " directs…");
      await sendChecked(ref, "refreshRank", [wallet, list], stage);
      showToast("🏅 Rank updated");
      await refreshCard();
    } catch (e) {
      showToast("❌ " + (await txFailText(e, "Rank update failed", stage.fn ? stage : null, wallet)));
    }
    setProving(false);
  }
    // Collecting is TWO transactions, not one. accrueRankBonus only writes
  // the earned amount into the ledger; claimBonusOwed is what actually
  // moves OSG. Same shape as claimCommission's 1/2 and 2/2.
    const [openRank, setOpenRank] = useState(0);
  const [collecting, setCollecting] = useState(false);
  async function collectBonus() {
    const signer = await ensureReady();
    if (!signer) return;
    if (Number(card.rankHoldRemaining) > 0) {
      showToast("⏳ The rank has not been held for 24 hours yet.");
      return;
    }
    setCollecting(true);
    const stage = {};
    try {
      var list = rankDirects();
      if (!list.length) {
        showToast("⚠️ No direct holds " + minDirect + " OSG yet, so the rank cannot be proved.");
        setCollecting(false);
        return;
      }
      const ref = new Contract(ADDRESSES.referralV42, REFERRAL_V42_ABI, signer);
      try {
        showToast("1/2 — Working out what the rank has earned…");
        await sendChecked(ref, "accrueRankBonus", [wallet, list], stage);
      } catch (e1) {
        // Nothing new to add is not a failure when an earlier amount is
        // still sitting unpaid — go on and collect that instead. A cancel
        // in the wallet, or a step already sent, stops here.
        if (isRejected(e1) || stage.sent || !(bonus && bonus > 0n)) throw e1;
      }
      showToast("2/2 — Moving it to your secured rewards…");
      await sendChecked(ref, "claimBonusOwed", [], stage);
      showToast("🏅 Secured — now claim it on Home");
      setBonus(await ref.bonusOwed(wallet));
      await refreshCard();
    } catch (e) {
      showToast("❌ " + (await txFailText(e, "Collect failed", stage.fn ? stage : null, wallet)));
    }
    setCollecting(false);
  }
// Collect the spot bonus. Takes as many stakes as fit in one call, the
  // pool and today's limit, tests the call first, then sends it.
  const [spotBusy, setSpotBusy] = useState(false);
  async function claimSpot() {
    if (!spot || !spot.items || !spot.items.length) return;
    const signer = await ensureReady();
    if (!signer) return;
    setSpotBusy(true);
    try {
      const room = spot.pool < spot.todayLeft ? spot.pool : spot.todayLeft;
      const pick = [];
      let sum = 0n;
      for (const x of spot.items) {
        if (pick.length >= SPOT_MAX_BATCH) break;
        if (sum + x.amount > room) continue;
        pick.push(x);
        sum += x.amount;
      }
      if (!pick.length) {
        const at0 = spot.todayLeft < spot.pool ? await poolDayResetText() : "";
        showToast(spot.todayLeft < spot.pool
          ? "⏳ Today's spot bonus limit is used up. Your bonus stays safe; collect it " + (at0 ? "after " + at0 : "tomorrow") + "."
          : "⏳ The bonus pool is being topped up. Your bonus stays safe until then.");
        setSpotBusy(false);
        return;
      }
      const a = pick.map(function (x) { return x.sourceId; });
      const b = pick.map(function (x) { return x.staker; });
      const k = pick.map(function (x) { return x.index; });
      if (REF_V6) {
        // v6: paid inside the referral pot. The test call answers for the
        // whole batch; "NoBudget" means today's spot share is used up.
        const c6 = new Contract(ADDRESSES.spotV6, SPOT_V6_ABI, signer);
        let got6;
        try {
          got6 = await c6.claimSpot.staticCall(a, b, k);
        } catch (e0) {
          const m0 = String((e0 && ((e0.revert && e0.revert.name) || e0.shortMessage || e0.reason || e0.message)) || "");
          const at1 = /NoBudget/.test(m0) ? await poolDayResetText() : "";
          showToast(/NoBudget/.test(m0)
            ? "⏳ Today's spot bonus budget is used up. Your bonus stays safe; collect it " + (at1 ? "after " + at1 : "tomorrow") + "."
            : "❌ " + (await txFailText(e0, "Spot collect failed", { addr: ADDRESSES.spotV6, abi: SPOT_V6_ABI, fn: "claimSpot", args: [a, b, k], sent: false }, wallet)));
          setSpotBusy(false);
          setSpotTick(function (n) { return n + 1; });
          return;
        }
        const gas6 = await c6.claimSpot.estimateGas(a, b, k);
        showToast("Collecting " + fmt(f18(got6), 2) + " OSG…");
        await (await c6.claimSpot(a, b, k, { gasLimit: gas6 + 900000n })).wait();
        showToast("✅ " + fmt(f18(got6), 2) + " OSG spot bonus is in your secured rewards. Press Claim on Home to bring it to your wallet.");
        setSpotBusy(false);
        setSpotTick(function (n) { return n + 1; });
        return;
      }
      const c = new Contract(SPOT_ADDR, SPOT_ABI, signer);
      const got = await c.claimMany.staticCall(a, b, k);
      if (got === 0n) {
        showToast("ℹ️ You have reached Rank 2, so these stakes no longer pay a spot bonus.");
        setSpotBusy(false);
        setSpotTick(function (n) { return n + 1; });
        return;
      }
      const gas = await c.claimMany.estimateGas(a, b, k);
      showToast("Collecting " + fmt(f18(got), 2) + " OSG…");
      await (await c.claimMany(a, b, k, { gasLimit: gas + gas / 5n + 50000n })).wait();
      showToast("✅ " + fmt(f18(got), 2) + " OSG spot bonus is in your wallet");
    } catch (e) {
      showToast("❌ " + (await txFailText(e, "Spot collect failed", null, wallet)));
    }
    setSpotBusy(false);
    setSpotTick(function (n) { return n + 1; });
  }
  // Claim all (Referral v6). One button, up to four transactions, each
  // tested first and skipped when it has nothing to do:
  //   1. accrue the rank bonus (this also keeps rank levels open 8 days)
  //   2. collect the spot bonus
  //   3. claimAll(): commission + rank bonus + task in one transaction
  //   4. mint everything secured to the wallet (RewardPool claim)
  const star = useStar(REF_V6 ? wallet : "", getReadProvider || getProvider);
  const legs = useLegs(star, wallet, getReadProvider || getProvider);
  // The new Referral page's own actions: "", "renew", "collect", "rank", "star".
  const [mineBusy, setMineBusy] = useState("");
  const revertName = function (e) { return String((e && ((e.revert && e.revert.name) || e.shortMessage || e.message)) || ""); };
  // After a rank write, wait until the read node shows it, so the Star is
  // then planned on the renewed rank.
  async function rankSeen(before) {
    const core = new Contract(ADDRESSES.referralV42, REFERRAL_V42_ABI, new FallbackProvider());
    for (let i = 0; i < 8; i++) {
      try { if ((await core.rankProvedAt(wallet)) > before) return; } catch (e) {}
      await new Promise(function (ok) { setTimeout(ok, 1000); });
    }
  }
  // Add up the rank bonus. This also renews the rank for 8 days. Returns
  // false when the contract has nothing to add; a cancel or a sent step throws.
  async function addUpRank(ref, stage, text) {
    if (!card || !(Number(card.rank) > 0) || Number(card.rankHoldRemaining) > 0) return false;
    const list = rankDirects();
    if (!list.length) return false;
    try {
      showToast(text);
      await sendChecked(ref, "accrueRankBonus", [wallet, list], stage);
      return true;
    } catch (e) {
      if (isRejected(e) || stage.sent) throw e;
      return false;
    }
  }
  async function runMine(name, failed, work) {
    const signer = await ensureReady();
    if (!signer) return;
    setMineBusy(name);
    const stage = {};
    try {
      await work(signer, stage);
    } catch (e) {
      if (/NoBudget/.test(revertName(e))) {
        const at = await poolDayResetText();
        showToast("⏳ Today's bonus budget is used up. What you are owed stays safe; collect it " + (at ? "after " + at : "tomorrow") + ".");
      } else {
        showToast("❌ " + (await txFailText(e, failed, stage.fn ? stage : null, wallet)));
      }
    }
    setMineBusy("");
    star.reload();
    legs.again();
    await refreshCard();
  }
  async function sendStar(signer, stage, choose) {
    const p = new FallbackProvider();
    const fi = await readStar(p, wallet);
    if (fi.paused) return false;
    const m = nextMove(fi, (await readLegs(p, wallet, fi)).legs);
    const pick = choose(m, fi);
    if (!pick) return false;
    showToast("Star " + pick.n + ": confirm in your wallet…");
    await sendChecked(starContract(signer), "proveStar", [pick.n, pick.use.map(function (x) { return x.addr; })], stage);
    return pick.n;
  }
  // Renew: the rank first, then the Star that rests on it.
  function renewMine(met) {
    return runMine("renew", "Renewing failed", async function (signer, stage) {
      const ref = new Contract(ADDRESSES.referralV42, REFERRAL_V42_ABI, signer);
      const had = card ? Number(card.rank) : 0;
      const before = await ref.rankProvedAt(wallet);
      let rankDone = false;
      if (had > 0 && met > 0) {
        rankDone = await addUpRank(ref, stage, "Renewing your rank…");
        // Never move to another rank here: that would restart the 24 hours.
        if (!rankDone && met === had) {
          showToast("Renewing your rank…");
          await sendChecked(ref, "refreshRank", [wallet, rankDirects()], stage);
          rankDone = true;
        }
        if (rankDone) await rankSeen(before);
      }
      const n = await sendStar(signer, stage, function (m, fi) { return m.renew || (!m.now && fi.mine.star > 0 ? m.prove : null); });
      showToast(rankDone && n ? "✅ Your rank and Star " + n + " are renewed." : rankDone ? "✅ Your rank is renewed for 8 days." : n ? "✅ Star " + n + " is renewed." : "ℹ️ Nothing can be renewed for longer right now. See Details.");
    });
  }
  function getRank(met) {
    return runMine("rank", "Rank update failed", async function (signer, stage) {
      const ref = new Contract(ADDRESSES.referralV42, REFERRAL_V42_ABI, signer);
      // A new rank restarts the clock, so bank what the old one has built up.
      const banked = await addUpRank(ref, stage, "1/2 — Adding up your rank bonus first…");
      showToast((banked ? "2/2 — " : "") + "Getting Rank " + met + "…");
      await sendChecked(ref, "refreshRank", [wallet, rankDirects()], stage);
      showToast("🏅 Rank " + met + " is yours. Its bonus starts after 24 hours.");
    });
  }
  function getStar(n) {
    return runMine("star", "The Star could not be proved", async function (signer, stage) {
      const got = await sendStar(signer, stage, function (m) { return m.prove && m.prove.n === n ? m.prove : null; });
      showToast(got ? "⭐ Star " + got + " is yours. It earns from the next day." : "ℹ️ Something changed in your legs. Open Details. Nothing was sent.");
    });
  }
  // Collect the rank and Star bonus together, to the secured rewards.
  function collectMine() {
    return runMine("collect", "Collect failed", async function (signer, stage) {
      const ref = new Contract(ADDRESSES.referralV42, REFERRAL_V42_ABI, signer);
      const added = await addUpRank(ref, stage, "Adding up your rank bonus…");
      const s = star.info;
      let starAdded = false;
      if (s && s.pending > 0n && !s.paused) {
        try {
          showToast("Adding up your Star bonus…");
          await sendChecked(starContract(signer), "collect", [], stage);
          starAdded = true;
        } catch (e) {
          if (isRejected(e) || stage.sent) throw e;
        }
      }
      const rankPart = added || (s && s.rankOwed > 0n), starPart = starAdded || (s && s.waiting > 0n);
      if (!rankPart && !starPart) {
        showToast("ℹ️ There is nothing to collect yet.");
        return;
      }
      showToast("Moving it to your secured rewards…");
      await sendChecked(ref, rankPart && starPart ? "claimAll" : rankPart ? "claimBonusOwed" : "claimAirdrop", [], stage);
      showToast("💰 Secured" + (rankPart && starPart && card && card.owed > 0n ? ", with your team commission" : "") + ". Press Claim on Home to bring it to your wallet.");
    });
  }
  const [allBusy, setAllBusy] = useState(false);
  const [allStep, setAllStep] = useState("");
  async function claimEverything() {
    const signer = await ensureReady();
    if (!signer) return;
    setAllBusy(true);
    const errMsg = function (e) { return String((e && (e.shortMessage || e.reason || e.message)) || ""); };
    const send = async function (c, fn, args, label) {
      const f = c.getFunction(fn);
      await f.staticCall(...args);
      const gas = await f.estimateGas(...args);
      setAllStep(label);
      showToast(label);
      await (await f(...args, { gasLimit: gas + 900000n })).wait();
    };
    let secured = false;
    let rankKept = false;
    try {
      const ref = new Contract(ADDRESSES.referralV42, REFERRAL_V42_ABI, signer);
      // 1. rank bonus
      if (card && Number(card.rank) > 0 && Number(card.rankHoldRemaining) === 0) {
        const list = rankDirects();
        if (list.length) {
          try {
            await send(ref, "accrueRankBonus", [wallet, list], "1/4 — Adding up your rank bonus…");
            rankKept = true;
          } catch (e) {
            if (isRejected(e)) throw e;
            /* nothing new to add yet, or the rank is not met today */
          }
        }
      }
      // 2. spot bonus
      if (spot && spot.v6 && !spot.paused && spot.items && spot.items.length && spot.selfStake >= spot.minSelf) {
        const pick = spot.items.slice(0, SPOT_MAX_BATCH);
        const c6 = new Contract(ADDRESSES.spotV6, SPOT_V6_ABI, signer);
        try {
          await send(c6, "claimSpot", [pick.map(function (x) { return x.sourceId; }), pick.map(function (x) { return x.staker; }), pick.map(function (x) { return x.index; })],
            "2/4 — Collecting your spot bonus…");
          secured = true;
        } catch (e) {
          if (isRejected(e)) throw e;
          if (/NoBudget/.test(errMsg(e) + ((e && e.revert && e.revert.name) || ""))) {
            const atS = await poolDayResetText();
            showToast("⏳ Today's spot budget is used up; the spot bonus waits until " + (atS || "tomorrow") + ".");
          }
        }
      }
      // Star bonus: added up here, paid by claimAll below
      if (star.info && star.info.pending > 0n && !star.info.paused) {
        try {
          await send(starContract(signer), "collect", [], "Adding up your Star bonus…");
        } catch (e) {
          if (isRejected(e)) throw e;
        }
      }
      // 3. commission + rank bonus + task (and Star)
      try {
        await send(ref, "claimAll", [], "3/4 — Moving commission and bonuses to your secured rewards…");
        secured = true;
      } catch (e) {
        if (isRejected(e)) throw e;
        if (/NoBudget/.test(errMsg(e) + ((e && e.revert && e.revert.name) || ""))) {
          const atR = await poolDayResetText();
          showToast("⏳ Today's referral budget is used up. What you are owed stays safe; claim again after " + (atR || "tomorrow") + ".");
        }
      }
      // 4. mint to the wallet
      const pf = await mintPreflight(signer, wallet);
      if (pf.ok && pf.owed <= 0) {
        showToast(secured ? "ℹ️ Secured. Nothing to mint right now." : "ℹ️ Nothing to claim right now.");
      } else if (pf.ok && pf.mintable <= 0) {
        showToast(
          rankKept
            ? capMsg(pf, "✅ Secured, and your rank stays active for 8 more days. Minting to your wallet waits: ")
            : secured
              ? capMsg(pf, "✅ Secured. Minting to your wallet waits: ")
              : capMsg(pf),
        );
      } else {
        const poolR = new Contract(ADDRESSES.pool, POOL_ABI, signer);
        try {
          setAllStep("4/4 — Minting OSG to your wallet…");
          showToast("4/4 — Minting OSG to your wallet…");
          await sendChecked(poolR, "claim", [], null, { type: 0 });
          showToast("💰 Claimed. The OSG is in your wallet.");
        } catch (e2) {
          showToast(await mintFailText(signer, wallet, e2));
        }
      }
    } catch (e) {
      showToast("❌ " + (await txFailText(e, "Collect failed", null, wallet)));
    }
    setAllStep("");
    setAllBusy(false);
    setSpotTick(function (n) { return n + 1; });
    star.reload();
    await refreshCard();
    try { setBonus(await new Contract(ADDRESSES.referralV42, REFERRAL_V42_ABI, new FallbackProvider()).bonusOwed(wallet)); } catch (e) {}
  }

  async function claimCommission() {
    const signer = await ensureReady();
    if (!signer) return;
    setClaiming(true);
    const stage = {};
    try {
      // Mint limits first, with the commission added: if it cannot mint
      // now, say until when, and send nothing.
      const owedNow = card ? Number(f18(card.owed)) || 0 : 0;
      const pf0 = await mintPreflight(signer, wallet, owedNow > 0 ? parseUnits(owedNow.toFixed(6), 18) : 0n);
      if (pf0.ok && !(pf0.owed > 0)) {
        showToast("ℹ️ There is no commission to collect yet.");
        return;
      }
      if (pf0.ok && !pf0.fits) {
        showToast(capMsg(pf0));
        return;
      }
      const ref = new Contract(ADDRESSES.referralV42, REFERRAL_V42_ABI, signer);
      if (owedNow > 0) {
        showToast("1/2 — Moving commission to pool…");
        await sendChecked(ref, "claimMyReferral", [], stage);
      }
      const pf = await mintPreflight(signer, wallet);
      if (pf.ok && !pf.fits) {
        showToast(pf.owed > 0 ? capMsg(pf, "✅ Secured. Minting to your wallet waits: ") : "ℹ️ Nothing to mint right now.");
        return;
      }
      showToast("2/2 — Minting OSG to wallet…");
      const poolR = new Contract(ADDRESSES.pool, POOL_ABI, signer);
      try {
        await sendChecked(poolR, "claim", [], null, { type: 0 });
      } catch (e2) {
        showToast(await mintFailText(signer, wallet, e2));
        return;
      }
      showToast("💰 Commission received");
    } catch (e) {
      showToast("❌ " + (await txFailText(e, "Collect failed", stage.fn ? stage : null, wallet)));
    } finally {
      await refreshCard();
      setClaiming(false);
    }
  }
  const passView = pass && pass.steps && (pass.qualified || pass.failed || pass.steps.some(function (x) { return !x.closed; })) && (function () {
        // Fresh white / blue card. Steps marked "hidden" in event-pass.json
        // are still checked (so a pass earned there still counts) but are not
        // listed. When the pass is ready, only the step that earned it shows.
        var PF = { blue: "#1447C8", blueD: "#0A2E8A", ink: "#0B2A6B", sub: "#5570A8", green: "#17A34A", greenD: "#0B6B30", red: "#E3262E", line: "#E3EBFA", soft: "#F7FAFF" };
        var font = 'Inter, system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif';
        var day = function (t) { return new Date(t * 1000).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" }); };
        var liveNow = pass.steps.some(function (st) { return !st.hidden && st.started && !st.closed; });
        var anyOpen = pass.steps.some(function (st) { return !st.hidden && !st.closed; });
        // While a step is live, only live steps show (upcoming ones wait for their
        // start). Closed steps drop off while another step is open or upcoming.
        var shown = pass.steps.filter(function (st) {
          if (pass.qualified) return st.qualified;
          if (st.failed) return true;
          if (st.hidden) return false;
          if (st.closed && anyOpen) return false;
          if (!st.started && liveNow) return false;
          return true;
        });
        var lastEnd = shown.reduce(function (m, st) { return Math.max(m, st.endsAt); }, 0);
        var chip = function (bg, fg, txt, extra) { return <span style={Object.assign({ fontSize: 11.5, fontWeight: 700, padding: "5px 10px", borderRadius: 999, background: bg, color: fg }, extra || {})}>{txt}</span>; };
        return (
        <div style={{ marginTop: 14, borderRadius: 22, overflow: "hidden", background: "#fff", border: "1px solid #CFE0FF", boxShadow: "0 10px 30px rgba(0,0,0,.35)", fontFamily: font }}>
          <div style={{ padding: "18px 18px 16px", background: pass.qualified ? "linear-gradient(135deg," + PF.green + "," + PF.greenD + ")" : "linear-gradient(135deg,#1E5BFF," + PF.blueD + ")", color: "#fff" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
              <div style={{ width: 44, height: 44, borderRadius: 14, background: "#fff", display: "flex", alignItems: "center", justifyContent: "center", flex: "none" }}>
                <svg viewBox="0 0 24 24" width="26" height="26"><path d="M21 16v-2l-8-5V3.5a1.5 1.5 0 0 0-3 0V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5z" fill={pass.qualified ? PF.green : PF.red} /></svg>
              </div>
              <div>
                <div style={{ fontWeight: 800, fontSize: 19, lineHeight: 1.2 }}>{pass.title}</div>
                {lastEnd > 0 && <div style={{ fontSize: 12, fontWeight: 600, color: pass.qualified ? "#CFF5DC" : "#BBD2FF", marginTop: 3 }}>{new Date((lastEnd - 1) * 1000).toLocaleDateString("en-IN", { month: "long", year: "numeric", timeZone: "Asia/Kolkata" })}</div>}
              </div>
            </div>
            <div style={{ display: "flex", gap: 6, marginTop: 12, flexWrap: "wrap" }}>
              {pass.qualified
                ? chip("rgba(255,255,255,.16)", "#fff", "✓ You qualified", { border: "1px solid rgba(255,255,255,.35)" })
                : chip(PF.green, "#fff", "Any one step is enough")}
              {!pass.qualified && lastEnd > Date.now() / 1000 && chip(PF.red, "#fff", "Closing " + day(lastEnd - 1))}
            </div>
          </div>
          <div style={{ padding: "6px 14px 14px" }}>
            {pass.image && <img src={pass.image} alt={pass.title} style={{ display: "block", width: "100%", height: "auto", marginTop: 10, filter: "drop-shadow(0 6px 10px rgba(11,42,107,.22))" }} />}
            {shown.map(function (st, i) {
              var isCount = st.kind === "directs";
              var have = Number(f18(st.total));
              var want = Number(f18(st.need));
              var left = Math.max(0, Math.ceil((st.endsAt - Date.now() / 1000) / 86400));
              var live = st.started && !st.closed;
              var label = st.label ? st.label : st.kind === "self" ? (st.lpOnly ? "Your new LP" : "Your new stake") : st.kind === "directs" ? "Directs with a pass" : (st.lpOnly ? "Directs' new LP" : "New team stake");
              var tag = st.qualified ? "✓ Done"
                : st.skipped ? "Not needed"
                : st.failed ? "Could not check"
                : !st.started ? "Starts " + day(st.startsAt)
                : st.closed ? "Closed"
                : left <= 1 ? "Ends today" : left + " days left";
              var tone = st.qualified ? "done" : st.failed ? "red" : st.closed || st.skipped ? "grey" : !st.started ? "blue" : left <= 2 ? "red" : (isCount ? "blue" : "green");
              var box = { done: ["#17A34A", "linear-gradient(180deg,#E9FAEF,#D7F4E1)"], green: [PF.green, "linear-gradient(180deg,#F0FBF4,#E3F7EA)"], red: ["#F3B7B9", "#FFF6F6"], blue: [PF.line, PF.soft], grey: ["#E2E5EC", "#F4F5F8"] }[tone];
              var accent = { done: PF.green, green: PF.green, red: PF.red, blue: PF.blue, grey: "#9AA3B5" }[tone];
              var tagStyle = { done: [PF.green, "#fff"], green: [PF.green, "#fff"], red: ["#FDE2E3", "#C21C24"], blue: ["#E3ECFF", PF.blue], grey: ["#EEF0F4", "#6B7280"] }[tone];
              var pct = Math.min(100, want ? (have / want) * 100 : 0);
              var toGo = st.qualified || have >= want ? "target met" : st.closed ? "window over" : !st.started ? "opens " + day(st.startsAt) : (isCount ? String(Math.max(0, want - have)) : fmt(Math.max(0, want - have), 0)) + " to go";
              return (
                <div key={st.batch}>
                  {i > 0 && (
                    <div style={{ display: "flex", alignItems: "center", gap: 8, margin: "10px 4px 0", color: "#9AA8C8", fontSize: 11, fontWeight: 800, letterSpacing: ".2em" }}>
                      <div style={{ flex: 1, height: 1, background: "#DDE5F3" }} />OR<div style={{ flex: 1, height: 1, background: "#DDE5F3" }} />
                    </div>
                  )}
                  <div style={{ marginTop: 10, padding: 12, borderRadius: 16, border: "1.5px solid " + box[0], background: box[1], opacity: tone === "grey" ? 0.7 : 1 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 9, minWidth: 0 }}>
                        <div style={{ width: 26, height: 26, borderRadius: "50%", background: accent, color: "#fff", fontWeight: 800, fontSize: 12.5, display: "flex", alignItems: "center", justifyContent: "center", flex: "none" }}>{st.qualified ? "✓" : String(i + 1)}</div>
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontWeight: 700, fontSize: 15, color: PF.ink, lineHeight: 1.2 }}>{label}</div>
                          <div style={{ fontSize: 11.5, fontWeight: 600, color: PF.sub, marginTop: 2 }}>{day(st.startsAt) + " – " + day(st.endsAt - 1)}</div>
                        </div>
                      </div>
                      <span style={{ fontSize: 11, fontWeight: 700, padding: "5px 9px", borderRadius: 999, whiteSpace: "nowrap", background: tagStyle[0], color: tagStyle[1] }}>{tag}</span>
                    </div>
                    <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", marginTop: 9, gap: 8 }}>
                      <div style={{ fontWeight: 800, fontSize: 22, color: PF.ink }}>
                        {isCount ? String(have) : fmt(have, 0)}{" "}
                        <span style={{ fontSize: 13, fontWeight: 700, color: "#7A8BB5" }}>{"/ " + (isCount ? String(want) + " directs" : fmt(want, 0) + " OSG")}</span>
                      </div>
                      <div style={{ fontSize: 12.5, fontWeight: 600, color: PF.sub, whiteSpace: "nowrap" }}>{toGo}</div>
                    </div>
                    <div style={{ height: 9, borderRadius: 6, background: "#E1E8F5", overflow: "hidden", marginTop: 7 }}>
                      <div style={{ height: "100%", width: pct + "%", borderRadius: 6, background: tone === "done" || tone === "green" ? "linear-gradient(90deg,#12853F,#2CC46A)" : tone === "red" ? "linear-gradient(90deg,#E3262E,#FF6A70)" : tone === "grey" ? "#9AA3B5" : "linear-gradient(90deg,#1E5BFF,#4F86FF)" }} />
                    </div>
                  </div>
                </div>
              );
            })}
            {!pass.qualified && liveNow && (function () {
              // Preview of the next pass while the current one is still running.
              var up = pass.steps.filter(function (st) { return !st.hidden && !st.started && !st.closed; });
              if (!up.length) return null;
              var from = up.reduce(function (m, st) { return Math.min(m, st.startsAt); }, Infinity);
              return (
                <div style={{ marginTop: 14, borderRadius: 16, padding: "12px 14px", background: "linear-gradient(135deg,#FFF6E0,#FFFBF0)", border: "1.5px dashed #E9B949" }}>
                  {pass.nextImage && <img src={pass.nextImage} alt={pass.nextTitle} style={{ display: "block", width: "100%", height: "auto", marginBottom: 10, filter: "drop-shadow(0 6px 10px rgba(11,42,107,.22))" }} />}
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                    <div style={{ fontWeight: 800, fontSize: 14.5, color: PF.ink }}>{"Coming next: " + (pass.nextTitle || "next pass")}</div>
                    <span style={{ fontSize: 11, fontWeight: 700, padding: "4px 9px", borderRadius: 999, background: "#E9B949", color: "#3A2600", whiteSpace: "nowrap" }}>{"Starts " + day(from)}</span>
                  </div>
                  {up.map(function (st) {
                    var isCount = st.kind === "directs";
                    var want = Number(f18(st.need));
                    var lab = st.label || (isCount ? "Directs with a pass" : "Directs' new LP");
                    return (
                      <div key={st.batch} style={{ display: "flex", justifyContent: "space-between", gap: 8, marginTop: 8, fontSize: 13, color: "#5A4A20", fontWeight: 600 }}>
                        <span>{lab + " · " + day(st.startsAt) + " – " + day(st.endsAt - 1)}</span>
                        <b style={{ color: PF.ink, whiteSpace: "nowrap" }}>{isCount ? String(want) + " directs" : fmt(want, 0) + " OSG"}</b>
                      </div>
                    );
                  })}
                  <div style={{ fontSize: 11.5, color: "#7A6630", marginTop: 8 }}>Any one is enough. Passes already earned keep counting.</div>
                </div>
              );
            })()}
            {pass.qualified && (
              <div style={{ marginTop: 12, textAlign: "center", padding: 16, borderRadius: 16, background: "linear-gradient(135deg," + PF.green + ",#0E7A36)", color: "#fff" }}>
                <div style={{ fontWeight: 800, fontSize: 20 }}>🎉 Your pass is ready</div>
                <div style={{ fontSize: 12, fontWeight: 600, opacity: 0.9, marginTop: 4 }}>Show it at the training check-in.</div>
              </div>
            )}
            {!pass.qualified && pass.failed && (
              <button onClick={function () { setPass(null); setPassTick(function (x) { return x + 1; }); }} style={{ width: "100%", marginTop: 12, padding: 12, borderRadius: 14, border: "1.5px solid " + PF.blue, background: "#fff", color: PF.blue, fontWeight: 800, fontSize: 14, fontFamily: font }}>Check again</button>
            )}
            {pass.qualified && (!passQr || passNow >= passQr.exp) && (
              <button onClick={showPass} style={{ width: "100%", marginTop: 12, padding: 13, borderRadius: 14, border: 0, background: PF.blue, color: "#fff", fontWeight: 800, fontSize: 14.5, fontFamily: font, boxShadow: "0 6px 16px rgba(20,71,200,.3)" }}>
                {passQr ? "Refresh pass" : "Show pass"}
              </button>
            )}
            {pass.qualified && passQr && passNow < passQr.exp && (
              <div style={{ textAlign: "center", marginTop: 12 }}>
                <div style={{ background: "#fff", borderRadius: 14, padding: 6, display: "inline-block", width: "min(320px, 86vw)", border: "1px solid " + PF.line }}>
                  <img src={passQr.src} alt="Event pass QR" style={{ width: "100%", height: "auto", display: "block" }} />
                </div>
                <div style={{ fontSize: 13, color: PF.sub, marginTop: 8 }}>Show this QR at entry. Turn screen brightness up.</div>
                <div style={{ fontSize: 13, color: PF.blue, fontWeight: 700, marginTop: 4 }}>
                  {"Valid for " + Math.floor((passQr.exp - passNow) / 60000) + ":" + String(Math.floor(((passQr.exp - passNow) % 60000) / 1000)).padStart(2, "0")}
                </div>
              </div>
            )}
            <div style={{ marginTop: 12, padding: "10px 12px", borderRadius: 12, background: "#F2F6FF", fontSize: 12.5, lineHeight: 1.5, color: "#3B4F7D", fontWeight: 500 }}>{pass.note || "New stake counts Term + LP, open positions only"}</div>
          </div>
        </div>
        );
      })();
  if (REF_V6 && star.on)
    return (
      <>
        <ReferralPage
          title={t.referral} wallet={wallet} card={card} cardBusy={cardBusy} tiers={tiers} directs={directRows} minDirect={minDirect}
          levels={levelStats} levelsCut={levelsTruncated} upline={chain[0] && chain[0] !== ZERO ? chain[0] : ""} spot={spot} star={star} legs={legs}
          pass={pass} passBusy={passBusy} passView={passView} onPassAgain={function () { setPass(null); setPassTick(function (x) { return x + 1; }); }}
          refLink={refLink} onCopy={copy} copied={copied} showToast={showToast}
          busy={mineBusy || (allBusy ? "all" : claiming ? "comm" : spotBusy ? "spot" : "")} step={allStep}
          members={lvlRows} membersErr={lvlErr} openLevel={openLvl} onOpenLevel={function (i) { setLvlRows(null); setOpenLvl(i); }}
          onConnect={onConnect} onRenew={renewMine} onCollect={collectMine} onCollectAll={claimEverything} onCommission={claimCommission}
          onSpot={claimSpot} onSpotRetry={function () { setSpotTick(function (n) { return n + 1; }); }}
          onGetRank={getRank} onGetStar={getStar} onAchiever={function () { setAchieverOpen(true); }} provedRank={provedRank}
        />
        {achieverOpen && provedRank >= 1 && <AchieverCard rank={Math.min(5, provedRank)} onClose={function () { setAchieverOpen(false); }} />}
      </>
    );
  return (
    <div className="page stag">
      <div className="page-head">
        <h1>{t.referral}</h1>
      </div>

      {/* While the wallet's figures are being read, hold the place of the
          cards that will appear, so the page does not jump when they land. */}
      {REF_V6 && wallet && !card && cardBusy && (
        <div aria-busy="true" aria-label="Loading your rewards">
          {[["My rewards", 300], ["Rank", 220], ["Your line", 150]].map(function (k) {
            return (
              <div className="card" key={k[0]} style={{ marginTop: 14, minHeight: k[1] }}>
                <div className="sec">{k[0]}</div>
                <div className="skel" style={{ height: 26, width: "45%", marginTop: 12 }} />
                <div className="skel" style={{ height: 44, marginTop: 14, borderRadius: 14 }} />
                <div className="skel" style={{ height: 12, width: "80%", marginTop: 14 }} />
                <div className="skel" style={{ height: 12, width: "60%", marginTop: 8 }} />
              </div>
            );
          })}
        </div>
      )}
      {REF_V6 && wallet && card && (function () {
        var commNow = Number(f18(card.owed));
        var spotNow = spot && spot.v6 && spot.total ? Number(f18(spot.total)) : 0;
        var rankNow = bonus ? Number(f18(bonus)) : 0;
        var owedNow = commNow + rankNow + spotNow;
        var hasRank = Number(card.rank) > 0;
        var rankWait = Number(card.rankHoldRemaining);
        var rankReady = hasRank && rankWait === 0;
        var anyBusy = allBusy || claiming || spotBusy || collecting;
        var canSpot = spot && spot.v6 && !spot.error && !spot.paused && spot.items && spot.items.length > 0 && spot.selfStake >= spot.minSelf;
        var spotNote = !spot
          ? "Checking your directs' new stakes…"
          : spot.error
          ? "Could not read the spot bonus right now."
          : spot.paused
          ? "Spot bonus is paused for now. Nothing is lost."
          : spot.selfStake < spot.minSelf
          ? "Keep at least " + fmt(f18(spot.minSelf), 0) + " OSG of your own stake to collect."
          : spot.items.length === 0 && (spot.rankRecorded || spot.blockedByRank)
          ? "You reached Rank 2, so new stakes no longer pay a spot bonus."
          : spot.items.length === 0
          ? "Nothing to collect yet."
          : spot.items.length + (spot.items.length === 1 ? " new stake" : " new stakes") + " ready";
        var waitTxt = function (s2) { var h = Math.floor(s2 / 3600), m = Math.floor((s2 % 3600) / 60); return h ? h + "h " + m + "m" : m + "m"; };
        var row = function (key, title, help, amount, sub, btnText, btnOn, onClick) {
          return (
            <div key={key} style={{ display: "flex", alignItems: "center", gap: 10, padding: "12px 0", borderTop: "1px solid var(--k-rgba_255_255_255_07, rgba(255,255,255,.07))" }}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 13, fontWeight: 700, color: C.txt }}>{title}</div>
                <div style={{ fontSize: 11, color: C.txt3, marginTop: 2, lineHeight: 1.5 }}>{help}</div>
                <div style={{ fontFamily: "'JetBrains Mono',monospace", fontSize: 14, marginTop: 4, color: toneNum(amount.toFixed(2), "good") }}>{fmt(amount, 2) + " OSG"}</div>
                {sub ? <div style={{ fontSize: 11, color: C.txt3, marginTop: 2 }}>{sub}</div> : null}
              </div>
              <button type="button" className="btn-ghost" style={{ width: "auto", minWidth: 96, minHeight: 44, padding: "10px 14px", fontSize: 13 }} disabled={!btnOn || anyBusy} onClick={onClick}>
                {btnText}
              </button>
            </div>
          );
        };
        return (
          <div className="card" style={{ marginTop: 14 }}>
            <div className="sec">My rewards</div>
            <div style={{ fontSize: 11, color: C.txt3 }}>Ready to collect</div>
            <div style={{ fontFamily: "'JetBrains Mono',monospace", fontSize: 20, color: toneNum(owedNow.toFixed(2), "good") }}>
              {fmt(owedNow, 2) + " OSG"}
            </div>
            <button className="btn-gold" style={{ marginTop: 12 }} disabled={anyBusy} onClick={claimEverything}>
              {allBusy ? (allStep || "Working…") : "Collect all rewards"}
            </button>
            <div style={{ fontSize: 11, color: C.txt3, marginTop: 6, marginBottom: 6, lineHeight: 1.6 }}>
              One tap collects everything below{rankReady ? " and keeps your rank active for 8 more days" : ""}. Empty ones are skipped, so you only pay gas for what moves.
            </div>
            {row("comm", "Team commission", "From your team's mining rewards.", commNow,
              "Collected so far: " + fmt(f18(card.paid), 2) + " OSG",
              claiming ? "Working…" : "Collect", commNow > 0, claimCommission)}
            {row("spot", "Spot bonus", "3% of each new LP stake by your direct members.", spotNow,
              spotNote + (spot && !spot.error ? " · Collected so far: " + fmt(f18(spot.received || 0n), 2) + " OSG" : ""),
              spotBusy ? "Working…" : spot && spot.error ? "Retry" : "Collect",
              canSpot || (spot && spot.error),
              spot && spot.error ? function () { setSpotTick(function (n) { return n + 1; }); } : claimSpot)}
            {hasRank && row("rank", "Rank bonus", "Your monthly rank reward, built up day by day.", rankNow,
              rankWait > 0 ? "Opens in " + waitTxt(rankWait) : "Collected so far: " + fmt(f18(card.bonusPaidTotal), 2) + " OSG",
              collecting ? "Working…" : "Collect", rankWait === 0 && rankNow > 0, collectBonus)}
            <div style={{ fontSize: 11.5, color: C.gold1, marginTop: 8, lineHeight: 1.6 }}>
              Collected rewards go to your Secured rewards. Press Claim on the Home tab to move them to your wallet (up to 500 OSG an hour for everyone). Collect at least once a week.
            </div>
          </div>
        );
      })()}

{!REF_V6 && wallet && directRows && (!spot || spot.error || spot.started) && (
        <div className="card" style={{ marginTop: 14 }}>
          <div className="sec">Spot bonus</div>
          {!spot ? (
            <div style={{ fontSize: 12.5, color: C.txt3 }}>Reading your spot bonus…</div>
          ) : spot.error ? (
            <div style={{ fontSize: 12.5, color: C.txt3 }}>
              Could not read the spot bonus right now.
              <button className="btn-ghost" style={{ marginTop: 8 }} onClick={function () { setSpotTick(function (t) { return t + 1; }); }}>Try again</button>
            </div>
          ) : (
            <div>
              <div style={{ display: "flex", gap: 10 }}>
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: 11, color: C.txt3 }}>To collect</div>
                  <div style={{ fontFamily: "'JetBrains Mono',monospace", fontSize: 15, color: toneNum(fmt(f18(spot.total), 2), "good") }}>
                    {fmt(f18(spot.total), 2) + " OSG"}
                  </div>
                  <div style={{ fontSize: 11, color: C.txt3, marginTop: 2 }}>
                    {spot.items.length + (spot.items.length === 1 ? " stake" : " stakes")}
                  </div>
                </div>
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: 11, color: C.txt3 }}>Received so far</div>
                  <div style={{ fontFamily: "'JetBrains Mono',monospace", fontSize: 15, color: C.txt2 }}>
                    {fmt(f18(spot.received), 2) + " OSG"}
                  </div>
                </div>
              </div>
{spot.items.length > 0 && !spot.paused && spot.selfStake >= spot.minSelf && (
                <button className="btn-gold" style={{ marginTop: 12 }} disabled={spotBusy} onClick={claimSpot}>
                  {spotBusy ? "Working…" : "Collect " + fmt(f18(spot.total), 2) + " OSG"}
                </button>
              )}
              <div style={{ fontSize: 11.5, color: C.txt3, marginTop: 10, lineHeight: 1.6 }}>
                {"You get " + (spot.rateBps / 100) + "% of every new stake your direct members open from 1 October 2026, once per stake, while it is still open. " +
                  (spot.v6 ? "It goes to your secured rewards; press Claim on Home to bring it to your wallet." : "It is paid straight to your wallet.")}
              </div>
              <div style={{ fontSize: 11.5, color: C.gold1, marginTop: 8, lineHeight: 1.6 }}>
                {spot.paused
                  ? "The spot bonus is paused for now. Nothing is lost; collect it later."
                  : spot.selfStake < spot.minSelf
                  ? "Keep at least " + fmt(f18(spot.minSelf), 0) + " OSG of your own stake to collect. You have " + fmt(f18(spot.selfStake), 0) + " OSG."
                  : spot.items.length > 0 && spot.rankRecorded
                  ? "You have reached Rank 2. Stakes opened before that can still be collected; new ones no longer pay."
                  : spot.items.length === 0 && (spot.rankRecorded || spot.blockedByRank)
                  ? "You have reached Rank 2, so new stakes no longer pay a spot bonus."
                  : spot.items.length === 0
                  ? "Nothing to collect yet."
                  : spot.pool < spot.total
                  ? "The bonus pool is being topped up. Your bonus stays safe until then."
                  : ""}
                {spot.partial ? " Some stakes could not be read just now; reload to check again." : ""}
              </div>
            </div>
          )}
        </div>
      )}

      {card && tiers && (function () {
        var bar = minDirect;
        var ok = (directRows || []).filter(function (d) {
          return Number(f18(d.stake)) >= bar;
        });
        var nDir = ok.length;
        var teamSt = ok.reduce(function (s, d) { return s + Number(f18(d.stake)); }, 0);
        var selfSt = Number(f18(card.stake));
        var have = Number(card.rank);
        var qual = 0; for (var r = 5; r > 0; r--) { var q = tiers[r - 1]; if (!q || Number(f18(q[3])) <= 0) continue; if (nDir >= Number(q[0]) && selfSt >= Number(f18(q[1])) && teamSt >= Number(f18(q[2]))) { qual = r; break; } } var nx = qual > have ? qual : have < 5 ? have + 1 : 0;
        var t = nx ? tiers[nx - 1] : null;
        var bars = t
          ? [
              { k: "Directs", a: nDir, b: Number(t[0]) },
              { k: "Your stake", a: selfSt, b: Number(f18(t[1])) },
              { k: "Direct stake", a: teamSt, b: Number(f18(t[2])) },
            ]
          : [];
        return (
          <div className="card" style={{ marginTop: 14 }}>
            <div className="sec">Rank</div>
            <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
              <RankBadge rank={have || 1} size={96} lit={have > 0} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 15.5, fontWeight: 800, color: have > 0 ? C.purple : C.txt2 }}>
                  {have > 0 ? "Rank " + have + " · " + RANK_META[have - 1].nm : "No rank yet"}
                </div>
                <div style={{ fontFamily: "'JetBrains Mono',monospace", fontSize: 11, color: C.txt3, marginTop: 3 }}>
                  {have > 0
                    ? fmt(f18(tiers[have - 1][3]), 0) + " OSG / month"
                    : "the first crest opens at Bronze"}
                </div>
              </div>
            </div>
            {provedRank >= 1 && (
              <button
                type="button"
                className="btn-gold"
                style={{ marginTop: 12, minHeight: 44 }}
                onClick={function () { setAchieverOpen(true); }}
              >
                Make my Achiever card
              </button>
            )}
            {achieverOpen && provedRank >= 1 && (
              <AchieverCard rank={Math.min(5, provedRank)} onClose={function () { setAchieverOpen(false); }} />
            )}

                        {have > 0 && (
              <div style={{ marginTop: 14, padding: "12px 14px", borderRadius: 12, background: "var(--k-rgba_255_255_255_0_035, rgba(255,255,255,0.035))" }}>
                <div style={{ fontSize: 12.5, color: C.txt2 }}>
                  {Number(card.rankHoldRemaining) > 0
                    ? "Earning starts in " + (function (s) {
                        var h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60);
                        return h ? h + "h " + m + "m" : m + "m";
                      })(Number(card.rankHoldRemaining))
                    : "Earning now"}
                </div>
                {REF_V6 && rankValidUntil > 0 && (
                  <div style={{ fontSize: 11.5, color: rankValidUntil * 1000 < Date.now() ? C.red : C.txt2, marginTop: 6, lineHeight: 1.6 }}>
                    {rankValidUntil * 1000 < Date.now()
                      ? "Your rank levels are closed until you prove your rank again."
                      : "Your rank levels stay open until " + new Date(rankValidUntil * 1000).toLocaleString() +
                        ". Collecting your bonus or pressing Keep rank active renews this for 8 days."}
                  </div>
                )}
                {REF_V6 && qual >= have && (
                  <button
                    type="button"
                    className="btn-ghost"
                    style={{ marginTop: 10, minHeight: 44 }}
                    disabled={proving}
                    onClick={proveRank}
                  >
                    {proving ? "Working…" : "Keep rank active"}
                  </button>
                )}
                <div style={{ fontSize: 11.5, color: C.txt3, marginTop: 6, lineHeight: 1.6 }}>
                  A rank earns nothing for its first 24 hours. After that it
                  builds day by day at the rate above, and proving a new rank
                  before you have collected starts the 24 hours again.
                </div>
                <div style={{ fontSize: 11.5, color: C.gold1, marginTop: 8, lineHeight: 1.6 }}>
                  Collect at least once a week. Only the last 7 days are ever
                  paid — anything older than that is lost, not saved up.
                </div>
                <div style={{ fontSize: 11.5, color: C.txt3, marginTop: 8, lineHeight: 1.6 }}>
                  Collecting moves the OSG into your secured rewards, not
                  straight to your wallet. Press Claim on the Home tab to bring
                  it across — it arrives in full, up to 500 OSG an hour.
                </div>                
                <div style={{ display: "flex", gap: 10, marginTop: 10 }}>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: 11, color: C.txt3 }}>Built up</div>
                    <div style={{ fontFamily: "'JetBrains Mono',monospace", fontSize: 13.5, color: C.gold1 }}>
                      {bonus === null ? "—" : fmt(f18(bonus), 2)}
                    </div>
                  </div>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: 11, color: C.txt3 }}>Secured so far</div>
                    <div style={{ fontFamily: "'JetBrains Mono',monospace", fontSize: 13.5, color: C.txt2 }}>
                      {fmt(f18(card.bonusPaidTotal), 2)}
                    </div>
                  </div>
                </div>
                {REF_V6 ? (
                  <div style={{ fontSize: 11.5, color: C.gold1, marginTop: 10 }}>Collect your rank bonus in My rewards at the top of this page.</div>
                ) : (
                <button
                  className="btn-gold"
                  style={{ marginTop: 12 }}
                  disabled={collecting || Number(card.rankHoldRemaining) > 0}
                  onClick={collectBonus}
                >
                  {collecting
                    ? "Working…"
                    : Number(card.rankHoldRemaining) > 0
                    ? "Collect — opens in " + (function (s) {
                        var h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60);
                        return h ? h + "h " + m + "m" : m + "m";
                      })(Number(card.rankHoldRemaining))
                    : "Collect rank bonus"}
                </button>
                )}
              </div>
            )}
            {t && (
              <div style={{ marginTop: 14 }}>
                <div style={{ fontSize: 12.5, color: C.txt2, marginBottom: 2 }}>
                  {bars.every(function (x) { return x.a >= x.b; }) ? "Ready for " : "Next — "}<b style={{ color: C.purple }}>{RANK_META[nx - 1].nm}</b>
                  {", " + fmt(f18(t[3]), 0) + " OSG / month"}
                </div>
                {bars.map(function (x, k) {
                  var pc = x.b > 0 ? Math.min(100, (x.a / x.b) * 100) : 100;
                  return (
                    <div key={k} style={{ marginTop: 11 }}>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", fontFamily: "'JetBrains Mono',monospace", fontSize: 11 }}>
                        <span style={{ color: C.txt3 }}>{x.k}</span>
                        <span style={{ color: C.txt }}>
                          {fmt(x.a, 0)} <span style={{ color: C.txt3 }}>/ {fmt(x.b, 0)}</span>
                        </span>
                      </div>
                      <div style={{ height: 6, background: "var(--k-rgba_255_255_255_06, rgba(255,255,255,.06))", borderRadius: 99, overflow: "hidden", marginTop: 5 }}>
                        <div style={{ height: "100%", width: pc + "%", borderRadius: 99, background: pc >= 100 ? C.green : C.gold1 }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

                        {have > 0 && Number(card.rankHoldRemaining) === 0 && t &&
              bars.every(function (x) { return x.a >= x.b; }) && (
              <div style={{ fontSize: 11.5, color: C.gold1, marginTop: 12, lineHeight: 1.6 }}>
                Collect your bonus first. Proving a new rank now starts the 24
                hours again, and whatever has built up since is given up.
              </div>
            )}
            {t && bars.every(function (x) { return x.a >= x.b; }) && (
              <button
                className="btn-gold"
                style={{ marginTop: 14 }}
                disabled={proving}
                onClick={proveRank}
              >
                {proving ? "Working…" : "Prove rank — claim " + RANK_META[nx - 1].nm}
              </button>
            )}
                        <div style={{ marginTop: 16, borderTop: "1px solid var(--k-rgba_255_255_255_07, rgba(255,255,255,.07))", paddingTop: 13 }}>
              <div style={{ fontFamily: "'JetBrains Mono',monospace", fontSize: 11, letterSpacing: 2.2, color: C.txt3, marginBottom: 4 }}>
                THE LADDER
              </div>
              {RANK_META.map(function (m, i) {
                var r = i + 1;
                var q = tiers[i];
                if (!q || Number(f18(q[3])) <= 0) return null;
                var open = openRank === r;
                var done = have >= r;
                var rows = [
                  { k: "Directs", a: nDir, b: Number(q[0]) },
                  { k: "Your stake", a: selfSt, b: Number(f18(q[1])) },
                  { k: "Direct stake", a: teamSt, b: Number(f18(q[2])) },
                ];
                return (
                  <div key={r} style={{ borderTop: i ? "1px solid var(--k-rgba_255_255_255_05, rgba(255,255,255,.05))" : "none" }}>
                    <div
                      onClick={function () { setOpenRank(open ? 0 : r); }}
                      style={{ display: "flex", alignItems: "center", gap: 10, padding: "9px 0", cursor: "pointer" }}
                    >
                      <RankBadge rank={r} size={30} lit={done} />
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontSize: 12.5, fontWeight: 700, color: done ? C.purple : C.txt2 }}>
                          {"R" + r + " · " + m.nm}
                        </div>
                        <div style={{ fontFamily: "'JetBrains Mono',monospace", fontSize: 11, color: C.txt3 }}>
                          {fmt(f18(q[3]), 0) + " OSG / month"}
                        </div>
                      </div>
                      <span style={{ fontFamily: "'JetBrains Mono',monospace", fontSize: done ? 10 : 16, lineHeight: 1, color: have === r ? C.purple : done ? C.txt3 : C.txt2 }}>
                        {have === r ? "now" : done ? "passed" : open ? "▾" : "▸"}
                      </span>
                    </div>
                    {open && (
                      <div style={{ paddingBottom: 11 }}>
                        {rows.map(function (x, k) {
                          return (
                            <div key={k} style={{ display: "flex", justifyContent: "space-between", fontFamily: "'JetBrains Mono',monospace", fontSize: 11, marginTop: 4 }}>
                              <span style={{ color: C.txt3 }}>{x.k}</span>
                              <span style={{ color: x.a >= x.b ? C.green : C.txt2 }}>
                                {fmt(x.a, 0)} <span style={{ color: C.txt3 }}>/ {fmt(x.b, 0)}</span>
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
            
            <div style={{ fontSize: 11.5, color: C.txt3, marginTop: 12, lineHeight: 1.6 }}>
              Only directs holding at least {bar} OSG count, and only their own
              stake counts toward the rank — the rest of your team does not.
              Proving a rank means submitting your own list of directs.
            </div>
          </div>
        );
      })()}
      {pass && pass.error && (
        <div className="card" style={{ marginTop: 14 }}>
          <div className="sec">Event pass</div>
          <div style={{ fontSize: 13, color: C.txt2, marginTop: 6 }}>Could not check your pass. The network was slow.</div>
          <button className="btn-gold" onClick={function () { setPass(null); setPassTick(function (x) { return x + 1; }); }} style={{ width: "100%", marginTop: 12 }}>Check again</button>
        </div>
      )}
      {passView}

            {card && (
        <div className="card" style={{ marginTop: 14 }}>
          <div className="sec">Your line</div>
          <div className="mini-grid">
            <div className={miniCls(card.directsForLevels, "team")}>
              <div className="k">Direct referrals</div>
              <div className="vv">{String(card.directsForLevels)}</div>
            </div>
            <div className={miniCls(card.levelsOpen, "team")}>
              <div className="k">Levels open</div>
              <div className="vv">
                {String(card.levelsOpen)}
                <span style={{ fontSize: 13, color: C.txt3 }}>{" of " + refLevels()}</span>
              </div>
            </div>
            <div className={miniCls(card.activeBps, "osg")}>
              <div className="k">Your share</div>
              <div className="vv" style={{ color: toneNum(card.activeBps, "osg") }}>
                {(Number(card.activeBps) / 100).toFixed(1)} %
              </div>
            </div>
            <div className={miniCls(f18(card.volume), "info")}>
              <div className="k">Volume introduced</div>
              <div className="vv">{fmt(f18(card.volume), 2)}</div>
            </div>
          </div>
          {Number(card.levelsOpen) < refLevels() && (function () {
            // The next level's own condition from the chain (levelSummary),
            // falling back to the v5 rule "level L needs L directs".
            var L = Number(card.levelsOpen) + 1;
            var row = levelStats && levelStats[L - 1];
            var more = (row ? row.need : L) - Number(card.directsForLevels);
            return (
              <div style={{ fontSize: 12.5, color: C.gold1, marginTop: 12 }}>
                {more > 0
                  ? "🔓 " + more + " more direct" + (more === 1 ? "" : "s") + " opens level " + L
                  : "🔓 Level " + L + " opens with a higher rank — prove your rank below"}
              </div>
            );
          })()}
        </div>
      )}
            {card && !REF_V6 && (
        <div className="card" style={{ marginTop: 14 }}>
          <div className="sec">Commission</div>
          <div className="mini-grid">
            <div className={miniCls(fmt(f18(card.owed), 4), "good")}>
              <div className="k">Waiting</div>
              <div className="vv" style={{ color: toneNum(fmt(f18(card.owed), 4), "good") }}>
                {fmt(f18(card.owed), 4)}
              </div>
            </div>
            <div className="mini">
              <div className="k">Already taken</div>
              <div className="vv">{fmt(f18(card.paid), 4)}</div>
            </div>
          </div>
          <button
            className="btn-gold"
            style={{ marginTop: 12 }}
            disabled={Number(f18(card.owed)) <= 0 || claiming}
            onClick={claimCommission}
          >
            {claiming ? "Working…" : "Claim commission"}
          </button>
          <div style={{ fontSize: 11.5, color: C.txt3, marginTop: 10, lineHeight: 1.6 }}>
            Commission comes from the referral budget, not from what your
            downline earns. Their amount is untouched.
          </div>
        </div>
      )}
                 
      <div className="card" style={{ marginTop: 14 }}>
        <div className="sec">{t.yourRefLink}</div>
        <div className="ref-link">
          <div className="code">{refLink}</div>
          <button className="copy-btn" onClick={copy}>
            {copied ? "✓" : "🔗"} {t.copy}
          </button>
        </div>
        <div
          style={{ fontSize: 11, color: C.txt3, marginTop: 8, lineHeight: 1.5 }}
        >
          {t.shareLink}
        </div>
      </div>
      <div className="card" style={{ marginTop: 14 }}>
        <div className="sec">{t.upline}</div>
        {chain
          .slice(0, 1)
          .map((addr, i) => ({ addr, i }))
          .filter(function (x) {
            return x.addr && x.addr !== ZERO;
          })
          .map(function (x) {
            var addr = x.addr,
              i = x.i;
            return (
              <div className="lvl" key={i}>
                <div
                  className="n"
                  style={{
                    color: colors[i],
                    borderColor: colors[i] + "55",
                    background: colors[i] + "18",
                  }}
                >
                  {labels[i]}                  
                </div>
                <span
                  className="ad"
                  style={{ color: addr && addr !== ZERO ? C.blue : C.txt3 }}
                >
                  {addr && addr !== ZERO ? short(addr) : t.empty}
                </span>
              </div>
            );
          })}
      </div>
      <div className="card" style={{ marginTop: 14 }}>
        <div className="sec">{t.yourTeam || "Your Team"}</div>
        {levelStats && (
          <div className="card" style={{ marginTop: 14 }}>
            <div className="sec">{t.teamSummary || "Team Summary"}</div>
            <div className="stat-grid">
              <Stat
                label={t.teamSize || "Team Size"}
                value={String(
                  levelStats.reduce(function (s, l) {
                    return s + l.count;
                  }, 0),
                )}
                sub={refLevels() + " Levels"}
                accent={C.purple}
              />
              <Stat
                label={t.teamStaked || "Team Staked"}
                value={fmt(
                  f18(
                    levelStats.reduce(function (s, l) {
                      return s + l.staked;
                    }, 0n),
                  ),
                )}
                sub="OSG"
                accent={C.purple}
              />
            </div>
            {levelsTruncated && (
              <div className="note" style={{ marginTop: 12 }}>
                <span>⚠️</span>
                <span>
                  Your team is larger than one read can return — these figures
                  are partial.
                </span>
              </div>
            )}
          </div>
        )}
        {levelStats &&
          levelStats.map(function (lvl, i) {
            return (
              <div
                className="card"
                style={{ marginTop: 14, cursor: "pointer" }}
                key={"lvl" + i}
                onClick={function () {
                  setOpenLvl(openLvl === i ? null : i);
                }}
              >
                <div className="sec" style={{ color: colors[i] }}>
                  {labels[i]}
                 <span style={{ float: "right", fontWeight: 400, letterSpacing: 0, textTransform: "none", color: lvl.open ? C.gold1 : C.txt3 }}>
                    {(lvl.bps / 100).toFixed(1)} %{lvl.open ? "" : " · locked"} {openLvl === i ? "🔼" : "🔽"}
                  </span>
                </div>
                <div
                  className="stat-grid"
                  style={{ gridTemplateColumns: "1fr 1fr 1fr" }}
                >
                  <Stat
                    label={t.members || "Members"}
                    value={String(lvl.count)}
                    accent={colors[i]}
                  />
                  <Stat
                    label={t.staked2 || "Staked"}
                    value={fmt(f18(lvl.staked))}
                    sub="OSG"
                    accent={colors[i]}
                  />
                  <Stat
                    label={t.active || "Active"}
                    value={lvl.active + "/" + lvl.count}
                    accent={C.green}
                  />
                </div>
                                {!lvl.open && (
                  <div style={{ fontSize: 12, color: C.txt3, marginTop: 10 }}>
                    {"🔒 " + lvl.need + " direct" + (lvl.need === 1 ? "" : "s") +
                      (lvl.minRank ? " and Rank " + lvl.minRank + " (proved in the last 8 days)" : "") +
                      " needed to open this level"}
                  </div>
                )}
                                {openLvl === i && (
                  <div style={{ marginTop: 12, borderTop: "1px solid " + C.line, paddingTop: 10 }}>
                    {lvlRows === null && (
                      <div style={{ fontSize: 12, color: C.txt3 }}>Loading…</div>
                    )}
                    {lvlRows !== null && lvlRows.length === 0 && (
                      <div style={{ fontSize: 12, color: lvlErr ? C.gold1 : C.txt3 }}>{lvlErr ? "Could not load — tap the level again" : "No one on this level yet"}</div>
                    )}
                    {lvlRows !== null &&
                      lvlRows.map(function (m, k) {
                        return (
                          <div
                            key={"m" + k}
                            style={{ display: "flex", justifyContent: "space-between", fontSize: 12.5, padding: "6px 0", color: m.qualified ? C.txt : C.txt3 }}
                          >
                            <span>{short(m.addr)}</span>
                            <span>{fmt(f18(m.stake), 2)} OSG{m.qualified ? "" : " · inactive"}</span>
                          </div>
                        );
                      })}
                  </div>
                )}
              </div>
            );
          })}
      </div>
      <div className="card" style={{ marginTop: 14 }}>
        <div className="sec">
          {t.yourReferralsTitle || "Your Referrals"}
          {directList.filter(function (a) {
            return a && a !== ZERO;
          }).length
            ? " · " +
              directList.filter(function (a) {
                return a && a !== ZERO;
              }).length
            : ""}
        </div>
        {directList.filter(function (a) {
          return a && a !== ZERO;
        }).length === 0 ? (
          <div
            style={{
              fontSize: 12,
              color: C.txt3,
              padding: "6px 0",
              lineHeight: 1.5,
            }}
          >
            {t.noReferralsYet ||
              "No one has joined with your link yet. Share it to grow your team!"}
          </div>
        ) : (
          directList
            .filter(function (a) {
              return a && a !== ZERO;
            })
            .map(function (addr, i) {
              return (
                <div className="lvl" key={addr + i}>
                  <div
                    className="n"
                    style={{
                      color: C.green,
                      borderColor: "var(--k-green-33, rgba(70,208,138,.33))",
                      background: "var(--k-green-09, rgba(70,208,138,.09))",
                    }}
                  >
                    {i + 1}
                  </div>
                  <a
                    className="ad"
                    href={"https://polygonscan.com/address/" + addr}
                    target="_blank"
                    rel="noreferrer"
                    style={{ color: C.gold1, textDecoration: "none" }}
                  >
                    {short(addr)} ↗️
                  </a>
                </div>
              );
            })
        )}
      </div>
    </div>
  );
}

function P2PPanel({ wallet, network, getProvider, ensureReady, showToast, t, poolRate, polUsd }) {
  const [book, setBook] = useState({
    buys: [],
    sells: [],
    myOrders: [],
    lastTrade: null,
  });
  const [cancelBusyId, setCancelBusyId] = useState(null);
  const [acceptBusyId, setAcceptBusyId] = useState(null);
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [acceptAmount, setAcceptAmount] = useState("");
  const [minBase, setMinBase] = useState(0);
  const [bookError, setBookError] = useState(false);
  const [bookLoaded, setBookLoaded] = useState(false);
  const [bal, setBal] = useState({ osg: 0, pol: 0, locked: 0 }); const prevRateRef = useRef(0); const [rateDir, setRateDir] = useState(0); useEffect(function(){ if (poolRate > 0) { if (prevRateRef.current > 0 && poolRate !== prevRateRef.current) setRateDir(poolRate > prevRateRef.current ? 1 : -1); prevRateRef.current = poolRate; } }, [poolRate]);
  const p2pProviderRef = useRef(null);
   if (!p2pProviderRef.current) {
    p2pProviderRef.current = new FallbackProvider(
      RPC_URLS.map(function (u) {
        return { provider: new JsonRpcProvider(u, 137, { staticNetwork: true, batchMaxCount: 3 }), priority: 1, stallTimeout: 2000 };
      }),
      137,
      { quorum: 1 },
    );
  }

  /* v3 runs two markets: 1 = OSG/POL, 2 = OSG/USDT. This panel still shows
   * pair 1 only. The pair switcher belongs to the new book UI, not here, and
   * pair 2's book is nearly empty -- defaulting to it would show a blank. */
  const [PAIR_ID, setPairId] = useState(1);
  const [quoteSym, setQuoteSym] = useState("POL");

  const loadBook = useCallback(async () => {
    try {
      const p = p2pProviderRef.current;
      const c = new Contract(ADDRESSES.p2pExchange, P2P_ABI, p);

      /* Decimals come from the pair, never from an assumption.
       *   price  = quote smallest units per ONE WHOLE base token
       *   shown  = price / 10**quoteDec        -> 0.13 POL, 0.10 USDT
       *   cost   = baseAmount * price / 10**baseDec, in quote smallest units
       * On pair 1 both decimals are 18, which is exactly what v2's
       * PRICE_SCALE was, so no POL figure on screen changes. On pair 2 the
       * cost divisor is still 1e18 (OSG's) while the price is denominated in
       * 6-decimal USDT -- which is why these two must be read separately. */
      const pair = await c.pairs(PAIR_ID);
      const quoteUnit = Math.pow(10, Number(pair.quoteDec));
      setQuoteSym(String(pair.quote) === ZERO ? "POL" : "USDT");
      setMinBase(Number(formatUnits(pair.minBase, 18)));
      if (wallet) {
        const tok = new Contract(ADDRESSES.token, TOKEN_ABI, p);
        const qAddr = String(pair.quote); const [osgWei, polWei, qWei] = await Promise.all([tok.balanceOf(wallet), p.getBalance(wallet), qAddr === ZERO ? Promise.resolve(0n) : new Contract(qAddr, TOKEN_ABI, p).balanceOf(wallet)]);
        setBal(function (b) {
          return { osg: Number(formatUnits(osgWei, 18)), pol: qAddr === ZERO ? Number(formatUnits(polWei, 18)) : Number(formatUnits(qWei, Number(pair.quoteDec))), locked: b.locked };
        });
      }

      /* One call per side instead of one per order: 50 orders used to cost
       * 52 round trips and now cost 2.
       *
       * bookSlice returns OPEN orders only. _close does swap-and-pop, so a
       * filled or cancelled order is removed from the array rather than left
       * in it with status 1 -- which is how the old code found lastTrade.
       * It cannot be recovered from the book any more; it has to come from
       * OrderFilled events. Until that is built the panel says nothing about
       * the last trade rather than guessing. */
      const SLICE = 100;
      const rawBuys = await c.bookSlice(PAIR_ID, true, 0, SLICE);
      const rawSells = await c.bookSlice(PAIR_ID, false, 0, SLICE);

      const now = Math.floor(Date.now() / 1000);
      const pack = function (raw, isBuy) {
        const out = [];
        for (let i = 0; i < raw.ids.length; i++) {
          const amt = Number(formatUnits(raw.amounts[i], 18));
          if (amt <= 0) continue;
          /* sweepExpired clears these on-chain, but only six per placement,
             so an expired order can still be sitting here. */
          if (Number(raw.expiries[i]) <= now) continue;
          const maker = raw.makers[i];
          out.push({
            id: raw.ids[i],
            price: Number(raw.prices[i]) / quoteUnit,
            rawPrice: raw.prices[i],
            amount: amt,
            isBuy: isBuy,
            mine:
              Boolean(wallet) &&
              Boolean(maker) &&
              maker.toLowerCase() === wallet.toLowerCase(),
          });
        }
        return out;
      };

      const buys = pack(rawBuys, true);
      const sells = pack(rawSells, false);
      buys.sort(function (a, b) {
        return b.price - a.price;
      });
      sells.sort(function (a, b) {
        return a.price - b.price;
      });

      setBookError(false);
      setBookLoaded(true);
      setBal(function (b) {
        return { osg: b.osg, pol: b.pol, locked: buys.concat(sells).filter(function (o) { return o.mine; }).reduce(function (s, o) { return s + o.amount; }, 0) };
      });
      setBook({
        buys: buys.slice(0, 5),
        sells: sells.slice(0, 5),
        myOrders: buys
          .concat(sells)
          .filter(function (o) {
            return o.mine;
          })
          .sort(function (a, b) {
            return Number(b.id) - Number(a.id);
          }),
        lastTrade: null,
      });
    } catch (e) {
      console.error("P2P book load failed", e);
      setBookError(true);
      setBookLoaded(true);
    }
  }, [wallet, PAIR_ID]);
  useEffect(
    function () {
      loadBook();
      const id = setVisibleInterval(loadBook, 20000);
      return function () {
        clearVisibleInterval(id);
      };
    },
    [loadBook],
  );
  const [pSide, setPSide] = useState("buy");
  const [pPrice, setPPrice] = useState("");
  const [pAmount, setPAmount] = useState("");
  const [pBusy, setPBusy] = useState(false);
  var estTotal = (parseFloat(pPrice) || 0) * (parseFloat(pAmount) || 0);
  var estFee = estTotal * 0.005;
  async function placeOrder() {
    var priceNum = parseFloat(pPrice) || 0;
    var amountNum = parseFloat(pAmount) || 0;
    if (priceNum <= 0 || amountNum <= 0) {
      showToast("\u26a0\ufe0f Enter price & amount");
      return;
    }
    var signer = await ensureReady();
    if (!signer) return;
    setPBusy(true);
    try {
      var p = getProvider();
      var cRead = new Contract(ADDRESSES.p2pExchange, P2P_ABI, p);
      var pair = await cRead.pairs(PAIR_ID);
      var quoteDec = Number(pair.quoteDec);
      var nativeQuote = String(pair.quote) === ZERO;

      /* price is quote smallest units per ONE WHOLE base token. Built with
         parseUnits so a decimal price never goes through a float multiply. */
      var priceScaled;
      try {
        priceScaled = parseUnits(String(priceNum), quoteDec);
      } catch (errP) {
        showToast("\u26a0\ufe0f Price has too many decimals for this pair");
        setPBusy(false);
        return;
      }
      var amountWei = parseUnits(String(amountNum), 18);

      /* Ask the contract what it will charge instead of repeating its
         arithmetic here. quoteFor reverts on an unknown pair, so a wrong
         pairId surfaces now rather than as a wrong msg.value later. */
      var costWei = await cRead.quoteFor(PAIR_ID, amountWei, priceScaled);

      var c = new Contract(ADDRESSES.p2pExchange, P2P_ABI, signer);
      var expiry = Math.floor(Date.now() / 1000) + 7 * 24 * 60 * 60;

      if (pSide === "buy") {
                var tx;
        if (nativeQuote) {
          /* Anything that matches immediately is filled at the resting price
             and the difference comes straight back, so sending the limit-price
             cost is the worst case, not the price paid. */
          showToast("Placing buy order\u2026");
          tx = await c.placeOrder(PAIR_ID, true, priceScaled, amountWei, expiry, {
            value: costWei,
          });
        } else {
          /* An ERC20-quote buy approves the QUOTE token, not OSG, and sends
             no value. costWei is quoteFor's own output and is already in the
             quote token's units -- never run it through parseUnits again. */
          var qTok = new Contract(String(pair.quote), TOKEN_ABI, signer);
          var qBal = await qTok.balanceOf(wallet);
          if (qBal < costWei) {
            showToast("\u26a0\ufe0f Insufficient USDT balance");
            setPBusy(false);
            return;
          }
          var qAllow = await qTok.allowance(wallet, ADDRESSES.p2pExchange);
          if (qAllow < costWei) {
            showToast("1/2 \u2014 Approving USDT\u2026");
            var txQ = await qTok.approve(ADDRESSES.p2pExchange, costWei);
            await txQ.wait();
          }
          showToast("2/2 \u2014 Placing buy order\u2026");
          tx = await c.placeOrder(PAIR_ID, true, priceScaled, amountWei, expiry);
        }
        await tx.wait();
      } else {
        var token = new Contract(ADDRESSES.token, TOKEN_ABI, signer);
        var allowance = await token.allowance(wallet, ADDRESSES.p2pExchange);
        if (allowance < amountWei) {
          showToast("1/2 \u2014 Approving OSG\u2026");
          var txA = await token.approve(ADDRESSES.p2pExchange, amountWei);
          await txA.wait();
        }
        showToast("2/2 \u2014 Placing sell order\u2026");
        /* No value on a sell, on either pair: _placeSell reverts
           NativeNotAccepted if msg.value is anything but zero. */
        var tx2 = await c.placeOrder(
          PAIR_ID,
          false,
          priceScaled,
          amountWei,
          expiry,
        );
        await tx2.wait();
      }
      showToast("\u2705 Order placed!");
      setPPrice("");
      setPAmount("");
      loadBook();
    } catch (e) {
      showToast(
        "\u274c " + ((e && (e.shortMessage || e.reason)) || "Order failed"),
      );
    } finally {
      setPBusy(false);
    }
  }
  async function cancelMyOrder(orderId) {
    var signer = await ensureReady();
    if (!signer) return;
    setCancelBusyId(orderId);
    try {
      var c = new Contract(ADDRESSES.p2pExchange, P2P_ABI, signer);
      showToast("Cancelling order…");
      var tx = await c.cancelOrder(orderId);
      await tx.wait();
      showToast("✅ Order cancelled");
      loadBook();
    } catch (e) {
      showToast(
        "❌ " + ((e && (e.shortMessage || e.reason)) || "Cancel failed"),
      );
    } finally {
      setCancelBusyId(null);
    }
  }
  async function acceptOrderRow(o, amountStr) {
    var amountNum = parseFloat(amountStr) || 0;
    if (amountNum <= 0) {
      showToast("⚠️ Enter an amount");
      return;
    }
    if (amountNum > o.amount + 0.000001) {
      showToast("⚠️ Amount exceeds available");
      return;
    }
    var signer = await ensureReady();
    if (!signer) return;
    setAcceptBusyId(o.id);
    try {
      var p = getProvider();
      var priceScaled = BigInt(o.rawPrice);
      var amountWei = parseUnits(String(amountNum), 18);
      var c = new Contract(ADDRESSES.p2pExchange, P2P_ABI, signer);
      var wantBuy = !o.isBuy;
      if (wantBuy) {
        var cRead = new Contract(ADDRESSES.p2pExchange, P2P_ABI, p);
        /* v3 has no PRICE_SCALE. The contract's own quoteFor is the divisor,
           and it is the exact figure acceptOrder will require as msg.value --
           anything filled below the limit price is refunded. */
        var totalWei = await cRead.quoteFor(PAIR_ID, amountWei, priceScaled);
                var pairA = await cRead.pairs(PAIR_ID);
        var qAddr = String(pairA.quote);
        var tx;
        if (qAddr === ZERO) {
          var polBalance = await p.getBalance(wallet);
          if (polBalance < totalWei) {
            showToast("\u26a0\ufe0f Insufficient POL balance");
            setAcceptBusyId(null);
            return;
          }
          showToast("Buying\u2026");
          tx = await c.acceptOrder(PAIR_ID, true, amountWei, priceScaled, 0, 50, {
            value: totalWei,
          });
        } else {
          var qTok = new Contract(qAddr, TOKEN_ABI, signer);
          var qBal = await qTok.balanceOf(wallet);
          if (qBal < totalWei) {
            showToast("\u26a0\ufe0f Insufficient USDT balance");
            setAcceptBusyId(null);
            return;
          }
          var qAllow = await qTok.allowance(wallet, ADDRESSES.p2pExchange);
          if (qAllow < totalWei) {
            showToast("1/2 \u2014 Approving USDT\u2026");
            var txQ = await qTok.approve(ADDRESSES.p2pExchange, totalWei);
            await txQ.wait();
          }
          showToast("2/2 \u2014 Buying\u2026");
          tx = await c.acceptOrder(PAIR_ID, true, amountWei, priceScaled, 0, 50);
        }
        await tx.wait();
      } else {
        var token = new Contract(ADDRESSES.token, TOKEN_ABI, signer);
        var osgBalance = await token.balanceOf(wallet);
        if (osgBalance < amountWei) {
          showToast("⚠️ Insufficient OSG balance");
          setAcceptBusyId(null);
          return;
        }
        var allowance = await token.allowance(wallet, ADDRESSES.p2pExchange);
        if (allowance < amountWei) {
          showToast("1/2 — Approving OSG…");
          var txA = await token.approve(ADDRESSES.p2pExchange, amountWei);
          await txA.wait();
        }
        showToast("2/2 — Selling…");
        var tx2 = await c.acceptOrder(PAIR_ID, false, amountWei, priceScaled, 0, 50);
        await tx2.wait();
      }
      showToast("✅ Order filled!");
      setSelectedOrder(null);
      setAcceptAmount("");
      loadBook();
    } catch (e) {
      showToast(
        "❌ " + ((e && (e.shortMessage || e.reason)) || "Accept failed"),
      );
    } finally {
      setAcceptBusyId(null);
    }
  }
  var lastPrice =
    book.buys[0] && book.sells[0]
      ? (book.buys[0].price + book.sells[0].price) / 2
      : book.buys[0]
        ? book.buys[0].price
        : book.sells[0]
          ? book.sells[0].price
          : 0;
  var priceLabel =
    book.buys[0] && book.sells[0]
      ? "Mid Price"
      : book.buys[0]
        ? "Best Bid"
        : book.sells[0]
          ? "Best Ask"
          : "No orders yet";
  var maxBuyAmt = Math.max.apply(
    null,
    book.buys
      .map(function (o) {
        return o.amount;
      })
      .concat([1]),
  );
  var maxSellAmt = Math.max.apply(
    null,
    book.sells
      .map(function (o) {
        return o.amount;
      })
      .concat([1]),
  );
  return (
    <div className="card">
      {" "}
      <div className="sec">P2P Exchange</div>{" "}
      <div style={{ display: "flex", gap: 5, background: C.bg2, borderRadius: 11, padding: 3, marginBottom: 11 }}>{[[1, "OSG / POL"], [2, "OSG / USDT"]].map(function (m) { return (<button key={m[0]} onClick={function () { setPairId(m[0]); setPPrice(""); setPAmount(""); setSelectedOrder(null); }} style={{ flex: 1, border: 0, borderRadius: 9, padding: "9px 4px", cursor: "pointer", fontFamily: "'JetBrains Mono',monospace", fontSize: 11.5, fontWeight: 600, background: PAIR_ID === m[0] ? C.card2 : "transparent", color: PAIR_ID === m[0] ? C.gold1 : C.txt3, boxShadow: PAIR_ID === m[0] ? "inset 0 0 0 1px var(--k-rgba_233_185_73_24, rgba(233,185,73,.24))" : "none" }}>{m[1]}</button>); })}</div>
      {wallet && (<div style={{ display: "flex", gap: 7, marginBottom: 12 }}><div style={{ flex: 1, background: C.bg2, border: "1px solid " + C.line, borderRadius: 11, padding: "8px 11px" }}><div style={{ fontSize: 11, letterSpacing: 1.1, textTransform: "uppercase", color: C.txt3, fontWeight: 700, marginBottom: 3 }}>Your OSG</div><div className="mono" style={{ fontSize: 14, fontWeight: 600, color: toneNum(bal.osg, "osg") }}>{bal.osg.toFixed(2)}</div></div><div style={{ flex: 1, background: C.bg2, border: "1px solid " + C.line, borderRadius: 11, padding: "8px 11px" }}><div style={{ fontSize: 11, letterSpacing: 1.1, textTransform: "uppercase", color: C.txt3, fontWeight: 700, marginBottom: 3 }}>{"Your " + quoteSym}</div><div className="mono" style={{ fontSize: 14, fontWeight: 600, color: toneNum(bal.pol, "info") }}>{bal.pol.toFixed(2)}</div></div><div style={{ flex: 1, background: C.bg2, border: "1px solid var(--k-rgba_233_185_73_28, rgba(233,185,73,.28))", borderRadius: 11, padding: "8px 11px" }}><div style={{ fontSize: 11, letterSpacing: 1.1, textTransform: "uppercase", color: C.txt3, fontWeight: 700, marginBottom: 3 }}>In orders</div><div className="mono" style={{ fontSize: 14, fontWeight: 600, color: toneNum(bal.locked, "osg") }}>{bal.locked.toFixed(2)}</div></div></div>)}
      <div className="p2p-book">
        {" "}
        <div>
          {" "}
          <div className="p2p-blabel buy">● Buy</div>{" "}
          {book.buys.length === 0 ? (
            <div style={{ fontSize: 11, color: bookError ? C.red : C.txt3 }}>{bookError ? "Couldn't load" : bookLoaded ? "No buy orders" : "Loading…"}</div>
          ) : (
            book.buys.map(function (o) {
              var canTake = !o.mine && wallet;
              return (
                <div
                  className="p2p-brow buy"
                  key={String(o.id)}
                  onClick={
                    canTake
                      ? function () {
                          setSelectedOrder(o);
                          setAcceptAmount(String(o.amount));
                        }
                      : undefined
                  }
                  style={{ cursor: canTake ? "pointer" : "default" }}
                >
                  <span
                    className="p2p-depth"
                    style={{
                      width: Math.round((o.amount / maxBuyAmt) * 100) + "%",
                    }}
                  />
                  <span className="price">
                    {o.price.toFixed(4)}
                    {o.mine ? " •" : ""}
                  </span>
                  <span className="amt">
                    {acceptBusyId === o.id ? (
                      <span className="spin" />
                    ) : (
                      fmt(o.amount, 0)
                    )}
                  </span>
                </div>
              );
            })
          )}{" "}
        </div>{" "}
        <div>
          {" "}
          <div className="p2p-blabel sell">● Sell</div>{" "}
          {book.sells.length === 0 ? (
            <div style={{ fontSize: 11, color: bookError ? C.red : C.txt3 }}>{bookError ? "Couldn't load" : bookLoaded ? "No sell orders" : "Loading…"}</div>
          ) : (
            book.sells.map(function (o) {
              var canTake = !o.mine && wallet;
              return (
                <div
                  className="p2p-brow sell"
                  key={String(o.id)}
                  onClick={
                    canTake
                      ? function () {
                          setSelectedOrder(o);
                          setAcceptAmount(String(o.amount));
                        }
                      : undefined
                  }
                  style={{ cursor: canTake ? "pointer" : "default" }}
                >
                  <span
                    className="p2p-depth"
                    style={{
                      width: Math.round((o.amount / maxSellAmt) * 100) + "%",
                    }}
                  />
                  <span className="price">
                    {o.price.toFixed(4)}
                    {o.mine ? " •" : ""}
                  </span>
                  <span className="amt">
                    {acceptBusyId === o.id ? (
                      <span className="spin" />
                    ) : (
                      fmt(o.amount, 0)
                    )}
                  </span>
                </div>
              );
            })
          )}{" "}
        </div>{" "}
      </div>{" "}
      {wallet && (
        <div
          style={{
            textAlign: "center",
            fontSize: 11,
            color: C.txt3,
            marginTop: 4,
          }}
        >
          Tap a price to trade instantly
        </div>
      )}{" "}
      {selectedOrder && (
        <div
          style={{
            background: C.card2,
            borderRadius: 14,
            padding: 14,
            marginTop: 10,
          }}
        >
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              marginBottom: 8,
            }}
          >
            <span
              style={{
                fontSize: 12.5,
                fontWeight: 700,
                color: selectedOrder.isBuy ? C.red : C.green,
              }}
            >
              {selectedOrder.isBuy
                ? "Sell into this order"
                : "Buy from this order"}
            </span>
            <button
              onClick={function () {
                setSelectedOrder(null);
                setAcceptAmount("");
              }}
              style={{
                background: "none",
                border: "none",
                color: C.txt3,
                fontSize: 16,
                cursor: "pointer",
              }}
            >
              ✕
            </button>
          </div>
          <div style={{ fontSize: 11, color: C.txt3, marginBottom: 8 }}>
            Price {selectedOrder.price.toFixed(4)} {quoteSym} · Available{" "}
            {fmt(selectedOrder.amount, 4)} OSG
          </div>
          <div className="field">
            <div className="row">
              <label>Amount (OSG)</label>
            </div>
            <input
              className="inp"
              style={{ fontSize: 17 }}
              value={acceptAmount}
              inputMode="decimal"
              onChange={function (e) {
                setAcceptAmount(e.target.value.replace(/[^0-9.]/g, ""));
              }}
            />
          </div>
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              fontSize: 11.5,
              color: C.txt2,
              padding: "4px 2px 10px",
            }}
          >
            <span>{selectedOrder.isBuy ? "You'll receive" : "You'll pay"}</span>
            <b className="mono" style={{ color: C.txt }}>
              ≈{" "}
              {((parseFloat(acceptAmount) || 0) * selectedOrder.price).toFixed(
                4,
              )}{" "}
              {quoteSym}
            </b>
          </div>
          <button
            disabled={acceptBusyId === selectedOrder.id}
            onClick={function () {
              acceptOrderRow(selectedOrder, acceptAmount);
            }}
            className={selectedOrder.isBuy ? "p2p-btn-sell" : "p2p-btn-buy"}
          >
            {acceptBusyId === selectedOrder.id ? (
              <span className="spin" />
            ) : selectedOrder.isBuy ? (
              "Confirm Sell"
            ) : (
              "Confirm Buy"
            )}
          </button>
        </div>
      )}{" "}
      <div className="p2p-bmid">
        {" "}
        <div className="p">
          {lastPrice ? lastPrice.toFixed(4) + " " + quoteSym : "—"}
        </div>{" "}
        <div className="s">{priceLabel} · updates every 20s</div>{PAIR_ID === 1 && poolRate > 0 && (<div className="s" style={{ marginTop: 4, color: rateDir < 0 ? C.red : C.green, fontWeight: 600 }}>{"Last trade " + poolRate.toFixed(2) + " POL · " + (polUsd > 0 ? "$" + (poolRate * polUsd).toFixed(2) : "$ —")}</div>)}{" "}
        {book.lastTrade && (
          <div
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 6,
              marginTop: 6,
              fontSize: 11,
              color: C.txt3,
              background: C.card2,
              border: "1px solid " + C.line,
              borderRadius: 20,
              padding: "4px 12px",
            }}
          >
            <span style={{ color: C.txt2 }}>Last Trade</span>
            <b className="mono" style={{ color: C.gold }}>
              {book.lastTrade.price.toFixed(4)} POL
            </b>
          </div>
        )}{" "}
        <YourOrders wallet={wallet} ensureReady={ensureReady} showToast={showToast} poolRate={poolRate} polUsd={polUsd} />
        <div className="sec" style={{ marginTop: 18 }}>
          Place Order
        </div>{" "}
        <div className="p2p-sidebtns">
          {" "}
          <button
            className={"p2p-sidebtn buy " + (pSide === "buy" ? "on" : "")}
            onClick={function () {
              setPSide("buy");
            }}
          >
            Buy OSG
          </button>{" "}
          <button
            className={"p2p-sidebtn sell " + (pSide === "sell" ? "on" : "")}
            onClick={function () {
              setPSide("sell");
            }}
          >
            Sell OSG
          </button>{" "}
        </div>{" "}
        <div className="field">
          {" "}
          <div className="row">
            <label>Price ({quoteSym} per OSG)</label>
          </div>{" "}
          <input
            className="inp"
            style={{ fontSize: 19 }}
            placeholder={lastPrice ? lastPrice.toFixed(4) : "0.0000"} onFocus={function(){ if(!pPrice && lastPrice) setPPrice(lastPrice.toFixed(4)); }}
            value={pPrice}
            inputMode="decimal"
            onChange={function (e) {
              setPPrice(e.target.value.replace(/[^0-9.]/g, ""));
            }}
          />{" "}
        </div>{" "}
        <div className="field">
          {" "}
          <div className="row">
            <label>Amount (OSG)</label>
          </div>{" "}
          <input
            className="inp"
            style={{ fontSize: 19 }}
            placeholder="0.0"
            value={pAmount}
            inputMode="decimal"
            onChange={function (e) {                       
              setPAmount(e.target.value.replace(/[^0-9.]/g, ""));
            }}
          />{" "}
          <div
            className="mono"
            style={{
              fontSize: 11,
              marginTop: 6,
              color:
                (parseFloat(pAmount) || 0) > 0 &&
                (parseFloat(pAmount) || 0) < minBase
                  ? C.gold2
                  : C.txt3,
            }}
          >
            {minBase > 0
              ? "Minimum " + minBase + " OSG per order"
              : "Loading minimum\u2026"}
          </div>{" "}
        </div>{" "}
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            fontSize: 11.5,
            color: C.txt2,
            padding: "4px 2px",
          }}
        >
          <span>{pSide === "buy" ? "You'll pay" : "You'll lock"}</span>
          <b className="mono" style={{ color: C.txt }}>
                        ≈ {(pSide === "buy" ? estTotal : parseFloat(pAmount) || 0).toFixed(4)}{" "}
            {pSide === "buy" ? quoteSym : "OSG"}
          </b>
        </div>{" "}
        {pSide === "buy" && (
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              fontSize: 11.5,
              color: C.txt2,
              padding: "4px 2px",
            }}
          >
            <span>Est. fee (0.5%)</span>
            <b className="mono" style={{ color: C.txt }}>
              {estFee.toFixed(4)} {quoteSym}
            </b>
          </div>
        )}{" "}
        <button
                    className={pSide === "buy" ? "p2p-btn-buy" : "p2p-btn-sell"}
          disabled={
            pBusy || !wallet || (parseFloat(pAmount) || 0) < minBase
          }
          onClick={placeOrder}
        >
          {" "}
          {pBusy ? (
            <span className="spin" />
          ) : pSide === "buy" ? (
            "Place Buy Order"
          ) : (
            "Place Sell Order"
          )}{" "}
        </button>{" "}
        
      </div>{" "}
    </div>
  );
}
function Swap({
  t,
  data,
  wallet,
  polUsd,
  holders,
  chg24,
  network,
  getProvider,
  ensureReady,
  showToast,
}) {
  const [swapTab, setSwapTab] = useState("swap");
  var POOL = "0xA15214B09a9b3E1c821B94fB97d6d3BcA8201Cd2";
  var hasRate = wallet && data && data.osgPerPol;
  var osgPol = hasRate ? Number(data.osgPerPol) : 0;
  var priceUsd = hasRate ? osgPol * polUsd : 0;
  var priceUsdStr = hasRate && priceUsd > 0
    ? "$" + (priceUsd >= 1 ? priceUsd.toFixed(2) : priceUsd.toFixed(4))
    : "$ —";
  var rateStr = hasRate
    ? "1 OSG = " +
      (osgPol >= 1 ? osgPol.toFixed(2) : osgPol.toFixed(4)) +
      " POL"
    : "—";
  var chgNum = typeof chg24 === "number" ? chg24 : null;
  var chgUp = chgNum !== null && chgNum >= 0;
  var chgStr =
    chgNum !== null ? (chgUp ? "+" : "") + chgNum.toFixed(2) + "%" : "—";
  var holderStr = wallet && holders ? String(holders) : "—";
  var chartSrc =
    "https://www.geckoterminal.com/polygon_pos/pools/" +
    POOL +
    "?embed=1&info=0&swaps=0&grayscale=0&chart_type=price&resolution=15m";
  return (
    <div className="page">
      <div className="page-head">
        <h1>{t.swap}</h1>
      </div>{" "}
      <div className="tabs2">
        {" "}
        <button
          className={"tab2 " + (swapTab === "swap" ? "on" : "")}
          onClick={function () {
            setSwapTab("swap");
          }}
        >
          Swap
        </button>{" "}
        <button
          className={"tab2 " + (swapTab === "p2p" ? "on" : "")}
          onClick={function () {
            setSwapTab("p2p");
          }}
        >
          P2P
        </button>{" "}
      </div>{" "}
      {swapTab === "p2p" && (
        <P2PPanel
          wallet={wallet}
          network={network}
          getProvider={getProvider}
          ensureReady={ensureReady}
          showToast={showToast}
          t={t} poolRate={data && data.osgPerPol ? Number(data.osgPerPol) : 0} polUsd={polUsd}
        />
      )}{" "}
      {swapTab === "swap" && (
        <>
          <div
            className="card"
            style={{
              padding: "13px 15px",
              marginBottom: 10,
            }}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 9 }}>
                <span
                  style={{
                    width: 8,
                    height: 8,
                    animation: "osgpulse 2s infinite",
                    borderRadius: "50%",
                    background: C.green,
                    boxShadow:
                      "0 0 0 3px var(--k-rgba_70_208_138_18, rgba(70,208,138,.18)), 0 0 10px " + C.green,
                  }}
                ></span>
                <div>
                  <div
                    className="mono"
                    style={{
                      fontSize: 14,
                      fontWeight: 700,
                      color: "var(--k-fff, #fff)",
                      lineHeight: 1,
                    }}
                  >
                    OSG / WPOL
                  </div>
                  <div
                    style={{
                      fontSize: 11,
                      color: C.txt3,
                      marginTop: 3,
                      letterSpacing: ".3px",
                    }}
                  >
                    Polygon · QuickSwap V2
                  </div>
                </div>
              </div>
              <span
                style={{
                  fontSize: 11,
                  fontWeight: 700,
                  color: C.green,
                  background: "var(--k-rgba_70_208_138_12, rgba(70,208,138,.12))",
                  border: "1px solid var(--k-rgba_70_208_138_35, rgba(70,208,138,.35))",
                  padding: "4px 10px",
                  borderRadius: 99,
                  letterSpacing: ".4px",
                }}
              >
                ● LIVE
              </span>
            </div>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "flex-end",
                marginTop: 14,
              }}
            >
              <div>
                <div
                  className="mono"
                  style={{
                    fontSize: 30,
                    fontWeight: 800,
                    color: toneNum(priceUsdStr, "osg"),
                    lineHeight: 1,
                  }}
                >
                  {priceUsdStr}
                </div>
                <div style={{ fontSize: 11, color: C.txt3, marginTop: 5 }}>
                  {rateStr}
                </div>
              </div>
              <div
                style={{
                  fontSize: 13,
                  fontWeight: 700,
                  color: chgUp ? C.green : C.red,
                }}
              >
                {chgStr}
              </div>
            </div>
            <div style={{ display: "flex", gap: 8, marginTop: 14 }}>
              <div
                style={{
                  flex: 1,
                  background: "var(--k-rgba_255_255_255_03, rgba(255,255,255,.03))",
                  border: "1px solid var(--k-rgba_255_255_255_06, rgba(255,255,255,.06))",
                  borderRadius: 10,
                  padding: "9px 10px",
                }}
              >
                <div
                  style={{
                    fontSize: 11,
                    color: C.txt3,
                    letterSpacing: ".4px",
                    textTransform: "uppercase",
                  }}
                >
                  Holders
                </div>
                <div
                  className="mono"
                  style={{
                    fontSize: 14,
                    fontWeight: 700,
                    color: "var(--k-fff, #fff)",
                    marginTop: 3,
                  }}
                >
                  {holderStr}
                </div>
              </div>
              <div
                style={{
                  flex: 1,
                  background: "var(--k-rgba_255_255_255_03, rgba(255,255,255,.03))",
                  border: "1px solid var(--k-rgba_255_255_255_06, rgba(255,255,255,.06))",
                  borderRadius: 10,
                  padding: "9px 10px",
                }}
              >
                <div
                  style={{
                    fontSize: 11,
                    color: C.txt3,
                    letterSpacing: ".4px",
                    textTransform: "uppercase",
                  }}
                >
                  Network
                </div>
                <div
                  className="mono"
                  style={{
                    fontSize: 14,
                    fontWeight: 700,
                    color: "var(--k-fff, #fff)",
                    marginTop: 3,
                  }}
                >
                  Polygon
                </div>
              </div>
              <div
                style={{
                  flex: 1,
                  background: "var(--k-rgba_255_255_255_03, rgba(255,255,255,.03))",
                  border: "1px solid var(--k-rgba_255_255_255_06, rgba(255,255,255,.06))",
                  borderRadius: 10,
                  padding: "9px 10px",
                }}
              >
                <div
                  style={{
                    fontSize: 11,
                    color: C.txt3,
                    letterSpacing: ".4px",
                    textTransform: "uppercase",
                  }}
                >
                  DEX
                </div>
                <div
                  className="mono"
                  style={{
                    fontSize: 14,
                    fontWeight: 700,
                    color: "var(--k-fff, #fff)",
                    marginTop: 3,
                  }}
                >
                  QuickSwap
                </div>
              </div>
            </div>
          </div>

          <div
            style={{
              position: "relative",
              overflow: "hidden",
              borderRadius: 16,
              border: "1px solid var(--k-rgba_233_185_73_18, rgba(233,185,73,.18))",
              background: "var(--k-0d0c12, #0d0c12)",
              marginBottom: 10,
            }}
          >
            <iframe
              title="OSG live chart"
              src={chartSrc}
              style={{
                width: "100%",
                height: 460,
                border: "none",
                display: "block",
              }}
              allow="clipboard-write"
              allowFullScreen
            ></iframe>
          </div>
        </>
      )}{" "}
      <div className="cert">
        <span className="cert-frame1"></span>
        <span className="cert-frame2"></span>
        <span className="cert-corner tl">◆</span>
        <span className="cert-corner tr">◆</span>
        <span className="cert-corner bl">◆</span>
        <span className="cert-corner br">◆</span>
        <div className="cert-in">
          <div className="cert-eyebrow">Certificate of Authenticity</div>
          <div className="cert-medal">
            <img src={LOGO} alt="OSG" />
            <span className="cert-shine"></span>
          </div>
          <div className="cert-title">OneX Smart Gold</div>
          <div className="cert-ticker">O S G &nbsp;·&nbsp; P O L Y G O N</div>
          <div className="cert-rule">
            <span className="ln"></span>
            <span className="dot">◆</span>
            <span className="ln"></span>
          </div>
          <div className="cert-fine">
            <div className="col">
              <div className="k">Fine Supply</div>
              <div className="v mono" style={{ color: C.gold1 }}>
                23,000,000
              </div>
            </div>
            <div className="vline"></div>
            <div className="col">
              <div className="k">Buy / Sell</div>
              <div className="v gr">0.00%</div>
            </div>
            <div className="vline"></div>
            <div className="col">
              <div className="k">Source</div>
              <div className="v gr">Open ✓</div>
            </div>
          </div>
          <div className="cert-serial">
            <div className="k">Serial № · Contract</div>
            <div className="row">
              <span className="v">{short(ADDRESSES.token)}</span>
              <button
                className="cert-cp"
                onClick={(e) => {
                  navigator.clipboard.writeText(ADDRESSES.token);
                  const b = e.currentTarget;
                  b.textContent = "✓ COPIED";
                  setTimeout(function () {
                    b.textContent = "COPY";
                  }, 1300);
                }}
              >
                COPY
              </button>
            </div>
          </div>
          <div className="cert-issued">
            Issued 2026 · Hallmarked on-chain <span className="pipe">|</span>{" "}
            <b>Verified on Polygonscan ↗️</b>
          </div>
          <div className="cert-acts">
            <button
              className="cert-mm"
              onClick={async () => {
                try {
                  await window.ethereum.request({
                    method: "wallet_watchAsset",
                    params: {
                      type: "ERC20",
                      options: {
                        address: ADDRESSES.token,
                        symbol: "OSG",
                        decimals: 18,
                      },
                    },
                  });
                } catch (err) {}
              }}
            >
              Add OSG to MetaMask
            </button>
            <a
              href={QUICKSWAP_URL}
              target="_blank"
              rel="noreferrer"
              style={{ textDecoration: "none" }}
            >
              <button className="cert-q" style={{ width: "100%" }}>
                {t.openQuickswap} ↗️
              </button>
            </a>
          </div>
          <div className="cert-links">
            <a
              href={"https://dexscreener.com/polygon/" + POOL}
              target="_blank"
              rel="noreferrer"
            >
              DexScreener
            </a>
            <a
              href={"https://www.geckoterminal.com/polygon_pos/pools/" + POOL}
              target="_blank"
              rel="noreferrer"
            >
              GeckoTerminal
            </a>
            <a
              href={"https://polygonscan.com/address/" + POOL}
              target="_blank"
              rel="noreferrer"
            >
              Pool
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}

function Earn({ wallet, ensureReady, showToast }) {
  const [tab, setTab2] = useState("stake");
  const [pool, setPool] = useKept("termPool", {
    rate: 0,
    rateMax: 0,
    totalStaked: "0",
    dailyBudget: "0",
    minDeposit: "0",
    paused: false,
    healthy: false,
    reason: "",
    // False until the contract has answered, so a slow or failed read is
    // never shown as "payouts are paused".
    loaded: false,
  });
  const [rows, setRows] = useState([]);
  const [team, setTeam] = useState({
    directs: 0,
    levels: 0,
    bps: 0,
    owed: "0",
    paid: "0",
    volume: "0",
    refBudget: "0",
    lvBps: [],
    lvCond: [],
    // From walletCard, which returns all of this in the same read.
    legacyDirects: 0,
    registeredDirects: 0,
    rank: 0,
    rankHold: 0,
    bonusCooldown: 0,
    bonusPaid: "0",
  });
  const [osgBal, setOsgBal] = useState("0");
  const [amount, setAmount] = useState("");
  const [busy, setBusy] = useState({});

  const setB = (k, v) => setBusy((b) => ({ ...b, [k]: v }));
  const earnProviderRef = useRef(null);
  if (!earnProviderRef.current) {
    earnProviderRef.current = new FallbackProvider(
      RPC_URLS.map((u, i) => ({
        provider: new JsonRpcProvider(u, 137, { staticNetwork: true, batchMaxCount: 3 }),
        priority: i + 1,
        weight: 1,
        stallTimeout: 900,
      })),
      137,
      { quorum: 1 },
    );
  }
  /* ---------------- read ---------------- */
  const loadRead = useCallback(async () => {
    try {
      const p = earnProviderRef.current;
     
      const term = new Contract(ADDRESSES.termStaking, TERM_STAKING_ABI, p);
      // Referral figures come from the v4.2 set now. The ledger holds the
      // money; the lens holds the views. Neither getLevelTable() nor
      // referralDailyBudget() exists on v4.2 -- levelSummary carries the
      // table and programmeStats carries the budget.
      const lens = new Contract(ADDRESSES.referralLens, REFERRAL_LENS_ABI, p);
      const diag = new Contract(
        ADDRESSES.referralHealth,
        REFERRAL_HEALTH_ABI,
        p,
      );

      const [rate, rateMax, tot, bud, minD, isPaused, health, stats, lvSum] =
        await Promise.all([
          term.effectiveRateBps(),
          term.maxRateBps(),
          term.totalStaked(),
          term.getTermStakingDailyBudget(),
          term.minDeposit(),
          term.paused(),
          term.payoutHealth(),
          diag.programmeStats(),
          // A zero address is a valid argument: the walk finds no children
          // and the rows still carry the rate and the condition for every
          // level, which is all this call is used for here.
          lens.levelSummary(wallet || ZERO, 3000),
        ]);

      const refBud = stats.referralBudgetToday;

      setPool({
        rate: Number(rate),
        rateMax: Number(rateMax),
        totalStaked: f18(tot),
        dailyBudget: f18(bud),
        minDeposit: f18(minD),
        paused: isPaused,
        healthy: health[0],
        reason: health[1],
        loaded: true,
      });

      const lvBps = lvSum.rows.map((r) => Number(r.levelBps));
      const lvCond = lvSum.rows.map((r) => Number(r.directsNeeded));

      if (!wallet) {
        setRows([]);
        setTeam((t) => ({ ...t, refBudget: f18(refBud), lvBps, lvCond }));
        return;
      }

      const osg = new Contract(ADDRESSES.token, TOKEN_ABI, p);
      // directReferrals, unlockedLevels, activeBps, owed, paid and volume
      // were six separate calls. walletCard returns all six and the rank
      // block besides, in one.
      const [bal, n, card] = await Promise.all([
        osg.balanceOf(wallet),
        term.positionCount(wallet),
        walletCardOf(lens, wallet),
      ]);
      setOsgBal(f18(bal));

      const cnt = Number(n);
      const list = [];
      for (let i = 0; i < cnt; i++) {
        const [pos, pend, lockLeft, emiOver] = await Promise.all([
          term.positions(wallet, i),
          term.pendingReward(wallet, i),
          term.lockRemaining(wallet, i).catch(function () { return 0n; }),
          term.isEmissionOver().catch(function () { return false; }),
        ]);
        const amt = Number(f18(pos.amount));
        const pd = Number(f18(pend));
        if (pos.closed && amt === 0 && pd === 0) continue;
        list.push({
          id: i,
          amount: amt,
          cap: Number(f18(pos.cap)),
          paid: Number(f18(pos.rewardPaid)),
          pend: pd,
          capped: pos.capped,
          lockLeft: Number(lockLeft),
          emiOver: emiOver,
          closed: pos.closed,
        });
      }
      setRows(list);

      setTeam({
        directs: Number(card.directsForLevels),
        levels: Number(card.levelsOpen),
        bps: Number(card.activeBps),
        owed: f18(card.owed),
        paid: f18(card.paid),
        volume: f18(card.volume),
        refBudget: f18(refBud),
        lvBps,
        lvCond,
        legacyDirects: Number(card.legacyDirects),
        registeredDirects: Number(card.registeredDirects),
        rank: Number(card.rank),
        rankHold: Number(card.rankHoldRemaining),
        bonusCooldown: Number(card.bonusCooldownRemaining),
        bonusPaid: f18(card.bonusPaidTotal),
      });
    } catch (e) {
      console.error("earn load failed", e);
    }
  }, [wallet]);

  useEffect(() => {
    loadRead();
    // Term is closed to new stakes and its figures move slowly; every
    // action reloads at once, so a minute between background reads is enough.
    const id = setVisibleInterval(loadRead, 60000);
    return () => clearVisibleInterval(id);
  }, [loadRead]);

  /* ---------------- writes ---------------- */
  async function doDeposit() {
    const v = Number(amount);
    if (!v || v <= 0) return showToast("⚠️ Enter an amount");
    if (v < Number(pool.minDeposit))
      return showToast("⚠️ Minimum is " + fmt(pool.minDeposit, 0) + " OSG");
    const signer = await ensureReady();
    if (!signer) return;
    setB("dep", true);
    const stage = {};
    try {
      const amt = parseUnits(String(amount), 18);
      const osg = new Contract(ADDRESSES.token, TOKEN_ABI, signer);
      const allow = await osg.allowance(wallet, ADDRESSES.termStaking);
      if (allow < amt) {
        showToast("1/2 — Approving OSG…");
        await sendChecked(osg, "approve", [ADDRESSES.termStaking, amt], stage);
      }
      showToast("2/2 — Staking…");
      const term = new Contract(ADDRESSES.termStaking, TERM_STAKING_ABI, signer);
      await sendChecked(term, "deposit", [amt], stage);
      showToast("✅ Staked");
      setAmount("");
      await loadRead();
    } catch (e) {
      showToast("❌ " + (await txFailText(e, "Stake failed", stage.fn ? stage : null, wallet)));
    }
    setB("dep", false);
  }

  async function runTerm(method, arg, key, label) {
    const signer = await ensureReady();
    if (!signer) return;
    setB(key, true);
    let stage = {};
    try {
      const term = new Contract(ADDRESSES.termStaking, TERM_STAKING_ABI, signer);
      if (method === "claim") {
        // Check the mint limits before anything is sent: if the claim
        // cannot mint now, say until when, and spend no gas.
        const row = rows.find((r) => r.id === arg);
        const pend = row ? Number(row.pend) || 0 : 0;
        const pf0 = await mintPreflight(signer, wallet, pend > 0 ? parseUnits(pend.toFixed(6), 18) : 0n);
        if (pf0.ok && !(pf0.owed > 0)) {
          showToast("ℹ️ Nothing to claim yet.");
          return;
        }
        if (pf0.ok && !pf0.fits) {
          showToast(capMsg(pf0));
          return;
        }
        showToast(label + "…");
        try {
          await sendChecked(term, "claim", [arg], stage);
        } catch (e1) {
          var m1 = (e1 && (e1.shortMessage || e1.reason || e1.message)) || "";
          var ok1 =
            m1.toLowerCase().indexOf("no reward") !== -1 ||
            m1.toLowerCase().indexOf("nothing") !== -1 ||
            m1.toLowerCase().indexOf("no mining budget") !== -1;
          if (!ok1) throw e1;
        }
        const pf = await mintPreflight(signer, wallet);
        if (pf.ok && !pf.fits) {
          showToast(pf.owed > 0 ? capMsg(pf) : "ℹ️ Moved to your secured rewards. Nothing to mint right now.");
          await loadRead();
          return;
        }
        showToast("2/2 — Minting OSG to wallet…");
        const poolC = new Contract(ADDRESSES.pool, POOL_ABI, signer);
        try {
          await sendChecked(poolC, "claim", [], null, { type: 0 });
        } catch (e2) {
          showToast(await mintFailText(signer, wallet, e2));
          await loadRead();
          return;
        }
      } else {
        showToast(label + "…");
        await sendChecked(term, method, [arg], stage);
      }
      showToast("✅ " + label + " done");
      await loadRead();
    } catch (e) {
      showToast("❌ " + (await txFailText(e, label + " failed", stage.fn ? stage : null, wallet)));
    } finally {
      setB(key, false);
    }
  }

  /* ---------------- derived ---------------- */
  const stakeClaimable = rows.reduce((s, r) => s + r.pend, 0);
  const totalClaimable = stakeClaimable;
  const nextLv = team.levels + 1;
  const needMore =
    nextLv <= 15 && team.lvCond.length
      ? team.lvCond[nextLv - 1] - team.directs
      : 0;

  return (
    <div className="page">
      <div className="page-head">
        <h1>
            Stake
            <span
              style={{
                fontSize: 11,
                letterSpacing: ".13em", display: "none",
                fontWeight: 700,
                color: C.green,
                background: "var(--k-rgba_70_208_138_10, rgba(70,208,138,.10))",
                border: "1px solid var(--k-rgba_70_208_138_45, rgba(70,208,138,.45))",
                padding: "3px 7px",
                borderRadius: 999,
                marginLeft: 9,
                verticalAlign: "middle",
                fontFamily: "'Hanken Grotesk',sans-serif",
              }}
            >
              NEW
            </span>
          </h1>
          <div style={{ fontSize: 12, color: C.txt3, marginTop: 4 }}>
            180-day term · closed to new stakes · 2× reward cap
          </div>
      </div>

      {/* ---------- claimable header ---------- */}
      <div className="card" style={{ marginBottom: 12 }}>
        <div className="sec">Claimable now</div>
        <div
          className="disp"
          style={{
            fontSize: 30,
            fontWeight: 800,
            letterSpacing: "-.6px",
            color: toneNum(fmt(totalClaimable, 3), "good"),
          }}
        >
          {fmt(totalClaimable, 3)}{" "}
          <span style={{ fontSize: 13, color: C.txt3 }}>OSG</span>
        </div>
        
        {pool.loaded && !pool._old && !pool.healthy && (
          <div className="note" style={{ marginTop: 12 }}>
            <span>⏳</span>
            <span>Payouts are paused right now — {pool.reason}</span>
          </div>
        )}
      </div>      

      {/* =================== STAKE =================== */}
      {tab === "stake" && (
        <>
          <div className="card" style={{ marginBottom: 12 }}>
            <div className="sec">Today's rate</div>
            <div className="mini-grid">
              <div className={miniCls(pool.rate, "good")}>
                <div className="k">Distributing now</div>
                <div className="vv">{(pool.rate / 100).toFixed(3)} %/day</div>
              </div>
              <div className="mini">
                <div className="k">Ceiling</div>
                <div className="vv">{(pool.rateMax / 100).toFixed(2)} %/day</div>
              </div>
              <div className={miniCls(pool.totalStaked, "osg")}>
                <div className="k">Total staked</div>
                <div className="vv">{fmt(pool.totalStaked, 0)}</div>
              </div>
              <div className={miniCls(pool.dailyBudget, "osg")}>
                <div className="k">Daily budget</div>
                <div className="vv">{fmt(pool.dailyBudget, 2)}</div>
              </div>
            </div>
          </div>

          {rows.length === 0 && (
            <div
              className="card"
              style={{
                marginBottom: 12,
                textAlign: "center",
                color: C.txt3,
                fontSize: 13,
                lineHeight: 1.7,
                padding: 26,
              }}
            >
              No Term stake here.
              <br />
              New locks are in the Miner tab: 180, 365 or 540 days.
            </div>
          )}

          {rows.map((r) => {
            const got = r.paid + r.pend;
            const pct = Math.min(100, (got / r.cap) * 100);
            const past = got >= r.amount;
            return (
              <div className="card" key={r.id} style={{ marginBottom: 12 }}>
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    marginBottom: 12,
                  }}
                >
                  <div className="sec" style={{ margin: 0 }}>
                    Position {r.id}
                  </div>
                  <span
                    className={"chip " + (r.closed ? "muted" : r.capped ? "osg" : "good")}
                    style={{ fontSize: 11, letterSpacing: ".6px", textTransform: "uppercase" }}
                  >
                    {r.closed ? "closed" : r.capped ? "cap reached" : "distributing"}
                  </span>
                </div>

                {/* ---- cap meter ---- */}
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    fontSize: 11,
                    color: C.txt3,
                    fontFamily: "'JetBrains Mono'",
                    marginBottom: 7,
                  }}
                >
                  <span>0</span>
                  <span>{fmt(r.cap, 0)} OSG total</span>
                </div>
                <div className="capmeter">
                  <div
                    className={"capfill" + (past ? " past" : "")}
                    style={{ width: pct + "%" }}
                  />
                  <div className="capnotch" />
                </div>
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    fontSize: 11,
                    color: C.txt3,
                    fontFamily: "'JetBrains Mono'",
                    marginTop: 7,
                  }}
                >
                  <span>received {fmt(got, 2)}</span>
                  <span>left {fmt(Math.max(0, r.cap - got), 2)}</span>
                </div>
                <div style={{ fontSize: 11, color: r.emiOver || r.lockLeft <= 0 ? C.green : daysTone(Math.ceil(r.lockLeft / 86400)), fontFamily: "'JetBrains Mono'", marginTop: 6 }}>
                  {r.emiOver ? "Emission over - withdraw is open" : r.lockLeft > 0 ? Math.ceil(r.lockLeft / 86400) + " days of the 180-day term left" : "180-day term complete"}
                </div>

                <div className="mini-grid" style={{ marginTop: 12 }}>
                  <div className={miniCls(r.amount, "osg")}>
                    <div className="k">Staked</div>
                    <div className="vv">{fmt(r.amount, 2)}</div>
                  </div>
                  <div className={miniCls(fmt(r.pend, 4), "good")}>
                    <div className="k">Ready to claim</div>
                    <div className="vv" style={{ color: toneNum(fmt(r.pend, 4), "good") }}>
                      {fmt(r.pend, 4)}
                    </div>
                  </div>
                </div>

                <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
                  <button
                    className="btn-gold"
                    disabled={r.pend <= 0 || busy["c" + r.id]}
                    onClick={() => runTerm("claim", r.id, "c" + r.id, "Claiming")}
                  >
                    {busy["c" + r.id] ? "…" : "Claim"}
                  </button>
                  <button
                    className="btn-ghost"
                    disabled={r.closed || busy["w" + r.id] || !(r.emiOver || ((r.capped || r.paid + r.pend >= r.cap) && r.lockLeft === 0))}
                    onClick={() => runTerm("withdraw", r.id, "w" + r.id, "Withdrawing")}
                  >
                    {busy["w" + r.id] ? "…" : "Withdraw"}
                  </button>
                </div>

                {false && (
                  <button
                    className="btn-danger"
                    style={{ marginTop: 8, fontSize: 12.5 }}
                    disabled={busy["f" + r.id]}
                    onClick={() => {
                      if (
                        !window.confirm(
                          "Principal returns in full. Anything accrued but not yet taken is given up. Continue?",
                        )
                      )
                        return;
                      runTerm("forfeitAndWithdraw", r.id, "f" + r.id, "Withdrawing");
                    }}
                  >
                    Forfeit and withdraw
                  </button>
                )}
              </div>
            );
          })}

          {/* New Term stakes are closed in the app; existing positions above
              keep their claim and withdraw. New locks go through Mining. */}
          <div className="card">
            <div className="sec">New stake</div>
            <div style={{ fontSize: 12.5, color: C.txt2, lineHeight: 1.6, marginTop: 8 }}>
              New Term stakes are closed. Your existing Term positions keep
              running — claim and withdraw above. For new locks use Mining →
              180 / 365 / 540 days.
            </div>
          </div>
        </>
      )}

      {/* =================== TEAM =================== */}
      {tab === "team" && (
        <>
          <div className="card" style={{ marginBottom: 12 }}>
            <div className="sec">Your line</div>
            <div className="mini-grid">
              <div className={miniCls(team.directs, "team")}>
                <div className="k">Direct referrals</div>
                <div className="vv">{team.directs}</div>
              </div>
              <div className={miniCls(team.levels, "team")}>
                <div className="k">Levels open</div>
                <div className="vv">{team.levels + " of " + refLevels()}</div>
              </div>
              <div className={miniCls(team.bps, "osg")}>
                <div className="k">Your share</div>
                <div className="vv">{(team.bps / 100).toFixed(1)} %</div>
              </div>
              <div className={miniCls(team.volume, "info")}>
                <div className="k">Volume introduced</div>
                <div className="vv">{fmt(team.volume, 0)}</div>
              </div>
            </div>
            {nextLv <= 15 && (
              <div className="note" style={{ marginTop: 12 }}>
                <span>🔓</span>
                <span>
                  {needMore > 0
                    ? "+" +
                      needMore +
                      " more direct" +
                      (needMore > 1 ? "s" : "") +
                      " opens level " +
                      nextLv
                    : "Level " + nextLv + " is ready to open"}
                </span>
              </div>
            )}
          </div>

          <div className="card" style={{ marginBottom: 12 }}>
            <div className="sec">Rank</div>
            <div className="mini-grid">
              <div className={miniCls(team.rank, "team")}>
                <div className="k">Current rank</div>
                <div className="vv">
                  {team.rank > 0 ? "R" + team.rank : "—"}
                </div>
              </div>
              <div className={miniCls(team.bonusPaid, "osg")}>
                <div className="k">Bonus received</div>
                <div className="vv">{fmt(team.bonusPaid, 2)}</div>
              </div>
              <div className={miniCls(team.registeredDirects, "team")}>
                <div className="k">From your line</div>
                <div className="vv">{team.registeredDirects}</div>
              </div>
              <div className="mini">
                <div className="k">Carried over</div>
                <div className="vv">{team.legacyDirects}</div>
              </div>
            </div>
            {team.rank > 0 && team.rankHold > 0 && (
              <div className="note" style={{ marginTop: 12 }}>
                <span>⏳</span>
                <span>
                  Rank has to be held for 24h before a bonus —{" "}
                  {Math.ceil(team.rankHold / 3600)}h left
                </span>
              </div>
            )}
            {team.rank > 0 && team.rankHold === 0 && team.bonusCooldown > 0 && (
              <div className="note" style={{ marginTop: 12 }}>
                <span>📅</span>
                <span>
                  Next bonus in {Math.ceil(team.bonusCooldown / 86400)} days
                </span>
              </div>
            )}
            <div
              style={{
                fontSize: 11.5,
                color: C.txt3,
                marginTop: 10,
                lineHeight: 1.6,
              }}
            >
              A rank is proved by submitting your own list of directs, and it is
              re-proved when a bonus is taken. "Carried over" are directs
              counted in the old Staking contract — they keep counting toward
              your levels for good.
            </div>
          </div>
          
          <div className="card">
            <div className="sec">15 levels</div>
            {team.lvBps.map((b, i) => {
              const lv = i + 1;
              const open = lv <= team.levels;
              return (
                <div className="lvl" key={lv} style={{ opacity: open ? 1 : 0.42 }}>
                  <div
                    className="n"
                    style={{
                      borderColor: open ? "var(--k-rgba_233_185_73_45, rgba(233,185,73,.45))" : C.line,
                      color: open ? C.gold1 : C.txt3,
                    }}
                  >
                    {lv}
                  </div>
                  <div className="ad" style={{ fontSize: 12 }}>
                    {open ? "open" : "needs " + team.lvCond[i] + (team.lvCond[i] === 1 ? " direct" : " directs")}
                  </div>
                  <div
                    style={{
                      fontFamily: "'JetBrains Mono'",
                      fontSize: 12.5,
                      color: open ? C.gold1 : C.txt3,
                    }}
                  >
                    {(b / 100).toFixed(0)}%
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}

      {/* =================== FACTS =================== */}
      {tab === "facts" && (
        <>
          <div className="card" style={{ marginBottom: 12 }}>
            <div className="sec">Where the OSG comes from</div>
            <div className="mini-grid">
              <div className="mini">
                <div className="k">Daily emission</div>
                <div className="vv">5,881</div>
              </div>
              <div className="mini">
                <div className="k">To this contract</div>
                <div className="vv">{fmt(pool.dailyBudget, 2)}</div>
              </div>
              <div className="mini">
                <div className="k">Referral budget</div>
                <div className="vv">{fmt(team.refBudget, 2)}</div>
              </div>
              <div className="mini">
                <div className="k">Max supply</div>
                <div className="vv">23,000,000</div>
              </div>
            </div>
            <div style={{ fontSize: 11.5, color: C.txt3, marginTop: 12, lineHeight: 1.6 }}>
              Capped at 23,000,000 OSG for ever. Nothing is minted outside this
              schedule.
            </div>
          </div>

          <div className="card">
            <div className="sec">Leaving early</div>
            <div style={{ fontSize: 12.5, color: C.txt2, lineHeight: 1.7 }}>
              <b style={{ color: C.txt }}>Withdraw</b> — available once the 2×
              total is reached and the position has been open 180 days. Principal returns in full. Once emission ends, both conditions lift and the position opens on its own.
              <br />
              <br />
              <b style={{ color: C.txt }}>Forfeit and withdraw</b> — available
              on-chain at any time, but no longer as a button here — it must be called directly on the contract through Polygonscan. Principal returns in full;
              anything accrued but not yet taken is given up.
            </div>
          </div>
        </>
      )}
    </div>
  );
}


// Collects the LP rewards of one wallet: the 365-day lock, the 180 / 540-day
// locks, then the mint. Used by Claim all on the Miner page and by Home, which
// also passes the Term reward.
async function collectLpRewards({ wallet, ensureReady, showToast, reload, pending365, pendingTiers, pendingTerm = 0, onBusy }) {
  const signer = await ensureReady();
  if (!signer) return;
  onBusy(true);
  // The step that is running, so a failure can be checked on our own nodes.
  let stage = null;
  let moved = false;   // a step already went through
  try {
    const extra = pending365 + pendingTiers + pendingTerm;
    // Check the mint limits before anything is sent: if the claim cannot
    // mint now, say until when, and spend no gas.
    const pf0 = await mintPreflight(signer, wallet, extra > 0 ? parseUnits(extra.toFixed(6), 18) : 0n);
    if (pf0.ok && !(pf0.owed > 0)) {
      showToast("ℹ️ Nothing to claim yet.");
      return;
    }
    if (pf0.ok && !pf0.fits) {
      showToast(capMsg(pf0));
      return;
    }
    const mining = new Contract(ADDRESSES.lpMining, LP_MINING_ABI, signer);
    // LPMining claimAll reverts "no positions" for a wallet that only holds
    // 180 / 540-day locks, so it runs only when the 365-day lock has reward.
    if (pending365 > 0) {
      stage = { addr: ADDRESSES.lpMining, abi: LP_MINING_ABI, fn: "claimAll", args: [], sent: false };
      try {
        await mining.claimAll.staticCall();
        var mined = await mining.claimAll({ gasLimit: (await mining.claimAll.estimateGas()) + 900000n });
        stage.sent = true;
        await mined.wait();
        moved = true;
      } catch (e1) {
        var m1 = (e1 && (e1.shortMessage || e1.reason || e1.message)) || "";
        var ok1 =
          m1.toLowerCase().indexOf("no reward") !== -1 ||
          m1.toLowerCase().indexOf("nothing") !== -1 ||
          m1.toLowerCase().indexOf("no mining budget") !== -1;
        if (!ok1) throw e1;
      }
    }
    // 180 / 540-day locks: collect their reward too, before the mint below.
    if (pendingTiers > 0) {
      const tc = new Contract(ADDRESSES.lpTiers, LP_TIERS_ABI, signer);
      stage = { addr: ADDRESSES.lpTiers, abi: LP_TIERS_ABI, fn: "claimAll", args: [], sent: false };
      try {
        await tc.claimAll.staticCall();
        var minedT = await tc.claimAll({ gasLimit: (await tc.claimAll.estimateGas()) + 900000n });
        stage.sent = true;
        await minedT.wait();
        moved = true;
      } catch (e3) {
        var m3 = (e3 && (e3.shortMessage || e3.reason || e3.message)) || "";
        var ok3 =
          m3.toLowerCase().indexOf("no reward") !== -1 ||
          m3.toLowerCase().indexOf("nothing") !== -1 ||
          m3.toLowerCase().indexOf("no mining budget") !== -1;
        if (!ok3) throw e3;
      }
    }
    // Term stakes: claimAll takes every position of the wallet, closed ones too.
    if (pendingTerm > 0) {
      stage = {};
      try {
        await sendChecked(new Contract(ADDRESSES.termStaking, TERM_STAKING_ABI, signer), "claimAll", [], stage);
        moved = true;
      } catch (e4) {
        var m4 = ((e4 && (e4.shortMessage || e4.reason || e4.message)) || "").toLowerCase();
        if (!/nothing|no mining budget/.test(m4)) throw e4;
      }
    }
    const pf = await mintPreflight(signer, wallet);
    if (pf.ok && !pf.fits) {
      showToast(pf.owed > 0 ? capMsg(pf) : "ℹ️ Moved to your secured rewards. Nothing to mint right now.");
      await reload();
      return;
    }
    showToast("2/2 — Minting OSG to wallet…");
    const poolC = new Contract(ADDRESSES.pool, POOL_ABI, signer);
    stage = null;
    try {
      await poolC.claim.staticCall();
      await (await poolC.claim({ gasLimit: (await poolC.claim.estimateGas()) + 900000n, type: 0 })).wait();
    } catch (e2) {
      showToast(await mintFailText(signer, wallet, e2));
      await reload();
      return;
    }
    showToast("💰 Reward claimed!");
    await reload();
  } catch (e) {
    if (moved) {
      showToast("⚠️ Not finished. The part you confirmed is safe in your secured rewards. Press the button again for the rest.");
      await reload();
      return;
    }
    showToast("❌ " + (await txFailText(e, "Claim failed", stage, wallet)));
  } finally {
    onBusy(false);
  }
}

function Mining({ wallet, polUsd, ensureReady, showToast, setTab, getReadProvider, onConnect }) {
  const TIER = 0; // T1
  const [info, setInfo] = useState({
    capacity: "0",
    dailyBudget: "0",
    filled: "0",
    active: false,
    userLp: "0",
    pendingReward: "0",
    firstDepositTime: 0,
    isWired: false,
  });
  const [refInfo, setRefInfo] = useState({
    rank: 0,
    teamLiquidity: "0",
    recurringBps: 0,
    milestoneOwed: "0",
    levelOwed: "0",
  });
  const [lpBalance, setLpBalance] = useState("0");
  const [positions, setPositions] = useState([]);
  const [rankBps, setRankBps] = useState([0, 0, 0, 0, 0]);
  const [osgIn, setOsgIn] = useState("");
  const [osgBal, setOsgBal] = useState(0);
  const [polBal, setPolBal] = useState(0);
  const [agree, setAgree] = useState(false);
  const [liqStep, setLiqStep] = useState(1);
  const [busyLiq, setBusyLiq] = useState(false);
  const [pool, setPool] = useKept("lpPool", {
    osgPerLp: 0,
    polPerLp: 0,
    polPerOsg: 0,
  });
  const [tab, setInnerTab] = useState("deposit");
  const [amount, setAmount] = useState("");
  const [busy, setBusy] = useState({});
  const [blockPulse, setBlockPulse] = useState(0);
  const [blockCount, setBlockCount] = useState(0);
  // Lock choice: 365 = LPMining (ADDRESSES.lpMining, unchanged);
  // 180 / 540 = OSGLPMiningTiers (ADDRESSES.lpTiers) tier 0 / tier 1.
  const [lockDays, setLockDays] = useState(540);
  const [lockAgree, setLockAgree] = useState(false);
  const [tiers, setTiers] = useKept("lpTiers", null, ["openCount"]);
  const [tierPositions, setTierPositions] = useState([]);
  const [calcAmt, setCalcAmt] = useState("100");
  const [calcUnit, setCalcUnit] = useState("USD");

  const miningProviderRef = useRef(null);
  if (!miningProviderRef.current) {
    miningProviderRef.current = new FallbackProvider(
      RPC_URLS.map((u, i) => ({
        provider: new JsonRpcProvider(u, 137, { staticNetwork: true, batchMaxCount: 3 }),
        priority: i + 1,
        weight: 1,
        stallTimeout: 900,
      })),
      137,
      { quorum: 1 },
    );
  }
  

  const loadRead = useCallback(async () => {
    try {
      const p = miningProviderRef.current;
      const mining = new Contract(ADDRESSES.lpMining, LP_MINING_ABI, p);
      const referral = null; /* LPReferral v1 retired - Mining rewrite pending */
      const lpToken = new Contract(ADDRESSES.lpPair, LP_TOKEN_ABI, p);
      const pairC = new Contract(ADDRESSES.lpPair, PAIR_ABI, p);

      try {
        const osgC = new Contract(ADDRESSES.token, TOKEN_ABI, p);
        const [obal, pbal] = await Promise.all([
          osgC.balanceOf(wallet),
          p.getBalance(wallet),
        ]);
        setOsgBal(Number(f18(obal)));
        setPolBal(Number(f18(pbal)));
      } catch (e) {}

      try {
        const [res, tok0, lpSupply] = await Promise.all([
          pairC.getReserves(),
          pairC.token0(),
          lpToken.totalSupply(),
        ]);
        const osgIsToken0 =
          String(tok0).toLowerCase() === String(ADDRESSES.token).toLowerCase();
        const osgRes = Number(f18(osgIsToken0 ? res[0] : res[1]));
        const polRes = Number(f18(osgIsToken0 ? res[1] : res[0]));
        const supply = Number(f18(lpSupply));
        if (supply > 0 && osgRes > 0 && polRes > 0) {
          setPool({
            osgPerLp: osgRes / supply,
            polPerLp: polRes / supply,
            polPerOsg: polRes / osgRes,
            osgRes,
            polRes,
            lpSupply: supply,
          });
        }
      } catch (e) {}

      // ---- 180 / 540-day lock reads (OSGLPMiningTiers) ----
      // Kept apart from the 365-day reads so one side failing never blanks
      // the other. A failed read stays null and its figure is hidden.
      // Tier 0 (180 d) and tier 1 (540 d) share ONE capacity:
      // capacityLp / totalLp / capacityLeft cover both tiers together.
      try {
        const tc = new Contract(ADDRESSES.lpTiers, LP_TIERS_ABI, p);
        const r = await Promise.allSettled([
          tc.paused(),
          tc.minDeposit(),
          tc.capacityLp(),
          tc.totalLp(),
          tc.capacityLeft(),
          tc.rateBps(0),
          tc.rateBps(1),
          tc.effectiveRateBps(0),
          tc.effectiveRateBps(1),
          tc.lpWeight(),
          mining.maxRateBps(),
          wallet ? tc.openPositionCount(wallet) : Promise.resolve(0n),
        ]);
        const v = (i) => (r[i].status === "fulfilled" ? r[i].value : null);
        const num = (x) => (x == null ? null : Number(x));
        const amt18 = (x) => (x == null ? null : f18(x));
        setTiers({
          paused: v(0),
          minDeposit: amt18(v(1)),
          capacity: amt18(v(2)),
          filled: amt18(v(3)),
          capacityLeft: amt18(v(4)),
          max180: num(v(5)),
          max540: num(v(6)),
          live180: num(v(7)),
          live540: num(v(8)),
          lpWeight: amt18(v(9)),
          max365: num(v(10)),
          openCount: num(v(11)),
        });

        const tList = [];
        if (wallet) {
          const tn = Number(await tc.positionCount(wallet));
          for (let i = 0; i < tn; i++) {
            const [pos, pend] = await Promise.all([
              tc.positions(wallet, i),
              tc.pendingReward(wallet, i),
            ]);
            if (pos.closed) continue;
            tList.push({
              id: i,
              days: Number(pos.tier) === 1 ? 540 : 180,
              lp: f18(pos.lpAmount),
              osgValue: f18(pos.osgValue),
              pending: f18(pend),
              unlockAt: Number(pos.unlockAt),
            });
          }
        }
        setTierPositions(tList);
      } catch (e) {
        console.error("lock tiers load failed", e);
      }

      // ---- pool-level reads (v7) ----
      const [capLp, totLp, capLeft, rateBps, budget, wired, minDep, lifted, lpW] =
        await Promise.all([
          mining.capacityLp(),
          mining.totalLp(),
          mining.capacityLeft(),
          mining.effectiveRateBps(),
          mining.getLpMiningDailyBudget(),
          mining.isWiredForMining(),
          mining.minDeposit(),
         mining.termLifted(),
          mining.lpWeight(),
        ]);

      // ---- per-wallet reads (v7 position model) ----
      let lpBal = "0";
      let list = [];
      let totalStakedLp = 0;
      let totalPending = 0;

      if (wallet) {
        const [bal, count] = await Promise.all([
          lpToken.balanceOf(wallet),
          mining.positionCount(wallet),
        ]);
        lpBal = f18(bal);

        const n = Number(count);
        for (let i = 0; i < n; i++) {
          const [pos, pend, lockLeft] = await Promise.all([
            mining.positions(wallet, i),
            mining.pendingReward(wallet, i),
            mining.lockRemaining(wallet, i),
          ]);
          if (pos.closed) continue;

          const lpAmt = f18(pos.lpAmount);
          const pendAmt = f18(pend);
          const secsLeft = Number(lockLeft);
          const started = Number(pos.startTime);

          totalStakedLp += Number(lpAmt);
          totalPending += Number(pendAmt);

          list.push({
            id: i,
            lp: lpAmt,
            osgValue: f18(pos.osgValue),
            pending: pendAmt,
            paid: f18(pos.rewardPaid),
            startTime: started,
            secsLeft,
            daysLeft: Math.ceil(secsLeft / 86400),
            unlocked: secsLeft === 0 || lifted,
          });
        }
      }

      setPositions(list);
      setInfo({
        capacity: f18(capLp),
        filled: f18(totLp),
        capacityLeft: f18(capLeft),
        rateBps: Number(rateBps),
        dailyBudget: f18(budget),
        minDeposit: f18(minDep),
        termLifted: lifted,
        lpWeight: f18(lpW),
        isWired: wired,
        loaded: true,
        stakedLp: String(totalStakedLp),
        pendingTotal: String(totalPending),
      });
      setLpBalance(lpBal);
    } catch (e) {
      console.error("mining load failed", e);
    }
  }, [wallet]);

  useEffect(() => {
    loadRead();
    // Every stake, claim and withdraw reloads at once; this is only the
    // background refresh.
    const id = setVisibleInterval(loadRead, 30000);
    return () => clearVisibleInterval(id);
  }, [loadRead]);

  // live block pulse on Deposited / MiningClaimed events
  useEffect(() => {
    let mining;
    try {
     const p = miningProviderRef.current;
      mining = new Contract(ADDRESSES.lpMining, LP_MINING_ABI, p);
      const onEvt = () => { setBlockPulse(Date.now()); setBlockCount((c) => c + 1); };
      // live pulse off: polling for events overloaded the free RPCs
      
      return () => {
        mining.off("Deposited", onEvt);
        mining.off("Claimed", onEvt);
      };
    } catch (e) {}
  }, []);

  const nowSec = Math.floor(Date.now() / 1000);
  const lockUntil = 0; // v7: lock is per-position, checked on each position
  const unusedLockBase = info.firstDepositTime
    ? info.firstDepositTime + 24 * 3600
    : 0;
  const locked = lockUntil > nowSec;

  async function doAddLiq() {
    if (!wallet || busyLiq) return;
    const amt = Number(osgIn);
    if (!amt || amt <= 0) return;
    setBusyLiq(true);
    try {
      const signer = await ensureReady();
      if (!signer) {
        setBusyLiq(false);
        return;
      }
      const quote = await calculateRequiredPOL(signer.provider, String(osgIn));
      if (liqStep === 1) {
        await ensureOSGApproval(signer, quote.osgAmount);
        setLiqStep(2);
        showToast("OSG approved — now add liquidity", "ok");
      } else {
        await addLiquidityTx(signer, String(osgIn), quote.polAmount);
        setLiqStep(3);
        setOsgIn("");
        showToast("Liquidity added — LP is in your wallet", "ok");
        loadRead();
      }
    } catch (e) {
      showToast(txErr(e, "Liquidity was not added"), "err");
    }
    setBusyLiq(false);
  }

  async function doDeposit() {
    if (!amount || Number(amount) <= 0) {
      showToast("⚠️ Enter an amount");
      return;
    }
    if (Number(amount) < minDep) {
      showToast("⚠️ Minimum deposit is " + minDep.toFixed(2) + " LP");
      return;
    }
    const signer = await ensureReady();
    if (!signer) return;
    setBusy((b) => ({ ...b, dep: true }));
    try {
      const amt = parseUnits(String(amount), 18);
      const lpToken = new Contract(ADDRESSES.lpPair, LP_TOKEN_ABI, signer);
      const allowance = await lpToken.allowance(wallet, ADDRESSES.lpMining);
      if (allowance < amt) {
        showToast("1/2 — Approving LP token…");
        const txA = await lpToken.approve(ADDRESSES.lpMining, amt);
        await txA.wait();
      }
      const mining = new Contract(ADDRESSES.lpMining, LP_MINING_ABI, signer);
      // Ask the contract first; a refusal stops here and costs no gas.
      await mining.deposit.staticCall(amt);
      showToast("2/2 — Depositing…");
      const tx = await mining.deposit(amt);
      await tx.wait();
      showToast("✅ Deposited!");
      setAmount("");
      await loadRead();
    } catch (e) {
      showToast("❌ " + txErr(e, "Deposit failed"));
    } finally {
      setBusy((b) => ({ ...b, dep: false }));
    }
  }

  async function doWithdraw(posId) {
    // A withdraw always takes the whole position, so no amount is needed.
    // Lock check on THIS position (LPMining LOCK_PERIOD = 365 days, unless
    // termLifted). Not found -> fall through; staticCall below still guards.
    const pos = positions.find((p) => p.id === posId);
    if (
      pos &&
      !info.termLifted &&
      pos.startTime + 365 * 86400 > Math.floor(Date.now() / 1000)
    ) {
      showToast("⏳ This position is still inside its 365-day term");
      return;
    }
    const signer = await ensureReady();
    if (!signer) return;
    setBusy((b) => ({ ...b, wd: true }));
    try {
      const mining = new Contract(ADDRESSES.lpMining, LP_MINING_ABI, signer);
      await mining.withdraw.staticCall(posId);
      const tx = await mining.withdraw(posId, { gasLimit: (await mining.withdraw.estimateGas(posId)) + 900000n });
      await tx.wait();
      showToast("✅ Withdrawn!");
      await loadRead();
    } catch (e) {
      showToast("❌ " + txErr(e, "Withdraw failed"));
    } finally {
      setBusy((b) => ({ ...b, wd: false }));
    }
  }

  // 180 / 540-day lock (OSGLPMiningTiers). tier 0 = 180 days, tier 1 = 540.
  async function doDepositTier(tier) {
    const days = tier === 1 ? 540 : 180;
    if (!amount || Number(amount) <= 0) {
      showToast("⚠️ Enter an amount");
      return;
    }
    const signer = await ensureReady();
    if (!signer) return;
    setBusy((b) => ({ ...b, dep: true }));
    try {
      const amt = parseUnits(String(amount), 18);
      const tc = new Contract(ADDRESSES.lpTiers, LP_TIERS_ABI, signer);
      const lpToken = new Contract(ADDRESSES.lpPair, LP_TOKEN_ABI, signer);
      const [isPaused, minD, left, openN, bal] = await Promise.all([
        tc.paused(),
        tc.minDeposit(),
        tc.capacityLeft(),
        tc.openPositionCount(wallet),
        lpToken.balanceOf(wallet),
      ]);
      if (isPaused) {
        showToast("⏳ Opens shortly — 365 days is open now.");
        return;
      }
      if (amt < minD) {
        showToast("⚠️ Minimum deposit is " + Number(f18(minD)).toFixed(2) + " LP");
        return;
      }
      if (amt > left) {
        showToast(
          left < minD
            ? "⚠️ This lock is full right now. See 365 days above."
            : "⚠️ Only " + fmt(f18(left), 4) + " LP of room is left in this lock"
        );
        return;
      }
      if (Number(openN) >= 10) {
        showToast("⚠️ You have 10 open positions in this lock — the maximum");
        return;
      }
      if (amt > bal) {
        showToast("⚠️ Not enough LP in your wallet");
        return;
      }
      const allowance = await lpToken.allowance(wallet, ADDRESSES.lpTiers);
      if (allowance < amt) {
        showToast("1/2 — Approving LP token…");
        const txA = await lpToken.approve(ADDRESSES.lpTiers, amt);
        await txA.wait();
      }
      showToast("2/2 — Locking for " + days + " days…");
      await tc.deposit.staticCall(amt, tier);
      const tx = await tc.deposit(amt, tier, {
        gasLimit: (await tc.deposit.estimateGas(amt, tier)) + 900000n,
      });
      await tx.wait();
      showToast("✅ Locked until " + fmtGB(Date.now() + days * 86400000));
      setAmount("");
      setLockAgree(false);
      await loadRead();
    } catch (e) {
      showToast("❌ " + txErr(e, "Deposit failed"));
    } finally {
      setBusy((b) => ({ ...b, dep: false }));
    }
  }

  async function doWithdrawTier(posId) {
    const signer = await ensureReady();
    if (!signer) return;
    setBusy((b) => ({ ...b, wd: true }));
    try {
      const tc = new Contract(ADDRESSES.lpTiers, LP_TIERS_ABI, signer);
      await tc.withdraw.staticCall(posId);
      const tx = await tc.withdraw(posId, {
        gasLimit: (await tc.withdraw.estimateGas(posId)) + 900000n,
      });
      await tx.wait();
      showToast("✅ Withdrawn!");
      await loadRead();
    } catch (e) {
      showToast("❌ " + txErr(e, "Withdraw failed"));
    } finally {
      setBusy((b) => ({ ...b, wd: false }));
    }
  }

  async function doClaim() {
    await collectLpRewards({
      wallet, ensureReady, showToast, reload: loadRead, pending365: myPending,
      pendingTiers: (tierPositions || []).reduce((t, tp) => t + (Number(tp.pending) || 0), 0),
      onBusy: (on) => setBusy((b) => ({ ...b, cl: on })),
    });
  }

  const rateBps = Number(info.rateBps) || 0;
  const lpW = Number(info.lpWeight) || 0;
  const capNum = Number(info.capacity) || 0;
  const fillNum = Number(info.filled) || 0;
  const fillPct = capNum > 0 ? Math.min(100, (fillNum / capNum) * 100) : 0;
  const myLp = Number(info.stakedLp) || 0;
  const myPending = Number(info.pendingTotal) || 0;
  const minDep = Number(info.minDeposit) || 0;
  const lpBalNum = Number(lpBalance) || 0;

  // v7 pays lpAmount * lpWeight * rateBps / 10000 per day, capped by the
  // shared daily budget. Show the rate-based figure and flag the cap.
  const dailyFor = (lp) => (lp * lpW * rateBps) / 10000;
  const previewLp = myLp > 0 ? myLp : 100;
  const previewDaily = dailyFor(previewLp);
  const poolDemand = dailyFor(fillNum);
  const budgetNum = Number(info.dailyBudget) || 0;
  const overBudget = poolDemand > budgetNum && budgetNum > 0;

  // The contract's own minimum, in LP.
  const stakeMin = (own) => "Minimum " + (own != null ? own.toFixed(2) : "…") + " LP.";

  const fmtDate = (t) =>
    t ? new Date(t * 1000).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }) : "—";
  function fmtGB(ms) {
    return new Date(ms).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
  }

  // ---- selected lock ----
  const isTier = lockDays !== 365;
  const lockMin = isTier ? (tiers && tiers.minDeposit != null ? Number(tiers.minDeposit) : 0) : minDep;
  const underMin = Number(amount) > 0 && Number(amount) < lockMin;
  const tierIdx = lockDays === 540 ? 1 : 0;
  const ceilBps = {
    180: tiers ? tiers.max180 : null,
    365: tiers ? tiers.max365 : null,
    540: tiers ? tiers.max540 : null,
  };
  const liveBps = !isTier
    ? info.loaded
      ? rateBps
      : null
    : tiers
      ? lockDays === 540
        ? tiers.live540
        : tiers.live180
      : null;
  const tierCap = tiers && tiers.capacity != null ? Number(tiers.capacity) : null;
  const tierFill = tiers && tiers.filled != null ? Number(tiers.filled) : null;
  const tierFillPct =
    tierCap > 0 && tierFill != null ? Math.min(100, (tierFill / tierCap) * 100) : 0;
  // Full: less than 0.01 LP of room is left in the shared 180 / 540 capacity.
  const tierFull = tierCap > 0 && tierFill != null && !tiers._old && tierCap - tierFill < 0.01;
  const tierLpW = tiers && tiers.lpWeight != null ? Number(tiers.lpWeight) : 0;
  const unlockLabel = fmtGB(Date.now() + lockDays * 86400000);
  const tierPaused = isTier && tiers && tiers.paused === true;
  // 180 / 540 stay closed until the paused() read says false.
  const tierBlocked = isTier && !(tiers && !tiers._old && tiers.paused === false);
  const stakeW = isTier ? tierLpW : lpW;
  const stakeBps = isTier ? liveBps || 0 : rateBps;

  // ---- add-liquidity preview, for the selected lock ----
  const addLp = pool.osgRes > 0 ? (Number(osgIn) / pool.osgRes) * pool.lpSupply : 0;
  // 180 / 540 use the lpTiers lpWeight; if that read is missing, fall back
  // to the 365-day lpW so "Counted as" still shows the LP's value.
  const addW = isTier && tierLpW > 0 ? tierLpW : lpW;
  const addCounted = addLp * addW;
  // 365 keeps dailyFor; 180 / 540 use the live tier rate, or null ("—").
  const addPerDay = !isTier
    ? dailyFor(addLp)
    : liveBps != null
      ? (addCounted * liveBps) / 10000
      : null;

  // ---- every open position, both contracts ----
  const allPositions = positions
    .map((p) => ({
      key: "m" + p.id,
      id: p.id,
      days: 365,
      lp: p.lp,
      osgValue: p.osgValue,
      pending: p.pending,
      unlockAt: p.startTime + 365 * 86400, // LPMining LOCK_PERIOD = 365 days
      daysLeft: p.daysLeft,
      unlocked: p.unlocked,
    }))
    .concat(
      (tierPositions || []).map((p) => ({
        key: "t" + p.id,
        id: p.id,
        days: p.days,
        lp: p.lp,
        osgValue: p.osgValue,
        pending: p.pending,
        unlockAt: p.unlockAt,
        daysLeft: Math.max(0, Math.ceil((p.unlockAt - nowSec) / 86400)),
        unlocked: p.unlockAt <= nowSec,
      })),
    )
    .sort((a, b) => a.unlockAt - b.unlockAt);
  const tierPending = (tierPositions || []).reduce((t, p) => t + (Number(p.pending) || 0), 0);
  const allPending = myPending + tierPending;

  // Same look as the Home MARKET HERO card: dark gold gradient, gold
  // border and a 1px gold "shine" line along the top edge (absolute, so it
  // adds no height).
  const heroCard = {
    position: "relative",
    overflow: "hidden",
    background: "linear-gradient(165deg,var(--k-16140c, #16140C) 0%,var(--k-121118, #121118) 60%)",
    border: "1px solid var(--k-rgba_233_185_73_2, rgba(233,185,73,.2))",
    borderRadius: 20,
    padding: "18px 16px 16px",
    boxShadow: "0 8px 34px var(--k-rgba_0_0_0_4, rgba(0,0,0,.4))",
  };
  const shine = (
    <div
      style={{
        position: "absolute",
        top: 0,
        left: 0,
        right: 0,
        height: 1,
        background: "linear-gradient(90deg,transparent," + C.gold2 + ",transparent)",
      }}
    ></div>
  );

  // The calculator, on its own in both layouts.
  const calcBody = (onUse) => (
    <LpCalcBody
      polPerOsg={pool.polPerOsg}
      polUsd={polUsd}
      unit={calcUnit}
      setUnit={setCalcUnit}
      amt={calcAmt}
      setAmt={setCalcAmt}
      scrollId="miningCalc"
      pool={pool}
      lpW={addW}
      bps={liveBps != null ? liveBps : ceilBps[lockDays]}
      unlockLabel={unlockLabel}
      minLp={isTier ? (tiers && tiers.minDeposit != null ? Number(tiers.minDeposit) : 0) : minDep}
      capLeft={
        isTier
          ? tiers && !tiers._old && tiers.capacityLeft != null
            ? Number(tiers.capacityLeft)
            : null
          : info.loaded && capNum > 0
            ? capNum - fillNum
            : null
      }
      onUse={onUse}
    />
  );

  return (
    <div className="page stag">
      <div
        className="page-head"
        style={{ display: "flex", alignItems: "center", gap: 10 }}
      >
        <span
          onClick={() => setTab("dashboard")}
          style={{ cursor: "pointer", fontSize: 20, color: C.txt2 }}
        >
          ←
        </span>
        <h1 style={{ margin: 0 }}>Mining</h1>
      </div>

      {/* ---------- choose lock ---------- */}
      <div style={heroCard}>
        {shine}
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <div className="sec">Choose your lock</div>
          <span
            style={{
              fontSize: 11,
              fontWeight: 800,
              letterSpacing: ".12em",
              color: "var(--k-8ab4ff, #8AB4FF)",
              background: "var(--k-rgba_90_150_255_12, rgba(90,150,255,.12))",
              border: "1px solid var(--k-rgba_90_150_255_45, rgba(90,150,255,.45))",
              padding: "2px 7px",
              borderRadius: 999,
            }}
          >
            NEW
          </span>
        </div>
        <div
          role="group"
          aria-label="Lock period"
          style={{ display: "grid", gridTemplateColumns: "repeat(3,minmax(0,1fr))", gap: 8, marginTop: 12 }}
        >
          {[180, 365, 540].map((d) => {
            const on = lockDays === d;
            const cb = ceilBps[d];
            return (
              <button
                key={d}
                aria-pressed={on}
                onClick={() => {
                  setLockDays(d);
                  setLockAgree(false);
                }}
                style={{
                  minWidth: 0,
                  textAlign: "center",
                  cursor: "pointer",
                  color: C.txt,
                  background: on ? "var(--k-rgba_247_210_122_07, rgba(247,210,122,.07))" : C.bg2 || "var(--k-0c0c12, #0c0c12)",
                  border: "1px solid " + (on ? C.gold1 : C.line),
                  boxShadow: on ? "0 0 18px var(--k-rgba_247_210_122_22, rgba(247,210,122,.22))" : "none",
                  borderRadius: 14,
                  padding: "12px 4px 10px",
                }}
              >
                <div style={{ fontFamily: "'JetBrains Mono',monospace", fontSize: 26, fontWeight: 700, letterSpacing: "-.02em", lineHeight: 1 }}>
                  {d}
                </div>
                <div style={{ fontSize: 11, letterSpacing: ".14em", color: C.txt3, fontWeight: 700, marginTop: 4 }}>
                  DAYS
                </div>
                {cb != null && (
                  <div style={{ fontFamily: "'JetBrains Mono',monospace", fontSize: 11, color: C.gold1, marginTop: 6 }}>
                    up to {(cb / 100).toFixed(2)}%
                  </div>
                )}
              </button>
            );
          })}
        </div>

        <div className="sec" style={{ marginTop: 18 }}>Paying now</div>
        <div style={{ display: "flex", alignItems: "baseline", gap: 8, margin: "12px 0 2px" }}>
          <span style={{ fontFamily: "'JetBrains Mono',monospace", fontSize: 40, fontWeight: 700, letterSpacing: "-.03em", color: C.gold1, lineHeight: 1 }}>
            {liveBps != null ? (liveBps / 100).toFixed(2) : (isTier ? tiers : info.loaded) ? "—" : "…"}
          </span>
          <span style={{ fontSize: 14, color: C.txt2 }}>% a day</span>
        </div>
        {!isTier ? (
          <>
            <div style={{ fontSize: 12.5, color: C.txt3, marginTop: 8 }}>
              {info.loaded ? fmt(info.filled, 2) + " of " + fmt(info.capacity, 0) + " LP staked across the pool" : "Reading the pool…"}
            </div>
            <div style={{ height: 4, background: "var(--k-191921, #191921)", borderRadius: 3, marginTop: 10, overflow: "hidden" }}>
              <div style={{ height: "100%", width: fillPct + "%", background: "linear-gradient(90deg,var(--k-f7d27a, #F7D27A),var(--k-e0bd6d, #e0bd6d))" }} />
            </div>
            {overBudget && (
              <div style={{ fontSize: 11.5, color: C.txt3, lineHeight: 1.55, marginTop: 10 }}>
                The pool is drawing more than the daily budget, so payouts are being
                shared down proportionally.
              </div>
            )}
            {info.loaded && !info.isWired && (
              <div style={{ fontSize: 11.5, color: C.red, marginTop: 10 }}>
                Not wired to the reward pool — rewards are not accruing.
              </div>
            )}
          </>
        ) : (
          <>
            {/* 180 and 540 days share one capacity in OSGLPMiningTiers. */}
            <div style={{ fontSize: 12.5, color: C.txt3, marginTop: 8 }}>
              {!tiers
                ? "Reading the lock…"
                : tierCap != null && tierFill != null
                  ? fmt(tiers.filled, 2) + " of " + fmt(tiers.capacity, 0) + " LP staked in this lock"
                  : ""}
            </div>
            {tierCap != null && tierFill != null && (
              <div style={{ height: 4, background: "var(--k-191921, #191921)", borderRadius: 3, marginTop: 10, overflow: "hidden" }}>
                <div style={{ height: "100%", width: tierFillPct + "%", background: "linear-gradient(90deg,var(--k-f7d27a, #F7D27A),var(--k-e0bd6d, #e0bd6d))" }} />
              </div>
            )}
            {tierFull && (
              <div className="note" style={{ marginTop: 12 }}>
                <span>ℹ️</span>
                <span>180 and 540 days are full right now. See 365 days above.</span>
              </div>
            )}
          </>
        )}

        <div
          style={{
            background: "var(--k-rgba_233_185_73_06, rgba(233,185,73,.06))",
            border: "1px solid var(--k-rgba_233_185_73_35, rgba(233,185,73,.35))",
            borderRadius: 14,
            padding: "12px 14px",
            marginTop: 14,
            fontSize: 12.5,
            color: C.txt2,
            lineHeight: 1.6,
          }}
        >
          <b style={{ color: C.gold1, fontWeight: 600 }}>Locked for {lockDays} days.</b>{" "}
          LP added today unlocks on <span style={{ color: C.blue }}>{unlockLabel}</span>. Reward can be claimed at any
          time along the way.
        </div>
      </div>

      {/* ---------- make LP: the same box as on the new Home ---------- */}
      {newHomeOn() ? (
        <>
          <MakeLpCard
            key={wallet || "none"} fresh own={{ osg: osgBal, pol: polBal }}
            C={C} wallet={wallet} polUsd={polUsd} getReadProvider={getReadProvider} onConnect={onConnect}
            onOpen={function (view) { setTab(view || "makelp"); }}
          />
          <details className="nh-calc" id="miningCalc">
            <summary>LP calculator and daily reward</summary>
            {calcBody(null)}
          </details>
        </>
      ) : null}
      {/* ---------- LP calculator (same maths as Home) ---------- */}
      {newHomeOn() ? null : <div id="miningCalc" style={heroCard}>
        {shine}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
          <div style={{ fontSize: 15, fontWeight: 800, color: C.txt }}>LP Calculator</div>
          <span style={{ fontSize: 11, color: C.txt3 }}>{lockDays + "-day lock"}</span>
        </div>
        {calcBody((osg) => {
          setOsgIn(osg > 0 ? String(osg) : "");
          const el = document.getElementById("addLiqCard");
          if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
        })}
      </div>}

      <LegacyMining wallet={wallet} ensureReady={ensureReady} showToast={showToast} />{/* ---------- create LP ---------- */}
      {newHomeOn() ? null : <div id="addLiqCard" style={heroCard}>
        {shine}
        <div className="sec">Add liquidity</div>
        <div style={{ fontSize: 12.5, color: C.txt2, lineHeight: 1.6, marginTop: 8 }}>
          Add OSG and POL together. The LP token lands in your wallet — you never
          leave the app.
        </div>

        <div style={{ background: C.bg2 || "var(--k-0c0c12, #0c0c12)", border: "1px solid " + C.line, borderRadius: 14, padding: 14, marginTop: 14 }}>
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11, color: C.txt3 }}>
            <span>OSG to add</span>
            <span>Balance {osgBal.toFixed(2)}</span>
          </div>
          <input
            value={osgIn}
            onChange={(e) => setOsgIn(e.target.value.replace(/[^0-9.]/g, ""))}
            placeholder="0.0"
            inputMode="decimal"
            style={{
              width: "100%", background: "transparent", border: 0, outline: 0,
              color: C.txt, fontFamily: "'JetBrains Mono',monospace",
              fontSize: 24, fontWeight: 700, marginTop: 8, letterSpacing: "-.02em",
            }}
          />
        </div>

        {Number(osgIn) > 0 && pool.polPerOsg > 0 && (
          <div style={{ marginTop: 14, paddingTop: 14, borderTop: "1px solid " + C.line }}>
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13, color: C.txt2, padding: "5px 0" }}>
              <span>POL needed</span>
              <b style={{ color: C.blue, fontFamily: "'JetBrains Mono',monospace" }}>
                {(Number(osgIn) * pool.polPerOsg).toFixed(2)}
              </b>
            </div>
            {pool.osgPerLp > 0 && (
              <>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13, color: C.txt2, padding: "5px 0" }}>
                  <span>You receive</span>
                  <b style={{ color: C.txt, fontFamily: "'JetBrains Mono',monospace" }}>
                    {((Number(osgIn) / pool.osgRes) * pool.lpSupply).toFixed(2)} LP
                  </b>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13, color: C.txt2, padding: "5px 0" }}>
                  <span>Counted as</span>
                  <b style={{ color: toneNum(addCounted, "osg"), fontFamily: "'JetBrains Mono',monospace" }}>
                    {addCounted.toFixed(0)} OSG
                  </b>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13, color: C.txt2, padding: "5px 0" }}>
                  <span>Up to / day</span>
                  <b style={{ color: toneNum(addPerDay != null ? addPerDay : "—", "good"), fontFamily: "'JetBrains Mono',monospace" }}>
                    {addPerDay != null ? addPerDay.toFixed(addPerDay < 10 ? 3 : 2) + " OSG" : "—"}
                  </b>
                </div>
              </>
            )}
          </div>
        )}

        <label style={{ display: "flex", gap: 9, alignItems: "flex-start", marginTop: 14, fontSize: 12, color: C.txt2, lineHeight: 1.5, cursor: "pointer" }}>
          <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} style={{ marginTop: 2 }} />
          <span>I understand the value of my LP can go down as well as up.</span>
        </label>

        <button
          className="btn-gold"
          style={{ marginTop: 14 }}
          disabled={busyLiq || !wallet || !agree || !(Number(osgIn) > 0)}
          onClick={doAddLiq}
        >
          {busyLiq ? <span className="spin" /> : "Add liquidity"}
        </button>
        <div style={{ fontSize: 11.5, color: C.txt3, marginTop: 9, lineHeight: 1.55 }}>
          Keep about 2 POL spare for gas. Slippage 1.5%; unused POL is refunded.
        </div>
      </div>}

      {/* ---------- stake LP ---------- */}
      <div style={heroCard}>
        {shine}
        <div className="sec">Stake LP</div>
        <div style={{ background: C.bg2 || "var(--k-0c0c12, #0c0c12)", border: "1px solid " + C.line, borderRadius: 14, padding: 14, marginTop: 12 }}>
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11, color: C.txt3 }}>
            <span>Amount</span>
            <span
              onClick={() => setAmount(String(lpBalNum))}
              style={{ cursor: "pointer", color: C.gold1 }}
            >
              Balance {lpBalNum.toFixed(4)} LP
            </span>
          </div>
          <input
            value={amount}
            onChange={(e) => setAmount(e.target.value.replace(/[^0-9.]/g, ""))}
            placeholder="0.0"
            inputMode="decimal"
            style={{
              width: "100%", background: "transparent", border: 0, outline: 0,
              color: C.txt, fontFamily: "'JetBrains Mono',monospace",
              fontSize: 24, fontWeight: 700, marginTop: 8, letterSpacing: "-.02em",
            }}
          />
        </div>

        {Number(amount) > 0 && stakeW > 0 && (
          <div style={{ fontSize: 12.5, color: C.txt2, marginTop: 12 }}>
            Counted as{" "}
            <b style={{ color: C.gold1, fontFamily: "'JetBrains Mono',monospace" }}>
              {(Number(amount) * stakeW).toFixed(0)} OSG
            </b>{" "}
            — about{" "}
            <b style={{ color: toneNum((Number(amount) * stakeW * stakeBps) / 10000, "good"), fontFamily: "'JetBrains Mono',monospace" }}>
              {((Number(amount) * stakeW * stakeBps) / 10000).toFixed(2)} OSG
            </b>{" "}
            a day.
          </div>
        )}

        {underMin ? (
          <div role="alert" style={{ fontSize: 12.5, color: C.red, marginTop: 10, lineHeight: 1.5 }}>
            {"This lock takes " + lockMin.toFixed(2) + " LP or more."}
          </div>
        ) : null}

        <label style={{ display: "flex", gap: 9, alignItems: "flex-start", marginTop: 14, fontSize: 12, color: C.txt2, lineHeight: 1.5, cursor: "pointer" }}>
          <input type="checkbox" checked={lockAgree} onChange={(e) => setLockAgree(e.target.checked)} style={{ marginTop: 2 }} />
          <span>
            My LP stays locked until {unlockLabel}. It cannot be withdrawn earlier.
          </span>
        </label>

        <button
          className="btn-gold"
          style={{ marginTop: 14 }}
          disabled={busy.dep || !lockAgree || tierBlocked || underMin}
          onClick={() => (isTier ? doDepositTier(tierIdx) : doDeposit())}
        >
          {busy.dep ? (
            <span className="spin" />
          ) : tierPaused ? (
            "Opens shortly — 365 days is open now."
          ) : (
            "Lock LP for " + lockDays + " days"
          )}
        </button>
        <div style={{ fontSize: 11.5, color: C.txt3, marginTop: 9, lineHeight: 1.55 }}>
          {!isTier
            ? positions.length >= 5
              ? "You have 5 open positions — the maximum. Withdraw one before staking again."
              : stakeMin(minDep) + " Up to 5 open positions per wallet in this lock."
            : tiers && !tiers._old && tiers.openCount >= 10
              ? "You have 10 open positions in this lock — the maximum. Withdraw one before locking again."
              : stakeMin(tiers && tiers.minDeposit != null ? Number(tiers.minDeposit) : null) +
                " Up to 10 open positions per wallet across 180 and 540 days."}
        </div>
      </div>

      {/* ---------- positions ---------- */}
      <div style={heroCard}>
        {shine}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
          <div>
            <div className="sec">Ready to claim</div>
            <div style={{ fontFamily: "'JetBrains Mono',monospace", fontSize: 24, fontWeight: 700, marginTop: 7, color: toneNum(allPending.toFixed(4), "good"), letterSpacing: "-.02em" }}>
              {allPending.toFixed(4)}
            </div>
          </div>
          <button
            className="btn-gold"
            style={{ width: "auto", padding: "11px 20px", margin: 0, fontSize: 13.5 }}
            disabled={busy.cl || !wallet || allPending <= 0}
            onClick={doClaim}
          >
            {busy.cl ? <span className="spin" /> : "Claim all"}
          </button>
        </div>
        <div style={{ fontSize: 11.5, color: C.txt3, marginTop: 6 }}>
          One claim collects from every lock.
        </div>

        <div className="sec" style={{ marginTop: 22 }}>
          Positions · {allPositions.length}
        </div>

        {allPositions.length === 0 && (
          <div style={{ textAlign: "center", color: C.txt3, fontSize: 12.5, padding: "22px 10px", lineHeight: 1.7 }}>
            No LP staked yet.
            <br />
            Make LP above, then stake it to open your first position.
          </div>
        )}

        {allPositions.map((p) => (
          <div
            key={p.key}
            style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, padding: "13px 0", borderTop: "1px solid " + C.line }}
          >
            <div style={{ minWidth: 0 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                <span
                  style={{
                    fontSize: 11,
                    fontWeight: 700,
                    color: C.gold1,
                    border: "1px solid var(--k-rgba_247_210_122_55, rgba(247,210,122,.55))",
                    borderRadius: 6,
                    padding: "1px 6px",
                    whiteSpace: "nowrap",
                  }}
                >
                  {p.days} d
                </span>
                <span style={{ fontFamily: "'JetBrains Mono',monospace", fontSize: 13.5, fontWeight: 700, color: C.txt }}>
                  {Number(p.lp).toFixed(4)} LP · ≈ {Number(p.osgValue).toFixed(1)} OSG
                </span>
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 11.5, color: C.txt3, marginTop: 6, flexWrap: "wrap" }}>
                <span>Unlocks <span style={{ color: C.blue }}>{fmtGB(p.unlockAt * 1000)}</span></span>
                {p.unlocked ? (
                  <button
                    className="btn-ghost"
                    style={{ width: "auto", margin: 0, padding: "4px 12px", fontSize: 12 }}
                    disabled={busy.wd || !wallet}
                    onClick={() => (p.days === 365 ? doWithdraw(p.id) : doWithdrawTier(p.id))}
                  >
                    {busy.wd ? <span className="spin" /> : "Withdraw"}
                  </button>
                ) : (
                  <span style={{ color: daysTone(p.daysLeft) }}>· {p.daysLeft === 1 ? "1 day left" : p.daysLeft + " days left"}</span>
                )}
              </div>
            </div>
            <div style={{ fontFamily: "'JetBrains Mono',monospace", fontSize: 13, color: toneNum(Number(p.pending).toFixed(4), "good"), whiteSpace: "nowrap", textAlign: "right" }}>
              {Number(p.pending).toFixed(4)} OSG
            </div>
          </div>
        ))}

        <div style={{ fontSize: 11.5, color: C.txt3, marginTop: 12, lineHeight: 1.55 }}>
          Withdraw appears on a position once its lock ends.
        </div>
      </div>
    </div>
  );
}
// IPFS helpers (talk to our own /api routes; no secrets here)
async function uploadToIpfs(content) {
  const r = await fetch("/api/pinata-upload", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ content: content }),
  });
  if (!r.ok) throw new Error("IPFS upload failed");
  const data = await r.json();
  if (!data.cid) throw new Error("No CID returned");
  return data.cid;
}
// Upload pass: one wallet signature per day proves who is uploading.
var uploadAuthCache = null;
async function getUploadAuth(signer, wallet) {
  var w = String(wallet).toLowerCase();
  var now = Math.floor(Date.now() / 1000);
  var key = "osgUploadAuth:" + w;
  if (uploadAuthCache && uploadAuthCache.w === w && uploadAuthCache.exp > now + 300) return uploadAuthCache;
  try {
    var saved = JSON.parse(sessionStorage.getItem(key) || "null");
    if (saved && saved.w === w && saved.exp > now + 300) { uploadAuthCache = saved; return saved; }
  } catch (e) {}
  var exp = now + 86400;
  var sig = await signer.signMessage("OSG-UPLOAD|137|" + w + "|" + exp);
  uploadAuthCache = { w: w, exp: exp, sig: sig };
  try { sessionStorage.setItem(key, JSON.stringify(uploadAuthCache)); } catch (e) {}
  return uploadAuthCache;
}
// The assistant counts messages per wallet, so the wallet signs a free
// message once; the pass lasts seven days on this phone. A chat sign-in
// counts too. The text must match signText in api/ai-assistant.js.
function aiPassOf(wallet, noChat) {
  var w = String(wallet || "").toLowerCase();
  if (!w) return "";
  try {
    var saved = JSON.parse(localStorage.getItem("osg:ai:pass:" + w) || "null");
    if (saved && saved.t && saved.exp > Math.floor(Date.now() / 1000) + 60) return saved.t;
  } catch (e) {}
  if (noChat) return "";
  var chat = loadSession(w);
  return chat && chat.t ? chat.t : "";
}
function aiPassForget(wallet) {
  try { localStorage.removeItem("osg:ai:pass:" + String(wallet || "").toLowerCase()); } catch (e) {}
}
async function aiSignIn(wallet) {
  if (!window.ethereum) throw new Error("Wallet not found");
  var w = String(wallet).toLowerCase();
  var at = Math.floor(Date.now() / 1000);
  var signer = await new BrowserProvider(window.ethereum).getSigner();
  var sig = await signer.signMessage(
    "OSG Assistant sign-in\n\nThis shows the wallet is yours, so your hourly messages stay yours.\nIt is FREE and does NOT send a transaction.\n\nWallet: " + w + "\nTime: " + at
  );
  var r = await fetch("/api/ai-assistant", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ signIn: { wallet: w, at: at, sig: sig } }),
  });
  var d = await r.json().catch(function () { return {}; });
  if (!r.ok) throw new Error(d.error || "Sign-in did not work. Please try again.");
  if (d.pass) {
    try { localStorage.setItem("osg:ai:pass:" + w, JSON.stringify({ t: d.pass, exp: d.exp })); } catch (e) {}
  }
  return d.pass || "";
}
// A photo or file for the free chat: the chat sign-in stands in for the upload pass.
async function uploadForChat(content, pass) {
  const r = await fetch("/api/pinata-upload", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ content: content, chat: pass }) });
  const d = await r.json().catch(function () { return {}; });
  if (!r.ok || !d.cid) throw new Error(d.error || "The photo did not upload. Try again.");
  return d.cid;
}
async function uploadToIpfsAuth(content, signer, wallet) {
  var auth = await getUploadAuth(signer, wallet);
  const r = await fetch("/api/pinata-upload", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ content: content, auth: auth }),
  });
  if (r.status === 401) {
    uploadAuthCache = null;
    try { sessionStorage.removeItem("osgUploadAuth:" + auth.w); } catch (e) {}
  }
  if (!r.ok) {
    var m = "";
    try { m = (await r.json()).error || ""; } catch (e) {}
    throw new Error("IPFS upload failed" + (m ? ": " + m : ""));
  }
  const data = await r.json();
  if (!data.cid) throw new Error("No CID returned");
  return data.cid;
}
// Caption fonts: the phone's own Noto fonts cover Marathi, Hindi, Kannada,
// Telugu, Tamil and Gujarati.
var CAPTION_FONT = '"Noto Sans", "Noto Sans Devanagari", "Noto Sans Kannada", "Noto Sans Telugu", "Noto Sans Tamil", "Noto Sans Gujarati", system-ui, sans-serif';
// Draws the caption in a soft dark band across the top ~22% of the picture.
// The font shrinks until the text fits 90% of the width, on one or two lines.
// Greeting (caption) big and gold across the top; motivation line (wish) in
// a dark band at the bottom, left-aligned and kept left of the logo stamp.
// Text wraps on spaces only, so a Devanagari or Kannada word is never split;
// a word that is still too wide makes the font smaller instead.
function drawCaption(x, w, h, caption, wish) {
  var outlined = function (text, tx, ty, sz, color, maxW) {
    x.save();
    x.shadowColor = "var(--k-rgba_0_0_0_0_6, rgba(0,0,0,0.6))";
    x.shadowBlur = Math.round(sz * 0.15);
    x.lineWidth = Math.max(2, Math.round(sz * 0.08));
    x.strokeStyle = "rgba(0,0,0,0.75)";
    x.strokeText(text, tx, ty, maxW);
    x.restore();
    x.fillStyle = color;
    x.fillText(text, tx, ty, maxW);
  };
  // Greedy word wrap at this font; null when a word is too wide or it needs more than maxLines.
  var wrap = function (text, weight, size, maxW, maxLines) {
    x.font = weight + " " + size + "px " + CAPTION_FONT;
    // a lone dash stays on the line of the word before it
    var words = text.replace(/ ([\u2014\u2013-]) /g, "\u00a0$1 ").split(" "), lines = [], cur = "";
    for (var i = 0; i < words.length; i++) {
      if (x.measureText(words[i]).width > maxW) return null;
      var next = cur ? cur + " " + words[i] : words[i];
      if (x.measureText(next).width <= maxW) cur = next;
      else { lines.push(cur); cur = words[i]; }
    }
    if (cur) lines.push(cur);
    return lines.length <= maxLines ? lines : null;
  };

  // Top: greeting.
  var top = Math.round(h * 0.24);
  var g = x.createLinearGradient(0, 0, 0, top);
  g.addColorStop(0, "rgba(0,0,0,0.55)");
  g.addColorStop(1, "rgba(0,0,0,0)");
  x.fillStyle = g;
  x.fillRect(0, 0, w, top);
  var capW = w * 0.9, size = Math.round(h * 0.11), minSize = Math.max(12, Math.round(h * 0.035)), lines = null;
  // One line preferred down to ~7% of the height, then two lines.
  for (var s1 = size; s1 >= Math.round(h * 0.07) && !lines; s1 -= 2) { lines = wrap(caption, "700", s1, capW, 1); size = s1; }
  for (var s2 = Math.round(h * 0.11); s2 > minSize && !lines; s2 -= 2) {
    if (s2 * 2.3 > top * 0.95) continue;
    lines = wrap(caption, "700", s2, capW, 2);
    size = s2;
  }
  if (!lines) { size = minSize; lines = wrap(caption, "700", size, capW, 2) || [caption]; }
  x.font = "700 " + size + "px " + CAPTION_FONT;
  x.textAlign = "center";
  x.textBaseline = "middle";
  x.lineJoin = "round";
  var lh = size * 1.15, y0 = top * 0.45 - ((lines.length - 1) * lh) / 2;
  for (var k = 0; k < lines.length; k++) outlined(lines[k], w / 2, y0 + k * lh, size, "var(--k-f7d27a, #F7D27A)", capW);
  if (!wish) return;

  // Bottom: motivation line, left of the logo (same size and margin as stampLogo).
  var bb = Math.round(h * 0.26), ls = Math.round(w * 0.16), lm = Math.round(w * 0.03);
  var gb = x.createLinearGradient(0, h, 0, h - bb);
  gb.addColorStop(0, "rgba(0,0,0,0.6)");
  gb.addColorStop(1, "rgba(0,0,0,0)");
  x.fillStyle = gb;
  x.fillRect(0, h - bb, w, bb);
  var wW = w - ls - 3 * lm, ws = Math.round(h * 0.046), wMin = Math.max(12, Math.round(h * 0.022)), wl = null;
  for (; ws >= wMin && !wl; ws -= 1) wl = wrap(wish, "600", ws, wW, 3);
  if (wl) ws += 1;
  else { ws = wMin; wl = wrap(wish, "600", ws, wW, 4) || [wish]; }
  x.font = "600 " + ws + "px " + CAPTION_FONT;
  x.textAlign = "left";
  var wlh = ws * 1.3, gap = ws * 0.5;
  var blockH = gap + wl.length * wlh;
  var by = h - bb / 2 - blockH / 2;
  // thin gold accent line above the first motivation line
  x.fillStyle = "#E9B949";
  x.fillRect(lm, Math.round(by), Math.round(w * 0.18), 2);
  for (var j = 0; j < wl.length; j++) outlined(wl[j], lm, by + gap + wlh * (j + 0.5), ws, "var(--k-fff6e0, #FFF6E0)", wW);
  x.textAlign = "center";
}
// Stamps the real OSG logo (LOGO) in the bottom-right corner of a generated
// picture. When a caption (and wish) is given it is drawn first, across the top.
function stampLogo(src, caption, wish) {
  return new Promise(function (resolve) {
    var bg = new Image();
    bg.onerror = function () { resolve(src); };
    bg.onload = function () {
      var lg = new Image();
      lg.onerror = function () { resolve(src); };
      lg.onload = function () {
        try {
          var c = document.createElement("canvas");
          c.width = bg.naturalWidth;
          c.height = bg.naturalHeight;
          var x = c.getContext("2d");
          x.drawImage(bg, 0, 0);
          if (caption) drawCaption(x, c.width, c.height, caption, wish);
          var s = Math.round(c.width * 0.16), m = Math.round(c.width * 0.03);
          var px = c.width - s - m, py = c.height - s - m, r = Math.round(s * 0.22);
          var box = function () {
            x.beginPath();
            x.moveTo(px + r, py);
            x.arcTo(px + s, py, px + s, py + s, r);
            x.arcTo(px + s, py + s, px, py + s, r);
            x.arcTo(px, py + s, px, py, r);
            x.arcTo(px, py, px + s, py, r);
            x.closePath();
          };
          x.save();
          box();
          x.clip();
          x.drawImage(lg, px, py, s, s);
          x.restore();
          x.lineWidth = Math.max(2, Math.round(s * 0.03));
          x.strokeStyle = "#E9B949";
          box();
          x.stroke();
          resolve(c.toDataURL("image/jpeg", 0.92));
        } catch (e) {
          resolve(src);
        }
      };
      lg.src = LOGO;
    };
    bg.src = src;
  });
}
// Cuts text to at most n graphemes, so a Devanagari or Kannada letter is never split.
function cutGraphemes(t, n) {
  t = String(t || "");
  if (typeof Intl !== "undefined" && Intl.Segmenter) {
    var parts = Array.from(new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(t), function (x) { return x.segment; });
    return parts.length > n ? parts.slice(0, n).join("").trim() : t;
  }
  return Array.from(t).slice(0, n).join("").trim();
}
// Splits "idea || TEXT: words" (assistant) or "idea || words" (/image) into
// the idea and the text to print. No "||" means no text.
function splitImageLine(line) {
  var s = String(line || "");
  var k = s.indexOf("||");
  if (k < 0) return { idea: s.trim(), text: "" };
  var text = s.slice(k + 2).split("\n")[0].replace(/^\s*TEXT\s*:/i, "").trim().replace(/^["'\u201c\u201d]+|["'\u201c\u201d]+$/g, "").trim();
  return { idea: s.slice(0, k).trim(), text: cutGraphemes(text, 40) };
}
// Picture: same daily upload pass, then /api/ai-image (10 per wallet per day, 5 per hour).
// `original` is the member's own words, so the caption keeps their language;
// `text` is the greeting the assistant wants printed on the picture.
async function makeOsgImage(idea, wallet, original, text) {
  if (!window.ethereum) throw new Error("Wallet not found");
  var signer = await new BrowserProvider(window.ethereum).getSigner();
  var auth = await getUploadAuth(signer, wallet);
  var r = await fetch("/api/ai-image", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ prompt: idea, original: original || "", text: text || "", auth: auth }),
  });
  if (r.status === 401) {
    uploadAuthCache = null;
    try { sessionStorage.removeItem("osgUploadAuth:" + auth.w); } catch (e) {}
  }
  var d = {};
  try { d = await r.json(); } catch (e) {}
  if (d.image) {
    var cap = typeof d.caption === "string" ? d.caption.trim().slice(0, 200) : "";
    var wish = cap && typeof d.wish === "string" ? d.wish.trim().slice(0, 300) : "";
    return { image: await stampLogo(d.image, cap, wish) };
  }
  if (d.refused) return { text: d.reason || "This picture cannot be made. Please try a different idea." };
  return { text: d.error || "Could not make the picture right now. Please try again." };
}
// True when the phone can share an image file (Web Share API level 2).
function canShareImage() {
  try {
    return !!(navigator.share && navigator.canShare && navigator.canShare({ files: [new File([""], "osg-picture.jpg", { type: "image/jpeg" })] }));
  } catch (e) {
    return false;
  }
}
async function shareImage(dataUrl) {
  try {
    var blob = await (await fetch(dataUrl)).blob();
    var file = new File([blob], "osg-picture.jpg", { type: blob.type || "image/jpeg" });
    if (navigator.canShare && navigator.canShare({ files: [file] })) await navigator.share({ files: [file] });
  } catch (e) {
    // the member closed the share sheet, or sharing is not available
  }
}
async function fetchFromIpfs(cid) {
  const r = await fetch("/api/ipfs-fetch?cid=" + encodeURIComponent(cid));
  if (!r.ok) throw new Error("IPFS fetch failed");
  const data = await r.json();
  return data.osg;
}
// ===== Media helpers (photo / file in chat) =====

// Read a File as a base64 data URL (small non-image files).
function fileToDataUrl(file) {
  return new Promise(function (resolve, reject) {
    var fr = new FileReader();
    fr.onload = function () {
      resolve(fr.result);
    };
    fr.onerror = function () {
      reject(new Error("read failed"));
    };
    fr.readAsDataURL(file);
  });
}

// Compress an image File via canvas -> base64 data URL (keeps payload small).
function compressImage(file, maxDim, quality) {
  if (maxDim === undefined) maxDim = 1024;
  if (quality === undefined) quality = 0.7;
  return new Promise(function (resolve, reject) {
    var url = URL.createObjectURL(file);
    var img = new Image();
    img.onload = function () {
      var w = img.width,
        h = img.height;
      if (w > h && w > maxDim) {
        h = Math.round((h * maxDim) / w);
        w = maxDim;
      } else if (h >= w && h > maxDim) {
        w = Math.round((w * maxDim) / h);
        h = maxDim;
      }
      var canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      var ctx = canvas.getContext("2d");
      ctx.drawImage(img, 0, 0, w, h);
      URL.revokeObjectURL(url);
      try {
        resolve(canvas.toDataURL("image/jpeg", quality));
      } catch (e) {
        reject(e);
      }
    };
    img.onerror = function () {
      URL.revokeObjectURL(url);
      reject(new Error("image load failed"));
    };
    img.src = url;
  });
}

// Turn a selected File into an encrypt-ready payload.
// Returns { kind:"image"|"file", dataUrl, name }.
async function fileToPayload(file) {
  var isImg = file.type && file.type.indexOf("image/") === 0;
  var dataUrl;
  if (isImg) {
    dataUrl = await compressImage(file, 1600, 0.85);
    if (dataUrl.length > 400000) dataUrl = await compressImage(file, 1280, 0.8);
    if (dataUrl.length > 400000) dataUrl = await compressImage(file, 1024, 0.7);
    if (dataUrl.length > 400000) dataUrl = await compressImage(file, 800, 0.6);
  } else {
    dataUrl = await fileToDataUrl(file);
  }
  return {
    kind: isImg ? "image" : "file",
    dataUrl: dataUrl,
    name: file.name || (isImg ? "photo.jpg" : "file"),
  };
}

// Generous message cap (IPFS removes the old ~65-char on-chain limit).
const MAX_MSG = 1000;

const CALL_ICON = <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 4h3.500l1.700 4.300-2.200 1.600a12 12 0 0 0 6.100 6.100l1.600-2.200L20 15.500V19a2 2 0 0 1-2 2A15 15 0 0 1 3 6a2 2 0 0 1 2-2z" /></svg>;
function Messenger({
  wallet,
  network,
  getProvider,
  ensureReady,
  showToast,
  t,
  onScreenChange,
  onConnect,
}) {
  const CHAT_THEMES = {
    midnight: {
      bg: "linear-gradient(180deg,#0a0a0d,#080809)",
      head: "linear-gradient(180deg,rgba(240,165,0,.08),rgba(10,10,13,0))",
      headTxt: "#ffffff",
      headSub: "#8b93a2",
      inBg: "#1b1c23",
      inTxt: "#e9edf3",
      inEdge: "rgba(255,255,255,.06)",
      outBg: "linear-gradient(180deg,#332a14,#2b2412)",
      outTxt: "#f5ecd6",
      outEdge: "#5a4715",
      meta: "#8b93a2",
      outMeta: "#b79a5c",
      tick: "#f0a500",
      accent: "#f0a500",
      barBg: "#15141b",
      barEdge: "rgba(255,255,255,.07)",
      inputTxt: "#e9edf3",
      ph: "#5d6470",
      sendBg: "linear-gradient(135deg,#ffd66b,#b8841c)",
      sendTxt: "#1a1205",
      dayBg: "rgba(255,255,255,.05)",
      dayTxt: "#8b93a2",
    },
    sky: {
      bg: "linear-gradient(180deg,#eaf6ff,#cfe8ff)",
      head: "linear-gradient(135deg,#1f8fff,#0f6fe0)",
      headTxt: "#ffffff",
      headSub: "rgba(255,255,255,.85)",
      inBg: "#ffffff",
      inTxt: "#0b2440",
      inEdge: "transparent",
      outBg: "linear-gradient(180deg,#dcf0ff,#cfe8ff)",
      outTxt: "#0b2440",
      outEdge: "#bfe2ff",
      meta: "#5b7693",
      outMeta: "#5b7693",
      tick: "#34b7f1",
      accent: "#1f8fff",
      barBg: "#ffffff",
      barEdge: "#d8e8f5",
      inputTxt: "#0b2440",
      ph: "#9bb3c9",
      sendBg: "linear-gradient(135deg,#34a0ff,#0f6fe0)",
      sendTxt: "#ffffff",
      dayBg: "rgba(255,255,255,.75)",
      dayTxt: "#5b7693",
    },
    pearl: {
      bg: "linear-gradient(180deg,#fdfaf2,#f4ecd8)",
      head: "linear-gradient(135deg,#ffd97a,#e7ab28)",
      headTxt: "#2a1d00",
      headSub: "rgba(42,29,0,.62)",
      inBg: "#ffffff",
      inTxt: "#2a2417",
      inEdge: "#efe6cf",
      outBg: "linear-gradient(180deg,#ffe9ad,#f6d278)",
      outTxt: "#3a2a05",
      outEdge: "#e8c662",
      meta: "#9a8a64",
      outMeta: "#8a6c22",
      tick: "#c8911c",
      accent: "#e0a21f",
      barBg: "#ffffff",
      barEdge: "#efe6cf",
      inputTxt: "#2a2417",
      ph: "#b3a884",
      sendBg: "linear-gradient(135deg,#ffd66b,#e0a21f)",
      sendTxt: "#1a1205",
      dayBg: "rgba(255,255,255,.8)",
      dayTxt: "#9a8a64",
    },
    ocean: {
      bg: "linear-gradient(180deg,#effaf6,#d6f2e8)",
      head: "linear-gradient(135deg,#15c191,#0c9b73)",
      headTxt: "#ffffff",
      headSub: "rgba(255,255,255,.85)",
      inBg: "#ffffff",
      inTxt: "#08332a",
      inEdge: "transparent",
      outBg: "linear-gradient(180deg,#cdf3e6,#bcecdb)",
      outTxt: "#08332a",
      outEdge: "#a9e6d2",
      meta: "#5a8d80",
      outMeta: "#5a8d80",
      tick: "#12b886",
      accent: "#12b886",
      barBg: "#ffffff",
      barEdge: "#cdeee2",
      inputTxt: "#08332a",
      ph: "#8fb8ad",
      sendBg: "linear-gradient(135deg,#19cf9b,#0c9b73)",
      sendTxt: "#ffffff",
      dayBg: "rgba(255,255,255,.78)",
      dayTxt: "#5a8d80",
    },
    cream: {
      bg: "#ECE5DD",
      head: "#FFFFFF",
      headTxt: "#111B21",
      headSub: "#25D366",
      inBg: "#FFFFFF",
      inTxt: "#111B21",
      inEdge: "#E2DAD1",
      outBg: "#D9FDD3",
      outTxt: "#111B21",
      outEdge: "#C5F0BB",
      meta: "#667781",
      outMeta: "#4A7A4A",
      tick: "#53BDEB",
      accent: "#128C7E",
      barBg: "#F0F2F5",
      barEdge: "#E2DAD1",
      inputTxt: "#111B21",
      ph: "#8696A0",
      sendBg: "linear-gradient(135deg,#25D366,#128C7E)",
      sendTxt: "#ffffff",
      dayBg: "#E1F3FB",
      dayTxt: "#54656F",
    },
  };
  const [chatTheme, setChatTheme] = useState("cream");
  const [themeOpen, setThemeOpen] = useState(false);
  const [viewer, setViewer] = useState(null);
  const TH = CHAT_THEMES[chatTheme] || CHAT_THEMES.midnight;

  const [screen, setScreen] = useState("list");
  const [activeAddr, setActiveAddr] = useState(null);
  const [newChatOpen, setNewChatOpen] = useState(false);
  const [newAddrInput, setNewAddrInput] = useState("");

  const [text, setText] = useState("");
  const [msgs, setMsgs] = useState([]);
  const [sentLocal, setSentLocal] = useState([]);
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  // The chat key belongs to one wallet. Tied to its owner, so after a wallet
  // switch the old key can never sign or open anything for the new one.
  const [keyState, setKeyState] = useState(null);
  const keypair = keyState && keyState.owner === wallet ? keyState.kp : null;
  const walletRef = useRef(wallet);
  walletRef.current = wallet;
  const [setupBusy, setSetupBusy] = useState(false);
  const [attach, setAttach] = useState(null);
  const fileRef = useRef(null);
  const pubCache = useRef({});
  const decryptCache = useRef({});
  const failCount = useRef({});
  const activeRef = useRef(null);
  activeRef.current = activeAddr;
  // Free chat, on the new Home: one sign-in, then no wallet window and no fee.
  // Older on-chain messages stay in the same threads, read as before.
  const free = newHomeOn();
  const [sess, setSess] = useState(null);
  const session = free && sess && wallet && sess.w === wallet.toLowerCase() ? sess : null;
  const [srv, setSrv] = useState([]);
  const [blocked, setBlocked] = useState([]);
  const [noKey, setNoKey] = useState("");
  useEffect(function () {
    setSrv([]);
    setBlocked([]);
    setNoKey("");
    var s = free ? loadSession(wallet) : null;
    setSess(s);
    if (s) setKeyState({ owner: wallet, kp: { priv: s.priv, pubHex: s.pub } });
  }, [wallet]);
  const talkRef = useRef(0);
  useEffect(function () { if (text) talkRef.current = Date.now(); }, [text]);
  useEffect(function () {
    if (!session) return;
    var off = false, timer = 0, at = { v: -1, s: 0 };
    talkRef.current = Date.now();
    async function go() {
      if (!document.hidden) {
        try {
          var got = await syncChat(session, at, fetchFromIpfs);
          if (off) return;
          if (got) {
            at = got.at;
            talkRef.current = Date.now();
            setBlocked(got.blocked);
            setSrv(function (old) {
              var by = {};
              old.concat(got.msgs).forEach(function (x) { by[x.id] = x; });
              return Object.values(by);
            });
            if (activeRef.current) markSeen(activeRef.current);
          }
        } catch (e) {
          console.error("chat sync", e.message);
        }
      }
      // Every 4 seconds while the two are talking, slower when it is quiet:
      // each look counts against the chat store's monthly limit.
      if (!off) timer = setTimeout(go, !activeRef.current ? 20000 : Date.now() - talkRef.current < 120000 ? 4000 : 15000);
    }
    go();
    var wake = function () { if (!document.hidden) { clearTimeout(timer); go(); } };
    document.addEventListener("visibilitychange", wake);
    return function () { off = true; clearTimeout(timer); document.removeEventListener("visibilitychange", wake); };
  }, [session, activeAddr]);
  const enterChat = async function () {
    if (session) return session;
    if (setupBusy) return null;
    const signer = await ensureReady();
    if (!signer) return null;
    setSetupBusy(true);
    try {
      showToast("🔑 Sign once. It is free, and messages then go without your wallet asking.");
      const s = await signIn(signer, wallet, function () { showToast("🔑 One more free signature. This one is only for the first time."); });
      setKeyState({ owner: wallet, kp: { priv: s.priv, pubHex: s.pub } });
      setSess(s);
      showToast("✅ You are signed in to chat");
      return s;
    } catch (e) {
      showToast(e && (e.code === 4001 || e.code === "ACTION_REJECTED") ? "Not signed. Chat needs one free signature." : "❌ " + ((e && (e.shortMessage || e.message)) || "Sign-in did not finish"));
      return null;
    } finally {
      setSetupBusy(false);
    }
  };
  const sendFreeNow = async function (body) {
    const toAddr = activeAddr, picked = attach;
    setSending(true);
    try {
      const s = await enterChat();
      if (!s) return;
      const m = await sendFree(s, toAddr, body, picked, uploadForChat);
      setSrv(function (old) { return old.concat([m]); });
      if (activeRef.current === toAddr) { setText(""); setAttach(null); }
      setNoKey("");
    } catch (e) {
      if (e.noKey) setNoKey(toAddr);
      else showToast("❌ " + (e.message || "Not sent. Try again."));
    } finally {
      setSending(false);
    }
  };
  const invite = async function () {
    const link = window.location.origin + "/?ref=" + wallet;
    const msg = "I sent you a message in OSG Chat. Open this link in your wallet, go to Chat and sign once (free): " + link;
    try {
      if (navigator.share) await navigator.share({ text: msg });
      else { await navigator.clipboard.writeText(msg); showToast("📋 Invite copied"); }
    } catch (e) {}
  };
  const toggleBlock = async function () {
    const s = await enterChat();
    if (!s) return;
    const on = blocked.indexOf(activeAddr) === -1;
    if (on && !window.confirm("Block this wallet? Its messages will stop reaching you.")) return;
    try {
      await blockOf(s, activeAddr, on);
      setBlocked(function (x) { return on ? x.concat([activeAddr]) : x.filter(function (y) { return y !== activeAddr; }); });
      showToast(on ? "Blocked. You can undo it here." : "Unblocked");
    } catch (e) { showToast("❌ " + e.message); }
  };
  const endRef = useRef(null);
  const [kbOffset, setKbOffset] = useState(0);
  // Free chat: the message box is measured, so the last message always ends above it.
  const [boxEl, setBoxEl] = useState(null);
  const [boxH, setBoxH] = useState(130);

  const sentKey = wallet ? "osg_sent_" + wallet.toLowerCase() : null;
  const seenKey = function (addr) {
    return wallet
      ? "osg_seen_" + wallet.toLowerCase() + "_" + addr.toLowerCase()
      : null;
  };

  useEffect(
    function () {
      setMsgs([]);
      setText("");
      setAttach(null);
      failCount.current = {};
      if (!wallet) {
        setSentLocal([]);
        return;
      }
      try {
        var raw = localStorage.getItem(sentKey);
        setSentLocal(raw ? JSON.parse(raw) : []);
      } catch (e) {
        setSentLocal([]);
      }
      decryptCache.current = {};
      setScreen("list");
      setActiveAddr(null);
    },
    [wallet],
  );

  const persistSent = function (arr) {
    setSentLocal(arr);
    if (!sentKey) return;
    try {
      localStorage.setItem(sentKey, JSON.stringify(arr));
    } catch (e) {
      // The phone's storage is full: keep every message, but only the newest photos.
      try {
        var slim = arr.map(function (m, i) {
          return m.media && i < arr.length - 3
            ? Object.assign({}, m, { media: null, text: m.text || "📎 " + (m.media.name || "File") })
            : m;
        });
        localStorage.setItem(sentKey, JSON.stringify(slim));
      } catch (e2) {}
    }
  };

  const getSeenTs = function (addr) {
    try {
      var v = localStorage.getItem(seenKey(addr));
      return v ? Number(v) : 0;
    } catch (e) {
      return 0;
    }
  };
  const markSeen = function (addr) {
    try {
      localStorage.setItem(
        seenKey(addr),
        String(Math.floor(Date.now() / 1000)),
      );
    } catch (e) {}
  };

  // Returns the wallet's chat key, or null when it has none yet. Throws when
  // the network did not answer. Only a key that was found is remembered.
  const getPub = useCallback(
    async (addr) => {
      if (!addr) return null;
      const k = addr.toLowerCase();
      if (k in pubCache.current) return pubCache.current[k];
      const c = new Contract(ADDRESSES.messenger, MESSENGER_ABI, getProvider());
      const pk = await c.publicKeys(addr);
      if (!pk || pk.length <= 3) return null;
      pubCache.current[k] = pk;
      return pk;
    },
    [getProvider],
  );

  const ensureKeypair = useCallback(
    async (signer) => {
      if (keypair) return keypair;
      setSetupBusy(true);
      try {
        showToast("🔑 " + (t.tKeySign || "Sign to enable secure messaging…"));
        const kp = await deriveKeypair(signer);
        const p = getProvider();
        let onchain = "";
        try {
          onchain = await new Contract(
            ADDRESSES.messenger,
            MESSENGER_ABI,
            p,
          ).publicKeys(wallet);
        } catch {}
        if (!onchain || onchain.toLowerCase() !== kp.pubHex.toLowerCase()) {
          showToast("🔑 " + (t.tKeyReg || "Registering your key on-chain…"));
          const cw = new Contract(ADDRESSES.messenger, MESSENGER_ABI, signer);
          const tx = await cw.setPublicKey(kp.pubHex);
          await tx.wait();
        }
        pubCache.current[wallet.toLowerCase()] = kp.pubHex;
        setKeyState({ owner: wallet, kp: kp });
        showToast("✅ " + (t.tKeyOk || "Secure messaging enabled"));
        return kp;
      } catch (e) {
        console.error(e);
        showToast(
          "❌ " +
            (e?.shortMessage || e?.reason || t.tKeyFail || "Key setup failed"),
        );
        return null;
      } finally {
        setSetupBusy(false);
      }
    },
    [keypair, wallet, getProvider, showToast, t],
  );

  const load = useCallback(async () => {
    if (!wallet) return;
    setLoading(true);
    try {
      const p = getProvider();
      if (!p) return;
      const c = new Contract(ADDRESSES.messenger, MESSENGER_ABI, p);
      const len = Number(await c.getInboxLength(wallet));
      let list = [];
      if (len > 0) {
        const start = len > 50 ? len - 50 : 0;
        const raw = await c.getMessages.staticCall(start, 50, { from: wallet });
        const active = raw
          .map((mm, k) => ({ mm: mm, idx: start + k }))
          .filter(
            (o) =>
              !o.mm.isDeleted &&
              (o.mm.fileType === "text" ||
                o.mm.fileType === "image" ||
                o.mm.fileType === "file"),
          );
        list = await Promise.all(
          active.map(async (o) => {
            const cachedResult = decryptCache.current[o.idx];
            if (cachedResult) return cachedResult;
            const mm = o.mm;
            let body = mm.cid,
              locked = false,
              enc = false,
              result;
            const isInline = mm.cid && mm.cid.startsWith("e1:");
            const isIpfs = mm.cid && mm.cid.startsWith("e2:");
            if (isInline || isIpfs) {
              enc = true;
              if (!keypair) {
                body = "🔒 " + (t.lockedMsg || "Secure message — tap Unlock");
                locked = true;
                result = {
                  from: mm.from,
                  text: body,
                  ts: Number(mm.timestamp),
                  locked: locked,
                  enc: enc,
                  mine: false,
                  idx: o.idx,
                };
              } else {
                try {
                  const senderPub = await getPub(mm.from);
                  let payload = isInline
                    ? mm.cid.slice(3)
                    : await fetchFromIpfs(mm.cid.slice(3));
                  var dec = decryptMessage(
                    payload,
                    keypair.priv,
                    senderPub,
                  ).text;
                  if (mm.fileType === "image" || mm.fileType === "file") {
                    try {
                      var parsed = JSON.parse(dec);
                      body = parsed.t || "";
                      var media = {
                        kind: mm.fileType,
                        dataUrl: parsed.d,
                        name: parsed.n,
                      };
                      result = {
                        from: mm.from,
                        text: body,
                        media: media,
                        ts: Number(mm.timestamp),
                        locked: locked,
                        enc: enc,
                        mine: false,
                        idx: o.idx,
                      };
                    } catch (e2) {
                      body = dec;
                      result = {
                        from: mm.from,
                        text: body,
                        ts: Number(mm.timestamp),
                        locked: locked,
                        enc: enc,
                        mine: false,
                        idx: o.idx,
                      };
                    }
                  } else {
                    body = dec;
                    result = {
                      from: mm.from,
                      text: body,
                      ts: Number(mm.timestamp),
                      locked: locked,
                      enc: enc,
                      mine: false,
                      idx: o.idx,
                    };
                  }
                } catch (e) {
                  console.error("decrypt/load:", e);
                  body = "🔒 " + (t.decFail || "unable to load message");
                  failCount.current[o.idx] = (failCount.current[o.idx] || 0) + 1;
                  result = {
                    failed: true,
                    from: mm.from,
                    text: body,
                    ts: Number(mm.timestamp),
                    locked: locked,
                    enc: enc,
                    mine: false,
                    idx: o.idx,
                  };
                }
              }
            } else {
              result = {
                from: mm.from,
                text: body,
                ts: Number(mm.timestamp),
                locked: locked,
                enc: enc,
                mine: false,
                idx: o.idx,
              };
            }
            // A message that failed is tried again on the next two reads.
            if (walletRef.current === wallet && !locked && (!result.failed || failCount.current[o.idx] >= 3)) decryptCache.current[o.idx] = result;
            return result;
          }),
        );
      }
      if (walletRef.current === wallet) setMsgs(list);
    } catch (e) {
      console.error("msg load:", e);
    } finally {
      setLoading(false);
    }
  }, [wallet, getProvider, keypair, getPub, t]);

  useEffect(() => {
    load();
  }, [load]);
  useEffect(() => {
    if (!wallet) return;
    const tm = setVisibleInterval(load, free ? 120000 : 20000);
    return () => clearVisibleInterval(tm);
  }, [wallet, load]);

  const convMap = {};
  msgs.forEach(function (m) {
    var addr = m.from.toLowerCase();
    if (!convMap[addr]) convMap[addr] = [];
    convMap[addr].push(m);
  });
  sentLocal.forEach(function (m) {
    var addr = m.to.toLowerCase();
    if (!convMap[addr]) convMap[addr] = [];
    convMap[addr].push(m);
  });
  srv.forEach(function (m) {
    var addr = m.mine ? m.to : m.from;
    if (blocked.indexOf(addr) !== -1 && addr !== activeAddr) return;
    if (!convMap[addr]) convMap[addr] = [];
    convMap[addr].push(m);
  });
  const conversations = Object.keys(convMap)
    .map(function (addr) {
      var list = convMap[addr].slice().sort(function (a, b) {
        return a.ts - b.ts;
      });
      var last = list[list.length - 1];
      var seenTs = getSeenTs(addr);
      var unread = list.filter(function (m) {
        return !m.mine && Number(m.ts) > seenTs;
      }).length;
      return { addr: addr, thread: list, last: last, unread: unread };
    })
    .sort(function (a, b) {
      return b.last.ts - a.last.ts;
    });

  const activeThread = activeAddr
    ? (convMap[activeAddr] || []).slice().sort(function (a, b) {
        return a.ts - b.ts;
      })
    : [];

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [activeThread.length, screen]);
  useEffect(() => {
    if (!free || !boxEl) return;
    const last = () => endRef.current?.scrollIntoView({ block: "end" });
    const fit = () => { setBoxH(boxEl.offsetHeight + 12); requestAnimationFrame(last); };
    fit();
    const ro = window.ResizeObserver ? new ResizeObserver(fit) : null;
    if (ro) ro.observe(boxEl);
    // The keyboard makes the screen shorter: keep the newest message in view.
    const vv = window.visualViewport;
    window.addEventListener("resize", last);
    if (vv) vv.addEventListener("resize", last);
    return () => {
      if (ro) ro.disconnect();
      window.removeEventListener("resize", last);
      if (vv) vv.removeEventListener("resize", last);
    };
  }, [boxEl, kbOffset]);

  useEffect(
    function () {
      if (onScreenChange) onScreenChange(screen === "chat");
      return function () {
        if (onScreenChange) onScreenChange(false);
      };
    },
    [screen],
  );
  useEffect(function () {
    if (!window.visualViewport) return;
    var vv = window.visualViewport;
    var debTimer = null;
    function onResize() {
      clearTimeout(debTimer);
      debTimer = setTimeout(function () {
        var gap = window.innerHeight - vv.height - vv.offsetTop;
        setKbOffset(gap > 80 ? gap : 0);
      }, 60);
    }
    vv.addEventListener("resize", onResize);
    vv.addEventListener("scroll", onResize);
    onResize();
    return function () {
      clearTimeout(debTimer);
      vv.removeEventListener("resize", onResize);
      vv.removeEventListener("scroll", onResize);
    };
  }, []);
  const openConversation = function (addr) {
    setActiveAddr(addr);
    setScreen("chat");
    markSeen(addr);
  };
  const closeConversation = function () {
    setScreen("list");
    setActiveAddr(null);
  };
  const openNewChat = function () {
    if (!wallet) {
      onConnect();
      return;
    }
    setNewChatOpen(true);
    setNewAddrInput("");
  };
  const closeNewChat = function () {
    setNewChatOpen(false);
  };
  const confirmNewChat = function () {
    var addr = newAddrInput.trim();
    if (!isAddress(addr)) {
      showToast("⚠️ " + t.tBadAddr);
      return;
    }
    setNewChatOpen(false);
    openConversation(addr.toLowerCase());
  };

  const pickFile = () => {
    if (fileRef.current) fileRef.current.click();
  };

  const onFilePicked = async (e) => {
    const f = e.target.files && e.target.files[0];
    e.target.value = "";
    if (!f) return;
    try {
      const payload = await fileToPayload(f);
      if (payload.dataUrl.length > 400000) {
        showToast(
          "⚠️ " + (t.tFileTooBig || "File too large — try a smaller one"),
        );
        return;
      }
      setAttach(payload);
    } catch (err) {
      console.error(err);
      showToast("❌ " + (t.tFileFail || "Could not read file"));
    }
  };

  const clearAttach = () => setAttach(null);
  const unlock = async () => {
    if (free) return enterChat();
    const signer = await ensureReady();
    if (!signer) return;
    await ensureKeypair(signer);
  };

  const send = async () => {
    var toAddr = activeAddr;
    if (!toAddr || !isAddress(toAddr)) {
      showToast("⚠️ " + t.tBadAddr);
      return;
    }
    const body = text.trim();
    if (!body && !attach) {
      showToast("⚠️ " + t.tEmptyMsg);
      return;
    }
    if (body.length > MAX_MSG) {
      showToast("⚠️ " + (t.tTooLong || "Too long — max " + MAX_MSG + " chars"));
      return;
    }
    if (free) return sendFreeNow(body);
    const signer = await ensureReady();
    if (!signer) return;
    setSending(true);
    const localId = "s" + Date.now();
    var updated = null;
    var tx = null;
    const picked = attach;
    try {
      // Ask first whether the receiver can read messages, before the member
      // signs or pays for anything.
      let theirPub;
      try {
        theirPub = await getPub(toAddr);
      } catch (e) {
        showToast("⚠️ Could not check the receiver. Try again.");
        return;
      }
      if (!theirPub) {
        showToast(
          "⚠️ " +
            (t.tNoRecipientKey ||
              "Recipient hasn't enabled secure messaging yet"),
        );
        return;
      }
      const kp = await ensureKeypair(signer);
      if (!kp) return;
      var msgType = "text";
      var payloadStr = body;
      var mediaForLocal = null;
      if (attach) {
        msgType = attach.kind;
        payloadStr = JSON.stringify({
          t: body,
          d: attach.dataUrl,
          n: attach.name,
        });
        mediaForLocal = {
          kind: attach.kind,
          dataUrl: attach.dataUrl,
          name: attach.name,
        };
      }
      const blob = encryptMessage(payloadStr, kp.priv, theirPub);
      var inlineRef = "e1:" + blob;
      var ref;
      if (msgType === "text" && inlineRef.length <= 128) {
        ref = inlineRef;
      } else {
        showToast("📤 " + (t.tUploading || "Encrypting & uploading…"));
        const cid = await uploadToIpfsAuth(blob, signer, wallet);
        ref = "e2:" + cid;
      }
      var newEntry = {
        id: localId,
        from: wallet,
        to: toAddr,
        text: body,
        media: mediaForLocal,
        ts: Math.floor(Date.now() / 1000),
        locked: false,
        enc: true,
        mine: true,
        status: "sending",
      };
      updated = sentLocal.concat([newEntry]);
      persistSent(updated);
      setAttach(null);
      setText("");
      const c = new Contract(ADDRESSES.messenger, MESSENGER_ABI, signer);

      let nativeFee = 0n;
      try {
        var useOsg = await c.useOSGFee();
        if (useOsg) {
          var osgFee = await c.messagingFeeOSG();
          if (osgFee > 0n) {
            var tokenC = new Contract(ADDRESSES.token, TOKEN_ABI, signer);
            var allow = await tokenC.allowance(wallet, ADDRESSES.messenger);
            if (allow < osgFee) {
              showToast(
                "1/2 — " + (t.tApproveOsg || "Approving 0.1 OSG fee..."),
              );
              var txA = await tokenC.approve(ADDRESSES.messenger, osgFee);
              await txA.wait();
            }
          }
          nativeFee = 0n;
        } else {
          try {
            nativeFee = await c.getUserFee(wallet);
          } catch {}
        }
      } catch (e) {
        try {
          nativeFee = await c.getUserFee(wallet);
        } catch {}
      }

      showToast("2/2 — " + (t.tSendingMsg || "Sending message..."));
      tx = await c.sendMessage(toAddr, ref, msgType, {
        value: nativeFee,
      });
      await tx.wait();
      showToast("✅ " + t.tSent);
      persistSent(
        updated.map(function (m) {
          return m.id === localId
            ? Object.assign({}, m, { status: "delivered" })
            : m;
        }),
      );
    } catch (e) {
      console.error(e);
      if (tx && e?.code !== "CALL_EXCEPTION") {
        // It was sent; only the answer is missing. Offering it again could send it twice.
        showToast("⏳ Sent, but not confirmed yet. Check your wallet's activity before you send it again.");
        return;
      }
      showToast("❌ " + (e?.shortMessage || e?.reason || t.tFailed));
      if (updated) {
        // Nothing was sent: put the message back in the box.
        persistSent(updated.filter(function (m) { return m.id !== localId; }));
        if (activeRef.current === toAddr) {
          setText(function (now) { return now || body; });
          setAttach(function (now) { return now || picked; });
        }
      }
    } finally {
      setSending(false);
    }
  };

  const removeMsg = async (idx) => {
    if (idx === undefined || idx === null) return;
    if (
      !window.confirm(
        t.delConfirm || "Delete this message? (only hides it for you)",
      )
    )
      return;
    const signer = await ensureReady();
    if (!signer) return;
    try {
      const c = new Contract(ADDRESSES.messenger, MESSENGER_ABI, signer);
      const tx = await c.deleteMessage(idx);
      await tx.wait();
      showToast("🗑️ " + (t.delOk || "Message deleted"));
      await load();
    } catch (e) {
      console.error(e);
      showToast(
        "❌ " + (e?.shortMessage || e?.reason || t.delFail || "Delete failed"),
      );
    }
  };

  const over = text.length > MAX_MSG;

  const downloadData = (dataUrl, name) => {
    try {
      const a = document.createElement("a");
      a.href = dataUrl;
      a.download = name || "osg-image.jpg";
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      showToast("⬇️ " + (t.tSaved || "Saved"));
    } catch (e) {
      showToast("❌ " + (t.tSaveFail || "Save failed"));
    }
  };

  const pressRef = useRef(null);
  const startPress = (txt) => {
    clearTimeout(pressRef.current);
    pressRef.current = setTimeout(() => {
      if (!txt) return;
      try {
        if (navigator.clipboard && navigator.clipboard.writeText)
          navigator.clipboard.writeText(txt);
        showToast("📋 " + (t.tCopiedMsg || "Copied"));
      } catch (e) {}
    }, 420);
  };
  const endPress = () => clearTimeout(pressRef.current);

  return (
    <div className={free && screen === "chat" ? "page nh-talk" : "page"}>
      {screen === "list" && (
        <div className="page-head">
          <h1>{t.chatTitle}</h1>
          <p>{free ? "Free and private, from wallet to wallet." : t.chatSub}</p>
        </div>
      )}

      {/* In document.body: .page keeps its animation's transform, which would trap a fixed layer inside it. */}
      {viewer && createPortal(
        <div
          onClick={() => setViewer(null)}
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 100,
            background: "rgba(0,0,0,.92)",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            padding: 16,
          }}
        >
          <div
            style={{
              position: "absolute",
              top: 14,
              right: 14,
              display: "flex",
              gap: 10,
            }}
          >
            <button
              onClick={(e) => {
                e.stopPropagation();
                downloadData(viewer.dataUrl, viewer.name);
              }}
              style={{
                background: C.gold2,
                color: "#1a1205",
                border: 0,
                borderRadius: 10,
                padding: "10px 14px",
                fontWeight: 700,
                cursor: "pointer",
                fontSize: 14,
              }}
            >
              ⬇️ Download
            </button>
            <button
              onClick={() => setViewer(null)}
              style={{
                background: "rgba(255,255,255,.15)",
                color: "#fff",
                border: 0,
                borderRadius: 10,
                padding: "10px 14px",
                fontWeight: 700,
                cursor: "pointer",
                fontSize: 14,
              }}
            >
              ✕
            </button>
          </div>
          <img
            src={viewer.dataUrl}
            alt={viewer.name || "image"}
            onClick={(e) => e.stopPropagation()}
            style={{
              maxWidth: "100%",
              maxHeight: "82vh",
              borderRadius: 12,
              objectFit: "contain",
            }}
          />
        </div>,
        document.body,
      )}

      {screen === "list" ? (
        <>
          {wallet && !(free ? session : keypair) && (
            <div
              className="card"
              style={{
                marginBottom: 12,
                display: "flex",
                gap: 12,
                alignItems: "center",
                flexWrap: "wrap",
              }}
            >
              <div
                style={{
                  flex: 1,
                  minWidth: 170,
                  fontSize: 12,
                  color: C.txt2,
                  lineHeight: 1.5,
                }}
              >
                🔒{" "}
                {free ? "Sign once to read and send. After that messages are free and your wallet does not ask again while it is open." : t.e2eInfo ||
                  "Messages are end-to-end encrypted. Enable once (free signature) to read & send."}
              </div>
              <button
                className="btn-ghost"
                style={{ width: "auto", padding: "12px 16px" }}
                disabled={setupBusy}
                onClick={unlock}
              >
                {setupBusy ? (
                  <span className="spin" />
                ) : (
                  free ? "Sign in" : t.enableSecure || "Enable"
                )}
              </button>
            </div>
          )}

          <div
            className="card"
            style={{
              padding: 14,
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
            }}
          >
            <div>
              <div className="sec" style={{ marginBottom: 2 }}>
                {t.inbox}
              </div>
              <div style={{ fontSize: 11, color: C.txt3 }}>
                🔒 {t.e2eShort || "End-to-end encrypted"}
              </div>
            </div>
            <button
              className="btn-gold"
              style={{ width: "auto", padding: "10px 16px", fontSize: 13 }}
              onClick={openNewChat}
            >
              ✏️ {t.newChat || "New Chat"}
            </button>
          </div>

          {free ? (
            <div className="nh-calls" aria-label="Calls, coming soon">
              <span>{CALL_ICON}<b>Voice call</b></span>
              <span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7.500a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM15 10.500l6-3.500v10l-6-3.500" /></svg><b>Video call</b></span>
              <em>Coming soon</em>
            </div>
          ) : null}
          <div
            className="card"
            style={{ marginTop: 12, minHeight: 380, padding: 8 }}
          >
            {!wallet ? (
              <div
                style={{
                  textAlign: "center",
                  color: C.txt3,
                  fontSize: 13,
                  marginTop: 30,
                }}
              >
                Connect your wallet to read and send messages.
                <button className="btn-gold" style={{ display: "block", width: "auto", margin: "16px auto 0", padding: "12px 22px" }} onClick={onConnect}>
                  Connect Wallet
                </button>
              </div>
            ) : conversations.length === 0 ? (
              <div
                style={{
                  textAlign: "center",
                  color: C.txt3,
                  fontSize: 13,
                  marginTop: 30,
                }}
              >
                💬 {t.noMsgs}
              </div>
            ) : (
              conversations.map(function (c) {
                return (
                  <div
                    key={c.addr}
                    onClick={() => openConversation(c.addr)}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 12,
                      padding: "11px 8px",
                      borderRadius: 14,
                      cursor: "pointer",
                      borderBottom: "1px solid " + C.line,
                    }}
                  >
                    <div
                      style={{
                        width: 46,
                        height: 46,
                        borderRadius: "50%",
                        background: "linear-gradient(135deg,#332a14,#5a4715)",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        color: "#F7D27A",
                        fontWeight: 800,
                        fontSize: 14,
                        fontFamily: "monospace",
                        flexShrink: 0,
                        border: "1px solid rgba(240,165,0,.25)",
                      }}
                    >
                      {c.addr.slice(2, 4).toUpperCase()}
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                        }}
                      >
                        <span
                          className="mono"
                          style={{
                            fontSize: 14,
                            fontWeight: 700,
                            color: C.txt,
                          }}
                        >
                          {short(c.addr)}
                        </span>
                        <span
                          style={{ fontSize: 11, color: C.txt3, flexShrink: 0 }}
                        >
                          {new Date(c.last.ts * 1000).toLocaleDateString()}
                        </span>
                      </div>
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                          marginTop: 2,
                        }}
                      >
                        <span
                          style={{
                            fontSize: 13,
                            color: C.txt2,
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            whiteSpace: "nowrap",
                            maxWidth: "80%",
                          }}
                        >
                          {c.last.mine ? (t.youLabel || "You") + ": " : ""}
                          {c.last.media
                            ? "📎 " +
                              (c.last.media.kind === "image" ? "Photo" : "File")
                            : c.last.text}
                        </span>
                        {c.unread > 0 && (
                          <span
                            style={{
                              background: C.gold1,
                              color: "#1a1205",
                              fontSize: 11,
                              fontWeight: 800,
                              borderRadius: 20,
                              padding: "2px 7px",
                            }}
                          >
                            {c.unread}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </>
      ) : (
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            marginLeft: -16,
            marginRight: -16,
            marginTop: -8,
            marginBottom: -110,
            height: "100vh",
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 10,
              padding: "6px 12px",
              position: "sticky",
              top: 0,
              zIndex: 5,
              background: C.bg,
            }}
          >
            <button
              onClick={closeConversation}
              style={{
                background: "transparent",
                border: "none",
                color: C.txt,
                fontSize: 22,
                cursor: "pointer",
                padding: "2px 4px",
              }}
            >
              ←
            </button>
            <div
              style={{
                width: 38,
                height: 38,
                borderRadius: "50%",
                background: "linear-gradient(135deg,#332a14,#5a4715)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                color: "#F7D27A",
                fontWeight: 800,
                fontSize: 12,
                fontFamily: "monospace",
                flexShrink: 0,
                border: "1px solid rgba(240,165,0,.25)",
              }}
            >
              {activeAddr ? activeAddr.slice(2, 4).toUpperCase() : ""}
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div
                className="mono"
                style={{ fontSize: 14, fontWeight: 700, color: C.txt }}
              >
                {activeAddr ? short(activeAddr) : ""}
              </div>
              <div style={{ fontSize: 11, color: C.txt3 }}>
                🔒 {t.e2eShort || "Encrypted"}
              </div>
            </div>
            {free ? (
              <button className="nh-call" aria-label="Voice call, coming soon" onClick={() => showToast("📞 Voice and video calls are coming soon")}>{CALL_ICON}</button>
            ) : null}
            {free && session ? (
              <button onClick={toggleBlock} style={{ border: "1px solid " + C.line2, background: "transparent", color: C.txt2, borderRadius: 12, minHeight: 38, padding: "0 12px", fontSize: 12.5, fontWeight: 700, fontFamily: "inherit", cursor: "pointer" }}>
                {blocked.indexOf(activeAddr) === -1 ? "Block" : "Unblock"}
              </button>
            ) : null}
            <button
              onClick={() => setThemeOpen((o) => !o)}
              title="Chat theme"
              hidden
              style={{
                background: "transparent",
                border: "1px solid " + C.line,
                color: C.gold1,
                width: 38,
                height: 38,
                borderRadius: 12,
                fontSize: 17,
                cursor: "pointer",
                flexShrink: 0,
              }}
            >
              🎨
            </button>
            {themeOpen && (
              <div
                style={{
                  position: "absolute",
                  top: 44,
                  right: 0,
                  zIndex: 30,
                  background: C.card2,
                  border: "1px solid " + C.line,
                  borderRadius: 12,
                  padding: 6,
                  display: "flex",
                  flexDirection: "column",
                  gap: 4,
                  minWidth: 150,
                  boxShadow: "0 10px 30px rgba(0,0,0,.5)",
                }}
              >
                {[
                  ["midnight", "Midnight", "#f0a500"],
                  ["sky", "Sky", "#1f8fff"],
                  ["pearl", "Pearl Gold", "#e0a21f"],
                  ["ocean", "Ocean", "#12b886"],
                ].map(function (o) {
                  return (
                    <button
                      key={o[0]}
                      onClick={() => {
                        setChatTheme(o[0]);
                        setThemeOpen(false);
                      }}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 9,
                        background: chatTheme === o[0] ? C.card : "transparent",
                        border:
                          "1px solid " +
                          (chatTheme === o[0] ? C.gold3 : "transparent"),
                        color: C.txt,
                        padding: "9px 11px",
                        borderRadius: 9,
                        cursor: "pointer",
                        fontSize: 13,
                        textAlign: "left",
                      }}
                    >
                      <span
                        style={{
                          width: 12,
                          height: 12,
                          borderRadius: "50%",
                          background: o[2],
                          display: "inline-block",
                        }}
                      />
                      {o[1]}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div
            style={{
              padding: 0,
              display: "flex",
              flexDirection: "column",
              overflow: "hidden",
              flex: 1,
            }}
          >
            <div
              style={{
                flex: 1,
                display: "flex",
                flexDirection: "column",
                gap: 8,
                overflowY: "auto",
                background: TH.bg,
                padding:
                  "12px 8px " + (free ? kbOffset + boxH : kbOffset > 0 ? kbOffset + 130 : 130) + "px",
              }}
            >
              {activeThread.length === 0 ? (
                <div
                  style={{
                    textAlign: "center",
                    color: TH.meta,
                    fontSize: 13,
                    marginTop: 30,
                  }}
                >
                  💬 {t.noMsgs}
                </div>
              ) : (
                activeThread.map((mm, i) => (
                  <div
                    key={mm.id ? mm.id : "r" + i + "-" + mm.ts}
                    onClick={mm.locked ? unlock : undefined}
                    onMouseDown={() => startPress(mm.text)}
                    onMouseUp={endPress}
                    onMouseLeave={endPress}
                    onTouchStart={() => startPress(mm.text)}
                    onTouchEnd={endPress}
                    onTouchMove={endPress}
                    style={{
                      alignSelf: mm.mine ? "flex-end" : "flex-start",
                      maxWidth: "82%",
                      background: mm.mine ? TH.outBg : TH.inBg,
                      border: "1px solid " + (mm.mine ? TH.outEdge : TH.inEdge),
                      borderRadius: mm.mine
                        ? "16px 6px 16px 16px"
                        : "6px 16px 16px 16px",
                      padding: "8px 11px",
                      boxShadow: "0 1px 1.5px rgba(0,0,0,.14)",
                      cursor: mm.locked ? "pointer" : "default",
                      WebkitUserSelect: "none",
                      userSelect: "none",
                    }}
                  >
                    <div
                      className="mono"
                      style={{
                        fontSize: 11,
                        color: mm.mine ? TH.outMeta : TH.meta,
                        marginBottom: 4,
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        gap: 8,
                      }}
                    >
                      <span>
                        {mm.mine ? t.youLabel || "You" : short(mm.from)}{" "}
                        {mm.enc && !mm.locked ? "🔒" : ""}
                      </span>
                      {!mm.mine && mm.idx !== undefined && (
                        <span
                          onClick={(e) => {
                            e.stopPropagation();
                            removeMsg(mm.idx);
                          }}
                          style={{
                            cursor: "pointer",
                            opacity: 0.6,
                            fontSize: 12,
                          }}
                          title={t.delete || "Delete"}
                        >
                          🗑️
                        </span>
                      )}
                    </div>
                    {mm.media && mm.media.kind === "image" && (
                      <img
                        src={mm.media.dataUrl}
                        alt={mm.media.name || "image"}
                        onClick={(e) => {
                          e.stopPropagation();
                          setViewer({
                            dataUrl: mm.media.dataUrl,
                            name: mm.media.name,
                          });
                        }}
                        style={{
                          maxWidth: "100%",
                          maxHeight: 260,
                          borderRadius: 12,
                          marginBottom: mm.text ? 6 : 0,
                          cursor: "pointer",
                          display: "block",
                        }}
                      />
                    )}
                    {mm.media && mm.media.kind === "file" && (
                      <a
                        href={mm.media.dataUrl}
                        download={mm.media.name || "file"}
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: 8,
                          marginBottom: mm.text ? 6 : 0,
                          color: mm.mine ? TH.outTxt : TH.accent,
                          textDecoration: "none",
                          fontSize: 13,
                        }}
                      >
                        📄{" "}
                        <span
                          style={{
                            textDecoration: "underline",
                            wordBreak: "break-all",
                          }}
                        >
                          {mm.media.name || "file"}
                        </span>
                      </a>
                    )}
                    {mm.text && (
                      <div
                        style={{
                          fontSize: 15,
                          color: mm.mine ? TH.outTxt : TH.inTxt,
                          wordBreak: "break-word",
                          lineHeight: 1.4,
                        }}
                      >
                        {mm.text}
                      </div>
                    )}
                    <div
                      style={{
                        fontSize: 11,
                        color: mm.mine ? TH.outMeta : TH.meta,
                        marginTop: 4,
                        textAlign: "right",
                        display: "flex",
                        gap: 5,
                        justifyContent: "flex-end",
                        alignItems: "center",
                      }}
                    >
                      <span>{new Date(mm.ts * 1000).toLocaleString()}</span>
                      {mm.mine && (mm.status === "sending" || mm.status === "sent") && (
                        <span style={{ color: TH.outMeta }}>✓</span>
                      )}
                      {mm.mine && mm.status === "delivered" && (
                        <span style={{ color: TH.tick, fontWeight: 700 }}>
                          ✓✓
                        </span>
                      )}
                      {mm.mine && mm.status === "failed" && (
                        <span style={{ color: "#e5484d", fontWeight: 700 }}>
                          ✕
                        </span>
                      )}
                    </div>
                  </div>
                ))
              )}
              {free && noKey && noKey === activeAddr ? (
                <div role="alert" style={{ alignSelf: "center", maxWidth: 320, textAlign: "center", background: TH.inBg, color: TH.inTxt, borderRadius: 16, padding: "14px 16px", fontSize: 14, lineHeight: 1.45 }}>
                  This member has not opened OSG Chat yet, so nothing was sent. Your message is still in the box.
                  <button className="btn-gold" style={{ marginTop: 10 }} onClick={invite}>Send an invite</button>
                </div>
              ) : null}
              <div ref={endRef} style={free ? { scrollMarginBottom: kbOffset + boxH } : undefined} />
            </div>

            <div
              ref={setBoxEl}
              style={{
                padding: "10px 12px calc(10px + env(safe-area-inset-bottom))",
                background: TH.bg,
                position: "fixed",
                left: "50%",
                transform: "translateX(-50%)",
                bottom: kbOffset,
                width: "100%",
                maxWidth: 460,
                zIndex: 95,
                boxSizing: "border-box",
                borderTop: "1px solid " + TH.barEdge,
              }}
            >
              {attach && (
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 10,
                    marginBottom: 10,
                    padding: 8,
                    background: TH.inBg,
                    border: "1px solid " + TH.barEdge,
                    borderRadius: 10,
                  }}
                >
                  {attach.kind === "image" ? (
                    <img
                      src={attach.dataUrl}
                      alt="preview"
                      style={{
                        width: 44,
                        height: 44,
                        objectFit: "cover",
                        borderRadius: 8,
                      }}
                    />
                  ) : (
                    <span style={{ fontSize: 22 }}>📄</span>
                  )}
                  <div
                    style={{
                      flex: 1,
                      minWidth: 0,
                      fontSize: 12,
                      color: TH.inTxt,
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      whiteSpace: "nowrap",
                    }}
                  >
                    {attach.name}
                  </div>
                  <span
                    onClick={clearAttach}
                    title={t.remove || "Remove"}
                    style={{
                      cursor: "pointer",
                      color: TH.meta,
                      fontSize: 18,
                      padding: "0 4px",
                    }}
                  >
                    ✕
                  </span>
                </div>
              )}

              <div style={{ display: "flex", gap: 8, alignItems: "flex-end" }}>
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/*,application/pdf,.txt,.doc,.docx,.zip"
                  style={{ display: "none" }}
                  onChange={onFilePicked}
                />
                <div
                  style={{
                    flex: 1,
                    display: "flex",
                    alignItems: "flex-end",
                    gap: 6,
                    background: TH.inBg,
                    border: "1px solid " + TH.barEdge,
                    borderRadius: 22,
                    padding: "6px 8px 6px 12px",
                  }}
                >
                  <button
                    onClick={pickFile}
                    title={t.attach || "Attach"}
                    style={{
                      background: "transparent",
                      border: "none",
                      cursor: "pointer",
                      fontSize: 20,
                      lineHeight: 1,
                      padding: 0,
                      color: TH.meta,
                      flexShrink: 0,
                    }}
                  >
                    📎
                  </button>
                  <textarea
                    placeholder={t.typeMsg}
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !e.shiftKey) {
                        e.preventDefault();
                        send();
                      }
                    }}
                    onFocus={() => {
                      setTimeout(function () {
                        if (window.visualViewport) {
                          var vv = window.visualViewport;
                          var gap =
                            window.innerHeight - vv.height - vv.offsetTop;
                          setKbOffset(gap > 80 ? gap : 0);
                        }
                      }, 350);
                    }}
                    onBlur={() => {
                      setTimeout(function () {
                        setKbOffset(0);
                      }, 150);
                    }}
                    rows={1}
                    style={{
                      flex: 1,
                      resize: "none",
                      border: "none",
                      outline: "none",
                      background: "transparent",
                      color: TH.inputTxt,
                      fontSize: 15,
                      lineHeight: 1.4,
                      maxHeight: 120,
                      overflowY: "auto",
                      fontFamily: "inherit",
                      padding: "4px 0",
                    }}
                  />
                </div>
                <button
                  onClick={send}
                  disabled={sending || over}
                  title={t.send}
                  style={{
                    width: 46,
                    height: 46,
                    flexShrink: 0,
                    borderRadius: "50%",
                    border: "none",
                    cursor: sending || over ? "default" : "pointer",
                    background: TH.sendBg,
                    color: TH.sendTxt,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    opacity: over ? 0.5 : 1,
                  }}
                >
                  {sending ? (
                    <span className="spin" />
                  ) : free || text.trim().length > 0 || attach ? (
                    <svg
                      width="20"
                      height="20"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <line x1="22" y1="2" x2="11" y2="13" />
                      <polygon points="22 2 15 22 11 13 2 9 22 2" />
                    </svg>
                  ) : (
                    <svg
                      width="20"
                      height="20"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z" />
                      <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
                      <line x1="12" y1="19" x2="12" y2="23" />
                      <line x1="8" y1="23" x2="16" y2="23" />
                    </svg>
                  )}
                </button>
              </div>

              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  marginTop: 8,
                  fontSize: 11,
                  color: TH.meta,
                }}
              >
                <span>🔒 {free ? "Free. Only the two of you can read it." : t.feeNote}</span>
                <span
                  className="mono"
                  style={{ color: over ? "#e5484d" : TH.meta }}
                >
                  {text.length}/{MAX_MSG}
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      {newChatOpen && createPortal(
        <div
          onClick={closeNewChat}
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 90,
            background: "rgba(0,0,0,.6)",
            display: "flex",
            alignItems: "flex-end",
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: "100%",
              maxWidth: 460,
              margin: "0 auto",
              background: C.card2,
              borderRadius: "20px 20px 0 0",
              padding: "20px 18px calc(26px + env(safe-area-inset-bottom))",
            }}
          >
            <div
              style={{
                color: C.txt,
                fontSize: 16,
                fontWeight: 700,
                marginBottom: 12,
              }}
            >
              {t.newChatTitle || "Start a new chat"}
            </div>
            <input
              className="inp-sm"
              placeholder="0x…"
              value={newAddrInput}
              onChange={(e) => setNewAddrInput(e.target.value.trim())}
            />
            <div style={{ display: "flex", gap: 10, marginTop: 14 }}>
              <button
                className="btn-ghost"
                style={{ flex: 1 }}
                onClick={closeNewChat}
              >
                {t.cancel || "Cancel"}
              </button>
              <button
                className="btn-gold"
                style={{ flex: 1 }}
                onClick={confirmNewChat}
              >
                {t.startChat || "Start Chat"}
              </button>
            </div>
          </div>
        </div>,
        document.body,
      )}
    </div>
  );
}

// Shows an assistant reply: paragraphs, "- " and "1. " lists and **bold**.
// Everything is plain text in React elements, never HTML.
function ReplyText({ text }) {
  const bold = function (line) {
    return line.split(/\*\*(.+?)\*\*/g).map(function (part, i) {
      return i % 2 ? <b key={i}>{part}</b> : part.replace(/\*\*/g, "");
    });
  };
  return String(text || "").split("\n").map(function (raw, i) {
    const line = raw.trim();
    if (!line) return <div key={i} style={{ height: 6 }} />;
    const item = /^([-*•]|\d+[.)])\s+(.*)$/.exec(line);
    if (item)
      return (
        <div key={i} style={{ display: "flex", gap: 7, marginTop: 3 }}>
          <span style={{ flex: "none", color: C.txt2 }}>{/\d/.test(item[1]) ? item[1] : "•"}</span>
          <span style={{ minWidth: 0 }}>{bold(item[2])}</span>
        </div>
      );
    const head = /^#{1,6}\s+(.*)$/.exec(line);
    return <div key={i} style={head ? { fontWeight: 700, marginTop: 4 } : null}>{bold(head ? head[1] : line)}</div>;
  });
}
// ══════════════ AI ASSISTANT (floating) ══════════════
function FireworksCanvas({ trigger }) {
  const canvasRef = useRef(null);
  const stateRef = useRef({
    particles: [],
    rockets: [],
    shockwaves: [],
    stars: [],
    running: false,
    t0: Date.now(),
  });
  useEffect(function () {
    var st = stateRef.current;
    st.stars = [];
    for (var s = 0; s < 50; s++)
      st.stars.push({
        x: Math.random() * window.innerWidth,
        y: Math.random() * window.innerHeight * 0.6,
        r: 0.4 + Math.random() * 1.2,
        phase: Math.random() * 6.28,
        speed: 0.02 + Math.random() * 0.03,
      });
  }, []);
  useEffect(
    function () {
      if (!trigger) return;
      var canvas = canvasRef.current;
      if (!canvas) return;
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
      var ctx = canvas.getContext("2d");
      var st = stateRef.current;
      function rand(a, b) {
        return a + Math.random() * (b - a);
      }
      var COLOR_SETS = [
        ["#E9B949", "#f3d27a", "#fff2c9"],
        ["#ff6ec7", "#ff9fd6", "#fff"],
        ["#6ee7ff", "#9ff5ff", "#fff"],
        ["#a78bfa", "#cbb6ff", "#fff"],
        ["#7ad6a3", "#a8f0c6", "#fff"],
      ];
      function mkParticle(x, y, color, crackle) {
        var angle = rand(0, 6.28);
        var speed = crackle ? rand(1, 3.5) : rand(2.5, 9);
        return {
          x: x,
          y: y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          color: color,
          life: 1,
          decay: crackle ? rand(0.03, 0.05) : rand(0.01, 0.02),
          size: crackle ? rand(0.8, 1.6) : rand(1.6, 3.4),
          gravity: crackle ? 0.03 : 0.055,
          trail: [],
          willCrackle: !crackle && Math.random() < 0.14,
          crackled: false,
        };
      }
      function explode(x, y, colorSet) {
        for (var i = 0; i < 70; i++)
          st.particles.push(
            mkParticle(
              x,
              y,
              colorSet[Math.floor(rand(0, colorSet.length))],
              false,
            ),
          );
        st.shockwaves.push({ x: x, y: y, r: 2, life: 1, color: colorSet[0] });
        st.particles.push({
          x: x,
          y: y,
          life: 1,
          decay: 0.07,
          size: 18,
          color: "#fff",
          flash: true,
        });
      }
      function launch(delay, xRatio) {
        setTimeout(function () {
          var colorSet = COLOR_SETS[Math.floor(rand(0, COLOR_SETS.length))];
          st.rockets.push({
            x: canvas.width * xRatio,
            y: canvas.height + 10,
            targetY: canvas.height * rand(0.16, 0.4),
            vy: rand(-14, -17),
            colorSet: colorSet,
            trail: [],
          });
        }, delay);
      }
      launch(0, 0.28);
      launch(180, 0.72);
      launch(340, 0.5);
      launch(520, 0.2);
      launch(680, 0.8);
      function loop() {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        var elapsed = (Date.now() - st.t0) / 1000;
        for (var s2 = 0; s2 < st.stars.length; s2++) {
          var star = st.stars[s2];
          var tw = (Math.sin(elapsed * star.speed * 10 + star.phase) + 1) / 2;
          ctx.globalAlpha = 0.15 + tw * 0.5;
          ctx.fillStyle = "#fff";
          ctx.beginPath();
          ctx.arc(star.x, star.y, star.r, 0, 6.28);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
        for (var i = st.rockets.length - 1; i >= 0; i--) {
          var r = st.rockets[i];
          r.trail.push({ x: r.x, y: r.y });
          if (r.trail.length > 10) r.trail.shift();
          r.y += r.vy;
          r.vy += 0.12;
          ctx.save();
          for (var ti = 0; ti < r.trail.length; ti++) {
            var tp = r.trail[ti];
            ctx.globalAlpha = (ti / r.trail.length) * 0.7;
            ctx.fillStyle = r.colorSet[0];
            ctx.beginPath();
            ctx.arc(tp.x, tp.y, 2.4, 0, 6.28);
            ctx.fill();
          }
          ctx.globalAlpha = 1;
          ctx.fillStyle = "#fff";
          ctx.beginPath();
          ctx.arc(r.x, r.y, 2.8, 0, 6.28);
          ctx.fill();
          ctx.restore();
          if (r.y <= r.targetY || r.vy >= 0) {
            explode(r.x, r.y, r.colorSet);
            st.rockets.splice(i, 1);
          }
        }
        for (var sw = st.shockwaves.length - 1; sw >= 0; sw--) {
          var w = st.shockwaves[sw];
          w.r += 4.5;
          w.life -= 0.06;
          ctx.save();
          ctx.globalAlpha = Math.max(w.life, 0) * 0.5;
          ctx.strokeStyle = w.color;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(w.x, w.y, w.r, 0, 6.28);
          ctx.stroke();
          ctx.restore();
          if (w.life <= 0) st.shockwaves.splice(sw, 1);
        }
        for (var j = st.particles.length - 1; j >= 0; j--) {
          var p = st.particles[j];
          if (p.flash) {
            p.life -= 0.07;
            p.size *= 0.88;
            ctx.globalAlpha = Math.max(p.life, 0);
            ctx.fillStyle = p.color;
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.size, 0, 6.28);
            ctx.fill();
            if (p.life <= 0) st.particles.splice(j, 1);
            continue;
          }
          p.trail.push({ x: p.x, y: p.y });
          if (p.trail.length > 4) p.trail.shift();
          p.vx *= 0.965;
          p.vy *= 0.965;
          p.vy += p.gravity;
          p.x += p.vx;
          p.y += p.vy;
          p.life -= p.decay;
          if (p.willCrackle && !p.crackled && p.life < 0.5) {
            p.crackled = true;
            for (var k = 0; k < 6; k++)
              st.particles.push(mkParticle(p.x, p.y, p.color, true));
          }
          for (var tt = 0; tt < p.trail.length; tt++) {
            var trp = p.trail[tt];
            ctx.globalAlpha = Math.max(p.life, 0) * (tt / p.trail.length) * 0.5;
            ctx.fillStyle = p.color;
            ctx.beginPath();
            ctx.arc(trp.x, trp.y, p.size * 0.6, 0, 6.28);
            ctx.fill();
          }
          ctx.globalAlpha = Math.max(p.life, 0);
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size, 0, 6.28);
          ctx.fill();
          if (p.life <= 0) st.particles.splice(j, 1);
        }
        ctx.globalAlpha = 1;
        if (st.rockets.length || st.particles.length || st.shockwaves.length) {
          requestAnimationFrame(loop);
        } else {
          st.running = false;
        }
      }
      if (!st.running) {
        st.running = true;
        requestAnimationFrame(loop);
      }
    },
    [trigger],
  );
  return (
    <canvas
      ref={canvasRef}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 150,
        pointerEvents: "none",
      }}
    />
  );
}
function AIAssistant({ wallet, staked, liveData, holders, polUsd, getReadProvider, askTick }) {
  // On a phone the button sits half behind the edge, clear of the buttons in the cards.
  const edge = window.innerWidth < 560 ? -14 : 18;
  const [open, setOpen] = useState(false);
  // On the new Home it opens from the Menu, not from a button of its own.
  useEffect(function () { if (askTick) setOpen(true); }, [askTick]);
  const [msgs, setMsgs] = useState([
    {
      role: "assistant",
      content:
        "Hello! I'm OSG Assistant. Ask me anything about Make LP, LP Mining, Referral, ranks and Stars. You can also ask me for a picture — greetings, festivals, nature and more (10 per day).",
    },
  ]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  // A message waiting for the one free signature: { text, busy, err }.
  const [signFor, setSignFor] = useState(null);
  // Set after the server refuses a pass, so a stale chat pass is not tried again.
  const noChatPass = useRef(false);
  useEffect(function () { setSignFor(null); noChatPass.current = false; }, [wallet]);
  const bodyRef = useRef(null);
  const tier = !wallet
    ? "locked"
    : wallet
      ? "open"
      : Number(staked) >= 500
        ? "basic"
        : "locked";
  const unlocked = tier !== "locked";
  const [pos, setPos] = useState(null);
  const dragInfo = useRef({
    moved: false,
    startX: 0,
    startY: 0,
    origX: 0,
    origY: 0,
  });
  var getBtnPos = function () {
    if (pos) return pos;
    return { x: window.innerWidth - edge - 54, y: window.innerHeight - 96 - 54 };
  };
  var onBtnDown = function (e) {
    if (e.target.setPointerCapture) {
      try {
        e.target.setPointerCapture(e.pointerId);
      } catch (err) {}
    }
    var cur = getBtnPos();
    dragInfo.current = {
      moved: false,
      startX: e.clientX,
      startY: e.clientY,
      origX: cur.x,
      origY: cur.y,
    };
  };
  var onBtnMove = function (e) {
    if (!dragInfo.current.startX && !dragInfo.current.startY) return;
    var dx = e.clientX - dragInfo.current.startX;
    var dy = e.clientY - dragInfo.current.startY;
    if (Math.abs(dx) > 6 || Math.abs(dy) > 6) dragInfo.current.moved = true;
    if (dragInfo.current.moved) {
      var nx = Math.max(
        6,
        Math.min(window.innerWidth - 60, dragInfo.current.origX + dx),
      );
      var ny = Math.max(
        6,
        Math.min(window.innerHeight - 60, dragInfo.current.origY + dy),
      );
      setPos({ x: nx, y: ny });
    }
  };
  var onBtnUp = function () {
    if (!dragInfo.current.moved) setOpen(true);
    dragInfo.current = {
      moved: false,
      startX: 0,
      startY: 0,
      origX: 0,
      origY: 0,
    };
  };

  useEffect(
    function () {
      if (bodyRef.current)
        bodyRef.current.scrollTop = bodyRef.current.scrollHeight;
    },
    [msgs, open, signFor],
  );

    // -------------------------------------------------------------------
  // Reads this wallet's own on-chain position directly from the
  // contracts, immediately before each question is sent, so the
  // assistant never answers from a stale figure.
  // Earn and Mining keep their figures in their own local state, which
  // this component cannot see, so it reads for itself rather than
  // lifting that state up through the whole tree.
  // Each section fails on its own: one unreachable contract must never
  // blank out the others.
  // -------------------------------------------------------------------
  // Emission split and mining shares, no wallet needed. One allSettled;
  // a value that fails to read is left out, never guessed.
  var loadGlobalFacts = async function () {
    if (!getReadProvider) return "";
    try {
      var p = getReadProvider();
      var share = ["function miningShareBps() view returns (uint256)"];
      var pool = new Contract(ADDRESSES.pool, ["function stakingPercent() view returns (uint256)", "function miningPercent() view returns (uint256)", "function referralPercent() view returns (uint256)"], p);
      var tiersC = new Contract(ADDRESSES.lpTiers, ["function rateBps(uint256) view returns (uint256)"], p);
      var r = await Promise.allSettled([
        pool.miningPercent(), pool.referralPercent(), pool.stakingPercent(),
        new Contract(ADDRESSES.lpTiers, share, p).miningShareBps(),
        new Contract(ADDRESSES.lpMining, share, p).miningShareBps(),
        new Contract(ADDRESSES.termStaking, share, p).miningShareBps(),
        tiersC.rateBps(0), tiersC.rateBps(1),
      ]);
      var v = function (i) { return r[i].status === "fulfilled" ? Number(r[i].value) : null; };
      var parts = [];
      var split = [["Mining", v(0)], ["Referral", v(1)], ["legacy Staking", v(2)]].filter(function (x) { return x[1] !== null; });
      if (split.length) parts.push("Daily emission split now: " + split.map(function (x) { return x[0] + " " + x[1] + "%"; }).join(", "));
      var inMine = [["LP 6 & 18 months", v(3)], ["LP 12 months", v(4)], ["Term Staking", v(5)]].filter(function (x) { return x[1] !== null; });
      if (inMine.length) parts.push("Inside Mining: " + inMine.map(function (x) { return x[0] + " " + (x[1] / 100).toFixed(2) + "%"; }).join(", "));
      var rates = [["180-day lock", v(6)], ["540-day lock", v(7)]].filter(function (x) { return x[1] !== null; });
      if (rates.length) parts.push("LP lock ceiling rates: " + rates.map(function (x) { return x[0] + " up to " + (x[1] / 100).toFixed(2) + "% per day"; }).join(", "));
      return parts.length ? parts.join(". ") + "." : "";
    } catch (e) {
      return "";
    }
  };
  var loadWalletFacts = async function () {
    if (!wallet || !getReadProvider) return "";
    var p = getReadProvider();
    var out = [];
    var DAY = 86400;
    var nowSec = Math.floor(Date.now() / 1000);

    out.push("Their connected wallet address is " + wallet);

    // ---- Term Staking v2 (Earn tab) ----
    try {
      var term = new Contract(ADDRESSES.termStaking, TERM_STAKING_ABI, p);
      var tCount = Number(await term.positionCount(wallet));
      var tLines = [];
      for (var i = 0; i < tCount; i++) {
        var tr = await Promise.all([
          term.positions(wallet, i),
          term.pendingReward(wallet, i).catch(function () { return 0n; }),
          term.lockRemaining(wallet, i).catch(function () { return 0n; }),
        ]);
        var tp = tr[0], tPend = tr[1], tLock = tr[2];
        if (tp.closed) continue;
        var tAge = Math.floor((nowSec - Number(tp.startTime)) / DAY);
        tLines.push(
          "#" +
            i +
            " staked " +
            Number(f18(tp.amount)).toFixed(2) +
            " OSG, staked " +
            tAge +
            " days ago, reward cap " +
            Number(f18(tp.cap)).toFixed(2) +
            ", already claimed " +
            Number(f18(tp.rewardPaid)).toFixed(2) +
            ", claimable now " +
            Number(f18(tPend)).toFixed(2) +
            ", 2x cap reached " +
            (tp.capped ? "YES" : "no") +
            ", 180-day lock " +
            (Number(tLock) > 0
              ? Math.ceil(Number(tLock) / DAY) + " days left"
              : "COMPLETE"),
        );
      }
      out.push(
        "Their Term Staking (the Stake tab) open positions: " +
          (tLines.length ? tLines.join(" || ") : "none"),
      );
    } catch (e) {
      out.push("Their Term Staking positions could not be read just now");
    }

    // ---- LP Mining 12 months (Miner tab) ----
    try {
      var mine = new Contract(ADDRESSES.lpMining, LP_MINING_ABI, p);
      var mCount = Number(await mine.positionCount(wallet));
      var mLines = [];
      for (var j = 0; j < mCount; j++) {
        var mr = await Promise.all([
          mine.positions(wallet, j),
          mine.pendingReward(wallet, j).catch(function () { return 0n; }),
          mine.lockRemaining(wallet, j).catch(function () { return 0n; }),
        ]);
        var mp = mr[0], mPend = mr[1], mLock = mr[2];
        if (mp.closed) continue;
        var mAge = Math.floor((nowSec - Number(mp.startTime)) / DAY);
        mLines.push(
          "#" +
            j +
            " " +
            Number(f18(mp.lpAmount)).toFixed(4) +
            " LP (counted as " +
            Number(f18(mp.osgValue)).toFixed(2) +
            " OSG), deposited " +
            mAge +
            " days ago, already claimed " +
            Number(f18(mp.rewardPaid)).toFixed(2) +
            ", claimable now " +
            Number(f18(mPend)).toFixed(2) +
            ", 365-day lock " +
            (Number(mLock) > 0
              ? Math.ceil(Number(mLock) / DAY) + " days left"
              : "COMPLETE"),
        );
      }
      out.push(
        "Their LP Mining 12 months (the Miner tab) open positions: " +
          (mLines.length ? mLines.join(" || ") : "none"),
      );
    } catch (e) {
      out.push("Their LP Mining positions could not be read just now");
    }

    // ---- LP Mining 6 & 18 months (Miner tab), same read as the Mining page ----
    try {
      var tc = new Contract(ADDRESSES.lpTiers, LP_TIERS_ABI, p);
      var tn = Number(await tc.positionCount(wallet));
      var tlLines = [];
      for (var k = 0; k < tn; k++) {
        var tr = await Promise.all([
          tc.positions(wallet, k),
          tc.pendingReward(wallet, k).catch(function () { return 0n; }),
        ]);
        var tp = tr[0];
        if (tp.closed) continue;
        var unlockAt = Number(tp.unlockAt);
        tlLines.push(
          "#" +
            k +
            " " +
            (Number(tp.tier) === 1 ? 540 : 180) +
            "-day lock, " +
            Number(f18(tp.lpAmount)).toFixed(4) +
            " LP (counted as " +
            Number(f18(tp.osgValue)).toFixed(2) +
            " OSG), claimable now " +
            Number(f18(tr[1])).toFixed(2) +
            ", unlocks " +
            new Date(unlockAt * 1000).toISOString().slice(0, 10) +
            (unlockAt > nowSec ? " (" + Math.ceil((unlockAt - nowSec) / DAY) + " days left)" : " (unlocked)"),
        );
      }
      out.push(
        "Their LP Mining 6 & 18 months (the Miner tab) open positions: " +
          (tlLines.length ? tlLines.join(" || ") : "none"),
      );
    } catch (e) {
      out.push("Their LP 6 & 18 month positions could not be read just now");
    }

    // ---- Referral, read through the lens ----
    try {
      var lens = new Contract(ADDRESSES.referralLens, REFERRAL_LENS_ABI, p);
      var c = await walletCardOf(lens, wallet);
      var rankName = ["none", "R1", "R2", "R3", "R4", "R5"][Number(c.rank)] || "none";
      // A v6 rank lasts 8 days (RANK_VALIDITY) from the day it was proved or renewed.
      var rankEnds = 0;
      if (Number(c.rank) > 0) {
        try {
          var v6 = new Contract(ADDRESSES.referralV6, ["function rankProvedAt(address) view returns (uint256)", "function RANK_VALIDITY() view returns (uint256)"], p);
          var rv = await Promise.all([v6.rankProvedAt(wallet), v6.RANK_VALIDITY()]);
          rankEnds = Number(rv[0]) + Number(rv[1]);
        } catch (e) {}
      }
      out.push(
        "Their referral standing: referrer " +
          (c.hasUpline ? String(c.referrer) : "none set") +
          ", directs counting toward levels " +
          Number(c.directsForLevels) +
          ", levels currently open " +
          Number(c.levelsOpen) +
          " of " + refLevels() + ", active commission " +
          (Number(c.activeBps) / 100).toFixed(2) +
          "%, commission claimable now " +
          Number(f18(c.owed)).toFixed(2) +
          " OSG, commission claimed so far " +
          Number(f18(c.paid)).toFixed(2) +
          " OSG, team volume " +
          Number(f18(c.volume)).toFixed(2) +
          " OSG, qualifying directs, meaning those staking at least 100 OSG, which is the number that counts toward a RANK: " +
          Number(c.qualifiedDirects) +
          ", team rank " +
          rankName +
          ", rank bonus collected so far " +
          Number(f18(c.bonusPaidTotal)).toFixed(2) +
          " OSG. " +
          (Number(c.rank) === 0
            ? "No rank yet, so no rank bonus is adding up"
            : (rankEnds === 0
                ? "When this rank ends could not be read; the Referral tab shows it"
                : rankEnds > nowSec
                  ? "The rank is active for another " + Math.max(1, Math.ceil((rankEnds - nowSec) / 3600)) + " hours; Renew or Collect before then"
                  : "The rank has ENDED, so levels 6 and above are closed until they press Renew on the Referral tab") +
              (Number(c.rankHoldRemaining) > 0
                ? ". The first 24 hours of the rank earn nothing; " + Math.ceil(Number(c.rankHoldRemaining) / 3600) + " hours of that are left"
                : "")),
      );
    } catch (e) {
      out.push("Their referral standing could not be read just now");
    }

    return out.join(". ") + ". ";
  };

  var canShareFiles = useState(canShareImage)[0];
  // again: the message is already on screen and only waited for the signature.
  var ask = async function (text, again, freshPass) {
    if (!text || !text.trim() || !unlocked) return;
    var userMsg = { role: "user", content: text.trim() };
    if (!again)
      setMsgs(function (m) {
        return m.concat([userMsg]);
      });
    setInput("");
    var pass = freshPass || aiPassOf(wallet, noChatPass.current);
    if (!pass) {
      setSignFor({ text: text.trim() });
      return;
    }
    setSending(true);
    try {
      var earlier = again && msgs.length && msgs[msgs.length - 1].role === "user" ? msgs.slice(0, -1) : msgs;
      var history = earlier.filter(function (m) {
        return !/^(The assistant is very busy|Sorry, I couldn't get|Network issue)/.test(m.content);
      }).slice(-6).map(function (m) {
        return { role: m.role, content: m.content };
      });
      var liveContext = liveData
        ? "Total Staked (pool): " +
          fmt(liveData.totalStaked, 0) +
          " OSG, " +
          "Active Stakers: " +
          fmt(liveData.activeStakers, 0) +
          ", " +
          "Daily Emission: " +
          fmt(liveData.dailyEmission, 2) +
          " OSG, " +
          "Halving #: " +
          fmt(liveData.halving, 0) +
          ", " +
          "Total Reward Distributed So Far: " +
          fmt(liveData.rewardDistributed, 2) +
          " OSG, " +
          "Max Supply: 23,000,000 OSG, " +
          "Live Price: " +
          (liveData && liveData.osgPerPol
            ? "1 OSG = " +
              Number(liveData.osgPerPol).toFixed(4) +
              (polUsd > 0
                ? " POL (~$" + (Number(liveData.osgPerPol) * polUsd).toFixed(4) + " USD)"
                : " POL (USD price not loaded yet)")
            : "not available right now") +
          ", " +
          "Total OSG Holders: " +
          (holders ? String(holders) : "not available right now") +
          ". " +
          (wallet
            ? "This user's OSG balance: " +
              fmt(liveData.balance, 2) +
              " OSG."
            : "")
        : "";
      var globalFacts = await loadGlobalFacts();
      if (globalFacts) liveContext = liveContext + " " + globalFacts;
      var walletFacts = await loadWalletFacts();
      if (walletFacts) liveContext = liveContext + " " + walletFacts;
      var r = await fetch("/api/ai-assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: text.trim(),
          history: history,
          liveContext: liveContext,
          tier: tier, wallet: wallet, pass: pass,
        }),
      });
      var d = await r.json();
      if (d && d.needSign) {
        // The pass ran out or was not accepted: one new free signature.
        aiPassForget(wallet);
        noChatPass.current = true;
        setSignFor({ text: text.trim() });
        return;
      }
      var reply =
        d && d.reply
          ? d.reply
          : "Sorry, I couldn't get a response right now. Please try again.";
      var imgM = /^\s*IMAGE:\s*([\s\S]+)/i.exec(reply);
      if (imgM) {
        var pic = null;
        // The last 3 member messages (newest last), so a follow-up like
        // "हो बनव" still carries the original request.
        var said = msgs.filter(function (mm) { return mm.role === "user"; }).slice(-2).map(function (mm) { return String(mm.content || "").trim(); }).concat([text.trim()]).filter(Boolean).join(" / ");
        var line = splitImageLine(imgM[1]);
        try { pic = await makeOsgImage(line.idea.slice(0, 300), wallet, said.slice(-300), line.text); }
        catch (ie) { pic = { text: "The picture was not made: " + ((ie && (ie.shortMessage || ie.message)) || "please try again") }; }
        setMsgs(function (m) { return m.concat([{ role: "assistant", content: pic.image ? "Here is your picture." : pic.text, image: pic.image || null }]); });
        return;
      }
      var typeId = Date.now();
      setMsgs(function (m) {
        return m.concat([{ role: "assistant", content: "", typeId: typeId }]);
      });
      setSending(false);
      var ci = 0;
      var typer = setInterval(function () {
        ci += 3;
        var partial = reply.slice(0, ci);
        setMsgs(function (m) {
          return m.map(function (mm) {
            return mm.typeId === typeId
              ? { role: "assistant", content: partial, typeId: typeId }
              : mm;
          });
        });
        if (ci >= reply.length) clearInterval(typer);
      }, 14);
    } catch (e) {
      setMsgs(function (m) {
        return m.concat([
          { role: "assistant", content: "Network issue — please try again." },
        ]);
      });
    } finally {
      setSending(false);
    }
  };

    var draw = async function (text) {
    var cmd = splitImageLine(text.replace(/^\s*\/(img|image)\s*/i, ""));
    var idea = cmd.idea;
    if (!wallet || !idea || sending) return;
    setMsgs(function (m) { return m.concat([{ role: "user", content: text.trim() }]); });
    setInput("");
    setSending(true);
    try {
      var out = await makeOsgImage(idea, wallet, idea.slice(0, 300), cmd.text);
      setMsgs(function (m) { return m.concat([{ role: "assistant", content: out.image ? "Here is your picture." : out.text, image: out.image || null }]); });
    } catch (e) {
      setMsgs(function (m) { return m.concat([{ role: "assistant", content: "The picture was not made: " + ((e && (e.shortMessage || e.message)) || "please try again") }]); });
    } finally {
      setSending(false);
    }
  };
  var signAndSend = async function () {
    if (!signFor || signFor.busy) return;
    var text = signFor.text;
    setSignFor({ text: text, busy: true });
    try {
      var got = await aiSignIn(wallet);
      setSignFor(null);
      // An empty pass means the server does not ask for one; send as before.
      ask(text, true, got || "none");
    } catch (e) {
      var msg = (e && (e.code === 4001 || e.code === "ACTION_REJECTED")) ? "You declined the signature. It is free; tap to try again." : (e && (e.shortMessage || e.message)) || "Sign-in did not work. Please try again.";
      setSignFor({ text: text, err: String(msg).slice(0, 160) });
    }
  };

  var send = function () {
    if (signFor) return;
    if (/^\s*\/(img|image)\b/i.test(input)) draw(input); else ask(input);
  };

  return (
    <>
      {newHomeOn() ? null : <div
        className="ai-fab"
        onPointerDown={onBtnDown}
        onPointerMove={onBtnMove}
        onPointerUp={onBtnUp}
        style={{
          position: "fixed",
          left: pos ? pos.x : "auto",
          top: pos ? pos.y : "auto",
          right: pos ? "auto" : edge,
          bottom: pos ? "auto" : 96,
          width: 54,
          height: 54,
          borderRadius: "50%",
          touchAction: "none",
          background: "linear-gradient(135deg," + C.gold1 + "," + C.gold2 + ")",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          fontSize: 22,
          color: "var(--k-1a1206, #1a1206)",
          boxShadow: "0 6px 20px var(--k-rgba_233_185_73_45, rgba(233,185,73,.45))",
          cursor: "pointer",
          zIndex: 80,
        }}
      >
        🤖
      </div>}

      {open && (
        <div
          onClick={function () {
            setOpen(false);
          }}
          style={{
            position: "fixed",
            inset: 0,
            background: "var(--k-rgba_0_0_0_55, rgba(0,0,0,.55))",
            zIndex: 90,
            display: "flex",
            alignItems: "flex-end",
            justifyContent: "center",
          }}
        >
          <div
            onClick={function (e) {
              e.stopPropagation();
            }}
            className="card"
            style={{
              width: "100%",
              maxWidth: 460,
              height: "75vh",
              padding: 0,
              borderRadius: "20px 20px 0 0",
              display: "flex",
              flexDirection: "column",
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 10,
                padding: 16,
                borderBottom: "1px solid " + C.line,
              }}
            >
              <div
                style={{
                  width: 34,
                  height: 34,
                  borderRadius: "50%",
                  background:
                    "linear-gradient(135deg," + C.gold1 + "," + C.gold3 + ")",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontSize: 16,
                }}
              >
                🤖
              </div>
              <div>
                <div style={{ fontSize: 14, fontWeight: 700 }}>
                  OSG Assistant{" "}
                  {tier === "premium" ? (
                    <span
                      style={{
                        fontSize: 11,
                        fontWeight: 800,
                        color: "var(--k-1a1206, #1a1206)",
                        background: "linear-gradient(135deg,var(--k-f3d27a, #f3d27a),var(--k-c9962f, #c9962f))",
                        padding: "2px 7px",
                        borderRadius: 8,
                        marginLeft: 6,
                        verticalAlign: "middle",
                      }}
                    >
                      PREMIUM
                    </span>
                  ) : tier === "basic" ? (
                    <span
                      style={{
                        fontSize: 11,
                        fontWeight: 700,
                        color: "var(--k-9aa, #9aa)",
                        background: "var(--k-232330, #232330)",
                        padding: "2px 7px",
                        borderRadius: 8,
                        marginLeft: 6,
                        verticalAlign: "middle",
                      }}
                    >
                      BASIC
                    </span>
                  ) : null}
                </div>
                <div><span className="chip good" style={{ fontSize: 11, padding: "1px 7px", marginTop: 2 }}>● Online</span></div>
              </div>
              <div
                onClick={function () {
                  setOpen(false);
                }}
                style={{
                  marginLeft: "auto",
                  fontSize: 20,
                  color: C.txt2,
                  cursor: "pointer",
                }}
              >
                ✕
              </div>
            </div>

            <div
              ref={bodyRef}
              style={{
                flex: 1,
                overflowY: "auto",
                padding: 16,
                display: "flex",
                flexDirection: "column",
                gap: 10,
              }}
            >
              {!unlocked ? (
                <div
                  style={{
                    textAlign: "center",
                    color: C.txt3,
                    fontSize: 13,
                    marginTop: 30,
                    lineHeight: 1.6,
                    padding: "0 12px",
                  }}
                >
                  🔒 Connect your wallet to start using
                  OSG Assistant.
                </div>
              ) : (
                msgs.map(function (m, i) {
                  return (
                    <div
                      key={i}
                      style={{
                        maxWidth: "82%",
                        padding: "10px 14px",
                        borderRadius: 16,
                        fontSize: 13,
                        lineHeight: 1.5,
                        alignSelf:
                          m.role === "user" ? "flex-end" : "flex-start",
                        background:
                          m.role === "user"
                            ? "linear-gradient(135deg,#F7D27A,#E9B949)" // same in both themes: dark text needs a light ground
                            : C.card2,
                        color: m.role === "user" ? "#1a1206" : C.txt,
                        fontWeight: m.role === "user" ? 600 : 400,
                      }}
                    >
                      {m.role === "assistant" ? <ReplyText text={m.content} /> : m.content}{m.image ? <img src={m.image} alt="Picture" style={{ display: "block", width: "100%", borderRadius: 12, marginTop: 8 }} /> : null}{m.image ? (
                        <div style={{ display: "flex", gap: 8, marginTop: 4 }}>
                          <a href={m.image} download="osg-picture.jpg" style={{ display: "inline-flex", alignItems: "center", minHeight: 44, minWidth: 44, padding: "0 10px", color: C.gold1, fontSize: 13 }}>Download</a>
                          {canShareFiles ? <button type="button" onClick={function () { shareImage(m.image); }} style={{ display: "inline-flex", alignItems: "center", minHeight: 44, minWidth: 44, padding: "0 10px", background: "none", border: "none", color: C.gold1, fontSize: 13, cursor: "pointer" }}>Share</button> : null}
                        </div>
                      ) : null}
                    </div>
                  );
                })
              )}
              {signFor && (
                <div
                  style={{
                    alignSelf: "flex-start",
                    maxWidth: "88%",
                    padding: "12px 14px",
                    borderRadius: 16,
                    fontSize: 13,
                    lineHeight: 1.5,
                    background: C.card2,
                    border: "1px solid " + C.line,
                    color: C.txt,
                  }}
                >
                  <div style={{ fontWeight: 700, marginBottom: 4 }}>One free signature</div>
                  <div style={{ color: C.txt2 }}>
                    Sign once to show this wallet is yours. It is free, sends no transaction, and lasts 7 days on this phone.
                  </div>
                  <button
                    type="button"
                    className="btn-gold"
                    style={{ marginTop: 10, minHeight: 44 }}
                    disabled={!!signFor.busy}
                    onClick={signAndSend}
                  >
                    {signFor.busy ? <span className="spin" /> : "Sign and send"}
                  </button>
                  {signFor.err ? <div style={{ color: C.txt3, fontSize: 12, marginTop: 8 }}>{signFor.err}</div> : null}
                </div>
              )}
              {sending && (
                <div
                  style={{
                    alignSelf: "flex-start",
                    color: C.txt3,
                    fontSize: 12,
                  }}
                >
                  Thinking…
                </div>
              )}
            </div>

            <div
              style={{
                display: "flex",
                gap: 10,
                padding: "12px 14px",
                paddingBottom: "calc(12px + env(safe-area-inset-bottom))",
                borderTop: "1px solid " + C.line,
                background: C.bg,
              }}
            >
              <input
                placeholder={
                  unlocked
                    ? "Type your question…"
                    : "Connect your wallet first"
                }
                value={input}
                disabled={!unlocked || sending}
                onChange={function (e) {
                  setInput(e.target.value);
                }}
                onKeyDown={function (e) {
                  if (e.key === "Enter") send();
                }}
                style={{
                  flex: 1,
                  background: C.card2,
                  border: "1px solid " + C.line2,
                  borderRadius: 22,
                  padding: "11px 16px",
                  color: C.txt,
                  fontSize: 13,
                  outline: "none",
                }}
              />
              <div
                onClick={send}
                style={{
                  width: 42,
                  height: 42,
                  borderRadius: "50%",
                  flex: "none",
                  background:
                    unlocked && !sending
                      ? "linear-gradient(135deg,#F7D27A,#E9B949)"
                      : C.card2,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  color: "var(--k-1a1206, #1a1206)",
                  cursor: unlocked && !sending ? "pointer" : "default",
                }}
              >
                ➤
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

// ══════════════ MAIN APP ══════════════
const EMPTY = {
  balance: "0",
  staked: "0",
  pending: "0",
  totalStaked: "0",
  activeStakers: "0",
  dailyEmission: "0",
  totalEarned: "0",
  sharePercent: "0",
  halving: "0",
  rewardDistributed: "0",
  stakingInfo: { unstakePending: false, canUnstakeNow: false },
  referralInfo: {
    referrer: ZERO,
    totalReferrals: "0",
    totalReferralEarned: "0",
    pendingReferral: "0",
    teamBonusEarned: "0",
    totalTeamVolume: "0",
  },
  referralChain: [ZERO, ZERO, ZERO, ZERO, ZERO],
  directReferrals: [],
  claim: { canClaim: false, amount: "0", total: "0", reason: "" },
};

// Contracts shown on OSGScan, in groups. Addresses come from
// contracts.js by their fixed keys (referralV6, spotV6), not from the
// keys the app re-points at start-up, so the list is right from the
// first render. Retired contracts are listed last so old links resolve.
const SCAN_GROUPS = [
  ["Token", [["OSG Token", ADDRESSES.token], ["OSG / POL Pair", ADDRESSES.pair]]],
  ["Rewards", [["Reward Pool", ADDRESSES.pool], ["Reward Storage", ADDRESSES.rewardStorage], ["Treasury", ADDRESSES.treasury]]],
  [
    "Mining & Stake",
    [
      ["LP Mining · 365 days", ADDRESSES.lpMining],
      ["LP Mining · 180 & 540 days", ADDRESSES.lpTiers],
      ["Term Staking · 180 days", ADDRESSES.termStaking],
    ],
  ],
  ["Referral", [["Referral v6", ADDRESSES.referralV6], ["Spot Bonus v6", ADDRESSES.spotV6], ["Star Bonus", ADDRESSES.starBonus]]],
  ["Governance", [["Timelock DAO", ADDRESSES.timelock]]],
  [
    "Earlier (no longer used)",
    [
      ["Referral v5", ADDRESSES.referralV42],
      ["Spot Reward v5", ADDRESSES.spot],
      ["LP Mining · earlier", ADDRESSES.lpMiningLegacy],
      ["P2P Exchange · closed in the app", ADDRESSES.p2pExchange],
    ],
  ],
];
const SCAN_LIVE_COUNT = SCAN_GROUPS.slice(0, -1).reduce(function (n, g) {
  return n + g[1].length;
}, 0);
function OSGScan({ wallet, data, holders, polUsd, chg24, t }) {
  const spark = () =>
    [4, 7, 5, 9, 7, 12, 9, 13, 10, 15].map((h, i) => (
      <i key={i} style={{ height: h + "px" }} />
    ));
  const [scanData, setScanData] = useState({
    price: null,
    liq: null,
  });
  // Supply from /api/supply (same figures as the listing sites).
  var sup = useSupply();
  var supCirc = sup && sup.circ ? sup.circ : null;
  var supTotal = sup && sup.total ? sup.total : null;
  useEffect(function () {
    var alive = true;
    function load() {
      fetch(
        "https://api.dexscreener.com/latest/dex/tokens/0xba05176748347944cc26900c821abfebebc57415",
      )
        .then(function (r) {
          return r.json();
        })
        .then(function (d) {
          if (!alive) return;
          var pr = d && d.pairs && d.pairs[0];
          var price = pr && pr.priceUsd ? Number(pr.priceUsd) : null;
          var liq =
            pr && pr.liquidity && pr.liquidity.usd != null
              ? Number(pr.liquidity.usd)
              : null;
          setScanData(function (s) {
            return Object.assign({}, s, { price: price, liq: liq });
          });
        })
        .catch(function () {});
    }
    load();
    var id = setVisibleInterval(load, 120000);
    return function () {
      alive = false;
      clearVisibleInterval(id);
    };
  }, []);
  var mcap =
    scanData.price != null && supCirc != null
      ? scanData.price * supCirc
      : null;
  var cUsd = function (n) {
    if (n == null) return "—";
    if (n >= 1e9) return "$" + (n / 1e9).toFixed(2) + "B";
    if (n >= 1e6) return "$" + (n / 1e6).toFixed(2) + "M";
    if (n >= 1e3) return "$" + (n / 1e3).toFixed(2) + "K";
    return "$" + n.toFixed(2);
  };
  const [wcInput, setWcInput] = useState("");
  const [wcBusy, setWcBusy] = useState(false);
  const [wcRes, setWcRes] = useState(null);
  const [activity, setActivity] = useState({ transfers: [], swappers: [] });
  const [activityRange, setActivityRange] = useState("today");
  useEffect(
    function () {
      var alive = true;
      function loadActivity() {
        fetch("/api/osgscan-activity?range=" + activityRange)
          .then(function (r) {
            return r.json();
          })
          .then(function (d) {
            if (alive && d && !d.error)
              setActivity({
                transfers: d.transfers || [],
                swappers: d.swappers || [],
              });
          })
          .catch(function () {});
      }
      loadActivity();
      var id = setVisibleInterval(loadActivity, 90000);
      return function () {
        alive = false;
        clearVisibleInterval(id);
      };
    },
    [activityRange],
  );
  function wcCheck() {
    var a = (wcInput || "").trim();
    if (!isAddress(a)) {
      setWcRes({ ok: false });
      return;
    }
    setWcBusy(true);
    setWcRes(null);
    var p = new JsonRpcProvider(RPC_URLS[0], 137);
    new Contract(
      ADDRESSES.token,
      ["function balanceOf(address) view returns (uint256)"],
      p,
    )
      .balanceOf(a)
      .then(function (bal) {
        setWcRes({
          ok: true,
          addr: a,
          bal: Number(f18(bal)),
        });
      })
      .catch(function () {
        setWcRes({ ok: false });
      })
      .finally(function () {
        setWcBusy(false);
      });
  }
  return (
    <div className="scan">
      {/* header */}
      <div className="scan-head">
        <img src={LOGO} alt="OSG" />
        <div>
          <div className="scan-eyebrow">On-chain Transparency</div>
          <div className="scan-h1">OSGScan</div>
          <div className="scan-sub">
            <span className="scan-dot" /> Live · Polygon Mainnet
          </div>
        </div>
      </div>
      {/* live trio */}
      <div className="scan-trio">
        <div className="scan-stat">
          <div className="k">Holders</div>
          <div className="v g" style={{ color: toneNum(holders != null && holders !== "" ? holders : "—", "team") }}>
            {holders != null && holders !== "" ? holders : "—"}
          </div>
          <div className="scan-spark">{spark()}</div>
        </div>
        <div className="scan-stat">
          <div className="k">Market Cap</div>
          <div className="v" style={{ color: toneNum(cUsd(mcap), "info") }}>{cUsd(mcap)}</div>
          <div className="scan-spark">{spark()}</div>
        </div>
        <div className="scan-stat">
          <div className="k">Liquidity</div>
          <div className="v" style={{ color: toneNum(cUsd(scanData.liq), "info") }}>{cUsd(scanData.liq)}</div>
          <div className="scan-spark">{spark()}</div>
        </div>
      </div>
      {/* supply */}
      <div className="scan-card card">
        <div className="scan-ctitle">
          <div className="t">Supply</div>
          <div className="tag">Max · 23,000,000</div>
        </div>
        <div className="scan-supwrap">
          <div className="scan-big">
            {supCirc != null ? fmt(supCirc, 0) : "—"}
          </div>
          <div className="scan-supmeta">
            Circulating
            <br />
            {supCirc != null
              ? ((supCirc / OSG_MAX_SUPPLY) * 100).toFixed(2)
              : "—"}{" "}
            % of max
          </div>
        </div>
        <div className="scan-bar">
          <div
            className="circ"
            style={{
              width:
                (supCirc != null
                  ? ((supCirc / OSG_MAX_SUPPLY) * 100).toFixed(2)
                  : 0) + "%",
            }}
          />
          <div className="burn" style={{ width: "0%" }} />
        </div>
        <div className="scan-legend">
          <div className="scan-sg">
            <i style={{ background: C.gold2 }} />
            Circulating
            <div className="n" style={{ color: toneNum(supCirc != null ? supCirc : "—", "osg") }}>
              {supCirc != null ? fmt(supCirc, 0) : "—"}
            </div>
          </div>
          <div className="scan-sg">
            <i style={{ background: C.txt3 }} />
            Total supply
            <div className="n">{supTotal != null ? fmt(supTotal, 0) : "—"}</div>
          </div>
          <div className="scan-sg">
            <i style={{ background: C.red }} />
            Burned<div className="n">0</div>
          </div>
        </div>
      </div>
      {/* wallet check — live balanceOf */}
      <div className="scan-card card">
        <div className="scan-ctitle">
          <div className="t">Wallet Check</div>
          <div className="tag">balanceOf</div>
        </div>
        <div className="scan-inpwrap">
          <input
            className="scan-inp"
            placeholder="0x… paste any address"
            value={wcInput}
            onChange={function (e) {
              setWcInput(e.target.value);
            }}
          />
          {wcInput ? (
            <button
              onClick={function () {
                setWcInput("");
                setWcRes(null);
              }}
              style={{
                border: "none",
                cursor: "pointer",
                borderRadius: 10,
                padding: "0 13px",
                fontSize: 17,
                color: C.txt2,
                background: "var(--k-0e0e16, #0e0e16)",
              }}
            >
              ×
            </button>
          ) : null}
          <button className="scan-btn" onClick={wcCheck} disabled={wcBusy}>
            {wcBusy ? "…" : "Check"}
          </button>
        </div>
        {wcRes ? (
          wcRes.ok ? (
            <div className="scan-res">
              <div className="top">
                <div className="a">{short(wcRes.addr)}</div>
                <div className="scan-pill">VALID</div>
              </div>
              <div className="grid">
                <div className="cell">
                  <div className="k">OSG Balance</div>
                  <div className="v gold">{fmt(wcRes.bal, 2)}</div>{" "}
                </div>
              </div>
            </div>
          ) : (
            <div className="scan-res">
              <div className="top">
                <div className="a">Invalid address</div>
                <div
                  className="scan-pill"
                  style={{
                    color: C.red,
                    background: "var(--k-rgba_242_103_92_12, rgba(242,103,92,.12))",
                    borderColor: "var(--k-rgba_242_103_92_3, rgba(242,103,92,.3))",
                  }}
                >
                  ERROR
                </div>
              </div>
            </div>
          )
        ) : null}
        <div className="scan-note">
          Read-only · check any wallet's OSG balance on-chain
        </div>
      </div>
      {/* verified contracts ledger */}
      <div className="scan-card card">
        <div className="scan-ctitle">
          <div className="t">Verified Contracts</div>
          <div className="tag">{SCAN_LIVE_COUNT + " live · Polygon"}</div>
        </div>
        {SCAN_GROUPS.map(function (grp) {
          const old = grp[0].indexOf("Earlier") === 0;
          return (
            <div key={grp[0]} style={old ? { opacity: 0.75 } : null}>
              <div className="scan-group">{grp[0]}</div>
              {grp[1].map(function (row) {
          return (
            <div className="scan-row" key={row[1]}>
              <div className="lbl">{row[0]}</div>
              <div className="addr">{short(row[1])}</div>
              <div className="acts">
                <div
                  className="scan-ic"
                  onClick={(e) => {
                    navigator.clipboard.writeText(row[1]);
                    const b = e.currentTarget;
                    const o = b.textContent;
                    b.textContent = "✓";
                    setTimeout(function () {
                      b.textContent = o;
                    }, 1200);
                  }}
                >
                  ⧉
                </div>
                <a
                  className="scan-ic"
                  style={{ textDecoration: "none" }}
                  href={"https://polygonscan.com/address/" + row[1]}
                  target="_blank"
                  rel="noreferrer"
                >
                  ↗️
                </a>
              </div>
            </div>
          );
              })}
            </div>
          );
        })}
      </div>
      {/* token facts */}
      <div className="scan-card card">
        <div className="scan-ctitle">
          <div className="t">Token Facts</div>
          <div className="tag">ERC-20</div>
        </div>
        {[
          ["Network", "Polygon · 137"],
          ["Decimals", "18"],
          ["Buy / Sell Tax", "0% / 0%"],
          ["Honeypot", "No"],
          ["Hourly Mint Cap", "500 OSG"],
          ["Max Supply", "23,000,000"],
        ].map(function (f) {
          return (
            <div className="scan-row" key={f[0]}>
              <div className="lbl">{f[0]}</div>
              <div className="addr" style={/^0(\.0+)?%?(\s|$)/.test(f[1]) ? { color: C.txt2 } : undefined}>{f[1]}</div>
            </div>
          );
        })}
      </div>
      {(function () {
        var ranges = [
          ["today", "Today"],
          ["yesterday", "Yesterday"],
          ["7d", "Last 7 Days"],
        ];
        return (
          <div
            className="scan-card card"
            style={{ display: "flex", gap: 8, padding: 10 }}
          >
            {ranges.map(function (r) {
              return (
                <button
                  key={r[0]}
                  onClick={function () {
                    setActivityRange(r[0]);
                  }}
                  style={{
                    flex: 1,
                    border:
                      "1px solid " +
                      (activityRange === r[0]
                        ? "var(--k-rgba_233_185_73_5, rgba(233,185,73,.5))"
                        : "var(--k-rgba_255_255_255_12, rgba(255,255,255,.12))"),
                    background:
                      activityRange === r[0]
                        ? "var(--k-rgba_233_185_73_12, rgba(233,185,73,.12))"
                        : "transparent",
                    color: activityRange === r[0] ? "var(--k-f7d27a, #F7D27A)" : "var(--k-9a9aa8, #9A9AA8)",
                    borderRadius: 10,
                    padding: "9px 4px",
                    fontSize: 11,
                    fontWeight: 700,
                    cursor: "pointer",
                  }}
                >
                  {r[1]}
                </button>
              );
            })}
          </div>
        );
      })()}{" "}
      {/* today's swappers */}{" "}
      <div className="scan-card card">
        {" "}
        <div className="scan-ctitle">
          {" "}
          <div className="t">
            {activityRange === "today"
              ? "Today's"
              : activityRange === "yesterday"
                ? "Yesterday's"
                : "Last 7 Days'"}{" "}
            Swappers
          </div>{" "}
          <div className="tag">{activity.swappers.length}</div>{" "}
        </div>{" "}
        {activity.swappers.length === 0 ? (
          <div className="scan-note">No swaps yet today</div>
        ) : (
          <div style={{ maxHeight: 420, overflowY: "auto" }}>
            {activity.swappers.slice(0, 50).map(function (s) {
              return (
                <div className="scan-row" key={s.address}>
                  {" "}
                  <div className="lbl">
                    {s.swaps}× swap{s.swaps > 1 ? "s" : ""}
                  </div>{" "}
                  <a
                    className="addr"
                    style={{ textDecoration: "none" }}
                    href={"https://polygonscan.com/address/" + s.address}
                    target="_blank"
                    rel="noreferrer"
                  >
                    {short(s.address)} ↗️
                  </a>{" "}
                  <div className="acts">
                    {" "}
                    <span
                      className="scan-ic"
                      onClick={function (e) {
                        navigator.clipboard.writeText(s.address);
                        var b = e.currentTarget;
                        var o = b.textContent;
                        b.textContent = "✓";
                        setTimeout(function () {
                          b.textContent = o;
                        }, 1200);
                      }}
                    >
                      ⧉
                    </span>{" "}
                    <span
                      className="scan-ic"
                      style={{ fontSize: 11, width: "auto", padding: "0 8px" }}
                    >
                      {fmt(s.volumeOSG, 1)}
                    </span>{" "}
                  </div>{" "}
                </div>
              );
            })}{" "}
          </div>
        )}
        <div className="scan-note">
          Sorted by OSG volume · updates every 90s
        </div>{" "}
      </div>{" "}
      {/* recent transfers */}{" "}
      <div className="scan-card card">
        {" "}
        <div className="scan-ctitle">
          {" "}
          <div className="t">Recent Transfers</div>{" "}
          <div className="tag">
            {activityRange === "today"
              ? "Today"
              : activityRange === "yesterday"
                ? "Yesterday"
                : "7 Days"}
          </div>{" "}
        </div>{" "}
        {activity.transfers.length === 0 ? (
          <div className="scan-note">No transfers yet today</div>
        ) : (
          activity.transfers.slice(0, 10).map(function (tx) {
            return (
              <a
                key={tx.txHash}
                href={"https://polygonscan.com/tx/" + tx.txHash}
                target="_blank"
                rel="noreferrer"
                style={{ textDecoration: "none", color: "inherit" }}
              >
                {" "}
                <div
                  className="scan-txr"
                  style={{ filter: "none", opacity: 1 }}
                >
                  {" "}
                  <div className="ty">TX</div>{" "}
                  <div className="who">
                    {short(tx.from)} → {short(tx.to)}
                  </div>{" "}
                  <div className="amt">{fmt(tx.amount, 1)}</div>{" "}
                </div>{" "}
              </a>
            );
          })
        )}{" "}
        <div className="scan-note">
          Newest first · tap to view on Polygonscan
        </div>{" "}
      </div>{" "}
      {/* explore links */}
      <div className="scan-card card">
        <div className="scan-ctitle">
          <div className="t">Explore</div>
          <div className="tag">Links</div>
        </div>
        <div className="scan-links">
          <a
            href={
              "https://dexscreener.com/polygon/0xA15214B09a9b3E1c821B94fB97d6d3BcA8201Cd2"
            }
            target="_blank"
            rel="noreferrer"
          >
            DexScreener
          </a>
          <a
            href={
              "https://www.geckoterminal.com/polygon_pos/pools/0xA15214B09a9b3E1c821B94fB97d6d3BcA8201Cd2"
            }
            target="_blank"
            rel="noreferrer"
          >
            GeckoTerminal
          </a>
          <a
            href={"https://polygonscan.com/token/" + ADDRESSES.token}
            target="_blank"
            rel="noreferrer"
          >
            Polygonscan
          </a>
          <a
            href={
              "https://onexsmartgold.com/whitepaper.pdf"
            }
            target="_blank"
            rel="noreferrer"
          >
            Whitepaper
          </a>
        </div>
      </div>
      {/* BUDS footer */}
      <div className="scan-foot">
        OSG does not promise returns. Do your own research (DYOR).
      </div>
    </div>
  );
}
export default function App() {
  const [lang, setLang] = useState("en");
  // Light / dark theme. Dark stays the default; the choice is kept on this
  // device. The colours themselves are CSS variables set in STYLES.
  const [theme, setTheme] = useState(function () {
    try { return localStorage.getItem("osg:theme") === "light" ? "light" : "dark"; } catch (e) { return "dark"; }
  });
  useEffect(function () {
    if (theme === "light") document.documentElement.setAttribute("data-theme", "light");
    else document.documentElement.removeAttribute("data-theme");
    try { localStorage.setItem("osg:theme", theme); } catch (e) {}
    // Wallet browsers colour their top bar from this tag.
    var m = document.querySelector('meta[name="theme-color"]');
    if (m) m.setAttribute("content", theme === "light" ? "#FFFFFF" : "#0A0907");
  }, [theme]);
  function toggleTheme() { setTheme(theme === "light" ? "dark" : "light"); }
  const [noWallet, setNoWallet] = useState(false);
  const [langOpen, setLangOpen] = useState(false);
  const [chatFullscreen, setChatFullscreen] = useState(false);
  // Official-token notice: shown on every visit; closing hides it until the next visit.
  const [tab, setTab] = useState("dashboard");
  const [wallet, setWallet] = useState(null);
  const [network, setNetwork] = useState(false);
  const [toast, setToast] = useState(null);
  const [celebrateTick, setCelebrateTick] = useState(0);
  var fireCelebrate = function () {
    setCelebrateTick(Date.now());
  };
  const [connecting, setConnecting] = useState(false);
  const [data, setData] = useState(EMPTY);
  const [busy, setBusy] = useState({});
  const [refParam, setRefParam] = useState(null);
  // Last values read successfully from the chain, and the DexScreener
  // price, so a failed RPC read never shows a made-up number.
  const lastGoodRef = useRef({ osgPerPol: 0, totalStaked: "0" });
  const dexPolPerOsgRef = useRef(0);
  // 0 until a live feed answers; every USDT figure shows "—" until then.
  const [polUsd, setPolUsd] = useKept("polUsd", 0);
  const [holders, setHolders] = useKept("holders", null);
  const [chg24, setChg24] = useKept("chg24", null);
  const [liqUsd, setLiqUsd] = useKept("liqUsd", null);
  const providerRef = useRef(null);
  const t = I18N[lang] || I18N.en;
  // Header crest: the connected wallet's rank, read again on wallet or tab
  // change. No wallet, rank 0, or a failed read shows nothing.
  const [myRank, setMyRank] = useState(0);
  // The new Home (see NewHome.jsx).
  const [stakeTick, setStakeTick] = useState(0);
  const stakes = useStakes(wallet, () => getReadProvider(), stakeTick);
  const [collecting, setCollecting] = useState(false);
  const [askTick, setAskTick] = useState(0);
  // New messages, for the number on the Menu. Only after a chat sign-in.
  const [unread, setUnread] = useState(0);
  useEffect(function () {
    setUnread(0);
    if (!newHomeOn() || !wallet || tab === "messenger") return;
    var off = false;
    async function look() {
      var s = loadSession(wallet);
      if (!s || document.hidden) return;
      try {
        var h = await headsOf(s);
        if (!off) setUnread(h.filter(function (x) { var seen = 0; try { seen = Number(localStorage.getItem("osg_seen_" + s.w + "_" + x[0])) || 0; } catch (e) {} return x[1] > seen; }).length);
      } catch (e) {}
    }
    look();
    var id = setInterval(look, 90000);
    return function () { off = true; clearInterval(id); };
  }, [wallet, tab]);
  const [walletName, setWalletName] = useWalletName(wallet);
  const [welcome, setWelcome] = useState(() => welcomeStep());
  const [menuHint, setMenuHint] = useState(false);
  useEffect(() => { if (newHomeOn() && !welcome && menuNews()) setMenuHint(true); }, [welcome]);
  useEffect(() => {
    if (!wallet) { setMyRank(0); return; }
    var off = false;
    (async function () {
      try {
        var lens = new Contract(ADDRESSES.referralLens, REFERRAL_LENS_ABI, getReadProvider());
        var c = await walletCardOf(lens, wallet);
        if (!off) setMyRank(Number(c.rank) || 0);
      } catch (e) {}
    })();
    return function () { off = true; };
  }, [wallet, tab]);

  // A message stays long enough to read: about 70 ms a character for a
  // wait or error message (8 to 25 s), less for short progress notes.
  // Only the newest message's timer can close it, and a tap closes it.
  const toastTimer = useRef(null);
  const showToast = useCallback((msg) => {
    const text = String(msg == null ? "" : msg);
    const important = /^(⏳|❌|⚠️|ℹ️|Error|Not |Cancelled|Your wallet|Nothing was sent|It was sent)/.test(text);
    const ms = important ? Math.min(25000, Math.max(8000, text.length * 70)) : Math.min(8000, Math.max(3000, text.length * 45));
    if (toastTimer.current) clearTimeout(toastTimer.current);
    setToast(msg);
    toastTimer.current = setTimeout(() => {
      toastTimer.current = null;
      setToast(null);
    }, ms);
  }, []);
  const closeToast = useCallback(() => {
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = null;
    setToast(null);
  }, []);
  // Phone Back button. The app keeps one extra history entry as a guard:
  // Back on any tab goes to Home; Back on Home asks once ("Press back again
  // to exit") and a second Back within 2 s leaves the app. The wallet
  // browser's own close (x) button cannot be held by any page.
  const tabRef = useRef(tab);
  tabRef.current = tab;
  const noWalletRef = useRef(false);
  noWalletRef.current = noWallet;
  useEffect(function () {
    if (typeof window === "undefined" || !window.history || !window.history.pushState) return;
    var armedUntil = 0;
    var leaving = false;
    var guard = function () {
      try {
        window.history.pushState({ osgGuard: true }, "", window.location.href);
      } catch (e) {}
    };
    try {
      window.history.replaceState({ osgRoot: true }, "", window.location.href);
    } catch (e) {}
    guard();
    var onPop = function () {
      if (leaving) return;
      if (noWalletRef.current) {
        setNoWallet(false);
        guard();
        return;
      }
      var sheet = document.querySelector("[data-back-closes]");
      if (sheet) {
        sheet.click();
        guard();
        return;
      }
      if (tabRef.current !== "dashboard") {
        setTab("dashboard");
        try {
          window.scrollTo(0, 0);
        } catch (e) {}
        guard();
        return;
      }
      var now = Date.now();
      if (now < armedUntil) {
        leaving = true;
        window.history.back();
        return;
      }
      armedUntil = now + 2000;
      showToast("Press back again to exit");
      guard();
    };
    window.addEventListener("popstate", onPop);
    return function () {
      window.removeEventListener("popstate", onPop);
    };
  }, []);

  const setBusyKey = (k, v) => setBusy((b) => ({ ...b, [k]: v }));

  useEffect(() => {
    try {
      // The sponsor from a referral link is kept for 7 days on this phone,
      // so closing the wallet browser (to buy POL, say) does not lose it.
      // A newer link replaces it. It is only a suggestion: joining still
      // needs the member's own tap and the contract's checks.
      const p = new URLSearchParams(window.location.search).get("ref");
      if (p && isAddress(p)) {
        setRefParam(p);
        try { localStorage.setItem("osg:ref", JSON.stringify({ a: p, t: Date.now() })); } catch {}
      } else {
        try {
          var kept = JSON.parse(localStorage.getItem("osg:ref") || "null");
          if (kept && isAddress(kept.a) && Date.now() - kept.t < 7 * 86400000) setRefParam(kept.a);
          else {
            var s = sessionStorage.getItem("osgRef");
            if (s && isAddress(s)) setRefParam(s);
          }
        } catch {}
      }
    } catch {}
  }, []);
  useEffect(() => {
    document.documentElement.lang = lang === "zh" ? "zh" : lang;
  }, [lang]);
  useEffect(() => {
    var go = function () {
      fetch(
        "https://api.coingecko.com/api/v3/simple/price?ids=polygon-ecosystem-token&vs_currencies=usd",
      )
        .then(function (r) {
          return r.json();
        })
        .then(function (d) {
          var p =
            d &&
            d["polygon-ecosystem-token"] &&
            d["polygon-ecosystem-token"].usd;
          if (p > 0) setPolUsd(p);
        })
        .catch(function () {});
    };
    go();
    var id = setVisibleInterval(go, 60000);
    return function () {
      clearVisibleInterval(id);
    };
  }, []);
  useEffect(() => {
    var go = function () {
      fetch(
        "https://api.dexscreener.com/latest/dex/tokens/0xba05176748347944cc26900c821abfebebc57415",
      )
        .then(function (r) {
          return r.json();
        })
        .then(function (d) {
          var pr = d && d.pairs && d.pairs[0];
          var c = pr && pr.priceChange && pr.priceChange.h24;
          // POL price from the same OSG/WPOL pair, a second live source
          // for when CoinGecko is rate-limited.
          var qs = pr && pr.quoteToken && pr.quoteToken.symbol;
          var pu = pr ? Number(pr.priceUsd) : 0;
          var pn = pr ? Number(pr.priceNative) : 0;
          if (/POL|MATIC/i.test(qs || "") && pu > 0 && pn > 0) {
            dexPolPerOsgRef.current = pn;
            var polNow = pu / pn;
            if (polNow > 0.01 && polNow < 10) setPolUsd(polNow);
          }
          if (c !== undefined && c !== null) setChg24(Number(c));
          var lq = pr && pr.liquidity ? Number(pr.liquidity.usd) : 0;
          if (lq > 0) setLiqUsd(lq);
        })
        .catch(function () {});
    };
    go();
    var id = setVisibleInterval(go, 120000);
    return function () {
      clearVisibleInterval(id);
    };
  }, []);
  useEffect(() => {
    var go = function () {
      fetch(
        "https://api.gopluslabs.io/api/v1/token_security/137?contract_addresses=0xba05176748347944cc26900c821abfebebc57415",
      )
        .then(function (r) {
          return r.json();
        })
        .then(function (d) {
          var res =
            d &&
            d.result &&
            d.result["0xba05176748347944cc26900c821abfebebc57415"];
          var h = res && res.holder_count;
          if (h) setHolders(parseInt(h, 10));
        })
        .catch(function () {});
    };
    go();
    var id = setVisibleInterval(go, 120000);
    return function () {
      clearVisibleInterval(id);
    };
  }, []);

  const readProviderRef = useRef(null);
  const getReadProvider = () => {
    if (!readProviderRef.current) {
      var list = RPC_URLS.map(function (u, i) {
        return {
          provider: new JsonRpcProvider(u, 137, { staticNetwork: true, batchMaxCount: 3 }),
          priority: i + 1,
          weight: 1,
          stallTimeout: 900,
        };
      });
      readProviderRef.current = new FallbackProvider(list, 137, { quorum: 1 });
    }
    return readProviderRef.current;
  };
  const getProvider = () => {
    if (!window.ethereum) {
      showToast("⚠️ " + t.tInstall);
      return null;
    }
    // always fresh: a cached provider goes stale in in-app browsers
      providerRef.current = new BrowserProvider(window.ethereum);
    return providerRef.current;
  };
  const ensureReady = async () => {
    if (!wallet) {
      showToast("⚠️ " + t.tConnFirst);
      return null;
    }
    if (!network) {
      showToast("⚠️ " + t.tSwitchPoly);
      await switchNetwork();
      return null;
    }
    const p = getProvider();
    if (!p) return null;
    try { return await p.getSigner(); } catch (e) { showToast("❌ signer: " + JSON.stringify(e?.info || e?.error || { m: e?.shortMessage || String(e) }).slice(0, 160)); return null; }
  };

  const loadData = useCallback(async (account) => {
    const p = getReadProvider();
    const token = new Contract(ADDRESSES.token, TOKEN_ABI, p);
    const stk = new Contract(ADDRESSES.staking, STAKING_ABI, p);
    

    // Read each value INDEPENDENTLY so one failing call
    // (e.g. a staking read reverting for a fresh user) never
    // blanks out the others — especially the OSG balance.
    const results = await Promise.allSettled([
      account ? token.balanceOf(account) : Promise.resolve(0n), // 0 balance
      account ? stk.getUserStakingInfo(account) : Promise.resolve(null), // 1
      account ? stk.getUserReferralInfo(account) : Promise.resolve(null), //2
      account ? stk.getReferralChain(account) : Promise.resolve(null), // 3
      stk.totalStaked(), // 4
      account ? stk.pendingReward(account) : Promise.resolve(0n), // 5
      account ? stk.canClaimNow(account) : Promise.resolve(null), // 6
      stk.getPoolInfo(), // 7
      stk.getEmissionSchedule(), // 8
      account ? stk.getDirectReferrals(account) : Promise.resolve([]), // 9
      account ? p.getBalance(account) : Promise.resolve(0n), // 10 POL balance
      new Contract(
        "0xA15214B09a9b3E1c821B94fB97d6d3BcA8201Cd2",
        ["function getReserves() view returns (uint112,uint112,uint32)"],
        p,
      )
        .getReserves()
        .catch(function (e) {
          console.warn(
            "getReserves FAIL:",
            (e && (e.shortMessage || e.message)) || e,
          );
          return null;
        }),
      // token0 of a pair never changes: read it once and keep it.
      pairToken0Kept
        ? Promise.resolve(pairToken0Kept)
        : new Contract(
            "0xA15214B09a9b3E1c821B94fB97d6d3BcA8201Cd2",
            ["function token0() view returns (address)"],
            p,
          )
            .token0()
            .then(function (t0) {
              pairToken0Kept = t0;
              return t0;
            })
            .catch(function (e) {
              console.warn(
                "token0 FAIL:",
                (e && (e.shortMessage || e.message)) || e,
              );
              return null;
            }),
    ]);

    // helper: value if fulfilled, else fallback
    const val = (i, d) =>
      results[i].status === "fulfilled" ? results[i].value : d;

    // debug: log any read that failed (open DevTools console to see)
    results.forEach(function (r, i) {
      if (r.status === "rejected") {
        console.warn(
          "loadData read #" + i + " FAILED:",
          (r.reason &&
            (r.reason.shortMessage || r.reason.reason || r.reason.message)) ||
            r.reason,
        );
      }
    });

    const bal = val(0, 0n);
    const si = val(1, null);
    const ri = val(2, null);
    const chain = val(3, null);
    const totStk = val(4, 0n);
    const pend = val(5, 0n);
    const claimNow = val(6, null);
    const pool = val(7, null);
    const emis = val(8, null);
    const directs = val(9, []);
    const polBal = val(10, 0n);
    var _lpRes = val(11, null);
    var _lpT0 = val(12, null);
    var osgPerPol = 0;
    try {
      if (_lpRes && _lpT0) {
        var _r0 = Number(formatUnits(_lpRes[0], 18));
        var _r1 = Number(formatUnits(_lpRes[1], 18));
        var _osgIsToken0 =
          _lpT0.toLowerCase() === ADDRESSES.token.toLowerCase();
        var _osgRes = _osgIsToken0 ? _r0 : _r1;
        var _polRes = _osgIsToken0 ? _r1 : _r0;
        if (_osgRes > 0) osgPerPol = _polRes / _osgRes;
      }
    } catch (e) {
      osgPerPol = 0;
    }
    // A failed read must not show a made-up price or stake: keep the
    // last good value, else DexScreener's price, else 0 (shown as 0.00).
    if (osgPerPol > 0) lastGoodRef.current.osgPerPol = osgPerPol;
    else osgPerPol = lastGoodRef.current.osgPerPol || dexPolPerOsgRef.current || 0;
    var totStkShow = results[4].status === "fulfilled" ? f18(totStk) : lastGoodRef.current.totalStaked;
    if (results[4].status === "fulfilled") lastGoodRef.current.totalStaked = totStkShow;
    if (false) console.log("LP_DEBUG", {
      resNull: !_lpRes,
      t0Null: !_lpT0,
      osgPerPol: osgPerPol,
    });
    setData({
      balance: f18(bal),
      polBalance: f18(polBal),
      osgPerPol: osgPerPol,
      staked: si ? f18(si.staked) : "0",
      storageReward: si ? f18(si.rewardPoolPending) : "0",
      pending: f18(pend),
      totalStaked: totStkShow,
      activeStakers: pool ? String(pool.currentActiveStakers) : "0",
      dailyEmission: pool ? f18(pool.dailyStakingEmission) : "0",
      rewardDistributed: pool ? f18(pool.rewardDistributed) : "0",
      totalEarned: si ? f18(si.totalEarned) : "0",
      sharePercent: si ? (Number(si.sharePercent) / 100).toString() : "0",
      halving: emis ? String(emis.halvingNumber) : "0",
      directReferrals: directs ? directs : [],
      timeNextHalving: emis ? String(emis.timeToNextHalving) : "0",
      stakingInfo: si
        ? {
            unstakePending: si.unstakePending,
            canUnstakeNow: si.canUnstakeNow,
            unstakeAvailableAt: Number(si.unstakeAvailableAt),
          }
        : EMPTY.stakingInfo,
      referralInfo: ri
        ? {
            referrer: ri.referrer,
            totalReferrals: String(ri.totalReferrals),
            totalReferralEarned: f18(ri.totalReferralEarned),
            pendingReferral: f18(ri.pendingReferral),
            teamBonusEarned: f18(ri.teamBonusEarned),
            totalTeamVolume: f18(ri.totalTeamVolume),
          }
        : EMPTY.referralInfo,
      referralChain: chain
        ? [chain.l1, chain.l2, chain.l3, chain.l4, chain.l5]
        : EMPTY.referralChain,
      claim: claimNow
        ? {
            canClaim: claimNow.canClaim,
            amount: f18(claimNow.amount),
            total: f18(claimNow.total),
            reason: claimNow.reason,
          }
        : EMPTY.claim,
    });
  }, []);

  const switchNetwork = async () => {
    try {
      await window.ethereum.request({
        method: "wallet_switchEthereumChain",
        params: [{ chainId: POLYGON_CHAIN_ID }],
      });
      setNetwork(true);
    } catch (e) {
      if (e.code === 4902) {
        try {
          await window.ethereum.request({
            method: "wallet_addEthereumChain",
            params: [POLYGON_PARAMS],
          });
          setNetwork(true);
        } catch {
          showToast("❌ Network add failed");
        }
      } else {
        showToast("❌ " + t.tFailed);
      }
    }
  };

  const connect = async () => {
    if (!window.ethereum) {
      // No wallet in this browser (Chrome, Safari, a chat app): offer to open
      // this same page, referral link included, inside a wallet's browser.
      setNoWallet(true);
      return;
    }
    setConnecting(true);
    try {
      const accs = await window.ethereum.request({
        method: "eth_requestAccounts",
      });
      const cid = await window.ethereum.request({ method: "eth_chainId" });
      setWallet(accs[0]);
      const onPoly = cid === POLYGON_CHAIN_ID;
      setNetwork(onPoly);
      if (!onPoly) await switchNetwork();
      else showToast("✅ " + t.tConnected);
      await loadData(accs[0]);
    } catch {
      showToast("❌ " + t.tConnFail);
    } finally {
      setConnecting(false);
    }
  };

  useEffect(() => {
    if (!window.ethereum) return;
    const onAcc = (accs) => {
      if (accs.length) {
        setWallet(accs[0]);
        loadData(accs[0]);
      } else {
        setWallet(null);
        setData(EMPTY);
      }
    };
    const onChain = (cid) => {
      setNetwork(cid === POLYGON_CHAIN_ID);
      providerRef.current = null;
      if (wallet) loadData(wallet);
    };
    window.ethereum.on("accountsChanged", onAcc);
    window.ethereum.on("chainChanged", onChain);
    return () => {
      window.ethereum.removeListener("accountsChanged", onAcc);
      window.ethereum.removeListener("chainChanged", onChain);
    };
  }, [wallet, loadData]);

  useEffect(() => {
    if (!wallet) return;
    // Actions call loadData themselves; this is only the background refresh.
    const tm = setVisibleInterval(() => loadData(wallet), 60000);
    return () => clearVisibleInterval(tm);
  }, [wallet, loadData]);

  const actions = {
    stake: async (amount, referrer) => {
      if (!amount || Number(amount) <= 0) {
        showToast("⚠️ " + t.tEnterAmt);
        return;
      }
      const signer = await ensureReady();
      if (!signer) return;
      setBusyKey("stake", true);
      const stage = {};
      try {
        const amt = parseUnits(String(amount), 18);
        const token = new Contract(ADDRESSES.token, TOKEN_ABI, signer);
        const allowance = await token.allowance(wallet, ADDRESSES.staking);
        if (allowance < amt) {
          showToast(t.tApproving);
          await sendChecked(token, "approve", [ADDRESSES.staking, amt], stage);
        }
        const stk = new Contract(ADDRESSES.staking, STAKING_ABI, signer);
        showToast(t.tStaking);
        const ref = referrer && isAddress(referrer) ? referrer : ZERO;
        if (referrer === null) await sendChecked(stk, "addToStake", [amt], stage);
        else await sendChecked(stk, "stake", [amt, ref], stage);
        showToast("✅ " + t.tStakeOk);
        fireCelebrate();
        await loadData(wallet);
      } catch (e) {
        console.error(e);
        showToast("❌ " + (await txFailText(e, t.tStakeFail || "Stake failed", stage.fn ? stage : null, wallet)));
      } finally {
        setBusyKey("stake", false);
      }
    },
    requestUnstake: async () => {
      const signer = await ensureReady();
      if (!signer) return;
      setBusyKey("unstake", true);
      const stage = {};
      try {
        const stk = new Contract(ADDRESSES.staking, STAKING_ABI, signer);
        await sendChecked(stk, "requestUnstake", [], stage);
        showToast("⏳ " + t.tUnstakeReq);
        await loadData(wallet);
      } catch (e) {
        showToast("❌ " + (await txFailText(e, t.tFailed || "Failed", stage.fn ? stage : null, wallet)));
      } finally {
        setBusyKey("unstake", false);
      }
    },
    unstake: async () => {
      const signer = await ensureReady();
      if (!signer) return;
      setBusyKey("unstake", true);
      const stage = {};
      try {
        const stk = new Contract(ADDRESSES.staking, STAKING_ABI, signer);
        await sendChecked(stk, "unstake", [], stage);
        showToast("✅ " + t.tUnstakeOk);
        await loadData(wallet);
      } catch (e) {
        showToast("❌ " + (await txFailText(e, t.tFailed || "Failed", stage.fn ? stage : null, wallet)));
      } finally {
        setBusyKey("unstake", false);
      }
    },
    cancelUnstake: async () => {
      const signer = await ensureReady();
      if (!signer) return;
      setBusyKey("cancel", true);
      const stage = {};
      try {
        const stk = new Contract(ADDRESSES.staking, STAKING_ABI, signer);
        await sendChecked(stk, "cancelUnstake", [], stage);
        showToast("↩️ " + t.tCancelled);
        await loadData(wallet);
      } catch (e) {
        showToast("❌ " + (await txFailText(e, t.tFailed || "Failed", stage.fn ? stage : null, wallet)));
      } finally {
        setBusyKey("cancel", false);
      }
    },
    claim: async () => {
      const signer = await ensureReady();
      if (!signer) return;
      setBusyKey("claim", true);
      try {
        // Mint limits first: if storage already holds more than can mint
        // now, say until when, and spend no gas.
        const pf0 = await mintPreflight(signer, wallet);
        if (pf0.ok && pf0.owed > 0 && !pf0.fits) {
          showToast(capMsg(pf0));
          return;
        }
        // ── STEP 1: Staking.claimReward() — pushes pending into RewardStorage ──
        showToast("1/2 — " + (t.tClaimStep1 || "Moving reward to pool..."));
        const stk = new Contract(ADDRESSES.staking, STAKING_ABI, signer);
        try {
          const tx1 = await stk.claimReward({ gasLimit: (await stk.claimReward.estimateGas()) + 900000n, type: 0 });
          await tx1.wait();
        } catch (e1) {
          // "No rewards" here is OK if storage already holds a balance — keep going.
          var msg1 = (e1 && (e1.shortMessage || e1.reason || e1.message)) || "";
          var benign =
            msg1.toLowerCase().indexOf("no reward") !== -1 ||
            msg1.toLowerCase().indexOf("nothing") !== -1 ||
            msg1.toLowerCase().indexOf("cap exceeded") !== -1 ||
            msg1.toLowerCase().indexOf("reverted") !== -1;
          if (!benign) throw e1;
        }

        // ── STEP 2: RewardPool.claim() — mints up to 500 OSG from storage to wallet ──
        showToast("2/2 — " + (t.tClaimStep2 || "Minting OSG to wallet..."));
        const pf = await mintPreflight(signer, wallet);
        if (pf.ok && pf.mintable <= 0) {
          showToast(capMsg(pf));
          await loadData(wallet);
          setBusyKey("claim", false);
          return;
        }
        const pool = new Contract(ADDRESSES.pool, POOL_ABI, signer);
        const tx2 = await pool.claim({ gasLimit: (await pool.claim.estimateGas()) + 900000n, type: 0 });
        await tx2.wait();

        showToast("💰 " + t.tClaimed);
        fireCelebrate();
        await loadData(wallet);
      } catch (e) {
        var m = (e && (e.shortMessage || e.reason || e.message)) || "";
        var mm = String((e && (e.reason || e.shortMessage || e.message)) || "");
        showToast(
          /mint failed|reward restored|hard cap|no reward/i.test(mm) || isRpcTrouble(e)
            ? await mintFailText(signer, wallet, e)
            : "❌ " + txErr(e, "Claim failed"),
        );
        await loadData(wallet);
      } finally {
        setBusyKey("claim", false);
      }
    },
  };

  const navItems = [
    ["dashboard", Ico.home, t.dashboard],
    ["mining", Ico.pick, "Miner"],
    ["earn", Ico.mining, "Stake"],
    
    ["referral", Ico.ref, t.referral],
    ["messenger", Ico.chat, t.messenger],
    ["osgscan", Ico.scan, "Scan"],
  ];

  return (
    <>
      <style>{STYLES}</style>
      {newHomeOn() && <style>{NEW_HOME_CSS}</style>}
      {welcome ? (
        <Welcome
          wallet={wallet} getReadProvider={() => getReadProvider()}
          step={welcome} onDone={function () { setWelcome(0); }}
        />
      ) : null}
      <div className="osg-app">
        {/* TOP BAR */}
        {!chatFullscreen && (
          <header className="topbar">
            <div className="brand">
              <img className="logo-img" src={LOGO} alt="OSG" />
              <div
                className="name"
                style={{
                  fontFamily: "'Bricolage Grotesque',sans-serif",
                  fontWeight: 800,
                  fontSize: 19,
                  letterSpacing: "3.5px",
                  background:
                    "linear-gradient(110deg," +
                    C.gold3 +
                    " 20%," +
                    C.gold1 +
                    " 40%,var(--k-fff7e0, #fff7e0) 50%," +
                    C.gold1 +
                    " 60%," +
                    C.gold3 +
                    " 80%)",
                  backgroundSize: "220% 100%",
                  WebkitBackgroundClip: "text",
                  backgroundClip: "text",
                  color: "transparent",
                  animation: "shine 3.2s linear infinite",
                  filter: "drop-shadow(0 0 10px var(--k-rgba_233_185_73_35, rgba(233,185,73,.35)))",
                }}
              >
                OSG
              </div>
              <div
                style={{
                  fontFamily: "'JetBrains Mono',monospace",
                  fontSize: 6.5,
                  letterSpacing: "2.5px",
                  textTransform: "uppercase",
                  color: C.green,
                  fontWeight: 600,
                  marginTop: 1,
                  whiteSpace: "nowrap",
                }}
              >
                OneX Smart Gold
              </div>
            </div>
            <div className="top-right">
              {myRank > 0 && (
                <button
                  onClick={() => setTab("referral")}
                  aria-label={"Rank " + Math.min(5, myRank) + " " + RANK_META[Math.min(5, myRank) - 1].nm}
                  className="rk-chip"
                  style={{
                    display: "flex", alignItems: "center", gap: 7, height: 42,
                    padding: "0 11px 0 4px", borderRadius: 13, cursor: "pointer",
                    border: "1px solid var(--k-rgba_233_185_73_25, rgba(233,185,73,.25))", background: "var(--k-121118, #121118)",
                    fontFamily: "inherit",
                  }}
                >
                  <RankBadge rank={Math.min(5, myRank)} size={36} lit={true} />
                  <span className="rk-txt" style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", lineHeight: 1.15 }}>
                    <span style={{ fontFamily: "'JetBrains Mono',monospace", fontSize: 11, letterSpacing: ".14em", color: C.txt2 }}>
                      {"RANK " + Math.min(5, myRank)}
                    </span>
                    <span style={{ fontFamily: "'Bricolage Grotesque',sans-serif", fontSize: 14, fontWeight: 800, color: C.gold1 }}>
                      {RANK_META[Math.min(5, myRank) - 1].nm}
                    </span>
                  </span>
                </button>
              )}
              <button
                className="theme-btn"
                onClick={toggleTheme}
                aria-label={theme === "light" ? "Switch to dark theme" : "Switch to light theme"}
                title={theme === "light" ? "Dark theme" : "Light theme"}
              >
                {theme === "light" ? "☾" : "☀"}
              </button>
              {wallet ? (
                <div
                  className="wallet-pill"
                  style={{
                    flexDirection: "column",
                    alignItems: "flex-end",
                    gap: 1,
                    padding: "6px 14px",
                  }}
                >
                  <span
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 5,
                      fontSize: 11,
                      fontWeight: 700,
                      color: C.green,
                    }}
                  >
                    <span
                      className="dot"
                      style={{
                        background: network ? C.green : C.red,
                        boxShadow: network ? "0 0 8px " + C.green : "none",
                      }}
                    />
                    <span className="conn-w">{walletName || "Connected"}</span>
                  </span>
                  <span className="addr" style={{ color: C.txt2 }}>
                    {short(wallet)}
                  </span>
                </div>
              ) : (
                <button
                  className="btn-gold"
                  onClick={connect}
                  disabled={connecting}
                  style={{
                    width: "auto",
                    height: 42,
                    padding: "0 20px",
                    fontSize: 13.5,
                    borderRadius: 12,
                    background:
                      "linear-gradient(135deg,#FCE9B0 0%,#F7D27A 30%,#E9B949 65%,#C4912E 100%)",
                    boxShadow:
                      "0 8px 24px -6px var(--k-rgba_233_185_73_6, rgba(233,185,73,.6)), inset 0 1px 0 var(--k-rgba_255_255_255_45, rgba(255,255,255,.45))",
                  }}
                >
                  {connecting ? <span className="spin" /> : t.connectWallet}
                </button>
              )}
            </div>
          </header>
        )}
        {/* NO WALLET: open this page inside a wallet app */}
        {noWallet && (function () {
          var here = window.location.host + window.location.pathname + window.location.search;
          var mm = "https://link.metamask.io/dapp/" + here;
          // coin_id 966 = Polygon (SLIP-44)
          var tw = "https://link.trustwallet.com/open_url?coin_id=966&url=" + encodeURIComponent("https://" + here);
          var btn = { display: "block", textAlign: "center", textDecoration: "none", padding: "14px 16px", borderRadius: 14, fontWeight: 800, fontSize: 15, marginTop: 10 };
          return (
            <div role="dialog" aria-modal="true" aria-label="Open in a wallet" onClick={() => setNoWallet(false)}
              style={{ position: "fixed", inset: 0, zIndex: 99999, background: "rgba(0,0,0,.55)", display: "flex", alignItems: "flex-end", justifyContent: "center" }}>
              <div onClick={(e) => e.stopPropagation()}
                style={{ width: "100%", maxWidth: 460, background: C.card, color: C.txt, borderRadius: "22px 22px 0 0", border: "1px solid " + C.line2, padding: "20px 18px calc(20px + env(safe-area-inset-bottom))" }}>
                <div style={{ fontSize: 18, fontWeight: 800 }}>No wallet found in this browser</div>
                <div style={{ fontSize: 13.5, color: C.txt2, marginTop: 6, lineHeight: 1.5 }}>
                  OSG works inside a wallet app. Open this page in your wallet and connect there.
                </div>
                <a href={mm} style={Object.assign({}, btn, { background: "#F6851B", color: "#fff" })}>Open in MetaMask</a>
                <a href={tw} style={Object.assign({}, btn, { background: "#0500FF", color: "#fff" })}>Open in Trust Wallet</a>
                <div style={{ fontSize: 12, color: C.txt3, marginTop: 12, lineHeight: 1.5 }}>
                  No wallet app yet? These buttons take you to the official download page. Never type your recovery phrase into any website.
                </div>
                <button onClick={() => setNoWallet(false)}
                  style={{ width: "100%", marginTop: 12, padding: "12px", borderRadius: 14, border: "1px solid " + C.line2, background: "transparent", color: C.txt2, fontWeight: 700, fontSize: 14, cursor: "pointer", fontFamily: "inherit" }}>
                  Close
                </button>
              </div>
            </div>
          );
        })()}
        {/* SCREEN */}
        <main className="screen" onClick={() => setLangOpen(false)}>
          <TabGuard tabKey={tab} onHome={() => setTab("dashboard")}>
          
         {(tab === "makelp" || tab === "lpout" || tab === "lpstake") && (
            <LpPage
              key={tab + (wallet || "none")}
              view={tab}
              C={C} wallet={wallet} polUsd={polUsd} getReadProvider={getReadProvider} errText={txErr}
              onBack={() => setTab("dashboard")}
              onOpen={(v) => setTab(v)}
              onMiner={() => setTab("mining")}
            />
          )}
         {/* P2P has no page any more. A wallet that still has an open order sees it here and can take its coins back. */}
         {tab === "dashboard" && wallet && (
           <YourOrders
             wallet={wallet} ensureReady={ensureReady} showToast={showToast} polUsd={polUsd}
             poolRate={data && data.osgPerPol ? Number(data.osgPerPol) : 0}
           />
         )}
         {tab === "dashboard" && (
    <Dashboard
    refParam={refParam}
    stakes={stakes}
    welcome={welcome}
    walletName={walletName}
    setWalletName={setWalletName}
    collecting={collecting}
    onCollect={function () {
      var due = (stakes && stakes.due) || { lp365: 0, tiers: 0, term: 0 };
      return collectLpRewards({
        wallet: wallet, ensureReady: ensureReady, showToast: showToast, onBusy: setCollecting,
        pending365: due.lp365, pendingTiers: due.tiers, pendingTerm: due.term,
        reload: async function () { setStakeTick(function (n) { return n + 1; }); await loadData(wallet); },
      });
    }}
    data={data}
    wallet={wallet}
    polUsd={polUsd}
    holders={holders}
    chg24={chg24}
    liqUsd={liqUsd}
    onConnect={connect}
    t={t}
    network={network}
    getProvider={getProvider}
    getReadProvider={getReadProvider}
    ensureReady={ensureReady}
    showToast={showToast}
    setTab={setTab}
  />
)}
{tab === "mining" && (
  <Mining
    polUsd={polUsd}
    getReadProvider={getReadProvider}
    onConnect={connect}
    wallet={wallet}
    ensureReady={ensureReady}
    showToast={showToast}
    setTab={setTab}
  />
)}
        {tab === "earn" && (
            <Earn wallet={wallet} ensureReady={ensureReady} showToast={showToast} />
          )}  
          
          {tab === "staking" && (
            <Staking
              goTo={setTab}
              wallet={wallet}
              data={data}
              refParam={refParam}
              actions={actions}
              busy={busy}
              t={t}
              getReadProvider={getReadProvider}
              ensureReady={ensureReady}
              showToast={showToast}
            />
          )}
          {tab === "referral" && (
            <Referral
              wallet={wallet}
              data={data}
              showToast={showToast}
              getProvider={getProvider}
              getReadProvider={getReadProvider}
              ensureReady={ensureReady}
              onConnect={connect}
              t={t}
            />
          )}
          {tab === "messenger" && (
            <Messenger
              wallet={wallet}
              network={network}
              getProvider={getProvider}
              ensureReady={ensureReady}
              showToast={showToast}
              t={t}
              onScreenChange={setChatFullscreen}
              onConnect={connect}
            />
          )}
          {tab === "osgscan" && <SafetyCheck wallet={wallet} ensureReady={ensureReady} showToast={showToast} />}
          {tab === "osgscan" && (
            <OSGScan
              wallet={wallet}
              data={data}
              holders={holders}
              polUsd={polUsd}
              chg24={chg24}
              t={t}
            />
          )}
          {!wallet && (
            <div
              style={{
                textAlign: "center",
                marginTop: 20,
                fontSize: 13,
                color: C.txt3,
              }}
            >
              👆 {t.connectSee}
            </div>
          )}
          </TabGuard>
        </main>
        {/* BOTTOM NAV */}
        {!chatFullscreen && newHomeOn() && (
          <RoundMenu
            items={navItems.concat([["ask", <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4.500l1.700 5.300 5.300 1.700-5.300 1.700L12 18.500l-1.700-5.300L5 11.500l5.300-1.700z" /></svg>, "Ask"]])}
            unread={unread} tab={tab} hint={menuHint} onTab={function (id) { if (id === "ask") setAskTick(function (n) { return n + 1; }); else setTab(id); }}
          />
        )}
        {!chatFullscreen && !newHomeOn() && (
          <nav className="nav">
            {navItems.map(([id, icon, label, isNew]) => (
              <button
                key={id}
                className={tab === id ? "on" : ""}
                style={{ position: "relative" }}
                onClick={() => setTab(id)}
              >
                {icon}
                <span>{label}</span>
                {isNew && (
                  <span
                    style={{
                      position: "absolute",
                      top: -2,
                      right: -1,
                      fontSize: 7,
                      letterSpacing: ".07em",
                      fontWeight: 700,
                      color: C.green,
                      background: "rgba(70,208,138,.13)",
                      border: "1px solid rgba(70,208,138,.45)",
                      padding: "1px 4px",
                      borderRadius: 999,
                      lineHeight: 1.4,
                      pointerEvents: "none",
                    }}
                  >
                    NEW
                  </span>
                )}
              </button>
            ))}
          </nav>
        )}{" "}
        {/* Hidden, not removed, on the LP screens and in Chat: the button covered their figures and buttons. */}
        <div style={{ display: newHomeOn() ? "contents" : tab === "messenger" || tab === "makelp" || tab === "lpout" || tab === "lpstake" ? "none" : "contents" }}>
          <AIAssistant
            askTick={askTick}
            wallet={wallet}
            staked={data.staked}
            getReadProvider={getReadProvider}
            liveData={data}
            holders={holders}
            polUsd={polUsd}
          />
        </div>
      </div>
      {toast && (
        <div className={"toast" + (chatFullscreen && newHomeOn() ? " up" : "")} role="status" aria-live="polite" onClick={closeToast} title="Tap to close">
          {toast}
          <span className="toast-x" aria-hidden="true">
            ×
          </span>
        </div>
      )}{" "}
      <FireworksCanvas trigger={celebrateTick} />
    </>
  );
}
function LegacyMining({ wallet, ensureReady, showToast }) {
  const [rows, setRows] = useState([]);
  const [lifted, setLifted] = useState(false);
  const [busy, setBusy] = useState({});

  // Mining's own fmtDate is scoped inside that component, so keep a copy here.
  const fmtDay = (t) =>
    t ? new Date(t * 1000).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }) : "—";

  const legacyProviderRef = useRef(null);
  if (!legacyProviderRef.current) {
    legacyProviderRef.current = new FallbackProvider(
      RPC_URLS.map((u, i) => ({
        provider: new JsonRpcProvider(u, 137, { staticNetwork: true, batchMaxCount: 3 }),
        priority: i + 1,
        weight: 1,
        stallTimeout: 900,
      })),
      137,
      { quorum: 1 },
    );
  }

  const loadLegacy = useCallback(async () => {
    if (!wallet) {
      setRows([]);
      return;
    }
    try {
      const p = legacyProviderRef.current;
      const old = new Contract(ADDRESSES.lpMiningLegacy, LP_MINING_ABI, p);

      const [count, isLifted] = await Promise.all([
        old.positionCount(wallet),
        old.termLifted(),
      ]);
      setLifted(Boolean(isLifted));

      const list = [];
      const n = Number(count);
      for (let i = 0; i < n; i++) {
        const [pos, pend, lockLeft] = await Promise.all([
          old.positions(wallet, i),
          old.pendingReward(wallet, i).catch(function () { return 0n; }),
          old.lockRemaining(wallet, i).catch(function () { return 0n; }),
        ]);
        if (pos.closed) continue;
        const secsLeft = Number(lockLeft);
        list.push({
          id: i,
          lp: f18(pos.lpAmount),
          pending: f18(pend),
          startTime: Number(pos.startTime),
          daysLeft: Math.ceil(secsLeft / 86400),
          unlocked: secsLeft === 0 || Boolean(isLifted),
        });
      }
      setRows(list);
    } catch (e) {
      setRows([]);
    }
  }, [wallet]);

  useEffect(function () {
    loadLegacy();
    const t = setVisibleInterval(loadLegacy, 120000);
    return function () { clearVisibleInterval(t); };
  }, [loadLegacy]);

  async function doLegacyClaim(posId) {
    setBusy(function (b) { return { ...b, ["c" + posId]: true }; });
    try {
      const signer = await ensureReady();
      if (!signer) return;
      const old = new Contract(ADDRESSES.lpMiningLegacy, LP_MINING_ABI, signer);
      await old.claim.staticCall(posId);
      showToast("Claiming from the older pool…");
      const tx = await old.claim(posId);
      await tx.wait();
      showToast("Claimed. Collect it on the Rewards page.");
      await loadLegacy();
    } catch (e) {
      showToast("❌ " + txErr(e, "Claim failed"));
    } finally {
      setBusy(function (b) { return { ...b, ["c" + posId]: false }; });
    }
  }

  async function doLegacyWithdraw(posId) {
    setBusy(function (b) { return { ...b, ["w" + posId]: true }; });
    try {
      const signer = await ensureReady();
      if (!signer) return;
      const old = new Contract(ADDRESSES.lpMiningLegacy, LP_MINING_ABI, signer);
      await old.withdraw.staticCall(posId);
      showToast("Withdrawing your LP…");
      const tx = await old.withdraw(posId);
      await tx.wait();
      showToast("LP is back in your wallet. Stake it below.");
      await loadLegacy();
    } catch (e) {
      showToast("❌ " + txErr(e, "Withdraw failed"));
    } finally {
      setBusy(function (b) { return { ...b, ["w" + posId]: false }; });
    }
  }

  if (!wallet || rows.length === 0) return null;

  return (
    <div
      className="card"
      style={{
        border: "1px solid var(--k-rgba_242_103_92_28, rgba(242,103,92,.28))",
        padding: 16,
        marginBottom: 16,
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 9 }}>
        <span
          style={{
            fontSize: 11, fontWeight: 700, letterSpacing: ".7px",
            textTransform: "uppercase", color: C.red,
            border: "1px solid var(--k-rgba_242_103_92_4, rgba(242,103,92,.4))",
            borderRadius: 999, padding: "3px 9px",
          }}
        >
          Legacy
        </span>
        <span style={{ fontSize: 16, fontWeight: 700, color: C.txt }}>
          Your older positions
        </span>
      </div>

      <div style={{ fontSize: 12.5, color: C.txt2, lineHeight: 1.6, margin: "8px 0 4px" }}>
        {lifted
          ? "These are in the older mining pool. Withdrawal is now open — claim, withdraw, and re-stake the same LP below."
          : "These are in the older mining pool. Deposits there are closed. You can claim what you have earned now; withdrawal opens shortly."}
      </div>

      <div
        style={{
          margin: "14px 0 4px", padding: "12px 14px",
          background: C.card, border: "1px solid " + C.line, borderRadius: 14,
        }}
      >
        <div
          style={{
            fontSize: 11, fontWeight: 700, letterSpacing: ".6px",
            color: C.txt3, textTransform: "uppercase", marginBottom: 9,
          }}
        >
          How to move
        </div>
        {[
          "Claim your earned OSG here first",
          "Withdraw LP — the LP returns to your wallet",
          "Stake the same LP in the current pool below",
        ].map(function (line, i) {
          return (
            <div
              key={i}
              style={{
                display: "flex", gap: 10, fontSize: 13, color: C.txt2,
                lineHeight: 1.55, marginBottom: i === 2 ? 0 : 7,
              }}
            >
              <span
                style={{
                  flex: "0 0 19px", height: 19, borderRadius: "50%",
                  background: C.card2, border: "1px solid " + C.line2,
                  color: C.txt3, fontSize: 11, fontWeight: 700,
                  display: "flex", alignItems: "center",
                  justifyContent: "center", marginTop: 1,
                }}
              >
                {i + 1}
              </span>
              <span>{line}</span>
            </div>
          );
        })}
      </div>

      {rows.map(function (p) {
        return (
          <div
            key={p.id}
            style={{
              background: C.card, border: "1px solid " + C.line,
              borderRadius: 16, padding: 14, marginTop: 12,
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
              <span style={{ fontFamily: "'JetBrains Mono',monospace", fontSize: 15, fontWeight: 600, color: C.txt }}>
                {Number(p.lp).toFixed(4)} LP
              </span>
              <span style={{ fontSize: 11.5, color: p.unlocked ? C.green : C.txt3 }}>
                {p.unlocked ? "Unlocked" : p.daysLeft === 1 ? "1 day left" : p.daysLeft + " days left"}
              </span>
            </div>

            <div style={{ fontFamily: "'JetBrains Mono',monospace", fontSize: 12.5, color: C.txt2, marginTop: 5 }}>
              {Number(p.pending).toFixed(4)} OSG earned
            </div>

            <div style={{ fontSize: 11, color: C.txt3, marginTop: 8 }}>
              Opened {fmtDay(p.startTime)}
            </div>

            <div style={{ display: "flex", gap: 9, marginTop: 12 }}>
              <button
                className="btn-ghost"
                style={{ flex: 1, color: C.green, borderColor: "var(--k-rgba_70_208_138_4, rgba(70,208,138,.4))" }}
                disabled={busy["c" + p.id] || Number(p.pending) <= 0}
                onClick={function () { doLegacyClaim(p.id); }}
              >
                {busy["c" + p.id] ? <span className="spin" /> : "Claim"}
              </button>
              <button
                className="btn-ghost"
                style={{ flex: 1 }}
                disabled={busy["w" + p.id] || !p.unlocked}
                onClick={function () { doLegacyWithdraw(p.id); }}
              >
                {busy["w" + p.id] ? <span className="spin" /> : "Withdraw LP"}
              </button>
            </div>

            {!p.unlocked && (
              <div style={{ fontSize: 11.5, color: C.txt3, marginTop: 9, lineHeight: 1.5 }}>
                Withdraw opens when the term is lifted. Claim still works now.
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

/* ============================================================
 * YourOrders — open P2P orders across BOTH pairs, with cancel.
 *
 * Lives at the end of the file, like LegacyMining. Function
 * declarations hoist, so P2PPanel can render it.
 *
 * Why it exists: myOrders inside P2PPanel is built only from the
 * currently selected pair, so an order on the other pair is
 * invisible and its escrow looks lost. No expiry was shown
 * anywhere either. Both cost a real user 100 OSG for 6 days.
 *
 * Reads its own FallbackProvider, cached in a useRef, exactly as
 * LegacyMining does. Returns null when the wallet has nothing
 * open, so it is invisible to everyone else.
 * ============================================================ */
function YourOrders({ wallet, ensureReady, showToast, poolRate, polUsd }) {
  const [rows, setRows] = useState([]);
  const [busy, setBusy] = useState({});
  const [tick, setTick] = useState(0);

  const ordProviderRef = useRef(null);
  if (!ordProviderRef.current) {
    ordProviderRef.current = new FallbackProvider(
      RPC_URLS.map((u, i) => ({
        provider: new JsonRpcProvider(u, 137, { staticNetwork: true, batchMaxCount: 3 }),
        priority: i + 1,
        weight: 1,
        stallTimeout: 900,
      })),
      137,
      { quorum: 1 },
    );
  }

  const osgUsd = poolRate > 0 && polUsd > 0 ? poolRate * polUsd : 0;

  const loadOrders = useCallback(async () => {
    if (!wallet) {
      setRows([]);
      return;
    }
    try {
      const p = ordProviderRef.current;
      const c = new Contract(ADDRESSES.p2pExchange, P2P_ABI, p);
      const me = String(wallet).toLowerCase();

      // One small read for everyone; the book is read only for a wallet with an open order.
      if (Number(await c.openOrderCount(wallet)) === 0) {
        setRows([]);
        return;
      }

      const found = [];
      for (const pairId of [1, 2]) {
        const pair = await c.pairs(pairId);

        const quoteDec = Number(pair.quoteDec);
        const quoteUnit = Math.pow(10, quoteDec);
        const quoteSym = String(pair.quote) === ZERO ? "POL" : "USDT";

        for (const isBuy of [true, false]) {
          const raw = { ids: [], prices: [], amounts: [], expiries: [], makers: [] };
          for (let at = 0; ; at += 100) {
            const part = await c.bookSlice(pairId, isBuy, at, 100);
            for (const k of Object.keys(raw)) raw[k].push(...part[k]);
            if (part.ids.length < 100) break;
          }
          for (let i = 0; i < raw.ids.length; i++) {
            if (String(raw.makers[i]).toLowerCase() !== me) continue;
            const osg = f18(raw.amounts[i]);
            if (osg <= 0) continue;
            const price = Number(raw.prices[i]) / quoteUnit;
            found.push({
              id: Number(raw.ids[i]),
              pairId,
              pairName: quoteSym === "POL" ? "OSG / POL" : "OSG / USDT",
              quoteSym,
              isBuy,
              osg,
              price,
              cost: osg * price,
              expiry: Number(raw.expiries[i]),
            });
          }
        }
      }

      found.sort((a, b) => a.expiry - b.expiry);
      setRows(found);
    } catch (e) {
      // A failed read says nothing about the orders: keep what is on screen and try again.
      console.warn("P2P orders could not be read", e);
    }
  }, [wallet]);

  useEffect(function () {
    setRows([]);
    loadOrders();
    const t = setVisibleInterval(loadOrders, 120000);
    return function () { clearVisibleInterval(t); };
  }, [loadOrders]);

  /* countdown ticks on its own so the timer never looks frozen */
  useEffect(function () {
    const t = setInterval(function () { setTick(function (n) { return n + 1; }); }, 30000);
    return function () { clearInterval(t); };
  }, []);

  async function doCancel(o) {
    const key = "x" + o.id;
    setBusy(function (b) { return { ...b, [key]: true }; });
    try {
      const signer = await ensureReady();
      if (!signer) return;
      const c = new Contract(ADDRESSES.p2pExchange, P2P_ABI, signer);
      const expired = o.expiry <= Math.floor(Date.now() / 1000);
      showToast("Cancelling order #" + o.id + "…");
      const tx = expired ? await c.cancelExpired(o.id) : await c.cancelOrder(o.id);
      await tx.wait();
      showToast("Cancelled — " + (o.isBuy ? o.quoteSym : "OSG") + " is back in your wallet");
      loadOrders();
    } catch (e) {
      showToast((e && (e.shortMessage || e.message)) || "Cancel failed");
    } finally {
      setBusy(function (b) { return { ...b, [key]: false }; });
    }
  }

  if (!wallet || rows.length === 0) return null;

  const nowS = Math.floor(Date.now() / 1000);
  const usd = (n) => "$" + n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const num = (n, d) => n.toLocaleString(undefined, { minimumFractionDigits: d, maximumFractionDigits: d });

  function timeLeft(secs) {
    if (secs <= 0) return null;
    const d = Math.floor(secs / 86400);
    const h = Math.floor((secs % 86400) / 3600);
    const m = Math.floor((secs % 3600) / 60);
    if (d) return d + "d " + h + "h";
    if (h) return h + "h " + m + "m";
    return m + "m";
  }

  const quoteUsd = (sym, amt) => (sym === "POL" ? amt * (polUsd || 0) : amt);

  let totalLocked = 0;
  rows.forEach(function (o) {
    totalLocked += o.isBuy ? quoteUsd(o.quoteSym, o.cost) : o.osg * osgUsd;
  });
  // A POL-priced order needs the live POL price; without it the USD total
  // would be partial, so it shows "$ —" instead.
  const totalNeedsPol = !(polUsd > 0) && rows.some(function (o) { return !o.isBuy || o.quoteSym === "POL"; });

  return (
    <div
      style={{
        background: C.bg2,
        border: "1px solid " + C.line,
        borderRadius: 16,
        padding: "14px 13px 15px",
        margin: "14px 0",
      }}
    >
      <div
        style={{
          fontSize: 11, fontWeight: 700, letterSpacing: ".7px",
          color: C.txt3, textTransform: "uppercase", marginBottom: 11,
        }}
      >
        Your P2P orders
      </div>
      <div style={{ fontSize: 13, color: C.txt2, lineHeight: 1.45, margin: "-4px 0 11px" }}>
        P2P trading has closed. Cancel an open order to get its coins back in your wallet.
      </div>

      {rows.map(function (o) {
        const secs = o.expiry - nowS;
        const rem = timeLeft(secs);
        const gone = rem === null;
        const key = "x" + o.id;

        return (
          <div
            key={o.pairId + "-" + o.id}
            style={{
              background: C.card,
              border: "1px solid " + C.line,
              borderLeft: "3px solid " + (gone ? C.red : C.green),
              borderRadius: 12,
              padding: "11px 12px 12px",
              marginBottom: 9,
            }}
          >
            <div
              style={{
                display: "flex", justifyContent: "space-between",
                alignItems: "baseline", marginBottom: 7,
              }}
            >
              <span
                className={"chip " + (gone ? "bad" : "good")}
                style={{ fontSize: 11, letterSpacing: "1.2px" }}
              >
                {gone ? "EXPIRED" : "OPEN"}
              </span>
              <span style={{ fontSize: 11, color: C.txt3, letterSpacing: ".5px" }}>
                {o.pairName}
              </span>
            </div>

            <div style={{ fontSize: 14.5, color: C.txt, lineHeight: 1.45 }}>
              <span style={{ color: o.isBuy ? C.green : C.red, fontWeight: 600 }}>
                {o.isBuy ? "Buy" : "Sell"}
              </span>{" "}
              <b>{num(o.osg, 2)} OSG</b>
              <span style={{ color: osgUsd > 0 ? C.blue : C.txt3, fontSize: 12 }}>
                {"  " + (osgUsd > 0 ? usd(o.osg * osgUsd) : "$ —")}
              </span>
            </div>

            <div style={{ fontSize: 12, color: C.txt2, marginTop: 4 }}>
              {o.isBuy ? "Locked " : "@ "}
              <span style={{ color: C.blue }}>
                {num(o.isBuy ? o.cost : o.price, o.isBuy ? 2 : 4) + " " + o.quoteSym}
              </span>
              <span style={{ color: o.quoteSym === "POL" && !(polUsd > 0) ? C.txt3 : C.blue }}>
                {"  " + (o.quoteSym === "POL" && !(polUsd > 0) ? "$ —" : usd(quoteUsd(o.quoteSym, o.cost)))}
              </span>
            </div>

            <div
              style={{
                fontSize: 11, marginTop: 8,
                color: gone ? C.red : secs < 21600 ? C.gold2 : C.txt3,
              }}
            >
              {gone
                ? "Expired " + timeLeft(nowS - o.expiry) + " ago"
                : "Expires in " + rem}
            </div>

            <button
              onClick={function () { doCancel(o); }}
              disabled={Boolean(busy[key])}
              style={{
                display: "block", width: "100%", marginTop: 10,
                padding: "9px 0", background: "transparent",
                border: "1px solid " + (gone ? C.red : C.gold3),
                color: gone ? C.red : C.gold2,
                borderRadius: 9, fontSize: 12.5, fontWeight: 600,
                letterSpacing: ".3px",
                cursor: busy[key] ? "default" : "pointer",
                opacity: busy[key] ? 0.55 : 1,
              }}
            >
              {busy[key] ? "Cancelling…" : "Cancel"}
            </button>
          </div>
        );
      })}

      {(totalLocked > 0 || totalNeedsPol) && (
        <div
          style={{
            display: "flex", justifyContent: "space-between",
            fontSize: 12, color: C.txt2,
            borderTop: "1px solid " + C.line,
            marginTop: 11, paddingTop: 10,
          }}
        >
          <span>Total locked</span>
          <span style={{ color: totalNeedsPol ? C.txt2 : C.blue, fontWeight: 600 }}>{totalNeedsPol ? "$ —" : usd(totalLocked)}</span>
        </div>
      )}
    </div>
  );
}

