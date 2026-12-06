/**
 * Hand-drawn pixel-art renderer for characters.
 *
 * Shapes are placed by a 3D skeleton (so all 8 facings and every in-between
 * frame stay consistent), but everything you SEE is drawn the way a pixel
 * artist draws it, in 2D, on the final pixel grid:
 *  - every part is a crisp silhouette snapped to pixel centres (no boiling)
 *  - shading is painted from the silhouette itself (light from the top-left:
 *    shadow band on the far side, lit band and highlight on the near side),
 *    never from 3D lighting, so tones form clean deliberate clusters
 *  - hand-picked 5-step palettes per material, no texture noise
 *  - dark selective outline, internal contour lines where parts overlap,
 *    contact shadows under overhangs, and an orphan-pixel cleanup pass
 *  - hand-pixelled decals (visor, emblems) stamped onto parts
 * A normal + emissive map is derived from the same silhouettes so the game's
 * dynamic lights still wrap around the sprite.
 */
export type V3 = [number, number, number];
export type RGB = [number, number, number];

export const PITCH = 35;
const CP = Math.cos((PITCH * Math.PI) / 180);
const SP = Math.sin((PITCH * Math.PI) / 180);

export const hex = (h: string): RGB => {
  const n = parseInt(h.replace('#', ''), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};

export interface Mat {
  /** 5 tones, darkest to brightest */
  ramp: RGB[];
  style: 'metal' | 'cloth' | 'soft' | 'flat';
  /** outline colour (defaults to the global ink) */
  ink?: RGB;
  /** 0..1 glow (feeds bloom, ignores lights) */
  emis?: number;
  /** flat tone index for style 'flat' */
  tone?: number;
}

export const mat = (tones: string[], style: Mat['style'], o: Partial<Mat> = {}): Mat => ({ ramp: tones.map(hex), style, ...o });

// ------------------------------------------------------------------ vector helpers
export const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const mul = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];
export const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const len = (a: V3) => Math.sqrt(dot(a, a));
export const norm = (a: V3): V3 => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export const lerp3 = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const D2R = Math.PI / 180;

/** 3x3 rotation (column vectors = local axes in parent space) */
export type M3 = [V3, V3, V3];
export const I3: M3 = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
export const apply = (m: M3, v: V3): V3 => add(add(mul(m[0], v[0]), mul(m[1], v[1])), mul(m[2], v[2]));
export const mmul = (a: M3, b: M3): M3 => [apply(a, b[0]), apply(a, b[1]), apply(a, b[2])];
export const rotY = (deg: number): M3 => { const c = Math.cos(deg * D2R), s = Math.sin(deg * D2R); return [[c, 0, -s], [0, 1, 0], [s, 0, c]]; };
export const rotX = (deg: number): M3 => { const c = Math.cos(deg * D2R), s = Math.sin(deg * D2R); return [[1, 0, 0], [0, c, s], [0, -s, c]]; };
export const rotZ = (deg: number): M3 => { const c = Math.cos(deg * D2R), s = Math.sin(deg * D2R); return [[c, s, 0], [-s, c, 0], [0, 0, 1]]; };
/** frame whose +y follows `up` and +z leans toward `fwd` */
export function frameFrom(up: V3, fwd: V3): M3 {
  const y = norm(up);
  let x = cross(y, fwd);
  if (len(x) < 1e-5) x = cross(y, [0, 0, 1]);
  x = norm(x);
  const z = cross(x, y);
  return [x, y, z];
}

/** two-bone IK: returns the middle joint (elbow/knee) */
export function ik(a: V3, target: V3, l1: number, l2: number, pole: V3): { mid: V3; end: V3 } {
  let d = sub(target, a);
  let dl = len(d);
  const maxL = (l1 + l2) * 0.999, minL = Math.abs(l1 - l2) + 1e-3;
  if (dl > maxL) { d = mul(norm(d), maxL); dl = maxL; }
  if (dl < minL) { d = mul(norm(d), minL); dl = minL; }
  const end = add(a, d);
  const dir = norm(d);
  // distance along the chord to the foot of the middle joint
  const x = (l1 * l1 - l2 * l2 + dl * dl) / (2 * dl);
  const h = Math.sqrt(Math.max(0, l1 * l1 - x * x));
  let p = sub(pole, mul(dir, dot(pole, dir)));
  if (len(p) < 1e-5) p = [0, 0, 1];
  p = norm(p);
  return { mid: add(add(a, mul(dir, x)), mul(p, h)), end };
}

