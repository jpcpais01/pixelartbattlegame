/**
 * Aetherfall Sanctum (v2) — a large floating sky-island with an ancient
 * paved plaza, modelled as SDFs in the game's world space (x right, z toward
 * the viewer, y up; units = hex units; the board is centred on x = CX).
 *
 *   back terrace (y 0.9)  : ruined sanctum gate + hovering crystal, broken
 *                           columns, blossom trees, crystal clusters
 *   quay wall + canal     : dressed-stone wall with two spouts pouring into a
 *                           canal that runs the width of the island and spills
 *                           off both sides; central stairs climb over it
 *   main level (y 0)      : one continuous plaza (painted by ground.ts — no
 *                           hexes), rune obelisks marking the halfway line,
 *                           bench pads, lanterns, meadow toward the rim
 *   underside             : strata cliffs tapering to a point, roots, crystals,
 *                           spouts feeding long front waterfalls
 *
 * Horizontal ground tops get the 'paint' material: ground.ts paints them pixel
 * by pixel after the raymarch (flagstones, grass, inlays) using this module's
 * layout. Layers: 'ground' bakes into the static island texture; 'p:*' style
 * sprite objects are baked separately and animated at runtime.
 */
import { type RGB, hex } from '../color';
import type { Mat } from './shade';
import type { Obj } from './render';
import {
  vnoise2, vnoise3, fbm2, fbm3, hash2, clamp, smin,
  sdBox, sdCylY, sdHex2, sdTaper, sdSphere, sdEllipsoid,
} from './lib';

export interface SceneParams {
  /** 'ground' or a sprite name */
  mode: string;
  /** animation phase 0..1 */
  t?: number;
  variant?: number;
}

// ------------------------------------------------------------------ layout (shared with ground.ts and the runtime via map.json)

/** plaza / board centre x */
export const CX = 0;
export const Y_TERRACE = 0.9;
/** quay wall face (terrace front) */
export const Z_WALL = -6.4;
/** canal between the wall and the plaza's near bank */
export const CANAL = { z0: Z_WALL, z1: -5.23, y: -0.24, bottom: -0.55 };
/** |x| of the canal mouths (where the water spills off the island) */
export const CANAL_END = 9.3;
export const ARCH = { x: CX, z: -7.8, base: Y_TERRACE, px: 1.22, ph: 1.55, R: 1.22 };
export const ARCH_CRYSTAL = { x: CX, y: Y_TERRACE + 1.55, z: -7.8 };
export const SPOUTS = [CX - 2.45, CX + 2.45];
export const STAIR = { hw: 0.78, z0: -4.99 };
/** rune obelisks at the ends of the halfway line */
export const OBELISKS = [{ x: CX - 4.42, z: 0 }, { x: CX + 4.42, z: 0 }];
export const OBELISK_H = 1.5;
export const LANTERNS = [{ x: CX - 4.58, z: 4.8 }, { x: CX + 4.58, z: 4.8 }];
export const LANTERN_Y = 0.98;
export const TREES = [
  { x: CX - 5.35, z: -7.95, seed: 1, s: 1.05 },
  { x: CX + 5.45, z: -8.2, seed: 2, s: 1.0 },
];
/** bronze fire braziers flanking the head of the stairs on the terrace */
export const BRAZIERS = [{ x: CX - 1.38, z: -6.78 }, { x: CX + 1.38, z: -6.78 }];
export const BRAZIER_H = 0.66;
/** blossom trees out on the side meadows (main level) */
export const MEADOW_TREES = [
  { x: CX - 6.95, z: -2.85, seed: 3, s: 0.8 },
  { x: CX + 6.55, z: 3.35, seed: 4, s: 0.62 },
];
/** a ring of rune-cut standing stones on the right meadow */
export const STONE_RING = { x: CX + 7.45, z: 0.15, r: 0.95 };
export const RING_STONES = [0, 1, 2, 3, 4, 5].map((i) => {
  const a = (i / 6) * Math.PI * 2 + 0.35;
  const h = [0.95, 0.7, 1.05, 0.55, 0.85, 0.4][i];
  return { x: STONE_RING.x + Math.cos(a) * STONE_RING.r, z: STONE_RING.z + Math.sin(a) * STONE_RING.r * 0.8, h, tilt: (hash2(i, 4.4) - 0.5) * 0.25, a };
});
/** a toppled column on the left meadow: [x, z] of its base, lying along angle ang */
export const FALLEN = { x: CX - 6.05, z: 0.45, ang: 3.45, len: 1.5 };
/** round leafy bushes [x, z, size] around the plaza edges */
export const BUSHES: number[][] = [
  [CX - 5.75, -4.35, 0.3], [CX - 7.85, -4.0, 0.36], [CX - 5.85, -1.05, 0.27], [CX - 7.55, 0.15, 0.3], [CX - 6.55, 2.95, 0.28], [CX - 5.7, 4.75, 0.25],
  [CX + 5.85, -1.25, 0.3], [CX + 8.35, -2.0, 0.36], [CX + 5.9, 2.0, 0.27], [CX + 8.4, 1.75, 0.3], [CX + 6.1, -4.4, 0.28], [CX + 7.75, -3.7, 0.32], [CX + 5.75, 4.9, 0.25],
];
export const CLUSTERS: { x: number; z: number; y: number; s: number; seed: number }[] = [
  { x: CX - 3.65, z: -7.25, y: Y_TERRACE, s: 0.95, seed: 1 },
  { x: CX + 3.75, z: -7.2, y: Y_TERRACE, s: 0.85, seed: 2 },
  { x: CX - 5.55, z: 2.55, y: 0, s: 0.75, seed: 3 },
  { x: CX + 5.65, z: -2.75, y: 0, s: 0.7, seed: 4 },
];

// ------------------------------------------------------------------ materials

const mats: Mat[] = [];
const M: Record<string, number> = {};
function mat(name: string, m: Mat) {
  M[name] = mats.length;
  mats.push(m);
}
export function materials() {
  return mats;
}
export function matId(name: string) {
  return M[name];
}

const mottle = (f: number, a: number) => (x: number, y: number, z: number) => (vnoise3(x * f, y * f, z * f) - 0.5) * 2 * a;
const speck = (f: number, th: number, a: number) => (x: number, y: number, z: number) => (vnoise3(x * f + 7, y * f, z * f) > th ? a : 0);
const R5 = (...h: string[]): RGB[] => h.map(hex);

const stonePat = (x: number, y: number, z: number) => mottle(3, 0.4)(x, y, z) + speck(13, 0.84, -0.7)(x, y, z) + speck(17, 0.91, 0.6)(x + 3, y, z);
const rockPat = (x: number, y: number, z: number) => {
  const strata = Math.sin(y * 9 + vnoise2(x * 1.5, z * 1.5) * 4) * 0.35;
  return strata + mottle(2.5, 0.45)(x, y, z) + speck(11, 0.8, -0.9)(x, y, z);
};

