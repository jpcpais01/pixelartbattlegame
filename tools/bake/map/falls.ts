/**
 * Waterfalls, painted (v3). Every fall is a looping set of frames built from
 * one model of falling water, so the side spills, the front spouts, the wall
 * spouts and the tiny islet threads all read as the same water:
 *
 *   brink  : the water rolls over a rounded lip - a bright highlight where it
 *            tips, a dark glassy tongue right after it, foam flecks
 *   body   : vertical lanes of streaks that scroll at two speeds and speed up
 *            as the water falls (the along-stream coordinate is compressed
 *            with the drop), chevron highlight bands sliding faster still,
 *            light from the upper left, a darker shadow edge, a slight wobble
 *   break  : lower down the edges erode into droplets, lanes split into
 *            separate ropes, spray flies off both sides
 *   mist   : the ropes dissolve into soft, lit mist blobs that thin out; the
 *            runtime adds drifting puffs (paintPuffs) so it melts into the sky
 *   foam   : (wall spouts) a boiling white churn where it lands in the canal
 *
 * All noise used by animated parts is periodic in the scrolling coordinate, so
 * frame N wraps seamlessly to frame 0.
 */
import { type RGB, hex, mix } from '../color';
import type { Img } from './shade';
import { hash2i } from './lib';

/** water ramp: deep shadow .. foam white */
export const FW: RGB[] = ['#1f3358', '#2a4d7d', '#3b6fa6', '#5893c6', '#8cc0e0', '#c4e8f6', '#f2fdff'].map(hex);
/** mist ramp (cool white, toward the sky haze) */
export const MIST: RGB[] = ['#a9b7d6', '#c3d0e6', '#dbe5f2', '#eef4fa', '#fbfdff'].map(hex);
const HAZE = hex('#c9b7d6');
/** frames per fall loop (played at ~15 fps) */
export const FALL_FRAMES = 16;

