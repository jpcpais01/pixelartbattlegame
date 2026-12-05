/**
 * Shared authoring kit for baked characters: humanoid rig, pose helpers,
 * procedural texture patterns and the HeroArt definition type.
 */
import type { Builder, Material, Pose, Rig } from './sdf';
import type { V3 } from './mat';

export interface AnimDef {
  frames: number;
  loop: boolean;
  /** t in [0,1): loops use t = f/frames, one-shots use t = f/(frames-1) */
  pose: (t: number) => Pose;
  /** optional per-anim extra state passed to build (e.g. glow strength) */
}

export interface HeroArt {
  id: string;
  rig: Rig;
  materials: Record<string, Material>;
  anims: Record<string, AnimDef>;
  build: (b: Builder, ctx: BuildCtx) => void;
  /** cell size (pixels) and anchor (feet) */
  cell: { w: number; h: number; ax: number; ay: number };
  ppu?: number;
  scale?: number;
  /** named world points per frame (e.g. weapon tip) exported for VFX alignment; hands/head/chest are automatic */
  points?: (b: Builder, ctx: BuildCtx) => Record<string, V3>;
  /** per-anim fx values (glow strength, cloth flare...) passed to build as ctx.fx */
  fxFor?: (anim: string, t: number) => Record<string, number>;
  /** portrait framing: point to centre (world, at yaw 0) and pixels-per-unit */
  portrait?: { center: V3; ppu: number; anim?: string; t?: number; yaw?: number };
}

export interface BuildCtx {
  anim: string;
  t: number;
  yaw: number;
  /** extra per-frame values the animation wants to expose (glow, fx) */
  fx: Record<string, number>;
}

// ------------------------------------------------------------------ rig

/** Heroic chibi humanoid. Character faces +z; its right side is -x. */
export function humanoidRig(o: { hip?: number; torso?: number; shoulder?: number; arm?: number; leg?: number; neck?: number; hipW?: number } = {}): Rig {
  const hip = o.hip ?? 0.7;
  const torso = o.torso ?? 1;
  const sh = o.shoulder ?? 0.23;
  const arm = o.arm ?? 1;
  const leg = o.leg ?? 1;
  const hw = o.hipW ?? 0.11;
  return {
    hips: { parent: null, offset: [0, hip, 0] },
    spine: { parent: 'hips', offset: [0, 0.12 * torso, 0] },
    chest: { parent: 'spine', offset: [0, 0.2 * torso, 0] },
    neck: { parent: 'chest', offset: [0, 0.24 * torso, 0] },
    head: { parent: 'neck', offset: [0, (o.neck ?? 0.07), 0] },
    shoulderR: { parent: 'chest', offset: [-sh, 0.15 * torso, 0] },
    armR: { parent: 'shoulderR', offset: [0, 0, 0] },
    elbowR: { parent: 'armR', offset: [0, -0.25 * arm, 0] },
    handR: { parent: 'elbowR', offset: [0, -0.22 * arm, 0] },
    shoulderL: { parent: 'chest', offset: [sh, 0.15 * torso, 0] },
    armL: { parent: 'shoulderL', offset: [0, 0, 0] },
    elbowL: { parent: 'armL', offset: [0, -0.25 * arm, 0] },
    handL: { parent: 'elbowL', offset: [0, -0.22 * arm, 0] },
    thighR: { parent: 'hips', offset: [-hw, -0.03, 0] },
    kneeR: { parent: 'thighR', offset: [0, -0.31 * leg, 0] },
    footR: { parent: 'kneeR', offset: [0, -0.31 * leg, 0] },
    thighL: { parent: 'hips', offset: [hw, -0.03, 0] },
    kneeL: { parent: 'thighL', offset: [0, -0.31 * leg, 0] },
    footL: { parent: 'kneeL', offset: [0, -0.31 * leg, 0] },
  };
}

// ------------------------------------------------------------------ pose helpers

export const S = (t: number) => Math.sin(t * Math.PI * 2);
export const C = (t: number) => Math.cos(t * Math.PI * 2);

export function addPose(...ps: Pose[]): Pose {
  const o: Pose = {};
  for (const p of ps) {
    for (const [k, v] of Object.entries(p)) {
      if (!v) continue;
      const cur = (o as Record<string, V3 | undefined>)[k];
      (o as Record<string, V3 | undefined>)[k] = cur ? [cur[0] + v[0], cur[1] + v[1], cur[2] + v[2]] : [v[0], v[1], v[2]];
    }
  }
  return o;
}