// ------------------------------------------------------------------ view
export interface View {
  yaw: number;
  ppu: number;
  /** anchor (feet) in the frame */
  ax: number;
  ay: number;
  W: number;
  H: number;
}

export function project(v: View, p: V3): { x: number; y: number; d: number } {
  const c = Math.cos(v.yaw * D2R), s = Math.sin(v.yaw * D2R);
  const xr = p[0] * c + p[2] * s;
  const zr = -p[0] * s + p[2] * c;
  return { x: v.ax + xr * v.ppu, y: v.ay + (-p[1] * CP + zr * SP) * v.ppu, d: zr * CP + p[1] * SP };
}

/** char-space point for screen (sx, sy) at depth lambda */
function unproject(v: View, sx: number, sy: number, lam: number): V3 {
  const xr = (sx - v.ax) / v.ppu;
  const u = (sy - v.ay) / v.ppu;
  const y = -u * CP + lam * SP;
  const zr = u * SP + lam * CP;
  const c = Math.cos(v.yaw * D2R), s = Math.sin(v.yaw * D2R);
  return [xr * c - zr * s, y, xr * s + zr * c];
}

/** world offset that moves a point's projection onto the nearest pixel centre */
export function snap(v: View, p: V3): V3 {
  const q = project(v, p);
  const tx = Math.floor(q.x) + 0.5, ty = Math.floor(q.y) + 0.5;
  const a = unproject(v, q.x, q.y, q.d), b = unproject(v, tx, ty, q.d);
  return add(p, sub(b, a));
}

// ------------------------------------------------------------------ layers
export interface Layer {
  name: string;
  mat: Mat;
  /** alternative material for back faces (polygons) */
  mask: Uint8Array;
  depth: Float32Array;
  x0: number; y0: number; x1: number; y1: number;
  bias: number;
  /** decals sit on their parent and draw no contour line against it */
  decal?: boolean;
  /** no internal contour line drawn on this layer */
  noLine?: boolean;
  /** draw no outline around this layer (glows) */
  noInk?: boolean;
  tone?: Int8Array;
  /** fixed tones per pixel (decal art) */
  fixed?: Int8Array;
  emis?: number;
  /** extra light: tones +1 (glow pulses) */
  lift?: number;
  /** strength of the silhouette shading (0 = flat mid tone) */
  shade?: number;
}

/**
 * Material swaps for hero skins (tools/pix/skins): while set, every layer is
 * created with the swapped material, so a skin restyles a hero without
 * touching its drawing code.
 */
export const SWAP = new Map<Mat, Mat>();

/** a swap also covers materials derived inline from a swapped one ({ ...M.x, emis }) since they share its ramp */
function swapped(m: Mat): Mat {
  if (!SWAP.size) return m;
  const s = SWAP.get(m);
  if (s) return s;
  for (const [k, v] of SWAP) if (k.ramp === m.ramp) return { ...m, ramp: v.ramp, ink: v.ink ?? m.ink, emis: Math.max(m.emis ?? 0, v.emis ?? 0) || undefined };
  return m;
}

export class Canvas {
  layers: Layer[] = [];
  constructor(public v: View) {}

  private newLayer(name: string, m: Mat, o: Partial<Layer> = {}): Layer {
    const N = this.v.W * this.v.H;
    const L: Layer = { name, mat: swapped(m), mask: new Uint8Array(N), depth: new Float32Array(N).fill(-1e9), x0: 1e9, y0: 1e9, x1: -1, y1: -1, bias: 0, ...o };
    this.layers.push(L);
    return L;
  }
  private put(L: Layer, x: number, y: number, d: number) {
    if (x < 0 || y < 0 || x >= this.v.W || y >= this.v.H) return;
    const i = y * this.v.W + x;
    if (L.mask[i] && L.depth[i] >= d) return;
    L.mask[i] = 1;
    L.depth[i] = d;
    if (x < L.x0) L.x0 = x;
    if (y < L.y0) L.y0 = y;
    if (x > L.x1) L.x1 = x;
    if (y > L.y1) L.y1 = y;
  }

