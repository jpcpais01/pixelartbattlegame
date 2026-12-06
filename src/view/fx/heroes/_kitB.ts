/**
 * Shared helpers for the B-set hero effects (Lirael, Seren, Oakheart, Sol,
 * Astra). Files starting with "_" are skipped by the fx registry.
 */
import { Kind, type DrawItem } from '../../../render/renderer';
import { GROUND, HEIGHT, OPPU as PPU } from '../../../render/proj';
import type { Tex } from '../../../render/gl';
import { E, hexc, mixc, type C3, type FxOut, type Layer, type Num, ev } from '../../vfx';
import type { FxCtx, P3 } from '../api';
import { DT } from '../../../sim/battle';

export { Kind, E, hexc, mixc, GROUND, HEIGHT, PPU, DT };
export type { C3, FxOut, FxCtx, P3 };

export const WHITE: C3 = [1, 1, 1];
export const BLACK: C3 = [0, 0, 0];

/** visual radius (units) of an n-hex area around a cell centre */
export const hexR = (r: number) => r * 1.1 + 0.5;

export const chest = (c: FxCtx, uid: number): P3 | null => {
  const p = c.pos(uid);
  if (!p) return null;
  return c.point(uid, 'chest') ?? { x: p.x, z: p.z, y: p.y + 0.9 };
};
export const head = (c: FxCtx, uid: number): P3 | null => {
  const p = c.pos(uid);
  if (!p) return null;
  const h = c.point(uid, 'head');
  return h ?? { x: p.x, z: p.z, y: p.y + 1.6 };
};
export const pt = (c: FxCtx, uid: number, name: string): P3 | null => (c.pos(uid) ? c.point(uid, name) : null);

/** screen-space angle from a to b (radians, y down) */
export const sAng = (a: P3, b: P3) => Math.atan2((b.z - a.z) * GROUND - (b.y - a.y) * HEIGHT, b.x - a.x);
/** screen-space length in art px between two world points */
export const sLen = (a: P3, b: P3) => Math.hypot((b.x - a.x) * PPU, ((b.z - a.z) * GROUND - (b.y - a.y) * HEIGHT) * PPU);
export const lerpP = (a: P3, b: P3, t: number): P3 => ({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, y: a.y + (b.y - a.y) * t });

/** deterministic-ish hash for per-event variety */
export const h1 = (n: number) => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};

/** colour ramp sampler: t in 0..1 over a list of colours (linear) */
export function ramp(cols: C3[], t: number): C3 {
  const k = Math.max(0, Math.min(0.9999, t)) * (cols.length - 1);
  const i = Math.floor(k);
  return mixc(cols[i], cols[Math.min(cols.length - 1, i + 1)], k - i);
}

/** a beam between two world points */
export function beam(c: FxCtx, a: P3, b: P3, o: { col: C3; col2: C3; h: Num; life: number; delay?: number; alpha?: Num; inten?: Num; noise?: number; kind?: number; p1?: Num; e3?: number; layer?: Layer; pad?: number }) {
  c.vfx.shape({
    kind: o.kind ?? Kind.Beam, layer: o.layer ?? 'add', x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 + 0.01, y: (a.y + b.y) / 2,
    w: sLen(a, b) + (o.pad ?? 6), h: o.h, rot: sAng(a, b), col: o.col, col2: o.col2, p1: o.p1, p2: o.noise ?? 0.4,
    alpha: o.alpha, inten: o.inten ?? 1.8, life: o.life, delay: o.delay, e3: o.e3,
  });
}

/** expanding ground shock ring */
export function ring(c: FxCtx, x: number, z: number, col: C3, col2: C3, size: number, life: number, o: { delay?: number; thick?: number; from?: number; layer?: Layer; inten?: number; y?: number } = {}) {
  c.vfx.shape({ kind: Kind.Shock, layer: o.layer ?? 'add', flat: true, x, z, y: o.y ?? 0.02, w: E.lerp(size * (o.from ?? 0.25), size, E.out), p1: o.thick ?? 0.18, p2: E.lerp(0, 1, E.in), col, col2, life, delay: o.delay, inten: o.inten ?? 1.6, e3: x * 3.1 + z * 1.7 });
}

/** flat glowing ground disc light pool (additive) */
export function pool(c: FxCtx, x: number, z: number, col: C3, col2: C3, size: Num, life: number, o: { delay?: number; alpha?: Num; inten?: Num; follow?: number } = {}) {
  c.vfx.shape({ kind: Kind.Glow, layer: 'add', flat: true, follow: o.follow, x, z, y: 0.02, w: size, col, col2, p1: 1.2, alpha: o.alpha ?? E.fadeOut(0.3), inten: o.inten ?? 0.9, life, delay: o.delay, depthBias: -30 });
}

