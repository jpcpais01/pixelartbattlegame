/**
 * Shared toolkit for the Garrick / Valka / Vex / Mirelle / Korrin effect sets:
 * the baked pixel-art FX sheet (public/art/fx/heroesA), sprite drawing with
 * ground-reveal (crystals rising out of the earth), ballistic sprite debris,
 * crisp pixel lightning, and small world/screen helpers.
 */
import { Kind, type DrawItem } from '../../../render/renderer';
import { GROUND, HEIGHT, OPPU as PPU } from '../../../render/proj';
import { E, hexc, mixc, type C3, type FxOut, type Num, type ShapeOpts } from '../../vfx';
import type { FxCtx, P3 } from '../api';
import type { Tex } from '../../../render/gl';

export const SHEET = '/art/fx/heroesA/sheet.png';
export const SHEET_JSON = '/art/fx/heroesA/sheet.json';
export const ASSETS = [SHEET, SHEET_JSON];

export type Rect = [number, number, number, number];
export const WHITE: C3 = [1, 1, 1];
export { E, hexc, mixc, Kind, GROUND, HEIGHT, PPU };
export type { C3, FxOut, FxCtx, P3 };

export const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
/** deterministic hash 0..1 */
export const h1 = (n: number) => {
  let h = (n * 374761393) | 0;
  h = ((h ^ (h >>> 13)) * 1274126177) | 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

export function sheet(c: FxCtx): { tex: Tex; r: Record<string, Rect> } | null {
  const tex = c.tex(SHEET), r = c.json<Record<string, Rect>>(SHEET_JSON);
  return tex && r ? { tex, r } : null;
}

export const chest = (c: FxCtx, uid: number): P3 | null => {
  const p = c.pos(uid);
  if (!p) return null;
  return c.point(uid, 'chest') ?? { x: p.x, z: p.z, y: p.y + 0.9 };
};
export const head = (c: FxCtx, uid: number): P3 | null => {
  const p = c.pos(uid);
  if (!p) return null;
  const h = c.point(uid, 'head');
  return h ? { x: h.x, z: h.z, y: h.y + 0.3 } : { x: p.x, z: p.z, y: p.y + 1.6 };
};
export const pt = (c: FxCtx, uid: number, name: string): P3 | null => c.point(uid, name) ?? chest(c, uid);

/** screen-space angle (radians) of the world vector a->b */
export function sang(a: P3, b: P3) {
  return Math.atan2((b.z - a.z) * GROUND - (b.y - a.y) * HEIGHT, b.x - a.x);
}
/** screen-space length in px of the world vector a->b */
export function slen(a: P3, b: P3) {
  return Math.hypot((b.x - a.x) * PPU, ((b.z - a.z) * GROUND - (b.y - a.y) * HEIGHT) * PPU);
}
/** world units per screen pixel of height */
export const YPX = 1 / (PPU * HEIGHT);

// ------------------------------------------------------------------ raw draw helpers

/**
 * Shader kinds that use atan(L.y, L.x) return NaN at the exact quad centre on
 * some GL drivers (an odd-sized quad has a pixel there) and the NaN then smears
 * through the bloom chain as a huge white blob. Even sizes never sample (0,0).
 */
const ATAN_KINDS = new Set<number>([Kind.Slash, Kind.Runes, Kind.Vortex, Kind.Fan, Kind.Shock, Kind.Crack]);
const even = (v: number) => 2 * Math.round(v / 2);
const evenNum = (n: Num): Num => (typeof n === 'function' ? (k: number) => even(n(k)) : even(n));

/** Vfx.shape with NaN-safe (even) sizes for atan-based kinds; flat shapes get an explicit even height */
export function shape(c: FxCtx, o: ShapeOpts) {
  // flat decals sit on the floor: below every unit regardless of z
  if (o.flat && o.layer !== 'ground' && o.depthBias === undefined) o = { ...o, depthBias: -6000 };
  if (!ATAN_KINDS.has(o.kind)) return c.vfx.shape(o);
  const w = o.w;
  const h: Num | undefined = o.h ?? (o.flat ? (typeof w === 'function' ? (k: number) => w(k) * GROUND : w * GROUND) : undefined);
  c.vfx.shape({ ...o, w: evenNum(w), h: h === undefined ? undefined : evenNum(h) });
}

export interface SprOpts {
  /** bottom (default: sprite stands on the point) or centre */
  anchor?: 'bottom' | 'center';
  /** 0..1 how much of the sprite has risen out of the ground (bottom anchor only) */
  reveal?: number;
  rot?: number;
  flip?: boolean;
  col?: C3;
  alpha?: number;
  /** 0..1 blend toward flashCol */
  flash?: number;
  flashCol?: C3;
  inten?: number;
  layer?: 'fx' | 'add';
  bias?: number;
  /** integer-ish scale (1 = native pixels) */
  scale?: number;
}

export function drawSpr(out: FxOut, tex: Tex, r: Rect, x: number, z: number, y: number, o: SprOpts = {}) {
  const cam = out.cam;
  const sc = o.scale ?? 1;
  const w = Math.round(r[2] * sc);
  let h = Math.round(r[3] * sc);
  let vh = r[3];
  const sx = cam.sx(x), sy = cam.sy(z, y);
  let top: number;
  if ((o.anchor ?? 'bottom') === 'bottom') {
    const k = clamp01(o.reveal ?? 1);
    vh = Math.max(0, Math.round(r[3] * k));
    h = Math.round(vh * sc);
    if (h < 1) return;
    top = Math.round(sy - h);
  } else top = Math.round(sy - h / 2);
  const fc = o.flashCol ?? WHITE;
  const col = o.col ?? WHITE;
  const item: DrawItem = {
    tex,
    i: {
      x: Math.round(sx - w / 2), y: top, w, h, u: r[0], v: r[1], uw: r[2], vh,
      kind: 0, col: [col[0], col[1], col[2], o.alpha ?? 1], col2: [fc[0], fc[1], fc[2], clamp01(o.flash ?? 0)],
      rot: o.rot ?? 0, flip: o.flip, inten: o.inten ?? 1, depth: cam.depth(z, 40 + (o.bias ?? 0)),
    },
  };
  (o.layer === 'add' ? out.add : out.fx).push(item);
}

/** a generic shader quad pushed directly (for per-frame custom draws) */
export function quad(out: FxOut, layer: 'fx' | 'add', kind: number, x: number, z: number, y: number, w: number, h: number, col: C3, col2: C3, o: { a?: number; rot?: number; p1?: number; p2?: number; p3?: number; e0?: number; e3?: number; inten?: number; bias?: number; flip?: boolean; floor?: boolean } = {}) {
  const cam = out.cam;
  const sx = cam.sx(x), sy = cam.sy(z, y);
  if (ATAN_KINDS.has(kind)) { w = even(w); h = even(h); }
  if (w < 1 || h < 1) return;
  (layer === 'add' ? out.add : out.fx).push({
    i: {
      x: Math.round(sx - w / 2), y: Math.round(sy - h / 2), w: Math.round(w), h: Math.round(h), kind,
      col: [col[0], col[1], col[2], o.a ?? 1], col2: [col2[0], col2[1], col2[2], 1], rot: o.rot ?? 0, flip: o.flip,
      p1: o.p1 ?? 0, p2: o.p2 ?? 0, p3: o.p3 ?? 0, e0: o.e0 ?? 0, e3: o.e3 ?? 0, inten: o.inten ?? 1.5, depth: o.floor ? 0.978 : cam.depth(z, 45 + (o.bias ?? 0)),
    },
  });
}

/** a screen-space line segment between two world points as a rotated quad */
export function line(out: FxOut, layer: 'fx' | 'add', a: P3, b: P3, thick: number, col: C3, o: { inten?: number; a?: number; bias?: number; kind?: number; col2?: C3; p1?: number; p2?: number; e3?: number } = {}) {
  const len = slen(a, b);
  if (len < 0.5) return;
  const m = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2, y: (a.y + b.y) / 2 };
  quad(out, layer, o.kind ?? Kind.Square, m.x, m.z, m.y, Math.max(1, len + 1), thick, col, o.col2 ?? col, { rot: sang(a, b), inten: o.inten, a: o.a, bias: o.bias, p1: o.p1, p2: o.p2, e3: o.e3 });
}