function blank(w: number, h: number): Img {
  return { w, h, color: new Uint8ClampedArray(w * h * 4), nrm: new Uint8ClampedArray(w * h * 4) };
}
function put(img: Img, x: number, y: number, c: RGB, emis = 0.15, nx = 0.5, ny = 0.62) {
  if (x < 0 || y < 0 || x >= img.w || y >= img.h) return;
  const i = (y * img.w + x) * 4;
  img.color[i] = c[0]; img.color[i + 1] = c[1]; img.color[i + 2] = c[2]; img.color[i + 3] = 255;
  img.nrm[i] = nx * 255; img.nrm[i + 1] = ny * 255; img.nrm[i + 2] = emis * 255; img.nrm[i + 3] = 255;
}
const has = (img: Img, x: number, y: number) => x >= 0 && y >= 0 && x < img.w && y < img.h && img.color[(y * img.w + x) * 4 + 3] > 0;
const sstep = (a: number, b: number, v: number) => {
  const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const mod = (a: number, n: number) => ((a % n) + n) % n;

/** smooth value noise on a grid of `cell` px, periodic in y with `per` (a multiple of cell) */
function pnoise(x: number, y: number, cell: number, per: number, seed: number) {
  const ny = Math.round(per / cell);
  const gx = x / cell, gy = y / cell;
  const ix = Math.floor(gx), iy = Math.floor(gy);
  let fx = gx - ix, fy = gy - iy;
  fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
  const h = (a: number, b: number) => hash2i(a * 7 + seed * 13, mod(b, ny) * 17 + seed * 5);
  const a0 = h(ix, iy), a1 = h(ix + 1, iy), b0 = h(ix, iy + 1), b1 = h(ix + 1, iy + 1);
  return (a0 + (a1 - a0) * fx) * (1 - fy) + (b0 + (b1 - b0) * fx) * fy;
}

/** one streak lane: smooth periodic 1D noise (long runs + finer flicker), contrast-stretched */
function lane(n: number, seed: number) {
  const pn = (i: number, cell: number, sd: number) => {
    const m = Math.round(n / cell);
    const g = i / cell, k = Math.floor(g);
    let f = g - k;
    f = f * f * (3 - 2 * f);
    const h0 = hash2i(mod(k, m) * 7 + sd, sd * 3 + 11), h1 = hash2i(mod(k + 1, m) * 7 + sd, sd * 3 + 11);
    return h0 + (h1 - h0) * f;
  };
  const b = new Float32Array(n);
  for (let i = 0; i < n; i++) b[i] = Math.max(0, Math.min(1, ((pn(i, 12, seed) * 0.6 + pn(i, 4, seed + 1) * 0.4) - 0.5) * 2.2 + 0.5));
  return b;
}

export interface FallOpts {
  w: number;
  h: number;
  frames: number;
  seed: number;
  /** body edges at row y (left, right; sprite px, static) or null where there is no sheet */
  edges: (y: number) => [number, number] | null;
  /** px the water at (row y, across a: 0 left .. 1 right) has travelled since the brink */
  age: (y: number, a: number) => number;
  /** which side faces the light: -1 left, +1 right */
  lit: number;
  /** scroll period of the along-stream coordinate (multiple of 48 keeps every noise periodic) */
  P: number;
  /** acceleration: the along coordinate is L*ln(1 + age/L) */
  L: number;
  /** number of streak lanes across the sheet */
  lanes: number;
  /** brink highlight length and glassy tongue length (age px) */
  brink: number;
  glass: number;
  /** rows where the sheet starts / finishes breaking into ropes and spray */
  break0: number;
  break1: number;
  /** rows where it turns to mist / is gone */
  mist0: number;
  mist1: number;
  /** extra half-width the mist spreads to at mist1 */
  mistSpread: number;
  /** sideways wobble amplitude (px) of the lower body */
  wob: number;
  /** boiling foam where it lands (row, half width) */
  foam?: { y: number; hw: number };
  /** mix toward the sky haze (distant falls) */
  haze?: number;
  /** emissive strength of the bright tones */
  glow?: number;
}

export function paintFall(o: FallOpts): Img[] {
  const out: Img[] = [];
  const F = o.frames;
  const tint = (c: RGB) => (o.haze ? mix(c, HAZE, o.haze) : c);
  const lanes = Array.from({ length: o.lanes + 2 }, (_, k) => lane(o.P, o.seed * 31 + k * 7));
  const laneOff = Array.from({ length: o.lanes + 2 }, (_, k) => Math.floor(hash2i(k * 5 + o.seed, 77) * o.P));
  // two lane speeds (1 or 2 periods per loop) so neighbouring streaks slide past each other
  const laneSpd = Array.from({ length: o.lanes + 2 }, (_, k) => (hash2i(k * 3 + o.seed, 41) > 0.55 ? 2 : 1));
  const glow = o.glow ?? 0.14;
  const S = (age: number) => o.L * Math.log(1 + Math.max(0, age) / o.L);
  for (let f = 0; f < F; f++) {
    const img = blank(o.w, o.h);
    const ph = f / F;
    for (let y = 0; y < o.h; y++) {
      const e0 = o.edges(y);
      if (!e0) continue;
      const er = sstep(o.break0, o.break1, y);
      const mi = Math.max(0, Math.min(1, (y - o.mist0) / (o.mist1 - o.mist0)));
      // slight wobble, growing with the drop, looping with the frames
      const wk = sstep(10, 60, y) * o.wob;
      const wx = wk * Math.sin(Math.PI * 2 * ph + y * 0.085) + wk * 0.4 * Math.sin(Math.PI * 4 * ph - y * 0.05);
      let xl = e0[0] + wx, xr = e0[1] + wx;
      const spread = mi * o.mistSpread;
      const xl2 = xl - spread, xr2 = xr + spread;
      const span = Math.max(1, xr - xl);
      for (let x = Math.floor(xl2) - 7; x <= Math.ceil(xr2) + 7; x++) {
        if (x < 0 || x >= o.w) continue;
        const cx = x + 0.5;
        const a = Math.max(0, Math.min(1, (cx - xl) / span));
        const age = o.age(y, a);
        const s = S(age);
        const inside = cx >= xl && cx <= xr;
        const inMist = mi > 0 && cx >= xl2 && cx <= xr2;
        const de = Math.min(cx - xl, xr - cx);
        const li = Math.max(0, Math.min(o.lanes + 1, Math.floor(a * o.lanes + 0.5)));
        const q = s - laneSpd[li] * o.P * ph;
        // ---- spray: droplets outside the sheet, falling faster than the sheet's lanes
        if (!inside && !inMist) {
          const dout = -de;
          const reach = 0.8 + er * 4.5 + mi * 3;
          if (er <= 0.02 || dout > reach) continue;
          const q2 = s * 1.15 - 2 * o.P * ph;
          const cell = Math.floor(mod(q2, o.P) / 3);
          const hd = hash2i(x * 11 + o.seed * 3, cell * 7 + (x & 3));
          if (hd > 1 - 0.16 * er * (1 - dout / (reach + 0.5))) put(img, x, y, tint(hd > 0.985 ? FW[6] : FW[5]), glow);
          continue;
        }
        // ---- mist: the sheet dissolves into lit blobs (coordinate slower than the water)
        const qm = y * 0.9 - o.P * ph;
        if (mi > 0) {
          const n1 = pnoise(x * 1.0 + o.seed * 9, qm, 8, o.P, o.seed + 3);
          const n2 = pnoise(x * 1.0 + o.seed * 9, qm, 4, o.P, o.seed + 4);
          const n = n1 * 0.75 + n2 * 0.25;
          // thinning out (and thinner still in the spread beyond the water's edge)
          const edgeK = inside ? 0 : Math.min(1, -de / Math.max(1, spread)) * 0.35;
          if (n < 0.1 + mi * 0.64 + edgeK) continue;
          if (n < 0.12 + mi * 1.3 || !inside) {
            const lit = pnoise(x - 1.5 + o.seed * 9, qm - 1.5, 8, o.P, o.seed + 3) - n1; // brighter facing up-left
            const k = lit > 0.03 ? 3 : lit < -0.03 ? 1 : 2;
            put(img, x, y, tint(MIST[k + (y < o.mist1 - 6 && n > 0.8 ? 1 : 0)]), 0.1, 0.5, 0.75);
            continue;
          }
        }
        // ---- erosion: edges crumble into droplets, lanes open into separate ropes
        if (er > 0) {
          if (de < 1 + 3 * er && pnoise(x * 3.0, q, 4, o.P, o.seed + 7) < er * 0.85) continue;
          const gapLane = hash2i(li * 13 + o.seed, 5) < 0.42;
          if (gapLane && de > 1.2 && pnoise(li * 9.0, q, 8, o.P, o.seed + 9) < er * 0.8) continue;
        }
        // ---- colour
        let v: number;
        let idx: number;
        if (age < o.brink) {
          // rounded brink: bright roll with foam flecks that boil every frame
          const fl = hash2i(x * 7 + f * 13 + o.seed, y * 3 + f * 5);
          idx = fl > 0.7 ? 6 : age < o.brink * 0.5 ? 5 : 4;
          if (de < 1 && idx > 4) idx = 4;
        } else if (age < o.glass) {
          // glassy tongue: smooth darker water, one bright sky reflection line on the lit side
          const k = (age - o.brink) / Math.max(1, o.glass - o.brink);
          const refl = o.lit < 0 ? a : 1 - a;
          idx = refl > 0.18 && refl < 0.34 ? 4 : refl < 0.12 ? 3 : 2;
          // the white water starts to break through toward the end of the tongue
          const st = lanes[li][mod(Math.floor(q + laneOff[li]), o.P)];
          if (st > 1.05 - k * 0.6) idx = 5;
          // rounded top surface catches the sky along the lit edge; the underside edge is dark
          const litEdge = o.lit < 0 ? cx - xl < 1.5 : xr - cx < 1.5;
          if (litEdge) idx = 5;
          else if (de < 1) idx = 1;
        } else {
          const st = lanes[li][mod(Math.floor(q + laneOff[li]), o.P)];
          // chevron bands: the middle leads, the edges lag; they slide faster than the lanes
          const qb = s + (a - 0.5) * (a - 0.5) * 9 - 3 * o.P * ph;
          const band = mod(qb, o.P / 2) < 2.2 ? 1 : 0;
          const side = (o.lit < 0 ? 0.5 - a : a - 0.5) * 0.55;
          // fine flicker so the white water churns between the long streaks
          const fl = pnoise(x * 2.0, q * 1.0, 3, o.P, o.seed + 21) - 0.5;
          v = 0.22 + st * 0.62 + band * 0.28 + side + fl * 0.22;
          idx = v < 0.2 ? 2 : v < 0.42 ? 3 : v < 0.66 ? 4 : v < 0.86 ? 5 : 6;
          // shadow edge (1 px) and lit edge
          const shadowEdge = o.lit < 0 ? xr - cx < 1 : cx - xl < 1;
          const litEdge = o.lit < 0 ? cx - xl < 1 : xr - cx < 1;
          if (shadowEdge) idx = Math.min(idx, 2);
          else if (litEdge) idx = Math.max(idx, 5);
          // lower down the water is mostly white
          if (er > 0 && idx < 4 && hash2i(x * 3 + o.seed, mod(Math.floor(q), o.P)) < er * 0.6) idx = 4 + (idx > 2 ? 1 : 0);
          // and paler toward the mist
          if (mi > 0 && idx < 5) idx = Math.min(5, idx + Math.round(mi * 2));
        }
        const nx = 0.5 + (a - 0.5) * 0.7;
        put(img, x, y, tint(FW[idx]), idx >= 5 ? glow : glow * 0.4, nx, 0.62);
      }
    }
    if (o.foam) foam(img, o, f, tint, glow);
    out.push(img);
  }
  return out;
}

/** boiling churn + bouncing droplets where a spout lands in the canal */
function foam(img: Img, o: FallOpts, f: number, tint: (c: RGB) => RGB, glow: number) {
  const fo = o.foam!;
  const ph = f / o.frames;
  const cx = o.w / 2;
  // churn: overlapping blobs whose size cycles out of phase (boils, never pops in place)
  for (let k = 0; k < 9; k++) {
    const p = mod(ph * 2 + k / 9, 1);
    const bx = cx + (hash2i(k * 13 + o.seed, 3) - 0.5) * fo.hw * 2;
    const by = fo.y + (hash2i(k * 7 + o.seed, 9) - 0.5) * 2 - p * 1.5;
    const r = 0.6 + Math.sin(p * Math.PI) * (1.1 + hash2i(k, 4) * 0.8);
    for (let dy = -3; dy <= 3; dy++) for (let dx = -4; dx <= 4; dx++) {
      const d = Math.hypot(dx / 1.35, dy);
      if (d > r) continue;
      const x = Math.round(bx + dx), y = Math.round(by + dy);
      if (y > o.h - 1) continue;
      put(img, x, y, tint(d < r * 0.55 || dy < 0 ? FW[6] : FW[5]), glow);
    }
  }
  // droplets thrown up and out (parabolas, looping)
  for (let k = 0; k < 6; k++) {
    const p = mod(ph + k / 6, 1);
    const dir = k & 1 ? 1 : -1;
    const vx = dir * (1.5 + hash2i(k * 5 + o.seed, 2) * 3.5);
    const vy = 4 + hash2i(k * 3 + o.seed, 8) * 3;
    const x = Math.round(cx + dir * 1.5 + vx * p * 1.6), y = Math.round(fo.y - 1 - (vy * p - 6 * p * p) * 1.3);
    if (y < fo.y - 1 || y > o.h - 1) continue;
    if (!has(img, x, y)) put(img, x, y, tint(FW[5]), glow);
  }
}

// ------------------------------------------------------------------ the presets

/** side spill off a canal mouth. dir -1 = water leaves to the left. Anchor (0,0) = lip top. */
export function sideFall(dir: -1 | 1, frames: number) {
  const W = 44, H = 262;
  const Z = 27; // canal width on screen (px): the lip is this tall
  const lip = dir < 0 ? W - 4 : 3; // lip column
  // horizontal throw: starts horizontal (sqrt), settles to near vertical (air drag)
  const arc = (d: number) => 18 * (1 - Math.exp(-Math.sqrt(Math.max(0, d)) / 5.2));
  const edgesL = (y: number): [number, number] | null => {
    const d = y - 1;
    if (d < 0) return null;
    // outer edge = the far-bank water (tipped first); inner edge = the near-bank water
    const outer = arc(d) + Math.min(7, d * 0.075);
    const inner = arc(Math.max(0, d - Z)) - Math.min(5, d * 0.065) - (d < Z ? 0 : 0);
    // a small rounded bulge where the water rolls over the brink
    const bulge = d < Z + 4 ? Math.sin(Math.min(1, d / (Z + 4)) * Math.PI) * 1.6 : 0;
    return [outer + bulge, Math.max(-0.5, inner)];
  };
  const imgs = paintFall({
    w: W, h: H, frames, seed: dir < 0 ? 5 : 6,
    edges: (y) => {
      const e = edgesL(y);
      if (!e) return null;
      // e = [outward distance of the outer edge, outward distance of the inner edge] from the lip
      return dir < 0 ? [lip + 0.5 - e[0] - 1, lip + 0.5 - e[1] + 1] : [lip + 0.5 + e[1] - 1, lip + 0.5 + e[0] + 1];
    },
    age: (y, a) => {
      const d = y - 1;
      const across = dir < 0 ? a : 1 - a; // 0 outer .. 1 inner
      return Math.max(0, d - across * Math.min(Z, d));
    },
    lit: -1,
    P: 48, L: 60, lanes: 12, brink: 3, glass: 13,
    break0: 95, break1: 175, mist0: 150, mist1: 258, mistSpread: 9, wob: 0.9,
  });
  return { imgs, ox: -lip, oy: -1, w: W, h: H };
}

/** front spout: a round jet pouring toward the viewer off the cliff. Anchor = pipe mouth centre. */
export function frontFall(frames: number) {
  const W = 30, H = 196;
  const cx = 15;
  const imgs = paintFall({
    w: W, h: H, frames, seed: 7,
    edges: (y) => {
      // round jet: a domed top (seen from above), then widening as it falls
      const hw = y < 4 ? 3.6 * Math.sqrt(Math.max(0, 1 - ((4 - y) / 4.5) ** 2)) + 0.4 : 3.6 + Math.min(4.2, (y - 4) * 0.045) + Math.min(1.5, Math.max(0, y - 90) * 0.02);
      return [cx - hw, cx + hw];
    },
    age: (y) => y,
    lit: -1,
    P: 48, L: 55, lanes: 9, brink: 3, glass: 10,
    break0: 70, break1: 150, mist0: 120, mist1: 194, mistSpread: 7, wob: 0.7,
  });
  return { imgs, ox: -cx, oy: -2, w: W, h: H };
}

/** wall spout pouring into the canal (short arc + boiling foam). Anchor = spout mouth. */
export function cascade(frames: number, h: number) {
  const W = 20, cx = 10;
  const imgs = paintFall({
    w: W, h, frames, seed: 3,
    edges: (y) => {
      const hw = y < 3 ? 2.6 * Math.sqrt(Math.max(0, 1 - ((3 - y) / 3.4) ** 2)) + 0.4 : 2.6 + Math.min(1.6, (y - 3) * 0.12);
      return y > h - 3 ? null : [cx - hw, cx + hw];
    },
    age: (y) => y,
    lit: -1,
    P: 48, L: 30, lanes: 6, brink: 2, glass: 5,
    break0: h - 8, break1: h - 2, mist0: 999, mist1: 1000, mistSpread: 0, wob: 0.3,
    foam: { y: h - 4, hw: 4.5 },
    glow: 0.2,
  });
  return { imgs, ox: -cx, oy: 0, w: W, h };
}

/** thin thread off a distant islet (hazed, dissolves into spray) */
export function isletFall(frames: number) {
  const W = 12, H = 64, cx = 6;
  const imgs = paintFall({
    w: W, h: H, frames, seed: 9,
    edges: (y) => {
      const hw = 0.9 + Math.min(0.9, y * 0.02);
      return [cx - hw, cx + hw];
    },
    age: (y) => y,
    lit: -1,
    P: 48, L: 30, lanes: 2, brink: 1, glass: 2,
    break0: 18, break1: 54, mist0: 40, mist1: 63, mistSpread: 2, wob: 0.3,
    haze: 0.45, glow: 0.1,
  });
  return { imgs, ox: -cx, oy: 0, w: W, h: H };
}

/** mist cloudlets (4 sizes): lumpy unions of 2-4 soft bumps, lit from the upper left, low contrast */
export function paintPuffs(): Img[] {
  const sizes: [number, number][] = [[7, 5], [11, 7], [15, 9], [20, 12]];
  return sizes.map(([w, h], si) => {
    const img = blank(w + 2, h + 2);
    const n = 2 + Math.min(2, si);
    const bumps: number[][] = [];
    for (let k = 0; k < n; k++) {
      const u = (k + 0.5) / n;
      const r = (h / 2) * (0.62 + 0.38 * Math.sin(u * Math.PI)) * (0.9 + hash2i(k * 5 + si, 3) * 0.2);
      bumps.push([1 + u * w, 1 + h - r * 1.05 + (hash2i(k + si * 7, 9) - 0.5) * 1.5, r]);
    }
    for (let y = 0; y < h + 2; y++) for (let x = 0; x < w + 2; x++) {
      let best = -1, top = 1e9, lx = 0, ly = 0;
      for (let b = 0; b < bumps.length; b++) {
        const [cx, cy, r] = bumps[b];
        const dx = x + 0.5 - cx, dy = y + 0.5 - cy;
        if (dx * dx + dy * dy < r * r && cy - r < top) { top = cy - r; best = b; lx = dx / r; ly = dy / r; }
      }
      if (best < 0) continue;
      const nz = Math.sqrt(Math.max(0, 1 - lx * lx - ly * ly));
      const light = -lx * 0.42 - ly * 0.6 + nz * 0.6;
      const k = light > 0.75 ? 3 : light > 0.3 ? 2 : 1;
      put(img, x, y, MIST[k], 0.04, 0.5 + lx * 0.3, 0.62 - ly * 0.3);
    }
    return img;
  });
}
