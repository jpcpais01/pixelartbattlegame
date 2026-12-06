/**
 * VFX toolkit. Everything is authored in world space (x, z ground; y height in
 * units) and rendered at the internal pixel resolution, so shader shapes and
 * particles are pixel-exact. Effects are small objects with update/draw;
 * particles live in a flat pool for speed.
 *
 * Layers:
 *   ground  — decals in the G-buffer under units (lit, dither-transparent)
 *   fx      — opaque/dithered effects over the lit scene (not additive)
 *   add     — additive HDR glow (feeds bloom)
 */
import { Kind, type DrawItem, type RGBA, type LightDef } from '../render/renderer';
import { type Cam, PPU, OPPU, GROUND, HEIGHT } from '../render/proj';
import type { Tex } from '../render/gl';

export type Num = number | ((k: number) => number);
export type Layer = 'ground' | 'fx' | 'add';
export type C3 = [number, number, number];

export const ev = (n: Num, k: number) => (typeof n === 'function' ? n(k) : n);

export function hexc(h: string): C3 {
  const n = parseInt(h.replace('#', ''), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}
export const rgba = (c: C3, a = 1): RGBA => [c[0], c[1], c[2], a];
export const mixc = (a: C3, b: C3, t: number): C3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

// easing helpers for effect authors
export const E = {
  out: (k: number) => 1 - (1 - k) * (1 - k),
  in: (k: number) => k * k,
  inOut: (k: number) => (k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2),
  outBack: (k: number) => 1 + 2.7 * Math.pow(k - 1, 3) + 1.7 * Math.pow(k - 1, 2),
  pulse: (k: number) => Math.sin(Math.PI * Math.min(1, Math.max(0, k))),
  fadeOut: (from = 0.6) => (k: number) => (k < from ? 1 : 1 - (k - from) / (1 - from)),
  fadeInOut: (a = 0.15, b = 0.7) => (k: number) => (k < a ? k / a : k > b ? 1 - (k - b) / (1 - b) : 1),
  lerp: (a: number, b: number, f: (k: number) => number = (k) => k) => (k: number) => a + (b - a) * f(k),
};

export interface ShapeOpts {
  kind: number;
  layer?: Layer;
  /** world position, or a function of life fraction k */
  x: Num;
  z: Num;
  y?: Num;
  /** follow a unit (adds its visual position) */
  follow?: number;
  /** size in art pixels */
  w: Num;
  h?: Num; // default: w (or w*GROUND for ground decals)
  rot?: Num;
  col: C3 | ((k: number) => C3);
  col2?: C3 | ((k: number) => C3);
  alpha?: Num;
  inten?: Num;
  p1?: Num;
  p2?: Num;
  p3?: Num;
  e0?: Num;
  e3?: Num;
  life: number;
  delay?: number;
  /** flat on the ground (foreshortened) rather than a billboard */
  flat?: boolean;
  /** draw order bias */
  depthBias?: number;
  tex?: Tex;
  uv?: [number, number, number, number];
  flip?: boolean;
  onEnd?: () => void;
}

interface ShapeFx extends ShapeOpts {
  t: number;
  filt?: Filt | null;
}

// ------------------------------------------------------------------ skin colour filter
/**
 * Hue rotation (radians) + saturation applied to every effect spawned while a
 * filter is active (hero and legendary skins, see fx/skinned.ts). Flat shapes,
 * particles and lights are recoloured on the CPU; textured sprites carry the
 * filter to the shader (e1 = saturation, e2 = 10 + hue).
 */
/** hue rotation (rad) + saturation; mono = duotone toward hue (rad), sat = strength */
export interface Filt { hue: number; sat: number; mono?: boolean }
let FILT: Filt | null = null;
export function withFilt<T>(f: Filt | null, fn: () => T): T {
  const prev = FILT;
  FILT = f;
  try { return fn(); } finally { FILT = prev; }
}
export const activeFilt = () => FILT;
export function filtC(c: C3, f: Filt | null = FILT): C3 {
  if (!f) return c;
  if (f.mono) {
    const t = monoTint(f.hue), l = 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2];
    return [l + (t[0] * l - l) * f.sat, l + (t[1] * l - l) * f.sat, l + (t[2] * l - l) * f.sat];
  }
  const ca = Math.cos(f.hue), sa = Math.sin(f.hue), k = 1 / Math.sqrt(3);
  const [r, g, b] = c;
  const d = ((r + g + b) / 3) * (1 - ca);
  // Rodrigues rotation about the grey axis
  const R = r * ca + k * (b - g) * sa + d;
  const G = g * ca + k * (r - b) * sa + d;
  const B = b * ca + k * (g - r) * sa + d;
  const l = 0.299 * R + 0.587 * G + 0.114 * B;
  const s = f.sat;
  return [Math.max(0, l + (R - l) * s), Math.max(0, l + (G - l) * s), Math.max(0, l + (B - l) * s)];
}
/** luminance-normalised tint for a hue (rad), matching skinFilt in shaders.ts */
function monoTint(h: number): C3 {
  const f = (n: number) => { const k = (n + h / (Math.PI / 3)) % 6; return 1 - 0.72 * Math.max(0, Math.min(k, 4 - k, 1)); };
  const r = f(5), g = f(3), b = f(1), l = 0.299 * r + 0.587 * g + 0.114 * b;
  return [r / l, g / l, b / l];
}
export function filtItem(it: DrawItem, f: Filt) {
  const i = it.i;
  if (i.col) { const c = filtC([i.col[0], i.col[1], i.col[2]], f); i.col = [c[0], c[1], c[2], i.col[3]]; }
  if (i.col2) { const c = filtC([i.col2[0], i.col2[1], i.col2[2]], f); i.col2 = [c[0], c[1], c[2], i.col2[3]]; }
  if (it.tex) { i.e1 = f.sat; i.e2 = (f.mono ? 20 : 10) + (((f.hue % 6.2832) + 6.2832) % 6.2832); }
}