export function lerpPose(a: Pose, b: Pose, t: number): Pose {
  const o: Pose = {};
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const k of keys) {
    const va = (a as Record<string, V3 | undefined>)[k] ?? [0, 0, 0];
    const vb = (b as Record<string, V3 | undefined>)[k] ?? [0, 0, 0];
    (o as Record<string, V3>)[k] = [va[0] + (vb[0] - va[0]) * t, va[1] + (vb[1] - va[1]) * t, va[2] + (vb[2] - va[2]) * t];
  }
  return o;
}

export type Ease = (t: number) => number;
/** Keyframed pose track: keys at times 0..1 with per-segment easing. */
export function track(keys: { t: number; p: Pose; e?: Ease }[]): (t: number) => Pose {
  return (t: number) => {
    if (t <= keys[0].t) return keys[0].p;
    for (let i = 0; i < keys.length - 1; i++) {
      const a = keys[i], b = keys[i + 1];
      if (t <= b.t) {
        const u = (t - a.t) / (b.t - a.t || 1);
        const e = b.e ?? ((x: number) => x * x * (3 - 2 * x));
        return lerpPose(a.p, b.p, e(u));
      }
    }
    return keys[keys.length - 1].p;
  };
}

/** Standard locomotion layers, tweakable per hero. */
export function idlePose(t: number, o: { breathe?: number; sway?: number } = {}): Pose {
  const b = o.breathe ?? 1;
  const s = S(t);
  return {
    _root: [0, -0.012 * b * (1 - C(t)) * 0.5, 0],
    spine: [2 * b * s, 0, 0],
    chest: [1.5 * b * s, 0, 0],
    head: [-2 * b * s, 1.5 * (o.sway ?? 1) * S(t * 0.5 + 0.1), 0],
    armR: [3 * b * s, 0, -8 - 2 * b * s],
    armL: [3 * b * s, 0, 8 + 2 * b * s],
    elbowR: [-10 - 3 * b * s, 0, 0],
    elbowL: [-10 - 3 * b * s, 0, 0],
    thighR: [0, 0, -2],
    thighL: [0, 0, 2],
    kneeR: [2 + 3 * b * (1 - C(t)) * 0.5, 0, 0],
    kneeL: [2 + 3 * b * (1 - C(t)) * 0.5, 0, 0],
  };
}

export function runPose(t: number, o: { stride?: number; arms?: number; lean?: number; bounce?: number } = {}): Pose {
  const st = o.stride ?? 1;
  const ar = o.arms ?? 1;
  const s = S(t), c = C(t);
  const s2 = Math.abs(S(t));
  return {
    _root: [0, 0.05 * (o.bounce ?? 1) * (s2 - 0.4), 0],
    hips: [0, 8 * s, 0],
    spine: [8 * (o.lean ?? 1), -6 * s, 0],
    chest: [4 * (o.lean ?? 1), -6 * s, 0],
    head: [-8 * (o.lean ?? 1), 8 * s, 0],
    thighR: [-36 * st * s, 0, -2],
    thighL: [36 * st * s, 0, 2],
    kneeR: [Math.max(0, 70 * st * -c) + 8, 0, 0],
    kneeL: [Math.max(0, 70 * st * c) + 8, 0, 0],
    footR: [-10 * s, 0, 0],
    footL: [10 * s, 0, 0],
    armR: [34 * ar * s, 0, -10],
    armL: [-34 * ar * s, 0, 10],
    elbowR: [-40 - 15 * ar * Math.max(0, s), 0, 0],
    elbowL: [-40 - 15 * ar * Math.max(0, -s), 0, 0],
  };
}

export function hitPose(t: number): Pose {
  const k = Math.sin(Math.min(1, t * 1.3) * Math.PI) * (1 - t * 0.3);
  return {
    _root: [0, -0.02 * k, -0.08 * k],
    spine: [-14 * k, 0, 4 * k],
    chest: [-10 * k, 6 * k, 0],
    head: [-16 * k, -8 * k, 6 * k],
    armR: [-20 * k, 0, -30 * k - 8],
    armL: [-20 * k, 0, 30 * k + 8],
    elbowR: [-30 * k - 10, 0, 0],
    elbowL: [-30 * k - 10, 0, 0],
    kneeR: [10 * k, 0, 0],
    kneeL: [16 * k, 0, 0],
    thighL: [-10 * k, 0, 2],
  };
}