/**
 * Crisp pixel lightning between two world points: a jagged polyline (seeded,
 * re-rolled every `rate` seconds) drawn as a white-hot core over a coloured halo,
 * with optional forks.
 */
export function bolt(out: FxOut, a: P3, b: P3, seed: number, t: number, o: { col: C3; col2: C3; jag?: number; segs?: number; rate?: number; core?: number; halo?: number; forks?: number; inten?: number; a?: number; bias?: number } ) {
  const segs = o.segs ?? Math.max(3, Math.round(slen(a, b) / 7));
  const roll = Math.floor(t / (o.rate ?? 0.05));
  const jag = o.jag ?? 0.25;
  const L = Math.hypot(b.x - a.x, b.z - a.z, b.y - a.y);
  // perpendicular in screen-ish space: offset x and y
  const ang = sang(a, b);
  const nx = -Math.sin(ang), ny = Math.cos(ang); // screen normal
  const pts: P3[] = [a];
  for (let i = 1; i < segs; i++) {
    const f = i / segs;
    const off = (h1(seed * 131 + roll * 17 + i * 7) - 0.5) * 2 * jag * L * Math.sin(Math.PI * f) * 0.9 + (h1(seed + i * 3 + roll) - 0.5) * jag * 0.3;
    pts.push({ x: a.x + (b.x - a.x) * f + nx * off, z: a.z + (b.z - a.z) * f, y: a.y + (b.y - a.y) * f - ny * off / HEIGHT * 0.9 });
  }
  pts.push(b);
  const inten = (o.inten ?? 1.8) * 0.68;
  for (let i = 0; i < pts.length - 1; i++) {
    line(out, 'add', pts[i], pts[i + 1], o.halo ?? 3, o.col2, { inten: inten * 0.42, a: o.a, bias: o.bias });
    line(out, 'add', pts[i], pts[i + 1], o.core ?? 1, mixc(o.col, WHITE, 0.6), { inten, a: o.a, bias: (o.bias ?? 0) + 1 });
  }
  const forks = o.forks ?? 0;
  for (let f = 0; f < forks; f++) {
    const i = 1 + Math.floor(h1(seed * 7 + f * 13 + roll) * (pts.length - 2));
    const p = pts[i];
    const fl = L * (0.15 + 0.15 * h1(seed + f + roll * 3));
    const fa = (h1(seed * 3 + f * 29 + roll) - 0.5) * 2.2;
    const q = { x: p.x + Math.cos(fa) * fl * 0.6 + (b.x - a.x) * 0.1, z: p.z, y: p.y + Math.sin(fa) * fl * 0.6 };
    line(out, 'add', p, q, 1, o.col, { inten: inten * 0.8, a: o.a, bias: o.bias });
  }
}

