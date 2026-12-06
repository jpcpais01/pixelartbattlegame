/**
 * Ground painter: turns every horizontal 'paint' pixel of the raymarched
 * island into hand-placed-looking pixel art, working in screen pixels so every
 * joint is a clean 1 px line.
 *
 *   plaza   : a round rosette of ring-laid slabs around an engraved medallion,
 *             running-bond flagstones outside it, a slate inlay along the
 *             halfway line, nine inlaid bench pads; it weathers toward its rim
 *             (stains, cracks, moss in the joints, missing stones, grass)
 *   meadow  : layered grass with blade clusters, flower patches, dirt, pebbles
 *   terrace : coping along the quay wall, a worn court and path to the gate
 *
 * Method: pass 1 gives every pixel a slab id (sid), an engraving id (eid) and a
 * class; pass 2 draws joints where the sid changes to the right/below, bevels
 * (lit top/left rows, dark near-face row) and per-slab palettes; pass 3 adds
 * decorations (cracks, sprouts, petals, flowers). Shadow/AO from the raymarch
 * shift colours to a cool shadow tone with a hard edge.
 */
import { type RGB, hex, mix } from '../color';
import { type GBuf } from './render';
import { type Img } from './shade';
import { fbm2, hash2, hash2i, sstep } from './lib';
import { CX, Z_WALL, CANAL, Y_TERRACE, STAIR, ARCH, TREES } from './scene';
import { benchX, BENCH, BENCH_Z } from '../../../src/sim/hex';

const P = (...h: string[]) => h.map(hex);
/** 6-tone stone ramp: [joint, edge shade, stain, body, light, highlight] */
const S6 = (joint: string, shade: string, body: string, light: string, hi: string): RGB[] => {
  const [j, s, b, l, h] = P(joint, shade, body, light, hi);
  return [j, s, mix(s, b, 0.55), b, l, h];
};
const STONE: RGB[][] = [
  S6('#66565e', '#7c6c69', '#998878', '#ac9a87', '#c2b19b'),
  S6('#66565e', '#786866', '#928272', '#a69582', '#bba996'),
  S6('#66565e', '#80705f', '#9f8b73', '#b29d83', '#c6b296'),
  S6('#66565e', '#746a6c', '#8c8380', '#a1968e', '#b6ab9f'),
];
const COOL = hex('#8b86a6');
const BLUEG = S6('#4e4658', '#6c6874', '#878490', '#9c99a3', '#b1aeb6');
const SLATE = S6('#2e2a40', '#4b4660', '#5f5a76', '#736d88', '#8c86a0');
const PALE = S6('#4e4458', '#8b8090', '#ada296', '#c1b6a6', '#d6ccba');
const KERB = S6('#3a3450', '#6a6178', '#8b8390', '#a49b9f', '#bdb3ae');
const GRASS = P('#22493e', '#2f6344', '#437d46', '#5a944a', '#76ac52', '#9cc663');
const DIRT = P('#55403a', '#6f5444', '#8b6c53', '#a58565', '#bb9d7a');
const MOSS = P('#2f5039', '#40683f', '#578447', '#719d50');
const PETAL = P('#d97ea4', '#f4adc0', '#ffdfe3');
const FLOWERS = P('#fbf6ec', '#f4cd6a', '#f4adc0', '#9fd0ea', '#e7a0e0');
const AETHER = S6('#1f4652', '#2c6a78', '#3f95a2', '#5ab4bb', '#6cc8cc');
const GOLDL = S6('#5a3c26', '#8a6038', '#b88a48', '#cba05a', '#e2bd74');
const SHADOW_TINT = hex('#3c3466');

export function shadowOf(c: RGB): RGB {
  return mix([c[0] * 0.66, c[1] * 0.68, c[2] * 0.78], SHADOW_TINT, 0.14);
}

// classes
const NONE = 0, SLAB = 1, GRASSC = 2, DIRTC = 3;

// ------------------------------------------------------------------ geometry helpers

