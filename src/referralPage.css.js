// Styles of the Referral page. Colours come from the app's own variables;
// the card materials (bronze ... platinum, night) have a light version too.
export const REFERRAL_CSS = `
.rfp{--rp-ink:#EFEAFF;--rp-a:#120b33;--rp-b:#3b2a86;--rp-c:#1a1147;--rp-on:#FFD466;--rp-glass:rgba(255,255,255,.14);--rp-off:rgba(255,255,255,.2);--rp-sh:0 18px 40px -16px rgba(0,0,0,.75);--rp-onp:#140c2b;color:var(--txt);font-family:'Hanken Grotesk',sans-serif}
.rfp .m0{--rp-ink:#E4E5EE;--rp-a:#14151d;--rp-b:#3b3d4e;--rp-c:#20212c;--rp-on:#C9CFD8}
.rfp .m1{--rp-ink:#FFE9D2;--rp-a:#2a1407;--rp-b:#8a5122;--rp-c:#4a270f;--rp-on:#FFC58A}
.rfp .m2{--rp-ink:#F2F6FC;--rp-a:#151b26;--rp-b:#5b6a80;--rp-c:#2a3444;--rp-on:#DDE6F2}
.rfp .m3{--rp-ink:#FFF4D2;--rp-a:#261b04;--rp-b:#8a6715;--rp-c:#4b3809;--rp-on:#FFDD7A}
.rfp .m4{--rp-ink:#E8F6FF;--rp-a:#05172b;--rp-b:#1b66ab;--rp-c:#0c2f55;--rp-on:#9BDCFF}
.rfp .m5{--rp-ink:#F6EAFF;--rp-a:#160724;--rp-b:#7A46B8;--rp-c:#2f1547;--rp-on:#E6BCFF}
:root[data-theme="light"] .rfp{--rp-ink:#26145F;--rp-a:#D9D0FB;--rp-b:#F6F3FF;--rp-c:#C6B9F6;--rp-on:#A66A05;--rp-glass:rgba(255,255,255,.62);--rp-off:rgba(40,30,70,.16);--rp-sh:0 16px 34px -18px rgba(40,50,110,.4);--rp-onp:#fff}
:root[data-theme="light"] .rfp .m0{--rp-ink:#2b2f3d;--rp-a:#D5D9E4;--rp-b:#F7F8FB;--rp-c:#C6CBD9;--rp-on:#5b6377}
:root[data-theme="light"] .rfp .m1{--rp-ink:#4A2408;--rp-a:#F3D9BE;--rp-b:#FFF4E8;--rp-c:#E6BE98;--rp-on:#B5601B}
:root[data-theme="light"] .rfp .m2{--rp-ink:#1f2a3a;--rp-a:#DCE3EC;--rp-b:#FFFFFF;--rp-c:#BECAD9;--rp-on:#51647d}
:root[data-theme="light"] .rfp .m3{--rp-ink:#463203;--rp-a:#F6E3AE;--rp-b:#FFFAEA;--rp-c:#E8CB7C;--rp-on:#946800}
:root[data-theme="light"] .rfp .m4{--rp-ink:#08355f;--rp-a:#C9E6FB;--rp-b:#F5FBFF;--rp-c:#A5D2F3;--rp-on:#0f68ad}
:root[data-theme="light"] .rfp .m5{--rp-ink:#3a1163;--rp-a:#E3CBFA;--rp-b:#FBF5FF;--rp-c:#CBA6F0;--rp-on:#7d36bd}
.rfp *,.rfp *:before,.rfp *:after{box-sizing:border-box}
.rfp button{font-family:inherit;cursor:pointer}.rfp button:disabled{opacity:.5;cursor:not-allowed}
.rfp button:focus-visible,.rfp input:focus-visible,.rfp a:focus-visible{outline:2px solid var(--blue);outline-offset:2px}
.rp-hd{display:flex;justify-content:space-between;align-items:center;margin:12px 0 14px}.rp-hd h1{font-family:'Bricolage Grotesque';font-size:27px;font-weight:800;letter-spacing:-.6px;margin:0}
.rp-inv{min-height:44px;padding:0 20px;border:0;border-radius:99px;background:var(--grad);color:#1A1407;font-weight:700;font-size:14px}
.rp-hero{position:relative;overflow:hidden;border-radius:24px;padding:18px 16px 14px;margin-bottom:12px;color:var(--rp-ink);background:radial-gradient(95% 100% at 84% 26%,var(--rp-b),transparent 68%),linear-gradient(150deg,var(--rp-c),var(--rp-a));box-shadow:var(--rp-sh)}
.rp-hero:after{content:"";position:absolute;inset:0;border-radius:24px;box-shadow:inset 0 1px 0 rgba(255,255,255,.4),inset 0 0 0 1px rgba(255,255,255,.12);pointer-events:none}
.rp-metal{position:absolute;inset:0;background:repeating-linear-gradient(98deg,rgba(255,255,255,.035) 0 1px,transparent 1px 4px);pointer-events:none}
.rp-sheen{position:absolute;inset:-40% -60%;background:linear-gradient(105deg,transparent 44%,rgba(255,255,255,.26) 50%,transparent 56%);transform:translateX(-60%);animation:rpsh 1.5s .4s ease-out 1 forwards;pointer-events:none}
@keyframes rpsh{to{transform:translateX(60%)}}
.rp-hero>*{position:relative}.rp-hero>.rp-metal,.rp-hero>.rp-sheen,.rp-hero>.rp-art,.rp-hero>.rp-rb{position:absolute}
.rp-art{right:2px;top:8px;filter:drop-shadow(0 10px 14px rgba(0,0,0,.4))}.rp-art img{display:block;width:150px;height:150px;object-fit:contain}.rp-art.off img{filter:grayscale(1) brightness(.8);opacity:.6}
.rp-rb{right:94px;top:88px;width:70px;height:70px;object-fit:contain;filter:drop-shadow(0 6px 8px rgba(0,0,0,.5))}
.rp-hero h2{font-family:'Bricolage Grotesque';font-weight:800;font-size:30px;line-height:1;margin:0 0 6px;letter-spacing:-.4px}
.rp-sub{font-size:13.5px;font-weight:500;opacity:.88;padding-right:156px;line-height:1.35}
.rp-day{margin-top:16px;padding-right:112px;min-height:52px}.rp-day b,.rp-num{font-family:'JetBrains Mono',monospace;font-weight:500}.rp-day b{font-size:24px;letter-spacing:-1.2px}.rp-day span{font-size:13.5px;font-weight:600;white-space:nowrap}.rp-day small{display:block;font-size:12.5px;font-weight:500;opacity:.85;margin-top:3px}
.rp-keep{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:14px}.rp-keep p{margin:0;font-size:13px;font-weight:600}
.rp-tk{display:flex;gap:4px;margin-bottom:6px}.rp-tk i{width:12px;height:6px;border-radius:9px;background:var(--rp-off)}.rp-tk i.on{background:var(--rp-on)}
.rp-bt{display:flex;gap:8px}.rp-gl{min-height:44px;border:0;border-radius:13px;font-weight:700;font-size:14px;padding:0 14px;color:inherit;background:var(--rp-glass);white-space:nowrap}
.rp-gold{border:0;border-radius:13px;background:linear-gradient(135deg,#FFE9A9,#E9B949);color:#1A1407;font-weight:700;font-size:14.5px;min-height:44px;padding:0 18px;white-space:nowrap}
.rp-box{margin-top:12px;border-radius:18px;background:var(--rp-glass);box-shadow:inset 0 0 0 1px rgba(255,255,255,.14);padding:10px 10px 10px 14px;display:flex;align-items:center;justify-content:space-between;gap:10px;font-size:12.5px;font-weight:600}
.rp-box .rp-num{display:block;font-size:22px;letter-spacing:-1px;margin-top:1px}.rp-box .rp-num small{font-size:13px;letter-spacing:0;margin-left:6px;opacity:.85}.rp-box strong{display:block;font-size:14.5px}
.rp-note{font-size:12.5px;line-height:1.5;color:var(--txt2)}.rp-hero .rp-note{color:inherit;opacity:.9}
.rp-pan{background:var(--card);border-radius:24px;padding:6px 16px 14px;margin-bottom:12px}
.rp-row{display:flex;align-items:center;gap:10px;width:100%;min-height:46px;border:0;border-bottom:1px solid var(--line);background:none;color:var(--txt);font-weight:600;font-size:14px;text-align:left;padding:0}
.rp-row .rp-num{margin-left:auto;font-size:14px}.rp-row .z{color:var(--txt2)}.rp-row i{font-style:normal;color:var(--txt3);font-size:12px}
.rp-out{width:100%;min-height:48px;margin-top:12px;border-radius:14px;border:1px solid var(--gold2);background:none;color:var(--gold1);font-weight:700;font-size:15px}
.rp-gh{min-height:44px;border:1px solid var(--line2);border-radius:12px;background:none;color:var(--txt);font-weight:600;font-size:13.5px;padding:0 14px}
.rp-pass{width:100%;min-height:84px;border:0;padding:0;margin-bottom:12px;border-radius:20px;overflow:hidden;display:flex;align-items:stretch;background:linear-gradient(135deg,#0B3C9E,#1E6BE8);color:#fff;text-align:left}
.rp-pass.done{background:linear-gradient(135deg,#0B6B30,#17A34A)}.rp-pass img{width:124px;object-fit:cover;object-position:0 0;flex:none}.rp-pass>span{flex:1;min-width:0;padding:11px 14px;display:block}
.rp-pass em{font-style:normal;display:flex;justify-content:space-between;gap:8px;font-size:13px}.rp-pass em b{font-size:14px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.rp-pass em span{white-space:nowrap}
.rp-pass u{display:block;height:6px;border-radius:9px;background:rgba(255,255,255,.25);margin:8px 0 6px;overflow:hidden;text-decoration:none}.rp-pass s{display:block;height:100%;background:#fff;border-radius:9px}
.rp-team{width:100%;border:0;border-radius:24px;background:var(--card);color:var(--txt);display:flex;align-items:center;justify-content:space-between;gap:12px;padding:16px;text-align:left;margin-bottom:12px}
.rp-team .rp-num{font-size:24px;letter-spacing:-1px;display:block}.rp-team small{font-size:13px;color:var(--txt2);display:block;margin-top:2px}
.rp-dots{display:grid;grid-template-columns:repeat(10,11px);gap:4px;flex:none}.rp-dots i{height:11px;border-radius:3px;background:var(--line2)}
.rp-sheet{position:fixed;inset:0;background:rgba(0,0,0,.62);display:flex;align-items:flex-end;justify-content:center;z-index:120}
.rp-sheet>div{background:var(--card);width:100%;max-width:460px;max-height:88vh;overflow:auto;overscroll-behavior:contain;border-radius:26px 26px 0 0;padding:18px 16px calc(24px + env(safe-area-inset-bottom));animation:rpup .26s cubic-bezier(.2,.8,.2,1)}
@keyframes rpup{from{transform:translateY(40px);opacity:.4}}
.rp-top{display:flex;justify-content:space-between;align-items:center;gap:10px;margin-bottom:8px}.rp-top h2,.rp-h{font-family:'Bricolage Grotesque';font-weight:800;margin:0}.rp-top h2{font-size:22px}.rp-h{font-size:18px}
.rp-lad{display:grid;grid-template-columns:repeat(5,1fr);gap:4px;margin:12px 0 6px;text-align:center;font-size:12px;color:var(--txt2)}.rp-lad img{width:58px;height:58px;object-fit:contain;display:block;margin:0 auto 4px}.rp-lad svg{margin:0 auto 4px}.rp-lad .off img{filter:grayscale(1) brightness(.75);opacity:.65}.rp-lad .now{color:var(--txt);font-weight:700}
.rp-bar{margin-top:12px}.rp-bar p{display:flex;justify-content:space-between;margin:0 0 5px;font-size:13px;color:var(--txt2)}.rp-bar .rp-num{font-size:12.5px;color:var(--txt)}.rp-bar u{display:block;height:6px;border-radius:9px;background:var(--line2);overflow:hidden;text-decoration:none}.rp-bar s{display:block;height:100%;border-radius:9px;background:var(--purple)}
.rp-hero .rp-bar p,.rp-hero .rp-bar .rp-num{color:inherit}.rp-hero .rp-bar u{background:var(--rp-off)}.rp-hero .rp-bar s{background:var(--rp-on)}
.rp-legs{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin:12px 0}.rp-legs>div{border-radius:14px;background:var(--card2);padding:11px 4px;text-align:center;font-size:11.5px;color:var(--txt2);min-width:0}.rp-legs b{display:block;font-size:13.5px;color:var(--txt);margin-bottom:2px}.rp-legs .ok b{color:var(--green)}
.rp-sec{border-top:1px solid var(--line);margin-top:18px;padding-top:16px}
.rp-ct{display:grid;grid-template-columns:repeat(2,1fr);gap:14px 10px;margin:8px 0 4px}.rp-ct .rp-num{display:block;font-size:20px;letter-spacing:-.6px}.rp-ct span{font-size:12.5px;color:var(--txt2)}
.rp-map{display:grid;grid-template-columns:repeat(10,1fr);gap:4px;margin:14px 0 10px}.rp-map button{height:40px;border:0;border-radius:8px;padding:0;font-family:'JetBrains Mono',monospace;font-weight:500;font-size:11.5px;color:var(--txt);background:var(--card2)}.rp-map .no{color:var(--txt2);box-shadow:inset 0 0 0 1px var(--line2)}.rp-map .sel{outline:2px solid var(--gold2);outline-offset:1px}
.rp-key{display:flex;gap:14px;font-size:12px;color:var(--txt2)}.rp-key i{display:inline-block;width:12px;height:12px;border-radius:4px;margin-right:6px;vertical-align:-1px}
.rp-lv{background:var(--card2);border-radius:14px;padding:12px 14px;margin-top:12px}.rp-lv h3{font-size:15px;font-weight:700;margin:0 0 6px;display:flex;justify-content:space-between;gap:8px}.rp-lv h3 em{font-style:normal;font-weight:600;font-size:13px}
.rp-in{width:100%;min-height:44px;border-radius:12px;border:1px solid var(--line2);background:none;color:var(--txt);padding:0 12px;font-size:16px;font-family:inherit;margin:12px 0 4px}.rp-in::placeholder{color:var(--txt2)}
.rp-mb{display:flex;justify-content:space-between;align-items:center;gap:10px;min-height:44px;border-top:1px solid var(--line);font-family:'JetBrains Mono',monospace;font-weight:500;font-size:13px;color:var(--txt)}.rp-mb a{color:var(--txt);text-decoration:none;min-height:44px;display:flex;align-items:center}.rp-mb span{color:var(--txt2)}
.rp-rw{display:flex;align-items:center;justify-content:space-between;gap:12px;min-height:66px;border-top:1px solid var(--line);padding:8px 0}.rp-rw strong{font-size:14.5px;display:block}
.rp-link{display:flex;gap:10px;align-items:center}.rp-link code{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-family:'JetBrains Mono',monospace;font-size:12.5px;color:var(--txt2)}
/* the assistant button waits half behind the edge, clear of the buttons here */
@media (max-width:559px){body:has(.rfp) .ai-fab:is([style*="right: 18px"],[style*="auto 18px 96px"]){transform:translateX(32px)}}
@media (max-width:359px){.rp-art img,.rp-art svg{width:120px;height:120px}.rp-rb{right:74px;top:74px;width:58px;height:58px}.rp-sub{padding-right:126px}.rp-day{padding-right:116px}.rp-keep{flex-wrap:wrap}.rp-dots{grid-template-columns:repeat(10,9px);gap:3px}.rp-dots i{height:9px}.rp-lad img{width:48px;height:48px}.rp-pass img{width:92px}}
@media (prefers-reduced-motion:reduce){.rp-sheen,.rp-sheet>div{animation:none}}
`;