// ------------------------------------------------------------------ choreography helpers

/** a single sprite with per-k parameters */
export function sprFx(c: FxCtx, name: string, life: number, f: (k: number, t: number) => ({ x: number; z: number; y: number } & SprOpts) | null, delay = 0) {
  const S = sheet(c);
  if (!S) return;
  const r = S.r[name];
  if (!r) return;
  let t = -delay;
  c.vfx.run({
    life: life + delay,
    update: (dt) => { t += dt; },
    draw: (out) => {
      if (t < 0) return;
      const k = clamp01(t / life);
      const o = f(k, t);
      if (o) drawSpr(out, S.tex, r, o.x, o.z, o.y, o);
    },
  });
}

export interface Chunk { x: number; z: number; y: number; vx: number; vz: number; vy: number; name: string; spin: number; life: number }

/** ballistic sprite debris (rocks, ice, crystal shards) that bounce and settle */
export function debris(c: FxCtx, x: number, z: number, y: number, names: string[], n: number, o: { speed?: [number, number]; up?: [number, number]; life?: [number, number]; grav?: number; dir?: number; spread?: number; inten?: number; layer?: 'fx' | 'add'; delay?: number; col?: C3 } = {}) {
  const S = sheet(c);
  if (!S) return;
  const R = c.vfx.rand;
  const parts: Chunk[] = [];
  for (let i = 0; i < n; i++) {
    const a = o.dir !== undefined ? o.dir + (R() - 0.5) * (o.spread ?? 1) : R() * Math.PI * 2;
    const sp = (o.speed?.[0] ?? 0.8) + R() * ((o.speed?.[1] ?? 2.2) - (o.speed?.[0] ?? 0.8));
    parts.push({ x: x + Math.cos(a) * 0.1, z: z + Math.sin(a) * 0.1, y, vx: Math.cos(a) * sp, vz: Math.sin(a) * sp, vy: (o.up?.[0] ?? 2) + R() * ((o.up?.[1] ?? 4) - (o.up?.[0] ?? 2)), name: names[i % names.length], spin: R() < 0.5 ? 1 : 0, life: (o.life?.[0] ?? 0.5) + R() * ((o.life?.[1] ?? 0.9) - (o.life?.[0] ?? 0.5)) });
  }
  const g = o.grav ?? 14;
  let t = -(o.delay ?? 0);
  const maxL = Math.max(...parts.map((p) => p.life));
  c.vfx.run({
    life: maxL + (o.delay ?? 0),
    update: (dt) => {
      t += dt;
      if (t < 0) return;
      for (const p of parts) {
        p.vy -= g * dt;
        p.x += p.vx * dt; p.z += p.vz * dt; p.y += p.vy * dt;
        if (p.y < 0) { p.y = 0; p.vy *= -0.35; p.vx *= 0.5; p.vz *= 0.5; }
      }
    },
    draw: (out) => {
      if (t < 0) return;
      for (const p of parts) {
        if (t > p.life) continue;
        const r = S.r[p.name];
        if (!r) continue;
        const fade = t > p.life - 0.15 ? (p.life - t) / 0.15 : 1;
        drawSpr(out, S.tex, r, p.x, p.z, p.y, { anchor: 'center', flip: p.spin > 0 && Math.floor(t * 12) % 2 === 0, alpha: fade, inten: o.inten ?? 1, layer: o.layer, col: o.col });
      }
    },
  });
}