/** row breakpoints for running-bond paving: per row, sorted u boundaries */
function bondRows(seed: number, rows: number, u0: number, u1: number, minL: number, maxL: number) {
  const out: number[][] = [];
  for (let r = 0; r < rows; r++) {
    const b: number[] = [];
    let u = u0 - hash2i(r * 7 + seed, seed) * maxL;
    let k = 0;
    while (u < u1 + maxL) {
      b.push(u);
      u += minL + hash2i(r * 31 + k * 7 + seed, k + seed * 3) * (maxL - minL);
      k++;
    }
    out.push(b);
  }
  return out;
}
function bondIndex(b: number[], u: number) {
  let lo = 0, hi = b.length - 1;
  while (lo < hi) {
    const m = (lo + hi + 1) >> 1;
    if (b[m] <= u) lo = m; else hi = m - 1;
  }
  return lo;
}

// plaza field
const FIELD_RH = 0.62;
const FIELD_V0 = -5.25;
const FIELD = bondRows(11, 22, -9, 9, 0.72, 1.4);
// terrace court
const COURT_RH = 0.5;
const COURT = bondRows(23, 10, -9, 9, 0.5, 1.0);
// kerb blocks along the canal near bank and the terrace coping
const KERB_B = bondRows(37, 2, -11, 11, 0.7, 1.1);
// rosette rings
const ROS_R = [1.06, 1.6, 2.14, 2.7, 3.26];
const ROS_OUT = 3.4;
const RING_N = ROS_R.slice(0, -1).map((r, k) => Math.round((Math.PI * (r + ROS_R[k + 1])) / 0.8));
const RING_J = RING_N.map((n, k) => Array.from({ length: n }, (_, j) => (j + (hash2i(j * 3 + k * 17, 5) - 0.5) * 0.3) / n));

/** plaza outline value (<1 inside), with an organic edge */
function plazaE(u: number, v: number, x: number, z: number) {
  const a = Math.abs(u) / 5.15, b = Math.abs(v - 0.45) / 5.8;
  return Math.pow(a ** 4 + b ** 4, 1 / 4) + (fbm2(x * 0.7 + 3, z * 0.7 + 9, 3) - 0.5) * 0.34 + (fbm2(x * 2.1 + 7, z * 2.1, 2) - 0.5) * 0.1;
}
/** 0 on the board + bench footprint (kept pristine under the units), rising to 1 a little outside it */
function keepClean(u: number, v: number) {
  const board = Math.max(Math.abs(u) - 3.62, Math.abs(v) - 4.8);
  const bench = Math.max(Math.abs(u) - 4.5, Math.abs(v - 5.375) - 0.6);
  return sstep(0, 0.7, Math.min(board, bench));
}

interface Px {
  cls: number;
  sid: number;
  eid: number;
  pal: RGB[] | null;
  /** body tone offset (stains) */
  tone: number;
  emis: number;
  decay: number;
  terrace: boolean;
}

/** pads: false paints the bench strip as plain paving (the draft games' patch) */
export const groundOpts = { pads: true };

