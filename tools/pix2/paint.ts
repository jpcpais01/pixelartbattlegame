/**
 * A 2D pixel painter for frame-by-frame heroes.
 *
 * Nothing here is 3D. Every part of a frame is a shape drawn straight onto the
 * final pixel grid (polygons, splines, tapered strokes, ellipses, hand-pixelled
 * stamps and single pixels), stacked in painter's order. The painter then does
 * what a pixel artist does by hand:
 *  - cel shading per part from its own silhouette (light from the upper left),
 *    or across the width of a stroke for limbs, with hue-shifted 6-tone ramps
 *  - patterns pinned to a part (chainmail, scales, weave) so texture moves with it
 *  - a dark line where a nearer part overlaps a farther one, and a step of
 *    contact shadow under overhangs
 *  - a coloured selective outline (lighter on the lit side)
 *  - orphan-pixel cleanup so clusters stay deliberate
 * A normal + emissive map comes out of the same pass for the game's lights.
 */
import { type RGB, mixRGB } from './color';

export interface P2 { x: number; y: number }
export const p2 = (x: number, y: number): P2 => ({ x, y });
export const lerp2 = (a: P2, b: P2, t: number): P2 => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
export const add2 = (a: P2, b: P2): P2 => ({ x: a.x + b.x, y: a.y + b.y });
export const sub2 = (a: P2, b: P2): P2 => ({ x: a.x - b.x, y: a.y - b.y });
export const mul2 = (a: P2, k: number): P2 => ({ x: a.x * k, y: a.y * k });
export const len2 = (a: P2) => Math.hypot(a.x, a.y);
export const norm2 = (a: P2): P2 => { const l = Math.hypot(a.x, a.y) || 1; return { x: a.x / l, y: a.y / l }; };
export const perp2 = (a: P2): P2 => ({ x: -a.y, y: a.x });
export const dist2 = (a: P2, b: P2) => Math.hypot(a.x - b.x, a.y - b.y);

export type Form = 'round' | 'cyl' | 'flat' | 'metal' | 'glow' | 'none';

export interface Mat {
  /** 6 tones darkest -> brightest (0 line, 1 deep, 2 shadow, 3 base, 4 light, 5 highlight) */
  ramp: RGB[];
  /** outline colour */
  ink?: RGB;
  /** default shading form */
  form?: Form;
  /** 0..1 glow (bloom, ignores lights) */
  emis?: number;
}

export interface LayerOpts {
  form?: Form;
  /** draw no exterior outline around this layer */
  noInk?: boolean;
  /** this layer draws no contour line onto farther layers */
  noLine?: boolean;
  /** casts no contact shadow onto farther layers */
  noCast?: boolean;
  /** a part of the same material still separates from farther parts by a line (armour plates) */
  sep?: boolean;
  /** clip drawing to another layer's mask (details painted on a part) */
  clip?: Layer;
  /** shading strength (0 flat mid tone .. 1) */
  shade?: number;
  /** +tones (glow pulses, rim-lit parts) */
  lift?: number;
  /** the mid tone for 'flat' */
  base?: number;
  emis?: number;
  /** local frame for patterns: origin + x/y axes in px */
  frame?: { o: P2; u: P2; v: P2 };
  /** tone delta from local coords (patterns pinned to the part) */
  pattern?: (lx: number, ly: number) => number;
  /** highlight glints allowed (default true for metal/round) */
  glint?: boolean;
  /** treat as a lit rim: brighten the outline side facing the light */
  light?: P2;
}

export interface Layer extends LayerOpts {
  name: string;
  mat: Mat;
  z: number;
  mask: Uint8Array;
  /** fixed tones (-1 auto) */
  fixed: Int8Array;
  /** fixed colours (stamps): index into rgbs, -1 none */
  rgbI: Int16Array;
  rgbs: RGB[];
  /** stroke cross coordinate (-1..1) and stroke normal for cylindrical shading; NaN = none */
  cs: Float32Array;
  cnx: Float32Array;
  cny: Float32Array;
  x0: number; y0: number; x1: number; y1: number;
  order: number;
  key: string;
}

/** screen light: from the upper left, a little toward the viewer */
const LX = -0.55, LY = -0.62, LZ = 0.56;

