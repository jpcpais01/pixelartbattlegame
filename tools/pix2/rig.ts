/**
 * The rig: the rough sketch every hero is drawn over.
 *
 * It does not draw anything. It answers "where is everything this frame" so
 * motion is solid (feet that stay planted, joints that bend the right way,
 * bodies that twist and settle, things that lag and overshoot), and the
 * hero's draw function then paints its own shapes on top, free to break the
 * rig wherever a frame looks better drawn differently. Per-frame / per-facing
 * fixes live on the hero (Hero2.fix) and are applied after the rig.
 *
 * Works for any body: a chain is any number of segments (arms, spider legs,
 * tails, tentacles, necks), and a gait is any number of legs with their own
 * phase (biped, trotting horse, alternating-tetrapod spider, centipede ripple).
 */
import { type Pose, type V3, va, vs, vm, vl, vn, vdot, vlerp, bend, E } from './pose';

// ------------------------------------------------------------------ chains
/**
 * Solve a chain of segments from `root` toward `target` (FABRIK), bending toward `pole`.
 * Two-segment chains use the exact solution. Returns the joint positions (root .. end).
 * If the target is out of reach the chain points straight at it (callers may stretch).
 */
export function chain(root: V3, target: V3, lens: number[], pole: V3, iters = 12): V3[] {
  if (lens.length === 2) {
    const mid = bend(root, target, lens[0], lens[1], pole);
    const d = vs(target, root);
    const reach = lens[0] + lens[1];
    const end = vl(d) > reach ? va(root, vm(vn(d), reach)) : target;
    return [root, mid, end];
  }
  const total = lens.reduce((a, b) => a + b, 0);
  const d = vs(target, root);
  // initial guess: bowed toward the pole so the solution keeps that side
  const pts: V3[] = [root];
  let acc = 0;
  const side = vn(vs(pole, vm(vn(d), vdot(pole, vn(d)))));
  for (const l of lens) {
    acc += l;
    const k = acc / total;
    pts.push(va(va(root, vm(d, k)), vm(side, Math.sin(k * Math.PI) * total * 0.25)));
  }
  if (vl(d) >= total) {
    const dir = vn(d);
    acc = 0;
    return [root, ...lens.map((l) => { acc += l; return va(root, vm(dir, acc)); })];
  }
  for (let it = 0; it < iters; it++) {
    pts[pts.length - 1] = target;
    for (let i = pts.length - 2; i >= 0; i--) pts[i] = va(pts[i + 1], vm(vn(vs(pts[i], pts[i + 1])), lens[i]));
    pts[0] = root;
    for (let i = 1; i < pts.length; i++) pts[i] = va(pts[i - 1], vm(vn(vs(pts[i], pts[i - 1])), lens[i - 1]));
    // nudge inner joints toward the pole side so the chain never flips
    for (let i = 1; i < pts.length - 1; i++) pts[i] = va(pts[i], vm(side, 0.04 * lens[i]));
  }
  return pts;
}

// ------------------------------------------------------------------ gaits
export interface LegSpec {
  /** foot rest position in char space (y = ground) */
  rest: V3;
  /** phase offset 0..1 (0.5 = opposite) */
  phase: number;
}
export interface GaitOpts {
  /** foot travel front-to-back in px */
  stride: number;
  /** swing height in px */
  lift: number;
  /** fraction of the cycle a foot is planted (0.5 walk/run edge; <0.5 = flight phase) */
  duty?: number;
  /** how far ahead of rest the foot lands (centre of the stance) */
  reach?: number;
}
export interface FootState { p: V3; toe: number; planted: boolean; k: number }

/**
 * Feet for a gait at time t (0..1 loop). Planted feet slide straight back at constant speed
 * (they stay put on the ground while the body travels), swinging feet lift on an arc and
 * reach forward with ease-in-out, rolling the toe: heel-strike up, push-off down.
 */
