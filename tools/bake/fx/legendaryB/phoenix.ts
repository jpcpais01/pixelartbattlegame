/**
 * Phoenix Ascendant: a colossal firebird "displayed" (facing the viewer, wings
 * spread), baked with the hero SDF pipeline. Anims:
 *   flap  8f loop  — slow mighty wingbeat
 *   wing  1f       — a single flaming wing (for the reborn hero's wings), right side
 * Usage: npx tsx tools/bake/fx/legendaryB/phoenix.ts [--preview]
 */
import { Builder, render, type Material } from '../../sdf';
import { hex } from '../../color';
import { pat } from '../../kit';
import type { V3 } from '../../mat';
import { pack, preview, type Item, type Img } from './pack';

const D = Math.PI / 180;
const mats: Record<string, Material> = {
  core: { ramp: [hex('#9a1a14'), hex('#d8361a'), hex('#ff7a1e'), hex('#ffc040'), hex('#fff2b0')], emissive: 1, sheen: 0.9 },
  plume: { ramp: [hex('#7a0e1c'), hex('#c0241a'), hex('#f05a1a'), hex('#ffa030'), hex('#ffe070')], emissive: 1, sheen: 0.8, pattern: pat.bands(9, 0.7, 1) },
  gold: { ramp: [hex('#a04a10'), hex('#e08a1a'), hex('#ffc23a'), hex('#ffe27a'), hex('#fffbd8')], emissive: 1, sheen: 0.9, pattern: pat.mottle(14, 0.3) },
  ember: { ramp: [hex('#5a0a20'), hex('#9a1424'), hex('#d8301c'), hex('#ff6a1e'), hex('#ffb040')], emissive: 1, sheen: 0.7, pattern: pat.bands(12, 0.8, 1) },
  beak: { ramp: [hex('#6a3008'), hex('#b0661a'), hex('#e8a838'), hex('#ffd878'), hex('#fff4c8')], emissive: 0.6, metal: 0.8 },
  eye: { ramp: [hex('#ffffff'), hex('#ffffff'), hex('#ffffff'), hex('#ffffff'), hex('#ffffff')], emissive: 1, flat: 4 },
};
const matNames = Object.keys(mats);
const matArr = matNames.map((m) => mats[m]);
const rig = { root: { parent: null, offset: [0, 0, 0] as V3 } };

const rnd = (i: number) => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

/** one wing: sx = +1 (viewer's right... character's left) / -1. e = elevation (deg), fold 0..1 */
function wing(b: Builder, sx: number, e: number, ph: number) {
  const S: V3 = [sx * 0.26, 0.42, -0.08];
  const a1 = (30 + e) * D, a2 = (20 + e * 0.8) * D, a3 = (12 + e * 0.55) * D;
  const L1 = 0.75, L2 = 0.95, L3 = 0.95;
  const E: V3 = [S[0] + sx * Math.cos(a1) * L1, S[1] + Math.sin(a1) * L1, S[2] - 0.05];
  const W: V3 = [E[0] + sx * Math.cos(a2) * L2, E[1] + Math.sin(a2) * L2, E[2] - 0.05];
  const T: V3 = [W[0] + sx * Math.cos(a3) * L3, W[1] + Math.sin(a3) * L3, W[2] - 0.05];
  const g = { group: 'wing' + sx, k: 0.05 };
  b.cone('root', S, E, 0.16, 0.11, 'core', g);
  b.cone('root', E, W, 0.11, 0.08, 'core', g);
  b.cone('root', W, T, 0.08, 0.03, 'gold', g);
  const pts = [S, E, W, T];
  const segL = [L1, L2, L3];
  const tot = L1 + L2 + L3;
  // flight feathers (trailing edge), from body to tip
  const N = 13;
  for (let i = 0; i < N; i++) {
    const s = (i + 0.5) / N;
    let d = s * tot, seg = 0;
    while (seg < 2 && d > segL[seg]) { d -= segL[seg]; seg++; }
    const f = d / segL[seg];
    const A = pts[seg], B = pts[seg + 1];
    const root: V3 = [A[0] + (B[0] - A[0]) * f, A[1] + (B[1] - A[1]) * f, A[2] + (B[2] - A[2]) * f - 0.02];
    // direction fans from straight down (inner) to along the wing (outer)
    const tipA = a3 - 14 * D;
    const down = -90 * D - 8 * D;
    const k = Math.pow(s, 1.6);
    const ang = down + (tipA - down) * k + Math.sin(ph * 2 * Math.PI + i * 0.7) * 3 * D;
    const len = (0.95 + 0.7 * Math.pow(s, 0.8)) * (0.92 + rnd(i * 3 + sx) * 0.16);
    const tip: V3 = [root[0] + sx * Math.cos(ang) * len, root[1] + Math.sin(ang) * len, root[2] - 0.08];
    const mat = i % 3 === 1 ? 'ember' : 'plume';
    b.cone('root', root, tip, 0.2 + 0.05 * s, 0.035, mat, { group: 'feather' + sx + '_' + (i % 2), k: 0.02, scale: [1, 1, 0.4] });
    // flame lick off the feather tip
    const lk = 0.25 + rnd(i * 7 + 2) * 0.25;
    const tip2: V3 = [tip[0] + sx * Math.cos(ang + 0.3 * sx) * lk, tip[1] + Math.sin(ang) * lk + 0.05, tip[2]];
    b.cone('root', tip, tip2, 0.04, 0.008, 'core', { group: 'lick' + sx, k: 0.02 });
  }
  // coverts: shorter golden row over the arm
  const NC = 10;
  for (let i = 0; i < NC; i++) {
    const s = (i + 0.5) / NC * 0.82;
    let d = s * tot, seg = 0;
    while (seg < 2 && d > segL[seg]) { d -= segL[seg]; seg++; }
    const f = d / segL[seg];
    const A = pts[seg], B = pts[seg + 1];
    const root: V3 = [A[0] + (B[0] - A[0]) * f, A[1] + (B[1] - A[1]) * f + 0.04, A[2] + (B[2] - A[2]) * f + 0.06];
    const ang = (-95 + 60 * Math.pow(s, 1.4)) * D + (a2 - 4 * D) * s * 0.5;
    const len = 0.42 + 0.25 * s;
    const tip: V3 = [root[0] + sx * Math.cos(ang) * len, root[1] + Math.sin(ang) * len, root[2] + 0.02];
    b.cone('root', root, tip, 0.16, 0.035, 'gold', { group: 'covert' + sx, k: 0.03, scale: [1, 1, 0.5] });
  }
}