export class Painter {
  layers: Layer[] = [];
  /** global size factor applied to stroke widths and ellipse radii (positions are scaled by the view) */
  k = 1;
  private n = 0;
  /** per-frame depth overrides by layer key (name#occurrence), set by the layering stabiliser (zfix.ts) */
  zo?: Map<string, number>;
  private seen = new Map<string, number>();
  constructor(public W: number, public H: number) {}

  /** stable key of a layer within one frame: its name and how many layers of that name came before */
  keyOf(name: string) { const k = this.seen.get(name) ?? 0; this.seen.set(name, k + 1); return k ? `${name}#${k}` : name; }

  layer(name: string, mat: Mat, z: number, o: LayerOpts = {}): Layer {
    const N = this.W * this.H;
    const key = this.keyOf(name);
    const oz = this.zo?.get(key);
    if (oz !== undefined) z = oz;
    const L: Layer = {
      name, mat, z, form: o.form ?? mat.form ?? 'round', ...o,
      mask: new Uint8Array(N), fixed: new Int8Array(N).fill(-1), rgbI: new Int16Array(N).fill(-1), rgbs: [],
      cs: new Float32Array(N).fill(NaN), cnx: new Float32Array(N), cny: new Float32Array(N),
      x0: 1e9, y0: 1e9, x1: -1, y1: -1, order: this.n++, key,
    };
    if (L.form === undefined) L.form = 'round';
    this.layers.push(L);
    return L;
  }

  private put(L: Layer, x: number, y: number) {
    if (x < 0 || y < 0 || x >= this.W || y >= this.H) return false;
    const i = y * this.W + x;
    if (L.clip && !L.clip.mask[i]) return false;
    L.mask[i] = 1;
    if (x < L.x0) L.x0 = x; if (y < L.y0) L.y0 = y; if (x > L.x1) L.x1 = x; if (y > L.y1) L.y1 = y;
    return true;
  }
  has(L: Layer, x: number, y: number) {
    return x >= 0 && y >= 0 && x < this.W && y < this.H && L.mask[y * this.W + x] === 1;
  }

