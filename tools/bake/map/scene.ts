/**
 * Aetherfall Sanctum — the floating sky-island arena, modelled as SDFs in the
 * game's world space (x right, z toward the viewer, y up; units = hex units).
 *
 *   back terrace (y 0.7)  : ruined sanctum gate, broken columns, crystal
 *                           clusters, blossom trees, cascades into a canal
 *   main level   (y -0.25): grass, the hex board dais (tiles at y 0),
 *                           bench terrace with 9 pedestals (tops at y 0)
 *   underside             : strata cliffs tapering to a point, hanging roots,
 *                           aether crystals, stalactites
 *
 * Layers: 'ground' is baked into one big texture (behind every unit); 'p:*'
 * objects are animated sprites baked separately.
 */
import { type RGB, hex } from '../color';
import type { Mat } from './shade';
import type { Obj } from './render';
import {
  vnoise2, vnoise3, fbm2, fbm3, voronoi2, hash2, hash2i, clamp, smin, sstep,
  sdBox, sdCylY, sdHexY, sdHex2, sdTaper, sdSphere, sdEllipsoid,
} from './lib';
import { hexX, hexZ, ROWS, COLS, BENCH, benchX, BENCH_Z, HEX_W, ROW_H } from '../../../src/sim/hex';

export interface SceneParams {
  /** 'ground' or a sprite name */
  mode: string;
  /** animation phase 0..1 */
  t?: number;
  variant?: number;
}

// ------------------------------------------------------------------ layout constants (shared with the runtime via map.json)

