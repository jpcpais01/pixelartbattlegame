/**
 * Shared helpers for the legendary-B cinematics (starfall, phoenix, chrono,
 * leviathan): timeline cues, baked sheet drawing, sim-event watching, depth
 * layering conventions and hero-frame lookup for afterimages.
 *
 * Depth conventions (the fx pass is depth-tested against the G-buffer):
 *   SKY_DEPTH    0.999 — only shows where the sky is visible (behind the arena)
 *   UNDER_UNITS  0.98  — over the arena floor, under units/shadows
 *   cam.depth(z) — sorted with the units like any world object
 *   TOP          0.01  — over everything world-side
 */
import { Kind, type DrawItem } from '../../../render/renderer';
import { PPU, GROUND, HEIGHT, type Cam } from '../../../render/proj';
import { sheet, dirFor, dirCount, frameOf, hasSheet } from '../../../render/sprites';
import type { FrameRect } from '../../../render/spriteTypes';
import type { Tex } from '../../../render/gl';
import type { C3, FxOut } from '../../vfx';
import type { FxCtx } from '../api';
import type { SimEvent } from '../../../sim/battle';

export const SKY_DEPTH = 0.999;
export const UNDER_UNITS = 0.98;
export const TOP = 0.01;
export { PPU, GROUND, HEIGHT, Kind };