  /** tapered capsule between two char-space points; radii in char units */
  capsule(name: string, m: Mat, a: V3, b: V3, ra: number, rb = ra, o: Partial<Layer> & { snapEnds?: boolean; into?: Layer } = {}) {
    const v = this.v;
    if (o.snapEnds !== false) { a = snap(v, a); b = snap(v, b); }
    const A = project(v, a), B = project(v, b);
    const L = o.into ?? this.newLayer(name, m, o);
    const RA = ra * v.ppu, RB = rb * v.ppu;
    const minx = Math.floor(Math.min(A.x - RA, B.x - RB)) - 1, maxx = Math.ceil(Math.max(A.x + RA, B.x + RB)) + 1;
    const miny = Math.floor(Math.min(A.y - RA, B.y - RB)) - 1, maxy = Math.ceil(Math.max(A.y + RA, B.y + RB)) + 1;
    const dx = B.x - A.x, dy = B.y - A.y, l2 = dx * dx + dy * dy || 1e-6;
    for (let y = miny; y <= maxy; y++) for (let x = minx; x <= maxx; x++) {
      const px = x + 0.5, py = y + 0.5;
      let t = ((px - A.x) * dx + (py - A.y) * dy) / l2;
      t = Math.max(0, Math.min(1, t));
      const cx = A.x + dx * t, cy = A.y + dy * t;
      const r = RA + (RB - RA) * t;
      const dd = Math.hypot(px - cx, py - cy);
      if (dd > r - 0.2 || r < 0.35) continue;
      const bulge = Math.sqrt(Math.max(0, r * r - dd * dd)) / v.ppu;
      this.put(L, x, y, A.d + (B.d - A.d) * t + bulge + (o.bias ?? 0));
    }
    return L;
  }

  /** ellipsoid with local axes `rot` (columns) and radii `r` */
  ellipsoid(name: string, m: Mat, c: V3, r: V3, rot: M3 = I3, o: Partial<Layer> & { into?: Layer; clipBelow?: number } = {}) {
    const v = this.v;
    c = snap(v, c);
    const C = project(v, c);
    const L = o.into ?? this.newLayer(name, m, o);
    const R = Math.max(r[0], r[1], r[2]) * v.ppu + 2;
    for (let y = Math.floor(C.y - R); y <= Math.ceil(C.y + R); y++) for (let x = Math.floor(C.x - R); x <= Math.ceil(C.x + R); x++) {
      const p0 = unproject(v, x + 0.5, y + 0.5, 0), p1 = unproject(v, x + 0.5, y + 0.5, 1);
      const dir = sub(p1, p0);
      // to local unit-sphere space
      const oo = sub(p0, c);
      const ol: V3 = [dot(oo, rot[0]) / r[0], dot(oo, rot[1]) / r[1], dot(oo, rot[2]) / r[2]];
      const dl: V3 = [dot(dir, rot[0]) / r[0], dot(dir, rot[1]) / r[1], dot(dir, rot[2]) / r[2]];
      const A = dot(dl, dl), B = 2 * dot(ol, dl), CC = dot(ol, ol) - 1;
      const disc = B * B - 4 * A * CC;
      if (disc < 0.02 * A) continue;
      const lam = (-B + Math.sqrt(disc)) / (2 * A);
      if (o.clipBelow !== undefined) {
        const hit = add(p0, mul(dir, lam));
        if (dot(sub(hit, c), rot[1]) < o.clipBelow) continue;
      }
      this.put(L, x, y, lam + (o.bias ?? 0));
    }
    return L;
  }

