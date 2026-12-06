/**
 * Draft screen (experimental mode): five picks, one at a time, each from
 * three cards dealt face down over the arena and flipped with a reveal
 * (aura, flash, sparks; exalted cards add embers and a bigger sting). The
 * chosen card flies into the warband bar; the others burn away. After the
 * last pick the warband lines up, then the heroes are summoned onto the field.
 *
 * Everything is authored in art pixels (see ui/core). Card art and the rune
 * sigil are drawn at art resolution; hero sprites are cut from the atlases.
 */
import { h, clear, U } from './core';
import { icon } from './icons';
import { frameURL, INK, lighten, darken, hex2rgb, type FrameSpec } from './art';
import { sheet, hasSheet } from '../render/sprites';
import { HEROES, type HeroId } from '../data/heroes';
import { CLASSES, CLASS_IDS, BREAKS, tierFor, type ClassId } from '../data/classes';
import { DRAFT_PICKS, perCard, countsWith, type DraftCard, type DraftUnit } from '../game/draft';
import type { Game } from '../game/game';
import type { Sheets } from './sheets';
import { RuneText, runeWidth } from './typer';
import { sfx } from '../audio/sfx';
import { buzz } from './settings';

const P = (n: number) => `calc(var(--px) * ${n})`;
const COST = ['#9aa7bd', '#4fd189', '#3fa2ff', '#c46bff', '#ffb02e'];
const costCol = (c: number) => COST[c - 1] ?? '#ffffff';
const PICK_NAMES = ['First Pick', 'Second Pick', 'Third Pick', 'Fourth Pick', 'Final Pick'];
const BAYER = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]];

export interface DraftHost {
  game: Game;
  sheets: Sheets;
  fast: boolean;
  openPause(): void;
  /** the warband is complete and the player pressed on: the run's round 1 starts */
  done(): void;
}

type RGB = [number, number, number];
const lerp3 = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

// ------------------------------------------------------------------ art
function artCanvas(aw: number, ah: number) {
  const k = U.k;
  const cv = document.createElement('canvas');
  cv.width = Math.max(1, aw * k);
  cv.height = Math.max(1, ah * k);
  cv.style.width = P(aw);
  cv.style.height = P(ah);
  cv.className = 'pxc';
  const g = cv.getContext('2d')!;
  g.imageSmoothingEnabled = false;
  return { cv, g, k };
}

/**
 * Draws heroes full-body (idle card frame) bottom-aligned at centre fractions. One shared scale
 * for every hero, so they keep their true relative sizes (a frog stays smaller than a minotaur);
 * only a hero too tall for the space is stepped down to fit.
 */
const REF_H = 84;
function drawHeroes(g: CanvasRenderingContext2D, k: number, aw: number, ah: number, list: { hero: HeroId; cx: number; dim?: number }[], foot = 3, maxH = ah) {
  const room = (maxH - foot) * k;
  const shared = Math.max(1, Math.floor(room / REF_H));
  for (const { hero, cx, dim } of list) {
    if (!hasSheet(hero)) continue;
    const sh = sheet(hero);
    const rc = sh.meta.card ?? sh.meta.portrait;
    const ps = Math.max(1, Math.min(shared, Math.floor(room / rc[3]), Math.floor((aw * k) / rc[2])));
    const dw = rc[2] * ps, dh = rc[3] * ps;
    const x = Math.round(aw * k * cx - dw / 2);
    const y = Math.round((ah - foot) * k - dh);
    if (dim) g.filter = `brightness(${dim})`;
    g.drawImage(sh.img, rc[0], rc[1], rc[2], rc[3], x, y, dw, dh);
    g.filter = 'none';
  }
}

/** card art: dithered night glow in the heroes' colours, god-rays, a floor and the hero(es) */
function cardArt(units: DraftUnit[], aw: number, ah: number) {
  const { cv, g, k } = artCanvas(aw, ah);
  const sm = document.createElement('canvas');
  sm.width = aw;
  sm.height = ah;
  const sg = sm.getContext('2d')!;
  const img = sg.createImageData(aw, ah);
  const a = HEROES[units[0].hero], b = HEROES[units[units.length - 1].hero];
  const cA = hex2rgb(a.color) as RGB, cB = hex2rgb(b.color2) as RGB, cA2 = hex2rgb(a.color2) as RGB;
  const top: RGB = [12, 9, 26], low: RGB = lerp3([26, 20, 48], cB, 0.18);
  const floorY = Math.round(ah * 0.84);
  for (let y = 0; y < ah; y++) for (let x = 0; x < aw; x++) {
    const bay = BAYER[y & 3][x & 3] / 16;
    let c = lerp3(top, low, Math.floor((y / ah) * 6 + bay) / 6);
    // halo behind the hero
    const dx = (x - aw / 2) / (aw * 0.62), dy = (y - ah * 0.58) / (ah * 0.6);
    const r = Math.sqrt(dx * dx + dy * dy);
    const t = Math.floor(Math.max(0, 1 - r) * 5 + bay * 0.95) / 5;
    c = lerp3(c, lerp3(cA2, cA, t), t * 0.62);
    // god-rays from above
    const ang = Math.atan2(x - aw / 2, y + ah * 0.35);
    const ray = Math.cos(ang * 22) > 0.86 && y < floorY ? 1 : 0;
    if (ray) c = lerp3(c, cA, (0.16 * (1 - y / ah)) * (bay < 0.5 ? 1 : 0.4));
    // floor slab with a lit rim
    if (y >= floorY) {
      const fx = (x - aw / 2) / (aw * 0.5), fy = (y - floorY - 2) / 4;
      const lit = fx * fx + fy * fy < 1;
      c = y === floorY ? lerp3([40, 32, 74], cA, 0.35) : lerp3([18, 14, 34], cA2, lit ? 0.22 : 0.06);
      if (lit && y > floorY + 1 && ((x + y) & 1)) c = lerp3(c, [8, 6, 16], 0.35);
    }
    const i = (y * aw + x) * 4;
    img.data[i] = c[0]; img.data[i + 1] = c[1]; img.data[i + 2] = c[2]; img.data[i + 3] = 255;
  }
  // a few stars in the sky
  let s = units.reduce((n, u) => n * 31 + u.hero.charCodeAt(0) + u.hero.length, 7);
  const rnd = () => ((s = (s * 1103515245 + 12345) >>> 0) / 4294967296);
  for (let n = 0; n < Math.round(aw * ah / 260); n++) {
    const x = Math.floor(rnd() * aw), y = Math.floor(rnd() * ah * 0.5);
    const i = (y * aw + x) * 4;
    const v = rnd() < 0.3 ? 255 : 170;
    img.data[i] = v; img.data[i + 1] = v; img.data[i + 2] = Math.min(255, v + 30);
  }
  sg.putImageData(img, 0, 0);
  g.drawImage(sm, 0, 0, aw * k, ah * k);
  const list = units.length === 1
    ? [{ hero: units[0].hero, cx: 0.5 }]
    : [{ hero: units[1].hero, cx: 0.69, dim: 0.82 }, { hero: units[0].hero, cx: 0.32 }];
  drawHeroes(g, k, aw, ah, list, 3);
  return cv;
}