export const Y_GROUND = -0.25;
export const Y_TERRACE = 0.7;
export const Z_WALL = -5.0;
export const CANAL = { z0: -5.0, z1: -4.47, y: -0.36, bottom: -0.56 };
export const ARCH = { x: 0, z: -5.8, base: Y_TERRACE, px: 1.22, ph: 1.55, R: 1.22 };
export const ARCH_CRYSTAL = { x: 0, y: Y_TERRACE + 1.45, z: -5.8 };
export const SPOUTS = [-2.15, 2.15];
/** outermost island x along a row z, on side s (-1 left, +1 right) */
export function rimX(z: number, s: number) {
  let x = 0.25;
  while (Math.abs(x) < 10 && islandD2(x, z) < 0) x += s * 0.01;
  return x;
}
// the canal stops in stone basins short of the island sides
export const CANAL_X = [rimX(-4.73, -1) + 0.75, rimX(-4.73, 1) - 0.75];
// rim springs: small pools at the widest point of each side, spilling into long falls
export const SPRINGS = [-1, 1].map((sd) => {
  let bz = 0, bx = 0;
  for (let z = -2.5; z <= 2.5; z += 0.05) {
    const x = rimX(z, sd);
    if (Math.abs(x) > Math.abs(bx)) { bx = x; bz = z; }
  }
  return { x: bx - sd * 0.3, z: bz, rim: bx, s: sd };
});
export const CLUSTERS: { x: number; z: number; y: number; s: number; seed: number }[] = [
  { x: -3.75, z: -5.75, y: Y_TERRACE, s: 1.0, seed: 1 },
  { x: 3.8, z: -5.7, y: Y_TERRACE, s: 0.9, seed: 2 },
  { x: Math.min(-5.05, rimX(2.4, -1) + 0.9), z: 2.4, y: Y_GROUND, s: 0.8, seed: 3 },
  { x: rimX(-2.2, 1) - 1.0, z: -2.2, y: Y_GROUND, s: 0.75, seed: 4 },
];
export const LANTERNS = [{ x: -4.72, z: 4.62 }, { x: 4.72, z: 4.62 }];
export const LANTERN_Y = Y_GROUND + 0.98;
export const TREES = [
  { x: -5.3, z: -6.05, seed: 1, s: 1 },
  { x: 5.45, z: -5.95, seed: 2, s: 0.95 },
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

const mottle = (f: number, a: number) => (x: number, y: number, z: number) => (vnoise3(x * f, y * f, z * f) - 0.5) * 2 * a;
const speck = (f: number, th: number, a: number) => (x: number, y: number, z: number) => (vnoise3(x * f + 7, y * f, z * f) > th ? a : 0);
const R5 = (...h: string[]): RGB[] => h.map(hex);

/**
 * Grass: broad sunlit/shaded patches plus stamped pixel tufts (light blades
 * over a dark base) on a jittered grid, so it reads as pixel art rather than noise.
 */
const TUFTS = [
  ['.L.L', 'L.L.', 'DDD.'],
  ['L..', '.L.', 'DD.'],
  ['.L.', 'LLL', 'DDD'],
  ['L.L', '.D.', '...'],
];
function tuftAt(x: number, z: number, cw: number, ch: number, seed: number) {
  const gx = Math.floor(x / cw), gz = Math.floor(z / ch);
  const h = hash2i(gx * 7 + seed, gz * 13 + seed * 3);
  if (h < 0.35) return 0;
  const cx = (gx + 0.25 + hash2i(gx + 31, gz + 17) * 0.5) * cw, cz = (gz + 0.35 + hash2i(gx + 5, gz + 77) * 0.5) * ch;
  const px = Math.round((x - cx) * 30), py = Math.round((z - cz) * 22.98);
  const st = TUFTS[Math.floor(hash2i(gx + 3, gz + 101) * TUFTS.length) % TUFTS.length];
  const row = st[py + st.length - 1];
  if (!row) return 0;
  const ch2 = row[px + 1];
  return ch2 === 'L' ? 1 : ch2 === 'D' ? -1 : 0;
}
const grassPat = (x: number, _y: number, z: number) => {
  const big = fbm2(x * 0.55, z * 0.7, 3);
  let o = big > 0.6 ? 0.55 : big < 0.38 ? -0.55 : 0;
  o += tuftAt(x, z, 0.3, 0.32, 1) * 0.9;
  if (vnoise2(x * 7, z * 3.5) > 0.82) o += 0.5;
  return o;
};

const stonePat = (x: number, y: number, z: number) => mottle(3, 0.4)(x, y, z) + speck(13, 0.84, -0.7)(x, y, z) + speck(17, 0.85, 0.6)(x + 3, y, z);
const rockPat = (x: number, y: number, z: number) => {
  const strata = Math.sin(y * 9 + vnoise2(x * 1.5, z * 1.5) * 4) * 0.35;
  return strata + mottle(2.5, 0.45)(x, y, z) + speck(11, 0.8, -0.9)(x, y, z);
};

// ground & cliffs
mat('grass', { ramp: R5('#1f4a3f', '#2f6b45', '#4f8f47', '#78b04e', '#a4cc66'), bias: -1, pattern: grassPat, sheen: 0.9, haze: 0.3 });
mat('grassDeep', { ramp: R5('#1c4240', '#285e46', '#3f7f47', '#619f4b', '#8dbf5c'), bias: -1, pattern: grassPat, sheen: 0.9, haze: 0.5 });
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
mat('mortar', { ramp: R5('#2c2638', '#3e3549', '#554a5c', '#6a5f6e', '#7f7480'), haze: 0.5, noLines: true });
mat('moss', { ramp: R5('#2a4a3a', '#3f6a3f', '#6b9446', '#93b85a', '#bcd77a'), pattern: mottle(10, 0.6), bias: -0.5 });
mat('pave', { ramp: R5('#4a4259', '#7a6f80', '#a89c98', '#cbbfae', '#e2d8c6'), pattern: stonePat, bias: -1.1 });
mat('pave2', { ramp: R5('#453e56', '#71687c', '#9c9294', '#bfb4a7', '#d6ccbd'), pattern: stonePat, bias: -1.1 });
mat('paveGap', { ramp: R5('#2c2638', '#3e3549', '#554a5c', '#655a6c', '#776c7c'), bias: -1, noLines: true });
// hex board
const tileP = (x: number, y: number, z: number) => {
  // soft pillow light inside each tile: brighter toward the upper-left
  const h = nearestHex(x, z);
  const lx = (x - hexX(h.c, h.r)) / RCELL, lz = (z - hexZ(h.r)) / RCELL;
  const g = (-lx * 0.55 - lz * 0.85) * 0.5;
  return g + mottle(2.2, 0.22)(x, y, z) + speck(15, 0.87, -0.6)(x, y, z);
};
mat('tileP', { ramp: R5('#5e4c58', '#937c70', '#c4ab8a', '#e6d0a8', '#f6e9c8'), pattern: tileP, bias: -0.8 });
mat('tileP2', { ramp: R5('#5b4a58', '#8f786e', '#bea685', '#e0c9a2', '#f2e3c0'), pattern: tileP, bias: -0.8 });
mat('tileE', { ramp: R5('#3e3a5a', '#625d84', '#8e89ad', '#b4afcb', '#d2cee3'), pattern: tileP, bias: -0.8 });
mat('tileE2', { ramp: R5('#3c3858', '#5e5980', '#8984a8', '#aea9c6', '#cdc9df'), pattern: tileP, bias: -0.8 });
mat('tileLineP', { ramp: R5('#4a3d4c', '#76655f', '#a08c74', '#c2ad8c', '#d6c3a2'), bias: -0.8, noLines: true });
mat('tileLineE', { ramp: R5('#34304e', '#524d72', '#77729a', '#9c97b8', '#bab6cf'), bias: -0.8, noLines: true });
mat('grout', { ramp: R5('#1c1626', '#241d30', '#2c2438', '#362d44', '#40364e'), flat: 2, noLines: true, noRim: true });
mat('seam', { ramp: R5('#1d5a7a', '#2f93b0', '#4fd0dc', '#9cf3ee', '#e8fffb'), flat: 2, emissive: 0.5, noLines: true, noRim: true });
mat('trimP', { ramp: R5('#3f3546', '#6a5a5c', '#97836f', '#bca68b', '#d8c6a6'), pattern: stonePat, bias: -0.6 });
mat('trimE', { ramp: R5('#34304a', '#57527a', '#7f7aa0', '#a29dbd', '#c3bfd6'), pattern: stonePat, bias: -0.6 });
mat('gold', { ramp: R5('#6a4020', '#a8692a', '#e0a33c', '#f4cd6a', '#fff0b0'), bias: -0.5, noLines: true });
mat('violet', { ramp: R5('#3a2a66', '#5c43a0', '#8a6ad0', '#b49be6', '#e0d4fa'), bias: -0.5, noLines: true });
mat('runeGold', { ramp: R5('#6a4020', '#a8692a', '#e0a33c', '#ffd97a', '#fff3c4'), flat: 3, emissive: 0.7, noLines: true, noRim: true });
mat('lampGlass', { ramp: R5('#a8692a', '#e0a33c', '#ffd97a', '#fff1c0', '#ffffff'), flat: 3, emissive: 0.9, noLines: true, noRim: true });
mat('slate', { ramp: R5('#2a2640', '#403b5a', '#5c5679', '#7c7698', '#9f99b6'), pattern: mottle(3, 0.3), bias: -0.8 });
// water / crystal
mat('water', { ramp: R5('#2f4f7a', '#3f73a0', '#5f9cc4', '#8cc5e0', '#d4f1f6'), flat: 2, emissive: 0.1, noLines: true, pattern: (x, _y, z) => (vnoise2(x * 2.2, z * 9) > 0.68 ? 1 : vnoise2(x * 3 + 9, z * 12) < 0.25 ? -1 : 0) });
mat('crystal', { ramp: R5('#1d4f74', '#2a86aa', '#46c3d6', '#93efea', '#e8fffb'), emissive: 0.45, pattern: (x, y, z) => (vnoise3(x * 5, y * 5, z * 5) > 0.75 ? 0.6 : 0) });
mat('crystalCore', { ramp: R5('#2a86aa', '#46c3d6', '#93efea', '#d8fffa', '#ffffff'), flat: 3, emissive: 0.9 });
mat('rune', { ramp: R5('#1d5a7a', '#2f93b0', '#4fd0dc', '#9cf3ee', '#e8fffb'), flat: 3, emissive: 0.8, noLines: true, noRim: true });
// flora
mat('bark', { ramp: R5('#2f2230', '#4c3437', '#6e4b3c', '#8f674c', '#ad8660'), pattern: (x, y, z) => (vnoise3(x * 9, y * 2.5, z * 9) > 0.62 ? 0.8 : vnoise3(x * 9, y * 2.5, z * 9) < 0.3 ? -0.7 : 0) });
const leafy = (f: number) => (x: number, y: number, z: number) => {
  const v = vnoise3(x * f + 3.1, y * f, z * f);
  return v > 0.66 ? 0.7 : v < 0.3 ? -0.7 : 0;
};
mat('blossom', { ramp: R5('#5c3466', '#9a4f86', '#d97ea4', '#f4adc0', '#ffdfe3'), pattern: leafy(5), sheen: 0.95 });
mat('blossom2', { ramp: R5('#64386a', '#a65a8c', '#e693b0', '#f9c3cd', '#fff0ef'), pattern: leafy(6), sheen: 0.95 });
mat('tuft', { ramp: R5('#2f6b45', '#4f8f47', '#78b04e', '#a4cc66', '#cfe68e'), outline: hex('#2a5a40'), noRim: true });
mat('tuftDark', { ramp: R5('#245244', '#3a7446', '#5a9549', '#83b458', '#a4cc66'), outline: hex('#2a5a40'), noRim: true });
mat('leaf', { ramp: R5('#1f4a3f', '#2f6b45', '#4f8f47', '#78b04e', '#a4cc66'), pattern: leafy(9) });
mat('flowerY', { ramp: R5('#a8692a', '#e0a33c', '#f4cd6a', '#ffe9a0', '#fff8d8'), flat: 3, noLines: true });
mat('flowerP', { ramp: R5('#9a4f86', '#d97ea4', '#f4adc0', '#ffd0de', '#fff0f4'), flat: 3, noLines: true });
mat('flowerB', { ramp: R5('#3f73a0', '#5f9cc4', '#8cc5e0', '#cdeaff', '#f2fbff'), flat: 3, noLines: true });
mat('flowerW', { ramp: R5('#7a7189', '#b0a69f', '#e8e0d0', '#fbf6ec', '#ffffff'), flat: 3, noLines: true });
mat('cloth', { ramp: R5('#2a1d4a', '#45307a', '#6a4fb0', '#8f74cf', '#b7a0e6'), sheen: 0.8 });
mat('clothG', { ramp: R5('#6a3a1c', '#a8632a', '#d89a33', '#f0c25c', '#ffe39a'), sheen: 0.8 });
mat('clothTrim', { ramp: R5('#6a4020', '#a8692a', '#e0a33c', '#f4cd6a', '#fff0b0'), sheen: 0.7 });

// ------------------------------------------------------------------ helpers

function nearestHex(x: number, z: number) {
  let r = Math.round(z / ROW_H + 3.5);
  let best = 1e9, bc = 0, br = 0, second = 1e9, sr = 0;
  for (let rr = r - 1; rr <= r + 1; rr++) {
    if (rr < 0 || rr >= ROWS) continue;
    const c0 = Math.round(x / HEX_W + 3.25 - (rr & 1) * 0.5);
    for (let cc = c0 - 1; cc <= c0 + 1; cc++) {
      if (cc < 0 || cc >= COLS) continue;
      const d = sdHex2(x - hexX(cc, rr), z - hexZ(rr), HEX_W / Math.sqrt(3));
      if (d < best) { second = best; sr = br; best = d; bc = cc; br = rr; }
      else if (d < second) { second = d; sr = rr; }
    }
  }
  if (best > 1e8) {
    // far outside: clamp to the nearest edge cell
    r = clamp(r, 0, ROWS - 1);
    const cc = clamp(Math.round(x / HEX_W + 3.25 - (r & 1) * 0.5), 0, COLS - 1);
    best = sdHex2(x - hexX(cc, r), z - hexZ(r), HEX_W / Math.sqrt(3));
    bc = cc; br = r;
  }
  NH.d = best; NH.c = bc; NH.r = br; NH.d2 = second; NH.r2 = sr;
  return NH;
}
const NH = { d: 0, c: 0, r: 0, d2: 0, r2: 0 };

/** signed distance to the union of all board cells (full size) */
function boardD2(x: number, z: number) {
  // outside the board's bounding area use a cheap rounded box estimate
  const bx = Math.abs(x - 0.275) - 4.4, bz = Math.abs(z) - 4.0;
  if (bx > 0.8 || bz > 0.8) return Math.max(bx, bz);
  return nearestHex(x, z).d;
}

function extrude(d2: number, y: number, y0: number, y1: number, r = 0) {
  const dy = Math.abs(y - (y0 + y1) / 2) - (y1 - y0) / 2 + r;
  const dx = d2 + r;
  const mx = dx > 0 ? dx : 0, my = dy > 0 ? dy : 0;
  return Math.min(Math.max(dx, dy), 0) + Math.sqrt(mx * mx + my * my) - r;
}

/** island outline: signed 2D distance (negative inside) */
function islandD2(x: number, z: number) {
  const cx = 0.25, cz = -0.35;
  const rx = 7.0, rz = z > cz ? 6.15 : 5.85;
  const dx = Math.abs(x - cx) / rx, dz = Math.abs(z - cz) / rz;
  const n = 3.0;
  const r = Math.pow(Math.pow(dx, n) + Math.pow(dz, n), 1 / n);
  let d = (r - 1) * 6.2;
  // big bays and headlands on the sides, finer crumble everywhere
  const side = sstep(4.6, 6.4, Math.abs(x - cx));
  d += (fbm2(x * 0.28 + 11, z * 0.28 + 5, 2) - 0.5) * 3.4 * side;
  d += (fbm2(x * 0.42 + 3, z * 0.42, 3) - 0.5) * 1.6;
  // guarantee the bench terrace + board + terrace stay solid
  const keep = Math.max(Math.abs(x - 0.2) - 5.25, z - 5.42, -6.2 - z);
  return Math.min(d, keep);
}


// ------------------------------------------------------------------ the island body (ground, cliffs)

function topD(x: number, y: number, z: number) {
  // lower plain + raised back terrace (crisp retaining wall)
  let d = Math.min(y - Y_GROUND, Math.max(y - Y_TERRACE, z - Z_WALL));
  // canal channel cut along the wall foot
  let ch = Math.max(Math.abs(z - (CANAL.z0 + CANAL.z1) / 2) - (CANAL.z1 - CANAL.z0) / 2, CANAL.bottom - y);
  ch = Math.max(ch, CANAL_X[0] - x, x - CANAL_X[1]);
  d = Math.max(d, -ch);
  for (const sp of SPRINGS) {
    // pool basin, open toward the rim so it spills over
    const pool = Math.max(Math.hypot(x - sp.x, (z - sp.z) * 1.1) - 0.42, -0.5 - y);
    const lip = Math.max(Math.abs(z - sp.z) - 0.14, (sp.x - x) * sp.s, -0.4 - y);
    d = Math.max(d, -Math.min(pool, lip));
  }
  return d;
  return d;
}

function islandBody(x: number, y: number, z: number) {
  const depth = Y_GROUND - y;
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
  // stalactites hanging from the underside
  for (const s of STALACTITES) {
    const dd = sdTaper(x, y, z, s[0], s[1], s[2], s[0] + s[5], s[1] - s[3], s[2] + s[6], s[4], 0.04);
    d = smin(d, dd + (vnoise3(x * 3, y * 3, z * 3) - 0.5) * 0.12, 0.35);
  }
  return d;
}

const taper = (depth: number) => depth * 0.08 + depth * depth * depth * 0.012;
/** depth below the ground where the (noise-free) body closes at (x,z) */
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
/** rim point of the island outline in direction a from its centre */
function rimPoint(a: number): [number, number] {
  const cx = 0.25, cz = -0.35;
  let r = 3;
  while (r < 9 && islandD2(cx + Math.cos(a) * r, cz + Math.sin(a) * r) < 0) r += 0.02;
  return [cx + Math.cos(a) * r, cz + Math.sin(a) * r];
}

/** z of the front cliff surface at (x, y) (noise-free body) */
export function frontZ(x: number, y: number) {
  const depth = Y_GROUND - y;
  let z = 7.5;
  while (z > 0 && islandD2(x, z) + taper(Math.max(0, depth)) > 0) z -= 0.01;
  return z;
}
export const UNDER_CRYSTALS = [
  { x: -2.9, y: -1.5, s: 0.9 },
  { x: 0.55, y: -2.3, s: 1.25 },
  { x: 3.6, y: -1.4, s: 0.85 },
].map((u) => ({ ...u, z: frontZ(u.x, u.y) - 0.12 }));
export const FRONT_SPOUTS = [-2.0, 2.2].map((x) => ({ x, y: -0.95, z: frontZ(x, -0.95) }));
function frontSpoutD(x: number, y: number, z: number) {
  let d = 1e9;
  for (const f of FRONT_SPOUTS) {
    const lx = x - f.x, ly = y - f.y, lz = z - f.z;
    // carved backing plate set into the cliff
    let s = sdBox(lx, ly - 0.05, lz + 0.05, 0.3, 0.26, 0.12, 0.05);
    // round spout pipe pointing at the viewer, hollow mouth
    const pipe = Math.max(Math.hypot(lx, ly) - 0.14, Math.abs(lz - 0.12) - 0.2);
    s = Math.min(s, pipe);
    s = Math.max(s, -Math.max(Math.hypot(lx, ly) - 0.075, -(lz - 0.15)));
    // lip ring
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
  // x, y, z, length, radius, dx, dz
  const R = (i: number) => hash2(i * 3.1, 7.7);
  for (let i = 0; i < 22; i++) {
    const a = (i / 22) * Math.PI * 2 + R(i) * 0.25;
    const f = 0.45 + R(i + 40) * 0.4;
    const [rx, rz] = rimPoint(a);
    const x = 0.25 + (rx - 0.25) * f, z = -0.35 + (rz + 0.35) * f;
    const dep = undersideDepth(x, z);
    STALACTITES.push([x, Y_GROUND - dep + 0.5, z, 1.0 + R(i + 9) * 2.0, 0.3 + R(i + 5) * 0.35, (R(i + 11) - 0.5) * 0.5, (R(i + 13) - 0.5) * 0.5]);
  }
}

function islandMat(x: number, y: number, z: number, nx: number, ny: number, nz: number) {
  void nx; void nz;
  const topY = z < Z_WALL ? Y_TERRACE : Y_GROUND;
  // retaining wall of the back terrace: dressed stone blocks
  if (z < Z_WALL + 0.02 && z > Z_WALL - 0.3 && y > CANAL.bottom - 0.05 && y < Y_TERRACE - 0.02 && nz > 0.5 && islandD2(x, z) < -0.25) {
    return brick(x, y, 0.42, 0.24);
  }
  if (ny > 0.55 && y > topY - 0.06) return groundTopMat(x, y, z);
  // canal bed / banks
  if (z > CANAL.z0 - 0.05 && z < CANAL.z1 + 0.05 && y < Y_GROUND && y > CANAL.bottom - 0.1 && x > CANAL_X[0] - 0.05 && x < CANAL_X[1] + 0.05) return M.stoneDark;
  for (const sp of SPRINGS) if (Math.hypot(x - sp.x, z - sp.z) < 0.5 && y < Y_GROUND - 0.02) return M.stoneDark;
  const below = topY - y;
  if (below < 0.16) return M.grassLip;
  if (below < 0.42 + vnoise2(x * 3, z * 3) * 0.2) return M.soil;
  if (ny < -0.35) return M.rockU;
  const band = Math.floor(y * 1.6 + vnoise2(x * 0.8, z * 0.8) * 1.2);
  return band & 1 ? M.rockA : M.rockB;
}

function brick(u: number, v: number, bw: number, bh: number) {
  const row = Math.floor(v / bh);
  const off = row & 1 ? bw * 0.5 : 0;
  const fu = (((u + off) % bw) + bw) % bw, fv = ((v % bh) + bh) % bh;
  if (fu < 0.035 || fv < 0.035) return M.mortar;
  return hash2(Math.floor((u + off) / bw), row) > 0.7 ? M.stoneDark : M.brick;
}

function inBenchTerrace(x: number, z: number) {
  return Math.abs(x) < 4.95 && z > 4.08 && z < 5.34;
}

function flagstone(x: number, z: number, scale: number) {
  const v = voronoi2(x * scale, z * scale, 0.8);
  if (v.f2 - v.f1 < 0.09) return M.paveGap;
  return v.id > 0.55 ? M.pave2 : M.pave;
}

function groundTopMat(x: number, y: number, z: number) {
  if (y > Y_TERRACE - 0.1) {
    // terrace top: flagstone court with grass growing at the edges
    const edge = islandD2(x, z);
    const g = fbm2(x * 0.9, z * 0.9) + (edge > -0.9 ? 0.35 : 0);
    if (g > 0.58) return grassOrFlower(x, z);
    return flagstone(x, z, 1.9);
  }
  if (inBenchTerrace(x, z)) {
    if (z > 5.22 || Math.abs(x) > 4.83) return M.stoneDark; // curb
    return flagstone(x, z, 2.1);
  }
  // little paved landing between the stairs and the board
  if (Math.abs(x) < 0.95 && z < -4.15 && z > CANAL.z1) return flagstone(x, z, 2.4);
  // canal near-bank curb
  if (z > CANAL.z1 - 0.02 && z < CANAL.z1 + 0.14 && x > CANAL_X[0] - 0.14 && x < CANAL_X[1] + 0.14) return M.stoneDark;
  if (z > CANAL.z0 - 0.02 && z < CANAL.z1 + 0.14 && (Math.abs(x - CANAL_X[0]) < 0.14 || Math.abs(x - CANAL_X[1]) < 0.14)) return M.stoneDark;
  return grassOrFlower(x, z);
}

function grassOrFlower(x: number, z: number) {
  const fz = fbm2(x * 0.6 + 11, z * 0.6, 2);
  if (fz > 0.52) {
    // tiny plus-shaped blossoms on a jittered grid
    const cw = 0.42, ch = 0.4;
    const gx = Math.floor(x / cw), gz = Math.floor(z / ch);
    if (hash2i(gx + 500, gz + 300) > 0.55) {
      const cx = (gx + 0.3 + hash2i(gx + 1, gz + 2) * 0.4) * cw, cz = (gz + 0.3 + hash2i(gx + 3, gz + 4) * 0.4) * ch;
      const px = Math.round((x - cx) * 30), py = Math.round((z - cz) * 22.98);
      if (Math.abs(px) + Math.abs(py) <= 1) {
        if (px === 0 && py === 0) return M.flowerY;
        const k = hash2i(gx + 7, gz + 9);
        return k < 0.4 ? M.flowerW : k < 0.75 ? M.flowerP : M.flowerB;
      }
    }
  }
  return fz < 0.36 ? M.grassDeep : M.grass;
}

// ------------------------------------------------------------------ the board dais

const RCELL = HEX_W / Math.sqrt(3);
const BORDER = 0.17;
const TILE_R = RCELL - 0.045;

function boardD(x: number, y: number, z: number) {
  const b = boardD2(x, z);
  // dais slab (grout level) + border trim ring
  let d = extrude(b - BORDER, y, -0.7, -0.045, 0.02);
  const ring = Math.max(b - BORDER, 0.035 - b);
  d = Math.min(d, extrude(ring, y, -0.7, -0.005, 0.025));
  if (b < 0.1) {
    const h = nearestHex(x, z);
    const lx = x - hexX(h.c, h.r), lz = z - hexZ(h.r);
    d = Math.min(d, sdHexY(lx, y + 0.15, lz, TILE_R, 0.15, 0.035));
  }
  return d;
}

function boardMat(x: number, y: number, z: number, _nx: number, ny: number) {
  const b = boardD2(x, z);
  const player = z > 0;
  if (b > 0.02) {
    if (ny > 0.6 && y > -0.03) {
      if (b > 0.085 && b < 0.115) return player ? M.gold : M.violet;
    }
    return player ? M.trimP : M.trimE;
  }
  const h = nearestHex(x, z);
  const lx = x - hexX(h.c, h.r), lz = z - hexZ(h.r);
  const dt = sdHex2(lx, lz, TILE_R);
  if (dt > -0.005 && y < -0.02) {
    // grout; the zig-zag between the two halves glows
    if ((h.r === 3 && h.r2 === 4) || (h.r === 4 && h.r2 === 3)) return h.d2 - h.d < 0.09 ? M.seam : M.grout;
    return M.grout;
  }
  const pl = h.r >= 4;
  // engraved inner ring
  if (ny > 0.9 && dt > -0.15 && dt < -0.115) return pl ? M.tileLineP : M.tileLineE;
  const alt = hash2(h.c * 1.7, h.r * 3.3) > 0.5;
  return pl ? (alt ? M.tileP : M.tileP2) : alt ? M.tileE : M.tileE2;
}

// ------------------------------------------------------------------ bench pedestals

const PED_R = 0.41;
function benchD(x: number, y: number, z: number) {
  const i = clamp(Math.round(x / 0.98 + (BENCH - 1) / 2), 0, BENCH - 1);
  const lx = x - benchX(i), lz = z - BENCH_Z;
  const top = sdCylY(lx, y + 0.17, lz, PED_R, 0.17, 0.04);
  const base = sdCylY(lx, y + 0.24, lz, PED_R + 0.06, 0.06, 0.02);
  return Math.min(top, base);
}
function benchMat(x: number, y: number, z: number, _nx: number, ny: number) {
  const i = clamp(Math.round(x / 0.98 + (BENCH - 1) / 2), 0, BENCH - 1);
  const r = Math.hypot(x - benchX(i), (z - BENCH_Z));
  if (ny > 0.8 && y > -0.02) {
    if (r > 0.335) return M.gold;
    if (r < 0.065) return M.runeGold;
    return M.slate;
  }
  if (y > -0.06) return M.gold;
  return y < -0.17 ? M.stoneDark : M.trimP;
}

// ------------------------------------------------------------------ bench lanterns

function lanternD(x: number, y: number, z: number) {
  let d = 1e9;
  for (const l of LANTERNS) {
    const lx = x - l.x, lz = z - l.z, ly = y - Y_GROUND;
    let s = sdBox(lx, ly - 0.06, lz, 0.17, 0.06, 0.17, 0.02); // footing
    s = Math.min(s, sdBox(lx, ly - 0.42, lz, 0.075, 0.32, 0.075, 0.015)); // post
    s = Math.min(s, sdBox(lx, ly - 0.77, lz, 0.13, 0.03, 0.13, 0.01)); // tray
    s = Math.min(s, sdBox(lx, ly - 0.94, lz, 0.11, 0.14, 0.11, 0.015)); // lamp body
    s = Math.min(s, sdBox(lx, ly - 1.11, lz, 0.15, 0.03, 0.15, 0.01)); // roof
    s = Math.min(s, sdTaper(x, y, z, l.x, Y_GROUND + 1.13, l.z, l.x, Y_GROUND + 1.27, l.z, 0.09, 0.015)); // finial
    d = Math.min(d, s);
  }
  return d;
}
function lanternMat(x: number, y: number, z: number, nx: number, ny: number, nz: number) {
  for (const l of LANTERNS) {
    const lx = x - l.x, lz = z - l.z, ly = y - Y_GROUND;
    if (Math.abs(lx) > 0.3) continue;
    if (ly > 0.82 && ly < 1.06) {
      // glass panes with a gold frame
      const fx = Math.abs(nx) > 0.7 ? Math.abs(lz) : Math.abs(lx);
      if (fx < 0.07 && ly > 0.85 && ly < 1.04 && Math.abs(ny) < 0.5) return M.lampGlass;
      return M.gold;
    }
    if (ly > 0.74) return M.gold;
    if (ly < 0.13) return M.stoneDark;
    return M.stone;
  }
  void nz;
  return M.stone;
}

// ------------------------------------------------------------------ stairs + spouts

function stairsD(x: number, y: number, z: number) {
  let d = 1e9;
  const n = 4;
  for (let k = 1; k <= n; k++) {
    const zf = -4.42 - (k - 1) * 0.19;
    const top = Y_GROUND + ((Y_TERRACE - Y_GROUND) * k) / n;
    const zc = (zf + -5.3) / 2, zh = (zf + 5.3) / 2;
    d = Math.min(d, sdBox(x, y - (top + CANAL.bottom) / 2, z - zc, 0.62, (top - CANAL.bottom) / 2, zh, 0.015));
  }
  // cheek walls
  for (const sx of [-0.7, 0.7]) {
    const dd = sdBox(x - sx, y - (Y_TERRACE + 0.12 + CANAL.bottom) / 2, z + 4.95, 0.09, (Y_TERRACE + 0.12 - CANAL.bottom) / 2, 0.5, 0.02);
    // slope the cheek: cut by a plane rising toward the back
    const plane = (y - (Y_GROUND + 0.18 + (-4.45 - z) * 1.25)) * 0.62;
    d = Math.min(d, Math.max(dd, plane));
  }
  return d;
}
function stairsMat(x: number, y: number, z: number, _nx: number, ny: number) {
  if (Math.abs(x) > 0.61) return ny > 0.5 ? (vnoise3(x * 7, y * 7, z * 7) > 0.55 ? M.moss : M.stone) : M.stoneDark;
  if (ny > 0.6) return Math.abs(x) > 0.5 && vnoise3(x * 9, y * 9, z * 9) > 0.6 ? M.moss : M.stoneTread;
  return M.stoneRiser;
}

function spoutD(x: number, y: number, z: number) {
  let d = 1e9;
  for (const sx of SPOUTS) {
    const lx = x - sx;
    let s = sdBox(lx, y - 0.4, z - (Z_WALL + 0.08), 0.2, 0.17, 0.12, 0.03);
    s = Math.max(s, -sdBox(lx, y - 0.36, z - (Z_WALL + 0.2), 0.09, 0.06, 0.2));
    // carved crescent plate above the spout
    s = Math.min(s, sdBox(lx, y - 0.6, z - (Z_WALL + 0.03), 0.28, 0.05, 0.05, 0.02));
    d = Math.min(d, s);
  }
  return d;
}

// ------------------------------------------------------------------ water (canal)

function waterD(x: number, y: number, z: number) {
  let d2 = Math.max(Math.abs(z - (CANAL.z0 + CANAL.z1) / 2) - (CANAL.z1 - CANAL.z0) / 2 + 0.005, CANAL_X[0] - x, x - CANAL_X[1]);
  let d = extrude(d2, y, CANAL.y - 0.05, CANAL.y, 0);
  for (const sp of SPRINGS) {
    d2 = Math.min(Math.hypot(x - sp.x, (z - sp.z) * 1.1) - 0.41, Math.max(Math.abs(z - sp.z) - 0.13, (sp.x - x) * sp.s, islandD2(x, z) - 0.03));
    d = Math.min(d, extrude(d2, y, -0.4, -0.33, 0));
  }
  return d;
}

// ------------------------------------------------------------------ the sanctum gate

function archD(x: number, y: number, z: number) {
  const A = ARCH;
  const lx = x - A.x, lz = z - A.z, ly = y - A.base;
  let d = 1e9;
  for (const s of [-1, 1]) {
    const px = lx - s * A.px;
    d = Math.min(d, sdBox(px, ly - 0.11, lz, 0.33, 0.11, 0.33, 0.02)); // plinth
    d = Math.min(d, sdBox(px, ly - 0.26, lz, 0.27, 0.06, 0.27, 0.02));
    d = Math.min(d, sdBox(px, ly - (0.3 + A.ph / 2), lz, 0.21, A.ph / 2, 0.21, 0.02)); // shaft
    d = Math.min(d, sdBox(px, ly - (0.3 + A.ph + 0.06), lz, 0.28, 0.07, 0.28, 0.02)); // capital
  }
  // arch ring (upper half) with square section
  const cy = 0.3 + A.ph + 0.13;
  const ry = ly - cy;
  const rr = Math.hypot(lx, Math.max(ry, 0));
  let ring = Math.max(Math.abs(rr - A.R) - 0.2, Math.abs(lz) - 0.21);
  if (ry < 0) ring = Math.max(ring, -ry - 0.0); // only above the springing
  ring = Math.max(ring, -ry - 0.001);
  // ruin: a bite out of the right shoulder
  const bx = lx - 0.98, by = ry - 0.86;
  const bite = Math.hypot(bx, by * 1.2) - 0.26 - (vnoise3(x * 7, y * 7, z * 7) - 0.5) * 0.18;
  ring = Math.max(ring, -bite);
  d = Math.min(d, ring);
  // keystone
  d = Math.min(d, sdBox(lx, ry - A.R, lz, 0.17, 0.22, 0.25, 0.02));
  return d;
}
function archMat(x: number, y: number, z: number, _nx: number, ny: number, nz: number) {
  const A = ARCH;
  const lx = x - A.x, ly = y - A.base, lz = z - A.z;
  if (ny > 0.6 && vnoise3(x * 6, y * 6, z * 6) > 0.45) return M.moss;
  // glowing rune column on the shaft fronts
  for (const s of [-1, 1]) {
    const px = lx - s * A.px;
    if (nz > 0.7 && Math.abs(px) < 0.05 && ly > 0.55 && ly < 0.3 + A.ph - 0.2) {
      const k = (ly * 9) % 1;
      if (k > 0.25 && k < 0.8 && hash2(Math.floor(ly * 9), s) > 0.25) return M.rune;
    }
  }
  // keystone gem
  const cy = 0.3 + A.ph + 0.13;
  if (nz > 0.6 && Math.hypot(lx, ly - cy - A.R) < 0.085) return M.crystalCore;
  if (ly < 0.32 || (ly > 0.3 + A.ph - 0.02 && ly < 0.3 + A.ph + 0.14)) return M.stoneDark;
  void lz;
  return M.stone;
}

// ------------------------------------------------------------------ broken columns + rubble

const COLUMNS = [
  { x: -2.5, z: -5.45, h: 1.45, cut: 0.35, seed: 1 },
  { x: 2.55, z: -5.5, h: 0.75, cut: -0.3, seed: 2 },
];
function columnsD(x: number, y: number, z: number) {
  let d = 1e9;
  for (const c of COLUMNS) {
    const lx = x - c.x, lz = z - c.z, ly = y - Y_TERRACE;
    let s = sdBox(lx, ly - 0.09, lz, 0.32, 0.09, 0.32, 0.02);
    // fluted shaft
    const a = Math.atan2(lz, lx);
    const fl = Math.abs(Math.sin(a * 6)) * 0.025;
    let shaft = sdCylY(lx, ly - 0.18 - c.h / 2, lz, 0.25 - fl, c.h / 2, 0.01);
    // broken, slanted jagged top
    const top = ly - (0.18 + c.h - 0.12 + lx * c.cut + (vnoise3(x * 8, 0, z * 8) - 0.5) * 0.22);
    shaft = Math.max(shaft, top);
    s = Math.min(s, shaft);
    d = Math.min(d, s);
  }
  // fallen drum lying on the terrace
  {
    const lx = x - 3.05, lz = z - (-5.15), ly = y - (Y_TERRACE + 0.22);
    const c = Math.cos(0.5), sn = Math.sin(0.5);
    const rx = c * lx - sn * lz, rz = sn * lx + c * lz;
    d = Math.min(d, Math.max(Math.hypot(ly, rz) - 0.22, Math.abs(rx) - 0.28));
  }
  // small rubble blocks
  for (const r of RUBBLE) d = Math.min(d, sdEllipsoid(x - r[0], y - r[1] + r[3] * 0.25, z - r[2], r[3] * 1.15, r[3] * 0.85, r[3]) + (vnoise3(x * 9, y * 9, z * 9) - 0.5) * 0.03);
  return d;
}
const RUBBLE: number[][] = [
  [-2.05, Y_TERRACE + 0.08, -5.2, 0.1], [-2.85, Y_TERRACE + 0.07, -5.05, 0.08], [2.15, Y_TERRACE + 0.08, -5.25, 0.09],
  [-4.75, Y_GROUND + 0.07, 3.0, 0.09], [5.2, Y_GROUND + 0.08, 2.2, 0.1], [-5.0, Y_GROUND + 0.06, -2.6, 0.08],
];
for (const sp of SPRINGS) {
  for (let k = 0; k < 5; k++) {
    const a = Math.PI * (0.35 + k * 0.32) * (sp.s > 0 ? 1 : -1) + (sp.s > 0 ? Math.PI : 0);
    RUBBLE.push([sp.x + Math.cos(a) * 0.55, Y_GROUND + 0.06, sp.z + Math.sin(a) * 0.5, 0.1 + hash2(k, sp.s) * 0.07]);
  }
}
function columnsMat(x: number, y: number, z: number, _nx: number, ny: number) {
  if (ny > 0.6 && vnoise3(x * 7, y * 7, z * 7) > 0.5) return M.moss;
  return y < Y_TERRACE + 0.19 ? M.stoneDark : M.stone;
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
  const h = px * c.ax + py * c.ay + pz * c.az; // along axis
  // build an orthonormal frame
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
    // brighter core near the axis of the biggest crystal
    const c = list[0];
    const px = x - c.x, py = y - c.y, pz = z - c.z;
    const h = px * c.ax + py * c.ay + pz * c.az;
    const r2 = px * px + py * py + pz * pz - h * h;
    if (r2 < 0.004 && h > 0.2 && h < c.len - 0.3) return M.crystalCore;
    return M.crystal;
  };
}

// ------------------------------------------------------------------ blossom trees

function treeParts(t: { x: number; z: number; seed: number; s: number }) {
  const R = (k: number) => hash2(t.seed * 7.3, k * 2.1);
  const y0 = Y_TERRACE;
  const s = t.s;
  const blobs: number[][] = [];
  const cx = t.x + (R(1) - 0.5) * 0.3, cy = y0 + 2.1 * s, cz = t.z;
  blobs.push([cx, cy, cz, 0.62 * s]);
  // big clumps around the crown
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + R(i + 3);
    const el = (R(i + 9) - 0.4) * 1.2;
    blobs.push([cx + Math.cos(a) * 0.62 * s, cy + el * 0.42 * s, cz + Math.sin(a) * 0.48 * s, (0.4 + R(i + 20) * 0.12) * s]);
  }
  // small lobes for a bumpy silhouette
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 + R(i + 40) * 0.5;
    const el = (R(i + 50) - 0.3) * 1.4;
    blobs.push([cx + Math.cos(a) * 0.95 * s, cy + el * 0.45 * s + 0.1, cz + Math.sin(a) * 0.62 * s, (0.2 + R(i + 60) * 0.1) * s]);
  }
  blobs.push([cx + 0.1, cy + 0.55 * s, cz, 0.42 * s]);
  return { blobs, trunk: [t.x, y0, t.z, cx, cy - 0.3, cz] };
}
const TREE_PARTS = TREES.map(treeParts);
function treeD(p: ReturnType<typeof treeParts>, x: number, y: number, z: number) {
  const [tx, ty, tz, cx, cy, cz] = p.trunk;
  let d = sdTaper(x, y, z, tx, ty - 0.1, tz, (tx + cx) / 2 + 0.12, (ty + cy) / 2, (tz + cz) / 2, 0.19, 0.12);
  d = smin(d, sdTaper(x, y, z, (tx + cx) / 2 + 0.12, (ty + cy) / 2, (tz + cz) / 2, cx, cy, cz, 0.12, 0.07), 0.1);
  // a side branch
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

// ------------------------------------------------------------------ hanging roots

const ROOTS: number[][][] = [];
{
  for (let i = 0; i < 30; i++) {
    const R = (k: number) => hash2(i * 5.3 + 1, k * 1.7);
    // front-biased around the rim (sin(a) > 0 faces the viewer)
    const a = i < 22 ? 0.12 * Math.PI + R(1) * 0.76 * Math.PI : R(1) * Math.PI * 2;
    const [rx0, rz0] = rimPoint(a);
    const rx = 0.25 + (rx0 - 0.25) * 0.985, rz = -0.35 + (rz0 + 0.35) * 0.985;
    const y0 = Y_GROUND - 0.3 - R(4) * 0.5;
    const len = 0.7 + R(5) * R(6) * 2.6;
    const pts: number[][] = [];
    let x = rx, y = y0, z = rz;
    const segs = 5;
    const ox = Math.cos(a) * 0.05, oz = Math.sin(a) * 0.05;
    for (let k = 0; k <= segs; k++) {
      pts.push([x, y, z, 0.07 * (1 - k / (segs + 1.2)) + 0.012]);
      x += (R(10 + k) - 0.5) * 0.18 + ox;
      z += (R(20 + k) - 0.5) * 0.12 + oz;
      y -= len / segs;
    }
    ROOTS.push(pts);
  }
}
function rootsD(x: number, y: number, z: number) {
  let d = 1e9;
  for (const r of ROOTS) {
    for (let k = 0; k < r.length - 1; k++) {
      const a = r[k], b = r[k + 1];
      d = Math.min(d, sdTaper(x, y, z, a[0], a[1], a[2], b[0], b[1], b[2], a[3], b[3]));
    }
  }
  return d;
}

// ------------------------------------------------------------------ sprites: floating crystal, banners, flora, islets

function archCrystalD(x: number, y: number, z: number) {
  const c = ARCH_CRYSTAL;
  const lx = x - c.x, ly = y - c.y, lz = z - c.z;
  // double-pointed hexagonal gem, slightly rotated
  const r = 0.24 * clamp(1 - Math.abs(ly) / 0.55, 0, 1);
  const a = 0.35;
  const u = Math.cos(a) * lx - Math.sin(a) * lz, v = Math.sin(a) * lx + Math.cos(a) * lz;
  return Math.max(sdHex2(u, v, Math.max(r, 0.001)) * 0.6, Math.abs(ly) - 0.55);
}

export const BANNERS = [
  { x: -ARCH.px, z: ARCH.z + 0.24, top: ARCH.base + 0.3 + ARCH.ph - 0.05, cloth: 'cloth' },
  { x: ARCH.px, z: ARCH.z + 0.24, top: ARCH.base + 0.3 + ARCH.ph - 0.05, cloth: 'cloth' },
];
function bannerD(b: (typeof BANNERS)[0], t: number, x: number, y: number, z: number) {
  const W = 0.27, H = 1.05;
  const ly = b.top - y; // 0 at top, increases downward
  const lx = x - b.x;
  // wave: depth offset grows with distance from the top
  const k = clamp(ly / H, 0, 1);
  const wave = Math.sin(lx * 9 + t * Math.PI * 2 - ly * 3) * 0.04 * k + Math.sin(t * Math.PI * 2 + 1) * 0.05 * k * k;
  const sway = Math.sin(t * Math.PI * 2) * 0.05 * k * k;
  const lz = z - b.z - wave;
  const px = lx - sway;
  // swallow-tail bottom
  const tail = ly - (H - Math.abs(px) * 0.9);
  let d = Math.max(sdBox(px, ly - H / 2, lz, W, H / 2, 0.025), tail);
  // rod
  d = Math.min(d, Math.max(Math.hypot(y - (b.top + 0.02), z - b.z) - 0.035, Math.abs(lx) - W - 0.08));
  return d * 0.9;
}
function bannerMat(b: (typeof BANNERS)[0], t: number) {
  return (x: number, y: number, z: number) => {
    void z; void t;
    const ly = b.top - y;
    const px = x - b.x;
    if (ly < 0.02) return M.gold;
    if (Math.abs(px) > 0.2 || ly < 0.1) return M.clothTrim;
    // sigil: a small diamond
    const sx = Math.abs(px), sy = Math.abs(ly - 0.45);
    if (sx + sy * 0.8 < 0.12 && sx + sy * 0.8 > 0.06) return M.clothTrim;
    return b.cloth === 'cloth' ? M.cloth : M.clothG;
  };
}

function tuftD(variant: number, t: number, x: number, y: number, z: number) {
  // a small tuft of blades leaning with the wind (t = phase)
  let d = 1e9;
  const n = variant === 1 ? 3 : 4;
  const sway = Math.sin(t * Math.PI * 2) * 0.05;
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
  }
  return d;
}