// painted by ground.ts (the ramp here is only a fallback)
mat('paint', { ramp: R5('#3b3550', '#6e6378', '#9d9087', '#c4b5a0', '#ddd0ba'), noLines: true, noRim: true });
// cliffs
mat('grassLip', { ramp: R5('#183a3c', '#245244', '#3a7446', '#5a9549', '#83b458'), pattern: (x, y, z) => (vnoise2(x * 9, y * 3 + z * 9) > 0.6 ? 0.8 : 0), haze: 0.6 });
mat('soil', { ramp: R5('#2e2030', '#4a3138', '#6b4638', '#8a5f45', '#a57a55'), pattern: mottle(6, 0.5), haze: 0.7 });
mat('rockA', { ramp: R5('#3d2f45', '#6a4f58', '#9a7564', '#c09a77', '#dcbf95'), pattern: rockPat, dither: 1, haze: 1 });
mat('rockB', { ramp: R5('#382b40', '#5d4552', '#86655c', '#a98468', '#c6a582'), pattern: rockPat, dither: 1, haze: 1 });
mat('rockU', { ramp: R5('#2a2238', '#43364c', '#5d4b5c', '#776270', '#917b84'), pattern: rockPat, dither: 1, haze: 1 });
mat('root', { ramp: R5('#2f2230', '#4c3437', '#6e4b3c', '#8f674c', '#ad8660'), pattern: (x, y, z) => (vnoise3(x * 3, y * 14, z * 3) > 0.62 ? 0.8 : 0), haze: 0.8 });
mat('rootMoss', { ramp: R5('#2a4a3a', '#3f6a3f', '#6b9446', '#93b85a', '#bcd77a'), pattern: mottle(9, 0.6), haze: 0.8 });
// worked stone (warm cream, cool violet shadows)
mat('stone', { ramp: R5('#46405c', '#7a7189', '#b0a69f', '#d7cbb6', '#f1e8d6'), pattern: stonePat, bias: -0.4, haze: 0.4 });
mat('stoneDark', { ramp: R5('#3b3550', '#635b74', '#8f8590', '#b5aa9e', '#d4cbbb'), pattern: stonePat, haze: 0.5 });
mat('stoneTread', { ramp: R5('#46405c', '#7a7189', '#a99f9c', '#cbbfae', '#e2d8c6'), pattern: stonePat, bias: -1, haze: 0.4 });
mat('stoneRiser', { ramp: R5('#2f2a42', '#4c4560', '#6e6578', '#8f8590', '#b0a69f'), pattern: stonePat, bias: -0.5, haze: 0.4 });
mat('brick', { ramp: R5('#433b55', '#6e6378', '#9d9087', '#c4b5a0', '#ddd0ba'), pattern: stonePat, haze: 0.5 });
mat('brickB', { ramp: R5('#3e3650', '#655b72', '#8e8380', '#b3a593', '#cdc0aa'), pattern: stonePat, haze: 0.5 });
mat('mortar', { ramp: R5('#2c2638', '#3e3549', '#554a5c', '#6a5f6e', '#7f7480'), haze: 0.5, noLines: true });
mat('wetStone', { ramp: R5('#262238', '#36304a', '#4a4560', '#5f5a74', '#757088'), pattern: stonePat, haze: 0.3 });
mat('moss', { ramp: R5('#2a4a3a', '#3f6a3f', '#6b9446', '#93b85a', '#bcd77a'), pattern: mottle(10, 0.6), bias: -0.5 });
mat('ivy', { ramp: R5('#1c4038', '#2a5c40', '#467d44', '#6a9e4c', '#93bf5e'), pattern: mottle(14, 0.7), bias: -0.6, noLines: true });
mat('gold', { ramp: R5('#6a4020', '#a8692a', '#e0a33c', '#f4cd6a', '#fff0b0'), bias: -0.5, noLines: true });
mat('runeGold', { ramp: R5('#6a4020', '#a8692a', '#e0a33c', '#ffd97a', '#fff3c4'), flat: 3, emissive: 0.7, noLines: true, noRim: true });
mat('lampGlass', { ramp: R5('#a8692a', '#e0a33c', '#ffd97a', '#fff1c0', '#ffffff'), flat: 3, emissive: 0.9, noLines: true, noRim: true });
mat('slate', { ramp: R5('#2a2640', '#403b5a', '#5c5679', '#7c7698', '#9f99b6'), pattern: mottle(3, 0.3), bias: -0.5 });
mat('grout', { ramp: R5('#1c1626', '#241d30', '#2c2438', '#362d44', '#40364e'), flat: 2, noLines: true, noRim: true });
// water / crystal
mat('water', { ramp: R5('#2f4f7a', '#3f73a0', '#5f9cc4', '#8cc5e0', '#d4f1f6'), flat: 2, noLines: true, noRim: true });
mat('crystal', { ramp: R5('#1d4f74', '#2a86aa', '#46c3d6', '#86e2e2', '#d2f6f2'), emissive: 0.22, pattern: (x, y, z) => (vnoise3(x * 5, y * 5, z * 5) > 0.75 ? 0.6 : 0) });
mat('crystalCore', { ramp: R5('#2a86aa', '#46c3d6', '#93efea', '#c8f4f0', '#ffffff'), flat: 3, emissive: 0.45 });
// aether veil filling the sanctum gate (4 flat tones; picked per pixel by veilMat)
for (let i = 0; i < 5; i++) mat('veil' + i, { ramp: R5('#1e2452', '#2a3a74', '#33598f', '#3f84a6', '#78c8cf'), flat: i, emissive: 0.3, noLines: true, noRim: true });
mat('rune', { ramp: R5('#1d5a7a', '#2f93b0', '#4fd0dc', '#8ae6e4', '#e8fffb'), flat: 3, emissive: 0.45, noLines: true, noRim: true });
// flora
mat('bark', { ramp: R5('#2f2230', '#4c3437', '#6e4b3c', '#8f674c', '#ad8660'), pattern: (x, y, z) => (vnoise3(x * 9, y * 2.5, z * 9) > 0.62 ? 0.8 : vnoise3(x * 9, y * 2.5, z * 9) < 0.3 ? -0.7 : 0) });
const leafy = (f: number) => (x: number, y: number, z: number) => {
  const v = vnoise3(x * f + 3.1, y * f, z * f);
  return v > 0.66 ? 0.7 : v < 0.3 ? -0.7 : 0;
};
mat('blossom', { ramp: R5('#5c3466', '#9a4f86', '#d97ea4', '#f4adc0', '#ffdfe3'), pattern: leafy(5), sheen: 0.95 });
mat('blossom2', { ramp: R5('#64386a', '#a65a8c', '#e693b0', '#f9c3cd', '#fff0ef'), pattern: leafy(6), sheen: 0.95 });
mat('bronze', { ramp: R5('#3a2418', '#6a4020', '#9a6a2e', '#c89a4a', '#ecd08a'), sheen: 0.8, bias: -0.3 });
mat('coal', { ramp: R5('#1e1418', '#3a1e1a', '#6a2a14', '#a8441a', '#e07a2a'), flat: 2, emissive: 0.25, noLines: true });
mat('coalHot', { ramp: R5('#a8441a', '#e07a2a', '#ffb24a', '#ffe08a', '#fff4d0'), flat: 3, emissive: 0.6, noLines: true, noRim: true });
mat('leaf', { ramp: R5('#1c4038', '#2f6b45', '#4f8f47', '#78b04e', '#a8cf68'), pattern: leafy(7), sheen: 0.6 });
mat('leafDark', { ramp: R5('#183a3c', '#245244', '#3a7446', '#5a9549', '#83b458'), pattern: leafy(8), sheen: 0.5 });
mat('tuft', { ramp: R5('#2f6b45', '#4f8f47', '#78b04e', '#a4cc66', '#cfe68e'), outline: hex('#2a5a40'), noRim: true });
mat('tuftDark', { ramp: R5('#245244', '#3a7446', '#5a9549', '#83b458', '#a4cc66'), outline: hex('#2a5a40'), noRim: true });
mat('fern', { ramp: R5('#1f4a3f', '#2f6b45', '#4f8f47', '#78b04e', '#a4cc66'), outline: hex('#1d4238'), noRim: true });
mat('grass', { ramp: R5('#1f4a3f', '#2f6b45', '#4f8f47', '#78b04e', '#a4cc66'), bias: -0.6, pattern: mottle(5, 0.5), haze: 0.5 });
mat('flowerY', { ramp: R5('#a8692a', '#e0a33c', '#f4cd6a', '#ffe9a0', '#fff8d8'), flat: 3, noLines: true });
mat('flowerP', { ramp: R5('#9a4f86', '#d97ea4', '#f4adc0', '#ffd0de', '#fff0f4'), flat: 3, noLines: true });
mat('flowerB', { ramp: R5('#3f73a0', '#5f9cc4', '#8cc5e0', '#cdeaff', '#f2fbff'), flat: 3, noLines: true });
mat('cloth', { ramp: R5('#2a1d4a', '#45307a', '#6a4fb0', '#8f74cf', '#b7a0e6'), sheen: 0.8 });
mat('clothTrim', { ramp: R5('#6a4020', '#a8692a', '#e0a33c', '#f4cd6a', '#fff0b0'), sheen: 0.7 });

// ------------------------------------------------------------------ helpers

function extrude(d2: number, y: number, y0: number, y1: number, r = 0) {
  const dy = Math.abs(y - (y0 + y1) / 2) - (y1 - y0) / 2 + r;
  const dx = d2 + r;
  const mx = dx > 0 ? dx : 0, my = dy > 0 ? dy : 0;
  return Math.min(Math.max(dx, dy), 0) + Math.sqrt(mx * mx + my * my) - r;
}

const ICX = CX, ICZ = -1.7;
/** island outline: signed 2D distance (negative inside) */
export function islandD2(x: number, z: number) {
  const rx = 9.3, rz = z > ICZ ? 8.3 : 8.5;
  const dx = Math.abs(x - ICX) / rx, dz = Math.abs(z - ICZ) / rz;
  const n = 2.5;
  const r = Math.pow(Math.pow(dx, n) + Math.pow(dz, n), 1 / n);
  let d = (r - 1) * 6.8;
  // bays and headlands, finer crumble everywhere
  d += (fbm2(x * 0.24 + 11, z * 0.24 + 5, 3) - 0.5) * 4.2;
  d += (fbm2(x * 0.5 + 3, z * 0.5, 3) - 0.5) * 1.4;
  // the plaza, the bench strip and the terrace court stay solid (rounded keep)
  const kx = Math.abs(x - CX) - 5.5, kz = Math.max(z - 6.3, -9.15 - z);
  const keep = Math.hypot(Math.max(kx, 0), Math.max(kz, 0)) + Math.min(Math.max(kx, kz), 0) - 0.0;
  d = Math.min(d, keep);
  // the canal leaves the island through a clean, squared-off mouth on both sides
  const wm = clamp((1.35 - Math.abs(z - (CANAL.z0 + CANAL.z1) / 2)) / 0.5, 0, 1);
  if (wm > 0) d = d * (1 - wm) + (Math.abs(x - CX) - CANAL_END) * wm;
  // ...and the rim recedes on both sides of it, so the mouths stand out like spillway headlands
  // (nothing near a spill sticks out past it, so the falls hang free in the sky)
  const dzm = Math.abs(z - (CANAL.z0 + CANAL.z1) / 2);
  if (dzm < 4.2) d = Math.max(d, Math.abs(x - CX) - (CANAL_END - 0.6 * Math.max(0, dzm - 0.62) + Math.max(0, dzm - 2.7) * 1.6));
  return d;
}

/** outermost island x along a row z, on side s (-1 left, +1 right) */
export function rimX(z: number, s: number) {
  let x = CX;
  while (Math.abs(x - CX) < 12 && islandD2(x, z) < 0) x += s * 0.01;
  return x;
}
const ZC = (CANAL.z0 + CANAL.z1) / 2;
export const CANAL_ENDS = [CX - CANAL_END, CX + CANAL_END];
/** stone piers flanking each canal mouth on the near bank */
export const PIERS = CANAL_ENDS.map((x) => ({ x: x - Math.sign(x - CX) * 0.27, z: CANAL.z1 + 0.25 }));

// ------------------------------------------------------------------ the island body (ground, cliffs)

function topD(x: number, y: number, z: number) {
  // main level + raised back terrace (crisp quay wall)
  let d = Math.min(y, Math.max(y - Y_TERRACE, z - Z_WALL));
  // canal channel along the wall foot (open at both island sides)
  const ch = Math.max(Math.abs(z - ZC) - (CANAL.z1 - CANAL.z0) / 2, CANAL.bottom - y);
  d = Math.max(d, -ch);
  return d;
}