/** the card back: rune lattice and an engraved sigil */
function backArt(aw: number, ah: number) {
  const cv = document.createElement('canvas');
  cv.width = aw;
  cv.height = ah;
  cv.style.width = P(aw);
  cv.style.height = P(ah);
  cv.className = 'pxc';
  const g = cv.getContext('2d')!;
  const put = (x: number, y: number, c: string) => { g.fillStyle = c; g.fillRect(x, y, 1, 1); };
  g.fillStyle = '#1a1436';
  g.fillRect(0, 0, aw, ah);
  for (let y = 0; y < ah; y++) for (let x = 0; x < aw; x++) {
    if ((x + y) % 8 === 0 || (x - y + 1024) % 8 === 0) put(x, y, '#221b46');
    if ((x + y) % 8 === 4 && (x - y + 1024) % 8 === 4) put(x, y, '#3a2f70');
  }
  // inner gold filigree border
  g.fillStyle = '#7a5a22';
  g.fillRect(3, 3, aw - 6, 1); g.fillRect(3, ah - 4, aw - 6, 1); g.fillRect(3, 3, 1, ah - 6); g.fillRect(aw - 4, 3, 1, ah - 6);
  g.fillStyle = '#2a1f10';
  g.fillRect(4, 4, aw - 8, 1); g.fillRect(4, 4, 1, ah - 8);
  const cx = Math.floor(aw / 2), cy = Math.floor(ah * 0.47);
  const R = Math.floor(Math.min(aw, ah) * 0.33);
  const ring = (r: number, c: string, dash = 0) => {
    for (let a = 0; a < 720; a++) {
      const t = (a / 720) * Math.PI * 2;
      if (dash && Math.floor(a / dash) % 2) continue;
      put(Math.round(cx + Math.cos(t) * r), Math.round(cy + Math.sin(t) * r), c);
    }
  };
  ring(R + 1, '#0d0a1c');
  ring(R, '#8a6bff');
  ring(R - 1, '#4b3a99');
  ring(R - 5, '#5d4fa0', 18);
  // rune ticks
  for (let i = 0; i < 12; i++) {
    const t = (i / 12) * Math.PI * 2;
    for (let d = 2; d <= 4; d++) put(Math.round(cx + Math.cos(t) * (R - d)), Math.round(cy + Math.sin(t) * (R - d)), i % 3 ? '#8a6bff' : '#ffd45a');
  }
  // diamond + star
  const D = Math.floor(R * 0.58);
  for (let y = -D; y <= D; y++) for (let x = -D; x <= D; x++) {
    const m = Math.abs(x) + Math.abs(y);
    if (m === D) put(cx + x, cy + y, '#ffd45a');
    else if (m === D - 1) put(cx + x, cy + y, '#8a5a14');
    else if (m < D - 1) put(cx + x, cy + y, m % 3 === 0 ? '#2e2462' : '#251d52');
  }
  const S = Math.floor(D * 0.75);
  for (let i = -S; i <= S; i++) {
    const w = Math.abs(i) < 2 ? '#fff6d0' : Math.abs(i) < S * 0.5 ? '#ffd45a' : '#c47a1c';
    put(cx + i, cy, w); put(cx, cy + i, w);
  }
  put(cx - 1, cy - 1, '#fff0b0'); put(cx + 1, cy - 1, '#ffd45a'); put(cx - 1, cy + 1, '#ffd45a'); put(cx + 1, cy + 1, '#c47a1c');
  // corner gems
  for (const [x, y] of [[7, 7], [aw - 8, 7], [7, ah - 8], [aw - 8, ah - 8]]) {
    put(x, y - 1, '#ffe08a'); put(x - 1, y, '#ffd45a'); put(x, y, '#ffd45a'); put(x + 1, y, '#b06a10'); put(x, y + 1, '#8a4c14');
  }
  return cv;
}

/** the big rotating sigil behind the table, redrawn at art resolution so it stays pixel-crisp */
class Sigil {
  cv: HTMLCanvasElement;
  private g: CanvasRenderingContext2D;
  private t = 0;
  private acc = 1;
  constructor(public size: number) {
    this.cv = document.createElement('canvas');
    this.cv.width = this.cv.height = size;
    this.cv.className = 'pxc dr-sigil';
    this.cv.style.width = this.cv.style.height = P(size);
    this.g = this.cv.getContext('2d')!;
  }
  update(dt: number) {
    this.t += dt;
    this.acc += dt;
    if (this.acc < 1 / 12) return; // stepped, like the rest of the pixel animation
    this.acc = 0;
    const g = this.g, n = this.size, c = n / 2;
    g.clearRect(0, 0, n, n);
    const put = (x: number, y: number, col: string) => { g.fillStyle = col; g.fillRect(Math.round(x), Math.round(y), 1, 1); };
    const ring = (r: number, col: string, rot: number, dash: number, gap: number) => {
      const steps = Math.round(r * 7);
      for (let i = 0; i < steps; i++) {
        const a = (i / steps) * Math.PI * 2;
        if (dash && ((i + Math.floor(rot * steps / (Math.PI * 2))) % (dash + gap)) >= dash) continue;
        put(c + Math.cos(a) * r, c + Math.sin(a) * r, col);
      }
    };
    const R = n / 2 - 2;
    ring(R, '#3b3170', 0, 0, 0);
    ring(R - 3, '#5d4fa0', this.t * 0.25, 9, 3);
    ring(R * 0.72, '#3b3170', -this.t * 0.4, 5, 4);
    ring(R * 0.7, '#2a2250', 0, 0, 0);
    // orbiting runes
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2 + this.t * 0.18;
      const x = c + Math.cos(a) * (R - 9), y = c + Math.sin(a) * (R - 9);
      const col = i % 4 === 0 ? '#ffd45a' : '#8a6bff';
      put(x, y, col); put(x + 1, y, col); put(x, y + 1, col);
      if (i % 2) put(x - 1, y - 1, col);
    }
    // inner hexagram
    for (let k = 0; k < 2; k++) {
      const pts = [0, 1, 2].map((i) => {
        const a = (i / 3) * Math.PI * 2 + k * Math.PI / 3 - this.t * 0.12;
        return [c + Math.cos(a) * R * 0.66, c + Math.sin(a) * R * 0.66];
      });
      for (let i = 0; i < 3; i++) {
        const [x0, y0] = pts[i], [x1, y1] = pts[(i + 1) % 3];
        const L = Math.hypot(x1 - x0, y1 - y0);
        for (let s = 0; s < L; s += 1) put(x0 + (x1 - x0) * s / L, y0 + (y1 - y0) * s / L, '#2e2659');
      }
    }
  }
}