  // ------------------------------------------------------------ shapes
  /** filled polygon, pixel-centre rule */
  poly(L: Layer, pts: P2[], erase = false) {
    if (pts.length < 3) return L;
    const miny = Math.floor(Math.min(...pts.map((p) => p.y))), maxy = Math.ceil(Math.max(...pts.map((p) => p.y)));
    for (let y = miny; y <= maxy; y++) {
      const py = y + 0.5;
      const xs: number[] = [];
      for (let i = 0; i < pts.length; i++) {
        const a = pts[i], b = pts[(i + 1) % pts.length];
        if ((a.y <= py && b.y > py) || (b.y <= py && a.y > py)) xs.push(a.x + ((py - a.y) / (b.y - a.y)) * (b.x - a.x));
      }
      xs.sort((p, q) => p - q);
      for (let k = 0; k + 1 < xs.length; k += 2)
        for (let x = Math.ceil(xs[k] - 0.5); x <= Math.floor(xs[k + 1] - 0.5); x++) {
          if (erase) { if (x >= 0 && y >= 0 && x < this.W && y < this.H) L.mask[y * this.W + x] = 0; }
          else this.put(L, x, y);
        }
    }
    return L;
  }
  /** closed Catmull-Rom spline through control points (smooth organic contours) */
  blob(L: Layer, ctrl: P2[], erase = false, seg = 6) {
    return this.poly(L, smoothClosed(ctrl, seg), erase);
  }
  ellipse(L: Layer, c: P2, rx: number, ry: number, rot = 0, erase = false) {
    rx *= this.k; ry *= this.k;
    const cs = Math.cos(rot), sn = Math.sin(rot);
    const R = Math.max(rx, ry) + 1;
    for (let y = Math.floor(c.y - R); y <= Math.ceil(c.y + R); y++) for (let x = Math.floor(c.x - R); x <= Math.ceil(c.x + R); x++) {
      const dx = x + 0.5 - c.x, dy = y + 0.5 - c.y;
      const u = (dx * cs + dy * sn) / Math.max(0.3, rx), v = (-dx * sn + dy * cs) / Math.max(0.3, ry);
      if (u * u + v * v > 1) continue;
      if (erase) { if (x >= 0 && y >= 0 && x < this.W && y < this.H) L.mask[y * this.W + x] = 0; }
      else this.put(L, x, y);
    }
    return L;
  }
  /**
   * tapered stroke along a path (limbs, tails, hair locks, cloth tails). `w` is the full width in px:
   * a number, an array sampled evenly along the path, or a function of t (0..1 along the length).
   * Strokes store a cross coordinate so the painter can shade them as round forms.
   */
  stroke(L: Layer, path: P2[], w: number | number[] | ((t: number) => number), o: { cap?: boolean; smooth?: boolean; erase?: boolean } = {}) {
    const P = o.smooth === false || path.length < 3 ? path : smoothOpen(path, 5);
    if (P.length < 2) { if (P.length === 1) this.ellipse(L, P[0], (typeof w === 'number' ? w : 2) / 2, (typeof w === 'number' ? w : 2) / 2); return L; }
    const cum = [0];
    for (let i = 1; i < P.length; i++) cum.push(cum[i - 1] + dist2(P[i], P[i - 1]));
    const total = cum[cum.length - 1] || 1e-6;
    const wf0 = typeof w === 'number' ? () => w : Array.isArray(w) ? (t: number) => sampleArr(w, t) : w;
    const wf = (t: number) => wf0(t) * this.k;
    let maxW = 0;
    for (let i = 0; i <= 20; i++) maxW = Math.max(maxW, wf(i / 20));
    const minx = Math.floor(Math.min(...P.map((p) => p.x)) - maxW), maxx = Math.ceil(Math.max(...P.map((p) => p.x)) + maxW);
    const miny = Math.floor(Math.min(...P.map((p) => p.y)) - maxW), maxy = Math.ceil(Math.max(...P.map((p) => p.y)) + maxW);
    const cap = o.cap ?? true;
    for (let y = miny; y <= maxy; y++) for (let x = minx; x <= maxx; x++) {
      const px = x + 0.5, py = y + 0.5;
      let best = 1e9, bt = 0, bs = 0, bnx = 0, bny = 0, end = false;
      for (let i = 0; i < P.length - 1; i++) {
        const a = P[i], b = P[i + 1];
        const dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy || 1e-9;
        let t = ((px - a.x) * dx + (py - a.y) * dy) / l2;
        const outside = t < 0 || t > 1;
        t = Math.max(0, Math.min(1, t));
        const cx = a.x + dx * t, cy = a.y + dy * t;
        const d = Math.hypot(px - cx, py - cy);
        if (d < best) {
          best = d;
          const l = Math.sqrt(l2);
          bt = (cum[i] + t * l) / total;
          // signed cross distance (normal = left of travel)
          const nx = -dy / l, ny = dx / l;
          bs = (px - cx) * nx + (py - cy) * ny;
          bnx = nx; bny = ny;
          end = outside && ((i === 0 && t === 0) || (i === P.length - 2 && t === 1));
        }
      }
      const hw = wf(bt) / 2;
      if (hw < 0.3) continue;
      if (best > hw) continue;
      if (end && !cap) continue;
      if (o.erase) { if (x >= 0 && y >= 0 && x < this.W && y < this.H) L.mask[y * this.W + x] = 0; continue; }
      if (!this.put(L, x, y)) continue;
      const i = y * this.W + x;
      L.cs[i] = Math.max(-1, Math.min(1, bs / Math.max(0.5, hw)));
      L.cnx[i] = bnx; L.cny[i] = bny;
    }
    return L;
  }
  /** 1px pixel line (Bresenham), optionally a fixed tone on an existing layer */
  line(L: Layer, a: P2, b: P2, tone?: number, onlyInside = false) {
    let x0 = Math.floor(a.x), y0 = Math.floor(a.y);
    const x1 = Math.floor(b.x), y1 = Math.floor(b.y);
    const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
    let err = dx + dy;
    for (let k = 0; k < 400; k++) {
      this.dot(L, x0, y0, tone, onlyInside);
      if (x0 === x1 && y0 === y1) break;
      const e2 = 2 * err;
      if (e2 >= dy) { err += dy; x0 += sx; }
      if (e2 <= dx) { err += dx; y0 += sy; }
    }
    return L;
  }
  /** polyline of 1px lines */
  lines(L: Layer, pts: P2[], tone?: number, onlyInside = false) {
    for (let i = 0; i < pts.length - 1; i++) this.line(L, pts[i], pts[i + 1], tone, onlyInside);
    return L;
  }
  /** a single pixel (with fixed tone) */
  dot(L: Layer, x: number, y: number, tone?: number, onlyInside = false) {
    x = Math.floor(x); y = Math.floor(y);
    if (x < 0 || y < 0 || x >= this.W || y >= this.H) return;
    const i = y * this.W + x;
    if (onlyInside && !L.mask[i]) return;
    if (!this.put(L, x, y)) return;
    if (tone !== undefined) L.fixed[i] = tone;
  }
  /** paint fixed tone over every pixel of L inside polygon (shading shapes, folds) */
  toneIn(L: Layer, pts: P2[], tone: number | ((t: number) => number)) {
    const tmp = new Uint8Array(this.W * this.H);
    const save = L.mask; L.mask = tmp;
    const sx0 = L.x0, sy0 = L.y0, sx1 = L.x1, sy1 = L.y1, clip = L.clip;
    L.clip = undefined;
    this.poly(L, pts);
    L.mask = save; L.x0 = sx0; L.y0 = sy0; L.x1 = sx1; L.y1 = sy1; L.clip = clip;
    for (let i = 0; i < tmp.length; i++) if (tmp[i] && L.mask[i]) L.fixed[i] = typeof tone === 'number' ? tone : tone(L.fixed[i]);
  }
  /**
   * hand-pixelled stamp: rows of characters; `key` maps a char to a tone of `L`'s ramp (number)
   * or to an explicit colour (RGB). `at` is where the stamp's anchor (ax, ay within the art) lands.
   */
  stamp(L: Layer, art: string[], key: Record<string, number | RGB>, at: P2, o: { ax?: number; ay?: number; flip?: boolean } = {}) {
    const h = art.length, w = Math.max(...art.map((r) => r.length));
    const ax = o.ax ?? Math.floor(w / 2), ay = o.ay ?? Math.floor(h / 2);
    const ox = Math.round(at.x - 0.5) - (o.flip ? w - 1 - ax : ax), oy = Math.round(at.y - 0.5) - ay;
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const ch = art[j][o.flip ? w - 1 - i : i];
      if (!ch || ch === ' ' || ch === '.' || !(ch in key)) continue;
      const x = ox + i, y = oy + j;
      if (!this.put(L, x, y)) continue;
      const v = key[ch];
      const idx = y * this.W + x;
      if (typeof v === 'number') L.fixed[idx] = v;
      else { L.rgbI[idx] = L.rgbs.length; L.rgbs.push(v); }
    }
    return L;
  }

  // ------------------------------------------------------------ render
  render(): { color: Uint8ClampedArray; nrm: Uint8ClampedArray } {
    const { W, H } = this;
    const N = W * H;
    const Ls = this.layers.filter((L) => L.x1 >= 0);
    const tonesOf = new Map<Layer, Int8Array>();
    const nx = new Float32Array(N), ny = new Float32Array(N);
    // 1. shade each layer from its own silhouette
    for (const L of Ls) {
      const T = new Int8Array(N).fill(-1);
      tonesOf.set(L, T);
      const at = (x: number, y: number) => x >= L.x0 && x <= L.x1 && y >= L.y0 && y <= L.y1 && L.mask[y * W + x] === 1;
      const run = (x: number, y: number, dx: number, dy: number) => { let k = 0; while (k < 40 && at(x + dx * (k + 1), y + dy * (k + 1))) k++; return k + 1; };
      const big = Math.min(L.x1 - L.x0 + 1, L.y1 - L.y0 + 1);
      const fr = L.frame;
      for (let y = L.y0; y <= L.y1; y++) for (let x = L.x0; x <= L.x1; x++) {
        const i = y * W + x;
        if (!L.mask[i]) continue;
        const dTL = run(x, y, -1, -1), dBR = run(x, y, 1, 1);
        const dL = run(x, y, -1, 0), dR = run(x, y, 1, 0), dU = run(x, y, 0, -1), dD = run(x, y, 0, 1);
        let gx = (dL - dR) / (dL + dR), gy = (dU - dD) / (dU + dD);
        // stroke: the cross coordinate gives a true round section
        const c = L.cs[i];
        let diff: number;
        if (!Number.isNaN(c)) {
          const sx = L.cnx[i] * c, sy = L.cny[i] * c, sz = Math.sqrt(Math.max(0, 1 - c * c));
          diff = sx * LX + sy * LY + sz * LZ;
          gx = sx; gy = sy;
        } else {
          // silhouette field: a pixel is lit when the edge toward the light is near and the far edge is far
          const vDiag = (dBR - dTL) / (dBR + dTL), vVert = (dD - dU) / (dD + dU), vHor = (dR - dL) / (dR + dL);
          diff = 0.5 * (0.55 * vDiag + 0.3 * vVert + 0.15 * vHor) + 0.42;
          diff = 0.42 + (diff - 0.42) * 1.7;
        }
        nx[i] = gx * 0.85; ny[i] = -gy * 0.85;
        if (L.fixed[i] >= 0) { T[i] = L.fixed[i]; continue; }
        const k = L.shade ?? 1;
        const s = 0.42 + (diff - 0.42) * k;
        let t: number;
        switch (L.form) {
          case 'flat':
          case 'none':
            t = L.base ?? 3;
            if (L.form === 'flat' && big >= 4 && (dR === 1 || dD === 1) && dTL > 1) t = (L.base ?? 3) - 1;
            break;
          case 'glow':
            t = Math.min(5, 3 + Math.min(dL, dR, dU, dD) - 1);
            break;
          case 'metal':
            t = s < 0.12 ? 1 : s < 0.38 ? 2 : s < 0.66 ? 3 : s < 0.86 ? 4 : 5;
            if (big < 4 && t === 5) t = 4;
            if (L.glint === false && t === 5) t = 4;
            break;
          case 'cyl':
          case 'round':
          default:
            t = s < 0.05 ? 1 : s < 0.34 ? 2 : s < 0.72 ? 3 : 4;
            if (big >= 6 && s > 0.9 && L.glint !== false) t = 5;
            if (big < 3 && t === 1) t = 2;
            // reflected light: the far rim of a big form lifts one step out of the core shadow
            if (big >= 7 && t === 1 && (dBR === 1 || dR === 1)) t = 2;
        }
        if (L.pattern && fr) {
          const px = x + 0.5 - fr.o.x, py = y + 0.5 - fr.o.y;
          const du = fr.u.x * fr.u.x + fr.u.y * fr.u.y || 1, dv = fr.v.x * fr.v.x + fr.v.y * fr.v.y || 1;
          const lx = (px * fr.u.x + py * fr.u.y) / du, ly = (px * fr.v.x + py * fr.v.y) / dv;
          t += L.pattern(lx, ly);
        }
        if (L.lift) t += L.lift;
        T[i] = Math.max(0, Math.min(5, t));
      }
    }
    // 2. composite (painter's order by z, then draw order)
    const sorted = Ls.slice().sort((a, b) => a.z - b.z || a.order - b.order);
    const own = new Int16Array(N).fill(-1);
    const idx = new Map<Layer, number>();
    Ls.forEach((L, i) => idx.set(L, i));
    for (const L of sorted) {
      const li = idx.get(L)!;
      for (let y = L.y0; y <= L.y1; y++) for (let x = L.x0; x <= L.x1; x++) {
        const i = y * W + x;
        if (L.mask[i]) own[i] = li;
      }
    }
    const tone = new Int8Array(N).fill(-1);
    for (let i = 0; i < N; i++) if (own[i] >= 0) tone[i] = tonesOf.get(Ls[own[i]])![i];
    const front = (A: Layer, B: Layer) => B.z > A.z || (B.z === A.z && B.order > A.order);
    // 3. contour lines where a nearer part overlaps, contact shadow below/right of overhangs
    const out = tone.slice();
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x;
      if (own[i] < 0) continue;
      const A = Ls[own[i]];
      if (A.rgbI[i] >= 0 || A.form === 'glow') continue;
      let line = false;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const xx = x + dx, yy = y + dy;
        if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue;
        const j = yy * W + xx;
        if (own[j] < 0 || own[j] === own[i]) continue;
        const B = Ls[own[j]];
        if (B.noLine || !front(A, B)) continue;
        if (B.mat === A.mat && !B.sep) continue;
        line = true; break;
      }
      if (line) { out[i] = 0; continue; }
      if (A.fixed[i] >= 0) continue;
      // overhang: a nearer part up or up-left within 2px casts a step of shadow
      for (const [dx, dy] of [[0, -1], [-1, -1], [0, -2], [-1, -2], [-2, -1]]) {
        const xx = x + dx, yy = y + dy;
        if (xx < 0 || yy < 0) continue;
        const j = yy * W + xx;
        if (own[j] < 0 || own[j] === own[i]) continue;
        const B = Ls[own[j]];
        if (B.noCast || !front(A, B) || (B.mat === A.mat && !B.sep)) continue;
        out[i] = Math.max(1, Math.min(out[i], 2));
        break;
      }
    }
    // 4. orphan cleanup: a lone pixel whose tone no neighbour of its part shares
    const clean = out.slice();
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
      const i = y * W + x;
      if (own[i] < 0 || out[i] === 0) continue;
      const L = Ls[own[i]];
      if (L.fixed[i] >= 0 || L.rgbI[i] >= 0 || L.pattern) continue;
      const nb = [i - 1, i + 1, i - W, i + W].filter((j) => own[j] === own[i]);
      if (nb.length < 3) continue;
      if (nb.some((j) => out[j] === out[i])) continue;
      const cnt = new Map<number, number>();
      for (const j of nb) if (out[j] > 0) cnt.set(out[j], (cnt.get(out[j]) ?? 0) + 1);
      let best = out[i], bc = 0;
      for (const [t, c] of cnt) if (c > bc) { bc = c; best = t; }
      clean[i] = best;
    }
    // 5. colour + selective outline
    const color = new Uint8ClampedArray(N * 4);
    const nrm = new Uint8ClampedArray(N * 4);
    const inkOf = (M: Mat): RGB => M.ink ?? mixRGB(M.ramp[0], [20, 14, 30], 0.45);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x;
      if (own[i] >= 0) {
        const L = Ls[own[i]];
        const c = L.rgbI[i] >= 0 ? L.rgbs[L.rgbI[i]] : L.mat.ramp[Math.max(0, Math.min(L.mat.ramp.length - 1, clean[i]))];
        color.set([c[0], c[1], c[2], 255], i * 4);
        const e = L.emis ?? L.mat.emis ?? 0;
        nrm.set([Math.round((nx[i] * 0.5 + 0.5) * 255), Math.round((ny[i] * 0.5 + 0.5) * 255), Math.round(e * 255), 255], i * 4);
        continue;
      }
      let src = -1, lit = false;
      for (const j of [x < W - 1 ? i + 1 : -1, y < H - 1 ? i + W : -1, x > 0 ? i - 1 : -1, y > 0 ? i - W : -1]) {
        if (j < 0 || own[j] < 0 || Ls[own[j]].noInk) continue;
        if (src < 0 || Ls[own[j]].z > Ls[src].z) { src = own[j]; lit = j === i + 1 || j === i + W; }
      }
      if (src < 0) continue;
      const M = Ls[src];
      const ik = inkOf(M.mat);
      const c: RGB = lit ? mixRGB(ik, M.mat.ramp[1], 0.6) : ik;
      color.set([c[0], c[1], c[2], 255], i * 4);
      nrm.set([128, 128, Math.round((M.emis ?? M.mat.emis ?? 0) > 0.5 ? 90 : 0), 255], i * 4);
    }
    return { color, nrm };
  }
}