const taper = (depth: number) => depth * 0.08 + depth * depth * depth * 0.011;
function islandBody(x: number, y: number, z: number) {
  const depth = -y;
  let side = islandD2(x, z);
  if (depth > 0) {
    side += taper(depth);
    // strata ledges
    const k = y * 2.1 + vnoise2(x * 0.6, z * 0.6) * 1.6;
    side += Math.abs(k - Math.round(k)) * 0.28;
    side += (fbm3(x * 0.7, y * 0.45, z * 0.7, 3) - 0.5) * 1.5 * Math.min(1, depth * 0.6);
  } else {
    side += (vnoise3(x * 2, y * 2, z * 2) - 0.5) * 0.12;
  }
  let d = Math.max(side * 0.62, topD(x, y, z));
  for (const s of STALACTITES) {
    if (Math.abs(x - s[0]) > 1.6 || Math.abs(z - s[2]) > 1.6) { if (y < -0.5 && d > 0.6) d = 0.6; continue; }
    const dd = sdTaper(x, y, z, s[0], s[1], s[2], s[0] + s[5], s[1] - s[3], s[2] + s[6], s[4], 0.04);
    d = smin(d, dd + (vnoise3(x * 3, y * 3, z * 3) - 0.5) * 0.12, 0.35);
  }
  return d;
}

function undersideDepth(x: number, z: number) {
  const d2 = islandD2(x, z);
  if (d2 >= 0) return 0;
  let lo = 0, hi = 14;
  for (let i = 0; i < 30; i++) {
    const m = (lo + hi) / 2;
    if (taper(m) < -d2) lo = m; else hi = m;
  }
  return lo;
}
function rimPoint(a: number): [number, number] {
  let r = 3;
  while (r < 12 && islandD2(ICX + Math.cos(a) * r, ICZ + Math.sin(a) * r) < 0) r += 0.02;
  return [ICX + Math.cos(a) * r, ICZ + Math.sin(a) * r];
}
/** z of the front cliff surface at (x, y) (noise-free body) */
export function frontZ(x: number, y: number) {
  const depth = -y;
  let z = 9;
  while (z > 0 && islandD2(x, z) + taper(Math.max(0, depth)) > 0) z -= 0.01;
  return z;
}
export const UNDER_CRYSTALS = [
  { x: CX - 3.4, y: -1.6, s: 0.95 },
  { x: CX + 0.9, y: -2.5, s: 1.25 },
  { x: CX + 4.3, y: -1.5, s: 0.85 },
].map((u) => ({ ...u, z: frontZ(u.x, u.y) - 0.12 }));
export const FRONT_SPOUTS = [CX - 1.85, CX + 2.45].map((x) => ({ x, y: -0.95, z: frontZ(x, -0.95) }));
function frontSpoutD(x: number, y: number, z: number) {
  let d = 1e9;
  for (const f of FRONT_SPOUTS) {
    const lx = x - f.x, ly = y - f.y, lz = z - f.z;
    let s = sdBox(lx, ly - 0.05, lz + 0.05, 0.3, 0.26, 0.12, 0.05);
    const pipe = Math.max(Math.hypot(lx, ly) - 0.14, Math.abs(lz - 0.12) - 0.2);
    s = Math.min(s, pipe);
    s = Math.max(s, -Math.max(Math.hypot(lx, ly) - 0.075, -(lz - 0.15)));
    s = Math.min(s, Math.max(Math.hypot(lx, ly) - 0.17, Math.abs(lz - 0.3) - 0.04, 0.1 - Math.hypot(lx, ly)));
    d = Math.min(d, s);
  }
  return d;
}
function frontSpoutMat(x: number, y: number, z: number, _nx: number, ny: number) {
  for (const f of FRONT_SPOUTS) {
    const lx = x - f.x, ly = y - f.y, lz = z - f.z;
    if (Math.abs(lx) > 0.5) continue;
    if (Math.hypot(lx, ly) < 0.09 && lz < 0.3) return M.grout;
    if (lz > 0.24 && Math.hypot(lx, ly) < 0.18) return M.gold;
    if (ny > 0.5 && vnoise3(x * 8, y * 8, z * 8) > 0.45) return M.moss;
  }
  return M.stoneDark;
}

const STALACTITES: number[][] = [];
{
  const R = (i: number) => hash2(i * 3.1, 7.7);
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * Math.PI * 2 + R(i) * 0.25;
    const f = 0.45 + R(i + 40) * 0.4;
    const [rx, rz] = rimPoint(a);
    const x = ICX + (rx - ICX) * f, z = ICZ + (rz - ICZ) * f;
    const dep = undersideDepth(x, z);
    STALACTITES.push([x, -dep + 0.5, z, 1.0 + R(i + 9) * 2.2, 0.3 + R(i + 5) * 0.4, (R(i + 11) - 0.5) * 0.5, (R(i + 13) - 0.5) * 0.5]);
  }
}

function brick(u: number, v: number, bw: number, bh: number) {
  const row = Math.floor(v / bh);
  const off = row & 1 ? bw * 0.5 : 0;
  const fu = (((u + off) % bw) + bw) % bw, fv = ((v % bh) + bh) % bh;
  if (fu < 0.035 || fv < 0.035) return M.mortar;
  const h = hash2(Math.floor((u + off) / bw), row);
  return h > 0.72 ? M.stoneDark : h > 0.4 ? M.brickB : M.brick;
}

/** ivy hanging from the terrace lip: strands of varying length */
function ivyAt(x: number, y: number) {
  const k = Math.floor(x * 10);
  const len = hash2(k, 3.3) < 0.55 ? 0 : 0.1 + hash2(k, 5.1) * hash2(k + 1, 7.7) * 0.75;
  const patch = vnoise2(x * 0.9 + 4, 1.7) > 0.5;
  return patch && Y_TERRACE - y < len;
}

function islandMat(x: number, y: number, z: number, nx: number, ny: number, nz: number) {
  void nx;
  const topY = z < Z_WALL ? Y_TERRACE : 0;
  // quay wall: dressed stone blocks, wet & mossy near the waterline, ivy from the top
  if (z < Z_WALL + 0.02 && z > Z_WALL - 0.3 && y > CANAL.bottom - 0.05 && y < Y_TERRACE - 0.015 && nz > 0.5 && islandD2(x, z) < -0.3) {
    if (ivyAt(x, y)) return M.ivy;
    if (y < CANAL.y + 0.1) return vnoise2(x * 6, 2) > 0.45 ? M.moss : M.wetStone;
    if (y > Y_TERRACE - 0.12) return M.stoneDark; // coping
    return brick(x, y, 0.46, 0.25);
  }
  if (ny > 0.9 && y > topY - 0.04) return M.paint;
  // canal bed / banks
  if (z > CANAL.z0 - 0.05 && z < CANAL.z1 + 0.05 && y < 0 && y > CANAL.bottom - 0.1 && islandD2(x, z) < -0.25) {
    return y > CANAL.y + 0.02 && nz > 0.5 ? M.stoneDark : M.wetStone;
  }
  const below = topY - y;
  if (below < 0.16) return M.grassLip;
  if (below < 0.42 + vnoise2(x * 3, z * 3) * 0.2) return M.soil;
  if (ny < -0.35) return M.rockU;
  const band = Math.floor(y * 1.6 + vnoise2(x * 0.8, z * 0.8) * 1.2);
  return band & 1 ? M.rockA : M.rockB;
}

// ------------------------------------------------------------------ stairs + spouts

function stairsD(x: number, y: number, z: number) {
  const lx = x - CX;
  let d = 1e9;
  const n = 5;
  for (let k = 1; k <= n; k++) {
    const zf = STAIR.z0 - (k - 1) * ((STAIR.z0 - Z_WALL) / n);
    const top = (Y_TERRACE * k) / n;
    const zc = (zf + Z_WALL - 0.2) / 2, zh = (zf - (Z_WALL - 0.2)) / 2;
    d = Math.min(d, sdBox(lx, y - (top + CANAL.bottom) / 2, z - zc, STAIR.hw, (top - CANAL.bottom) / 2, zh, 0.015));
  }
  // cheek walls, sloped, with a newel block at the bottom
  for (const sx of [-STAIR.hw - 0.09, STAIR.hw + 0.09]) {
    const zc = (STAIR.z0 + Z_WALL) / 2;
    const dd = sdBox(lx - sx, y - (Y_TERRACE + 0.14 + CANAL.bottom) / 2, z - zc, 0.1, (Y_TERRACE + 0.14 - CANAL.bottom) / 2, (STAIR.z0 - Z_WALL) / 2 + 0.05, 0.02);
    const plane = (y - (0.3 + (STAIR.z0 - z) * 0.85)) * 0.7;
    d = Math.min(d, Math.max(dd, plane));
    d = Math.min(d, sdBox(lx - sx, y - 0.2, z - (STAIR.z0 - 0.02), 0.13, 0.2, 0.13, 0.02));
    d = Math.min(d, sdBox(lx - sx, y - 0.43, z - (STAIR.z0 - 0.02), 0.155, 0.035, 0.155, 0.01));
  }
  return d;
}
function stairsMat(x: number, y: number, z: number, _nx: number, ny: number) {
  const lx = x - CX;
  if (Math.abs(lx) > STAIR.hw - 0.01) {
    if (y > 0.395 && y < 0.47 && z > STAIR.z0 - 0.2) return M.gold;
    return ny > 0.5 ? (vnoise3(x * 7, y * 7, z * 7) > 0.55 ? M.moss : M.stone) : M.stoneDark;
  }
  if (ny > 0.6) return Math.abs(lx) > STAIR.hw - 0.12 && vnoise3(x * 9, y * 9, z * 9) > 0.6 ? M.moss : M.stoneTread;
  return M.stoneRiser;
}