  /** planar polygon (char-space points). back: material when the back face is seen */
  poly(name: string, m: Mat, pts: V3[], o: Partial<Layer> & { back?: Mat; into?: Layer; snapPts?: boolean } = {}) {
    const v = this.v;
    const P = pts.map((p) => project(v, o.snapPts ? snap(v, p) : p));
    // facing from screen winding
    let area = 0;
    for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; area += a.x * b.y - b.x * a.y; }
    const front = area < 0;
    const L = o.into ?? this.newLayer(name, !front && o.back ? o.back : m, o);
    // depth plane through the points (least squares)
    let sx = 0, sy = 0, sd = 0;
    for (const p of P) { sx += p.x; sy += p.y; sd += p.d; }
    const n = P.length, mx = sx / n, my = sy / n, md = sd / n;
    let sxx = 0, sxy = 0, syy = 0, sxd = 0, syd = 0;
    for (const p of P) { const X = p.x - mx, Y = p.y - my, Dd = p.d - md; sxx += X * X; sxy += X * Y; syy += Y * Y; sxd += X * Dd; syd += Y * Dd; }
    const det = sxx * syy - sxy * sxy;
    const ga = Math.abs(det) > 1e-6 ? (sxd * syy - syd * sxy) / det : 0;
    const gb = Math.abs(det) > 1e-6 ? (syd * sxx - sxd * sxy) / det : 0;
    const miny = Math.floor(Math.min(...P.map((p) => p.y))), maxy = Math.ceil(Math.max(...P.map((p) => p.y)));
    for (let y = miny; y <= maxy; y++) {
      const py = y + 0.5;
      const xs: number[] = [];
      for (let i = 0; i < P.length; i++) {
        const a = P[i], b = P[(i + 1) % P.length];
        if ((a.y <= py && b.y > py) || (b.y <= py && a.y > py)) xs.push(a.x + ((py - a.y) / (b.y - a.y)) * (b.x - a.x));
      }
      xs.sort((p, q) => p - q);
      for (let k = 0; k + 1 < xs.length; k += 2) {
        for (let x = Math.ceil(xs[k] - 0.5); x <= Math.floor(xs[k + 1] - 0.5); x++) {
          const d = md + ga * (x + 0.5 - mx) + gb * (py - my);
          this.put(L, x, y, d + (o.bias ?? 0));
        }
      }
    }
    return { layer: L, front };
  }

  /** stamp hand-pixelled art (rows of chars -> tone index via `key`) centred on a projected point */
  decal(name: string, m: Mat, at: V3, art: string[], key: Record<string, number>, o: Partial<Layer> & { flipX?: boolean; depthBias?: number } = {}) {
    const v = this.v;
    const P = project(v, snap(v, at));
    const L = this.newLayer(name, m, { decal: true, ...o });
    L.fixed = new Int8Array(v.W * v.H).fill(-1);
    const h = art.length, w = Math.max(...art.map((r) => r.length));
    const ox = Math.floor(P.x) - Math.floor(w / 2), oy = Math.floor(P.y) - Math.floor(h / 2);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const ch = art[j][o.flipX ? w - 1 - i : i];
      if (!ch || !(ch in key)) continue;
      const x = ox + i, y = oy + j;
      if (x < 0 || y < 0 || x >= v.W || y >= v.H) continue;
      this.put(L, x, y, P.d + (o.depthBias ?? 0.02));
      L.fixed[y * v.W + x] = key[ch];
    }
    return L;
  }

  /** a free-form pixel layer (smears, sparks): caller fills with fill() */
  raw(name: string, m: Mat, o: Partial<Layer> = {}) {
    const L = this.newLayer(name, m, o);
    L.fixed = new Int8Array(this.v.W * this.v.H).fill(-1);
    return L;
  }
  fill(L: Layer, x: number, y: number, d: number, tone: number) {
    if (x < 0 || y < 0 || x >= this.v.W || y >= this.v.H) return;
    this.put(L, x, y, d);
    if (L.fixed) L.fixed[y * this.v.W + x] = tone;
  }

  // ---------------------------------------------------------------- render
  render(ink: RGB): { color: Uint8ClampedArray; nrm: Uint8ClampedArray } {
    const { W, H } = this.v;
    const N = W * H;
    const Ls = this.layers.filter((L) => L.x1 >= 0);
    // 1. paint each layer from its own silhouette
    const nx = new Float32Array(N), ny = new Float32Array(N);
    const fieldsOf = new Map<Layer, { nx: Float32Array; ny: Float32Array }>();
    for (const L of Ls) {
      L.tone = new Int8Array(N).fill(-1);
      const lnx = new Float32Array(N), lny = new Float32Array(N);
      fieldsOf.set(L, { nx: lnx, ny: lny });
      const w = L.x1 - L.x0 + 1, h = L.y1 - L.y0 + 1;
      const at = (x: number, y: number) => x >= L.x0 && x <= L.x1 && y >= L.y0 && y <= L.y1 && L.mask[y * W + x] === 1;
      const run = (x: number, y: number, dx: number, dy: number) => { let k = 0; while (at(x + dx * (k + 1), y + dy * (k + 1)) && k < 40) k++; return k + 1; };
      const big = Math.min(w, h);
      for (let y = L.y0; y <= L.y1; y++) for (let x = L.x0; x <= L.x1; x++) {
        const i = y * W + x;
        if (!L.mask[i]) continue;
        const dTL = run(x, y, -1, -1), dBR = run(x, y, 1, 1);
        const dL = run(x, y, -1, 0), dR = run(x, y, 1, 0), dU = run(x, y, 0, -1), dD = run(x, y, 0, 1);
        const vDiag = (dBR - dTL) / (dBR + dTL);
        const vVert = (dD - dU) / (dD + dU);
        const vHor = (dR - dL) / (dR + dL);
        // + = lit (top-left), - = shadow (bottom-right)
        const v = 0.55 * vDiag + 0.3 * vVert + 0.15 * vHor;
        lnx[i] = ((dL - dR) / (dL + dR)) * 0.8;
        lny[i] = ((dD - dU) / (dD + dU)) * 0.8;
        if (L.fixed && L.fixed[i] >= 0) { L.tone[i] = L.fixed[i]; continue; }
        const st = L.mat.style;
        const k = L.shade ?? 1;
        const s = v * k;
        let t: number;
        if (st === 'flat') t = L.mat.tone ?? 2;
        else if (st === 'metal') {
          t = s < -0.28 ? 1 : s < 0.18 ? 2 : 3;
          if (big <= 3) t = t === 1 ? 2 : t;
          // specular glint: a short streak on the lit top-left rim of larger shapes
          if (big >= 5 && dTL <= 2 && dU <= 2 && dBR >= 4 && s > 0.55) t = 4;
        } else if (st === 'cloth') {
          t = s < -0.3 ? 1 : s < 0.5 ? 2 : 3;
          if (big >= 4 && dTL === 1 && dU === 1 && s > 0.2) t = 3;
          // a small bright cluster where the fabric catches the light
          if (big >= 7 && s > 0.78 && dTL <= 2) t = 4;
        } else {
          t = s < -0.35 ? 1 : s < 0.55 ? 2 : 3;
          if (dTL === 1 && dU === 1 && big >= 4) t = Math.max(t, 3);
          if (big >= 7 && s > 0.8 && dTL <= 2) t = 4;
        }
        // reflected light: the far rim of a big form lifts one step out of its core shadow (reads as volume)
        if (st !== 'flat' && big >= 6 && t === 1 && (dBR === 1 || (dR === 1 && dD === 1))) t = 2;
        if (L.lift) t = Math.min(4, t + L.lift);
        L.tone[i] = t;
      }
    }
    // 2. composite (nearest wins)
    const own = new Int16Array(N).fill(-1);
    const dep = new Float32Array(N).fill(-1e9);
    Ls.forEach((L, li) => {
      for (let y = L.y0; y <= L.y1; y++) for (let x = L.x0; x <= L.x1; x++) {
        const i = y * W + x;
        if (!L.mask[i]) continue;
        const d = L.depth[i] + L.bias;
        if (d > dep[i]) { dep[i] = d; own[i] = li; }
      }
    });
    const tone = new Int8Array(N).fill(-1);
    for (let i = 0; i < N; i++) if (own[i] >= 0) {
      const L = Ls[own[i]];
      tone[i] = L.tone![i];
      const f = fieldsOf.get(L)!;
      nx[i] = f.nx[i];
      ny[i] = f.ny[i];
    }
    // 3. contact shadows + internal contour lines
    const out = tone.slice();
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x;
      if (own[i] < 0) continue;
      const L = Ls[own[i]];
      if (L.fixed && L.fixed[i] >= 0 && L.mat.emis) continue;
      let line = false;
      if (!L.noLine) {
        for (const [ddx, ddy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const xx = x + ddx, yy = y + ddy;
          if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue;
          const j = yy * W + xx;
          if (own[j] < 0 || own[j] === own[i]) continue;
          const M = Ls[own[j]];
          if (M.decal || M.noInk) continue;
          if (dep[j] - dep[i] > 0.075 || (M.mat !== L.mat && dep[j] - dep[i] > 0.02 && ddy !== 0)) { line = true; break; }
        }
      }
      if (line) { out[i] = 0; continue; }
      // overhang above: a nearer part just above casts a soft step of shadow
      for (const k of [1, 2]) {
        const j = i - W * k;
        if (y - k < 0 || own[j] < 0 || own[j] === own[i]) continue;
        const M = Ls[own[j]];
        if (M.decal || M.noInk) continue;
        if (dep[j] - dep[i] > 0.06) { out[i] = Math.max(1, Math.min(out[i], tone[i] - 1)); break; }
      }
    }
    // 4. orphan cleanup: a single pixel whose tone no same-layer neighbour shares
    const clean = out.slice();
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
      const i = y * W + x;
      if (own[i] < 0 || out[i] === 0) continue;
      const L = Ls[own[i]];
      if (L.fixed && L.fixed[i] >= 0) continue;
      const nb = [i - 1, i + 1, i - W, i + W].filter((j) => own[j] === own[i]);
      if (nb.length < 3) continue;
      if (nb.some((j) => out[j] === out[i])) continue;
      const cnt = new Map<number, number>();
      for (const j of nb) if (out[j] > 0) cnt.set(out[j], (cnt.get(out[j]) ?? 0) + 1);
      let best = out[i], bc = 0;
      for (const [t, c] of cnt) if (c > bc) { bc = c; best = t; }
      clean[i] = best;
    }
    // 5. colour + outline
    const color = new Uint8ClampedArray(N * 4);
    const nrm = new Uint8ClampedArray(N * 4);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x;
      if (own[i] >= 0) {
        const L = Ls[own[i]];
        const c = L.mat.ramp[Math.max(0, Math.min(4, clean[i]))];
        color.set([c[0], c[1], c[2], 255], i * 4);
        const e = L.emis ?? L.mat.emis ?? 0;
        nrm.set([(nx[i] * 0.5 + 0.5) * 255, (ny[i] * 0.5 + 0.5) * 255, e * 255, 255], i * 4);
        continue;
      }
      // outline: any 4-neighbour filled (by an inked layer)
      let src = -1, lit = false;
      for (const j of [x < W - 1 ? i + 1 : -1, y < H - 1 ? i + W : -1, x > 0 ? i - 1 : -1, y > 0 ? i - W : -1]) {
        if (j >= 0 && own[j] >= 0 && !Ls[own[j]].noInk) { src = own[j]; lit = j === i + 1 || j === i + W; break; }
      }
      if (src < 0) continue;
      const M = Ls[src];
      // selective outline: on the lit (top-left) side the line takes the part's own darkest tone,
      // on the shadow side it stays ink, so forms read rounder and less "stickered"
      const ik0 = M.mat.ink ?? ink;
      const d0 = M.mat.ramp[0];
      const c: RGB = lit && !M.mat.ink ? [Math.round((d0[0] + ik0[0]) / 2), Math.round((d0[1] + ik0[1]) / 2), Math.round((d0[2] + ik0[2]) / 2)] : ik0;
      color.set([c[0], c[1], c[2], 255], i * 4);
      nrm.set([128, 128, M.mat.emis && M.mat.emis > 0.5 ? 90 : 0, 255], i * 4);
    }
    return { color, nrm };
  }
}