function isletD(v: number, x: number, y: number, z: number) {
  const s = [0.75, 0.5, 0.36][v];
  const top = Math.max(y - 0.0, Math.hypot(x, z * 1.2) - s);
  let d = top;
  const depth = -y;
  const side = Math.hypot(x, z * 1.2) - s + Math.max(0, depth) * (0.55 / s) * s + (fbm3(x * 3 + v * 5, y * 2, z * 3, 2) - 0.5) * 0.25 * s * 2;
  d = Math.max(side * 0.6, y);
  d = Math.max(d, -y - s * 2.4);
  // tiny crystal on the biggest islet
  if (v === 0) d = Math.min(d, crystalD({ x: 0.1, y: -0.02, z: 0, ax: 0.15, ay: 0.98, az: 0.1, r: 0.09, len: 0.45 }, x, y, z));
  return d;
}

// ------------------------------------------------------------------ scene assembly

function obj(name: string, layer: string, box: number[], d: Obj['d'], m: Obj['mat'] | number, extra: Partial<Obj> = {}): Obj {
  return { name, layer, box, d, mat: typeof m === 'number' ? () => m : m, ...extra };
}

export function buildScene(p: SceneParams): Obj[] {
  const out: Obj[] = [];
  const t = p.t ?? 0;
  const ground = p.mode === 'ground' ? 'ground' : 'bg';
  out.push(obj('island', ground, [-7.4, -9.5, -7.5, 7.9, Y_TERRACE + 0.1, 6.3], islandBody, islandMat));
  out.push(obj('board', ground, [-4.85, -0.72, -4.25, 5.4, 0.01, 4.25], boardD, boardMat));
  out.push(obj('bench', ground, [-4.5, -0.32, BENCH_Z - 0.5, 4.5, 0.01, BENCH_Z + 0.5], benchD, benchMat));
  out.push(obj('lanterns', ground, [-4.95, Y_GROUND - 0.02, 4.4, 4.95, Y_GROUND + 1.3, 4.85], lanternD, lanternMat));
  out.push(obj('stairs', ground, [-0.82, CANAL.bottom - 0.02, -5.35, 0.82, Y_TERRACE + 0.15, -4.38], stairsD, stairsMat));
  out.push(obj('spouts', ground, [-2.5, 0.1, Z_WALL - 0.05, 2.5, 0.7, Z_WALL + 0.25], spoutD, M.stoneDark));
  out.push(obj('water', ground, [-9, CANAL.y - 0.06, CANAL.z0 - 0.01, 9, -0.32, 4], waterD, M.water, { cast: false, occ: false }));
  out.push(obj('arch', ground, [-1.7, Y_TERRACE - 0.02, ARCH.z - 0.4, 1.7, Y_TERRACE + 0.3 + ARCH.ph + 0.13 + ARCH.R + 0.45, ARCH.z + 0.4], archD, archMat));
  out.push(obj('columns', ground, [-9, -0.5, -5.9, 9, Y_TERRACE + 1.8, 3.6], columnsD, columnsMat));
  CLUSTER_CRY.forEach((list, i) => {
    const c = CLUSTERS[i];
    const R = 1.6 * c.s;
    out.push(obj('cluster' + i, ground, [c.x - R, c.y - 0.15, c.z - R, c.x + R, c.y + R, c.z + R], (x, y, z) => crystalsD(list, x, y, z), crystalMat(list)));
  });
  UNDER_CRY.forEach((list, i) => {
    const u = UNDER_CRYSTALS[i];
    out.push(obj('underCrystal' + i, ground, [u.x - 1.4, u.y - 1.5, u.z - 1.4, u.x + 1.4, u.y + 0.3, u.z + 1.4], (x, y, z) => crystalsD(list, x, y, z), crystalMat(list)));
  });
  out.push(obj('frontSpouts', ground, [-3.0, -1.4, 4.0, 3.0, -0.4, 6.6], frontSpoutD, frontSpoutMat));
  TREE_PARTS.forEach((tp, i) => {
    const b = TREES[i];
    out.push(obj('tree' + i, ground, [b.x - 1.6, Y_TERRACE - 0.2, b.z - 1.4, b.x + 1.6, Y_TERRACE + 3.4, b.z + 1.4], (x, y, z) => treeD(tp, x, y, z), treeMat(tp)));
  });
  out.push(obj('roots', ground, [-7.4, -4.5, -7.2, 7.9, -0.3, 6.2], rootsD, (x, y, z) => (vnoise3(x * 4, y * 4, z * 4) > 0.62 ? M.rootMoss : M.root)));
  // animated props: in the ground bake they only cast shadows
  const pl = (name: string) => (p.mode === name ? 'sprite' : 'shadow');
  out.push(obj('archCrystal', pl('archCrystal'), [-0.4, ARCH_CRYSTAL.y - 0.6, ARCH_CRYSTAL.z - 0.4, 0.4, ARCH_CRYSTAL.y + 0.6, ARCH_CRYSTAL.z + 0.4], archCrystalD, M.crystal, { cast: false }));
  BANNERS.forEach((b, i) => {
    const name = 'banner' + i;
    out.push(obj(name, pl(name), [b.x - 0.45, b.top - 1.15, b.z - 0.25, b.x + 0.45, b.top + 0.1, b.z + 0.25], (x, y, z) => bannerD(b, t, x, y, z), bannerMat(b, t)));
  });
  if (p.mode.startsWith('tuft')) {
    const v = p.variant ?? 0;
    out.push(obj(p.mode, 'sprite', [-0.4, -0.02, -0.2, 0.4, 0.5, 0.2], (x, y, z) => tuftD(v, t, x, y, z), (_x, y) => (v === 2 && y > 0.235 ? M.flowerP : y < 0.06 ? M.tuftDark : M.tuft)));
  }
  if (p.mode.startsWith('islet')) {
    const v = p.variant ?? 0;
    const s = [0.75, 0.5, 0.36][v];
    out.push(obj(p.mode, 'sprite', [-s * 1.3, -s * 2.6, -s * 1.3, s * 1.3, 0.6, s * 1.3], (x, y, z) => isletD(v, x, y, z), (x, y, z, _nx, ny) => {
      if (y > 0.02 && x > -0.05) return M.crystal;
      if (ny > 0.5 && y > -0.08) return M.grass;
      if (y > -0.14) return M.grassLip;
      return Math.floor(y * 4 + vnoise2(x * 2, z * 2)) & 1 ? M.rockA : M.rockU;
    }));
  }
  return out;
}