function spoutD(x: number, y: number, z: number) {
  let d = 1e9;
  for (const sx of SPOUTS) {
    const lx = x - sx;
    // carved head jutting from the wall, hollow mouth
    let s = sdBox(lx, y - 0.32, z - (Z_WALL + 0.1), 0.2, 0.16, 0.13, 0.04);
    s = Math.max(s, -sdBox(lx, y - 0.27, z - (Z_WALL + 0.22), 0.085, 0.05, 0.2));
    // crescent plate + gem above
    s = Math.min(s, sdBox(lx, y - 0.6, z - (Z_WALL + 0.03), 0.3, 0.06, 0.05, 0.02));
    s = Math.min(s, sdSphere(lx, y - 0.6, z - (Z_WALL + 0.09), 0.06));
    d = Math.min(d, s);
  }
  return d;
}
function spoutMat(x: number, y: number, z: number) {
  for (const sx of SPOUTS) {
    const lx = x - sx;
    if (Math.abs(lx) > 0.35) continue;
    if (Math.hypot(lx, y - 0.6) < 0.07 && z > Z_WALL + 0.06) return M.crystalCore;
    if (y > 0.53) return M.gold;
    if (y < 0.3 && z > Z_WALL + 0.18) return M.grout;
  }
  return M.stoneDark;
}

// ------------------------------------------------------------------ water (canal; the plaza mask cuts it out of the ground layer)

function waterD(x: number, y: number, z: number) {
  const d2 = Math.max(Math.abs(z - ZC) - (CANAL.z1 - CANAL.z0) / 2 + 0.005, islandD2(x, z) - 0.02);
  return extrude(d2, y, CANAL.y - 0.05, CANAL.y, 0);
}

// ------------------------------------------------------------------ the sanctum gate

function archD(x: number, y: number, z: number) {
  const A = ARCH;
  const lx = x - A.x, lz = z - A.z, ly = y - A.base;
  let d = 1e9;
  for (const s of [-1, 1]) {
    const px = lx - s * A.px;
    d = Math.min(d, sdBox(px, ly - 0.11, lz, 0.33, 0.11, 0.33, 0.02));
    d = Math.min(d, sdBox(px, ly - 0.26, lz, 0.27, 0.06, 0.27, 0.02));
    d = Math.min(d, sdBox(px, ly - (0.3 + A.ph / 2), lz, 0.21, A.ph / 2, 0.21, 0.02));
    d = Math.min(d, sdBox(px, ly - (0.3 + A.ph + 0.06), lz, 0.28, 0.07, 0.28, 0.02));
  }
  const cy = 0.3 + A.ph + 0.13;
  const ry = ly - cy;
  const rr = Math.hypot(lx, Math.max(ry, 0));
  let ring = Math.max(Math.abs(rr - A.R) - 0.2, Math.abs(lz) - 0.21);
  ring = Math.max(ring, -ry - 0.001);
  const bx = lx - 0.98, by = ry - 0.86;
  const bite = Math.hypot(bx, by * 1.2) - 0.26 - (vnoise3(x * 7, y * 7, z * 7) - 0.5) * 0.18;
  ring = Math.max(ring, -bite);
  d = Math.min(d, ring);
  d = Math.min(d, sdBox(lx, ry - A.R, lz, 0.17, 0.22, 0.25, 0.02));
  // dais under the gate: two shallow steps
  d = Math.min(d, sdBox(lx, ly - 0.04, lz, 1.75, 0.04, 0.62, 0.01));
  d = Math.min(d, sdBox(lx, ly - 0.1, lz, 1.55, 0.03, 0.5, 0.01));
  return d;
}
function archMat(x: number, y: number, z: number, _nx: number, ny: number, nz: number) {
  const A = ARCH;
  const lx = x - A.x, ly = y - A.base;
  if (ly < 0.135 && Math.abs(lx) > 0.5 && Math.abs(lx) < 1.0 && ny > 0.8) return M.stoneTread;
  if (ny > 0.6 && ly > 0.2 && vnoise3(x * 6, y * 6, z * 6) > 0.45) return M.moss;
  for (const s of [-1, 1]) {
    const px = lx - s * A.px;
    if (nz > 0.7 && Math.abs(px) < 0.05 && ly > 0.55 && ly < 0.3 + A.ph - 0.2) {
      const k = (ly * 9) % 1;
      if (k > 0.25 && k < 0.8 && hash2(Math.floor(ly * 9), s) > 0.25) return M.rune;
    }
  }
  const cy = 0.3 + A.ph + 0.13;
  if (nz > 0.6 && Math.hypot(lx, ly - cy - A.R) < 0.085) return M.crystalCore;
  if (ly < 0.135) return M.stoneTread;
  if (ly < 0.32 || (ly > 0.3 + A.ph - 0.02 && ly < 0.3 + A.ph + 0.14)) return M.stoneDark;
  return M.stone;
}

/** the shimmering veil inside the gate: a thin slab bounded by the pillars and the ring */
function veilD(x: number, y: number, z: number) {
  const A = ARCH;
  const lx = x - A.x, lz = z - A.z, ly = y - A.base;
  const cy = 0.3 + A.ph + 0.13;
  const ry = ly - cy;
  const inner = ry > 0 ? Math.hypot(lx, ry) - (A.R - 0.17) : Math.abs(lx) - (A.px - 0.18);
  return Math.max(inner, Math.abs(lz) - 0.03, 0.13 - ly);
}
function veilMat(x: number, y: number) {
  const A = ARCH;
  const lx = x - A.x, ly = y - A.base - 1.55;
  const r = Math.hypot(lx, ly * 0.9);
  const a = Math.atan2(ly, lx);
  let t = 3.3 - r * 1.55 + (vnoise2(x * 3, y * 3) - 0.5) * 0.6;
  // two spiral strands winding into the hovering crystal
  const sp = (((r * 2.6 - a / Math.PI) % 1) + 1) % 1;
  if (sp < 0.16 && r > 0.25) t += 1;
  else if (sp > 0.5 && sp < 0.56 && r > 0.4) t += 0.6;
  return M['veil' + Math.max(0, Math.min(4, Math.round(t)))];
}

// ------------------------------------------------------------------ broken columns + rubble

export const COLUMNS = [
  { x: CX - 2.45, z: -7.35, h: 1.5, cut: 0.35 },
  { x: CX + 2.55, z: -7.45, h: 0.8, cut: -0.3 },
  { x: CX - 7.0, z: -7.15, h: 0.55, cut: 0.4 },
];
function columnsD(x: number, y: number, z: number) {
  let d = 1e9;
  for (const c of COLUMNS) {
    const lx = x - c.x, lz = z - c.z, ly = y - Y_TERRACE;
    if (Math.abs(lx) > 0.6 || Math.abs(lz) > 0.6) { d = Math.min(d, Math.hypot(lx, lz) - 0.5); continue; }
    let s = sdBox(lx, ly - 0.09, lz, 0.32, 0.09, 0.32, 0.02);
    const a = Math.atan2(lz, lx);
    const fl = Math.abs(Math.sin(a * 6)) * 0.025;
    let shaft = sdCylY(lx, ly - 0.18 - c.h / 2, lz, 0.25 - fl, c.h / 2, 0.01);
    const top = ly - (0.18 + c.h - 0.12 + lx * c.cut + (vnoise3(x * 8, 0, z * 8) - 0.5) * 0.22);
    shaft = Math.max(shaft, top);
    s = Math.min(s, shaft);
    d = Math.min(d, s);
  }
  {
    // fallen drum on the terrace
    const lx = x - (CX + 3.1), lz = z - -6.85, ly = y - (Y_TERRACE + 0.22);
    const c = Math.cos(0.5), sn = Math.sin(0.5);
    const rx = c * lx - sn * lz, rz = sn * lx + c * lz;
    d = Math.min(d, Math.max(Math.hypot(ly, rz) - 0.22, Math.abs(rx) - 0.28));
  }
  for (const r of RUBBLE) {
    if (Math.abs(x - r[0]) > 0.5 || Math.abs(z - r[2]) > 0.5) { d = Math.min(d, Math.hypot(x - r[0], z - r[2]) - 0.3); continue; }
    d = Math.min(d, sdEllipsoid(x - r[0], y - r[1] + r[3] * 0.25, z - r[2], r[3] * 1.15, r[3] * 0.8, r[3]) + (vnoise3(x * 9, y * 9, z * 9) - 0.5) * 0.03);
  }
  return d;
}
export const RUBBLE: number[][] = [
  [CX - 2.0, Y_TERRACE + 0.08, -7.0, 0.1], [CX - 2.9, Y_TERRACE + 0.07, -6.8, 0.08], [CX + 2.1, Y_TERRACE + 0.08, -7.05, 0.09],
  [CX - 5.35, 0.07, 3.6, 0.1], [CX + 5.5, 0.08, 1.9, 0.11], [CX - 5.6, 0.06, -3.2, 0.09], [CX + 5.2, 0.06, -4.3, 0.08],
  [CX - 5.75, 0.08, 1.45, 0.12], [CX + 6.1, 0.07, -0.55, 0.1], [CX - 4.6, 0.06, 6.15, 0.08], [CX + 4.9, 0.07, 6.1, 0.1],
];
function columnsMat(x: number, y: number, z: number, _nx: number, ny: number) {
  if (ny > 0.6 && vnoise3(x * 7, y * 7, z * 7) > 0.5) return M.moss;
  return y < Y_TERRACE + 0.19 && z < Z_WALL ? M.stoneDark : M.stone;
}

// ------------------------------------------------------------------ rune obelisks (halfway line)