export function puff(c: FxCtx, x: number, z: number, n: number, col: C3 = [0.78, 0.72, 0.66], size: [number, number] = [3, 6], o: { y?: number; speed?: [number, number]; delay?: number; radius?: number; life?: [number, number]; up?: [number, number] } = {}) {
  c.vfx.burst({ x, z, y: o.y ?? 0.12, n, speed: o.speed ?? [0.6, 1.6], up: o.up ?? [0.2, 0.7], life: o.life ?? [0.35, 0.7], size, colors: [col, mixc(col, [0.35, 0.33, 0.36], 0.5)], kind: 'smoke', drag: 4, additive: false, radius: o.radius ?? 0.15, delay: o.delay });
}

/** run fn every `every` seconds for `life` seconds (first call immediately) */
export function repeatFx(c: FxCtx, life: number, every: number, fn: (i: number, t: number) => void, delay = 0) {
  let acc = every, i = 0, t = -delay;
  c.vfx.run({
    life: life + delay,
    update: (dt) => {
      t += dt;
      if (t < 0) return;
      acc += dt;
      while (acc >= every) { acc -= every; fn(i++, t); }
    },
  });
}

/** schedule a one-shot callback after `delay` seconds of (scaled) effect time */
export function after(c: FxCtx, delay: number, fn: () => void) {
  let done = false, t = 0;
  c.vfx.run({ life: delay + 0.5, update: (dt) => { t += dt; if (!done && t >= delay) { done = true; fn(); } } });
}

/** push a raw draw item at a world point (for sprites, mirrored shapes, per-frame idle draws) */
export function put(out: FxOut, layer: 'add' | 'fx', kind: number, x: number, z: number, y: number, w: number, h: number, col: C3, col2: C3, o: { a?: number; rot?: number; p1?: number; p2?: number; p3?: number; e0?: number; e3?: number; inten?: number; bias?: number; tex?: Tex; uv?: [number, number, number, number]; flip?: boolean; c2a?: number } = {}) {
  const cam = out.cam;
  const sx = cam.sx(x), sy = cam.sy(z, y);
  const aw = Math.abs(w), ah = Math.abs(h);
  if (aw < 1 || ah < 1) return;
  const item: DrawItem = {
    tex: o.tex,
    i: {
      x: Math.round(sx - aw / 2), y: Math.round(sy - ah / 2), w: Math.round(w), h: Math.round(h), kind,
      col: [col[0], col[1], col[2], o.a ?? 1], col2: [col2[0], col2[1], col2[2], o.c2a ?? (kind === 0 ? 0 : 1)], rot: o.rot ?? 0,
      p1: o.p1 ?? 0, p2: o.p2 ?? 0, p3: o.p3 ?? 0, e0: o.e0 ?? 0, e3: o.e3 ?? 0, inten: o.inten ?? 1.5, depth: cam.depth(z, 45 + (o.bias ?? 0)),
      flip: o.flip,
      ...(o.uv ? { u: o.uv[0], v: o.uv[1], uw: o.uv[2], vh: o.uv[3] } : {}),
    },
  };
  (layer === 'add' ? out.add : out.fx).push(item);
}

/** a scripted shape that supports mirroring (negative height) and sprites with true colours */
export function shape2(c: FxCtx, o: {
  kind: number; layer?: 'add' | 'fx'; x: Num; z: Num; y?: Num; follow?: number; w: Num; h?: Num; rot?: Num; mirror?: boolean;
  col: C3 | ((k: number) => C3); col2?: C3 | ((k: number) => C3); alpha?: Num; inten?: Num; p1?: Num; p2?: Num; p3?: Num; e0?: Num; e3?: Num;
  life: number; delay?: number; flat?: boolean; bias?: number; tex?: Tex | null; uv?: [number, number, number, number] | ((k: number) => [number, number, number, number]); flip?: boolean; c2a?: Num;
}) {
  let t = -(o.delay ?? 0);
  c.vfx.run({
    life: o.life + (o.delay ?? 0),
    update: (dt) => { t += dt; },
    draw: (out) => {
      if (t < 0) return;
      const k = Math.min(1, t / o.life);
      let x = ev(o.x, k), z = ev(o.z, k), y = ev(o.y ?? 0, k);
      if (o.follow !== undefined) {
        const p = c.pos(o.follow);
        if (p) { x += p.x; z += p.z; y += p.y; }
      }
      const w = ev(o.w, k);
      let h = o.h !== undefined ? ev(o.h, k) : o.flat ? w * GROUND : w;
      if (o.mirror) h = -h;
      const a = ev(o.alpha ?? 1, k);
      if (a <= 0.01) return;
      const col = typeof o.col === 'function' ? o.col(k) : o.col;
      const col2 = o.col2 ? (typeof o.col2 === 'function' ? o.col2(k) : o.col2) : col;
      const uv = typeof o.uv === 'function' ? o.uv(k) : o.uv;
      if (o.kind === 0 && !o.tex) return;
      put(out, o.layer ?? 'add', o.kind, x, z, y, w, h, col, col2, {
        a, rot: ev(o.rot ?? 0, k), p1: ev(o.p1 ?? 0, k), p2: ev(o.p2 ?? 0, k), p3: ev(o.p3 ?? 0, k), e0: ev(o.e0 ?? 0, k), e3: ev(o.e3 ?? 0, k),
        inten: ev(o.inten ?? 1.5, k), bias: o.bias, tex: o.tex ?? undefined, uv, flip: o.flip, c2a: o.c2a !== undefined ? ev(o.c2a, k) : undefined,
      });
    },
  });
}