export const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
/** 0..1 progress of t through [a, b] */
export const seg = (t: number, a: number, b: number) => clamp01((t - a) / Math.max(1e-6, b - a));
export const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
export const smooth = (k: number) => k * k * (3 - 2 * k);
export const outCubic = (k: number) => 1 - Math.pow(1 - k, 3);
export const inCubic = (k: number) => k * k * k;
/** 1 inside [a+fi, b-fo], ramps at both ends */
export const env = (t: number, a: number, b: number, fi: number, fo: number) => Math.min(seg(t, a, a + fi), 1 - seg(t, b - fo, b));
export const rgb = (h: string): C3 => {
  const n = parseInt(h.replace('#', ''), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
};
export const hash = (i: number, s = 0) => {
  const x = Math.sin(i * 127.1 + s * 311.7) * 43758.5453;
  return x - Math.floor(x);
};

/** one-shot cues on a real-time timeline */
export class Cues {
  private done = new Set<string>();
  at(t: number, when: number, key: string, fn: () => void) {
    if (t >= when && !this.done.has(key)) {
      this.done.add(key);
      fn();
    }
  }
  has(key: string) {
    return this.done.has(key);
  }
  mark(key: string) {
    this.done.add(key);
  }
}

/** watches new sim events from the moment it is created */
export class EvWatch {
  idx: number;
  constructor(c: FxCtx) {
    this.idx = c.battle.events.length;
  }
  poll(c: FxCtx, fn: (e: SimEvent) => void) {
    const evs = c.battle.events;
    for (; this.idx < evs.length; this.idx++) fn(evs[this.idx]);
  }
}

// ------------------------------------------------------------------ baked sheets

export interface SheetMeta {
  size: [number, number];
  anims: Record<string, FrameRect[]>;
}

export interface Sheet {
  tex: Tex;
  nrm: Tex | null;
  meta: SheetMeta;
}

export const ART = '/art/fx/legendaryB/';
export const sheetAssets = (...names: string[]) => names.flatMap((n) => [`${ART}${n}.png`, `${ART}${n}_n.png`, `${ART}${n}.json`]);

export function getSheet(c: FxCtx, name: string): Sheet | null {
  const tex = c.tex(`${ART}${name}.png`);
  const meta = c.json<SheetMeta>(`${ART}${name}.json`);
  if (!tex || !meta) return null;
  return { tex, nrm: c.tex(`${ART}${name}_n.png`), meta };
}

export interface SpriteOpts {
  layer: 'geo' | 'fx' | 'add';
  depth: number;
  /** integer-ish upscale (1 = native pixels) */
  scale?: number;
  sy?: number;
  flip?: boolean;
  col?: [number, number, number, number];
  /** solid colour overlay (rgb, amount) */
  flash?: [number, number, number, number];
  inten?: number;
  rot?: number;
  /** emissive boost for geo items */
  emis?: number;
}

/** draw frame `rect` anchored at internal pixel (ax, ay) */
export function drawFrame(out: FxOut, s: Sheet, rect: FrameRect, ax: number, ay: number, o: SpriteOpts) {
  if (o.inten !== undefined && o.inten <= 0.002) return;
  const sc = o.scale ?? 1, scy = o.sy ?? sc;
  const w = rect[2] * sc, h = rect[3] * scy;
  const ox = o.flip ? -(rect[2] + rect[4]) * sc : rect[4] * sc;
  const item: DrawItem = {
    tex: s.tex,
    ntex: o.layer === 'geo' ? s.nrm ?? undefined : undefined,
    i: {
      x: Math.round(ax + ox), y: Math.round(ay + rect[5] * scy), w: Math.round(w), h: Math.round(h),
      u: rect[0], v: rect[1], uw: rect[2], vh: rect[3], flip: o.flip,
      col: o.col ?? [1, 1, 1, 1], col2: o.flash ?? [1, 1, 1, 0], depth: o.depth, inten: o.inten ?? 1, rot: o.rot ?? 0, e0: o.emis ?? 0,
    },
  };
  (o.layer === 'geo' ? out.geo : o.layer === 'fx' ? out.fx : out.add).push(item);
}

export function frameAt(s: Sheet, anim: string, k: number, loop: boolean): FrameRect | null {
  const fr = s.meta.anims[anim];
  if (!fr?.length) return null;
  const n = fr.length;
  const i = loop ? Math.floor((((k % 1) + 1) % 1) * n) % n : Math.min(n - 1, Math.max(0, Math.floor(k * n)));
  return fr[i];
}

// ------------------------------------------------------------------ raw pixel helpers

export function quad(list: DrawItem[], x: number, y: number, w: number, h: number, col: C3, depth: number, o: { a?: number; inten?: number; rot?: number; kind?: number; col2?: C3; p1?: number; p2?: number; p3?: number; e0?: number; e3?: number } = {}) {
  if (w < 0.5 || h < 0.5) return;
  // NB the shaders treat inten <= 0 as the default 1.0, so a faded-out item must be skipped
  if (o.inten !== undefined && o.inten <= 0.002) return;
  const c2 = o.col2 ?? col;
  list.push({ i: { x: Math.round(x), y: Math.round(y), w: Math.max(1, Math.round(w)), h: Math.max(1, Math.round(h)), kind: o.kind ?? Kind.Square, col: [col[0], col[1], col[2], o.a ?? 1], col2: [c2[0], c2[1], c2[2], 1], depth, inten: o.inten ?? 1, rot: o.rot ?? 0, p1: o.p1 ?? 0, p2: o.p2 ?? 0, p3: o.p3 ?? 0, e0: o.e0 ?? 0, e3: o.e3 ?? 0 } });
}

/** a 1-2px pixel line between two internal-pixel points */
export function line(list: DrawItem[], x0: number, y0: number, x1: number, y1: number, col: C3, depth: number, o: { w?: number; a?: number; inten?: number } = {}) {
  const dx = x1 - x0, dy = y1 - y0;
  const len = Math.hypot(dx, dy);
  if (len < 0.5) return;
  if (o.inten !== undefined && o.inten <= 0.002) return;
  const w = o.w ?? 1;
  list.push({ i: { x: Math.round((x0 + x1) / 2 - len / 2), y: Math.round((y0 + y1) / 2 - w / 2), w: Math.round(len), h: w, kind: Kind.Square, col: [col[0], col[1], col[2], o.a ?? 1], rot: Math.atan2(dy, dx), depth, inten: o.inten ?? 1 } });
}

/** internal-pixel screen position of a world point */
export const scr = (cam: Cam, x: number, z: number, y = 0): [number, number] => [cam.sx(x), cam.sy(z, y)];
/** world height y that puts a point at (x, z) onto screen row `py` */
export const yForScreen = (cam: Cam, z: number, py: number) => (cam.sy(z, 0) - py) / (PPU * HEIGHT);
/** letterbox bar height (internal px) when fully in */
export const letterH = (cam: Cam) => Math.ceil(cam.ih * 0.14);

// ------------------------------------------------------------------ unit helpers

export function aliveFoes(c: FxCtx, team: number) {
  return c.battle.units.filter((u) => u.alive && u.team !== team);
}
export function centroid(us: { x: number; z: number }[], fb: { x: number; z: number }) {
  if (!us.length) return { ...fb };
  let x = 0, z = 0;
  for (const u of us) { x += u.x; z += u.z; }
  return { x: x / us.length, z: z / us.length };
}

/**
 * Approximate the frame the stage is showing for a (non-frozen) unit, for
 * afterimages / silhouettes. Mirrors Stage.battleUnits' animation choice.
 */
export function unitFrame(c: FxCtx, uid: number): { tex: Tex; rect: FrameRect; flip: boolean; x: number; z: number; y: number } | null {
  const u = c.battle.byId.get(uid);
  if (!u || !hasSheet(u.hero)) return null;
  const p = c.pos(uid);
  if (!p) return null;
  const sh = sheet(u.hero);
  if (!sh.color) return null;
  const tex = sh.color;
  const { d, flip } = dirFor(u.fx, u.fz, dirCount(sh.meta));
  const T = c.battle.tick;
  let anim = 'idle', animT = (c.time * 1.1) % 1;
  if (u.action) {
    const a = u.action;
    anim = a.slot === 'attack' ? 'attack' : a.slot === 'cast' ? 'cast' : 'special';
    animT = Math.max(0, Math.min(0.999, (T - a.start) / Math.max(1, a.end - a.start)));
  } else if (u.motion && T < u.motion.end && u.motion.kind === 'walk') {
    anim = 'run';
    animT = (c.time * 1.6) % 1;
  }
  if (!sh.meta.anims[anim]) anim = 'idle';
  return { tex, rect: frameOf(sh.meta, anim, d, animT), flip, x: p.x, z: p.z, y: p.y };
}

/** draw a unit frame as a solid-colour silhouette (afterimage / glow cutout) */
export function silhouette(out: FxOut, cam: Cam, f: NonNullable<ReturnType<typeof unitFrame>>, col: C3, o: { layer?: 'fx' | 'add'; a?: number; inten?: number; depthBias?: number; dx?: number; dy?: number; scale?: number } = {}) {
  if (o.inten !== undefined && o.inten <= 0.002) return;
  const sx = Math.round(cam.sx(f.x) + (o.dx ?? 0)), sy = Math.round(cam.sy(f.z, f.y) + (o.dy ?? 0));
  const r = f.rect, sc = o.scale ?? 1;
  const ox = f.flip ? -(r[2] + r[4]) : r[4];
  (o.layer === 'fx' ? out.fx : out.add).push({
    tex: f.tex,
    keep: true,
    i: { x: Math.round(sx + ox * sc), y: Math.round(sy + r[5] * sc), w: Math.round(r[2] * sc), h: Math.round(r[3] * sc), u: r[0], v: r[1], uw: r[2], vh: r[3], flip: f.flip, col: [1, 1, 1, o.a ?? 1], col2: [col[0], col[1], col[2], 1], depth: cam.depth(f.z, o.depthBias ?? 0), inten: o.inten ?? 1 },
  });
}

/** small deterministic star field generator for sky layers */
export function stars(n: number, seed: number, w: number, y0: number, y1: number) {
  return Array.from({ length: n }, (_, i) => ({ x: hash(i, seed) * w, y: y0 + hash(i, seed + 1) * (y1 - y0), b: hash(i, seed + 2), ph: hash(i, seed + 3) * 6.28 }));
}