function obeliskD(x: number, y: number, z: number) {
  let d = 1e9;
  for (const o of OBELISKS) {
    const lx = x - o.x, lz = z - o.z;
    if (Math.abs(lx) > 0.7 || Math.abs(lz) > 0.7) { d = Math.min(d, Math.hypot(lx, lz) - 0.5); continue; }
    // stepped plinth
    let s = sdBox(lx, y - 0.06, lz, 0.34, 0.06, 0.3, 0.015);
    s = Math.min(s, sdBox(lx, y - 0.16, lz, 0.26, 0.05, 0.23, 0.015));
    // tapered shaft (square section) with a pyramidion
    const k = clamp((y - 0.2) / OBELISK_H, 0, 1);
    const hw = 0.17 - 0.05 * k;
    s = Math.min(s, Math.max(sdBox(lx, y - (0.2 + OBELISK_H / 2), lz, hw, OBELISK_H / 2, hw * 0.85, 0.01), -1e9));
    const ty = y - (0.2 + OBELISK_H);
    s = Math.min(s, Math.max(Math.abs(lx) + ty * 0.9 - 0.12, Math.abs(lz) + ty * 0.9 - 0.1, -ty));
    d = Math.min(d, s);
  }
  return d;
}
function obeliskMat(x: number, y: number, z: number, nx: number, ny: number, nz: number) {
  for (const o of OBELISKS) {
    const lx = x - o.x, lz = z - o.z;
    if (Math.abs(lx) > 0.5) continue;
    if (y < 0.21) return ny > 0.8 && vnoise3(x * 8, y * 8, z * 8) > 0.6 ? M.moss : M.stoneDark;
    // glowing glyph column on the faces that see the camera / the board
    const faceU = nz > 0.6 ? lx : Math.abs(nx) > 0.6 ? lz : 9;
    if (Math.abs(faceU) < 0.045 && y > 0.36 && y < 0.2 + OBELISK_H - 0.2) {
      const k = (y * 7.5) % 1;
      if (k > 0.2 && k < 0.78 && hash2(Math.floor(y * 7.5), o.x) > 0.2) return M.rune;
    }
    if (y > 0.2 + OBELISK_H - 0.02) return M.crystal;
    if (ny > 0.5) return M.moss;
    return M.slate;
  }
  return M.slate;
}

// ------------------------------------------------------------------ aether crystals

interface Cry { x: number; y: number; z: number; ax: number; ay: number; az: number; r: number; len: number }
function cluster(cx: number, cy: number, cz: number, s: number, seed: number, down = false): Cry[] {
  const out: Cry[] = [];
  const n = 6;
  for (let i = 0; i < n; i++) {
    const R = (k: number) => hash2(seed * 13.7 + i * 3.1, k * 1.9);
    const main = i === 0;
    const ang = R(1) * Math.PI * 2;
    const tilt = main ? 0.08 : 0.35 + R(2) * 0.45;
    let ax = Math.cos(ang) * Math.sin(tilt), az = Math.sin(ang) * Math.sin(tilt) * 0.8, ay = Math.cos(tilt);
    if (down) ay = -ay;
    const l = Math.hypot(ax, ay, az);
    ax /= l; ay /= l; az /= l;
    const off = main ? 0 : 0.12 + R(3) * 0.16;
    out.push({
      x: cx + Math.cos(ang) * off * s, y: cy - (down ? -0.05 : 0.08), z: cz + Math.sin(ang) * off * s * 0.8,
      ax, ay, az,
      r: (main ? 0.2 : 0.09 + R(4) * 0.07) * s,
      len: (main ? 1.35 : 0.45 + R(5) * 0.45) * s,
    });
  }
  return out;
}
function crystalD(c: Cry, x: number, y: number, z: number) {
  const px = x - c.x, py = y - c.y, pz = z - c.z;
  const h = px * c.ax + py * c.ay + pz * c.az;
  let ux = c.ay, uy = -c.ax, uz = 0;
  const ul = Math.hypot(ux, uy, uz);
  if (ul < 1e-4) { ux = 1; uy = 0; uz = 0; } else { ux /= ul; uy /= ul; uz /= ul; }
  const vx = c.ay * uz - c.az * uy, vy = c.az * ux - c.ax * uz, vz = c.ax * uy - c.ay * ux;
  const a = px * ux + py * uy + pz * uz, b = px * vx + py * vy + pz * vz;
  const tip = c.r * 1.6;
  const rr = c.r * clamp((c.len - h) / tip, 0, 1);
  const d2 = sdHex2(a, b, Math.max(rr, 0.001));
  return Math.max(d2 * 0.8, -h - 0.02, h - c.len);
}
const CLUSTER_CRY: Cry[][] = CLUSTERS.map((c) => cluster(c.x, c.y, c.z, c.s, c.seed));
const UNDER_CRY: Cry[][] = UNDER_CRYSTALS.map((u, i) => cluster(u.x, u.y, u.z, u.s, 9 + i, true));
function crystalsD(list: Cry[], x: number, y: number, z: number) {
  let d = 1e9;
  for (const c of list) d = Math.min(d, crystalD(c, x, y, z));
  return d;
}
function crystalMat(list: Cry[]) {
  return (x: number, y: number, z: number) => {
    const c = list[0];
    const px = x - c.x, py = y - c.y, pz = z - c.z;
    const h = px * c.ax + py * c.ay + pz * c.az;
    const r2 = px * px + py * py + pz * pz - h * h;
    if (r2 < 0.004 && h > 0.2 && h < c.len - 0.3) return M.crystalCore;
    return M.crystal;
  };
}

// ------------------------------------------------------------------ blossom trees

function treeParts(t: { x: number; z: number; seed: number; s: number }, y0 = Y_TERRACE) {
  const R = (k: number) => hash2(t.seed * 7.3, k * 2.1);
  const s = t.s;
  const blobs: number[][] = [];
  const cx = t.x + (R(1) - 0.5) * 0.3, cy = y0 + 2.1 * s, cz = t.z;
  blobs.push([cx, cy, cz, 0.62 * s]);
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + R(i + 3);
    const el = (R(i + 9) - 0.4) * 1.2;
    blobs.push([cx + Math.cos(a) * 0.62 * s, cy + el * 0.42 * s, cz + Math.sin(a) * 0.48 * s, (0.4 + R(i + 20) * 0.12) * s]);
  }
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 + R(i + 40) * 0.5;
    const el = (R(i + 50) - 0.3) * 1.4;
    blobs.push([cx + Math.cos(a) * 0.95 * s, cy + el * 0.45 * s + 0.1, cz + Math.sin(a) * 0.62 * s, (0.2 + R(i + 60) * 0.1) * s]);
  }
  blobs.push([cx + 0.1, cy + 0.55 * s, cz, 0.42 * s]);
  return { blobs, trunk: [t.x, y0, t.z, cx, cy - 0.3, cz] };
}
const TREE_PARTS = TREES.map((t) => treeParts(t));
const MEADOW_PARTS = MEADOW_TREES.map((t) => treeParts(t, 0));
function treeD(p: ReturnType<typeof treeParts>, x: number, y: number, z: number) {
  const [tx, ty, tz, cx, cy, cz] = p.trunk;
  let d = sdTaper(x, y, z, tx, ty - 0.1, tz, (tx + cx) / 2 + 0.12, (ty + cy) / 2, (tz + cz) / 2, 0.19, 0.12);
  d = smin(d, sdTaper(x, y, z, (tx + cx) / 2 + 0.12, (ty + cy) / 2, (tz + cz) / 2, cx, cy, cz, 0.12, 0.07), 0.1);
  d = Math.min(d, sdTaper(x, y, z, (tx + cx) / 2 + 0.1, (ty + cy) / 2 + 0.1, tz, cx - 0.55, cy - 0.15, cz + 0.2, 0.06, 0.03));
  d = smin(d, sdEllipsoid(x - tx, y - ty, z - tz, 0.32, 0.13, 0.28), 0.12);
  if (y < cy - 1.1) return d;
  let c = 1e9;
  for (const b of p.blobs) c = smin(c, sdSphere(x - b[0], y - b[1], z - b[2], b[3]), 0.08);
  c += (vnoise3(x * 6, y * 6, z * 6) - 0.5) * 0.1;
  return Math.min(d, c * 0.8);
}
function treeMat(p: ReturnType<typeof treeParts>) {
  return (x: number, y: number, z: number) => {
    let c = 1e9;
    for (const b of p.blobs) c = Math.min(c, sdSphere(x - b[0], y - b[1], z - b[2], b[3]));
    if (c < 0.12) return vnoise3(x * 2.5, y * 2.5, z * 2.5) > 0.62 ? M.blossom2 : M.blossom;
    return M.bark;
  };
}

// ------------------------------------------------------------------ fire braziers (terrace, flanking the stairs)