function classify(x: number, z: number, terrace: boolean, out: Px) {
  out.cls = NONE; out.sid = 0; out.eid = 0; out.pal = null; out.tone = 0; out.emis = 0; out.decay = 0; out.terrace = terrace;
  const u = x - CX, v = z;
  if (!terrace) {
    // canal near-bank kerb
    if (v < CANAL.z1 + 0.24) {
      const k = bondIndex(KERB_B[0], u);
      out.cls = SLAB; out.sid = 100000 + k; out.pal = KERB;
      out.tone = hash2i(k, 3) > 0.7 ? -1 : 0;
      return;
    }
    // bench pads
    for (let i = 0; groundOpts.pads && i < BENCH; i++) {
      const dx = x - benchX(i), dz = (z - BENCH_Z) * 1.0;
      const r = Math.hypot(dx, dz);
      if (r < 0.43) {
        out.cls = SLAB; out.sid = 200000 + i;
        if (r > 0.355) { out.pal = SLATE; out.eid = 1; return; }
        out.pal = PALE;
        out.eid = r < 0.075 ? 3 : r > 0.31 ? 2 : 0;
        if (out.eid === 3) out.pal = GOLDL;
        return;
      }
    }
    const kc = keepClean(u, v);
    const e = Math.min(plazaE(u, v, x, z), 0.78 + kc * 0.5);
    const decay = sstep(0.8, 1.0, e) * kc;
    out.decay = decay;
    if (e > 1.0) return meadow(x, z, out);
    const r = Math.hypot(u, v);
    // halfway inlay: runs out to the rim from the rosette's border (never across the medallion)
    if (Math.abs(v) < 0.075 && r > ROS_OUT + 0.06) {
      out.cls = SLAB; out.sid = 300000 + Math.floor((u + 20) / 1.3); out.pal = SLATE;
      if (Math.abs(v) < 0.02) { out.eid = 1; out.pal = AETHER; out.emis = 0.22 * sstep(ROS_OUT + 0.06, ROS_OUT + 0.9, r); }
      return;
    }
    let sid: number, pal: RGB[], h: number;
    if (r < ROS_R[0]) {
      // medallion: engraved rings + an eight-point star
      out.cls = SLAB; out.sid = 400000; out.pal = PALE;
      const ang = Math.atan2(v, u);
      const star = r < 0.9 - 0.5 * Math.abs(Math.sin((ang * 8) / 2)) ? 1 : 0;
      out.eid = (r > 0.92 ? 1 : 0) + (r > 0.22 ? 2 : 0) + star * 4;
      out.tone = r < 0.22 ? 0 : star ? 0 : -1;
      if (r < 0.22) out.pal = GOLDL;
      return;
    }
    if (r < ROS_OUT) {
      if (r > ROS_R[ROS_R.length - 1]) {
        // slate border ring
        const a = (Math.atan2(v, u) / (Math.PI * 2) + 1) % 1;
        sid = 500000 + Math.floor(a * 30);
        pal = PALE; h = 0.5;
      } else {
        let k = 0;
        while (r > ROS_R[k + 1]) k++;
        const a = (Math.atan2(v, u) / (Math.PI * 2) + 1 + hash2i(k, 9) * 0.5) % 1;
        const js = RING_J[k];
        let j = 0;
        while (j < js.length - 1 && a > js[j + 1]) j++;
        if (a < js[0]) j = js.length - 1;
        sid = 600000 + k * 100 + j;
        h = hash2i(k * 13 + j, 77);
        pal = STONE[Math.floor(h * 3.99) % 4];
        if (k === 0 && j % 2 === 0) pal = PALE;
      }
    } else {
      const row = Math.floor((v - FIELD_V0) / FIELD_RH);
      const k = bondIndex(FIELD[Math.max(0, Math.min(FIELD.length - 1, row))], u);
      sid = 700000 + row * 1000 + k;
      h = hash2i(row * 13 + k, 51);
      pal = STONE[Math.floor(h * 3.99) % 4];
      if (hash2i(row * 3 + k, 99) > 0.94) pal = BLUEG;
    }
    // weathering: missing stones near the rim
    if (decay > 0 && hash2(sid * 0.37, 4.1) < decay * 0.75) {
      out.decay = decay;
      return fbm2(x * 1.7, z * 1.7, 2) > 0.5 - decay * 0.2 ? meadow(x, z, out) : dirt(x, z, out);
    }
    out.cls = SLAB; out.sid = sid; out.pal = pal;
    // enemy half: cooler stone (a quiet team hint)
    if (v < 0 && pal !== SLATE) out.pal = pal.map((c) => mix(c, mix(COOL, c, 0.55), 0.3)) as RGB[];
    const st = fbm2(x * 0.9 + 21, z * 0.9 + 4, 3);
    out.tone = st > 0.64 ? -1 : st < 0.3 && h > 0.5 ? 1 : 0;
    return;
  }
  // ---------------- terrace (y = Y_TERRACE)
  const zz = z;
  if (zz > Z_WALL - 0.3) {
    const k = bondIndex(KERB_B[1], u);
    out.cls = SLAB; out.sid = 800000 + k; out.pal = KERB; out.tone = hash2i(k, 8) > 0.7 ? -1 : 0;
    return;
  }
  const court = Math.pow((Math.abs(u) / 3.4) ** 3 + (Math.abs(zz - (ARCH.z + 0.3)) / 1.6) ** 3, 1 / 3) + (fbm2(x * 1.3, z * 1.3 + 7, 3) - 0.5) * 0.3;
  const path = Math.abs(u) < STAIR.hw + 0.12 + (fbm2(x * 3, z * 3) - 0.5) * 0.15;
  const decay = sstep(0.7, 1.0, court);
  if (court < 1 || path) {
    const row = Math.floor((zz - -9.6) / COURT_RH);
    const k = bondIndex(COURT[Math.max(0, Math.min(COURT.length - 1, row))], u);
    const sid = 900000 + row * 1000 + k;
    if (!path && hash2(sid * 0.37, 4.1) < decay * 0.8) return meadow(x, z, out);
    const h = hash2i(row * 13 + k, 61);
    out.cls = SLAB; out.sid = sid; out.pal = STONE[Math.floor(h * 3.99) % 4]; out.decay = path ? 0.3 : decay;
    out.tone = fbm2(x * 1.4, z * 1.4) > 0.6 ? -1 : 0;
    return;
  }
  return meadow(x, z, out);
}