export function gait(legs: LegSpec[], o: GaitOpts) {
  const duty = o.duty ?? 0.5;
  return (t: number): FootState[] => legs.map((L) => {
    const q = (((t + L.phase) % 1) + 1) % 1;
    const half = o.stride / 2;
    const reach = o.reach ?? 0;
    if (q < duty) {
      const k = q / duty;
      const z = reach + half - o.stride * k;
      // toe: flat, then peel up at the end of the stance (push-off)
      const toe = k > 0.72 ? -((k - 0.72) / 0.28) * 38 : k < 0.12 ? (1 - k / 0.12) * 14 : 0;
      return { p: [L.rest[0], L.rest[1], L.rest[2] + z], toe, planted: true, k };
    }
    const k = (q - duty) / (1 - duty);
    const z = reach - half + o.stride * E.smooth(k);
    const lift = Math.sin(Math.min(1, k * 1.08) * Math.PI) * o.lift * (k < 0.5 ? 1 : 0.85 + 0.15 * Math.cos((k - 0.5) * Math.PI));
    // toe trails down while lifting, then flexes up to strike heel-first
    const toe = k < 0.35 ? -38 * (1 - k / 0.35) : 16 * Math.sin(((k - 0.35) / 0.65) * Math.PI * 0.5);
    return { p: [L.rest[0], L.rest[1] + lift, L.rest[2] + z], toe, planted: false, k };
  });
}

/** classic phase sets */
export const PHASES = {
  biped: [0, 0.5],
  /** horse trot: diagonal pairs (FL+BR, FR+BL); legs ordered FR, FL, BR, BL */
  trot: [0, 0.5, 0.5, 0],
  /** horse gallop-ish rotary */
  gallop: [0, 0.1, 0.55, 0.65],
  /** spider / insect alternating tetrapod: legs ordered R1..R4, L1..L4 */
  spider: [0, 0.5, 0, 0.5, 0.5, 0, 0.5, 0],
};

// ------------------------------------------------------------------ biped locomotion
export interface BipedRunOpts {
  /** pose the cycle is layered over (all other keys) */
  base?: Pose;
  pelY: number;
  /** stance half width */
  stance: number;
  stride: number;
  lift: number;
  duty?: number;
  /** vertical bob (px): lowest on contact, highest at mid flight */
  bob?: number;
  lean?: number;
  /** degrees: chest twists with the opposite arm, hips with the leg */
  twist?: number;
  hipTwist?: number;
  roll?: number;
  /** rest hand positions and how far they swing (z) */
  hR: V3;
  hL: V3;
  swing?: number;
  /** swing only one arm (the other holds a shield, a bow...) */
  swingR?: number;
  swingL?: number;
  /** extra keys per moment (s = -1..1 arm swing phase, k = 0..1 cycle) */
  extra?: (s: number, k: number) => Pose;
}

/**
 * A run cycle for the shared human body: planted feet with toe roll, a double-frequency bob
 * (low at contact, high in flight), hips and chest twisting against each other, arms swinging
 * on arcs opposite their legs, the head held steady toward the travel direction.
 */
export function bipedRun(o: BipedRunOpts) {
  const G = gait([{ rest: [-o.stance, 0, 0], phase: 0 }, { rest: [o.stance, 0, 0], phase: 0.5 }], { stride: o.stride, lift: o.lift, duty: o.duty ?? 0.42, reach: o.stride * 0.12 });
  return (t: number): Pose => {
    const [R, L] = G(t);
    // arm swing: right arm goes forward when the left leg goes forward
    const s = Math.sin((t + 0.25) * Math.PI * 2);
    // bob: contact (k~0) is the low point, two bobs per cycle; the lowest lags the contact a little
    const b2 = Math.cos((t * 2 - 0.12) * Math.PI * 2);
    const bob = (o.bob ?? 1.6) * -b2;
    const sw = o.swing ?? 5;
    const swR = (o.swingR ?? 1) * sw, swL = (o.swingL ?? 1) * sw;
    const p: Pose = {
      pel: [0, o.pelY + bob * 0.5, 1],
      lean: (o.lean ?? 14) + Math.cos(t * Math.PI * 4) * 1.4,
      yaw: s * (o.twist ?? 8),
      hipYaw: -s * (o.hipTwist ?? 7),
      roll: Math.sin((t * 2 + 0.25) * Math.PI * 2 * 0.5) * (o.roll ?? 2),
      hYaw: -s * (o.twist ?? 8) * 0.75,
      fR: R.p, fL: L.p, tR: R.toe, tL: L.toe,
      hR: va(o.hR, [0, Math.max(0, s) * swR * 0.35, s * swR]),
      hL: va(o.hL, [0, Math.max(0, -s) * swL * 0.35, -s * swL]),
    };
    return { ...(o.base ?? {}), ...p, ...(o.extra ? o.extra(s, t) : {}) };
  };
}