export interface ParticleOpts {
  x: number;
  z: number;
  y?: number;
  n: number;
  /** horizontal speed range (units/s) */
  speed?: [number, number];
  /** vertical launch speed range */
  up?: [number, number];
  /** base direction (radians on ground plane) and spread; default full circle */
  dir?: number;
  spread?: number;
  life?: [number, number];
  size?: [number, number]; // px
  colors: C3[]; // ramp start..end over life
  gravity?: number; // units/s^2 (positive pulls down)
  drag?: number;
  kind?: 'square' | 'spark' | 'glow' | 'ember' | 'shard' | 'petal' | 'smoke' | 'star';
  additive?: boolean;
  inten?: number;
  /** ring emission radius (units) */
  radius?: number;
  /** follow a unit for spawn position */
  follow?: number;
  swirl?: number; // tangential speed
  delay?: number;
}

const MAXP = 2400;

export class Particles {
  n = 0;
  x = new Float32Array(MAXP); z = new Float32Array(MAXP); y = new Float32Array(MAXP);
  vx = new Float32Array(MAXP); vz = new Float32Array(MAXP); vy = new Float32Array(MAXP);
  life = new Float32Array(MAXP); max = new Float32Array(MAXP);
  size = new Float32Array(MAXP); grav = new Float32Array(MAXP); drag = new Float32Array(MAXP);
  kind = new Uint8Array(MAXP); add = new Uint8Array(MAXP); inten = new Float32Array(MAXP);
  cols: C3[][] = new Array(MAXP);
  rot = new Float32Array(MAXP);

  spawn(o: ParticleOpts, rand: () => number, at?: { x: number; z: number; y: number }) {
    const kinds = { square: 0, spark: 1, glow: 2, ember: 3, shard: 4, petal: 5, smoke: 6, star: 7 };
    for (let i = 0; i < o.n; i++) {
      if (this.n >= MAXP) return;
      const j = this.n++;
      const a = o.dir !== undefined ? o.dir + (rand() - 0.5) * (o.spread ?? 0.6) : rand() * Math.PI * 2;
      const sp = o.speed ? o.speed[0] + rand() * (o.speed[1] - o.speed[0]) : 1;
      const r = o.radius ? o.radius * Math.sqrt(rand()) : 0;
      const ra = rand() * Math.PI * 2;
      const bx = (at?.x ?? 0) + o.x + Math.cos(ra) * r;
      const bz = (at?.z ?? 0) + o.z + Math.sin(ra) * r;
      this.x[j] = bx; this.z[j] = bz; this.y[j] = (at?.y ?? 0) + (o.y ?? 0.5);
      const sw = o.swirl ?? 0;
      this.vx[j] = Math.cos(a) * sp - Math.sin(ra) * sw;
      this.vz[j] = Math.sin(a) * sp + Math.cos(ra) * sw;
      this.vy[j] = o.up ? o.up[0] + rand() * (o.up[1] - o.up[0]) : 0;
      const l = o.life ? o.life[0] + rand() * (o.life[1] - o.life[0]) : 0.6;
      this.life[j] = -(o.delay ?? 0); this.max[j] = l;
      this.size[j] = o.size ? o.size[0] + rand() * (o.size[1] - o.size[0]) : 2;
      this.grav[j] = o.gravity ?? 0; this.drag[j] = o.drag ?? 0;
      this.kind[j] = kinds[o.kind ?? 'square'];
      this.add[j] = o.additive === false ? 0 : 1;
      this.inten[j] = o.inten ?? (o.additive === false ? 0.85 : 1.6);
      this.cols[j] = o.colors;
      this.rot[j] = rand() * Math.PI * 2;
    }
  }