function build(b: Builder, ph: number, e: number) {
  const bob = Math.sin(ph * 2 * Math.PI) * 0.06;
  // body: upright, chest forward
  b.ellip('root', [0, 0.1 + bob, 0.02], [0.42, 0.72, 0.36], 'core', { group: 'body', k: 0.12 });
  b.ellip('root', [0, 0.34 + bob, 0.16], [0.32, 0.36, 0.26], 'gold', { group: 'body', k: 0.12 });
  // neck + head
  b.cone('root', [0, 0.55 + bob, 0.08], [0, 1.0 + bob, 0.2], 0.2, 0.15, 'core', { group: 'body', k: 0.1 });
  b.sphere('root', [0, 1.1 + bob, 0.24], 0.2, 'core', { group: 'body', k: 0.08 });
  b.cone('root', [0, 1.08 + bob, 0.4], [0, 0.94 + bob, 0.66], 0.075, 0.012, 'beak', { group: 'beak', k: 0.02 });
  for (const s of [-1, 1]) b.sphere('root', [s * 0.1, 1.15 + bob, 0.38], 0.04, 'eye', { group: 'eye' });
  // crest of flame plumes, swept back and up
  const crest = [[0, 0.75, -0.35], [-0.18, 0.62, -0.4], [0.18, 0.62, -0.4], [-0.34, 0.45, -0.38], [0.34, 0.45, -0.38], [0, 0.95, -0.05]];
  crest.forEach((c, i) => {
    const base: V3 = [c[0] * 0.3, 1.24 + bob, 0.18];
    const wob = Math.sin(ph * 2 * Math.PI * 2 + i) * 0.05;
    const mid: V3 = [base[0] + c[0] * 0.5 + wob, base[1] + c[1] * 0.55, base[2] + c[2] * 0.5];
    const tip: V3 = [base[0] + c[0] * 1.1 + wob * 2, base[1] + c[1] * 1.15, base[2] + c[2] * 1.1];
    b.cone('root', base, mid, 0.09, 0.06, i % 2 ? 'plume' : 'core', { group: 'crest', k: 0.05 });
    b.cone('root', mid, tip, 0.06, 0.012, 'gold', { group: 'crest', k: 0.04 });
  });
  wing(b, 1, e, ph);
  wing(b, -1, e, ph);
  // streaming tail plumes
  const tails = [[0, 1.45], [-0.3, 1.3], [0.3, 1.3], [-0.65, 1.05], [0.65, 1.05]];
  tails.forEach(([dx, ln], i) => {
    let p: V3 = [dx * 0.2, -0.38 + bob, -0.05];
    const segs = 5;
    for (let s = 0; s < segs; s++) {
      const k = (s + 1) / segs;
      const sway = Math.sin(ph * 2 * Math.PI - s * 0.9 + i) * 0.12 * k;
      const q: V3 = [dx * 0.2 + dx * 1.1 * k + sway, -0.38 + bob - 2.3 * ln * k, -0.05 - 0.35 * k];
      const sw = s === 3 ? 1.9 : s === 4 ? 1.2 : 1;
      const r0 = 0.12 * (1 - (s / segs) * 0.6) * (s === 4 ? 1.9 : 1), r1 = s === 4 ? 0.015 : 0.12 * (1 - k * 0.6) * sw;
      b.cone('root', p, q, r0, r1, s >= 3 ? 'gold' : i % 2 ? 'ember' : 'plume', { group: 'tail' + i, k: 0.04, scale: [1, 1, 0.6] });
      p = q;
    }
  });
}

