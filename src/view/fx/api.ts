/**
 * The contract between the battle view and effect authors (hero kits and
 * legendary cinematics). Effects never touch game state: they only read the
 * battle and spawn visuals, lights, camera/post moves and sounds.
 */
import type { Battle, SimEvent } from '../../sim/battle';
import type { Cam } from '../../render/proj';
import type { C3, Vfx, FxOut } from '../vfx';
import type { HeroId } from '../../data/heroes';
import type { Tex } from '../../render/gl';

export type ActEv = Extract<SimEvent, { type: 'act' }>;
export type FxEv = Extract<SimEvent, { type: 'fx' }>;
export type DmgEv = Extract<SimEvent, { type: 'dmg' }>;
export type ProjEv = Extract<SimEvent, { type: 'proj' }>;
export type LegEv = Extract<SimEvent, { type: 'legendary' }>;

export interface P3 {
  x: number;
  z: number;
  y: number;
}

/** Camera / post-processing / time direction. Durations are real seconds. */
export interface Director {
  shake(px: number, dur: number): void;
  flash(col: C3, alpha: number, dur: number): void;
  /** freeze sim + animation briefly (impact frames) */
  hitstop(dur: number): void;
  /** scale battle time (sim + anims + vfx) */
  slowmo(scale: number, dur: number): void;
  /** distortion ring travelling outward from a world point */
  shock(x: number, z: number, strength: number, speed?: number, dur?: number): void;
  ca(amount: number, dur: number): void;
  /** push the camera toward a world point (zoom 1 = normal) */
  zoom(to: number, x: number, z: number, dur: number, hold: number, back?: number): void;
  /** dim the world's ambient light (0 = normal, 1 = black) */
  darken(amount: number, inDur: number, hold: number, outDur: number): void;
  desat(amount: number, inDur: number, hold: number, outDur: number): void;
  letterbox(on: boolean): void;
  speedLines(amount: number, dur: number, x?: number, z?: number): void;
  /** colour tint multiplier over time */
  tint(col: C3, inDur: number, hold: number, outDur: number): void;
  /** sky palette shift (e.g. eclipse) */
  sky(top: C3, bot: C3, cloud: C3, dark: number, inDur: number, hold: number, outDur: number): void;
  /** cinematic title card (HUD layer) */
  title(name: string, sub: string, color: string, dur: number): void;
  /** pause / resume the battle simulation (cinematics). 1 = normal */
  simSpeed(s: number): void;
}

export interface FxCtx {
  vfx: Vfx;
  dir: Director;
  cam: Cam;
  battle: Battle;
  /** view time (seconds, scaled by slowmo) */
  time: number;
  /** visual feet position of a unit (interpolated motion, jumps) */
  pos(uid: number): P3 | null;
  /** world position of a named sprite point on the unit's current frame: tip, tipL, handR, handL, head, chest, or hero extras */
  point(uid: number, name: string): P3 | null;
  hero(uid: number): HeroId | null;
  team(uid: number): 0 | 1 | -1;
  facing(uid: number): { fx: number; fz: number };
  colors(uid: number): [C3, C3];
  sound(name: string, vol?: number, pitch?: number): void;
  /** seconds until a sim tick happens (for timing visuals to scheduled sim impacts) */
  ticksToSec(ticks: number): number;
  /** a texture declared in a HeroFx/LegendaryFx `assets` list (preloaded at boot; null if missing) */
  tex(url: string): Tex | null;
  /** JSON metadata declared in `assets` (e.g. frame rects baked alongside a sheet) */
  json<T = unknown>(url: string): T | null;
}

export interface ProjState {
  id: number;
  kind: string;
  src: number;
  target: number;
  /** current position (world), launch and destination */
  x: number;
  z: number;
  y: number;
  fx: number;
  fz: number;
  fy: number;
  tx: number;
  tz: number;
  ty: number;
  /** 0..1 flight progress */
  k: number;
  /** direction of travel in screen space (radians) */
  ang: number;
  data: Record<string, number>;
  /** scratch for authors (trail timers, etc.) */
  mem: Record<string, number>;
}

export interface ProjDraw {
  /** per-frame visuals while flying (spawn trail particles, draw the head) */
  fly(c: FxCtx, p: ProjState, dt: number, out: FxOut): void;
  /** on arrival */
  land?(c: FxCtx, p: ProjState): void;
  /** arc height in units (default 0.15) */
  arc?: number;
}

export interface HeroFx {
  /** action started (wind-up): e.slot, e.target, e.impact/e.end ticks */
  act?(c: FxCtx, e: ActEv): void;
  /** the action's impact tick has been reached */
  impact?(c: FxCtx, e: ActEv): void;
  projectiles?: Record<string, ProjDraw>;
  /** named sim fx events emitted by this hero's kit */
  fx?: Record<string, (c: FxCtx, e: FxEv) => void>;
  /** damage dealt by this hero landed (custom hit sparks) — return true to suppress the default hit spark */
  hit?(c: FxCtx, e: DmgEv): boolean | void;
  /** continuous per-frame flourish (auras, orbiting things) */
  idle?(c: FxCtx, uid: number, dt: number, out: FxOut): void;
  /** urls (under /art/...) of .png sheets or .json metadata to preload; read with c.tex / c.json */
  assets?: string[];
}

/** a legendary cinematic: runs in real time, may pause/slow the sim via c.dir.simSpeed */
export interface Cinematic {
  /** total real seconds the cinematic directs */
  dur: number;
  update(c: FxCtx, t: number, dt: number): void;
  draw?(c: FxCtx, t: number, out: FxOut): void;
  end?(c: FxCtx): void;
}

export interface LegendaryFx {
  start(c: FxCtx, e: LegEv): Cinematic;
  /** named sim fx events emitted by the augment (e.g. myriadStrike, starfallStar) */
  fx?: Record<string, (c: FxCtx, e: FxEv) => void>;
  /** urls (under /art/...) of .png sheets or .json metadata to preload; read with c.tex / c.json */
  assets?: string[];
}