// ------------------------------------------------------------------ frames
function frame(key: string, f: FrameSpec, fill = true) {
  const { url, slice } = frameURL('dr:' + key + (fill ? '' : ':o'), f);
  return `border-style:solid;border-color:transparent;border-width:${P(slice)};border-image:url(${url}) ${slice}${fill ? ' fill' : ''} / ${P(slice)} / 0 stretch;`;
}
const gemDeco = (col: string, hi: string) => (g: CanvasRenderingContext2D, n: number) => {
  for (const [x, y] of [[3, 3], [n - 4, 3], [3, n - 4], [n - 4, n - 4]]) {
    g.fillStyle = INK;
    g.fillRect(x - 2, y, 5, 1); g.fillRect(x, y - 2, 1, 5); g.fillRect(x - 1, y - 1, 3, 3);
    g.fillStyle = col; g.fillRect(x, y, 1, 1); g.fillRect(x - 1, y, 1, 1); g.fillRect(x + 1, y, 1, 1); g.fillRect(x, y - 1, 1, 1); g.fillRect(x, y + 1, 1, 1);
    g.fillStyle = hi; g.fillRect(x, y - 1, 1, 1); g.fillRect(x - 1, y, 1, 1);
  }
};
const cardFrame = (c: string, gems = false): FrameSpec => ({
  rings: [{ c: INK }, { c, top: lighten(c, 0.5), bot: darken(c, 0.4) }, { c: darken(c, 0.62) }, { c: '#0f0c1d' }],
  fill: '#151127', chamfer: 3, deco: gems ? gemDeco(lighten(c, 0.25), '#ffffff') : undefined,
});
const BACK: FrameSpec = { rings: [{ c: INK }, { c: '#4a3f86', top: '#8a7ad8', bot: '#211b44' }, { c: '#0f0c1d' }], fill: '#1a1436', chamfer: 3 };
const SEL: FrameSpec = { rings: [{ c: '#fff6d0' }, { c: '#ffd45a' }, { c: 'rgba(255,212,90,.35)' }], fill: 'transparent', chamfer: 4 };
const SLOT: FrameSpec = { rings: [{ c: INK }, { c: '#0a0814', bot: '#3b3170', side: '#151127' }], fill: 'rgba(13,10,24,.9)', chamfer: 2 };

