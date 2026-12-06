/**
 * Shared helpers for the legendary cinematics: live camera direction
 * (per-frame zoom + true camera pans), painted set-piece sprites (atlases from
 * tools/pix2/props, drawn 1:1), sim-tick sync, sim-event watching and a few
 * timeline utilities. `_`-prefixed: ignored by the registry.
 *
 * Depth conventions (the fx pass is depth-tested against the G-buffer):
 *   SKY_DEPTH 0.999 only shows where the sky is visible; UNDER_UNITS 0.98 over
 *   the floor, under units; cam.depth(z) sorted with units; TOP 0.01 over all.
 */
import { Kind, type DrawItem, type RGBA } from '../../../render/renderer';
import { PPU, GROUND, HEIGHT } from '../../../render/proj';
import type { Tex } from '../../../render/gl';
import type { C3, FxOut } from '../../vfx';
import type { FxCtx, LegEv } from '../api';
import { DT } from '../../../sim/battle';

export { Kind, PPU, GROUND, HEIGHT, DT };
export const SKY_DEPTH = 0.999;
export const UNDER_UNITS = 0.98;
export const TOP = 0.01;

/** watches new sim events from the moment it is created */
export class EvWatch {
  idx: number;
  constructor(c: FxCtx) {
    this.idx = c.battle.events.length;
  }
  poll(c: FxCtx, fn: (e: (typeof c.battle.events)[number]) => void) {
    const evs = c.battle.events;
    for (; this.idx < evs.length; this.idx++) fn(evs[this.idx]);
  }
}
export type { DrawItem, RGBA };

export const ART = '/art/fx/legendaryC/';
export const assetsOf = (...names: string[]) => names.flatMap((n) => [`${ART}${n}.png`, `${ART}${n}_n.png`, `${ART}${n}.json`]);

