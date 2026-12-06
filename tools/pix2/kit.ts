/**
 * Drawing kit shared by the frame-by-frame heroes: volumes seen from any
 * facing (hull of projected rings), limbs as tapered organic strokes with
 * anatomy profiles, flat 3D cut-outs (shields, blades, banners) and smears.
 * Every helper returns plain layers; heroes decorate them by hand.
 */
import { type P2, type Layer, type Mat, type LayerOpts, add2, sub2, mul2, norm2, perp2, len2, lerp2 } from './paint';
import { type V3, va, vs, vm, vn, vcross, vl, vdot, rotYv } from './pose';
import type { Ctx } from './hero';

/** convex hull (monotone chain) */
export function hull(pts: P2[]): P2[] {
  const p = pts.slice().sort((a, b) => a.x - b.x || a.y - b.y);
  if (p.length < 3) return p;
  const cr = (o: P2, a: P2, b: P2) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
  const lo: P2[] = [], up: P2[] = [];
  for (const q of p) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); }
  for (let i = p.length - 1; i >= 0; i--) { const q = p[i]; while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop(); up.push(q); }
  return lo.slice(0, -1).concat(up.slice(0, -1));
}

/** a body frame: origin + right/up/fwd axes in char space (right = the hero's own LEFT, +x) */
export interface Frame { o: V3; x: V3; y: V3; z: V3 }
export const at = (F: Frame, x: number, y: number, z: number): V3 => va(F.o, va(va(vm(F.x, x), vm(F.y, y)), vm(F.z, z)));
/** frame from yaw (deg, turning toward +x), lean (deg, forward) and roll (deg, toward +x) */
export function frame(o: V3, yaw = 0, lean = 0, roll = 0): Frame {
  const r = (deg: number) => (deg * Math.PI) / 180;
  // start upright, apply roll (around z), lean (around x), yaw (around y)
  let x: V3 = [Math.cos(r(roll)), -Math.sin(r(roll)), 0];
  let y: V3 = [Math.sin(r(roll)), Math.cos(r(roll)), 0];
  let z: V3 = [0, 0, 1];
  const lx = (p: V3): V3 => [p[0], p[1] * Math.cos(r(lean)) - p[2] * Math.sin(r(lean)), p[1] * Math.sin(r(lean)) + p[2] * Math.cos(r(lean))];
  x = lx(x); y = lx(y); z = lx(z);
  x = rotYv(x, yaw); y = rotYv(y, yaw); z = rotYv(z, yaw);
  return { o, x, y, z };
}

/** ring of points (ellipse rx by rz) around a frame's y axis at height h */
export function ring(F: Frame, h: number, rx: number, rz: number, n = 14, zoff = 0): V3[] {
  return Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2; return at(F, Math.cos(a) * rx, h, Math.sin(a) * rz + zoff); });
}

/** silhouette of a volume given by rings: hull of their projections, optionally smoothed */
export function volume(c: Ctx, L: Layer, rings: V3[][]) {
  const pts = hull(rings.flat().map((p) => c.pr(p)));
  c.P.poly(L, pts);
  return pts;
}

/** how much a char-space direction faces the viewer (-1..1) */
export function facing(c: Ctx, n: V3) {
  const cam: V3 = vn([-Math.sin((c.d * Math.PI) / 4) * 0.82, 0.57, Math.cos((c.d * Math.PI) / 4) * 0.82]);
  return vdot(vn(n), cam);
}

/**
 * organic limb: a stroke hip->knee->ankle (or shoulder->elbow->wrist) with a width profile.
 * `w` = [root, mid-upper (muscle), joint, mid-lower (calf/forearm), end].
 */
export function limb(c: Ctx, L: Layer, a: V3, b: V3, e: V3, w: number[]) {
  const A = c.pr(a), B = c.pr(b), C = c.pr(e);
  // sample a slightly rounded joint: the inside of the bend stays tight, the outside keeps a point
  const l1 = len2(sub2(B, A)), l2 = len2(sub2(C, B));
  const tj = l1 / Math.max(1e-3, l1 + l2);
  const prof = (t: number) => {
    if (t < tj) { const k = t / tj; return k < 0.45 ? w[0] + (w[1] - w[0]) * (k / 0.45) : w[1] + (w[2] - w[1]) * ((k - 0.45) / 0.55); }
    const k = (t - tj) / Math.max(1e-3, 1 - tj);
    return k < 0.4 ? w[2] + (w[3] - w[2]) * (k / 0.4) : w[3] + (w[4] - w[3]) * ((k - 0.4) / 0.6);
  };
  c.P.stroke(L, [A, B, C], prof, { smooth: false });
  return { A, B, C };
}

/** a flat cut-out in 3D (shield face, blade, banner): outline in local (u, v) coordinates of a plane */
export function plate(c: Ctx, L: Layer, o: V3, u: V3, v: V3, outline: [number, number][]) {
  const pts = outline.map(([a, b]) => c.pr(va(o, va(vm(u, a), vm(v, b)))));
  c.P.poly(L, pts);
  return pts;
}
export const onPlate = (c: Ctx, o: V3, u: V3, v: V3, a: number, b: number) => c.pr(va(o, va(vm(u, a), vm(v, b))));

/** the side of a plane that faces the viewer: true = front (n toward camera) */
export const plateFront = (c: Ctx, u: V3, v: V3) => facing(c, vcross(u, v)) > 0;

/**
 * smear: a crescent between two arcs (the weapon's tip path and a path nearer the hand) over the
 * last few frames. Leading edge bright, trailing edge thin. Returns the layer.
 */
export function smear(c: Ctx, L: Layer, tips: V3[], roots: V3[], o: { thick?: number } = {}) {
  if (tips.length < 2) return L;
  const T = tips.map((p) => c.pr(p)), R = roots.map((p) => c.pr(p));
  // outer arc = tips (old -> new), inner arc = roots, tapering at the old end
  const n = T.length;
  const inner = R.map((r, i) => lerp2(T[i], r, (i / (n - 1)) * (o.thick ?? 1)));
  const poly: P2[] = [...T, ...inner.slice().reverse()];
  c.P.poly(L, poly);
  return { L, T, inner };
}

export const lerpV = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export { va, vs, vm, vn, vcross, vl, vdot, add2, sub2, mul2, norm2, perp2, len2, lerp2 };
export type { Mat, LayerOpts };