let styled = false;
export function installDraftStyle() {
  if (styled) return;
  styled = true;
  const costCss = COST.map((c, i) => `.dcard.c${i + 1} .dc-front{${frame('c' + i, cardFrame(c, i >= 3))}}.dr-slot.c${i + 1}{${frame('s' + i, cardFrame(c))}}`).join('\n');
  // 2x2 dither for scrims
  const d = document.createElement('canvas');
  d.width = d.height = 2;
  const dg = d.getContext('2d')!;
  dg.fillStyle = 'rgba(7,6,13,.55)';
  dg.fillRect(0, 0, 1, 1); dg.fillRect(1, 1, 1, 1);
  const dither = d.toDataURL();
  const el = document.createElement('style');
  el.textContent = `
.dr-screen{position:absolute;inset:0;pointer-events:auto;display:flex;flex-direction:column;align-items:center;z-index:6;opacity:0;transition:opacity .4s;overflow:hidden;touch-action:manipulation}
.dr-screen.in{opacity:1}
.dr-screen.out{opacity:0;pointer-events:none;transition:opacity .5s}
.dr-scrim{position:absolute;inset:0;background:radial-gradient(ellipse 85% 48% at 50% 46%,rgba(46,30,104,.62) 0,rgba(16,12,36,.84) 62%,rgba(7,6,13,.95) 100%)}
.dr-scrim::after{content:'';position:absolute;inset:0;background:url(${dither});background-size:${P(2)} ${P(2)};image-rendering:pixelated;opacity:.5}
.dr-sigil{position:absolute;left:50%;top:46%;transform:translate(-50%,-50%);opacity:.75;pointer-events:none}
.dr-motes{position:absolute;inset:0;pointer-events:none}
.dr-motes i{position:absolute;bottom:${P(-4)};width:${P(1)};height:${P(1)};background:#b9a6ff;box-shadow:0 0 ${P(2)} #8a6bff;animation:dr-mote 7s steps(42) infinite;opacity:0}
.dr-motes i:nth-child(3n){background:#ffd45a;box-shadow:0 0 ${P(2)} #ff9a2a;width:${P(2)};height:${P(2)}}
@keyframes dr-mote{0%{transform:translate(0,0);opacity:0}12%{opacity:.9}100%{transform:translate(${P(14)},calc(-100vh - ${P(10)}));opacity:0}}
.dr-top{position:relative;width:100%;max-width:${P(420)};padding:calc(var(--sat) + ${P(6)}) ${P(6)} 0;display:flex;flex-direction:column;align-items:center;gap:${P(2)};animation:drop .6s cubic-bezier(.2,1.4,.4,1) both}
.dr-gear{position:absolute;left:${P(6)};top:calc(var(--sat) + ${P(6)})}
.dr-kick{color:var(--tx2);letter-spacing:${P(2)};text-align:center}
.dr-kick b{color:#ff8a3d;font-weight:400}
.dr-title{display:grid;place-items:center;min-height:${P(30)}}
.dr-title canvas{display:block}
.dr-pips{display:flex;gap:${P(7)};margin-top:${P(1)}}
.dr-pips i{width:${P(7)};height:${P(7)};transform:rotate(45deg);background:#1e1838;box-shadow:inset 0 0 0 ${P(1)} var(--ink),inset 0 0 0 ${P(2)} #3b3170}
.dr-pips i.on{background:var(--gold);box-shadow:inset 0 0 0 ${P(1)} var(--ink),inset 0 0 0 ${P(2)} #fff0b0,0 0 ${P(4)} rgba(255,212,90,.6)}
.dr-pips i.cur{background:#8a6bff;animation:dr-cur .9s steps(3) infinite}
@keyframes dr-cur{50%{background:#d8ccff;box-shadow:inset 0 0 0 ${P(1)} var(--ink),0 0 ${P(5)} #8a6bff}}
.dr-mid{position:relative;flex:1;width:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:${P(8)};min-height:0}
.dr-cards{display:flex;gap:${P(6)};align-items:flex-end}
.dr-hint{color:var(--tx3);letter-spacing:${P(1)};text-align:center;transition:opacity .2s}
.dr-go{transition:opacity .18s,transform .25s cubic-bezier(.2,1.5,.4,1);min-width:${P(150)}}
.dr-go:not(.show){opacity:0;transform:translateY(${P(6)}) scale(.92);pointer-events:none}
.dr-go b{white-space:nowrap}

.dcard{position:relative;z-index:0;width:calc(var(--px) * var(--cw));height:calc(var(--px) * var(--ch));cursor:pointer;transition:transform .2s cubic-bezier(.2,1.5,.4,1),filter .2s,opacity .2s;-webkit-touch-callout:none}
.dcard.deal{animation:dc-deal .55s cubic-bezier(.2,1.25,.4,1) both}
@keyframes dc-deal{0%{transform:translateY(${P(-90)}) rotate(-10deg) scale(.6);opacity:0}60%{opacity:1}}
.dc-flip{position:absolute;inset:0}
.dcard.flip .dc-flip{animation:dc-flip .38s cubic-bezier(.35,0,.3,1.25)}
@keyframes dc-flip{0%{transform:scaleX(1)}45%{transform:scaleX(0) scaleY(1.06)}100%{transform:scaleX(1)}}
.dc-back,.dc-front{position:absolute;inset:0}
.dc-back{${frame('back', BACK)}display:grid;place-items:center;overflow:hidden}
.dc-back::after{content:'';position:absolute;inset:0;background:linear-gradient(105deg,transparent 0 40%,rgba(184,166,255,.22) 40% 46%,transparent 46% 50%,rgba(255,240,176,.16) 50% 52%,transparent 52%);background-size:300% 100%;animation:shine 2.4s steps(20) infinite}
.dcard:not(.face) .dc-front,.dcard.face .dc-back{visibility:hidden}
.dcard:not(.face):not(.deal) .dc-flip{animation:dc-hover 1.4s steps(4) infinite}
@keyframes dc-hover{50%{transform:translateY(${P(-1)})}}
.dc-front{display:flex;flex-direction:column}
.dc-art{position:relative;flex:none;overflow:hidden;margin:${P(-4)} ${P(-4)} 0}
.dc-art::after{content:'';position:absolute;left:0;right:0;bottom:0;height:${P(1)};background:var(--ink)}
.dc-cost{position:absolute;left:${P(1)};top:${P(1)};width:${P(11)};height:${P(11)};display:grid;place-items:center;font-weight:700;color:var(--ink);background:var(--cc);box-shadow:inset 0 0 0 ${P(1)} var(--ink),inset ${P(1)} ${P(1)} 0 ${P(2)} rgba(255,255,255,.35)}
.dc-info{position:absolute;right:${P(1)};top:${P(1)};width:${P(13)};height:${P(13)};display:grid;place-items:center;background:rgba(7,6,13,.75);box-shadow:inset 0 0 0 ${P(1)} #3b3170}
.dc-info::after{content:'';position:absolute;inset:${P(-6)}}
.dc-pact{position:absolute;top:${P(1)};left:50%;transform:translateX(-50%);display:flex;align-items:center;gap:${P(1)};padding:0 ${P(3)} 0 ${P(1)};height:${P(11)};background:rgba(7,6,13,.82);box-shadow:inset 0 0 0 ${P(1)} var(--pc);color:var(--pc);white-space:nowrap}
.dc-stars{position:absolute;left:0;right:0;bottom:${P(2)};text-align:center;color:#ffd45a;letter-spacing:${P(1)};text-shadow:${P(1)} 0 0 var(--ink),${P(-1)} 0 0 var(--ink),0 ${P(1)} 0 var(--ink),0 ${P(-1)} 0 var(--ink)}
.dc-stars.two{color:#fff0b0;text-shadow:${P(1)} 0 0 var(--ink),${P(-1)} 0 0 var(--ink),0 ${P(1)} 0 var(--ink),0 ${P(-1)} 0 var(--ink),0 0 ${P(4)} #ffd45a}
.dc-body{display:flex;flex-direction:column;align-items:stretch;gap:${P(2)};padding:${P(3)} ${P(2)} ${P(2)};flex:1;min-height:0}
.dc-name{font-weight:700;text-align:center;white-space:nowrap;color:var(--tx)}
.dc-sub{text-align:center;color:var(--tx2);white-space:nowrap;overflow:hidden}
.dc-duo{display:flex;flex-direction:column;gap:${P(2)}}
.dc-hn{display:flex;align-items:center;gap:${P(2)};white-space:nowrap;pointer-events:auto}
.dc-hn b{font-weight:700}
.dc-hn .st{color:#ffd45a;margin-left:auto}
.dc-cls{display:flex;flex-direction:column;gap:${P(1)};margin-top:auto}
.dc-c{display:flex;align-items:center;gap:${P(2)};height:${P(9)};color:var(--cc);white-space:nowrap}
.dc-c .n{margin-left:auto;font-weight:700;color:var(--tx2)}
.dc-cost,.dc-c .ic,.dc-hn .ic{flex:none}
.narrow .dc-cls{flex-direction:row;flex-wrap:wrap;justify-content:center;gap:${P(1)} ${P(4)}}
.narrow .dc-c .nm,.narrow .dc-c .n s{display:none}
.narrow .dc-c .n{margin-left:0}
.narrow .dc-hn .dc-cost{display:none}
.narrow .dc-c.up .n::after{content:none}
.dc-c .n s{text-decoration:none;color:var(--tx3);font-weight:400}
.dc-c.up .n{color:#fff;text-shadow:0 0 ${P(3)} var(--cc);animation:blink .8s steps(2) infinite}
.dc-c.up .n::after{content:'▲';color:var(--cc);margin-left:${P(1)}}
.dc-flash{position:absolute;inset:0;background:#fff;opacity:0;pointer-events:none}
.dcard.face .dc-flash{animation:dc-flash .5s steps(6) forwards}
@keyframes dc-flash{0%{opacity:.95}100%{opacity:0}}
.dc-aura{position:absolute;left:50%;top:44%;width:calc(var(--px) * var(--cw) * 2.3);height:calc(var(--px) * var(--cw) * 2.3);margin:calc(var(--px) * var(--cw) * -1.15) 0 0 calc(var(--px) * var(--cw) * -1.15);z-index:-1;pointer-events:none;opacity:0}
.dc-aura i{position:absolute;inset:0;border-radius:50%;background:repeating-conic-gradient(from 0deg,var(--cc) 0 4deg,transparent 4deg 20deg);-webkit-mask:radial-gradient(circle,#000 0,rgba(0,0,0,.55) 26%,transparent 62%);mask:radial-gradient(circle,#000 0,rgba(0,0,0,.55) 26%,transparent 62%);animation:dc-spin 16s linear infinite}
.dcard.face .dc-aura{animation:dc-aura .7s ease-out forwards}
.dcard.exalted.face .dc-aura{animation:dc-aura-x .9s ease-out forwards}
@keyframes dc-aura{0%{opacity:1;transform:scale(.35)}100%{opacity:.28;transform:scale(1)}}
@keyframes dc-aura-x{0%{opacity:1;transform:scale(.3)}100%{opacity:.6;transform:scale(1.1)}}
@keyframes dc-spin{to{transform:rotate(360deg)}}
.dc-sparks{position:absolute;left:50%;top:40%;width:0;height:0;pointer-events:none;z-index:3}
.dc-sparks i{position:absolute;width:${P(2)};height:${P(2)};background:var(--c);box-shadow:0 0 ${P(2)} var(--c);animation:dc-spark var(--d) steps(9) forwards}
@keyframes dc-spark{0%{transform:translate(0,0);opacity:1}100%{transform:translate(var(--dx),var(--dy));opacity:0}}
.dc-ring{position:absolute;inset:${P(-4)};pointer-events:none;opacity:0;${frame('sel', SEL, false)}}
.dcard.sel{transform:translateY(${P(-8)}) scale(1.05);z-index:2}
.dcard.sel .dc-ring{opacity:1;animation:dc-ring .8s steps(2) infinite}
@keyframes dc-ring{50%{filter:brightness(1.5) drop-shadow(0 0 ${P(3)} #ffd45a)}}
.dr-cards.has-sel .dcard:not(.sel){filter:brightness(.66) saturate(.7);transform:scale(.95)}
.dcard.exalted.exalted .dc-front{${frame('ex', cardFrame('#ffd45a', true))}}
.dcard.exalted.face{animation:dc-expulse 1.6s steps(6) .6s infinite}
@keyframes dc-expulse{50%{filter:drop-shadow(0 0 ${P(6)} rgba(255,180,60,.75))}}
.dc-ex{position:absolute;left:0;right:0;top:${P(13)};text-align:center;color:#ffe08a;letter-spacing:${P(2)};text-shadow:${P(1)} 0 0 var(--ink),${P(-1)} 0 0 var(--ink),0 ${P(1)} 0 var(--ink),0 ${P(-1)} 0 var(--ink),0 0 ${P(4)} #ff8a3d;animation:blink 1s steps(2) infinite}
.dcard .embers{z-index:1}
.dcard.chosen{z-index:3;animation:dc-chosen .24s steps(4) forwards}
@keyframes dc-chosen{50%{filter:brightness(2.4)}100%{transform:translateY(${P(-10)}) scale(1.1);filter:brightness(1.4)}}
.dcard.burn{pointer-events:none;animation:dc-burn .42s steps(6) forwards}
@keyframes dc-burn{0%{filter:brightness(1.6) saturate(0)}100%{transform:translateY(${P(14)}) scale(.86);filter:brightness(.2) saturate(0);opacity:0}}
.dr-fly{position:fixed;left:0;top:0;z-index:20;pointer-events:none;transform-origin:0 0;transition:transform .42s cubic-bezier(.55,0,.8,.2),opacity .42s steps(3)}

.dr-team{position:relative;width:100%;max-width:${P(420)};padding:${P(4)} ${P(6)} calc(var(--sab) + ${P(8)});animation:rise .6s .1s cubic-bezier(.2,1.2,.4,1) both}
.dr-team-in{${frame('panel', { rings: [{ c: INK }, { c: '#3b3170', top: '#5d4fa0', bot: '#2a2252' }, { c: '#0f0c1d' }], fill: 'rgba(22,18,41,0.94)', chamfer: 2 })}display:flex;flex-direction:column;gap:${P(4)};padding:${P(2)}}
.dr-th{display:flex;align-items:center;gap:${P(4)};color:var(--tx2);letter-spacing:${P(1)}}
.dr-th::after{content:'';flex:1;height:${P(1)};background:#2e2659}
.dr-syn{display:flex;gap:${P(3)};flex-wrap:wrap;justify-content:center;min-height:${P(13)}}
.dr-sy{display:inline-flex;align-items:center;gap:${P(1)};height:${P(13)};padding:0 ${P(3)} 0 ${P(1)};color:var(--tx3);background:#151127;box-shadow:inset 0 0 0 ${P(1)} #2e2659}
.dr-sy b{font-weight:700}
.dr-sy.on{color:var(--cc);box-shadow:inset 0 0 0 ${P(1)} var(--cc)}
.dr-sy.pv{color:#fff;box-shadow:inset 0 0 0 ${P(1)} var(--cc),0 0 ${P(4)} var(--cc);animation:blink .8s steps(2) infinite}
.dr-sy .nx{color:var(--tx3)}
.dr-slots{display:flex;gap:${P(4)};justify-content:center}
.dr-slot{position:relative;${frame('slot', SLOT)}width:calc(var(--px) * var(--sw));height:calc(var(--px) * var(--sh));display:flex;align-items:flex-end;justify-content:center;overflow:visible}
.dr-slot .num{position:absolute;inset:0;display:grid;place-items:center;color:#3b3170}
.dr-slot.next .num{color:#8a6bff;animation:blink 1s steps(2) infinite}
.dr-slot canvas{position:absolute;left:50%;bottom:0;transform:translateX(-50%)}
.dr-slot .st{position:absolute;left:0;right:0;bottom:${P(-5)};text-align:center;color:#ffd45a;font-size:${P(10)};text-shadow:${P(1)} 0 0 var(--ink),${P(-1)} 0 0 var(--ink),0 ${P(1)} 0 var(--ink),0 ${P(-1)} 0 var(--ink)}
.dr-slot.land{animation:dr-land .5s steps(5)}
@keyframes dr-land{0%{filter:brightness(3);transform:scale(1.25)}100%{filter:none;transform:none}}
.dr-lineup{display:flex;flex-wrap:wrap;justify-content:center;align-items:flex-end;gap:${P(2)} ${P(1)};max-width:${P(330)}}
.dr-lu{position:relative;display:flex;flex-direction:column;align-items:center;gap:${P(1)};animation:dr-luin .5s cubic-bezier(.2,1.5,.4,1) both}
@keyframes dr-luin{0%{transform:translateY(${P(-24)}) scale(.6);opacity:0;filter:brightness(3)}60%{opacity:1}}
.dr-lu .nm{color:var(--hc);white-space:nowrap}
.dr-lu .st{color:#ffd45a}
.dr-lu::before{content:'';position:absolute;left:50%;bottom:${P(9)};width:${P(30)};height:${P(6)};margin-left:${P(-15)};border-radius:50%;background:radial-gradient(closest-side,var(--hc),transparent);opacity:.35}
.mvars{gap:${P(4)}}
.mvar{display:flex;align-items:center;justify-content:center;gap:${P(4)};height:${P(22)};color:var(--tx2)}
.mvar.on{color:#3a1e08}
.mvar-tag{color:#ff8a3d;background:#2a1408;padding:${P(1)} ${P(2)} 0;box-shadow:inset 0 0 0 ${P(1)} #7a3a14;font-weight:400}
.mvar.on .mvar-tag{color:#fff0b0;background:#a8441a;box-shadow:inset 0 0 0 ${P(1)} #5a1e08}
.hud.draft .dock-body,.hud.draft .sb-sell{display:none}
.acard.asc{filter:drop-shadow(0 0 ${P(4)} rgba(255,212,90,.45))}
.acard.asc .acard-foil{background:radial-gradient(circle at 18% 30%,rgba(255,240,176,.5) 0 ${P(1)},transparent ${P(1.5)}),radial-gradient(circle at 62% 70%,rgba(255,240,176,.4) 0 ${P(1)},transparent ${P(1.5)}),radial-gradient(circle at 84% 22%,rgba(200,180,255,.45) 0 ${P(1)},transparent ${P(1.5)}),linear-gradient(110deg,transparent 0 40%,rgba(255,212,90,.22) 40% 47%,transparent 47%);background-size:100% 100%,100% 100%,100% 100%,250% 100%;animation:shine 2.6s steps(24) infinite}
.acard.asc .acard-name{color:#fff0b0}
.acard.asc .acard-gem{animation:blink 1.2s steps(2) infinite}
${costCss}
`;
  document.head.appendChild(el);
}