function meadow(x: number, z: number, out: Px) {
  out.cls = GRASSC; out.sid = 1; out.pal = GRASS;
  const n = fbm2(x * 0.42 + 40, z * 0.42, 4);
  out.tone = n > 0.63 ? 1 : n < 0.36 ? -1 : 0;
  // a few bare dirt patches
  if (fbm2(x * 0.7 + 70, z * 0.7 + 2, 3) > 0.72) { out.cls = DIRTC; out.pal = DIRT; out.tone = 0; }
}
function dirt(_x: number, _z: number, out: Px) {
  out.cls = DIRTC; out.sid = 2; out.pal = DIRT;
}

// ------------------------------------------------------------------ the painter

export interface PaintIn {
  g: GBuf;
  img: Img;
  paintMat: number;
  waterMat: number;
  ax: number;
  ay: number;
}

export function paintGround({ g, img, paintMat, waterMat }: PaintIn) {
  const { w, h } = g;
  const N = w * h;
  const cls = new Uint8Array(N);
  const sid = new Int32Array(N).fill(-1);
  const eid = new Int32Array(N);
  const tone = new Int8Array(N);
  const emis = new Float32Array(N);
  const decay = new Float32Array(N);
  const pal: (RGB[] | null)[] = new Array(N).fill(null);
  const isP = new Uint8Array(N);
  const q: Px = { cls: 0, sid: 0, eid: 0, pal: null, tone: 0, emis: 0, decay: 0, terrace: false };
  for (let i = 0; i < N; i++) {
    if (g.obj[i] < 0) continue;
    if (g.mat[i] === waterMat) { sid[i] = -2; continue; }
    if (g.mat[i] !== paintMat) continue;
    isP[i] = 1;
    classify(g.px[i], g.pz[i], g.py[i] > Y_TERRACE * 0.5, q);
    cls[i] = q.cls; sid[i] = q.cls === SLAB ? q.sid : -10 - q.cls; eid[i] = q.eid; tone[i] = q.tone; emis[i] = q.emis; decay[i] = q.decay; pal[i] = q.pal;
  }
  const col: RGB[] = new Array(N);
  const S = (i: number) => (i >= 0 && i < N ? sid[i] : -1);
  for (let i = 0; i < N; i++) {
    if (!isP[i]) continue;
    const px = i % w, py = (i / w) | 0;
    const x = g.px[i], z = g.pz[i];
    let c: RGB;
    if (cls[i] === SLAB) {
      const p = pal[i]!;
      const s = sid[i];
      const right = px < w - 1 ? S(i + 1) : s, down = S(i + w), up = S(i - w), left = px > 0 ? S(i - 1) : s;
      const joint = (right !== s && right !== -1) || (down !== s && down !== -1);
      if (joint) {
        // moss creeps along the joints toward the rim / in damp areas
        const m = fbm2(x * 0.9 + 5, z * 0.9 + 2, 3) + decay[i] * 0.45;
        c = m > 0.66 ? MOSS[hash2i(px, py) > 0.5 ? 1 : 0] : p[0];
      } else {
        const body = 3 + Math.min(0, tone[i]) + (tone[i] > 0 ? 1 : 0);
        let k = body;
        if (up !== s) k = 5;
        else if (left !== s) k = Math.max(k, 4);
        if (down !== s) k = 1;
        // engraving lines (medallion, pads)
        const e = eid[i];
        const er = px < w - 1 && sid[i + 1] === s ? eid[i + 1] : e, ed = sid[i + w] === s ? eid[i + w] : e;
        if (e !== er || e !== ed) k = 1;
        else if (sid[i - w] === s && eid[i - w] !== e) k = 4;
        // fine speckle (sparser in the middle of the board)
        const hs = hash2i(px * 7 + 3, py * 13 + 1);
        const dens = 0.018 + decay[i] * 0.05;
        if (k === body && hs < dens) k = 2;
        else if (k === body && hs > 1 - dens * 0.6) k = 4;
        c = p[Math.max(0, Math.min(5, k))];
        // moss patches over old stones near the rim
        if (decay[i] > 0.2 && fbm2(x * 2.2 + 9, z * 2.2, 3) + decay[i] * 0.3 > 0.78) c = MOSS[k >= 4 ? 3 : 2];
      }
    } else if (cls[i] === GRASSC) {
      c = grassPx(px, py, x, z, tone[i], sid, i, w);
    } else if (cls[i] === DIRTC) {
      const hs = hash2i(px * 5 + 1, py * 3 + 7);
      let k = 2 + (fbm2(x * 2, z * 2) > 0.55 ? 1 : 0);
      if (hs < 0.06) k = 1; else if (hs > 0.95) k = 4;
      if (sid[i - w] >= 0) k = 0;
      c = DIRT[k];
      // grass fringe on dirt edges
      if (sid[i - w] === -12 || sid[i + w] === -12) c = GRASS[1];
    } else {
      c = [img.color[i * 4], img.color[i * 4 + 1], img.color[i * 4 + 2]];
    }
    col[i] = c;
  }
  decorate(g, col, cls, sid, decay, isP, w, h);
  // shadows + write back (keep contour lines from the shader)
  for (let i = 0; i < N; i++) {
    if (!isP[i]) continue;
    if (img.line && img.line[i]) continue;
    let c = col[i];
    const sh = g.sh[i], ao = g.ao[i];
    if (sh < 0.5 || ao < 0.62) c = shadowOf(c);
    img.color[i * 4] = c[0]; img.color[i * 4 + 1] = c[1]; img.color[i * 4 + 2] = c[2]; img.color[i * 4 + 3] = 255;
    img.nrm[i * 4] = 128; img.nrm[i * 4 + 1] = 230; img.nrm[i * 4 + 2] = emis[i] * 255; img.nrm[i * 4 + 3] = 255;
  }
  // water: leave a hole (the animated water layer shows through)
  for (let i = 0; i < N; i++) if (sid[i] === -2) { img.color[i * 4 + 3] = 0; img.nrm[i * 4 + 3] = 0; }
}