  update(dt: number) {
    let w = 0;
    for (let i = 0; i < this.n; i++) {
      this.life[i] += dt;
      if (this.life[i] >= this.max[i]) continue;
      if (this.life[i] >= 0) {
        const d = Math.max(0, 1 - this.drag[i] * dt);
        this.vx[i] *= d; this.vz[i] *= d; this.vy[i] = this.vy[i] * d - this.grav[i] * dt;
        this.x[i] += this.vx[i] * dt; this.z[i] += this.vz[i] * dt; this.y[i] += this.vy[i] * dt;
        if (this.y[i] < 0 && this.grav[i] > 0) { this.y[i] = 0; this.vy[i] *= -0.3; this.vx[i] *= 0.6; this.vz[i] *= 0.6; }
        this.rot[i] += dt * 4;
      }
      if (w !== i) {
        this.x[w] = this.x[i]; this.z[w] = this.z[i]; this.y[w] = this.y[i];
        this.vx[w] = this.vx[i]; this.vz[w] = this.vz[i]; this.vy[w] = this.vy[i];
        this.life[w] = this.life[i]; this.max[w] = this.max[i]; this.size[w] = this.size[i];
        this.grav[w] = this.grav[i]; this.drag[w] = this.drag[i]; this.kind[w] = this.kind[i];
        this.add[w] = this.add[i]; this.inten[w] = this.inten[i]; this.cols[w] = this.cols[i]; this.rot[w] = this.rot[i];
      }
      w++;
    }
    this.n = w;
  }

  draw(cam: Cam, fx: DrawItem[], add: DrawItem[]) {
    for (let i = 0; i < this.n; i++) {
      if (this.life[i] < 0) continue;
      const k = this.life[i] / this.max[i];
      const cs = this.cols[i];
      const ci = Math.min(cs.length - 1, Math.floor(k * cs.length));
      const c = cs[ci];
      const sx = cam.sx(this.x[i]), sy = cam.sy(this.z[i], this.y[i]);
      const kd = this.kind[i];
      let s = this.size[i] * (kd === 3 || kd === 2 ? 1 - k * 0.6 : 1);
      if (s < 0.6) continue;
      s = Math.max(1, Math.round(s));
      const depth = cam.depth(this.z[i], 50);
      const list = this.add[i] ? add : fx;
      const col: RGBA = [c[0], c[1], c[2], kd === 6 ? 1 - k : 1];
      if (kd === 1) {
        // spark: streak along velocity (screen)
        const vx = this.vx[i] * OPPU, vy = this.vz[i] * OPPU * GROUND - this.vy[i] * OPPU * HEIGHT;
        const len = Math.max(2, Math.min(9, Math.hypot(vx, vy) * 0.035));
        list.push({ i: { x: Math.round(sx - len / 2), y: Math.round(sy - 0.5), w: Math.round(len), h: 1, kind: Kind.Square, col, rot: Math.atan2(vy, vx), depth, inten: this.inten[i] } });
      } else if (kd === 2) {
        list.push({ i: { x: Math.round(sx - s * 2), y: Math.round(sy - s * 2), w: s * 4, h: s * 4, kind: Kind.Glow, col, col2: [c[0] * 0.5, c[1] * 0.5, c[2] * 0.6, 1], depth, inten: this.inten[i] } });
      } else if (kd === 5) {
        list.push({ i: { x: Math.round(sx - s), y: Math.round(sy - s / 2), w: s * 2, h: s, kind: Kind.Petal, col, col2: [Math.min(1, c[0] * 1.2), c[1] * 0.85, c[2] * 0.9, 1], rot: this.rot[i], depth, inten: this.inten[i] } });
      } else if (kd === 6) {
        list.push({ i: { x: Math.round(sx - s), y: Math.round(sy - s), w: s * 2, h: s * 2, kind: Kind.Smoke, col, col2: [c[0] * 0.7, c[1] * 0.7, c[2] * 0.75, 1], depth, e3: i * 1.7, inten: this.inten[i] } });
      } else if (kd === 7) {
        list.push({ i: { x: Math.round(sx - s * 1.5), y: Math.round(sy - s * 1.5), w: s * 3, h: s * 3, kind: Kind.Sparkle, col, col2: [c[0] * 0.6, c[1] * 0.6, c[2], 1], depth, inten: this.inten[i] } });
      } else if (kd === 4) {
        list.push({ i: { x: Math.round(sx - s / 2), y: Math.round(sy - s), w: s, h: s * 2, kind: Kind.Square, col, rot: this.rot[i], depth, inten: this.inten[i] } });
      } else {
        list.push({ i: { x: Math.round(sx - s / 2), y: Math.round(sy - s / 2), w: s, h: s, kind: Kind.Square, col, depth, inten: this.inten[i] } });
      }
    }
  }
}