export const clamp = (v: number, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
export const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
/** 0..1 progress of t through [a, b] */
export const seg = (t: number, a: number, b: number) => clamp((t - a) / Math.max(1e-6, b - a));
export const sstep = (k: number) => k * k * (3 - 2 * k);
export const mix3 = (a: C3, b: C3, k: number): C3 => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
export const hx = (h: string): C3 => {
  const n = parseInt(h.replace('#', ''), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
};

// ------------------------------------------------------------------ atlases

export interface Atlas {
  color: Tex;
  nrm: Tex | null;
  frames: Record<string, number[]>;
}

export function atlas(c: FxCtx, name: string): Atlas | null {
  const color = c.tex(`${ART}${name}.png`);
  const meta = c.json<{ frames: Record<string, number[]> }>(`${ART}${name}.json`);
  if (!color || !meta) return null;
  return { color, nrm: c.tex(`${ART}${name}_n.png`), frames: meta.frames };
}

export interface SpriteOpts {
  layer: 'geo' | 'fx' | 'add';
  /** tint (multiplies the texel) + alpha (ordered-dither fade) */
  col?: RGBA;
  /** flat colour mixed over the sprite by its alpha (silhouette flash) */
  col2?: RGBA;
  flip?: boolean;
  depth?: number;
  inten?: number;
  /** geo layer: minimum emissive (keeps it glowing under darkened ambient) */
  emis?: number;
  /** crop this many pixels off the bottom (e.g. a blade buried in the ground) */
  cropBottom?: number;
  /** crop this many pixels off the top */
  cropTop?: number;
}

/** draw an atlas frame with its anchor at internal pixel (sx, sy) */
export function sprite(out: FxOut, a: Atlas, key: string, sx: number, sy: number, o: SpriteOpts): boolean {
  const f = a.frames[key];
  if (!f) return false;
  const [u, v, w, h0, ox, oy] = f;
  const cb = Math.max(0, Math.round(o.cropBottom ?? 0));
  const ct = Math.max(0, Math.round(o.cropTop ?? 0));
  const h = h0 - cb - ct;
  if (h <= 0) return false;
  const x = Math.round(sx + (o.flip ? -(w + ox) : ox));
  const y = Math.round(sy + oy + ct);
  const it: DrawItem = {
    keep: true,
    tex: a.color,
    ntex: o.layer === 'geo' ? a.nrm ?? undefined : undefined,
    i: {
      x, y, w, h, u, v: v + ct, uw: w, vh: h, flip: o.flip,
      col: o.col ?? [1, 1, 1, 1], col2: o.col2 ?? [1, 1, 1, 0],
      depth: o.depth ?? 0.03, inten: o.inten ?? 1, e0: o.emis ?? 0,
    },
  };
  (o.layer === 'geo' ? out.geo : o.layer === 'fx' ? out.fx : out.add).push(it);
  return true;
}

/** world -> internal screen px */
export const scr = (c: FxCtx, x: number, z: number, y = 0) => ({ x: c.cam.sx(x), y: c.cam.sy(z, y) });

// ------------------------------------------------------------------ camera

/**
 * Live camera direction. zoom() steers the director's zoom every frame (no
 * snapping between tracks); pan() offsets the real camera (cam.x/z) so the
 * shot can tilt up into the sky. Always call release() at the end.
 */
export class CamRig {
  private bx: number;
  private bz: number;
  private lx: number;
  private lz: number;
  private flip = 1;
  constructor(private c: FxCtx) {
    this.bx = c.cam.x;
    this.bz = c.cam.z;
    this.lx = c.cam.x;
    this.lz = c.cam.z;
  }
  zoom(z: number, x: number, wz: number) {
    this.flip = -this.flip;
    this.c.dir.zoom(Math.max(1, z) + this.flip * 1e-5, x, wz, 0, 0.25, 0);
  }
  /** offset the camera from where it was (world units; negative dz looks up/north) */
  pan(dx: number, dz: number) {
    const cam = this.c.cam;
    // the stage re-laid out the camera (resize): adopt the new base
    if (Math.abs(cam.x - this.lx) > 1e-6) this.bx = cam.x;
    if (Math.abs(cam.z - this.lz) > 1e-6) this.bz = cam.z;
    cam.x = this.bx + dx;
    cam.z = this.bz + dz;
    this.lx = cam.x;
    this.lz = cam.z;
  }
  release() {
    this.pan(0, 0);
  }
}

// ------------------------------------------------------------------ sim sync

/**
 * Follows the sim relative to the legendary event: ticks elapsed (fractional,
 * estimated between steps) and enforces the cinematic's requested sim speed
 * every frame (another legendary event arriving would otherwise pause it).
 */
export class SimSync {
  speed = 0;
  est = 0;
  constructor(private c: FxCtx, private e: LegEv) {
    this.est = this.ticks;
  }
  get ticks() {
    return this.c.battle.tick - this.e.t;
  }
  set(s: number) {
    this.speed = s;
    this.c.dir.simSpeed(s);
  }
  update(dt: number) {
    this.c.dir.simSpeed(this.speed);
    const k = this.ticks;
    this.est = clamp(this.est + (dt * this.speed) / DT, k, k + 0.999);
  }
  /** real seconds until tick `n` (after the event) lands at the current speed */
  secTo(n: number) {
    return this.speed > 0 ? Math.max(0, (n - this.est) * DT / this.speed) : Infinity;
  }
}

/** one-shot triggers on a timeline */
export class Once {
  private done = new Set<string>();
  at(key: string, cond: boolean, f: () => void) {
    if (cond && !this.done.has(key)) {
      this.done.add(key);
      f();
    }
  }
  has(key: string) {
    return this.done.has(key);
  }
}

/** enemies of a unit's team (alive) */
export const foesOf = (c: FxCtx, uid: number) => {
  const tm = c.team(uid);
  return c.battle.units.filter((u) => u.alive && u.team !== tm);
};

/** a world-space light pushed straight into this frame */
export function light(c: FxCtx, out: FxOut, x: number, z: number, y: number, col: C3, r: number, i: number) {
  if (i <= 0.01) return;
  out.lights.push({ x: c.cam.sx(x), y: c.cam.sy(z, 0), z: y * PPU * HEIGHT + 8, r: r * PPU, col, i });
}

/** push a raw shape item (internal px, centred) */
export function shapeAt(list: DrawItem[], kind: number, cx: number, cy: number, w: number, h: number, col: RGBA, col2: RGBA, o: { rot?: number; p1?: number; p2?: number; p3?: number; e0?: number; e3?: number; depth?: number; inten?: number } = {}) {
  if (w < 1 || h < 1 || col[3] <= 0.01) return;
  list.push({ i: { x: Math.round(cx - w / 2), y: Math.round(cy - h / 2), w: Math.round(w), h: Math.round(h), kind, col, col2, rot: o.rot ?? 0, p1: o.p1 ?? 0, p2: o.p2 ?? 0, p3: o.p3 ?? 0, e0: o.e0 ?? 0, e3: o.e3 ?? 0, depth: o.depth ?? 0.03, inten: o.inten ?? 1.4 } });
}

/** C3 + alpha -> RGBA */
export const ca = (c: C3, a = 1): RGBA => [c[0], c[1], c[2], a];

/**
 * World mood (sky / ambient darkness / desaturation / tint) that survives other
 * effects: after the fade-in the director tracks are re-asserted every frame
 * (a hero special firing mid-cinematic would otherwise replace them), then
 * released with a fade-out.
 */
export class Mood {
  private released = false;
  constructor(
    private c: FxCtx,
    private o: { sky?: [C3, C3, C3, number]; darken?: number; desat?: number; tint?: C3 },
    private inDur: number,
  ) {
    this.apply(inDur, 0.3, 1);
  }
  private apply(i: number, h: number, out: number) {
    const { c, o } = this;
    if (o.sky) c.dir.sky(o.sky[0], o.sky[1], o.sky[2], o.sky[3], i, h, out);
    if (o.darken !== undefined) c.dir.darken(o.darken, i, h, out);
    if (o.desat !== undefined) c.dir.desat(o.desat, i, h, out);
    if (o.tint) c.dir.tint(o.tint, i, h, out);
  }
  update(t: number) {
    if (!this.released && t > this.inDur) this.apply(0, 0.3, 1);
  }
  release(outDur: number) {
    if (this.released) return;
    this.released = true;
    this.apply(0, 0, outDur);
  }
}