// grass blade stamps (L light, M mid, D dark), bottom row = root
const BLADES = [
  ['L.L', '.L.', 'D.D'],
  ['.L.', 'LML', '.D.'],
  ['L..', '.L.', '.MD'],
  ['..L', '.L.', 'DM.'],
  ['L.L.', '.LL.', 'D..D'],
];
function grassPx(px: number, py: number, x: number, z: number, tone: number, sid: Int32Array, i: number, w: number): RGB {
  let k = 2 + tone;
  // stamped blade clusters on a jittered pixel grid
  const cw = 6, ch = 5;
  for (let oy = 0; oy <= 1; oy++) for (let ox = 0; ox <= 1; ox++) {
    const gx = Math.floor(px / cw) - ox, gy = Math.floor(py / ch) - oy;
    const hh = hash2i(gx * 3 + 11, gy * 7 + 5);
    if (hh < 0.4) continue;
    const st = BLADES[Math.floor(hash2i(gx + 5, gy + 9) * BLADES.length) % BLADES.length];
    const sx = gx * cw + Math.floor(hash2i(gx, gy + 3) * (cw - 2)), sy = gy * ch + Math.floor(hash2i(gx + 1, gy) * (ch - 2));
    const lx = px - sx, ly = py - sy;
    if (ly < 0 || ly >= st.length || lx < 0 || lx >= st[0].length) continue;
    const ch2 = st[ly][lx];
    if (ch2 === 'L') k = Math.max(k, 3 + tone) + (hh > 0.85 ? 1 : 0);
    else if (ch2 === 'M') k = Math.max(k, 2 + tone);
    else if (ch2 === 'D') k = Math.min(k, 1 + Math.min(tone, 0));
  }
  // dark rim where grass meets paving (stones sit a hair higher)
  if (sid[i - w] >= 0 || sid[i - 1] >= 0) k = Math.min(k, 1);
  // flower patches
  const fp = fbm2(x * 0.7 + 13, z * 0.7 + 1, 2);
  if (fp > 0.6) {
    const fx = Math.floor(px / 4), fy = Math.floor(py / 3);
    const fh = hash2i(fx * 5 + 2, fy * 3 + 9);
    if (fh > 0.82 && px % 4 === Math.floor(hash2i(fx, fy) * 3) && py % 3 === 1) {
      return FLOWERS[Math.floor(hash2i(Math.floor(x * 0.8), Math.floor(z * 0.8)) * FLOWERS.length) % FLOWERS.length];
    }
  }
  return GRASS[Math.max(0, Math.min(5, k))];
}

