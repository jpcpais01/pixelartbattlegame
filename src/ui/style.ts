/**
 * The Aetherfall UI design system: palette, type scale, 9-slice pixel frames
 * and every component style. Sizes are in art pixels via P(n).
 */
import { frameURL, INK, lighten, darken, type FrameSpec } from './art';
import { TIER_INFO, type AugTier } from '../data/augments';

const P = (n: number) => `calc(var(--px) * ${n})`;

/** border-image declarations; `fill` keeps the centre, otherwise an overlay frame */
function frame(key: string, f: FrameSpec, fill = true) {
  const { url, slice } = frameURL(key + (fill ? '' : ':o'), f);
  return `border-style:solid;border-color:transparent;border-width:${P(slice)};border-image:url(${url}) ${slice}${fill ? ' fill' : ''} / ${P(slice)} / 0 stretch;`;
}

const gem = (col: string, hi: string) => (g: CanvasRenderingContext2D, n: number) => {
  // tiny diamonds on the four corners
  for (const [x, y] of [[3, 3], [n - 4, 3], [3, n - 4], [n - 4, n - 4]]) {
    g.fillStyle = INK;
    g.fillRect(x - 2, y, 5, 1); g.fillRect(x, y - 2, 1, 5); g.fillRect(x - 1, y - 1, 3, 3);
    g.fillStyle = col; g.fillRect(x, y, 1, 1); g.fillRect(x - 1, y, 1, 1); g.fillRect(x + 1, y, 1, 1); g.fillRect(x, y - 1, 1, 1); g.fillRect(x, y + 1, 1, 1);
    g.fillStyle = hi; g.fillRect(x, y - 1, 1, 1); g.fillRect(x - 1, y, 1, 1);
  }
};

const COST = ['#9aa7bd', '#4fd189', '#3fa2ff', '#c46bff', '#ffb02e'];

export const F = {
  panel: { rings: [{ c: INK }, { c: '#3b3170', top: '#5d4fa0', bot: '#2a2252' }, { c: '#0f0c1d' }], fill: 'rgba(22,18,41,0.97)', chamfer: 2 } as FrameSpec,
  glass: { rings: [{ c: 'rgba(7,6,13,0.92)' }, { c: 'rgba(80,68,150,0.75)', top: 'rgba(130,112,214,0.85)', bot: 'rgba(42,34,82,0.85)' }], fill: 'rgba(14,11,28,0.82)', chamfer: 1 } as FrameSpec,
  sheet: { rings: [{ c: INK }, { c: '#a87a2a', top: '#ffe08a', bot: '#6a4316' }, { c: '#2a1f12' }, { c: '#1d1838' }], fill: '#151127', chamfer: 3, deco: gem('#ffd45a', '#fff6d0') } as FrameSpec,
  btn: { rings: [{ c: INK }, { c: '#4a3f86', top: '#7d6ec8', bot: '#2a2356' }], fill: '#2c2456', chamfer: 1 } as FrameSpec,
  btnDown: { rings: [{ c: INK }, { c: '#2a2356', top: '#1d1840', bot: '#4a3f86' }], fill: '#221c46', chamfer: 1 } as FrameSpec,
  btnOn: { rings: [{ c: INK }, { c: '#c9a04a', top: '#ffe08a', bot: '#7a5418' }], fill: '#3a2e5e', chamfer: 1 } as FrameSpec,
  gold: { rings: [{ c: INK }, { c: '#c47a1c', top: '#fff3c0', bot: '#8a4a12' }, { c: '#ffcf4f', top: '#ffe68f', bot: '#f0a83a' }], fill: '#ffc842', chamfer: 1 } as FrameSpec,
  goldDown: { rings: [{ c: INK }, { c: '#8a4a12', top: '#c47a1c', bot: '#c47a1c' }, { c: '#f0a83a', top: '#e09a2c', bot: '#ffcf4f' }], fill: '#f5b83a', chamfer: 1 } as FrameSpec,
  danger: { rings: [{ c: INK }, { c: '#a83a4a', top: '#ff7a8a', bot: '#5a1424' }], fill: '#6a1e30', chamfer: 1 } as FrameSpec,
  inset: { rings: [{ c: INK }, { c: '#0a0814', bot: '#3b3170', side: '#151127' }], fill: '#0d0a18', chamfer: 1 } as FrameSpec,
  chip: { rings: [{ c: 'rgba(7,6,13,0.92)' }, { c: '#2e2659', top: '#40367f', bot: '#211b42' }], fill: 'rgba(20,16,38,0.9)', chamfer: 1 } as FrameSpec,
  chipOn: { rings: [{ c: 'rgba(7,6,13,0.95)' }, { c: '#7a6a3a', top: '#c9a85a', bot: '#4a3a1a' }], fill: 'rgba(30,24,50,0.94)', chamfer: 1 } as FrameSpec,
};

function cardFrame(i: number): FrameSpec {
  const c = COST[i];
  return { rings: [{ c: INK }, { c, top: lighten(c, 0.45), bot: darken(c, 0.35) }, { c: 'rgba(7,6,13,0.6)' }], fill: 'transparent', chamfer: 2 };
}

function augFrame(t: AugTier): FrameSpec {
  const ti = TIER_INFO[t];
  return {
    rings: [{ c: INK }, { c: ti.color, top: lighten(ti.color, 0.5), bot: ti.color2 }, { c: darken(ti.color, 0.55) }, { c: '#100c1e' }],
    fill: '#151127', chamfer: 3,
    deco: t === 'gold' || t === 'prismatic' || t === 'legendary' ? gem(lighten(ti.color, 0.2), '#ffffff') : undefined,
  };
}

let installed = false;

export function installStyle() {
  if (installed) return;
  installed = true;
  const el = document.createElement('style');
  el.textContent = css();
  document.head.appendChild(el);
}