function brazierD(x: number, y: number, z: number) {
  let d = 1e9;
  for (const b of BRAZIERS) {
    const lx = x - b.x, lz = z - b.z, ly = y - Y_TERRACE;
    if (Math.abs(lx) > 0.5 || Math.abs(lz) > 0.5) { d = Math.min(d, Math.hypot(lx, lz) - 0.4); continue; }
    // square plinth, fluted stem, flared bronze bowl (hollow), coals heaped inside
    let s = sdBox(lx, ly - 0.06, lz, 0.2, 0.06, 0.2, 0.015);
    s = Math.min(s, sdCylY(lx, ly - 0.3, lz, 0.07 + 0.02 * Math.abs(Math.sin(Math.atan2(lz, lx) * 4)), 0.2, 0.01));
    const by = ly - (BRAZIER_H - 0.04);
    // shallow dish: an ellipsoid shell cut flat at the rim
    const bowl = Math.max(Math.abs(sdEllipsoid(lx, by, lz, 0.27, 0.14, 0.27)) - 0.022, by);
    s = Math.min(s, bowl);
    s = Math.min(s, sdEllipsoid(lx, by + 0.03, lz, 0.22, 0.05, 0.22) + (vnoise3(x * 14, y * 14, z * 14) - 0.5) * 0.03);
    d = Math.min(d, s);
  }
  return d;
}
function brazierMat(x: number, y: number, z: number, _nx: number, ny: number) {
  const ly = y - Y_TERRACE;
  if (ly < 0.125) return ny > 0.8 && vnoise3(x * 9, y * 9, z * 9) > 0.6 ? M.moss : M.stoneDark;
  for (const b of BRAZIERS) {
    const r = Math.hypot(x - b.x, z - b.z);
    if (r < 0.215 && ly > BRAZIER_H - 0.09 && ny > 0.5) return vnoise3(x * 20, y * 20, z * 20) > 0.55 ? M.coalHot : M.coal; // embers in the dish
  }
  return ly > BRAZIER_H - 0.2 ? M.bronze : M.stone;
}

// ------------------------------------------------------------------ meadow dressing: standing stones, toppled column, bushes

function ringD(x: number, y: number, z: number) {
  const dx = x - STONE_RING.x, dz = z - STONE_RING.z;
  if (Math.abs(dx) > 1.6 || Math.abs(dz) > 1.4) return Math.hypot(dx, dz) - 1.3;
  // low worn altar slab in the middle
  let d = sdBox(dx, y - 0.07, dz, 0.3, 0.07, 0.22, 0.03) + (vnoise3(x * 7, y * 7, z * 7) - 0.5) * 0.025;
  for (const st of RING_STONES) {
    const lx = x - st.x, lz = z - st.z;
    if (Math.abs(lx) > 0.45 || Math.abs(lz) > 0.45) { d = Math.min(d, Math.hypot(lx, lz) - 0.3); continue; }
    // slab faces the ring centre; leans a little; tapers and rounds at the top
    const c = Math.cos(st.a), sn = Math.sin(st.a);
    const u = c * lx + sn * lz, v = -sn * lx + c * lz; // u: radial, v: tangential
    const yy = y;
    const uu = u - yy * st.tilt;
    const k = clamp(yy / st.h, 0, 1);
    const hw = 0.2 - 0.06 * k, hd = 0.11 - 0.03 * k;
    let s = sdBox(uu, yy - st.h / 2, v, hd, st.h / 2, hw, 0.04);
    s = Math.max(s, yy - st.h + (v * v) * 1.6 - 0.02);
    s += (vnoise3(x * 6, y * 6, z * 6) - 0.5) * 0.05;
    d = Math.min(d, s);
  }
  return d;
}
function ringMat(x: number, y: number, z: number, nx: number, ny: number, nz: number) {
  const dx = x - STONE_RING.x, dz = z - STONE_RING.z;
  if (y < 0.16 && Math.hypot(dx / 0.32, dz / 0.24) < 1.05) {
    // the altar: a glowing rune ring cut in its top
    const r = Math.hypot(dx / 0.22, dz / 0.16);
    if (ny > 0.8 && r > 0.55 && r < 0.75) return M.rune;
    return ny > 0.8 && vnoise3(x * 9, y * 9, z * 9) > 0.62 ? M.moss : M.stoneDark;
  }
  for (const st of RING_STONES) {
    const lx = x - st.x, lz = z - st.z;
    if (Math.hypot(lx, lz) > 0.42) continue;
    const c = Math.cos(st.a), sn = Math.sin(st.a);
    const v = -sn * lx + c * lz;
    const inward = -(nx * c + nz * sn); // faces the ring centre
    if (inward > 0.55 && Math.abs(v) < 0.05 && y > 0.18 && y < st.h - 0.15) {
      const kk = (y * 9) % 1;
      if (kk > 0.25 && kk < 0.75 && hash2(Math.floor(y * 9), st.x) > 0.25) return M.rune;
    }
    if (ny > 0.55 || (y < 0.22 && vnoise3(x * 8, y * 8, z * 8) > 0.45)) return M.moss;
    return vnoise3(x * 4, y * 4, z * 4) > 0.6 ? M.stoneDark : M.slate;
  }
  return M.slate;
}

function fallenD(x: number, y: number, z: number) {
  const F = FALLEN;
  const lx = x - F.x, lz = z - F.z;
  if (Math.abs(lx) > 2.2 || Math.abs(lz) > 2.2) return Math.hypot(lx, lz) - 1.8;
  const c = Math.cos(F.ang), sn = Math.sin(F.ang);
  const u = c * lx + sn * lz, v = -sn * lx + c * lz;
  // the broken stump still on its plinth
  let d = sdBox(lx, y - 0.08, lz, 0.3, 0.08, 0.3, 0.02);
  let stump = sdCylY(lx, y - 0.4, lz, 0.22, 0.24, 0.01);
  stump = Math.max(stump, y - (0.5 + lx * 0.4 + (vnoise3(x * 8, 0, z * 8) - 0.5) * 0.2));
  d = Math.min(d, stump);
  // two fluted drums lying in the grass, the second cracked off and rolled a little aside
  const drum = (u0: number, u1: number, off: number) => {
    const uc = (u0 + u1) / 2, hl = (u1 - u0) / 2;
    const ly = y - 0.2, lv = v - off;
    const a = Math.atan2(ly, lv);
    const fl = Math.abs(Math.sin(a * 6)) * 0.02;
    return Math.max(Math.hypot(ly, lv) - (0.2 - fl), Math.abs(u - uc) - hl + (vnoise3(y * 9, v * 9, u0) - 0.5) * 0.08);
  };
  d = Math.min(d, drum(0.42, 1.05, 0.02), drum(1.12, F.len, 0.12));
  return d;
}
function fallenMat(x: number, y: number, z: number, _nx: number, ny: number) {
  if (ny > 0.6 && vnoise3(x * 7, y * 7, z * 7) > 0.48) return M.moss;
  if (y < 0.06 && vnoise3(x * 5, 0, z * 5) > 0.5) return M.ivy;
  return M.stone;
}

const BUSH_BLOBS = BUSHES.map((b, i) => {
  const R = (k: number) => hash2(i * 3.7 + 1, k * 1.3);
  const out: number[][] = [[b[0], b[2] * 0.75, b[1], b[2]]];
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * Math.PI * 2 + R(k);
    out.push([b[0] + Math.cos(a) * b[2] * 0.75, b[2] * (0.45 + R(k + 7) * 0.35), b[1] + Math.sin(a) * b[2] * 0.55, b[2] * (0.55 + R(k + 3) * 0.25)]);
  }
  return out;
});
function bushD(x: number, y: number, z: number) {
  let d = 1e9;
  for (let i = 0; i < BUSHES.length; i++) {
    const b = BUSHES[i];
    if (Math.abs(x - b[0]) > b[2] * 2.2 || Math.abs(z - b[1]) > b[2] * 2) { d = Math.min(d, Math.hypot(x - b[0], z - b[1]) - b[2] * 1.7); continue; }
    let c = 1e9;
    for (const s of BUSH_BLOBS[i]) c = smin(c, sdSphere(x - s[0], y - s[1], z - s[2], s[3]), 0.06);
    c += (vnoise3(x * 9, y * 9, z * 9) - 0.5) * 0.07;
    d = Math.min(d, c * 0.85);
  }
  return d;
}
function bushMat(x: number, y: number, z: number) {
  // a few bushes carry tiny blossoms
  for (let i = 0; i < BUSHES.length; i++) {
    const b = BUSHES[i];
    if (Math.hypot(x - b[0], z - b[1]) > b[2] * 1.9) continue;
    if (i % 3 === 1 && y > b[2] * 0.6 && vnoise3(x * 16, y * 16, z * 16) > 0.74) return i % 2 ? M.flowerP : M.flowerY;
    return y < b[2] * 0.35 || vnoise3(x * 3 + i, y * 3, z * 3) > 0.62 ? M.leafDark : M.leaf;
  }
  return M.leaf;
}

// ------------------------------------------------------------------ hanging roots

const ROOTS: number[][][] = [];
{
  for (let i = 0; i < 36; i++) {
    const R = (k: number) => hash2(i * 5.3 + 1, k * 1.7);
    const a = i < 26 ? 0.12 * Math.PI + R(1) * 0.76 * Math.PI : R(1) * Math.PI * 2;
    const [rx0, rz0] = rimPoint(a);
    const rx = ICX + (rx0 - ICX) * 0.985, rz = ICZ + (rz0 - ICZ) * 0.985;
    const y0 = -0.3 - R(4) * 0.5;
    const len = 0.7 + R(5) * R(6) * 2.8;
    const pts: number[][] = [];
    let x = rx, y = y0, z = rz;
    const segs = 5;
    const ox = Math.cos(a) * 0.05, oz = Math.sin(a) * 0.05;
    for (let k = 0; k <= segs; k++) {
      pts.push([x, y, z, 0.048 * (1 - k / (segs + 1.2)) + 0.01]);
      x += (R(10 + k) - 0.5) * 0.18 + ox;
      z += (R(20 + k) - 0.5) * 0.12 + oz;
      y -= len / segs;
    }
    ROOTS.push(pts);
  }
}
function rootsD(x: number, y: number, z: number) {
  let d = 0.5;
  for (const r of ROOTS) {
    const a0 = r[0];
    if (Math.abs(x - a0[0]) > 1.2 || Math.abs(z - a0[2]) > 1.2) continue;
    for (let k = 0; k < r.length - 1; k++) {
      const a = r[k], b = r[k + 1];
      d = Math.min(d, sdTaper(x, y, z, a[0], a[1], a[2], b[0], b[1], b[2], a[3], b[3]));
    }
  }
  return d;
}