export { cluster, type RGB };

// ------------------------------------------------------------------ placements exported to the runtime

/** grass tuft spots: around the board, canal bank, terrace, island rim (never on cells/bench) */
export function floraSpots(): number[][] {
  const out: number[][] = [];
  let i = 0;
  for (let gz = -6.6; gz < 5.8; gz += 0.27) {
    for (let gx = -7.2; gx < 7.6; gx += 0.31) {
      i++;
      const x = gx + (hash2(i, 1.3) - 0.5) * 0.25, z = gz + (hash2(i, 2.7) - 0.5) * 0.22;
      const isl = islandD2(x, z);
      if (isl > -0.12) continue;
      const bd = boardD2(x, z);
      if (bd < BORDER + 0.14) continue;
      if (Math.abs(x) < 5.25 && z > 3.6) continue;
      if (z > CANAL.z0 - 0.05 && z < CANAL.z1 + 0.18) continue;
      if (Math.abs(x) < 0.95 && z > -5.4 && z < -4.1) continue; // stairs / landing
      const terrace = z < Z_WALL;
      if (terrace && z > Z_WALL - 0.12) continue;
      // keep clear of props on the terrace
      if (terrace && (Math.abs(Math.abs(x) - ARCH.px) < 0.45 || COLUMNS.some((c) => Math.hypot(x - c.x, z - c.z) < 0.45))) continue;
      if (CLUSTERS.some((c) => Math.hypot(x - c.x, z - c.z) < 0.55 * c.s + 0.3)) continue;
      if (TREES.some((t) => Math.hypot(x - t.x, z - t.z) < 0.4)) continue;
      if (SPRINGS.some((t) => Math.hypot(x - t.x, z - t.z) < 0.7)) continue;
      if (LANTERNS.some((t) => Math.hypot(x - t.x, z - t.z) < 0.35)) continue;
      // density: dense near edges (board border, rim), sparse in open lawn
      const near = Math.min(bd - BORDER, -isl, Math.abs(z - CANAL.z1));
      const p = near < 0.35 ? 0.3 : near < 0.8 ? 0.12 : 0.04;
      if (hash2(i, 9.1) > p) continue;
      const v = hash2(i, 5.5) < 0.18 ? 2 : hash2(i, 6.6) < 0.5 ? 1 : 0;
      out.push([+x.toFixed(3), terrace ? Y_TERRACE : Y_GROUND, +z.toFixed(3), v]);
    }
  }
  return out;
}

/** where the canal leaves the island on the left/right */
export function canalEnds(): number[] {
  return [CANAL_X[0], CANAL_X[1], (CANAL.z0 + CANAL.z1) / 2];
}