// ------------------------------------------------------------------ follow-through
export interface FollowSpec {
  /** pose key to lag (number or vector) */
  key: string;
  /** spring stiffness (1/s^2) and damping (1/s); lower k = more lag, lower damp = more overshoot */
  k?: number;
  damp?: number;
  /** blend of the sprung value (1 = fully sprung) */
  mix?: number;
}

/**
 * Overlapping action: wraps a pose sampler so the listed channels chase their keyed value with a
 * spring (they lag behind fast moves and overshoot when they stop). Loops are simulated for three
 * cycles so frame 0 already carries the motion of the end of the cycle.
 */
export function follow(sample: (t: number) => Pose, specs: FollowSpec[], dur: number, loop: boolean) {
  const N = 240;
  const cycles = loop ? 3 : 1;
  const dt = dur / N;
  const series: Record<string, (number | V3)[]> = {};
  for (const sp of specs) {
    const k = sp.k ?? 260, damp = sp.damp ?? 18;
    let x: number[] | null = null, v: number[] = [];
    const out: (number | V3)[] = [];
    for (let c = 0; c < cycles; c++) {
      for (let i = 0; i <= N; i++) {
        if (loop && i === N) continue;
        const t = i / N;
        const val = sample(t)[sp.key];
        const tgt = typeof val === 'number' ? [val] : [...(val as V3)];
        if (!x) { x = [...tgt]; v = tgt.map(() => 0); }
        for (let j = 0; j < tgt.length; j++) {
          // semi-implicit Euler, sub-stepped for stability
          for (let s = 0; s < 4; s++) {
            const h = dt / 4;
            v[j] += (k * (tgt[j] - x[j]) - damp * v[j]) * h;
            x[j] += v[j] * h;
          }
        }
        if (c === cycles - 1) out.push(typeof val === 'number' ? x[0] : ([x[0], x[1], x[2]] as V3));
      }
    }
    series[sp.key] = out;
  }
  return (t: number): Pose => {
    const p = sample(t);
    const tt = loop ? ((t % 1) + 1) % 1 : Math.max(0, Math.min(1, t));
    const fi = tt * (loop ? N : N);
    const i0 = Math.floor(fi), i1 = loop ? (i0 + 1) % N : Math.min(N, i0 + 1), f = fi - i0;
    const o: Pose = { ...p };
    for (const sp of specs) {
      const S = series[sp.key];
      const a = S[i0 % S.length], b = S[i1 % S.length];
      const m = sp.mix ?? 1;
      if (typeof a === 'number') {
        const sv = a + ((b as number) - a) * f;
        o[sp.key] = (p[sp.key] as number) + (sv - (p[sp.key] as number)) * m;
      } else {
        const sv = vlerp(a as V3, b as V3, f);
        o[sp.key] = vlerp(p[sp.key] as V3, sv, m);
      }
    }
    return o;
  };
}

/** apply a per-frame fix: numbers and vectors add */
export function applyFix(p: Pose, fix?: Pose): Pose {
  if (!fix) return p;
  const o: Pose = { ...p };
  for (const k of Object.keys(fix)) {
    const a = o[k], b = fix[k];
    if (a === undefined || typeof a !== typeof b) { o[k] = b; continue; }
    o[k] = typeof a === 'number' ? a + (b as number) : va(a as V3, b as V3);
  }
  return o;
}