export interface FxLight {
  x: Num;
  z: Num;
  y?: Num;
  follow?: number;
  col: C3;
  r: Num; // radius in units
  i: Num;
  life: number;
  t: number;
  flicker?: number;
  delay?: number;
}

/** a scripted effect with its own update/draw (for bespoke choreography) */
export interface CustomFx {
  t: number;
  filt?: Filt | null;
  life: number;
  update?(dt: number, k: number): void;
  draw?(out: FxOut, k: number): void;
}

export interface FxOut {
  geo: DrawItem[];
  fx: DrawItem[];
  add: DrawItem[];
  lights: LightDef[];
  cam: Cam;
}

/** run a draw callback that writes into `out` directly, recolouring what it writes */
export function filtOut(out: FxOut, f: Filt | null, fn: (o: FxOut) => void) {
  if (!f) { fn(out); return; }
  const tmp: FxOut = { geo: [], fx: [], add: [], lights: [], cam: out.cam };
  withFilt(f, () => fn(tmp));
  for (const it of tmp.geo) { filtItem(it, f); out.geo.push(it); }
  for (const it of tmp.fx) { filtItem(it, f); out.fx.push(it); }
  for (const it of tmp.add) { filtItem(it, f); out.add.push(it); }
  for (const l of tmp.lights) out.lights.push({ ...l, col: filtC(l.col as C3, f) });
}

export type PosFn = (uid: number) => { x: number; z: number; y: number } | null;

export class Vfx {
  shapes: ShapeFx[] = [];
  lights: FxLight[] = [];
  custom: CustomFx[] = [];
  parts = new Particles();
  private seed = 1234567;
  constructor(public unitPos: PosFn) {}

  rand = () => {
    this.seed = (this.seed * 1664525 + 1013904223) >>> 0;
    return this.seed / 4294967296;
  };

  shape(o: ShapeOpts) {
    this.shapes.push({ ...o, t: -(o.delay ?? 0), filt: FILT });
  }
  light(o: Omit<FxLight, 't'>) {
    this.lights.push({ ...o, col: filtC(o.col), t: -(o.delay ?? 0) });
  }
  burst(o: ParticleOpts) {
    if (FILT) o = { ...o, colors: o.colors.map((c) => filtC(c)) };
    const at = o.follow !== undefined ? this.unitPos(o.follow) ?? undefined : undefined;
    this.parts.spawn(o, this.rand, at);
  }
  run(c: Omit<CustomFx, 't'>) {
    const fx: CustomFx = { ...c, t: 0, filt: FILT };
    this.custom.push(fx);
    return fx;
  }
  clear() {
    this.shapes = [];
    this.lights = [];
    this.custom = [];
    this.parts.n = 0;
  }

