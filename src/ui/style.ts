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
@font-face{font-family:'Aether Rune';src:url(/fonts/aether-rune.ttf);font-display:block}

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
.fit{white-space:nowrap;overflow-x:clip;overflow-y:visible;min-width:0;max-width:100%}
.fit.fit-s{font-size:${P(10)}!important;letter-spacing:0!important}
.fit.fit-xs{font-family:'Aether Mini',monospace!important;font-weight:400!important}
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
.hud::before{content:'';position:absolute;left:0;right:0;top:0;height:calc(var(--sat) + ${P(34)});background:linear-gradient(180deg,rgba(9,7,20,.6),rgba(9,7,20,0));pointer-events:none;transition:opacity .3s}
.hud:not(.plan)::before{opacity:0}
.topbar{position:absolute;top:calc(var(--sat) + ${P(3)});left:calc(var(--sal) + ${P(3)});right:calc(var(--sar) + ${P(3)});max-width:${P(420)};margin:0 auto;height:${P(22)};display:flex;align-items:center;justify-content:space-between;gap:${P(4)};pointer-events:none;transition:opacity .25s,transform .25s}
.hud:not(.plan) .topbar{opacity:0;transform:translateY(${P(-8)});pointer-events:none}
.hud.plan .topbar>*{pointer-events:auto}
.gear{min-width:${P(22)};min-height:${P(22)}}
.hpc{display:flex;align-items:center;gap:${P(3)};min-width:${P(22)};justify-content:flex-end}
.hp{height:${P(20)};padding:0 ${P(4)} 0 ${P(2)};gap:${P(3)}}
.hp b{font-weight:700;min-width:${P(15)};text-align:right}
.streak{display:flex;align-items:center;gap:${P(1)};font-weight:700}
.streak.win b{color:#ffb35c}.streak.loss b{color:#8fd0ff}
/* round timeline: past results, this round, upcoming; special augment rounds are gems */
.tl{display:flex;align-items:center;gap:${P(3)};height:${P(18)};padding:0 ${P(4)};${frame('chip', F.chip)}}
.tl i{display:block;width:${P(5)};height:${P(5)};transform:rotate(45deg);flex:none;box-shadow:0 0 0 ${P(1)} var(--ink)}
.tl-p.win{background:#5fe08a}.tl-p.loss{background:#ff4f6a}.tl-p.draw{background:#8a80aa}
.tl-f{background:#2e2659}
.tl-f.sp{background:var(--ac);width:${P(6)} !important;height:${P(6)} !important;box-shadow:0 0 0 ${P(1)} var(--ink),0 0 ${P(3)} var(--ac) !important;animation:glowpulse 1.4s steps(4) infinite}
.tl-now{min-width:${P(14)};height:${P(12)};padding:0 ${P(2)};display:grid;place-items:center;background:#f1ecff;color:var(--ink);font-weight:700;box-shadow:0 0 0 ${P(1)} var(--ink),0 ${P(1)} 0 ${P(1)} var(--ink)}
.tl-now.sp{background:var(--ac)}

/* rails (plan only): synergies left, standings right */
.rail{position:absolute;top:calc(var(--sat) + ${P(29)});display:flex;flex-direction:column;gap:${P(2)};transition:opacity .25s,transform .25s}
.hud:not(.plan) .rail{opacity:0;pointer-events:none;transform:translateY(${P(-6)})}
.traits{left:calc(var(--sal) + ${P(3)})}
.trait{${frame('chip', F.chip)}pointer-events:auto;display:flex;align-items:center;gap:${P(2)};height:${P(17)};padding:0 ${P(4)} 0 0;min-width:${P(40)};transition:transform .12s}
.trait.on{${frame('chipOn', F.chipOn)}}
.hexb{width:${P(15)};height:${P(15)};display:grid;place-items:center;background:var(--ink1);clip-path:polygon(50% 0,100% 25%,100% 75%,50% 100%,0 75%,0 25%);flex:none}
.trait.on .hexb{background:color-mix(in srgb,var(--cc) 30%,#0d0a18)}
.trait.hi .hexb{background:color-mix(in srgb,var(--cc) 55%,#0d0a18)}
.trait.max .hexb{animation:glowpulse 1.4s steps(4) infinite}
@keyframes glowpulse{50%{filter:brightness(1.5)}}
.tr-n{font-weight:700;color:var(--tx)}
.tr-next{color:var(--tx3)}
.trait:not(.on) .tr-n{color:var(--tx3)}
.traits.previewing .trait:not(.pv){opacity:.45}
.trait.pv{transform:translateX(${P(2)})}
.trait.pv .tr-n{color:var(--green)}
.trait.up{filter:drop-shadow(0 0 ${P(2)} var(--cc))}
.trait.up .tr-n{color:#fff}
.trait.rx{margin-top:${P(2)}}
.trait.rx .hexb{background:color-mix(in srgb,var(--cc) 28%,#0d0a18)}
.rx-n{color:var(--cc);padding-right:${P(1)}}
.stand{right:calc(var(--sar) + ${P(3)});pointer-events:auto;${frame('glass', F.glass)}padding:${P(1)};gap:${P(2)}}
.srow{display:flex;align-items:center;gap:${P(2)};height:${P(5)}}
.sav{width:${P(5)};height:${P(5)};background:var(--pc);box-shadow:0 0 0 ${P(1)} var(--ink);flex:none}
.srow.me .sav{box-shadow:0 0 0 ${P(1)} #fff}
.srow.dead{opacity:.35}.srow.dead .sav{background:#3b3170}
.sbar{width:${P(22)};height:${P(3)};background:#2a1630;flex:none}
.sbar i{display:block;height:100%;background:#4fd189}
.srow.me .sbar i{background:var(--gold)}

/* ---------------------------------------------------------------- battle (minimal) */
.bvs{position:absolute;top:calc(var(--sat) + ${P(4)});left:50%;transform:translate(-50%,${P(-10)});display:flex;align-items:center;gap:${P(4)};opacity:0;transition:opacity .3s,transform .3s;pointer-events:none}
.hud.battle .bvs{opacity:1;transform:translate(-50%,0)}
@media (min-aspect-ratio:4/3){.bvs{left:calc(var(--sal) + ${P(8)});transform:translate(0,${P(-10)})}.hud.battle .bvs{transform:none}}
.binsp{position:absolute;top:calc(var(--sat) + ${P(31)});left:50%;transform:translate(-50%,${P(-6)});width:${P(128)};padding:${P(5)};display:flex;flex-direction:column;gap:${P(3)};opacity:0;pointer-events:none;transition:opacity .18s,transform .18s,filter .3s}
.binsp.on{opacity:1;transform:translate(-50%,0)}
.binsp.dead{filter:grayscale(1) brightness(.75)}
.bi-head{display:flex;align-items:center;gap:${P(4)}}
.bi-face{width:${P(22)};height:${P(22)};box-shadow:0 0 0 ${P(1)} var(--tc);background:rgba(0,0,0,.35);flex:none}
.bi-face canvas{width:100%;height:100%;display:block;image-rendering:pixelated}
.bi-n{display:flex;flex-direction:column;gap:${P(3)};flex:1;min-width:0}
.bi-n b{color:#fff;white-space:nowrap}
.bi-st{display:flex;gap:${P(1)}}
.bi-side{color:var(--tc);align-self:flex-start}
.bi-bar{position:relative;height:${P(8)};background:rgba(16,12,30,.85);box-shadow:0 0 0 ${P(1)} var(--ink)}
.bi-bar i{position:absolute;left:0;top:0;bottom:0;background:linear-gradient(180deg,#b6ffa8 0 ${P(2)},#3ec85a ${P(2)});transition:width .12s}
.binsp.foe .bi-bar.hp i{background:linear-gradient(180deg,#ffb0a8 0 ${P(2)},#e2404a ${P(2)})}
.bi-bar em{position:absolute;right:0;top:0;bottom:0;background:rgba(236,242,255,.8)}
.bi-bar.mp i{background:linear-gradient(180deg,#a8d4ff 0 ${P(2)},#3a7cff ${P(2)})}
.bi-bar span{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;color:#fff;text-shadow:${P(1)} ${P(1)} 0 #000}
.bi-stats{color:#d8d0ff;white-space:nowrap}
.bi-augs{display:flex;gap:${P(2)};flex-wrap:wrap}
.bi-fx{display:flex;gap:${P(2)};flex-wrap:wrap}
.bi-fx:empty{display:none}
.bi-tag{color:var(--sc);padding:${P(1)} ${P(2)};box-shadow:inset 0 0 0 ${P(1)} color-mix(in srgb,var(--sc) 50%,#0d0a18);background:color-mix(in srgb,var(--sc) 14%,#0d0a18)}
.vs-c{min-width:${P(16)};height:${P(14)};padding:0 ${P(3)};display:grid;place-items:center;font-weight:700;color:#fff;background:color-mix(in srgb,var(--pc) 35%,#0d0a18);box-shadow:inset 0 ${P(-2)} 0 var(--pc),0 0 0 ${P(1)} var(--ink)}
.vs-c.me{box-shadow:inset 0 ${P(-2)} 0 #8fe0ff,0 0 0 ${P(1)} var(--ink);background:#1d2a4a}
.vs-name{position:absolute;top:100%;left:50%;transform:translateX(-50%);margin-top:${P(3)};white-space:nowrap;text-shadow:${P(1)} 0 0 var(--ink),${P(-1)} 0 0 var(--ink),0 ${P(1)} 0 var(--ink),0 ${P(-1)} 0 var(--ink)}
.speed{position:absolute;right:calc(var(--sar) + ${P(3)});bottom:calc(var(--sab) + ${P(3)});min-width:${P(36)};min-height:${P(18)};gap:${P(2)};padding:0 ${P(3)};opacity:0;transform:translateY(${P(10)});transition:opacity .3s,transform .3s;pointer-events:none}
.hud.battle .speed{opacity:.9;transform:none;pointer-events:auto}

/* ---------------------------------------------------------------- dock */
.dock{position:absolute;left:0;right:0;bottom:var(--sab);margin:0 auto;width:calc(var(--px) * var(--dw));transition:transform .35s cubic-bezier(.3,1.3,.5,1),opacity .25s}
.hud:not(.plan) .dock{transform:translateY(calc(100% + var(--sab) + ${P(20)}));opacity:0;pointer-events:none}
.dock-top{position:relative;height:${P(24)};display:flex;align-items:flex-end;justify-content:space-between;padding:0 ${P(3)} ${P(2)}}
.dock-body{position:relative;padding:0;pointer-events:auto}
.dock.locked .dock-body{${frame('chipOn', F.chipOn)}}
.econ{display:flex;gap:${P(3)};height:${P(22)};margin-bottom:${P(4)}}
.econ .btn{min-height:0;height:100%}
.cost{display:flex;align-items:center;gap:${P(1)};color:var(--gold)}
.cost b{font-weight:700}
.lvlb{flex:1;min-width:0;justify-content:flex-start;gap:${P(3)};padding:0 ${P(3)} 0 ${P(1)}}
.lv-badge{display:flex;align-items:baseline;gap:${P(1)};color:#9ad8ff;flex:none}
.lv-badge .mini{color:#5ab0ff}
.lv-badge b{font-weight:700;color:#bff0ff}
.lv-bar{flex:1;display:flex;gap:${P(1)};height:${P(5)};min-width:0}
.lv-bar i{flex:1;background:#0a0814;box-shadow:inset 0 ${P(1)} 0 #05040a}
.lv-bar i.f{background:linear-gradient(180deg,#bff0ff 0 34%,#5ab0ff 34%);box-shadow:none}
.lv-bar.fine{gap:0}
.lvlb .upi{width:${P(9)} !important;height:${P(8)} !important}
.lvlb.maxed{filter:saturate(.6)}
.lv-max{color:var(--gold)}
.goldbox{${frame('inset', F.inset)}width:${P(50)};flex:none;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:${P(1)};padding:0}
.gold-main{display:flex;align-items:center;gap:${P(2)};color:var(--gold);height:${P(11)}}
.gold-v{font-weight:700;text-shadow:0 ${P(1)} 0 #6a3a10;min-width:${P(12)}}
.interest{display:flex;gap:${P(1)}}
.interest i{position:relative;width:${P(6)};height:${P(2)};background:#2a2250;overflow:hidden}
.interest i.f{background:var(--gold)}
.interest u{position:absolute;left:0;top:0;bottom:0;background:#8a6a2a}
.goldbox.nope{animation:nope .3s;filter:brightness(1.3) saturate(1.4)}
.rr{width:${P(38)};flex:none;gap:${P(2)};padding:0 ${P(2)}}
.lockb{width:${P(22)};flex:none}
.lockb.on{${frame('btnOn', F.btnOn)}}
.shop{display:flex;gap:${P(3)};justify-content:space-between}
.sellzone{position:absolute;inset:${P(-2)};display:grid;place-items:center;background:repeating-linear-gradient(135deg,rgba(255,79,106,.18) 0 ${P(4)},rgba(120,20,40,.18) ${P(4)} ${P(8)}),rgba(28,10,20,.92);box-shadow:inset 0 0 0 ${P(1)} var(--ink),inset 0 0 0 ${P(2)} #a83a4a;opacity:0;pointer-events:none;transition:opacity .12s}
.dragging-unit .sellzone{opacity:.92}
.sell-hot .sellzone{opacity:1;box-shadow:inset 0 0 0 ${P(1)} var(--ink),inset 0 0 0 ${P(2)} #ff7a8a}
.sell-in{display:flex;align-items:center;gap:${P(6)};color:#ffd0d6}
.sellv{display:flex;align-items:center;gap:${P(2)};color:var(--gold);font-size:${P(20)};line-height:${P(20)};font-weight:700}
.sell-hot .sell-in{animation:pop .25s}
@keyframes pop{50%{transform:scale(1.08)}}

/* fight: the one primary action */
.fight{${frame('gold', F.gold)}pointer-events:auto;position:relative;width:${P(96)};height:${P(22)};color:#3a1e08;display:flex;flex-direction:column;justify-content:center;align-items:stretch}
.fight:active{${frame('goldDown', F.goldDown)}}
.fight-in{display:flex;align-items:center;justify-content:center;gap:${P(3)};letter-spacing:${P(1)}}
.fight-in b{font-weight:700}
.fight .secs{min-width:${P(10)};text-align:right;opacity:.7}
.fight-bar{position:absolute;left:${P(-1)};right:${P(-1)};bottom:${P(-3)};height:${P(2)};background:rgba(58,30,8,.35)}
.fight-bar i{display:block;height:100%;width:100%;background:#7a3e10}
.fight.urgent{animation:urgent .5s steps(2) infinite}
.fight.urgent .fight-bar i{background:#c0203a}
.fight.urgent .secs{opacity:1;color:#8a1020}
@keyframes urgent{50%{filter:brightness(1.25) saturate(1.2)}}
.units{${frame('chip', F.chip)}pointer-events:auto;height:${P(18)};min-width:${P(40)};display:flex;align-items:center;justify-content:center;gap:${P(2)};padding:0 ${P(3)};color:var(--tx2)}
.units b{font-weight:700;color:var(--tx)}
.units.can{${frame('chipOn', F.chipOn)}color:var(--gold);animation:blink 1s steps(2) infinite}
.units.can b{color:var(--gold)}
.units.nope{animation:nope .3s;filter:hue-rotate(-40deg) saturate(2)}
@keyframes blink{50%{opacity:.6}}
.undo{min-width:${P(40)};min-height:${P(18)};height:${P(18)};opacity:0;pointer-events:none;transform:translateY(${P(4)});transition:opacity .15s,transform .15s}
.undo.show{opacity:1;pointer-events:auto;transform:none}

/* shop cards */
.card{position:relative;width:calc(var(--px) * var(--cw));height:calc(var(--px) * var(--ch));pointer-events:auto;touch-action:none;background:#100c1e;transition:transform .12s,filter .15s}
.card::after{content:'';position:absolute;inset:0;pointer-events:none;z-index:3}
.card.empty{background:repeating-linear-gradient(135deg,rgba(59,49,112,.25) 0 ${P(2)},transparent ${P(2)} ${P(5)});box-shadow:inset 0 0 0 ${P(1)} #251f48;pointer-events:none}
.card-art{position:absolute;left:${P(2)};top:${P(2)};right:${P(2)};overflow:hidden}
.card-foot{position:absolute;left:${P(2)};right:${P(2)};bottom:${P(2)};height:${P(12)};background:linear-gradient(180deg,color-mix(in srgb,var(--tc) 40%,#100c1e) 0 ${P(1)},color-mix(in srgb,var(--tc) 22%,#100c1e) ${P(1)});display:flex;align-items:center;justify-content:center;padding:0 ${P(1)}}
.card-name{white-space:nowrap;overflow:hidden;text-shadow:0 ${P(1)} 0 var(--ink)}
.card-cost{position:absolute;right:${P(2)};top:${P(2)};z-index:4;min-width:${P(9)};height:${P(9)};display:grid;place-items:center;font-weight:700;color:#3a1e08;background:var(--gold);box-shadow:0 0 0 ${P(1)} var(--ink),inset 0 ${P(1)} 0 #fff0b0,inset 0 ${P(-1)} 0 #c47a1c;line-height:${P(9)}}
.card-cls{position:absolute;left:${P(1)};top:${P(1)};display:flex;flex-direction:column;gap:0}
.card-cls .cc{display:block;line-height:0}
.card-cls .cc.hot{background:color-mix(in srgb,var(--cc) 30%,#100c1e);box-shadow:0 0 0 ${P(1)} var(--cc),0 0 ${P(4)} var(--cc);animation:clshot 1.2s steps(6) infinite}
@keyframes clshot{50%{box-shadow:0 0 0 ${P(1)} var(--cc),0 0 ${P(1)} var(--cc)}}
.card-copies{position:absolute;left:0;right:0;bottom:${P(16)};z-index:4;display:flex;justify-content:center}
.copies{display:flex;align-items:center;gap:${P(2)}}
.copies i{width:${P(4)};height:${P(4)};transform:rotate(45deg);background:#2a2250;box-shadow:0 0 0 ${P(1)} var(--ink)}
.copies i.f{background:var(--gold)}
.fuse-b{display:block;padding:${P(1)} ${P(2)};background:var(--gold);color:#3a1e08;font-weight:700;box-shadow:0 0 0 ${P(1)} var(--ink);animation:glowpulse 1s steps(4) infinite}
.card.fuse3 .fuse-b{background:var(--cyan)}
.card.fuse::before{content:'';position:absolute;inset:${P(-2)};z-index:5;pointer-events:none;box-shadow:0 0 0 ${P(1)} var(--gold),0 0 ${P(6)} var(--gold);animation:fuseglow 1s steps(4) infinite}
.card.fuse3::before{box-shadow:0 0 0 ${P(1)} var(--cyan),0 0 ${P(6)} var(--cyan)}
@keyframes fuseglow{50%{opacity:.45}}
.card.poor{filter:grayscale(.8) brightness(.6)}
.card.poor .card-cost{background:#6a5a7a;color:#2a2250}
.dock.locked .card::before{content:'';position:absolute;left:0;right:0;top:${P(-1)};height:${P(2)};z-index:5;background:repeating-linear-gradient(90deg,var(--gold) 0 ${P(3)},#8a6a2a ${P(3)} ${P(5)})}
.card.press{transform:translateY(${P(1)}) scale(.97)}
.card.lifted{opacity:.35}
.card.deal{animation:deal .32s cubic-bezier(.2,1.3,.4,1) both}
@keyframes deal{from{transform:translateY(${P(16)}) rotateX(80deg);opacity:0}}
.nope{animation:nope .3s}
@keyframes nope{25%{transform:translateX(${P(-2)})}75%{transform:translateX(${P(2)})}}
.card-shine{position:absolute;inset:${P(2)};pointer-events:none;background:linear-gradient(110deg,transparent 0 45%,rgba(255,255,255,.18) 45% 50%,transparent 50%);background-size:250% 100%;background-position:150% 0;animation:shine 5s steps(20) infinite;z-index:2}
.card.c4 .card-shine,.card.c5 .card-shine{animation-duration:3.2s;background-image:linear-gradient(110deg,transparent 0 44%,rgba(255,255,255,.28) 44% 49%,transparent 49%)}
${cards}
.ghost{position:fixed;left:0;top:0;pointer-events:none;z-index:40;margin:calc(var(--px) * (var(--cw) + 14) * -1) 0 0 calc(var(--px) * var(--cw) / -2);padding:${P(2)};background:#100c1e;filter:drop-shadow(0 ${P(4)} 0 rgba(7,6,13,.5))}
.ghost::after{content:'';position:absolute;inset:0}
.ghost.hide{opacity:0}

/* selection pill (tap a hero) */
.selbar{position:absolute;left:0;top:0;display:flex;gap:${P(2)};opacity:0;pointer-events:none;transition:opacity .12s}
.selbar.show{opacity:1;pointer-events:auto;animation:toastin .18s cubic-bezier(.2,1.4,.4,1)}
.selbar .btn{min-height:${P(18)};height:${P(18)}}
.sb-info{min-width:${P(20)}}
.sb-sell{padding:0 ${P(4)} 0 ${P(2)};gap:${P(2)};color:var(--gold)}
.sb-sell.armed{${frame('danger', F.danger)}color:#ffd0d6;padding:0 ${P(5)}}

/* coach hints (first run) */
.coach{position:absolute;left:0;top:0;padding:${P(3)} ${P(5)};background:#f1ecff;color:var(--ink);font-weight:700;box-shadow:0 0 0 ${P(1)} var(--ink),0 ${P(2)} 0 ${P(1)} rgba(7,6,13,.6);opacity:0;pointer-events:none;white-space:nowrap;transition:opacity .2s;--ax:50%}
.coach.show{opacity:1;animation:coach 1s steps(2) infinite}
.coach i{position:absolute;top:100%;left:var(--ax);margin-left:${P(-4)};width:${P(8)};height:${P(5)};background:#f1ecff;clip-path:polygon(0 0,100% 0,50% 100%)}
@keyframes coach{50%{margin-top:${P(-2)}}}

/* toasts + floating text */
.toasts{position:absolute;left:0;right:0;top:calc(var(--sat) + ${P(32)});display:flex;flex-direction:column;align-items:center;gap:${P(2)};pointer-events:none}
.toast{${frame('glass', F.glass)}padding:0 ${P(5)};height:${P(17)};display:flex;align-items:center;animation:toastin .22s cubic-bezier(.2,1.4,.4,1);transition:opacity .3s,transform .3s}
.toast.bad{color:#ffb0bb}.toast.good{color:var(--gold)}
.toast.out{opacity:0;transform:translateY(${P(-6)})}
.toast.bump{animation:pop .2s}
@keyframes toastin{from{transform:translateY(${P(8)}) scale(.9);opacity:0}}
.fxlayer{position:absolute;inset:0;pointer-events:none}
.float{position:absolute;transform:translate(-50%,-50%);font-weight:700;font-size:${P(20)};line-height:${P(20)};white-space:nowrap;text-shadow:${P(1)} 0 0 var(--ink),${P(-1)} 0 0 var(--ink),0 ${P(1)} 0 var(--ink),0 ${P(-1)} 0 var(--ink),0 ${P(2)} 0 var(--ink);animation:floatup 1.1s cubic-bezier(.2,1.2,.4,1) forwards}
.float.goldf{color:var(--gold)}
.float.lvlf{color:#9ad8ff;font-size:${P(10)};line-height:${P(10)}}
.float.star2{color:var(--gold);font-size:${P(30)};line-height:${P(30)}}
.float.star3{color:var(--cyan);font-size:${P(30)};line-height:${P(30)}}
.float.augf{font-family:'Aether Rune',monospace;font-weight:400;font-size:${P(10)};line-height:${P(11)};color:#fff}
@keyframes floatup{0%{transform:translate(-50%,-30%) scale(.4);opacity:0}15%{transform:translate(-50%,-70%) scale(1.15);opacity:1}30%{transform:translate(-50%,-80%) scale(1)}80%{opacity:1}100%{transform:translate(-50%,-160%);opacity:0}}
.pulse{animation:pulse .5s steps(5)}
@keyframes pulse{30%{filter:brightness(1.8)}}

/* rune callouts (special names, titles, banners) + kicker lines */
.callouts{position:absolute;inset:0;pointer-events:none;z-index:15}
.callout{position:absolute;left:0;top:0;will-change:transform}
.callout canvas{display:block}
.kicker{position:absolute;left:0;right:0;margin-top:${P(22)};text-align:center;letter-spacing:${P(2)};pointer-events:none;text-shadow:${P(1)} 0 0 var(--ink),${P(-1)} 0 0 var(--ink),0 ${P(1)} 0 var(--ink),0 ${P(-1)} 0 var(--ink);animation:kick 1.6s steps(8) forwards}
@keyframes kick{0%{opacity:0;transform:translateY(${P(4)})}15%{opacity:1;transform:none}80%{opacity:1}100%{opacity:0}}
.rune-t{font-family:'Aether Rune',monospace;font-weight:400}

/* ---------------------------------------------------------------- sheets */
.sheets{position:absolute;inset:0;pointer-events:none;z-index:20}
.sheet-wrap{position:absolute;inset:0;pointer-events:auto}
.sheet-wrap.out{pointer-events:none}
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
.tag.elem{padding:0 ${P(3)}}
.hero-row{display:flex;gap:${P(5)};align-items:center}
.stars{display:flex;gap:${P(1)}}
.costpill{display:flex;align-items:center;gap:${P(1)};color:var(--gold)}
.role{color:var(--tx3)}
.owned{color:var(--gold)}
.stats-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:${P(2)}}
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
.sav.big{width:${P(16)};height:${P(16)};display:flex;align-items:center;justify-content:center}
.sav.big b{color:var(--ink)}
.st-mid{flex:1;display:flex;flex-direction:column;gap:${P(4)};min-width:0}
.st-top{display:flex;justify-content:space-between;align-items:baseline}
.sbar.wide{width:100%}
.st-team{display:flex;gap:${P(3)};flex-wrap:wrap;padding-bottom:${P(2)}}
.st-u{position:relative;width:${P(14)};height:${P(14)};box-shadow:0 0 0 ${P(1)} var(--tc);background:rgba(0,0,0,.35)}
.st-u canvas{width:100%;height:100%;display:block;image-rendering:pixelated}
.st-u i{position:absolute;left:50%;bottom:${P(-2)};transform:translateX(-50%);height:${P(2)};background:#ffd45a;box-shadow:0 0 0 ${P(1)} var(--ink)}
.st-u i.st-s1{width:${P(2)}}.st-u i.st-s2{width:${P(5)}}.st-u i.st-s3{width:${P(8)};background:#8ff4ff}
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
.logo.sm{width:${P(232)};max-width:100%;height:auto;aspect-ratio:232/76;margin:0 auto}
.sheet.credits .sheet-body{align-items:stretch}

/* ---------------------------------------------------------------- result banner */
.result{position:absolute;inset:0;pointer-events:auto}
.res-glow{position:absolute;left:0;right:0;top:calc(var(--ry) - ${P(60)});height:${P(120)};background:radial-gradient(ellipse 60% 50% at 50% 50%,rgba(7,6,13,.7),rgba(7,6,13,0) 70%);opacity:0;transition:opacity .3s}
.result.in .res-glow{opacity:1}
.result.out{opacity:0;transition:opacity .25s}
.res-facts{position:absolute;left:0;right:0;top:calc(var(--ry) + ${P(26)});display:flex;justify-content:center;gap:${P(10)};animation:rise .4s .5s cubic-bezier(.2,1.2,.4,1) both}
.rf{display:flex;align-items:center;gap:${P(3)};font-weight:700;text-shadow:${P(1)} 0 0 var(--ink),${P(-1)} 0 0 var(--ink),0 ${P(1)} 0 var(--ink),0 ${P(-1)} 0 var(--ink),0 ${P(2)} 0 var(--ink)}
.rf b{font-size:${P(20)};line-height:${P(20)}}
.res-top{position:absolute;left:50%;top:calc(var(--ry) + ${P(52)});transform:translateX(-50%);display:flex;flex-direction:column;gap:${P(3)};width:${P(150)}}
.rt{display:flex;align-items:center;gap:${P(4)};animation:rise .35s var(--d) cubic-bezier(.2,1.2,.4,1) both}
.rt-face{flex:none;width:${P(20)};height:${P(20)};background:#100c1e;box-shadow:0 0 0 ${P(1)} var(--ink),0 0 0 ${P(2)} var(--hc);overflow:hidden;display:grid;place-items:center}
.rt-face canvas{display:block}
.rt-bar{flex:1;height:${P(6)};background:rgba(16,12,30,.75);box-shadow:0 0 0 ${P(1)} var(--ink)}
.rt-bar i{display:block;height:100%;width:calc(var(--w) * 100%);background:linear-gradient(180deg,#ffe6a0 0 ${P(2)},#ff9a3a ${P(2)});transform-origin:left;animation:rtgrow .5s calc(var(--d) + .1s) ease-out both}
@keyframes rtgrow{from{transform:scaleX(0)}}
.rt-n{min-width:${P(26)};text-align:right;font-weight:700;text-shadow:${P(1)} 0 0 var(--ink),${P(-1)} 0 0 var(--ink),0 ${P(1)} 0 var(--ink),0 ${P(-1)} 0 var(--ink)}
.rf.gold b{color:var(--gold)}
.rf.hp.hurt b{color:#ffb0bb}
.rf-d{color:var(--red)}
.rf.streak.win b{color:#ffb35c}.rf.streak.loss b{color:#8fd0ff}

/* ---------------------------------------------------------------- augments */
.aug{position:absolute;inset:0;pointer-events:none}
.aug.pick{pointer-events:auto;display:flex;flex-direction:column;padding:calc(var(--sat) + ${P(8)}) 0 max(14vh, ${P(8)})}
.aug.pick>.aug-head{margin-top:auto}
.aug.pick>.aug-foot{margin-bottom:auto}
.aug-scrim{position:absolute;inset:0;background:rgba(7,6,13,.72);background-image:repeating-conic-gradient(rgba(7,6,13,.35) 0 25%,transparent 0 50%);background-size:${P(2)} ${P(2)};animation:fadein .3s both}
.aug.t-legendary .aug-scrim{background-color:rgba(30,8,14,.78)}
@keyframes fadein{from{opacity:0}}
.aug-head{position:relative;margin:calc(var(--sat) + ${P(14)}) auto 0;display:flex;flex-direction:column;align-items:center;gap:${P(5)};text-align:center;animation:drop .5s cubic-bezier(.2,1.3,.4,1) both}
.aug-title{font-size:${P(20)};line-height:${P(20)};color:#fff;text-shadow:0 ${P(2)} 0 var(--ink)}
.aug-head.special .aug-title{font-size:${P(20)};color:var(--ac);text-shadow:0 ${P(2)} 0 var(--ink),0 0 ${P(8)} var(--ac)}
.aug.t-legendary .aug-head.special .aug-title{background:linear-gradient(90deg,#ffe08a,#ff8a3d,#ff2d55,#ff8a3d,#ffe08a);background-size:200% 100%;-webkit-background-clip:text;background-clip:text;color:transparent;text-shadow:none;filter:drop-shadow(0 ${P(2)} 0 var(--ink));animation:foilx 2.4s linear infinite}
@keyframes foilx{to{background-position:-200% 0}}
.aug-kicker{color:var(--tx2);letter-spacing:${P(3)}}
.aug-title.rune-t{font-weight:400;font-size:${P(20)};line-height:${P(24)};letter-spacing:0;max-width:calc(100vw - ${P(16)});white-space:normal;text-align:center}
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
.aug-foot.deal{opacity:0;visibility:hidden;animation:footin .3s ease-out .95s forwards}
@keyframes footin{from{opacity:0;visibility:visible;transform:translateY(${P(4)})}to{opacity:1;visibility:visible;transform:none}}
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
.go-stats{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:${P(3)}}
.go-stat{${frame('inset', F.inset)}display:flex;flex-direction:column;align-items:center;gap:${P(4)};padding:${P(2)} 0}
.go-stat b{color:#fff}
.go-team{display:flex;flex-wrap:wrap;gap:${P(3)};justify-content:center}
.go-u{position:relative;box-shadow:0 0 0 ${P(1)} var(--ink),0 0 0 ${P(2)} color-mix(in srgb,var(--hc) 60%,#2e2659)}
.go-actions{display:flex;gap:${P(5)};width:100%;max-width:${P(300)};animation:rise .5s .45s both}
.go-actions .btn{flex:1}

`;
}
