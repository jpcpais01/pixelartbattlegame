/**
 * Oblique raymarcher for the map. It uses the game's own projection
 * (screen x = x*PPU, screen y = z*PPU*GROUND - y*PPU*HEIGHT), so every baked
 * pixel lands exactly where the engine projects the same world point:
 * tile centres line up with hexX/hexZ and props stand where units would.
 *
 * Output is a small G-buffer (object, material, depth, position, normal,
 * light terms); shade.ts turns it into toon-banded pixel art.
 */
export const PPU = 30;
export const GROUND = 0.766;
export const HEIGHT = 0.82;

// ray direction: constant screen position while moving down & away from the viewer
const DN = Math.hypot(GROUND, HEIGHT);
export const DY = -GROUND / DN;
export const DZ = -HEIGHT / DN;
const YTOP = 14;

/** view-space basis used to pack normals (screen right, screen up, toward camera) */
export const UPY = -DZ, UPZ = DY; // up = (0, -DZ, DY) normalised (DZ,DY are unit)
export const BKY = -DY, BKZ = -DZ;

export interface Obj {
  name: string;
  layer: string;
  /** x0,y0,z0,x1,y1,z1 (must contain the surface) */
  box: number[];
  d: (x: number, y: number, z: number) => number;
  mat: (x: number, y: number, z: number, nx: number, ny: number, nz: number) => number;
  /** casts shadows (default true) */
  cast?: boolean;
  /** contributes to AO of others (default true) */
  occ?: boolean;
}

export interface View {
  w: number;
  h: number;
  /** pixel of the world origin */
  ax: number;
  ay: number;
}

export interface LightCfg {
  dir: [number, number, number];
  ambient: number;
  shadowMax: number;
}

export const LIGHT: LightCfg = { dir: norm3([-0.55, 0.85, 0.45]), ambient: 0.26, shadowMax: 9 };

export function norm3(v: [number, number, number]): [number, number, number] {
  const l = Math.hypot(v[0], v[1], v[2]);
  return [v[0] / l, v[1] / l, v[2] / l];
}

export interface GBuf {
  w: number;
  h: number;
  y0: number;
  rows: number;
  obj: Int16Array;
  mat: Int16Array;
  t: Float32Array;
  px: Float32Array; py: Float32Array; pz: Float32Array;
  nx: Float32Array; ny: Float32Array; nz: Float32Array;
  ndl: Float32Array; sh: Float32Array; ao: Float32Array;
}

export function allocG(w: number, h: number, y0 = 0, rows = h): GBuf {
  const N = w * rows;
  return {
    w, h, y0, rows,
    obj: new Int16Array(N).fill(-1), mat: new Int16Array(N).fill(-1), t: new Float32Array(N).fill(1e9),
    px: new Float32Array(N), py: new Float32Array(N), pz: new Float32Array(N),
    nx: new Float32Array(N), ny: new Float32Array(N), nz: new Float32Array(N),
    ndl: new Float32Array(N), sh: new Float32Array(N), ao: new Float32Array(N),
  };
}

function boxDist(b: number[], x: number, y: number, z: number) {
  const dx = Math.max(b[0] - x, 0, x - b[3]);
  const dy = Math.max(b[1] - y, 0, y - b[4]);
  const dz = Math.max(b[2] - z, 0, z - b[5]);
  return Math.sqrt(dx * dx + dy * dy + dz * dz);
}

/** ray/AABB slab test; returns [t0,t1] or null */
function slab(b: number[], ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, pad: number): [number, number] | null {
  let t0 = -1e9, t1 = 1e9;
  const o = [ox, oy, oz], d = [dx, dy, dz];
  for (let k = 0; k < 3; k++) {
    const lo = b[k] - pad, hi = b[k + 3] + pad;
    if (Math.abs(d[k]) < 1e-9) {
      if (o[k] < lo || o[k] > hi) return null;
    } else {
      let a = (lo - o[k]) / d[k], c = (hi - o[k]) / d[k];
      if (a > c) { const s = a; a = c; c = s; }
      if (a > t0) t0 = a;
      if (c < t1) t1 = c;
      if (t0 > t1) return null;
    }
  }
  if (t1 < 0) return null;
  return [t0, t1];
}

/** min distance over a candidate list; sets HIT to the closest object index */
let HIT = -1;
function distC(objs: Obj[], cand: number[], x: number, y: number, z: number, limit = 1e9) {
  let best = limit;
  HIT = -1;
  for (let i = 0; i < cand.length; i++) {
    const o = objs[cand[i]];
    if (boxDist(o.box, x, y, z) >= best) continue;
    const d = o.d(x, y, z);
    if (d < best) { best = d; HIT = cand[i]; }
  }
  return best;
}

export interface RenderOpts {
  /** objects visible to primary rays */
  primary: (o: Obj) => boolean;
  /** objects that cast shadows / occlude (default: all with cast !== false) */
  light?: LightCfg;
  noShadow?: boolean;
  /** custom ray per pixel (e.g. water reflections): [ox,oy,oz,dx,dy,dz,tmax] or null to skip */
  ray?: (px: number, py: number) => number[] | null;
}

