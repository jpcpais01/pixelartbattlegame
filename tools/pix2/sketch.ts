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
}

const num = (p: OldPose, k: string) => ((p[k] as number) ?? 0);
const vec = (p: OldPose, k: string) => p[k] as V3;

/** convert one rig pose into hero marks */
export function fromRig(p: OldPose, o: SketchOpts): Pose {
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
