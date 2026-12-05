/**
 * Pixel-art FX sheet for Garrick, Valka, Vex, Mirelle and Korrin.
 * Every sprite is drawn procedurally pixel-by-pixel (banded ramps, facet
 * shading, hand-placed highlights, auto outlines) so it sits in the same
 * language as the baked heroes. Output: public/art/fx/heroesA/sheet.png + .json
 *
 *   npx tsx tools/bake/fx/heroesA/bake.ts
 */
import { PNG } from 'pngjs';
import { writeFileSync, mkdirSync } from 'node:fs';
import { hex, type RGB } from '../../color';

const W = 256, H = 256;
const png = new PNG({ width: W, height: H });
png.data.fill(0);
const rects: Record<string, [number, number, number, number]> = {};

type Px = RGB | null;
interface Spr { w: number; h: number; px: Px[] }

function spr(w: number, h: number, f: (x: number, y: number) => Px): Spr {
  const px: Px[] = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) px.push(f(x + 0.5, y + 0.5));
  return { w, h, px };
}
/** 1px outline around opaque pixels (4-neighbourhood, or 8 with diag) */
function outline(s: Spr, col: RGB, diag = false): Spr {
  const out = s.px.slice();
  const at = (x: number, y: number) => (x < 0 || y < 0 || x >= s.w || y >= s.h ? null : s.px[y * s.w + x]);
  for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x++) {
    if (s.px[y * s.w + x]) continue;
    let n = at(x - 1, y) || at(x + 1, y) || at(x, y - 1) || at(x, y + 1);
    if (!n && diag) n = at(x - 1, y - 1) || at(x + 1, y - 1) || at(x - 1, y + 1) || at(x + 1, y + 1);
    if (n) out[y * s.w + x] = col;
  }
  return { w: s.w, h: s.h, px: out };
}
/** pad by 1px so outlines fit */
function pad(s: Spr, p = 1): Spr {
  const w = s.w + p * 2, h = s.h + p * 2;
  const px: Px[] = new Array(w * h).fill(null);
  for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x++) px[(y + p) * w + x + p] = s.px[y * s.w + x];
  return { w, h, px };
}

// simple shelf packer
let cx = 1, cy = 1, rowH = 0;
function put(name: string, s: Spr) {
  if (cx + s.w + 1 > W) { cx = 1; cy += rowH + 1; rowH = 0; }
  if (cy + s.h > H) throw new Error('sheet full at ' + name);
  for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x++) {
    const c = s.px[y * s.w + x];
    if (!c) continue;
    const i = ((cy + y) * W + cx + x) * 4;
    png.data[i] = c[0]; png.data[i + 1] = c[1]; png.data[i + 2] = c[2]; png.data[i + 3] = 255;
  }
  rects[name] = [cx, cy, s.w, s.h];
  cx += s.w + 1;
  rowH = Math.max(rowH, s.h);
}