function css() {
  const cards = COST.map((_, i) => `.card.c${i + 1}::after,.ghost.c${i + 1}::after,.cls-hero[data-c="${i + 1}"]::after{${frame('card' + i, cardFrame(i), false)}}`).join('\n');
  const augs = (Object.keys(TIER_INFO) as AugTier[]).map((t) => `.acard.t-${t}{${frame('aug-' + t, augFrame(t))}}`).join('\n');
  return `
@font-face{font-family:'Aether';src:url(/fonts/aether-regular.ttf);font-weight:400;font-display:block}
@font-face{font-family:'Aether';src:url(/fonts/aether-bold.ttf);font-weight:700;font-display:block}
@font-face{font-family:'Aether Mini';src:url(/fonts/aether-mini.ttf);font-display:block}

.ui-root{--ink:#07060d;--ink1:#0d0a18;--ink2:#151127;--ink3:#1e1838;--ink4:#2a2250;--line:#3b3170;--line2:#5d4fa0;
  --tx:#f1ecff;--tx2:#b3a8d6;--tx3:#776c9c;--gold:#ffd45a;--gold2:#fff0b0;--gold3:#e09a2c;--gold4:#8a4c14;--red:#ff4f6a;--green:#5fe08a;--cyan:#8ff6ff;
  position:fixed;inset:0;pointer-events:none;color:var(--tx);font-family:'Aether',monospace;font-weight:400;font-size:${P(10)};line-height:${P(10)};
  -webkit-font-smoothing:none;font-smooth:never;text-rendering:optimizeSpeed;-webkit-tap-highlight-color:transparent;user-select:none;-webkit-user-select:none;overflow:hidden;font-kerning:none;font-variant-ligatures:none}
:where(.ui-root) *{box-sizing:border-box}
:where(.ui-root) button{font:inherit;color:inherit;background:none;border:0;padding:0;margin:0;cursor:pointer;outline:none}
:where(.ui-root) b{font-weight:700}
:where(.ui-root) p{margin:0}
.layer{position:absolute;inset:0}
.ic{display:inline-block;flex:none;background-size:100% 100%;background-repeat:no-repeat;image-rendering:pixelated;vertical-align:top}
.pxc{display:block;image-rendering:pixelated;flex:none}
.logo{image-rendering:pixelated;display:block}
.mono{font-weight:700}
.mini{font-family:'Aether Mini',monospace;font-size:${P(10)};line-height:${P(7)};font-weight:400;letter-spacing:0}
.t2{font-size:${P(20)};line-height:${P(20)}}
.t2b{font-size:${P(20)};line-height:${P(20)};font-weight:700}
.dim{color:var(--tx2)}
.hot{color:var(--gold)}
.bad{color:var(--red)}
.cyan{color:var(--cyan)}
.leg{color:#ff8a3d}
.center{text-align:center}

/* ---------------------------------------------------------------- buttons */
.btn{${frame('btn', F.btn)}pointer-events:auto;display:inline-flex;align-items:center;justify-content:center;gap:${P(3)};min-height:${P(22)};color:var(--tx);text-shadow:0 ${P(1)} 0 var(--ink);position:relative;transition:filter .12s}
.btn:active,.btn.down{${frame('btnDown', F.btnDown)}}
.btn:active>*{transform:translateY(${P(1)})}
.btn.gold{${frame('gold', F.gold)}color:#3a1e08;text-shadow:0 ${P(1)} 0 rgba(255,246,208,.6)}
.btn.gold:active{${frame('goldDown', F.goldDown)}}
.btn.danger{${frame('danger', F.danger)}}
.btn.off{filter:grayscale(.85) brightness(.75)}
.btn::after,.tog::after,.seg-b::after,.htab::after{content:'';position:absolute;inset:min(0px,calc(50% - 22px))} /* >=44 css px hit area on small art scales */
.seg-b,.htab{position:relative}
.btn.big{min-height:${P(30)};padding:0 ${P(8)};font-size:${P(10)}}
.btn.wide{flex:1}
.btn.icon-btn{min-width:${P(22)};min-height:${P(22)};padding:0}
.btn.gold::before{content:'';position:absolute;inset:0;pointer-events:none;background:linear-gradient(105deg,transparent 0 40%,rgba(255,255,255,.55) 40% 46%,transparent 46% 52%,rgba(255,255,255,.35) 52% 54%,transparent 54%);background-size:300% 100%;background-position:120% 0;animation:shine 3.6s steps(24) infinite;mix-blend-mode:soft-light}
@keyframes shine{0%,55%{background-position:120% 0}100%{background-position:-60% 0}}
.panel{${frame('panel', F.panel)}}
.chip{${frame('chip', F.chip)}display:inline-flex;align-items:center;gap:${P(2)}}
.tag{${frame('chip', F.chip)}pointer-events:auto;display:inline-flex;align-items:center;gap:${P(2)};padding:0 ${P(2)} 0 0;height:${P(15)};color:var(--cc)}

/* ---------------------------------------------------------------- loading + menu */
.loading{position:absolute;inset:0;background:radial-gradient(circle at 50% 42%,#2a2060 0,#0d0a17 60%);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:${P(12)};z-index:50;transition:opacity .4s}
.loading.out{opacity:0}
.loading .logo{width:${P(232)};height:${P(76)}}
.load-bar{${frame('inset', F.inset)}width:${P(140)};height:${P(10)}}
.load-bar i{display:block;height:100%;width:0;background:linear-gradient(180deg,#fff0b0 0 34%,#ffc842 34% 70%,#e09a2c 70%);transition:width .2s}
.load-t{letter-spacing:${P(1)}}

.menu{position:absolute;inset:0;display:flex;flex-direction:column;justify-content:space-between;align-items:center;padding:calc(var(--sat) + ${P(10)}) ${P(8)} calc(var(--sab) + ${P(8)});opacity:0;transition:opacity .5s}
.menu.in{opacity:1}
.menu::before{content:'';position:absolute;inset:0;z-index:-1;background:linear-gradient(180deg,rgba(9,7,20,.92) 0,rgba(9,7,20,.55) 22%,rgba(9,7,20,0) 36%,rgba(9,7,20,0) 52%,rgba(9,7,20,.75) 66%,rgba(9,7,20,.96) 80%)}
.menu-top{display:flex;flex-direction:column;align-items:center;gap:${P(2)};animation:drop .7s cubic-bezier(.2,1.4,.4,1) both}
.menu .logo{width:${P(232)};height:${P(76)};filter:drop-shadow(0 ${P(2)} 0 rgba(7,6,13,.5))}
.tagline{color:var(--tx2);letter-spacing:${P(2)};margin-top:${P(-6)}}
.menu-bottom{width:100%;max-width:${P(320)};display:flex;flex-direction:column;gap:${P(6)};animation:rise .6s .1s cubic-bezier(.2,1.2,.4,1) both}
@keyframes drop{from{transform:translateY(${P(-30)});opacity:0}}
@keyframes rise{from{transform:translateY(${P(30)});opacity:0}}
.modes{display:flex;flex-direction:column;gap:${P(4)}}
.mode{${frame('chip', F.chip)}pointer-events:auto;display:flex;align-items:center;gap:${P(6)};padding:${P(2)} ${P(4)} ${P(2)} ${P(2)};text-align:left;min-height:${P(38)};transition:filter .15s}
.mode.sel{${frame('chipOn', F.chipOn)}}
.mode:not(.sel){filter:saturate(.5) brightness(.8)}
.mode-ic{width:${P(32)};height:${P(32)};display:grid;place-items:center;background:radial-gradient(circle,#3a2f70 0,#1a1533 70%);flex:none}
.mode-t{display:flex;flex-direction:column;gap:${P(3)};flex:1}
.mode-top{display:flex;align-items:baseline;gap:${P(5)}}
.mode-name{font-size:${P(20)};line-height:${P(20)}}
.mode.sel .mode-name{color:var(--gold)}
.mode-sub{color:var(--tx2)}
.mode-d{color:var(--tx2);line-height:${P(10)}}
.mode-check{width:${P(10)};height:${P(10)};flex:none;box-shadow:inset 0 0 0 ${P(1)} var(--ink),inset 0 0 0 ${P(2)} var(--line2);transform:rotate(45deg)}
.mode.sel .mode-check{background:var(--gold);box-shadow:inset 0 0 0 ${P(1)} var(--ink),inset 0 0 0 ${P(2)} #fff0b0}
.play{margin-top:${P(2)};min-height:${P(34)}}
.play .ic{margin-right:${P(2)}}
.menu-row{display:flex;gap:${P(4)}}
.mbtn{flex:1;flex-direction:column;gap:${P(2)};min-height:${P(34)};padding:${P(2)} 0}
.ver{text-align:center;color:var(--tx3);margin-top:${P(2)}}

/* ---------------------------------------------------------------- HUD shell */
.hud{position:absolute;inset:0}
.hud.idle .topbar{opacity:0;pointer-events:none}
.topbar{${frame('glass', F.glass)}transition:opacity .2s;position:absolute;top:calc(var(--sat) + ${P(3)});left:calc(var(--sal) + ${P(3)});right:calc(var(--sar) + ${P(3)});max-width:${P(420)};margin:0 auto;height:${P(30)};display:flex;align-items:center;gap:${P(4)};padding:0 ${P(1)};pointer-events:auto}
.topbar .icon-btn{min-width:${P(22)};min-height:${P(22)}}
.round{flex:1;display:flex;flex-direction:column;align-items:center;gap:${P(2)}}
.round-n{letter-spacing:${P(1)}}
.round-sub{color:var(--tx2);letter-spacing:${P(1)}}
.round-sub.hot{color:var(--gold);animation:blink 1.2s steps(2) infinite}
@keyframes blink{50%{opacity:.55}}
.stats{display:flex;gap:${P(3)};align-items:center}
.hp{height:${P(22)};padding:0 ${P(3)} 0 ${P(1)}}
.hp b{min-width:${P(16)};text-align:right}
.streak{display:flex;align-items:center;gap:${P(1)}}
.streak.win b{color:#ffb35c}.streak.loss b{color:#8fd0ff}

.vs{flex:1;display:flex;align-items:center;justify-content:space-between;height:100%}
.vs-side{display:flex;align-items:center;gap:${P(3)};flex:1;min-width:0}
.vs-side.opp{justify-content:flex-end}
.vs-name{white-space:nowrap;overflow:hidden;text-overflow:clip}
.sw{width:${P(6)};height:${P(14)};box-shadow:0 0 0 ${P(1)} var(--ink);flex:none}
.vs-n{${frame('inset', F.inset)}padding:0 ${P(1)};min-width:${P(26)};text-align:center;height:${P(16)};line-height:${P(8)}}
.vs-side.me .vs-n{color:#8fe0ff}.vs-side.opp .vs-n{color:#ff8a95}
.vs-mid{display:flex;flex-direction:column;align-items:center;gap:${P(2)};padding:0 ${P(4)}}
.vs-x{color:var(--gold);letter-spacing:${P(1)}}

/* rails (plan only) */
.rail{position:absolute;top:calc(var(--sat) + ${P(37)});display:flex;flex-direction:column;gap:${P(2)};transition:opacity .25s,transform .25s}
.hud:not(.plan) .rail{opacity:0;pointer-events:none;transform:translateY(${P(-6)})}
.traits{left:calc(var(--sal) + ${P(3)})}
.trait{${frame('chip', F.chip)}pointer-events:auto;display:flex;align-items:center;gap:${P(3)};height:${P(23)};width:${P(96)};padding:0 ${P(2)} 0 0;text-align:left}
.trait.on{${frame('chipOn', F.chipOn)}}
.hexb{width:${P(17)};height:${P(17)};display:grid;place-items:center;background:var(--ink1);clip-path:polygon(50% 0,100% 25%,100% 75%,50% 100%,0 75%,0 25%);flex:none}
.trait.on .hexb{background:color-mix(in srgb,var(--cc) 30%,#0d0a18)}
.trait.hi .hexb{background:color-mix(in srgb,var(--cc) 55%,#0d0a18)}
.trait.max .hexb{animation:glowpulse 1.4s steps(4) infinite}
@keyframes glowpulse{50%{filter:brightness(1.5)}}
.tr-body{display:flex;flex-direction:column;gap:${P(3)};min-width:0}
.tr-top{display:flex;gap:${P(3)};align-items:baseline}
.tr-n{color:var(--tx)}
.trait:not(.on) .tr-n,.trait:not(.on) .tr-name{color:var(--tx3)}
.tr-name{color:var(--tx2);white-space:nowrap}
.trait.on .tr-name{color:var(--tx)}
.pips{display:flex;gap:${P(1)}}
.pips i{width:${P(7)};height:${P(2)};background:#2a2250;box-shadow:0 ${P(1)} 0 var(--ink)}
.pips i.f{background:var(--cc)}
.pips i.cur{background:#fff;box-shadow:0 ${P(1)} 0 var(--cc)}
.trait-empty{${frame('chip', F.chip)}padding:${P(2)} ${P(3)};color:var(--tx3);line-height:${P(8)};letter-spacing:${P(1)}}

.stand{right:calc(var(--sar) + ${P(3)});pointer-events:auto;${frame('glass', F.glass)}padding:${P(1)} ${P(1)};gap:${P(1)}}
.srow{display:flex;align-items:center;gap:${P(2)};height:${P(11)}}
.sav{width:${P(11)};height:${P(11)};background:var(--pc);display:grid;place-items:center;color:var(--ink);box-shadow:inset 0 ${P(-1)} 0 rgba(0,0,0,.35),inset 0 ${P(1)} 0 rgba(255,255,255,.4);flex:none}
.sav .mini{color:var(--ink);line-height:${P(6)};margin-top:${P(1)}}
.srow.me .sav{box-shadow:0 0 0 ${P(1)} #fff,inset 0 ${P(-1)} 0 rgba(0,0,0,.35)}
.srow.dead{opacity:.45}.srow.dead .sav{background:#2a2250}
.sav .sk{width:${P(9)} !important;height:${P(8)} !important}
.sbar{width:${P(24)};height:${P(4)};background:#2a1630;box-shadow:0 0 0 ${P(1)} var(--ink);flex:none}
.sbar i{display:block;height:100%;background:linear-gradient(180deg,#8dffa8 0 50%,#3fc46a 50%)}
.srow.me .sbar i{background:linear-gradient(180deg,#fff0b0 0 50%,#ffc842 50%)}
.shp{width:${P(13)};text-align:right;font-size:${P(10)};color:var(--tx2)}
.srow.me .shp{color:var(--gold)}

/* ---------------------------------------------------------------- dock */
.dock{position:absolute;left:0;right:0;bottom:var(--sab);margin:0 auto;width:${P(0)};width:calc(var(--px) * var(--dw));transition:transform .35s cubic-bezier(.3,1.3,.5,1),opacity .25s}
.hud:not(.plan) .dock{transform:translateY(calc(100% + var(--sab) + ${P(20)}));opacity:0;pointer-events:none}
.dock-body{position:relative;padding:0;pointer-events:auto}
.econ{display:flex;gap:${P(3)};height:${P(24)};margin-bottom:${P(4)}}
.ebtn{min-height:0;height:100%;padding:0 ${P(2)}}
.xpb,.rr{width:${P(40)};flex:none}
.eb-t{display:flex;flex-direction:column;align-items:flex-start;gap:${P(2)}}
.eb-t .cost{display:flex;align-items:center;gap:${P(1)};color:var(--gold);font-size:${P(10)}}
.lockb{width:${P(22)};flex:none}
.lockb.on{${frame('btnOn', F.btnOn)}}
.lvl{${frame('inset', F.inset)}flex:1;min-width:0;display:flex;flex-direction:column;justify-content:center;gap:${P(2)};padding:0 ${P(1)}}
.lvl-top{display:flex;justify-content:space-between;align-items:center}
.lvl-n{color:#9ad8ff}
.units{display:flex;align-items:center;gap:${P(1)};color:var(--tx2)}
.units .u-ic{width:${P(9)} !important;height:${P(10)} !important}
.units.warn{color:var(--gold);animation:blink 1s steps(2) infinite}
.xpbar{position:relative;height:${P(7)};background:#0a0814;box-shadow:inset 0 ${P(1)} 0 #05040a}
.xpbar i{position:absolute;left:0;top:0;bottom:0;background:linear-gradient(180deg,#bff0ff 0 30%,#5ab0ff 30% 75%,#2a6ad0 75%);transition:width .3s}
.xpbar .mini{position:absolute;right:${P(1)};top:${P(1)};color:#fff;text-shadow:${P(1)} 0 0 var(--ink),${P(-1)} 0 0 var(--ink),0 ${P(1)} 0 var(--ink),0 ${P(-1)} 0 var(--ink)}
.goldbox{${frame('inset', F.inset)}width:${P(48)};flex:none;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:${P(1)};padding:0}
.gold-main{display:flex;align-items:center;gap:${P(2)};color:var(--gold);height:${P(13)}}
.gold-v{line-height:${P(14)};height:${P(14)};text-shadow:0 ${P(1)} 0 #6a3a10}
.interest{display:flex;gap:${P(1)}}
.interest i{width:${P(5)};height:${P(2)};background:#2a2250}
.interest i.f{background:var(--gold);box-shadow:0 ${P(-1)} 0 #fff0b0}
.shop{display:flex;gap:${P(3)};justify-content:space-between}
.sellzone{position:absolute;inset:${P(-2)};display:grid;place-items:end center;padding-bottom:${P(14)};background:repeating-linear-gradient(135deg,rgba(255,79,106,.18) 0 ${P(4)},rgba(120,20,40,.18) ${P(4)} ${P(8)}),rgba(28,10,20,.92);box-shadow:inset 0 0 0 ${P(1)} var(--ink),inset 0 0 0 ${P(2)} #a83a4a;opacity:0;pointer-events:none;transition:opacity .12s}
.dragging-unit .sellzone{opacity:.92}
.sell-hot .sellzone{opacity:1;box-shadow:inset 0 0 0 ${P(1)} var(--ink),inset 0 0 0 ${P(2)} #ff7a8a}
.sell-in{display:flex;align-items:center;gap:${P(6)};color:#ffd0d6}
.sellv{display:flex;align-items:center;gap:${P(2)};color:var(--gold)}
.sell-hot .sell-in{animation:pop .25s}
@keyframes pop{50%{transform:scale(1.08)}}

/* fight tab */
.fight{${frame('gold', F.gold)}pointer-events:auto;position:absolute;left:0;right:0;margin:0 auto;bottom:calc(100% - ${P(3)});width:${P(92)};height:${P(20)};z-index:2;color:#3a1e08;display:flex;flex-direction:column;justify-content:center;align-items:stretch}
.fight:active{${frame('goldDown', F.goldDown)}}
.fight-in{display:flex;align-items:center;justify-content:center;gap:${P(3)};letter-spacing:${P(1)}}
.fight-in b{font-size:${P(10)}}
.fight .secs{min-width:${P(10)};text-align:right}
.fight-bar{position:absolute;left:${P(-1)};right:${P(-1)};bottom:${P(-3)};height:${P(2)};background:rgba(58,30,8,.35)}
.fight-bar i{display:block;height:100%;width:100%;background:#7a3e10}
.fight.urgent{animation:urgent .5s steps(2) infinite}
.fight.urgent .fight-bar i{background:#c0203a}
@keyframes urgent{50%{filter:brightness(1.25) saturate(1.2)}}

/* shop cards */
.card{position:relative;width:calc(var(--px) * var(--cw));height:calc(var(--px) * var(--ch));pointer-events:auto;touch-action:none;background:#100c1e;transition:transform .12s,filter .15s}
.card::after{content:'';position:absolute;inset:0;pointer-events:none;z-index:3}
.card.empty{background:repeating-linear-gradient(135deg,rgba(59,49,112,.25) 0 ${P(2)},transparent ${P(2)} ${P(5)});box-shadow:inset 0 0 0 ${P(1)} #251f48;pointer-events:none}
.card-art{position:absolute;left:${P(2)};top:${P(2)};right:${P(2)};overflow:hidden}
.card-foot{position:absolute;left:${P(2)};right:${P(2)};bottom:${P(2)};height:${P(21)};background:linear-gradient(180deg,color-mix(in srgb,var(--tc) 38%,#100c1e) 0 ${P(1)},color-mix(in srgb,var(--tc) 22%,#100c1e) ${P(1)});display:flex;flex-direction:column;align-items:center;justify-content:center;gap:${P(2)}}
.card-name{white-space:nowrap;letter-spacing:0;text-shadow:0 ${P(1)} 0 var(--ink)}
.card-cost{display:flex;align-items:center;gap:${P(1)};color:var(--gold);text-shadow:0 ${P(1)} 0 var(--ink)}
.card-cls{position:absolute;left:${P(1)};top:${P(1)};display:flex;flex-direction:column;gap:0}
.card-copies{position:absolute;right:${P(3)};top:${P(3)};z-index:4}
.copies{display:flex;align-items:center;gap:${P(1)}}
.copies i{width:${P(4)};height:${P(4)};transform:rotate(45deg);background:#2a2250;box-shadow:0 0 0 ${P(1)} var(--ink)}
.copies i.f{background:var(--gold)}
.copies b{color:var(--gold);text-shadow:${P(1)} ${P(1)} 0 var(--ink);margin-left:${P(1)}}
.card.fuse{animation:fuseglow 1s steps(4) infinite}
@keyframes fuseglow{50%{filter:brightness(1.25) drop-shadow(0 0 ${P(2)} #ffd45a)}}
.card.poor{filter:grayscale(.75) brightness(.7)}
.card.poor .card-cost{color:var(--red)}
.card.press{transform:translateY(${P(1)}) scale(.97)}
.card.lifted{opacity:.35}
.card.deal{animation:deal .32s cubic-bezier(.2,1.3,.4,1) both}
@keyframes deal{from{transform:translateY(${P(16)}) rotateX(80deg);opacity:0}}
.card.nope{animation:nope .3s}
@keyframes nope{25%{transform:translateX(${P(-2)})}75%{transform:translateX(${P(2)})}}
.card-shine{position:absolute;inset:${P(2)};pointer-events:none;background:linear-gradient(110deg,transparent 0 45%,rgba(255,255,255,.18) 45% 50%,transparent 50%);background-size:250% 100%;background-position:150% 0;animation:shine 5s steps(20) infinite;z-index:2}
.card.c4 .card-shine,.card.c5 .card-shine{animation-duration:3.2s;background-image:linear-gradient(110deg,transparent 0 44%,rgba(255,255,255,.28) 44% 49%,transparent 49%)}
${cards}
.ghost{position:fixed;left:0;top:0;pointer-events:none;z-index:40;margin:calc(var(--px) * (var(--cw) + 14) * -1) 0 0 calc(var(--px) * var(--cw) / -2);padding:${P(2)};background:#100c1e;filter:drop-shadow(0 ${P(4)} 0 rgba(7,6,13,.5))}
.ghost::after{content:'';position:absolute;inset:0}
.ghost.hide{opacity:0}

/* battle bar */
.battlebar{position:absolute;left:calc(var(--sal) + ${P(3)});right:calc(var(--sar) + ${P(3)});bottom:calc(var(--sab) + ${P(3)});display:flex;align-items:center;justify-content:space-between;gap:${P(4)};opacity:0;transform:translateY(${P(10)});transition:opacity .3s,transform .3s;pointer-events:none}
.hud.battle .battlebar{opacity:1;transform:none}
.bb-traits{display:flex;gap:${P(2)};flex-wrap:wrap}
.bb-t{${frame('chip', F.chip)}display:flex;align-items:center;gap:${P(1)};height:${P(19)};padding:0 ${P(2)} 0 0;color:var(--cc)}
.speed{pointer-events:auto;min-width:${P(40)};gap:${P(2)}}

/* toasts + floating text */
.toasts{position:absolute;left:0;right:0;top:calc(var(--sat) + ${P(148)});display:flex;flex-direction:column;align-items:center;gap:${P(2)};pointer-events:none}
.toast{${frame('glass', F.glass)}padding:0 ${P(4)};height:${P(18)};display:flex;align-items:center;animation:toastin .22s cubic-bezier(.2,1.4,.4,1);transition:opacity .3s,transform .3s}
.toast.bad{color:#ffb0bb}.toast.good{color:var(--gold)}
.toast.out{opacity:0;transform:translateY(${P(-6)})}
@keyframes toastin{from{transform:translateY(${P(8)}) scale(.9);opacity:0}}
.fxlayer{position:absolute;inset:0;pointer-events:none}
.float{position:absolute;transform:translate(-50%,-50%);font-weight:700;font-size:${P(20)};line-height:${P(20)};white-space:nowrap;text-shadow:${P(1)} 0 0 var(--ink),${P(-1)} 0 0 var(--ink),0 ${P(1)} 0 var(--ink),0 ${P(-1)} 0 var(--ink),0 ${P(2)} 0 var(--ink);animation:floatup 1.1s cubic-bezier(.2,1.2,.4,1) forwards}
.float.goldf{color:var(--gold)}
.float.star2{color:var(--gold);font-size:${P(30)};line-height:${P(30)}}
.float.star3{color:var(--cyan);font-size:${P(30)};line-height:${P(30)}}
.float.augf{font-size:${P(10)};line-height:${P(10)};color:#fff}
@keyframes floatup{0%{transform:translate(-50%,-30%) scale(.4);opacity:0}15%{transform:translate(-50%,-70%) scale(1.15);opacity:1}30%{transform:translate(-50%,-80%) scale(1)}80%{opacity:1}100%{transform:translate(-50%,-160%);opacity:0}}
.pulse{animation:pulse .5s steps(5)}
@keyframes pulse{30%{filter:brightness(1.8)}}

/* round / fight splash */
.splash{position:absolute;left:0;right:0;top:38%;display:flex;flex-direction:column;align-items:center;gap:${P(4)};pointer-events:none;animation:splash 1.5s cubic-bezier(.2,1.2,.4,1) forwards}
.sp-t{font-size:${P(30)};line-height:${P(30)};letter-spacing:${P(2)};color:#fff;text-shadow:0 ${P(2)} 0 #2a1a4a,${P(1)} 0 0 var(--ink),${P(-1)} 0 0 var(--ink),0 ${P(-1)} 0 var(--ink),0 ${P(3)} 0 var(--ink)}
.splash.fight .sp-t{color:var(--gold);font-size:${P(40)};line-height:${P(40)}}
.sp-s{color:var(--tx2);text-shadow:0 ${P(1)} 0 var(--ink)}
.splash::before{content:'';position:absolute;left:0;right:0;top:${P(-8)};bottom:${P(-8)};z-index:-1;background:linear-gradient(90deg,transparent,rgba(7,6,13,.7) 25%,rgba(7,6,13,.7) 75%,transparent)}
@keyframes splash{0%{opacity:0;transform:scale(1.5)}12%{opacity:1;transform:scale(1)}80%{opacity:1}100%{opacity:0;transform:translateY(${P(-8)})}}

/* ---------------------------------------------------------------- sheets */
.sheets{position:absolute;inset:0;pointer-events:none;z-index:20}
.sheet-wrap{position:absolute;inset:0;pointer-events:auto}
.scrim{position:absolute;inset:0;background:rgba(7,6,13,.5);background-image:repeating-conic-gradient(rgba(7,6,13,.45) 0 25%,transparent 0 50%);background-size:${P(2)} ${P(2)};opacity:0;transition:opacity .2s}
.sheet-wrap.in .scrim{opacity:1}
.sheet{${frame('sheet', F.sheet)}position:absolute;left:0;right:0;margin:0 auto;bottom:calc(var(--sab) + ${P(2)});width:calc(100% - ${P(6)});max-width:${P(340)};max-height:calc(100% - var(--sat) - ${P(20)});display:flex;flex-direction:column;transform:translateY(110%);transition:transform .24s cubic-bezier(.2,1,.3,1)}
.sheet-wrap.in .sheet{transform:none}
.sheet-wrap.out .sheet{transform:translateY(110%);transition-duration:.18s}
.sheet-wrap.center .sheet{bottom:auto;top:50%;transform:translateY(-50%) scale(.9);opacity:0;transition:transform .2s cubic-bezier(.2,1.4,.4,1),opacity .15s}
.sheet-wrap.center.in .sheet{transform:translateY(-50%);opacity:1}
.sheet-wrap.center.out .sheet{opacity:0}
.sheet-head{display:flex;align-items:center;justify-content:space-between;gap:${P(4)};padding:0 0 ${P(3)};margin-bottom:${P(3)};box-shadow:0 ${P(1)} 0 #2e2659}
.sheet-title{font-size:${P(20)};line-height:${P(20)};color:var(--gold);padding-left:${P(2)}}
.sheet-body{overflow-y:auto;overflow-x:hidden;display:flex;flex-direction:column;gap:${P(6)};padding:${P(1)} ${P(1)} ${P(2)};scrollbar-width:none;-webkit-overflow-scrolling:touch}
.sheet-body::-webkit-scrollbar{display:none}
.sheet.hero .sheet-head{position:absolute;right:${P(0)};top:${P(0)};box-shadow:none;z-index:2}
.sheet-actions{display:flex;gap:${P(4)};align-items:center;margin-top:${P(2)}}
.sheet-actions .btn{min-height:${P(28)}}
.sec-h{color:var(--tx2);letter-spacing:${P(1)};display:flex;align-items:center;gap:${P(4)}}
.sec-h::after{content:'';flex:1;height:${P(1)};background:#2e2659}

.hero-head{display:flex;gap:${P(6)};align-items:stretch}
.hero-splash{position:relative;box-shadow:0 0 0 ${P(1)} var(--ink),0 0 0 ${P(2)} var(--tc),0 0 0 ${P(3)} var(--ink);margin:${P(3)};flex:none}
.hero-meta{display:flex;flex-direction:column;gap:${P(4)};padding-top:${P(3)};min-width:0}
.hero-name{color:#fff;text-shadow:0 ${P(2)} 0 var(--ink)}
.hero-tags{display:flex;gap:${P(3)};flex-wrap:wrap}
.hero-row{display:flex;gap:${P(5)};align-items:center}
.stars{display:flex;gap:${P(1)}}
.costpill{display:flex;align-items:center;gap:${P(1)};color:var(--gold)}
.role{color:var(--tx3)}
.owned{color:var(--gold)}
.stats-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:${P(2)}}
.stat{${frame('inset', F.inset)}display:flex;flex-direction:column;align-items:center;gap:${P(3)};padding:${P(1)} 0}
.kit{display:flex;flex-direction:column;gap:${P(4)}}
.kit-h{display:flex;align-items:center;gap:${P(4)}}
.kit-tag{padding:${P(2)} ${P(3)};background:#2a2250;color:var(--tx2);box-shadow:0 0 0 ${P(1)} var(--ink)}
.k-pas .kit-tag{background:#2c3a5a;color:#bfe0ff}
.k-atk .kit-tag{background:#3a2e26;color:#ffd6a8}
.k-abi .kit-tag{background:#2a2a5e;color:#c8c0ff}
.k-spe .kit-tag{background:#5a3a14;color:#ffe08a}
.k-spe b{color:var(--gold)}
.kit-d{color:var(--tx2);line-height:${P(12)}}
.tri{white-space:nowrap}
.tri b{color:var(--tx3);font-weight:700}
.tri b.on{color:#fff}
.tri i{font-style:normal;color:var(--tx3)}
.augs{display:flex;flex-direction:column;gap:${P(4)}}
.aug-line{display:flex;gap:${P(4)};align-items:flex-start}
.aug-line b{color:var(--ac)}
.aug-line p{line-height:${P(12)}}
.sellb{color:#ffd0d6}

.cls-head{display:flex;gap:${P(6)};align-items:center}
.cls-badge{width:${P(34)};height:${P(34)};display:grid;place-items:center;background:color-mix(in srgb,var(--cc) 25%,#0d0a18);clip-path:polygon(50% 0,100% 25%,100% 75%,50% 100%,0 75%,0 25%);flex:none}
.cls-head > div{flex:1;display:flex;flex-direction:column;gap:${P(4)}}
.cls-head .t2{color:var(--cc)}
.cls-count{color:var(--cc);padding-right:${P(4)}}
.tiers{display:flex;flex-direction:column;gap:${P(3)}}
.tier{display:flex;gap:${P(5)};align-items:flex-start;padding:${P(3)};background:rgba(13,10,24,.6);box-shadow:inset 0 0 0 ${P(1)} #221c44;color:var(--tx3)}
.tier p{line-height:${P(12)}}
.tier-n{width:${P(13)};height:${P(13)};display:grid;place-items:center;background:#221c44;color:var(--tx3);flex:none}
.tier.got{color:var(--tx2)}
.tier.got .tier-n{background:color-mix(in srgb,var(--cc) 35%,#0d0a18);color:#fff}
.tier.cur{color:#fff;box-shadow:inset 0 0 0 ${P(1)} var(--cc);background:color-mix(in srgb,var(--cc) 12%,#0d0a18)}
.tier.cur .tier-n{background:var(--cc);color:var(--ink)}
.cls-heroes{display:flex;gap:${P(4)};flex-wrap:wrap}
.cls-hero{display:flex;flex-direction:column;align-items:center;gap:${P(3)};padding:${P(2)};background:#100c1e;box-shadow:inset 0 0 0 ${P(1)} #2e2659;color:var(--tx3)}
.cls-hero.on{color:var(--tx);box-shadow:inset 0 0 0 ${P(1)} var(--tc)}

.st-list{display:flex;flex-direction:column;gap:${P(2)}}
.st-row{display:flex;align-items:center;gap:${P(5)};padding:${P(3)};background:rgba(13,10,24,.6);box-shadow:inset 0 0 0 ${P(1)} #221c44}
.st-row.me{box-shadow:inset 0 0 0 ${P(1)} #a87a2a;background:rgba(60,44,20,.35)}
.st-row.dead{opacity:.5}
.st-rank{width:${P(16)};text-align:center;color:var(--tx2)}
.sav.big{width:${P(16)};height:${P(16)}}
.sav.big b{color:var(--ink)}
.st-mid{flex:1;display:flex;flex-direction:column;gap:${P(4)};min-width:0}
.st-top{display:flex;justify-content:space-between;align-items:baseline}
.sbar.wide{width:100%}
.st-right{display:flex;flex-direction:column;align-items:flex-end;gap:${P(3)};width:${P(24)}}
.st-right .win{color:var(--green)}.st-right .loss{color:var(--red)}.st-right .draw{color:var(--tx2)}
.confirm-t{color:var(--tx2);line-height:${P(12)};padding:${P(2)}}
.pause-list{display:flex;flex-direction:column;gap:${P(4)}}
.pause-list .btn{justify-content:flex-start;padding-left:${P(10)}}
.sheet.pause,.sheet.center{max-width:${P(220)}}

/* settings */
.set-row{display:flex;align-items:center;gap:${P(6)};padding:${P(2)} 0}
.set-row.col{flex-direction:column;align-items:stretch}
.set-t{flex:1;display:flex;flex-direction:column;gap:${P(3)}}
.tog{${frame('inset', F.inset)}pointer-events:auto;width:${P(34)};height:${P(18)};position:relative;flex:none}
.tog i{position:absolute;top:0;left:0;width:${P(10)};height:${P(10)};background:#4a3f86;box-shadow:inset 0 ${P(1)} 0 #7d6ec8,inset 0 ${P(-1)} 0 #2a2356;transition:left .15s steps(4)}
.tog.on{background:none}
.tog.on i{left:${P(16)};background:var(--gold);box-shadow:inset 0 ${P(1)} 0 #fff0b0,inset 0 ${P(-1)} 0 #c47a1c}
.seg{display:flex;gap:${P(2)}}
.seg-b{${frame('btn', F.btn)}flex:1;height:${P(20)};pointer-events:auto;font-weight:700}
.seg-b.on{${frame('gold', F.gold)}color:#3a1e08}

/* how to */
.howto-tabs{display:flex;gap:${P(2)};justify-content:center}
.htab{${frame('chip', F.chip)}pointer-events:auto;width:${P(28)};height:${P(22)};display:grid;place-items:center}
.htab.on{${frame('chipOn', F.chipOn)}}
.howto-page{display:flex;flex-direction:column;gap:${P(6)};min-height:${P(130)}}
.howto-page p{line-height:${P(12)};color:var(--tx2)}
.howto-page p b{color:var(--tx)}
.howto-h{display:flex;align-items:center;gap:${P(6)}}
.fuse-demo{display:flex;align-items:center;justify-content:center;gap:${P(3)}}
.fuse-demo canvas{box-shadow:0 0 0 ${P(1)} var(--ink),0 0 0 ${P(2)} #9aa7bd}
.fuse-demo canvas:last-child{box-shadow:0 0 0 ${P(1)} var(--ink),0 0 0 ${P(2)} var(--gold)}
.cls-strip,.tier-strip{display:flex;flex-wrap:wrap;gap:${P(3)}}
.tier-chip{padding:${P(2)} ${P(4)};color:var(--ac);box-shadow:inset 0 0 0 ${P(1)} var(--ac);background:rgba(13,10,24,.7)}
.dots{display:flex;gap:${P(3)}}
.dots i{width:${P(4)};height:${P(4)};background:#2e2659;transform:rotate(45deg)}
.dots i.on{background:var(--gold)}
.cred{display:flex;flex-direction:column;gap:${P(6)}}
.cred div{display:flex;flex-direction:column;gap:${P(3)}}
.logo.sm{width:${P(232)};height:${P(76)};margin:0 auto}
.sheet.credits .sheet-body{align-items:stretch}

/* ---------------------------------------------------------------- result banner */
.result{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:${P(8)};pointer-events:auto;background:rgba(7,6,13,0);transition:background .3s}
.result.in{background:rgba(7,6,13,.45)}
.result.out{opacity:0;transition:opacity .25s}
.res-band{position:relative;width:100%;display:flex;flex-direction:column;align-items:center;gap:${P(6)};padding:${P(10)} 0 ${P(9)};background:linear-gradient(90deg,transparent,rgba(13,10,24,.92) 18%,rgba(13,10,24,.92) 82%,transparent);transform:scaleY(0);transition:transform .3s cubic-bezier(.2,1.4,.4,1)}
.result.in .res-band{transform:none}
.res-band::before,.res-band::after{content:'';position:absolute;left:8%;right:8%;height:${P(1)};background:linear-gradient(90deg,transparent,var(--rc),transparent)}
.res-band::before{top:0}.res-band::after{bottom:0}
.result.win{--rc:#ffd45a}.result.loss{--rc:#ff4f6a}.result.draw{--rc:#c9c0e8}
.res-rays{position:absolute;inset:${P(-30)} 20%;background:repeating-conic-gradient(from 0deg at 50% 50%,color-mix(in srgb,var(--rc) 22%,transparent) 0 8deg,transparent 8deg 22deg);mask:radial-gradient(circle,#000 0,transparent 60%);-webkit-mask:radial-gradient(circle,#000 0,transparent 60%);animation:spin 18s linear infinite;z-index:-1}
.result.loss .res-rays{opacity:.4}
@keyframes spin{to{transform:rotate(360deg)}}
.res-title{display:flex;font-weight:700;font-size:${P(40)};line-height:${P(40)};letter-spacing:${P(3)};color:var(--rc);text-shadow:0 ${P(3)} 0 color-mix(in srgb,var(--rc) 35%,#1a0f30),${P(2)} 0 0 var(--ink),${P(-2)} 0 0 var(--ink),0 ${P(-2)} 0 var(--ink),0 ${P(5)} 0 var(--ink)}
.res-title span{display:inline-block;animation:letter .45s cubic-bezier(.2,1.6,.4,1) both}
@keyframes letter{from{transform:translateY(${P(-20)}) scale(1.6);opacity:0}}
.res-sub{display:flex;gap:${P(3)};align-items:baseline;color:var(--tx2)}
.res-card{width:${P(200)};display:flex;flex-direction:column;gap:${P(6)};animation:rise .4s .25s cubic-bezier(.2,1.2,.4,1) both}
.res-hp{display:flex;align-items:center;gap:${P(3)};flex-wrap:wrap}
.res-hp .arrow{color:var(--tx3)}
.res-streak{display:flex;align-items:center;gap:${P(2)};margin-left:auto}
.res-streak.win{color:#ffb35c}.res-streak.loss{color:#8fd0ff}
.res-inc{display:flex;flex-direction:column;gap:${P(3)}}
.inc{display:flex;justify-content:space-between;color:var(--tx2)}
.inc.hot b{color:var(--gold)}
.inc.total{padding-top:${P(3)};box-shadow:0 ${P(-1)} 0 #2e2659;color:var(--tx)}
.inc.total b{display:flex;align-items:center;gap:${P(2)};color:var(--gold)}
.tap{color:var(--tx3);letter-spacing:${P(1)};animation:blink 1.2s steps(2) infinite}

/* ---------------------------------------------------------------- augments */
.aug{position:absolute;inset:0;pointer-events:none}
.aug.pick{pointer-events:auto}
.aug-scrim{position:absolute;inset:0;background:rgba(7,6,13,.72);background-image:repeating-conic-gradient(rgba(7,6,13,.35) 0 25%,transparent 0 50%);background-size:${P(2)} ${P(2)};animation:fadein .3s both}
.aug.t-legendary .aug-scrim{background-color:rgba(30,8,14,.78)}
@keyframes fadein{from{opacity:0}}
.aug-head{position:relative;margin:calc(var(--sat) + ${P(14)}) auto 0;display:flex;flex-direction:column;align-items:center;gap:${P(5)};text-align:center;animation:drop .5s cubic-bezier(.2,1.3,.4,1) both}
.aug-title{font-size:${P(20)};line-height:${P(20)};color:#fff;text-shadow:0 ${P(2)} 0 var(--ink)}
.aug-head.special .aug-title{font-size:${P(20)};color:var(--ac);text-shadow:0 ${P(2)} 0 var(--ink),0 0 ${P(8)} var(--ac)}
.aug.t-legendary .aug-head.special .aug-title{background:linear-gradient(90deg,#ffe08a,#ff8a3d,#ff2d55,#ff8a3d,#ffe08a);background-size:200% 100%;-webkit-background-clip:text;background-clip:text;color:transparent;text-shadow:none;filter:drop-shadow(0 ${P(2)} 0 var(--ink));animation:foilx 2.4s linear infinite}
@keyframes foilx{to{background-position:-200% 0}}
.aug-hint{color:var(--tx2)}
.aug-cards{position:relative;display:flex;flex-direction:column;gap:${P(6)};width:calc(100% - ${P(12)});max-width:${P(320)};margin:${P(12)} auto 0}
.acard{position:relative;display:flex;gap:${P(6)};align-items:flex-start;min-height:${P(66)};padding:${P(1)} ${P(18)} ${P(1)} ${P(1)};cursor:pointer;overflow:hidden;transition:transform .12s,filter .12s}
.acard:active{transform:scale(.98)}
.acard.deal{animation:cardin .5s cubic-bezier(.2,1.3,.4,1) both}
@keyframes cardin{from{transform:translateY(${P(40)}) scale(.9);opacity:0}}
.acard.flip{animation:flip .45s cubic-bezier(.2,1.3,.4,1)}
@keyframes flip{0%{transform:rotateX(90deg);filter:brightness(3)}100%{transform:none}}
.acard-gem{width:${P(34)};height:${P(34)};display:grid;place-items:center;flex:none;background:radial-gradient(circle,color-mix(in srgb,var(--ac) 40%,#151127) 0,#100c1e 72%);box-shadow:inset 0 0 0 ${P(1)} var(--ink),inset 0 0 0 ${P(2)} color-mix(in srgb,var(--ac) 60%,#151127);position:relative;z-index:1}
.acard-gem.sm{width:${P(22)};height:${P(22)}}
.acard-txt{display:flex;flex-direction:column;gap:${P(4)};position:relative;z-index:1;padding-top:${P(1)}}
.acard-tier{color:var(--ac);letter-spacing:${P(1)}}
.acard-name{color:#fff;text-shadow:0 ${P(1)} 0 var(--ink)}
.acard-desc{color:var(--tx2);line-height:${P(12)}}
.acard .reroll{position:absolute;right:${P(-3)};top:${P(-3)};z-index:2;min-width:${P(20)};min-height:${P(20)}}
.acard .reroll.off{opacity:.3;pointer-events:none}
.acard-foil{position:absolute;inset:${P(-8)};pointer-events:none;z-index:0}
.acard.t-silver .acard-foil{background:linear-gradient(110deg,transparent 0 42%,rgba(214,226,242,.14) 42% 48%,transparent 48%);background-size:250% 100%;animation:shine 4.2s steps(24) infinite}
.acard.t-gold .acard-foil{background:linear-gradient(110deg,transparent 0 40%,rgba(255,212,90,.22) 40% 47%,transparent 47% 50%,rgba(255,240,176,.18) 50% 52%,transparent 52%);background-size:250% 100%;animation:shine 3s steps(24) infinite}
.acard.t-gold{filter:drop-shadow(0 0 ${P(3)} rgba(255,212,90,.35))}
.acard.t-prismatic .acard-foil{background:linear-gradient(115deg,rgba(158,246,255,.0) 0,rgba(158,246,255,.16) 20%,rgba(194,92,255,.16) 40%,rgba(255,122,217,.14) 60%,rgba(255,224,138,.14) 80%,rgba(158,246,255,0) 100%);background-size:200% 100%;animation:foilx 3s linear infinite}
.acard.t-prismatic{animation:prism 4s linear infinite}
.acard.t-prismatic.deal{animation:cardin .5s cubic-bezier(.2,1.3,.4,1) both,prism 4s linear infinite}
@keyframes prism{0%{filter:hue-rotate(0) drop-shadow(0 0 ${P(3)} rgba(158,246,255,.4))}100%{filter:hue-rotate(360deg) drop-shadow(0 0 ${P(3)} rgba(158,246,255,.4))}}
.acard.t-legendary{filter:drop-shadow(0 0 ${P(4)} rgba(255,90,60,.55));animation:legpulse 1.6s steps(6) infinite}
.acard.t-legendary.deal{animation:legin .8s cubic-bezier(.2,1.3,.4,1) both,legpulse 1.6s steps(6) .8s infinite}
@keyframes legin{0%{transform:translateY(${P(40)}) scale(.8);opacity:0;filter:brightness(4)}60%{filter:brightness(2)}}
@keyframes legpulse{50%{filter:drop-shadow(0 0 ${P(7)} rgba(255,120,60,.85))}}
.acard.t-legendary .acard-foil{background:repeating-linear-gradient(115deg,rgba(255,138,61,0) 0 ${P(10)},rgba(255,138,61,.12) ${P(10)} ${P(14)},rgba(255,45,85,.09) ${P(14)} ${P(18)},rgba(255,224,138,.12) ${P(18)} ${P(20)},rgba(255,138,61,0) ${P(20)} ${P(34)});animation:legfoil 2.2s steps(22) infinite}
@keyframes legfoil{to{transform:translateX(${P(34)})}}
.acard.t-legendary::before{content:'';position:absolute;inset:${P(2)};z-index:0;pointer-events:none;background:linear-gradient(100deg,transparent 0 38%,rgba(255,255,255,.26) 38% 41%,transparent 41% 44%,rgba(255,240,200,.2) 44% 45%,transparent 45%),radial-gradient(ellipse 70% 90% at 12% 10%,rgba(255,96,40,.28),transparent 70%),radial-gradient(ellipse 60% 80% at 100% 100%,rgba(190,30,80,.26),transparent 70%);background-size:300% 100%,100% 100%,100% 100%;animation:shine 2.6s steps(30) infinite}
.acard.t-legendary .acard-name{color:#ffe08a}
.acard.t-legendary .acard-gem{animation:gem 1.2s steps(3) infinite}
@keyframes gem{50%{box-shadow:inset 0 0 0 ${P(1)} var(--ink),inset 0 0 0 ${P(2)} #ffe08a,0 0 ${P(6)} #ff8a3d}}
.embers{position:absolute;inset:0;pointer-events:none;z-index:0}
.embers i{position:absolute;bottom:${P(-4)};width:${P(2)};height:${P(2)};background:#ffd45a;box-shadow:0 0 ${P(2)} #ff8a3d;animation:ember 2s steps(16) infinite}
.embers i:nth-child(3n){background:#ff5b7a;width:${P(1)};height:${P(1)}}
.embers i:nth-child(4n){background:#fff6d0}
@keyframes ember{0%{transform:translate(0,0);opacity:0}15%{opacity:1}100%{transform:translate(${P(6)},${P(-70)});opacity:0}}
${augs}
.aug-foot{display:flex;justify-content:center;margin-top:${P(10)};position:relative}
.skip{min-width:${P(80)};color:var(--tx2)}
.aug-mini{position:absolute;top:calc(var(--sat) + ${P(4)});left:calc(var(--sal) + ${P(4)});right:calc(var(--sar) + ${P(4)});max-width:${P(320)};margin:0 auto;display:flex;align-items:center;gap:${P(5)};pointer-events:auto;${frame('glass', F.glass)}animation:drop .35s cubic-bezier(.2,1.3,.4,1) both}
.aug-mini-t{display:flex;flex-direction:column;gap:${P(3)}}
.aug-pickbar{position:absolute;left:${P(3)};right:${P(3)};max-width:${P(340)};margin:0 auto;bottom:calc(var(--sab) + ${P(3)});pointer-events:auto;display:flex;flex-direction:column;gap:${P(5)};animation:rise .35s cubic-bezier(.2,1.3,.4,1) both}
.aug-q{line-height:${P(12)}}
.aug-heroes{display:flex;gap:${P(3)};overflow-x:auto;padding-bottom:${P(1)};scrollbar-width:none}
.aug-heroes::-webkit-scrollbar{display:none}
.ahero{position:relative;display:flex;flex-direction:column;align-items:center;gap:${P(2)};padding:${P(2)};background:#100c1e;box-shadow:inset 0 0 0 ${P(1)} #2e2659;flex:none;pointer-events:auto}
.ahero.field{box-shadow:inset 0 0 0 ${P(1)} color-mix(in srgb,var(--hc) 70%,#2e2659)}
.ahero:active{transform:translateY(${P(1)})}
.ah-stars{position:absolute;left:${P(3)};top:${P(2)};color:var(--gold);font-weight:700;text-shadow:${P(1)} ${P(1)} 0 var(--ink)}
.ah-augs{position:absolute;right:${P(3)};top:${P(3)};color:#ff9ef0;text-shadow:${P(1)} ${P(1)} 0 var(--ink)}
.ah-name{color:var(--tx2)}
.aug-markers{position:absolute;inset:0;pointer-events:none}
.amark{position:absolute;left:0;top:0}
.amark i{position:absolute;left:${P(-4)};top:${P(-10)};width:${P(9)};height:${P(9)};background:var(--ac);clip-path:polygon(0 0,100% 0,50% 100%);animation:bob .7s steps(4) infinite alternate;filter:drop-shadow(0 ${P(1)} 0 var(--ink))}
@keyframes bob{to{transform:translateY(${P(-4)})}}
.aug.applying .aug-pickbar,.aug.applying .aug-mini{opacity:0;transition:opacity .25s}
.aug-fly{position:absolute;margin:${P(-13)} 0 0 ${P(-13)};transition:transform .42s cubic-bezier(.5,-0.3,.6,1);filter:drop-shadow(0 0 ${P(5)} var(--ac))}

/* ---------------------------------------------------------------- game over */
.gameover{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:${P(6)};padding:calc(var(--sat) + ${P(10)}) ${P(8)} calc(var(--sab) + ${P(10)});pointer-events:auto;background:rgba(7,6,13,.82);opacity:0;transition:opacity .5s}
.gameover.in{opacity:1}
.gameover{--rc:#c9c0e8}.gameover.first{--rc:#ffd45a}.gameover.top{--rc:#9ad8ff}.gameover.low{--rc:#ff7a8a}
.go-rays{position:absolute;left:50%;top:22%;width:${P(300)};height:${P(300)};margin:${P(-150)} 0 0 ${P(-150)};background:repeating-conic-gradient(color-mix(in srgb,var(--rc) 25%,transparent) 0 6deg,transparent 6deg 18deg);mask:radial-gradient(circle,#000 0,transparent 65%);-webkit-mask:radial-gradient(circle,#000 0,transparent 65%);animation:spin 24s linear infinite;pointer-events:none}
.go-medal{position:relative;animation:drop .7s cubic-bezier(.2,1.6,.4,1) both;filter:drop-shadow(0 0 ${P(8)} var(--rc))}
.go-place{position:relative;display:flex;align-items:baseline;gap:${P(3)};animation:rise .5s .15s both}
.go-place b{font-size:${P(40)};line-height:${P(40)};color:var(--rc);text-shadow:0 ${P(3)} 0 var(--ink)}
.go-place span{font-size:${P(20)};line-height:${P(20)};color:var(--tx2)}
.go-sub{color:var(--tx2);letter-spacing:${P(1)};animation:rise .5s .25s both}
.go-card{width:100%;max-width:${P(300)};display:flex;flex-direction:column;gap:${P(6)};animation:rise .5s .35s both}
.go-stats{display:grid;grid-template-columns:repeat(3,1fr);gap:${P(3)}}
.go-stat{${frame('inset', F.inset)}display:flex;flex-direction:column;align-items:center;gap:${P(4)};padding:${P(2)} 0}
.go-stat b{color:#fff}
.go-team{display:flex;flex-wrap:wrap;gap:${P(3)};justify-content:center}
.go-u{position:relative;box-shadow:0 0 0 ${P(1)} var(--ink),0 0 0 ${P(2)} color-mix(in srgb,var(--hc) 60%,#2e2659)}
.go-actions{display:flex;gap:${P(5)};width:100%;max-width:${P(300)};animation:rise .5s .45s both}
.go-actions .btn{flex:1}

/* ---------------------------------------------------------------- legendary title */
.ltitle{position:absolute;left:0;right:0;top:30%;display:flex;flex-direction:column;align-items:center;gap:${P(6)};pointer-events:none;z-index:30}
.lt-band{position:absolute;left:0;right:0;top:${P(-22)};bottom:${P(-18)};background:linear-gradient(180deg,transparent,rgba(7,6,13,.88) 22%,rgba(7,6,13,.88) 78%,transparent);transform:scaleX(0);animation:band .45s cubic-bezier(.7,0,.2,1) forwards;overflow:hidden}
@keyframes band{to{transform:none}}
.lt-glow{position:absolute;inset:0;background:radial-gradient(ellipse 60% 70% at 50% 50%,color-mix(in srgb,var(--lc) 45%,transparent),transparent 70%);animation:glowpulse 1.2s steps(4) infinite}
.lt-scan{position:absolute;inset:0;background:repeating-linear-gradient(180deg,rgba(255,255,255,.04) 0 ${P(1)},transparent ${P(1)} ${P(3)})}
.lt-band::before,.lt-band::after{content:'';position:absolute;left:0;right:0;height:${P(1)};background:linear-gradient(90deg,transparent,var(--lc) 30%,#fff 50%,var(--lc) 70%,transparent)}
.lt-band::before{top:22%}.lt-band::after{bottom:22%}
.lt-kicker{position:relative;display:flex;align-items:center;gap:${P(5)};color:var(--lc);letter-spacing:${P(3)};animation:fadein .3s .2s both}
.lt-kicker i{width:${P(24)};height:${P(1)};background:var(--lc)}
.lt-name{position:relative;display:flex;flex-direction:column;align-items:center;gap:${P(2)};font-weight:700;font-size:calc(var(--px) * 10 * var(--ls));line-height:calc(var(--px) * 10 * var(--ls));letter-spacing:var(--px)}
.lt-line{display:flex;white-space:pre}
.lt-name span{display:inline-block;background:linear-gradient(180deg,#fff 0 30%,color-mix(in srgb,var(--lc) 50%,#fff) 30% 55%,var(--lc) 55% 80%,color-mix(in srgb,var(--lc) 60%,#000) 80%);-webkit-background-clip:text;background-clip:text;color:transparent;filter:drop-shadow(${P(1)} 0 0 var(--ink)) drop-shadow(${P(-1)} 0 0 var(--ink)) drop-shadow(0 ${P(-1)} 0 var(--ink)) drop-shadow(0 ${P(2)} 0 var(--ink));animation:ltin .5s cubic-bezier(.2,1.8,.4,1) both}
@keyframes ltin{0%{transform:translateY(${P(-14)}) scale(2);opacity:0}60%{opacity:1}}
.lt-sub{position:relative;display:flex;align-items:center;gap:${P(6)};color:#fff;text-shadow:0 ${P(1)} 0 var(--ink);animation:fadein .4s .6s both}
.lt-sub i{height:${P(1)};width:${P(30)};background:linear-gradient(90deg,transparent,var(--lc))}
.lt-sub i:last-child{background:linear-gradient(270deg,transparent,var(--lc))}
.ltitle.out{animation:ltout .38s cubic-bezier(.6,0,.8,.4) forwards}
@keyframes ltout{to{opacity:0;transform:scaleY(.2)}}
`;
}