// ------------------------------------------------------------------ the screen
export class DraftUI {
  el: HTMLElement;
  private head!: HTMLElement;
  private titleBox!: HTMLElement;
  private pips!: HTMLElement;
  private mid!: HTMLElement;
  private cardsEl!: HTMLElement;
  private hint!: HTMLElement;
  private go!: HTMLButtonElement;
  private syn!: HTMLElement;
  private slots!: HTMLElement;
  private sigil: Sigil | null = null;
  private title: RuneText | null = null;
  private oldTitles: RuneText[] = [];
  private sel = -1;
  private busy = false;
  private finished = false;
  private timers: number[] = [];
  private hold = 0;
  private dims = { W: 280, cw: 86, ch: 146, artH: 76, sw: 40, sh: 40 };
  private onKey = (e: KeyboardEvent) => this.key(e);

  constructor(public host: DraftHost, parent: HTMLElement) {
    installDraftStyle();
    this.el = h('div', { class: 'dr-screen' });
    parent.appendChild(this.el);
    this.build();
    addEventListener('keydown', this.onKey);
    requestAnimationFrame(() => this.el.classList.add('in'));
    this.later(() => this.deal(true), host.fast ? 50 : 520);
  }

  get game() { return this.host.game; }
  private get duo() { return perCard(this.game.mode) === 2; }