/** pixel-space decorations: cracks, joint sprouts, petals under trees, pebbles */
function decorate(g: GBuf, col: RGB[], cls: Uint8Array, sid: Int32Array, decay: Float32Array, isP: Uint8Array, w: number, h: number) {
  const N = w * h;
  // slab centroids
  const acc = new Map<number, number[]>();
  for (let i = 0; i < N; i++) {
    if (!isP[i] || cls[i] !== SLAB) continue;
    const a = acc.get(sid[i]) ?? [0, 0, 0, i];
    a[0] += i % w; a[1] += (i / w) | 0; a[2]++;
    acc.set(sid[i], a);
  }
  // cracks: short random walks from inside a slab, staying inside it
  for (const [s, a] of acc) {
    if (a[2] < 60) continue;
    const i0 = a[3];
    const dk = decay[i0];
    if (hash2(s * 0.71, 2.2) > 0.1 + dk * 0.35) continue;
    let x = Math.round(a[0] / a[2] + (hash2(s, 5) - 0.5) * 6), y = Math.round(a[1] / a[2] + (hash2(s, 6) - 0.5) * 4);
    let dir = hash2(s, 7) > 0.5 ? 1 : -1;
    const len = 4 + Math.floor(hash2(s, 8) * 9);
    for (let k = 0; k < len; k++) {
      const i = y * w + x;
      if (x < 1 || y < 1 || x >= w - 1 || y >= h - 1 || sid[i] !== s) break;
      const base = col[i];
      col[i] = mix(base, [40, 30, 50], 0.55);
      const j = i + w;
      if (sid[j] === s) col[j] = mix(col[j], [255, 245, 225], 0.18);
      const r = hash2(s * 3 + k, 9.9);
      if (r < 0.55) x += dir; else if (r < 0.85) y += 1; else { y -= 1; dir = -dir; }
    }
  }
  for (let i = w; i < N - w; i++) {
    if (!isP[i]) continue;
    const px = i % w, py = (i / w) | 0;
    const x = g.px[i], z = g.pz[i];
    // sprouts out of joints near the rim
    if (cls[i] === SLAB && decay[i] > 0.15 && sid[i + w] !== sid[i] && sid[i + w] >= 0) {
      const hs = hash2i(px * 11 + 1, py * 5 + 3);
      if (hs < decay[i] * 0.22) {
        col[i] = GRASS[4];
        if (hs < decay[i] * 0.1 && isP[i - w]) col[i - w] = GRASS[5];
      }
    }
    // petals under the blossom trees and drifting toward the stairs
    for (const t of TREES) {
      const d = Math.hypot(x - t.x, (z - t.z) * 1.2);
      if (d < 2.2 && hash2i(px * 3 + 7, py * 7 + 1) < (1 - d / 2.2) ** 2 * 0.2) col[i] = PETAL[hash2i(px, py * 3) > 0.6 ? 2 : 1];
    }
    // pebbles on dirt
    if (cls[i] === DIRTC && hash2i(px * 5 + 9, py * 11 + 2) < 0.05) { col[i] = DIRT[4]; if (isP[i + w]) col[i + w] = DIRT[0]; }
  }
}

/** ground class at a world point (for prop placement): 'stone' | 'grass' | 'dirt' | 'none', plus rim decay */
export function groundAt(x: number, z: number, terrace: boolean): { kind: string; decay: number } {
  const q: Px = { cls: 0, sid: 0, eid: 0, pal: null, tone: 0, emis: 0, decay: 0, terrace };
  classify(x, z, terrace, q);
  return { kind: q.cls === SLAB ? 'stone' : q.cls === GRASSC ? 'grass' : q.cls === DIRTC ? 'dirt' : 'none', decay: q.decay };
}