/** a crescent slash whose arc passes through point p, sweeping across angle `ang` (screen radians). */
export function crescent(c: FxCtx, p: P3, ang: number, o: { r: number; span?: number; thick?: number; col: C3; col2: C3; life: number; delay?: number; mirror?: boolean; inten?: number; layer?: 'add' | 'fx'; bias?: number }) {
  // centre of the circle sits "behind" the arc along -ang (screen space)
  const rpx = o.r;
  const cx = p.x - (Math.cos(ang) * rpx) / PPU;
  const cy = (Math.sin(ang) * rpx) / PPU; // screen-down offset in units
  // move centre in screen y by -cy: express as a height change (y) so ground z stays put for depth
  shape2(c, {
    kind: Kind.Slash, layer: o.layer ?? 'add', x: cx, z: p.z, y: p.y + cy / HEIGHT, w: rpx * 2, rot: ang, mirror: o.mirror,
    p1: E.lerp(0.05, 1, E.out), p2: o.span ?? 1.6, e0: o.thick ?? 0.3, col: o.col, col2: o.col2, life: o.life, delay: o.delay, inten: o.inten ?? 1.35, bias: o.bias ?? 250,
  });
}

/** sprite atlas helper: frames are [x,y,w,h] in the sheet */
export interface Atlas {
  tex: Tex;
  fr: Record<string, [number, number, number, number][]>;
}
export function atlas(c: FxCtx, png: string, json: string): Atlas | null {
  const tex = c.tex(png);
  const fr = c.json<Record<string, [number, number, number, number][]>>(json);
  return tex && fr ? { tex, fr } : null;
}
/** draw an atlas frame at a world point (true colours; col multiplies; flash toward col2 by c2a) */
export function sprite(out: FxOut, A: Atlas, name: string, f: number, x: number, z: number, y: number, o: { layer?: 'add' | 'fx'; scale?: number; col?: C3; inten?: number; a?: number; rot?: number; flip?: boolean; bias?: number; flash?: C3; flashA?: number; anchor?: 'center' | 'bottom' } = {}) {
  const frames = A.fr[name];
  if (!frames || !frames.length) return;
  const r = frames[Math.max(0, Math.min(frames.length - 1, Math.floor(f)))];
  const s = o.scale ?? 1;
  const w = r[2] * s, h = r[3] * s;
  // bottom anchor: lift by half height (screen px -> height units)
  const yy = o.anchor === 'bottom' ? y + h / 2 / (PPU * HEIGHT) : y;
  put(out, o.layer ?? 'fx', 0, x, z, yy, w, h, o.col ?? WHITE, o.flash ?? WHITE, { tex: A.tex, uv: r, a: o.a, rot: o.rot, flip: o.flip, inten: o.inten ?? 1, bias: o.bias, c2a: o.flashA ?? 0 });
}

/** n particles spawned on a ring of radius R that travel inward to (x,z) over `life` (optionally rising to yTo) */
export function converge(c: FxCtx, x: number, z: number, y: number, R: number, n: number, life: number, colors: C3[], o: { kind?: 'square' | 'spark' | 'glow' | 'ember' | 'shard' | 'petal' | 'smoke' | 'star'; size?: [number, number]; swirl?: number; yTo?: number; inten?: number; delay?: number; seed?: number; additive?: boolean } = {}) {
  const yTo = o.yTo ?? y;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + h1(i + (o.seed ?? x * 7 + z * 3)) * 0.6;
    const r = R * (0.75 + 0.25 * h1(i * 3.3 + 1));
    const l = life * (0.85 + 0.15 * h1(i * 1.7));
    const v = r / l;
    const sw = o.swirl ?? 0;
    c.vfx.burst({
      x: x + Math.cos(a) * r, z: z + Math.sin(a) * r, y, n: 1, speed: [v, v], dir: a + Math.PI + sw, spread: 0, up: [(yTo - y) / l, (yTo - y) / l],
      life: [l, l], size: o.size ?? [1, 2], colors, kind: o.kind ?? 'glow', inten: o.inten ?? 1.8, delay: o.delay, additive: o.additive,
    });
  }
}

/** per-unit counters for attack variety on kits without attackVariant */
const counters = new Map<string, number>();
export function nextCount(key: string, uid: number) {
  const k = key + uid;
  const n = (counters.get(k) ?? -1) + 1;
  counters.set(k, n);
  return n;
}