  destroy() {
    for (const t of this.timers) clearTimeout(t);
    this.timers = [];
    clearTimeout(this.hold);
    removeEventListener('keydown', this.onKey);
    this.el.remove();
  }

  private later(fn: () => void, ms: number) {
    const id = window.setTimeout(() => { this.timers = this.timers.filter((t) => t !== id); fn(); }, this.host.fast ? Math.min(ms, 40) : ms);
    this.timers.push(id);
  }

  private measure() {
    const W = Math.min(U.w - 8, 360);
    const cw = Math.max(64, Math.floor((W - 12 - 12) / 3));
    // keep the table, the header and the warband bar on one screen
    const free = U.h - (U.safe.top + U.safe.bottom) / U.px - 64 - 104 - 40;
    // tall art so full-body sprites get a bigger whole-number scale
    let artH = Math.round(cw * (this.duo ? 1.08 : 1.3));
    const body = this.duo ? 78 : 60;
    artH = Math.max(64, Math.min(artH, free - body));
    const ch = artH + body;
    const sw = this.duo ? Math.min(52, Math.floor((W - 12 - 16) / 5)) : Math.min(42, Math.floor((W - 12 - 16) / 5));
    this.dims = { W, cw, ch, artH, sw, sh: this.duo ? 34 : sw };
  }

  /** rebuild the static frame (on start and on resize) */
  private build() {
    this.measure();
    const d = this.dims;
    clear(this.el);
    this.el.style.setProperty('--cw', String(d.cw));
    this.el.style.setProperty('--ch', String(d.ch));
    this.el.style.setProperty('--sw', String(d.sw));
    this.el.style.setProperty('--sh', String(d.sh));
    this.el.classList.toggle('narrow', d.cw < 84);
    this.sigil = new Sigil(Math.min(U.w, U.h, 300) - 20);
    this.sigil.update(1);
    const motes = h('div', { class: 'dr-motes' }, Array.from({ length: 22 }, (_, i) => h('i', { style: `left:${(i * 37) % 100}%;animation-delay:${((i * 0.71) % 7).toFixed(2)}s;animation-duration:${(6 + (i % 4)).toFixed(1)}s` })));
    this.titleBox = h('div', { class: 'dr-title' });
    this.pips = h('div', { class: 'dr-pips' });
    const size = this.duo ? 'WARFRONT · 10 V 10' : 'SKIRMISH · 5 V 5';
    this.head = h('div', { class: 'dr-top' },
      h('button', { class: 'btn icon-btn dr-gear', 'aria-label': 'Menu', onclick: () => { sfx.play('click'); this.host.openPause(); } }, icon('gear')),
      h('div', { class: 'dr-kick mini' }, 'DRAFT ', h('b', null, '· EXPERIMENTAL')),
      this.titleBox,
      this.pips,
      h('div', { class: 'dr-kick mini', style: 'margin-top:' + P(3) }, size));
    this.cardsEl = h('div', { class: 'dr-cards' });
    this.hint = h('div', { class: 'dr-hint mini' }, this.duo ? 'EACH PACT BRINGS TWO HEROES' : 'TAP A CARD · HOLD FOR DETAILS');
    this.go = h('button', { class: 'btn gold big dr-go', onclick: () => this.confirm() }, h('b', null, 'Draft'));
    this.mid = h('div', { class: 'dr-mid' }, this.cardsEl, this.hint, this.go);
    this.syn = h('div', { class: 'dr-syn' });
    this.slots = h('div', { class: 'dr-slots' });
    const team = h('div', { class: 'dr-team' }, h('div', { class: 'dr-team-in' }, h('div', { class: 'dr-th mini' }, 'YOUR WARBAND'), this.slots, this.syn));
    this.el.append(h('div', { class: 'dr-scrim' }), this.sigil.cv, motes, this.head, this.mid, team);
    this.renderPips();
    this.renderTeam();
    if (!this.title) this.setTitle(this.game.draftOffer ? PICK_NAMES[this.game.draftOffer.pick] : 'Warband Ready');
    else this.titleBox.appendChild(this.title.el);
  }

  onResize() {
    if (this.busy) return;
    this.build();
    if (this.finished) this.showLineup(false);
    else this.deal(false);
  }

  update(dt: number) {
    this.sigil?.update(dt);
    this.title?.update(dt);
    for (const t of this.oldTitles) t.update(dt);
    this.oldTitles = this.oldTitles.filter((t) => { if (t.done) { t.el.remove(); return false; } return true; });
  }

  private setTitle(text: string, color = '#f1ecff') {
    if (this.title) { this.title.dismiss(0.12); this.oldTitles.push(this.title); this.title.el.style.position = 'absolute'; }
    const maxW = this.dims.W - 44;
    let scale = 3;
    while (scale > 1 && runeWidth(text) * scale > maxW) scale--;
    this.title = new RuneText(text, { color, scale, speed: 0.04, hold: 1e6, out: 0.25, maxW, slice: 3 });
    this.titleBox.appendChild(this.title.el);
  }

  private renderPips() {
    clear(this.pips);
    const done = this.game.drafted.length / perCard(this.game.mode);
    for (let i = 0; i < DRAFT_PICKS; i++) this.pips.appendChild(h('i', { class: i < done ? 'on' : i === done ? 'cur' : '' }));
  }

  // ------------------------------------------------------------------ cards
  private deal(animate: boolean) {
    const o = this.game.draftOffer;
    clear(this.cardsEl);
    this.cardsEl.classList.remove('has-sel');
    this.sel = -1;
    this.updateGo();
    if (!o) return;
    this.hint.style.opacity = '1';
    o.cards.forEach((c, i) => {
      const el = this.card(c, i);
      if (animate) {
        el.classList.add('deal');
        el.style.animationDelay = `${i * 110}ms`;
        this.later(() => sfx.play('whoosh', 0.35, 1.25 + i * 0.08), i * 110);
        this.later(() => this.reveal(el, c, i), 520 + i * 260);
      } else el.classList.add('face');
      this.cardsEl.appendChild(el);
    });
    if (animate) {
      this.busy = true;
      this.later(() => { this.busy = false; }, 520 + 2 * 260 + 200);
    }
  }