/** flat expanding shock ring on the ground (band capped at ~8 px so big rings stay crisp) */
export function groundRing(c: FxCtx, x: number, z: number, col: C3, col2: C3, size: number, life: number, o: { delay?: number; thick?: number; from?: number; inten?: number; layer?: 'add' | 'ground' } = {}) {
  shape(c, { kind: Kind.Shock, layer: o.layer ?? 'add', flat: true, x, z, y: 0.02, w: E.lerp(size * (o.from ?? 0.25), size, E.out), p1: Math.min(o.thick ?? 0.18, 16 / size), p2: E.lerp(0, 1, E.in), col, col2, life, delay: o.delay, inten: o.inten ?? 1.3, e3: x * 3.1 + z });
}

export function dust(c: FxCtx, x: number, z: number, n: number, o: { inten?: number; col?: C3; size?: [number, number]; speed?: [number, number]; radius?: number; delay?: number; up?: [number, number]; life?: [number, number] } = {}) {
  const col = o.col ?? [0.78, 0.7, 0.6];
  c.vfx.burst({ x, z, y: 0.1, n, speed: o.speed ?? [0.6, 1.8], up: o.up ?? [0.2, 0.8], life: o.life ?? [0.35, 0.75], size: o.size ?? [3, 6], colors: [col, mixc(col, [0.42, 0.4, 0.44], 0.5)], kind: 'smoke', drag: 4, additive: false, radius: o.radius ?? 0.15, delay: o.delay, inten: o.inten ?? 0.8 });
}

/** run a callback after `delay` seconds of battle time */
export function later(c: FxCtx, delay: number, fn: () => void) {
  let t = 0, done = false;
  c.vfx.run({ life: delay + 0.25, update: (dt) => { t += dt; if (!done && t >= delay) { done = true; fn(); } } });
}

/** is the unit alive right now */
export const alive = (c: FxCtx, uid: number) => !!c.battle?.byId.get(uid)?.alive;