/** Fall to one knee then collapse backward. */
export function deathPose(t: number): Pose {
  const a = Math.min(1, t / 0.4);
  const b = Math.max(0, (t - 0.4) / 0.6);
  const ea = 1 - (1 - a) * (1 - a);
  const eb = b * b * (3 - 2 * b);
  return {
    _root: [0, -0.28 * ea - 0.34 * eb, -0.06 * ea - 0.25 * eb],
    _rootRot: [-80 * eb, 0, 0],
    spine: [22 * ea - 10 * eb, 0, 6 * ea],
    chest: [14 * ea - 8 * eb, 0, 0],
    head: [24 * ea - 30 * eb, 10 * ea, 8 * ea],
    thighR: [-70 * ea + 40 * eb, 0, -4],
    kneeR: [100 * ea - 50 * eb, 0, 0],
    thighL: [10 * ea + 20 * eb, 0, 6],
    kneeL: [100 * ea - 40 * eb, 0, 0],
    armR: [10 * ea - 50 * eb, 0, -14 - 30 * eb],
    armL: [10 * ea - 50 * eb, 0, 14 + 30 * eb],
    elbowR: [-20, 0, 0],
    elbowL: [-20, 0, 0],
  };
}

// ------------------------------------------------------------------ noise patterns

function hash3(x: number, y: number, z: number): number {
  let h = (x * 374761393 + y * 668265263 + z * 1274126177) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export function vnoise(x: number, y: number, z: number): number {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  const xf = x - xi, yf = y - yi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf), w = zf * zf * (3 - 2 * zf);
  const l = (a: number, b: number, t: number) => a + (b - a) * t;
  const c000 = hash3(xi, yi, zi), c100 = hash3(xi + 1, yi, zi), c010 = hash3(xi, yi + 1, zi), c110 = hash3(xi + 1, yi + 1, zi);
  const c001 = hash3(xi, yi, zi + 1), c101 = hash3(xi + 1, yi, zi + 1), c011 = hash3(xi, yi + 1, zi + 1), c111 = hash3(xi + 1, yi + 1, zi + 1);
  return l(l(l(c000, c100, u), l(c010, c110, u), v), l(l(c001, c101, u), l(c011, c111, u), v), w);
}

export function fbm(x: number, y: number, z: number, oct = 3): number {
  let a = 0.5, f = 1, s = 0;
  for (let i = 0; i < oct; i++) {
    s += a * vnoise(x * f, y * f, z * f);
    f *= 2.03;
    a *= 0.5;
  }
  return s;
}

/** Common texture patterns (return ramp offsets). */
export const pat = {
  /** blotchy variation */
  mottle: (freq: number, amt = 0.7) => (lx: number, ly: number, lz: number) => (vnoise(lx * freq, ly * freq, lz * freq) - 0.5) * amt * 2,
  /** horizontal bands, e.g. plate segments / wrap */
  bands: (freq: number, amt = 0.8, axis: 0 | 1 | 2 = 1) => (lx: number, ly: number, lz: number) => {
    const v = [lx, ly, lz][axis] * freq;
    const f = v - Math.floor(v);
    return f < 0.18 ? -amt : 0;
  },
  /** vertical grain streaks (wood, fur) */
  grain: (freq: number, amt = 0.6) => (lx: number, ly: number, lz: number) => (vnoise(lx * freq, ly * freq * 0.15, lz * freq) > 0.62 ? -amt : 0),
  /** scattered sparkles (gems, starry cloth) */
  sparkle: (freq: number, density = 0.92, amt = 2) => (lx: number, ly: number, lz: number) => (hash3(Math.floor(lx * freq), Math.floor(ly * freq), Math.floor(lz * freq)) > density ? amt : 0),
  /** scale / chain mail */
  scales: (freq: number, amt = 0.8) => (lx: number, ly: number, lz: number) => {
    const y = ly * freq;
    const row = Math.floor(y);
    const x = Math.atan2(lz, lx) * 3 + (row % 2) * 0.5;
    const fx = x - Math.floor(x), fy = y - row;
    const d = (fx - 0.5) * (fx - 0.5) + fy * fy * 0.6;
    return d > 0.22 ? -amt : 0;
  },
  none: () => 0,
};