  private card(c: DraftCard, i: number) {
    const d = this.dims;
    const lead = HEROES[c.units[0].hero];
    const cost = Math.max(...c.units.map((u) => HEROES[u.hero].cost));
    const el = h('div', { class: `dcard c${cost}` + (c.exalted ? ' exalted' : ''), 'data-i': String(i), style: `--cc:${c.exalted ? '#ffd45a' : costCol(cost)};--hc:${lead.color}` });
    const art = h('div', { class: 'dc-art' }, cardArt(c.units, d.cw - 8, d.artH));
    if (c.pact) {
      const cl = CLASSES[c.pact];
      art.append(h('span', { class: 'dc-pact mini', style: `--pc:${cl.color}` }, icon(cl.icon, { mini: true, color: cl.color }), cl.name.toUpperCase() + (this.dims.cw < 84 ? '' : ' PACT')));
    } else {
      art.append(h('span', { class: 'dc-cost', style: `--cc:${costCol(lead.cost)}` }, String(lead.cost)));
      const stars = c.units[0].star;
      art.append(h('span', { class: 'dc-stars' + (stars >= 2 ? ' two' : '') }, '★'.repeat(stars)));
    }
    if (c.exalted) art.append(h('span', { class: 'dc-ex mini' }, 'EXALTED'));
    const info = h('button', { class: 'dc-info', 'aria-label': 'Details' }, icon('info', { color: '#b3a8d6' }));
    info.addEventListener('pointerdown', (e) => e.stopPropagation());
    info.addEventListener('click', (e) => { e.stopPropagation(); sfx.play('click'); this.host.sheets.heroInfo(c.units[0].hero); });
    if (!c.pact) art.append(info);
    const body = h('div', { class: 'dc-body' });
    if (c.units.length === 1) {
      body.append(h('div', { class: 'dc-name' }, lead.name), h('div', { class: 'dc-sub mini' }, lead.title.replace(/^the /i, '').toUpperCase()));
    } else {
      body.append(h('div', { class: 'dc-duo' }, c.units.map((u) => {
        const dd = HEROES[u.hero];
        const row = h('button', { class: 'dc-hn', style: `color:${dd.color}`, 'aria-label': dd.name + ' details' },
          h('span', { class: 'dc-cost', style: `position:static;width:${P(9)};height:${P(9)};--cc:${costCol(dd.cost)}` }, h('span', { class: 'mini' }, String(dd.cost))),
          h('b', null, dd.name), h('span', { class: 'st mini' }, '★'.repeat(u.star)));
        row.addEventListener('pointerdown', (e) => e.stopPropagation());
        row.addEventListener('click', (e) => { e.stopPropagation(); sfx.play('click'); this.host.sheets.heroInfo(u.hero); });
        return row;
      })));
    }
    body.append(this.classRows(c));
    const front = h('div', { class: 'dc-front' }, art, body, h('div', { class: 'dc-flash' }));
    const back = h('div', { class: 'dc-back' }, backArt(d.cw - 6, d.ch - 6));
    el.append(h('div', { class: 'dc-aura' }, h('i')), h('div', { class: 'dc-flip' }, back, front), h('div', { class: 'dc-ring' }), h('div', { class: 'dc-sparks' }));
    if (c.exalted) el.appendChild(h('div', { class: 'embers' }, Array.from({ length: 8 }, (_, k) => h('i', { style: `left:${8 + k * 12}%;animation-delay:${(k * 0.41) % 2}s;animation-duration:${1.7 + (k % 3) * 0.5}s` }))));
    // tap selects, a second tap drafts; hold shows details
    el.addEventListener('pointerdown', () => {
      clearTimeout(this.hold);
      this.hold = window.setTimeout(() => { this.hold = -1; if (el.classList.contains('face')) { sfx.play('click'); buzz(8); this.host.sheets.heroInfo(c.units[0].hero); } }, 480);
    });
    const cancel = () => { if (this.hold > 0) clearTimeout(this.hold); };
    el.addEventListener('pointerleave', cancel);
    el.addEventListener('pointercancel', cancel);
    el.addEventListener('click', () => {
      if (this.hold === -1) { this.hold = 0; return; }
      clearTimeout(this.hold);
      this.tap(i);
    });
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    return el;
  }

  /** class rows: what this card does to the warband's synergies */
  private classRows(c: DraftCard) {
    const team = this.game.drafted;
    const before = countsWith(team), after = countsWith(team, c.units);
    const order: ClassId[] = [];
    for (const u of c.units) for (const cl of HEROES[u.hero].classes) if (!order.includes(cl)) order.push(cl);
    if (c.pact) order.sort((a, b) => (b === c.pact ? 1 : 0) - (a === c.pact ? 1 : 0));
    return h('div', { class: 'dc-cls' }, order.map((cl) => {
      const d = CLASSES[cl];
      const up = tierFor(after[cl]) > tierFor(before[cl]) && after[cl] >= 3;
      const next = BREAKS.find((b) => b > after[cl]);
      return h('div', { class: 'dc-c mini' + (up ? ' up' : ''), style: `--cc:${d.color}` },
        icon(d.icon, { mini: true, color: d.color }), h('span', { class: 'nm' }, d.name.toUpperCase()),
        h('span', { class: 'n' }, String(after[cl]), next && !up ? h('s', null, '/' + next) : null));
    }));
  }

  private reveal(el: HTMLElement, c: DraftCard, i: number) {
    if (!el.isConnected) return;
    el.classList.remove('deal');
    el.classList.add('flip');
    sfx.play('reroll', 0.5, 1.3);
    this.later(() => {
      el.classList.add('face');
      const cost = Math.max(...c.units.map((u) => HEROES[u.hero].cost));
      if (c.exalted) { sfx.play('legendary', 0.55); buzz([10, 30, 16]); }
      else if (cost >= 4) sfx.play('augment', 0.7, 0.9 + cost * 0.05);
      else sfx.play('chime', 0.7, 0.85 + cost * 0.08 + i * 0.03);
      this.sparks(el, c.exalted ? 26 : cost >= 4 ? 18 : 12, c.exalted);
    }, 150);
    this.later(() => el.classList.remove('flip'), 400);
  }