/** standalone wing for the reborn hero (viewer's right side; mirror for left) */
function buildWing(b: Builder, ph: number) {
  const e = 10 + Math.sin(ph * 2 * Math.PI) * 14;
  const sx = 1;
  const S: V3 = [0, 0, 0];
  const a1 = (28 + e) * D, a2 = (16 + e * 0.6) * D;
  const E: V3 = [sx * Math.cos(a1) * 0.45, Math.sin(a1) * 0.45, -0.05];
  const T: V3 = [E[0] + sx * Math.cos(a2) * 0.6, E[1] + Math.sin(a2) * 0.6, -0.08];
  b.cone('root', S, E, 0.07, 0.05, 'core', { group: 'arm', k: 0.03 });
  b.cone('root', E, T, 0.05, 0.02, 'gold', { group: 'arm', k: 0.03 });
  const N = 8;
  for (let i = 0; i < N; i++) {
    const s = (i + 0.5) / N;
    const A = s < 0.43 ? S : E, B = s < 0.43 ? E : T;
    const f = s < 0.43 ? s / 0.43 : (s - 0.43) / 0.57;
    const root: V3 = [A[0] + (B[0] - A[0]) * f, A[1] + (B[1] - A[1]) * f, -0.06];
    const ang = (-100 + (a2 / D + 90) * Math.pow(s, 1.3)) * D + Math.sin(ph * 6.28 + i) * 0.05;
    const len = 0.35 + 0.45 * s;
    const tip: V3 = [root[0] + sx * Math.cos(ang) * len, root[1] + Math.sin(ang) * len, -0.1];
    b.cone('root', root, tip, 0.06 + 0.02 * s, 0.012, i % 3 === 1 ? 'ember' : 'plume', { group: 'f' + (i % 2), k: 0.015, scale: [1, 1, 0.5] });
    const lk = 0.12 + rnd(i * 5 + Math.floor(ph * 8)) * 0.12;
    b.cone('root', tip, [tip[0] + sx * Math.cos(ang + 0.4) * lk, tip[1] + Math.sin(ang) * lk + 0.04, tip[2]], 0.025, 0.006, 'core', { group: 'lick', k: 0.01 });
  }
}

const items: Item[] = [];
const prev: Img[] = [];
const FLAP = 8;
for (let f = 0; f < FLAP; f++) {
  const ph = f / FLAP;
  // wingbeat: up-stroke slower than the down-stroke
  const e = 26 * Math.cos(ph * 2 * Math.PI) + 6;
  const b = new Builder(rig, {}, 0, matNames, 1);
  build(b, ph, e);
  const W = 300, H = 260, ax = 150, ay = 130;
  const fr = render(b, matArr, { pitch: 35, ppu: 30, w: W, h: H, ax, ay });
  items.push({ anim: 'flap', frame: f, img: fr, ax, ay });
  prev.push(fr);
}
const WING = 4;
for (let f = 0; f < WING; f++) {
  const b = new Builder(rig, {}, 0, matNames, 1);
  buildWing(b, f / WING);
  const W = 72, H = 72, ax = 8, ay = 44;
  const fr = render(b, matArr, { pitch: 35, ppu: 30, w: W, h: H, ax, ay });
  items.push({ anim: 'wing', frame: f, img: fr, ax, ay });
  prev.push(fr);
}
pack('phoenix', items);
if (process.argv.includes('--preview')) preview('/tmp/legB/phoenix-prev.png', prev, 2, 4);