function sampleArr(a: number[], t: number) {
  if (a.length === 1) return a[0];
  const f = Math.max(0, Math.min(1, t)) * (a.length - 1);
  const i = Math.min(a.length - 2, Math.floor(f));
  const k = f - i;
  return a[i] + (a[i + 1] - a[i]) * k;
}

function cr(p0: P2, p1: P2, p2: P2, p3: P2, t: number): P2 {
  const t2 = t * t, t3 = t2 * t;
  return {
    x: 0.5 * (2 * p1.x + (-p0.x + p2.x) * t + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3),
    y: 0.5 * (2 * p1.y + (-p0.y + p2.y) * t + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 + (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3),
  };
}
export function smoothClosed(c: P2[], seg = 6): P2[] {
  const out: P2[] = [];
  const n = c.length;
  for (let i = 0; i < n; i++) for (let s = 0; s < seg; s++) out.push(cr(c[(i - 1 + n) % n], c[i], c[(i + 1) % n], c[(i + 2) % n], s / seg));
  return out;
}
export function smoothOpen(c: P2[], seg = 6): P2[] {
  const out: P2[] = [];
  const n = c.length;
  for (let i = 0; i < n - 1; i++) {
    const p0 = c[Math.max(0, i - 1)], p3 = c[Math.min(n - 1, i + 2)];
    for (let s = 0; s < seg; s++) out.push(cr(p0, c[i], c[i + 1], p3, s / seg));
  }
  out.push(c[n - 1]);
  return out;
}