  private sparks(el: HTMLElement, n: number, big = false) {
    const box = el.querySelector('.dc-sparks') as HTMLElement;
    clear(box);
    const cc = getComputedStyle(el).getPropertyValue('--cc').trim() || '#ffd45a';
    const hc = getComputedStyle(el).getPropertyValue('--hc').trim() || '#ffffff';
    const cols = ['#ffffff', cc, hc, big ? '#ff8a3d' : cc];
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2 + Math.random() * 0.4;
      const r = (big ? 46 : 30) + Math.random() * (big ? 40 : 24);
      box.appendChild(h('i', { style: `--c:${cols[k % cols.length]};--dx:${P(Math.round(Math.cos(a) * r))};--dy:${P(Math.round(Math.sin(a) * r * 1.15))};--d:${(0.45 + Math.random() * 0.35).toFixed(2)}s` }));
    }
    this.later(() => clear(box), 900);
  }

  private tap(i: number) {
    if (this.busy || this.finished) return;
    const el = this.cardsEl.querySelector(`.dcard[data-i="${i}"]`);
    if (!el || !el.classList.contains('face')) return;
    if (this.sel === i) { this.confirm(); return; }
    this.sel = i;
    this.cardsEl.querySelectorAll('.dcard').forEach((c) => c.classList.toggle('sel', c === el));
    this.cardsEl.classList.add('has-sel');
    sfx.play('click', 1, 1.2);
    buzz(6);
    this.updateGo();
    this.renderTeam();
  }

  private updateGo() {
    const o = this.game.draftOffer;
    const c = o && this.sel >= 0 ? o.cards[this.sel] : null;
    this.go.classList.toggle('show', !!c);
    this.hint.style.opacity = c ? '0' : '1';
    clear(this.go);
    if (c) this.go.append(icon('star', { color: '#3a1e08' }), h('b', null, c.units.length === 1 ? `Draft ${HEROES[c.units[0].hero].name}` : `Take the ${CLASSES[c.pact!].name} pact`));
  }

  private confirm() {
    const g = this.game, o = g.draftOffer;
    if (this.busy || !o || this.sel < 0) return;
    this.busy = true;
    const i = this.sel;
    const c = o.cards[i];
    const cards = [...this.cardsEl.querySelectorAll<HTMLElement>('.dcard')];
    const el = cards[i];
    this.go.classList.remove('show');
    sfx.play('fuse', 0.75);
    buzz([10, 20, 10]);
    el.classList.remove('sel');
    el.classList.add('chosen');
    cards.forEach((x, k) => { if (k !== i) { x.classList.add('burn'); } });
    this.later(() => sfx.play('whoosh', 0.6, 0.9), 200);
    // fly a copy of the card into its slot
    const slotIdx = g.drafted.length / perCard(g.mode);
    this.later(() => {
      const slot = this.slots.children[slotIdx] as HTMLElement | undefined;
      const from = el.getBoundingClientRect();
      const to = slot?.getBoundingClientRect() ?? from;
      const fly = el.cloneNode(true) as HTMLElement;
      fly.classList.remove('chosen', 'sel');
      fly.classList.add('dr-fly');
      fly.style.width = `${from.width}px`;
      fly.style.height = `${from.height}px`;
      fly.style.transform = `translate(${from.left}px, ${from.top}px)`;
      this.el.appendChild(fly);
      el.style.visibility = 'hidden';
      const s = Math.min(to.width / from.width, to.height / from.height);
      requestAnimationFrame(() => requestAnimationFrame(() => {
        fly.style.transform = `translate(${to.left + (to.width - from.width * s) / 2}px, ${to.top + (to.height - from.height * s) / 2}px) scale(${s})`;
        fly.style.opacity = '0.35';
      }));
      this.later(() => {
        fly.remove();
        g.draftPick(i);
        sfx.play('place', 1, 1.1);
        sfx.play('coin', 0.5, 1.4);
        buzz(10);
        this.renderTeam(slotIdx);
        this.renderPips();
        if (g.draftOffer) {
          this.setTitle(PICK_NAMES[g.draftOffer.pick]);
          this.busy = false;
          this.deal(true);
        } else this.complete();
      }, 430);
    }, 240);
    void c;
  }

  // ------------------------------------------------------------------ warband bar
  private renderTeam(land = -1) {
    const g = this.game, d = this.dims;
    const per = perCard(g.mode);
    const team = g.drafted;
    clear(this.slots);
    for (let s = 0; s < DRAFT_PICKS; s++) {
      const units = team.slice(s * per, s * per + per);
      const cost = units.length ? Math.max(...units.map((u) => HEROES[u.hero].cost)) : 0;
      const slot = h('div', { class: 'dr-slot' + (units.length ? ` c${cost}` : '') + (s === team.length / per && !this.finished ? ' next' : '') + (s === land ? ' land' : '') });
      if (!units.length) slot.append(h('span', { class: 'num mini' }, String(s + 1)));
      else {
        const { cv, g: cg, k } = artCanvas(d.sw - 4, d.sh - 4);
        const list = units.length === 1 ? [{ hero: units[0].hero, cx: 0.5 }] : [{ hero: units[1].hero, cx: 0.7, dim: 0.85 }, { hero: units[0].hero, cx: 0.3 }];
        drawHeroes(cg, k, d.sw - 4, d.sh - 4, list, 0, (d.sh - 4) * (per === 1 ? 1.25 : 1.15));
        slot.append(cv, h('span', { class: 'st mini' }, units.map((u) => '★'.repeat(u.star)).join(' ')));
      }
      this.slots.appendChild(slot);
    }
    // synergies, with a preview of the selected card
    const o = g.draftOffer;
    const pick = o && this.sel >= 0 ? o.cards[this.sel].units : [];
    const now = countsWith(team), then = countsWith(team, pick);
    clear(this.syn);
    const list = CLASS_IDS.filter((c) => then[c] > 0).sort((a, b) => then[b] - then[a]);
    if (!list.length) this.syn.append(h('span', { class: 'mini', style: 'color:var(--tx3)' }, 'SYNERGIES APPEAR AS YOU DRAFT'));
    for (const c of list) {
      const cl = CLASSES[c];
      const pv = then[c] > now[c];
      const next = BREAKS.find((b) => b > then[c]);
      this.syn.appendChild(h('span', { class: 'dr-sy' + (then[c] >= 1 && now[c] >= 1 ? ' on' : '') + (pv ? ' pv' : ''), style: `--cc:${cl.color}` },
        icon(cl.icon, { mini: true, color: then[c] ? cl.color : '#6e6496' }), h('b', null, String(then[c])), next ? h('span', { class: 'nx' }, '/' + next) : null));
    }
  }

  // ------------------------------------------------------------------ finale
  private complete() {
    this.finished = true;
    this.busy = false;
    sfx.play('victory', 0.8);
    buzz([12, 40, 12, 40, 20]);
    this.setTitle('Warband Ready', '#ffd45a');
    this.renderTeam();
    this.showLineup(true);
  }

  private showLineup(animate: boolean) {
    const g = this.game, d = this.dims;
    clear(this.cardsEl);
    this.cardsEl.className = 'dr-lineup';
    this.hint.style.opacity = '0';
    const n = g.drafted.length;
    const perRow = Math.min(5, n);
    const lw = Math.floor((Math.min(d.W, 330) - (perRow - 1) * 1) / perRow);
    const lh = n > 5 ? Math.min(66, Math.round(d.ch * 0.48)) : Math.min(104, Math.round(d.ch * 0.8));
    g.drafted.forEach((u, i) => {
      const dd = HEROES[u.hero];
      const { cv, g: cg, k } = artCanvas(lw, lh);
      drawHeroes(cg, k, lw, lh, [{ hero: u.hero, cx: 0.5 }], 1);
      const el = h('div', { class: 'dr-lu', style: `--hc:${dd.color};animation-delay:${animate ? i * 120 : 0}ms` }, cv,
        h('span', { class: 'nm mini' }, dd.name.toUpperCase()), h('span', { class: 'st mini' }, '★'.repeat(u.star)));
      if (animate) this.later(() => sfx.play('place', 0.6, 1 + i * 0.06), i * 120);
      this.cardsEl.appendChild(el);
    });
    clear(this.go);
    this.go.append(icon('fight', { color: '#3a1e08' }), h('b', null, 'Enter the arena'));
    this.go.onclick = () => this.leave();
    this.later(() => this.go.classList.add('show'), animate ? n * 120 + 300 : 0);
  }

  private leave() {
    if (!this.finished || this.el.classList.contains('out')) return;
    sfx.play('fight', 0.7);
    buzz(14);
    this.go.classList.remove('show');
    this.title?.dismiss(0.2);
    this.el.classList.add('out');
    this.later(() => this.host.done(), 380);
  }

  private key(e: KeyboardEvent) {
    if (this.host.sheets.isOpen()) return;
    const k = e.key.toLowerCase();
    if (k >= '1' && k <= '3') this.tap(Number(k) - 1);
    else if (k === 'enter' || k === ' ') { e.preventDefault(); if (this.finished) this.leave(); else this.confirm(); }
    else if (k === 'escape' && this.sel >= 0 && !this.busy) {
      this.sel = -1;
      this.cardsEl.classList.remove('has-sel');
      this.cardsEl.querySelectorAll('.dcard').forEach((c) => c.classList.remove('sel'));
      this.updateGo();
      this.renderTeam();
    }
  }
}
