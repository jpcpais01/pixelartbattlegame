/**
 * Frame-by-frame hero definition and the per-frame drawing context.
 *
 * Space for marks: units are pixels at full size; +x is the hero's LEFT side
 * (screen right when the hero faces the viewer), +y up, +z the way the hero
 * faces. All eight facings are drawn (0 S toward the viewer, 1 SE, 2 E, 3 NE,
 * 4 N away, 5 NW, 6 W, 7 SW); nothing is mirrored.
 */
import { Painter, type P2, type Layer, type Mat } from './paint';
import { type Pose, type V3, type StrandSpec, simulate } from './pose';
import { applyFix } from './rig';

export const KY = 1;
export const KZ = 0.55;

export interface AnimSpec {
  frames: number;
  loop: boolean;
  /** seconds the animation lasts in game (drives secondary motion) */
  dur: number;
  sample: (t: number) => Pose;
}

export interface Ctx {
  P: Painter;
  /** facing 0..4 */
  d: number;
  /** cos/sin of the facing: c = 1 toward the viewer, -1 away; s = 1 facing screen right */
  c: number;
  s: number;
  pr: (p: V3) => P2 & { z: number };
  pose: Pose;
  anim: string;
  t: number;
  f: number;
  frames: number;
  /** pose `k` frames earlier (smears, motion lines); clamps at the start for one-shots */
  past: (k: number) => Pose;
  strand: (name: string) => V3[];
  /** the pose at any time of this anim (smear arcs) */
  at: (t: number) => Pose;
  /** time span of one frame */
  dt: number;
  /** layer helper: z from a char-space point plus bias */
  L: (name: string, m: Mat, at: V3 | number, o?: import('./paint').LayerOpts) => Layer;
}

export interface Hero2 {
  id: string;
  /** cell size and feet anchor */
  W: number;
  H: number;
  ax: number;
  ay: number;
  /** run cycles per pixel travelled at full size */
  stride: number;
  anims: Record<string, AnimSpec>;
  strands?: Record<string, StrandSpec>;
  /** draws a frame; returns anchor marks in char space (head, chest, tip, handR, handL...) */
  draw: (c: Ctx) => Record<string, V3>;
  /** drawing scale (positions and widths) */
  scale?: number;
  /** head centre in char space (portrait crop) */
  bust: number;
  /** hand fixes over the rig: a pose delta for one frame (and optionally one facing) */
  fix?: (anim: string, f: number, d: number) => Pose | undefined;
  /** skins drawn by this hero (ids), and the switch that applies one (palette + shape branches) */
  skins?: string[];
  skin?: (id: string) => void;
}

export function view(d: number, ax: number, ay: number) {
  const yaw = (d * 45 * Math.PI) / 180;
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const pr = (p: V3) => {
    const xr = p[0] * c + p[2] * s;
    const zr = -p[0] * s + p[2] * c;
    return { x: ax + xr, y: ay - p[1] * KY + zr * KZ, z: zr * 0.82 + p[1] * 0.57 };
  };
  return { c, s, pr };
}

/** precompute secondary motion for every anim */
export function strandsFor(H: Hero2) {
  const out: Record<string, Record<string, V3[][]>> = {};
  for (const [an, spec] of Object.entries(H.anims)) {
    out[an] = {};
    for (const [sn, ss] of Object.entries(H.strands ?? {})) out[an][sn] = simulate(ss, spec.sample, spec.frames, spec.loop, spec.dur);
  }
  return out;
}

export function frameT(spec: AnimSpec, f: number) {
  return spec.loop ? f / spec.frames : spec.frames === 1 ? 0 : f / (spec.frames - 1);
}

/** draw one frame into a painter of size W x H with the feet at (ax, ay) */
export function drawFrame(H: Hero2, an: string, f: number, d: number, strands: Record<string, Record<string, V3[][]>>, W = H.W, Hh = H.H, ax = H.ax, ay = H.ay, zo?: Map<string, number>) {
  const spec = H.anims[an];
  const P = new Painter(W, Hh);
  P.zo = zo;
  const vw0 = view(d, ax, ay);
  const k = H.scale ?? 1;
  P.k = k;
  const vw = { ...vw0, pr: (p: V3) => { const q = vw0.pr(p); return { x: ax + (q.x - ax) * k, y: ay + (q.y - ay) * k, z: q.z }; } };
  const t = frameT(spec, f);
  const pose = applyFix(spec.sample(t), H.fix?.(an, f, d));
  const ctx: Ctx = {
    P, d, c: vw.c, s: vw.s, pr: vw.pr, pose, anim: an, t, f, frames: spec.frames,
    past: (k: number) => {
      const ff = spec.loop ? (((f - k) % spec.frames) + spec.frames) % spec.frames : Math.max(0, f - k);
      return spec.sample(frameT(spec, ff));
    },
    strand: (name: string) => strands[an]?.[name]?.[f] ?? [],
    at: (tt: number) => spec.sample(tt),
    dt: spec.loop ? 1 / spec.frames : 1 / Math.max(1, spec.frames - 1),
    L: (name, m, at, o) => P.layer(name, m, typeof at === 'number' ? at : vw.pr(at).z, o),
  };
  const marks = H.draw(ctx);
  return { P, marks, pr: vw.pr };
}