// ------------------------------------------------------------------ lanterns (player side)

function lanternD(x: number, y: number, z: number) {
  let d = 1e9;
  for (const l of LANTERNS) {
    const lx = x - l.x, lz = z - l.z, ly = y;
    if (Math.abs(lx) > 0.5 || Math.abs(lz) > 0.5) { d = Math.min(d, Math.hypot(lx, lz) - 0.3); continue; }
    let s = sdBox(lx, ly - 0.06, lz, 0.17, 0.06, 0.17, 0.02);
    s = Math.min(s, sdBox(lx, ly - 0.42, lz, 0.075, 0.32, 0.075, 0.015));
    s = Math.min(s, sdBox(lx, ly - 0.77, lz, 0.13, 0.03, 0.13, 0.01));
    s = Math.min(s, sdBox(lx, ly - 0.94, lz, 0.11, 0.14, 0.11, 0.015));
    s = Math.min(s, sdBox(lx, ly - 1.11, lz, 0.15, 0.03, 0.15, 0.01));
    s = Math.min(s, sdTaper(x, y, z, l.x, 1.13, l.z, l.x, 1.27, l.z, 0.09, 0.015));
    d = Math.min(d, s);
  }
  return d;
}
function lanternMat(x: number, y: number, z: number, nx: number, ny: number) {
  for (const l of LANTERNS) {
    const lx = x - l.x, lz = z - l.z, ly = y;
    if (Math.abs(lx) > 0.3) continue;
    if (ly > 0.82 && ly < 1.06) {
      const fx = Math.abs(nx) > 0.7 ? Math.abs(lz) : Math.abs(lx);
      if (fx < 0.07 && ly > 0.85 && ly < 1.04 && Math.abs(ny) < 0.5) return M.lampGlass;
      return M.gold;
    }
    if (ly > 0.74) return M.gold;
    if (ly < 0.13) return M.stoneDark;
    return M.stone;
  }
  return M.stone;
}

// ------------------------------------------------------------------ canal-mouth piers

function pierD(x: number, y: number, z: number) {
  let d = 1e9;
  for (const p of PIERS) {
    const lx = x - p.x, lz = z - p.z;
    if (Math.abs(lx) > 0.6 || Math.abs(lz) > 0.6) { d = Math.min(d, Math.hypot(lx, lz) - 0.4); continue; }
    let s = sdBox(lx, y - 0.05, lz, 0.22, 0.05, 0.22, 0.015);
    s = Math.min(s, sdBox(lx, y - 0.3, lz, 0.15, 0.22, 0.15, 0.015));
    s = Math.min(s, sdBox(lx, y - 0.55, lz, 0.19, 0.04, 0.19, 0.01));
    s = Math.min(s, Math.max(sdHex2(lx, lz, 0.07 * clamp((0.86 - y) / 0.12, 0, 1) + 0.001) * 0.8, 0.58 - y, y - 0.86));
    d = Math.min(d, s);
  }
  return d;
}
function pierMat(x: number, y: number, z: number, _nx: number, ny: number) {
  if (y > 0.6) return M.crystal;
  if (y > 0.5) return M.gold;
  if (ny > 0.6 && vnoise3(x * 8, y * 8, z * 8) > 0.55) return M.moss;
  return y < 0.1 ? M.stoneDark : M.stone;
}

// ------------------------------------------------------------------ sprites: floating crystal, banners, flora, islets

function archCrystalD(x: number, y: number, z: number) {
  const c = ARCH_CRYSTAL;
  const lx = x - c.x, ly = y - c.y, lz = z - c.z;
  const r = 0.24 * clamp(1 - Math.abs(ly) / 0.55, 0, 1);
  const a = 0.35;
  const u = Math.cos(a) * lx - Math.sin(a) * lz, v = Math.sin(a) * lx + Math.cos(a) * lz;
  return Math.max(sdHex2(u, v, Math.max(r, 0.001)) * 0.6, Math.abs(ly) - 0.55);
}

export const BANNERS = [
  { x: ARCH.x - ARCH.px, z: ARCH.z + 0.24, top: ARCH.base + 0.3 + ARCH.ph - 0.05 },
  { x: ARCH.x + ARCH.px, z: ARCH.z + 0.24, top: ARCH.base + 0.3 + ARCH.ph - 0.05 },
];
function bannerD(b: (typeof BANNERS)[0], t: number, x: number, y: number, z: number) {
  const W = 0.27, H = 1.05;
  const ly = b.top - y;
  const lx = x - b.x;
  const k = clamp(ly / H, 0, 1);
  const wave = Math.sin(lx * 9 + t * Math.PI * 2 - ly * 3) * 0.04 * k + Math.sin(t * Math.PI * 2 + 1) * 0.05 * k * k;
  const sway = Math.sin(t * Math.PI * 2) * 0.05 * k * k;
  const lz = z - b.z - wave;
  const px = lx - sway;
  const tail = ly - (H - Math.abs(px) * 0.9);
  let d = Math.max(sdBox(px, ly - H / 2, lz, W, H / 2, 0.025), tail);
  d = Math.min(d, Math.max(Math.hypot(y - (b.top + 0.02), z - b.z) - 0.035, Math.abs(lx) - W - 0.08));
  return d * 0.9;
}
function bannerMat(b: (typeof BANNERS)[0]) {
  return (x: number, y: number) => {
    const ly = b.top - y;
    const px = x - b.x;
    if (ly < 0.02) return M.gold;
    if (Math.abs(px) > 0.2 || ly < 0.1) return M.clothTrim;
    const sx = Math.abs(px), sy = Math.abs(ly - 0.45);
    if (sx + sy * 0.8 < 0.12 && sx + sy * 0.8 > 0.06) return M.clothTrim;
    return M.cloth;
  };
}

/** grass tufts / flowers / fern, leaning with the wind (t = phase) */
function tuftD(variant: number, t: number, x: number, y: number, z: number) {
  let d = 1e9;
  const sway = Math.sin(t * Math.PI * 2) * 0.05;
  if (variant === 3) {
    // fern: arching fronds
    for (let i = 0; i < 5; i++) {
      const a = (i / 4 - 0.5) * 2.4;
      const len = 0.2 + hash2(i, 3.3) * 0.08;
      const bx = Math.sin(a) * len + sway * 1.2, by = 0.12 + Math.cos(a) * 0.08;
      d = Math.min(d, sdTaper(x, y, z, 0, 0, 0, bx * 0.6, by + 0.04, (hash2(i, 1) - 0.5) * 0.08, 0.025, 0.018));
      d = Math.min(d, sdTaper(x, y, z, bx * 0.6, by + 0.04, (hash2(i, 1) - 0.5) * 0.08, bx, by - 0.04, (hash2(i, 1) - 0.5) * 0.12, 0.018, 0.006));
    }
    return d;
  }
  const n = variant === 1 ? 3 : 4;
  for (let i = 0; i < n; i++) {
    const R = (k: number) => hash2(variant * 9.1 + i, k);
    const bx = (i - (n - 1) / 2) * 0.045 + (R(1) - 0.5) * 0.03, bz = (R(2) - 0.5) * 0.06;
    const h = (variant === 1 ? 0.16 : 0.21) * (0.7 + R(3) * 0.5);
    const lean = bx * 1.3 + sway * (0.8 + R(4) * 0.4);
    d = Math.min(d, sdTaper(x, y, z, bx, 0, bz, bx + lean, h, bz, 0.022, 0.007));
  }
  if (variant === 2) {
    const fx = 0.015 + sway * 1.2, fy = 0.27;
    d = Math.min(d, sdTaper(x, y, z, 0.015, 0, 0, fx, fy, 0, 0.012, 0.01));
    d = Math.min(d, sdSphere(x - fx, y - fy, z, 0.04));
    const gx = -0.06 + sway, gy = 0.2;
    d = Math.min(d, sdTaper(x, y, z, -0.04, 0, 0.02, gx, gy, 0.02, 0.012, 0.01));
    d = Math.min(d, sdSphere(x - gx, y - gy, z - 0.02, 0.032));
  }
  return d;
}
function tuftMat(v: number) {
  return (x: number, y: number) => {
    if (v === 3) return y < 0.07 ? M.tuftDark : M.fern;
    if (v === 2 && y > 0.17 && (y > 0.235 || x < -0.03)) return x < -0.03 ? M.flowerY : M.flowerP;
    return y < 0.06 ? M.tuftDark : M.tuft;
  };
}

