/** Keyframe tracks, easing and simple springs for hand-keyed pixel animation. */
import type { V3 } from './core';

export type Ease = (t: number) => number;
export const E = {
  lin: (t: number) => t,
  in: (t: number) => t * t,
  out: (t: number) => 1 - (1 - t) * (1 - t),
  inOut: (t: number) => (t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) * (1 - t)),
  in3: (t: number) => t * t * t,
  out3: (t: number) => 1 - Math.pow(1 - t, 3),
  /** fast snap with a small overshoot past the key */
  back: (t: number) => { const c = 1.6; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); },
  smooth: (t: number) => t * t * (3 - 2 * t),
};

export type Val = number | V3;
export type Pose = Record<string, Val>;
export interface Key { t: number; p: Pose; e?: Ease }

function mix(a: Val, b: Val, k: number): Val {
  if (typeof a === 'number') return a + ((b as number) - a) * k;
  const B = b as V3;
  return [a[0] + (B[0] - a[0]) * k, a[1] + (B[1] - a[1]) * k, a[2] + (B[2] - a[2]) * k];
}

/** sample a key track at t (keys sorted by t; missing fields fall back to `base`) */
export function track(keys: Key[], base: Pose): (t: number) => Pose {
  const full = keys.map((k) => ({ ...k, p: { ...base, ...k.p } }));
  return (t: number) => {
    if (t <= full[0].t) return full[0].p;
    for (let i = 0; i < full.length - 1; i++) {
      const a = full[i], b = full[i + 1];
      if (t <= b.t) {
        const k = (b.e ?? E.inOut)((t - a.t) / Math.max(1e-6, b.t - a.t));
        const out: Pose = {};
        for (const key of Object.keys(b.p)) out[key] = key in a.p ? mix(a.p[key], b.p[key], k) : b.p[key];
        return out;
      }
    }
    return full[full.length - 1].p;
  };
}

/** add offsets (numbers add, vectors add) */
export function offset(p: Pose, d: Pose): Pose {
  const o: Pose = { ...p };
  for (const k of Object.keys(d)) {
    const a = o[k], b = d[k];
    if (a === undefined) { o[k] = b; continue; }
    o[k] = typeof a === 'number' ? a + (b as number) : [(a as V3)[0] + (b as V3)[0], (a as V3)[1] + (b as V3)[1], (a as V3)[2] + (b as V3)[2]];
  }
  return o;
}

/** critically-damped-ish spring follower, simulated over a sampled driver signal */
export function springSeries(drive: number[], k = 120, damp = 11, dt = 1 / 60): number[] {
  let x = drive[0], v = 0;
  const out: number[] = [];
  for (const d of drive) {
    const a = k * (d - x) - damp * v;
    v += a * dt;
    x += v * dt;
    out.push(x);
  }
  return out;
}