  update(dt: number) {
    for (const s of this.shapes) {
      const was = s.t;
      s.t += dt;
      if (was < s.life && s.t >= s.life && s.onEnd) withFilt(s.filt ?? null, s.onEnd);
    }
    this.shapes = this.shapes.filter((s) => s.t < s.life);
    for (const l of this.lights) l.t += dt;
    this.lights = this.lights.filter((l) => l.t < l.life);
    // swap first so customs spawned inside updates survive
    const cur = this.custom;
    this.custom = [];
    for (const c of cur) {
      c.t += dt;
      if (c.t < c.life) {
        if (c.update) withFilt(c.filt ?? null, () => c.update!(dt, Math.min(1, c.t / c.life)));
        this.custom.push(c);
      }
    }
    this.parts.update(dt);
  }

  draw(out: FxOut) {
    const cam = out.cam;
    for (const s of this.shapes) {
      if (s.t < 0) continue;
      const k = Math.min(1, s.t / s.life);
      let x = ev(s.x, k), z = ev(s.z, k), y = ev(s.y ?? 0, k);
      if (s.follow !== undefined) {
        const p = this.unitPos(s.follow);
        if (p) { x += p.x; z += p.z; y += p.y; }
      }
      const w = ev(s.w, k);
      const layer = s.layer ?? 'add';
      const h = s.h !== undefined ? ev(s.h, k) : s.flat ? w * GROUND : w;
      if (w < 1 || h < 1) continue;
      const sx = cam.sx(x), sy = cam.sy(z, y);
      let col = typeof s.col === 'function' ? s.col(k) : s.col;
      let col2 = s.col2 ? (typeof s.col2 === 'function' ? s.col2(k) : s.col2) : col;
      if (s.filt) { col = filtC(col, s.filt); col2 = filtC(col2, s.filt); }
      const alpha = ev(s.alpha ?? 1, k);
      if (alpha <= 0.01) continue;
      const item: DrawItem = {
        tex: s.tex,
        i: {
          x: Math.round(sx - w / 2), y: Math.round(sy - h / 2), w: Math.round(w), h: Math.round(h),
          kind: s.kind, col: [col[0], col[1], col[2], alpha], col2: [col2[0], col2[1], col2[2], s.tex && !s.col2 ? 0 : 1],
          rot: ev(s.rot ?? 0, k), inten: ev(s.inten ?? 1.5, k), p1: ev(s.p1 ?? 0, k), p2: ev(s.p2 ?? 0, k), p3: ev(s.p3 ?? 0, k),
          e0: layer === 'ground' ? ev(s.inten ?? 0, k) * 0.6 : ev(s.e0 ?? 0, k), e3: ev(s.e3 ?? 0, k),
          depth: layer === 'ground' ? 0.97 - (s.depthBias ?? 0) * 0.001 : cam.depth(z, 40 + (s.depthBias ?? 0)),
          flip: s.flip,
          ...(s.uv ? { u: s.uv[0], v: s.uv[1], uw: s.uv[2], vh: s.uv[3] } : {}),
          ...(s.filt && s.tex ? { e1: s.filt.sat, e2: 10 + s.filt.hue } : {}),
        },
      };
      if (layer === 'ground') out.geo.push(item);
      else if (layer === 'fx') out.fx.push(item);
      else out.add.push(item);
    }
    for (const l of this.lights) {
      if (l.t < 0) continue;
      const k = Math.min(1, l.t / l.life);
      let x = ev(l.x, k), z = ev(l.z, k), y = ev(l.y ?? 0.5, k);
      if (l.follow !== undefined) {
        const p = this.unitPos(l.follow);
        if (p) { x += p.x; z += p.z; y += p.y; }
      }
      let i = ev(l.i, k);
      if (l.flicker) i *= 1 - l.flicker * 0.5 + l.flicker * Math.sin(l.t * 31 + x) * 0.5;
      out.lights.push({ x: cam.sx(x), y: cam.sy(z, 0), z: y * PPU * HEIGHT + 8, r: ev(l.r, k) * PPU, col: l.col, i });
    }
    for (const c of this.custom) {
      if (!c.draw) continue;
      const k = Math.min(1, c.t / c.life);
      filtOut(out, c.filt ?? null, (o) => c.draw!(o, k));
    }
    this.parts.draw(cam, out.fx, out.add);
  }
}