const hash = (a: number, b: number) => { let h = (a * 374761393 + b * 668265263) | 0; h = ((h ^ (h >>> 13)) * 1274126177) | 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

// ------------------------------------------------------------------ crystals (ice spikes + amber pillars)
/**
 * One faceted crystal blade: straight taper to an off-centre apex, a lit left
 * face and a shadowed right face split by a ridge, bands darkening to the base.
 * Returns a function (x,y in sprite px) -> colour, so clusters can be composed.
 */
function crystalFn(cxp: number, base: number, w: number, h: number, ramp: RGB[], lean: number, tipFrac: number, apex: number, seed: number) {
  const [, d2, d1, m, l, xl] = ramp;
  return (x: number, y: number): Px => {
    const v = (base - y) / h; // 0 base .. 1 top
    if (v < 0 || v > 1) return null;
    const hw = w / 2;
    const off = lean * v * h; // lean as shear
    const cx = cxp + off;
    const tipStart = 1 - tipFrac;
    let left = hw, right = hw;
    if (v > tipStart) {
      const t = (v - tipStart) / tipFrac; // 0..1 up the tip
      // apex sits at apex (-1..1) of the half-width
      left = hw * (1 - t) + (-apex * hw) * t * 0 + 0;
      right = hw * (1 - t);
      const ax = apex * hw * t;
      left = Math.max(0, left - ax * 0); right = Math.max(0, right);
      const dx0 = x - (cx + ax);
      const lw = (hw + apex * hw) * (1 - t), rw = (hw - apex * hw) * (1 - t);
      if (dx0 < -lw - 0.01 || dx0 > rw + 0.01) return null;
    } else if (x < cx - left || x > cx + right) return null;
    const ridgeX = cx + apex * hw * Math.max(0, (v - tipStart) / tipFrac) - hw * 0.12;
    const dx = x - ridgeX;
    let tone: number;
    if (dx < 0) tone = dx < -hw * 0.62 ? 3 : 4;
    else tone = dx > hw * 0.55 ? 1 : 2;
    if (v < 0.18) tone -= 1;
    if (v < 0.07) tone -= 1;
    if (Math.abs(dx) < 0.6 && v > 0.12) tone = 5;
    if (v > 1 - tipFrac * 0.5 && dx < 0) tone = 5;
    if (dx > 0 && hash(Math.floor(y / 3), seed) > 0.78 && Math.abs(dx - hw * 0.35) < 0.6) tone = 3;
    tone = Math.max(1, Math.min(5, tone));
    return [d2, d2, d1, m, l, xl][tone];
  };
}
/** a cluster of crystals composed back-to-front, anchored bottom-centre */
function cluster(w: number, h: number, ramp: RGB[], parts: [number, number, number, number, number, number][], seed: number): Spr {
  // parts: [centreX, width, height, lean, tipFrac, apex]
  const fns = parts.map((p, i) => crystalFn(p[0], h, p[1], p[2], ramp, p[3], p[4], p[5], seed + i));
  const s = spr(w, h, (x, y) => {
    for (let i = fns.length - 1; i >= 0; i--) { const c = fns[i](x, y); if (c) return c; }
    return null;
  });
  return outline(pad(s), ramp[0]);
}

const ICE: RGB[] = ['#0e2550', '#24539e', '#3f8cff', '#7cc8f4', '#b9f0ff', '#f2fdff'].map(hex);
const AMBER: RGB[] = ['#3a1407', '#7a2a10', '#c25a1c', '#ff8a2a', '#ffc35a', '#fff0b8'].map(hex);

// parts are listed front-most first
put('spikeA', cluster(13, 30, ICE, [[6.5, 6, 29, 0.04, 0.45, 0.3], [3, 4, 14, -0.18, 0.5, -0.4], [10, 4, 17, 0.2, 0.5, 0.5]], 1));
put('spikeB', cluster(9, 21, ICE, [[4.5, 5, 20, -0.1, 0.5, -0.3], [7, 3, 10, 0.25, 0.55, 0.5]], 2));
put('spikeC', cluster(17, 40, ICE, [[8, 8, 39, 0.06, 0.4, 0.25], [3.5, 5, 20, -0.2, 0.45, -0.5], [13.5, 5, 25, 0.18, 0.45, 0.4], [10.5, 3, 11, 0.3, 0.5, 0.4]], 3));
put('spikeD', cluster(7, 14, ICE, [[3.5, 4, 13, 0.05, 0.55, 0.2]], 4));
put('pillarA', cluster(16, 34, AMBER, [[8, 8, 33, 0.03, 0.32, 0.2], [3.5, 5, 16, -0.22, 0.4, -0.4], [12.5, 5, 21, 0.17, 0.38, 0.4]], 5));
put('pillarB', cluster(11, 23, AMBER, [[5, 6, 22, -0.05, 0.36, -0.2], [8.5, 4, 12, 0.25, 0.45, 0.5]], 6));
put('pillarC', cluster(21, 46, AMBER, [[10.5, 10, 45, 0.04, 0.28, 0.25], [4.5, 6, 24, -0.2, 0.36, -0.4], [16.5, 6, 30, 0.16, 0.34, 0.4], [7, 4, 12, -0.3, 0.45, -0.3]], 7));
put('pillarD', cluster(7, 15, AMBER, [[3.5, 5, 14, 0.08, 0.42, 0.3]], 8));

// ------------------------------------------------------------------ debris chunks
function chunk(w: number, h: number, ramp: RGB[], seed: number): Spr {
  const s = spr(w, h, (x, y) => {
    const u = (x - w / 2) / (w / 2), v = (y - h / 2) / (h / 2);
    const r = Math.abs(u) + Math.abs(v) * 1.1 + (hash(Math.floor(x), Math.floor(y) + seed) - 0.5) * 0.35;
    if (r > 1.15) return null;
    const lit = -u - v; // light from upper-left
    return lit > 0.7 ? ramp[4] : lit > -0.2 ? ramp[3] : lit > -0.9 ? ramp[2] : ramp[1];
  });
  return outline(pad(s), ramp[0]);
}
const ROCK: RGB[] = ['#1d140f', '#3c2c22', '#5e4836', '#86684c', '#b08c62'].map(hex);
put('rockA', chunk(5, 4, ROCK, 1));
put('rockB', chunk(4, 4, ROCK, 2));
put('rockC', chunk(3, 3, ROCK, 3));
put('rockD', chunk(6, 5, ROCK, 4));
const ICEC: RGB[] = ['#0e2550', '#3f8cff', '#7cc8f4', '#b9f0ff', '#ffffff'].map(hex);
put('iceA', chunk(4, 5, ICEC, 5));
put('iceB', chunk(3, 4, ICEC, 6));
put('iceC', chunk(5, 3, ICEC, 7));
const AMBC: RGB[] = ['#3a1407', '#c25a1c', '#ff8a2a', '#ffc35a', '#fff0b8'].map(hex);
put('ambA', chunk(4, 4, AMBC, 8));
put('ambB', chunk(3, 3, AMBC, 9));

// ------------------------------------------------------------------ Vex chakram (8 spin frames over 1/3 turn)
const GOLD: RGB[] = ['#2a1906', '#8a5a12', '#d69a22', '#ffd34a', '#fff3a8'].map(hex);
const STORM = hex('#4fd8ff'), STORM2 = hex('#d8fbff');
for (let f = 0; f < 8; f++) {
  const a0 = (f / 8) * ((Math.PI * 2) / 3);
  const s = spr(19, 17, (x, y) => {
    const dx = x - 9.5, dy = (y - 8.5) / 0.86;
    const r = Math.hypot(dx, dy);
    if (r < 1.7) return r < 0.9 ? STORM2 : STORM;
    if (r > 2.8 && r < 4.6) {
      const lit = -dx - dy;
      return lit > 2.2 ? GOLD[4] : lit > -1.5 ? GOLD[3] : GOLD[2];
    }
    const seg = (Math.PI * 2) / 3;
    const ang = Math.atan2(dy, dx) - a0;
    const t = (((ang % seg) + seg) % seg) / seg; // 0..1 within a blade sector
    const tt = t / 0.5;
    if (tt <= 1 && r >= 4.4 && r < 4.7 + 3.9 * tt) return r > 3.9 + 3.9 * tt ? GOLD[4] : tt > 0.6 ? GOLD[3] : GOLD[2];
    return null;
  });
  put('chakram' + f, outline(s, GOLD[0]));
}

// ------------------------------------------------------------------ Valka harpoon + hook (pointing +x)
{
  const steel: RGB[] = ['#121a2a', '#3a4a66', '#7c8ea8', '#c4d2e4', '#ffffff'].map(hex);
  const h = spr(17, 5, (x, y) => {
    const X = Math.floor(x), Y = Math.floor(y);
    // shaft
    if (Y === 2 && X >= 1 && X <= 10) return X < 3 ? ICE[2] : steel[2];
    if (Y === 1 && X >= 3 && X <= 9) return steel[3];
    // tail fins
    if ((Y === 0 || Y === 4) && X >= 0 && X <= 2) return ICE[3];
    if ((Y === 1 || Y === 3) && X >= 0 && X <= 1) return ICE[2];
    // ice head (diamond)
    const hx = X - 11;
    if (hx >= 0 && hx <= 5) {
      const half = hx <= 2 ? hx * 0.9 + 0.4 : (5 - hx) * 0.7 + 0.2;
      if (Math.abs(Y - 2) <= half) return Y < 2 ? ICE[5] : Y === 2 ? ICE[4] : ICE[3];
    }
    return null;
  });
  put('harpoon', outline(pad(h), ICE[0]));
  const hk = spr(11, 9, (x, y) => {
    const X = Math.floor(x), Y = Math.floor(y);
    // shaft end + barbed head
    if (Y === 4 && X <= 6) return steel[2];
    if (Y === 3 && X >= 2 && X <= 6) return steel[3];
    const hx = X - 6;
    if (hx >= 0) {
      if (Math.abs(Y - 4) <= (4 - hx) * 0.55 + 0.4) return Y < 4 ? ICE[5] : ICE[4];
    }
    // barbs curling back
    if ((Y === 1 && (X === 4 || X === 5)) || (Y === 2 && X === 6)) return ICE[3];
    if ((Y === 7 && (X === 4 || X === 5)) || (Y === 6 && X === 6)) return ICE[2];
    if ((Y === 0 && X === 3) || (Y === 8 && X === 3)) return ICE[4];
    return null;
  });
  put('hook', outline(pad(hk), ICE[0]));
}

// ------------------------------------------------------------------ Mirelle arrows (pointing +x)
const WATER: RGB[] = ['#0a2a5c', '#2a7bff', '#3fb8f0', '#5cf0e0', '#b8fff4', '#ffffff'].map(hex);
{
  const a = spr(16, 5, (x, y) => {
    const X = Math.floor(x), Y = Math.floor(y);
    if (Y === 2 && X >= 2 && X <= 11) return X % 3 === 0 ? WATER[4] : WATER[3];
    // fletching: water fins
    if ((Y === 1 || Y === 3) && X >= 1 && X <= 3) return WATER[2];
    if ((Y === 0 || Y === 4) && X >= 0 && X <= 1) return WATER[1];
    const hx = X - 11;
    if (hx >= 0 && hx <= 4 && Math.abs(Y - 2) <= (4 - hx) * 0.5 + 0.3) return Y < 2 ? WATER[5] : WATER[4];
    return null;
  });
  put('tideArrow', outline(pad(a), WATER[0]));
  const b = spr(30, 11, (x, y) => {
    const X = Math.floor(x), Y = Math.floor(y);
    const dy = Y - 5;
    // spiralling shaft
    if (Math.abs(dy) <= 1 && X >= 4 && X <= 21) return dy === -1 ? WATER[4] : dy === 0 ? (X % 4 < 2 ? WATER[5] : WATER[3]) : WATER[2];
    // big fins
    if (X >= 0 && X <= 7) {
      const fin = Math.abs(dy) >= 2 && Math.abs(dy) <= 2 + (7 - X) * 0.45;
      if (fin) return Math.abs(dy) > 3 ? WATER[1] : WATER[2];
    }
    // trident-like head
    const hx = X - 21;
    if (hx >= 0 && hx <= 8 && Math.abs(dy) <= (8 - hx) * 0.55 + 0.3) return dy < 0 ? WATER[5] : dy === 0 ? WATER[4] : WATER[3];
    if (hx >= 0 && hx <= 3 && Math.abs(dy) >= 3 && Math.abs(dy) <= 4 - hx * 0.3) return WATER[3];
    return null;
  });
  put('bigArrow', outline(pad(b), WATER[0]));
}

// water crown splash frames (bottom-centre anchored), hand-drawn
const SPL = [
  ['...........', '.....w.....', '....wlw....', '....lml....', '...lmmml...', '..dmmmmmd..'],
  ['..w.....w..', '...l...l...', '...lw.wl...', '...lm.ml...', '..lmm.mml..', '.dmm...mmd.'],
  ['.w.......w.', '...........', '.l.......l.', '.lw.....wl.', 'lmm.....mml', 'dm.......md'],
  ['w.........w', '...........', '...........', 'l.........l', 'm.........m', 'dd.......dd'],
  ['...........', '...........', '...........', '...........', '.ll.....ll.', '..ddmmmdd..'],
];
const SPC: Record<string, RGB> = { w: WATER[5], l: WATER[4], m: WATER[3], d: WATER[1] };
SPL.forEach((g, i) => put('splash' + i, spr(11, 6, (x, y) => SPC[g[Math.floor(y)][Math.floor(x)]] ?? null)));

// ------------------------------------------------------------------ Korrin runes (white glyphs, tinted at draw)
const GLYPHS = [
  ['.#...', '.##..', '.#.#.', '.##..', '.#...', '.#...', '.#...'],
  ['#...#', '##.##', '#.#.#', '#...#', '#...#', '#...#', '#...#'],
  ['..#..', '.#.#.', '#...#', '.#.#.', '..#..', '..#..', '..#..'],
  ['#..#.', '#.#..', '##...', '#.#..', '#..#.', '#...#', '#...#'],
  ['.###.', '#...#', '..#..', '.#.#.', '#...#', '.....', '#####'],
  ['#...#', '.#.#.', '..#..', '.#.#.', '#...#', '#...#', '#...#'],
];
GLYPHS.forEach((g, i) => {
  const s = spr(5, 7, (x, y) => (g[Math.floor(y)][Math.floor(x)] === '#' ? [255, 248, 230] : null));
  put('rune' + i, outline(pad(s), [150, 70, 30]));
});

// ------------------------------------------------------------------ Garrick: sun sigil, spectral greatsword, shield
const SUN: RGB[] = ['#5a2a08', '#c25a12', '#ff8a2a', '#ffcf5a', '#fff2b0', '#ffffff'].map(hex);
{
  const s = spr(19, 19, (x, y) => {
    const dx = x - 9.5, dy = y - 9.5;
    const r = Math.hypot(dx, dy), a = Math.atan2(dy, dx);
    if (r < 3.2) return r < 1.8 ? SUN[5] : SUN[4];
    if (r > 4.2 && r < 5.4) return SUN[3];
    const ray = Math.abs(Math.sin(a * 6)) > 0.82 - (r - 5) * 0.02;
    const ray2 = Math.abs(Math.sin(a * 6 + Math.PI / 2)) > 0.93;
    if (r >= 5.4 && r < 9.3 && ray) return r < 7 ? SUN[4] : SUN[3];
    if (r >= 5.4 && r < 7.2 && ray2) return SUN[2];
    return null;
  });
  put('sunSigil', outline(s, SUN[1]));
  // spectral greatsword pointing down (plants into the ground), 13x46
  const sw = spr(13, 46, (x, y) => {
    const X = Math.floor(x), Y = Math.floor(y);
    const cxp = 6;
    const dx = X - cxp;
    // pommel
    if (Y <= 2) return Math.abs(dx) <= 1 ? (Y === 0 ? SUN[4] : SUN[3]) : null;
    // grip
    if (Y <= 8) return dx === 0 ? SUN[2] : Math.abs(dx) === 1 ? SUN[1] : null;
    // crossguard (winged)
    if (Y <= 11) {
      const wing = Math.abs(dx) <= 6 - (Y - 9) * (Math.abs(dx) > 3 ? 1.5 : 0);
      return wing ? (Y === 9 ? SUN[4] : SUN[3]) : null;
    }
    // blade
    const bl = Y - 12, len = 33;
    const half = bl < len - 6 ? 2.6 : 2.6 * (len - bl) / 6;
    if (Math.abs(dx) > half) return null;
    if (dx === 0) return SUN[5];
    if (dx < 0) return SUN[4];
    return Math.abs(dx) > 1.5 ? SUN[2] : SUN[3];
  });
  put('greatsword', outline(sw, SUN[1]));
  // ghost kite shield 15x18
  const sh = spr(15, 18, (x, y) => {
    const dx = (x - 7.5) / 7.5, v = y / 18;
    const half = v < 0.55 ? 1 : 1 - (v - 0.55) / 0.45;
    if (Math.abs(dx) > half * 0.98) return null;
    const rim = Math.abs(dx) > half * 0.98 - 0.22 || v < 0.09;
    if (rim) return dx < 0 ? SUN[4] : SUN[3];
    const r = Math.hypot(dx, (v - 0.4) * 1.6);
    if (r < 0.28) return r < 0.14 ? SUN[5] : SUN[4];
    return dx < 0 ? [70, 110, 210] : [45, 70, 160];
  });
  put('ghostShield', outline(sh, SUN[0]));
}

// ------------------------------------------------------------------ write
mkdirSync('public/art/fx/heroesA', { recursive: true });
writeFileSync('public/art/fx/heroesA/sheet.png', PNG.sync.write(png));
writeFileSync('public/art/fx/heroesA/sheet.json', JSON.stringify(rects));
console.log('baked', Object.keys(rects).length, 'sprites; used rows to', cy + rowH);
