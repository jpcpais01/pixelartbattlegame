/**
 * The rig sketch: motion authored on the shared humanoid rig (tools/pix/humanoid.ts, metres,
 * its run/idle/death builders and follow-through springs), converted into the marks the
 * painter heroes draw over (tools/pix2, pixels). The rig gives every hero solid, smooth
 * motion; the hero draws its own shapes on top and may fix any frame by hand (Hero2.fix).
 *
 * Rig conventions match pix2 char space (+x = hero's left, +y up, +z forward), with these
 * differences handled here: rig roll has the opposite sign, the rig's head pitch is relative
 * (head = 0.55 lean + headPitch), the chest yaw is hipYaw + twist, and feet are ankle points.
 */
import type { Pose as OldPose } from '../pix/anim';
import { solve as solveRig, type Body as RigBody } from '../pix/humanoid';
import { type Pose, type V3, vm } from './pose';

export interface SketchOpts {
  /** pixels per rig metre (set so the rig pelvis lands where the hero's hips are) */
  K: number;
  /** ankle height in the rig (m) and in the hero (px) */
  ankle?: number;
  ankPx?: number;
  /** extra key mapping: old key -> new key (vectors are scaled by K only if listed in `scale`) */
  map?: Record<string, string>;
  scale?: string[];
  /** fix the rig pose before converting (the rig hero's own solve tweaks: two-handed grips, bow pulls) */
  pre?: (p: OldPose) => OldPose;
  /** mirror left/right (a rig hero holding the weapon in the other hand) */
  mirror?: boolean;
  /**
   * retarget limbs instead of plain scaling: the rig hero's body, and the drawn hero's shoulder /
   * hip points for a pose plus its arm and leg lengths. Hands keep their place relative to the
   * shoulder and feet relative to the hip, scaled by the limb length ratio, so proportions differ
   * freely (a dwarf's short arms reach where a dwarf reaches).
   */
  rig?: RigBody;
  fit?: (p: Pose) => { shR: V3; shL: V3; hipR: V3; hipL: V3 };
  arm?: number;
  leg?: number;
}

const SWAP: [string, string][] = [['handR', 'handL'], ['footR', 'footL'], ['toeR', 'toeL']];
const NEG = ['hipYaw', 'twist', 'roll', 'headYaw'];
/** mirror a rig pose across the hero's centre plane */
export function mirrorPose(p: OldPose): OldPose {
  const o: OldPose = {};
  for (const [k, v] of Object.entries(p)) o[k] = typeof v === 'number' ? (NEG.includes(k) ? -v : v) : ([-(v as V3)[0], (v as V3)[1], (v as V3)[2]] as V3);
  for (const [a, b] of SWAP) { const A = o[a]; o[a] = o[b]; o[b] = A; }
  return o;
}

const num = (p: OldPose, k: string) => ((p[k] as number) ?? 0);
const vec = (p: OldPose, k: string) => p[k] as V3;

/** convert one rig pose into hero marks */
export function fromRig(p0: OldPose, o: SketchOpts): Pose {
  let p = o.pre ? o.pre(p0) : p0;
  if (o.mirror) p = mirrorPose(p);
  const K = o.K;
  const ank = (o.ankle ?? 0.07) * K - (o.ankPx ?? 3);
  const lean = num(p, 'lean'), twist = num(p, 'twist'), hipYaw = num(p, 'hipYaw');
  const yaw = hipYaw + twist;
  const foot = (k: string): V3 => { const f = vec(p, k); return [f[0] * K, f[1] * K - (o.ankle ?? 0.07) * K + ank * 0, f[2] * K]; };
  const out: Pose = {
    pel: vm(vec(p, 'pelvis'), K),
    yaw,
    hipYaw: hipYaw - yaw * 0.35,
    lean,
    roll: -num(p, 'roll'),
    hYaw: num(p, 'headYaw'),
    hTilt: 0.25 * lean + num(p, 'headPitch'),
    fR: foot('footR'), fL: foot('footL'),
    tR: num(p, 'toeR'), tL: num(p, 'toeL'),
    hR: vm(vec(p, 'handR'), K), hL: vm(vec(p, 'handL'), K),
    sm: num(p, 'smear'),
    glow: num(p, 'glow'),
    wind: Math.max(0, Math.min(1, (num(p, 'cape') - 0.12) * 1.2)),
  };
  if (o.rig && o.fit) {
    const r = solveRig(o.rig, p);
    const N = o.fit(out);
    const ka = (o.arm ?? 1) / (o.rig.upper + o.rig.fore);
    const kl = (o.leg ?? 1) / (o.rig.thigh + o.rig.shin + o.rig.ankle);
    const rel = (q: V3, a: V3, b: V3, k: number): V3 => [b[0] + (q[0] - a[0]) * k, b[1] + (q[1] - a[1]) * k, b[2] + (q[2] - a[2]) * k];
    out.hR = rel(vec(p, 'handR'), r.shR, N.shR, ka);
    out.hL = rel(vec(p, 'handL'), r.shL, N.shL, ka);
    const fR = rel(vec(p, 'footR'), r.hipR, N.hipR, kl), fL = rel(vec(p, 'footL'), r.hipL, N.hipL, kl);
    // feet: keep planted feet on the ground (rig ankle height -> 0)
    const gy = (q: V3, f: V3): V3 => [q[0], Math.max(0, (f[1] - (o.ankle ?? o.rig!.ankle)) * K), q[2]];
    out.fR = gy(fR, vec(p, 'footR'));
    out.fL = gy(fL, vec(p, 'footL'));
  }
  for (const [from, to] of Object.entries(o.map ?? {})) {
    const v = p[from];
    if (v === undefined) continue;
    out[to] = typeof v === 'number' ? v : (o.scale?.includes(from) ? vm(v as V3, K) : ([...(v as V3)] as V3));
  }
  return out;
}

/** a hero sampler from a rig sampler: the hero's base pose, the rig marks, then hero-only extras */
export function sketch(base: Pose, rig: (t: number) => OldPose, o: SketchOpts, extra?: (t: number, p: Pose) => Pose) {
  return (t: number): Pose => {
    const p = { ...base, ...fromRig(rig(t), o) };
    return extra ? { ...p, ...extra(t, p) } : p;
  };
}