/** Render rows [y0, y0+rows) of a view. */
export function renderRows(objs: Obj[], view: View, y0: number, rows: number, ro: RenderOpts): GBuf {
  const { w, h, ax, ay } = view;
  const G = allocG(w, h, y0, rows);
  const L = ro.light ?? LIGHT;
  const prim: number[] = [];
  const casters: number[] = [];
  const occl: number[] = [];
  objs.forEach((o, i) => {
    if (ro.primary(o)) prim.push(i);
    if (o.cast !== false) casters.push(i);
    if (o.occ !== false) occl.push(i);
  });
  const cand: number[] = [];
  const scand: number[] = [];
  for (let py = y0; py < y0 + rows; py++) {
    const Q = (py + 0.5 - ay) / PPU;
    for (let pxi = 0; pxi < w; pxi++) {
      let X = (pxi + 0.5 - ax) / PPU;
      let oy = YTOP, oz = (Q + HEIGHT * YTOP) / GROUND;
      let rdx = 0, rdy = DY, rdz = DZ, rmax = 1e9;
      if (ro.ray) {
        const rr = ro.ray(pxi, py);
        if (!rr) continue;
        [X, oy, oz, rdx, rdy, rdz] = rr;
        rmax = rr[6] ?? 1e9;
      }
      cand.length = 0;
      let tmin = 1e9, tmax = -1e9;
      for (const i of prim) {
        const b = objs[i].box;
        if (rdx === 0 && (X < b[0] - 0.05 || X > b[3] + 0.05)) continue;
        const s = slab(b, X, oy, oz, rdx, rdy, rdz, 0.05);
        if (!s) continue;
        cand.push(i);
        if (s[0] < tmin) tmin = s[0];
        if (s[1] > tmax) tmax = s[1];
      }
      if (!cand.length) continue;
      tmax = Math.min(tmax, rmax);
      let t = Math.max(0, tmin);
      let found = false;
      let x = X, y = 0, z = 0;
      for (let s = 0; s < 400 && t <= tmax; s++) {
        x = X + rdx * t;
        y = oy + rdy * t;
        z = oz + rdz * t;
        const d = distC(objs, cand, x, y, z);
        if (d < 0.004) { found = true; break; }
        t += Math.max(d * 0.85, 0.004);
      }
      if (!found || HIT < 0) continue;
      const oi = HIT;
      const o = objs[oi];
      const idx = (py - y0) * w + pxi;
      // normal from the hit object only (crisp object boundaries)
      const e = 0.008;
      let nx = o.d(x + e, y, z) - o.d(x - e, y, z);
      let ny = o.d(x, y + e, z) - o.d(x, y - e, z);
      let nz = o.d(x, y, z + e) - o.d(x, y, z - e);
      const nl = Math.hypot(nx, ny, nz) || 1;
      nx /= nl; ny /= nl; nz /= nl;
      G.obj[idx] = oi;
      G.mat[idx] = o.mat(x, y, z, nx, ny, nz);
      G.t[idx] = t;
      G.px[idx] = x; G.py[idx] = y; G.pz[idx] = z;
      G.nx[idx] = nx; G.ny[idx] = ny; G.nz[idx] = nz;
      // AO
      let occ = 0, wgt = 1;
      for (let k = 1; k <= 4; k++) {
        const hh = 0.05 * k;
        const dd = Math.min(hh, distC(objs, occl, x + nx * hh, y + ny * hh, z + nz * hh, hh + 0.01));
        occ += (hh - dd) * wgt;
        wgt *= 0.6;
      }
      G.ao[idx] = Math.max(0, Math.min(1, 1 - occ * 2.2));
      const ndl = nx * L.dir[0] + ny * L.dir[1] + nz * L.dir[2];
      G.ndl[idx] = ndl;
      // shadow
      let sh = 1;
      if (!ro.noShadow && ndl > 0) {
        const sx = x + nx * 0.03, sy = y + ny * 0.03, sz = z + nz * 0.03;
        scand.length = 0;
        let smax = 0;
        for (const i of casters) {
          const r = slab(objs[i].box, sx, sy, sz, L.dir[0], L.dir[1], L.dir[2], 0.02);
          if (r && r[0] < L.shadowMax) { scand.push(i); if (r[1] > smax) smax = r[1]; }
        }
        if (scand.length) {
          let st = 0.02;
          const lim = Math.min(L.shadowMax, smax);
          for (let s = 0; s < 80 && st < lim; s++) {
            const dd = distC(objs, scand, sx + L.dir[0] * st, sy + L.dir[1] * st, sz + L.dir[2] * st);
            if (dd < 0.002) { sh = 0; break; }
            sh = Math.min(sh, (9 * dd) / st);
            st += Math.max(dd * 0.9, 0.012);
          }
          sh = Math.max(0, Math.min(1, sh));
        }
      }
      G.sh[idx] = sh;
    }
  }
  return G;
}

/** Copy a row slice into a full buffer. */
export function mergeG(dst: GBuf, src: GBuf) {
  const off = src.y0 * dst.w;
  const keys = ['obj', 'mat', 't', 'px', 'py', 'pz', 'nx', 'ny', 'nz', 'ndl', 'sh', 'ao'] as const;
  for (const k of keys) (dst[k] as Float32Array).set(src[k] as Float32Array, off);
}