/** distant islets: 0 large (ruined tower + spring), 1 medium (tree), 2 small (crystals) */
export const ISLET_S = [1.3, 0.75, 0.42];
function isletD(v: number, x: number, y: number, z: number) {
  const s = ISLET_S[v];
  const depth = -y;
  const side = Math.hypot(x, z * 1.15) - s + Math.max(0, depth) * 0.5 + (fbm3(x * 2.4 / s + v * 5, y * 1.6 / s, z * 2.4 / s, 3) - 0.5) * 0.5 * s;
  let d = Math.max(side * 0.6, y);
  d = Math.max(d, -y - s * 2.6);
  if (v === 0) {
    // ruined tower
    const tx = x + 0.35, tz = z + 0.15;
    let tw = sdCylY(tx, y - 0.8, tz, 0.26, 0.8, 0.02);
    tw = Math.max(tw, y - (1.45 + tx * 0.6 + (vnoise3(x * 9, 0, z * 9) - 0.5) * 0.25));
    tw = Math.max(tw, -sdBox(tx, y - 0.95, tz - 0.25, 0.06, 0.12, 0.1));
    d = Math.min(d, tw);
    d = Math.min(d, crystalD({ x: 0.45, y: -0.02, z: 0.1, ax: 0.15, ay: 0.98, az: 0.1, r: 0.1, len: 0.5 }, x, y, z));
  }
  if (v === 1) {
    let c = sdSphere(x - 0.05, y - 0.65, z, 0.36);
    c = smin(c, sdSphere(x + 0.22, y - 0.5, z + 0.05, 0.24), 0.08);
    c = smin(c, sdSphere(x - 0.3, y - 0.52, z - 0.05, 0.22), 0.08);
    d = Math.min(d, c + (vnoise3(x * 8, y * 8, z * 8) - 0.5) * 0.06);
    d = Math.min(d, sdTaper(x, y, z, 0, 0, 0, 0.03, 0.45, 0, 0.07, 0.04));
  }
  if (v === 2) {
    d = Math.min(d, crystalD({ x: 0.05, y: -0.02, z: 0, ax: 0.2, ay: 0.97, az: 0.1, r: 0.09, len: 0.45 }, x, y, z));
    d = Math.min(d, crystalD({ x: -0.12, y: -0.02, z: 0.05, ax: -0.5, ay: 0.85, az: 0.1, r: 0.06, len: 0.25 }, x, y, z));
  }
  return d;
}
function isletMat(v: number) {
  return (x: number, y: number, z: number, _nx: number, ny: number) => {
    if (v === 0 && Math.hypot(x + 0.35, z + 0.15) < 0.3 && y > 0.02) return ny > 0.6 ? M.moss : M.stone;
    if (v === 1 && y > 0.3) return vnoise3(x * 4, y * 4, z * 4) > 0.55 ? M.blossom2 : M.blossom;
    if (v === 1 && y > 0.02) return M.bark;
    if (y > 0.02) return M.crystal;
    if (ny > 0.5 && y > -0.08) return M.grass;
    if (y > -0.14) return M.grassLip;
    return Math.floor(y * 4 + vnoise2(x * 2, z * 2)) & 1 ? M.rockA : M.rockU;
  };
}

// ------------------------------------------------------------------ scene assembly

function obj(name: string, layer: string, box: number[], d: Obj['d'], m: Obj['mat'] | number, extra: Partial<Obj> = {}): Obj {
  return { name, layer, box, d, mat: typeof m === 'number' ? () => m : m, ...extra };
}

export function buildScene(p: SceneParams): Obj[] {
  const out: Obj[] = [];
  const t = p.t ?? 0;
  const g = p.mode === 'ground' || p.mode === 'reflect' ? 'ground' : 'bg';
  out.push(obj('island', g, [CX - 10.5, -10.5, -10.5, CX + 10.5, Y_TERRACE + 0.1, 7.5], islandBody, islandMat));
  out.push(obj('stairs', g, [CX - 1.05, CANAL.bottom - 0.02, Z_WALL - 0.25, CX + 1.05, Y_TERRACE + 0.2, STAIR.z0 + 0.2], stairsD, stairsMat));
  out.push(obj('spouts', g, [SPOUTS[0] - 0.4, 0.05, Z_WALL - 0.05, SPOUTS[1] + 0.4, 0.75, Z_WALL + 0.3], spoutD, spoutMat));
  out.push(obj('water', 'water', [CX - 11, CANAL.y - 0.06, CANAL.z0 - 0.01, CX + 11, CANAL.y + 0.01, CANAL.z1 + 0.01], waterD, M.water, { cast: false, occ: false }));
  out.push(obj('arch', g, [ARCH.x - 1.8, Y_TERRACE - 0.02, ARCH.z - 0.7, ARCH.x + 1.8, Y_TERRACE + 0.3 + ARCH.ph + 0.13 + ARCH.R + 0.45, ARCH.z + 0.7], archD, archMat));
  out.push(obj('veil', g, [ARCH.x - 1.1, Y_TERRACE + 0.1, ARCH.z - 0.05, ARCH.x + 1.1, Y_TERRACE + 0.3 + ARCH.ph + 0.13 + ARCH.R, ARCH.z + 0.05], veilD, (x, y) => veilMat(x, y), { cast: false }));
  out.push(obj('columns', g, [CX - 7.6, -0.05, -8.1, CX + 7.0, Y_TERRACE + 1.9, 6.6], columnsD, columnsMat));
  out.push(obj('obelisks', g, [OBELISKS[0].x - 0.4, -0.02, -0.4, OBELISKS[1].x + 0.4, 0.2 + OBELISK_H + 0.2, 0.4], obeliskD, obeliskMat));
  out.push(obj('piers', g, [CX - CANAL_END - 0.1, -0.02, CANAL.z1 - 0.1, CX + CANAL_END + 0.1, 0.95, CANAL.z1 + 0.6], pierD, pierMat));
  out.push(obj('lanterns', g, [LANTERNS[0].x - 0.25, -0.02, LANTERNS[0].z - 0.3, LANTERNS[1].x + 0.25, 1.3, LANTERNS[0].z + 0.3], lanternD, lanternMat));
  CLUSTER_CRY.forEach((list, i) => {
    const c = CLUSTERS[i];
    const R = 1.6 * c.s;
    out.push(obj('cluster' + i, g, [c.x - R, c.y - 0.15, c.z - R, c.x + R, c.y + R, c.z + R], (x, y, z) => crystalsD(list, x, y, z), crystalMat(list)));
  });
  UNDER_CRY.forEach((list, i) => {
    const u = UNDER_CRYSTALS[i];
    out.push(obj('underCrystal' + i, g, [u.x - 1.4, u.y - 1.6, u.z - 1.4, u.x + 1.4, u.y + 0.3, u.z + 1.4], (x, y, z) => crystalsD(list, x, y, z), crystalMat(list)));
  });
  out.push(obj('frontSpouts', g, [FRONT_SPOUTS[0].x - 0.5, -1.4, 4.0, FRONT_SPOUTS[1].x + 0.5, -0.4, 8.2], frontSpoutD, frontSpoutMat));
  TREE_PARTS.forEach((tp, i) => {
    const b = TREES[i];
    out.push(obj('tree' + i, g, [b.x - 1.7, Y_TERRACE - 0.2, b.z - 1.4, b.x + 1.7, Y_TERRACE + 3.5, b.z + 1.4], (x, y, z) => treeD(tp, x, y, z), treeMat(tp)));
  });
  MEADOW_PARTS.forEach((tp, i) => {
    const b = MEADOW_TREES[i];
    out.push(obj('meadowTree' + i, g, [b.x - 1.5, -0.2, b.z - 1.2, b.x + 1.5, 2.9, b.z + 1.2], (x, y, z) => treeD(tp, x, y, z), treeMat(tp)));
  });
  out.push(obj('braziers', g, [BRAZIERS[0].x - 0.45, Y_TERRACE - 0.02, BRAZIERS[0].z - 0.45, BRAZIERS[1].x + 0.45, Y_TERRACE + BRAZIER_H + 0.2, BRAZIERS[0].z + 0.45], brazierD, brazierMat));
  out.push(obj('stoneRing', g, [STONE_RING.x - 1.5, -0.02, STONE_RING.z - 1.3, STONE_RING.x + 1.5, 1.2, STONE_RING.z + 1.3], ringD, ringMat));
  out.push(obj('fallen', g, [FALLEN.x - 1.9, -0.02, FALLEN.z - 1.0, FALLEN.x + 0.5, 0.75, FALLEN.z + 1.0], fallenD, fallenMat));
  out.push(obj('bushes', g, [CX - 9, -0.05, -5, CX + 9, 0.8, 5.4], bushD, bushMat));
  out.push(obj('roots', g, [CX - 10.5, -5, -10.5, CX + 10.5, -0.25, 7.7], rootsD, (x, y, z) => (vnoise3(x * 4, y * 4, z * 4) > 0.74 ? M.rootMoss : M.root)));
  // animated props: in the ground bake they only cast shadows
  const pl = (name: string) => (p.mode === name ? 'sprite' : 'shadow');
  out.push(obj('archCrystal', pl('archCrystal'), [ARCH_CRYSTAL.x - 0.4, ARCH_CRYSTAL.y - 0.6, ARCH_CRYSTAL.z - 0.4, ARCH_CRYSTAL.x + 0.4, ARCH_CRYSTAL.y + 0.6, ARCH_CRYSTAL.z + 0.4], archCrystalD, M.crystal, { cast: false }));
  BANNERS.forEach((b, i) => {
    const name = 'banner' + i;
    out.push(obj(name, pl(name), [b.x - 0.45, b.top - 1.15, b.z - 0.25, b.x + 0.45, b.top + 0.1, b.z + 0.25], (x, y, z) => bannerD(b, t, x, y, z), bannerMat(b)));
  });
  if (p.mode.startsWith('tuft')) {
    const v = p.variant ?? 0;
    out.push(obj(p.mode, 'sprite', [-0.4, -0.02, -0.2, 0.4, 0.5, 0.2], (x, y, z) => tuftD(v, t, x, y, z), tuftMat(v)));
  }
  if (p.mode.startsWith('islet')) {
    const v = p.variant ?? 0;
    const k = p.t ?? 1; // overall scale (far islets are baked smaller)
    const s = ISLET_S[v] * k;
    const m = isletMat(v);
    out.push(obj(p.mode, 'sprite', [-s * 1.4, -s * 2.8, -s * 1.4, s * 1.4, 1.7 * k, s * 1.4], (x, y, z) => isletD(v, x / k, y / k, z / k) * k, (x, y, z, nx, ny) => m(x / k, y / k, z / k, nx, ny)));
  }
  return out;
}

// ------------------------------------------------------------------ placements exported to the runtime

/** side spills: anchored at each canal mouth's lip, far-bank end (the sprite's lip spans the canal width) */
export const SIDE_FALLS = CANAL_ENDS.map((x) => ({ x, z: CANAL.z0, y: CANAL.y }));
