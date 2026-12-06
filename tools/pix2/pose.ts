/**
 * Key poses, timing and secondary motion for frame-by-frame heroes.
 *
 * A pose is just a bag of named marks (where a hand, a foot, the sword tip,
 * the head is) plus numbers (squash, smear, expression...). Nothing is a
 * bone: the hero's draw function decides how to draw a body between marks,
 * and may stretch, squash or redesign any shape per frame. Keys carry their
 * own easing (spacing) and are joined by Catmull-Rom so marks travel on arcs.
 */
export type V3 = [number, number, number];
export type Val = number | V3;
export type Pose = Record<string, Val>;
export type Ease = (t: number) => number;

export const E = {
  lin: (t: number) => t,
  in: (t: number) => t * t,
  out: (t: number) => 1 - (1 - t) * (1 - t),
  io: (t: number) => (t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) * (1 - t)),
  in3: (t: number) => t * t * t,
  out3: (t: number) => 1 - Math.pow(1 - t, 3),
  out5: (t: number) => 1 - Math.pow(1 - t, 5),
  /** snap past the key and settle */
  back: (t: number) => { const c = 1.7; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); },
  /** hold, then go */
  hold: (t: number) => (t < 0.5 ? 0 : E.io((t - 0.5) * 2)),
  step: (t: number) => (t < 1 ? 0 : 1),
  smooth: (t: number) => t * t * (3 - 2 * t),
};

export interface Key { t: number; p: Pose; e?: Ease }

export const v = (x: number, y: number, z: number): V3 => [x, y, z];
export const va = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const vs = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const vm = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];
export const vl = (a: V3) => Math.hypot(a[0], a[1], a[2]);
export const vn = (a: V3): V3 => { const l = vl(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export const vlerp = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const vdot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const vcross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
/** rotate around the vertical axis (degrees) */
export const rotYv = (p: V3, deg: number): V3 => { const c = Math.cos((deg * Math.PI) / 180), s = Math.sin((deg * Math.PI) / 180); return [p[0] * c + p[2] * s, p[1], -p[0] * s + p[2] * c]; };

function crv(p0: number, p1: number, p2: number, p3: number, t: number) {
  const t2 = t * t, t3 = t2 * t;
  return 0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
}

/**
 * Sample a key track. Missing fields fall back to `base`. `arc` (0..1) blends between straight
 * interpolation and a Catmull-Rom arc through neighbouring keys (1 = full arcs).
 */
export function track(base: Pose, keys: Key[], loop: boolean, arc = 0.85): (t: number) => Pose {
  const K = keys.map((k) => ({ ...k, p: { ...base, ...k.p } }));
  if (loop && K[K.length - 1].t < 1) K.push({ t: 1, p: K[0].p, e: K[0].e });
  const n = K.length;
  return (t: number) => {
    if (n === 1) return K[0].p;
    t = loop ? ((t % 1) + 1) % 1 : Math.max(0, Math.min(1, t));
    let i = 0;
    while (i < n - 2 && t > K[i + 1].t) i++;
    const a = K[i], b = K[i + 1];
    const raw = Math.max(0, Math.min(1, (t - a.t) / Math.max(1e-6, b.t - a.t)));
    const k = (b.e ?? E.io)(raw);
    const pa = loop ? K[(i - 1 + n - 1) % (n - 1)] : K[Math.max(0, i - 1)];
    const pb = loop ? K[(i + 2) % (n - 1)] : K[Math.min(n - 1, i + 2)];
    const out: Pose = {};
    for (const key of Object.keys(b.p)) {
      const A = a.p[key], B = b.p[key];
      if (A === undefined) { out[key] = B; continue; }
      if (typeof A === 'number') {
        const lin = A + ((B as number) - A) * k;
        const cr = crv((pa.p[key] as number) ?? A, A, B as number, (pb.p[key] as number) ?? (B as number), k);
        out[key] = lin + (cr - lin) * arc;
      } else {
        const P0 = (pa.p[key] as V3) ?? A, P3 = (pb.p[key] as V3) ?? (B as V3);
        out[key] = [0, 1, 2].map((c) => {
          const lin = A[c] + ((B as V3)[c] - A[c]) * k;
          const cr = crv(P0[c], A[c], (B as V3)[c], P3[c], k);
          return lin + (cr - lin) * arc;
        }) as V3;
      }
    }
    return out;
  };
}

/** add offsets: numbers add, vectors add */
export function plus(p: Pose, d: Pose): Pose {
  const o: Pose = { ...p };
  for (const k of Object.keys(d)) {
    const a = o[k], b = d[k];
    if (a === undefined) { o[k] = b; continue; }
    o[k] = typeof a === 'number' ? a + (b as number) : va(a as V3, b as V3);
  }
  return o;
}

/**
 * middle joint between `a` and `c` for a limb of segment lengths l1, l2, bending toward `pole`.
 * Unlike a bone chain, a limb may stretch (smears, lunges) and squash: if the reach is longer than
 * the limb, the joint sits on the line and the limb is drawn stretched.
 */
export function bend(a: V3, c: V3, l1: number, l2: number, pole: V3): V3 {
  const d = vs(c, a);
  const dl = vl(d) || 1e-6;
  const dir = vm(d, 1 / dl);
  if (dl >= l1 + l2) return va(a, vm(dir, (dl * l1) / (l1 + l2)));
  const x = (dl * dl + l1 * l1 - l2 * l2) / (2 * dl);
  const h = Math.sqrt(Math.max(0, l1 * l1 - x * x));
  let pp = vs(pole, vm(dir, vdot(pole, dir)));
  if (vl(pp) < 1e-5) pp = [0, 0, 1];
  return va(va(a, vm(dir, x)), vm(vn(pp), h));
}

// ------------------------------------------------------------------ secondary motion
export interface StrandSpec {
  /** anchor mark name, or function of the pose */
  root: (p: Pose) => V3;
  /** rest direction (unit-ish) of the strand from the root, in char space, may depend on the pose */
  rest: (p: Pose) => V3;
  segs: number;
  len: number;
  /** pull back to the rest shape (0..1 per step) */
  stiff?: number;
  /** velocity kept per step */
  damp?: number;
  /** gravity per step */
  grav?: number;
  /** a floor the points stay above */
  floor?: number;
}

/**
 * simulate a strand (cape edge, plume, hair lock, tassel) over an animation and return its points
 * per frame. Loops run three cycles so the first frame already carries the motion of the last.
 */
export function simulate(spec: StrandSpec, sample: (t: number) => Pose, frames: number, loop: boolean, dur: number): V3[][] {
  const sub = 8;
  const steps = frames * sub;
  const rest = (p: Pose) => {
    const r = spec.root(p), d = vn(spec.rest(p));
    return Array.from({ length: spec.segs + 1 }, (_, i) => va(r, vm(d, (spec.len * i) / spec.segs)));
  };
  let pts = rest(sample(0));
  let prev = pts.map((q) => [...q] as V3);
  const out: V3[][] = [];
  const cycles = loop ? 3 : 1;
  const stiff = spec.stiff ?? 0.12, damp = spec.damp ?? 0.86, grav = spec.grav ?? 0.0;
  const seg = spec.len / spec.segs;
  const dtScale = Math.min(2, (dur / frames) / (1 / 12));
  for (let c = 0; c < cycles; c++) {
    for (let s = 0; s < steps; s++) {
      const t = loop ? s / steps : Math.min(1, s / (steps - sub));
      const p = sample(t);
      const R = rest(p);
      const np = pts.map((q, i) => {
        if (i === 0) return R[0];
        const vel = vm(vs(q, prev[i]), damp);
        let n = va(q, vel);
        n = va(n, [0, -grav * dtScale, 0]);
        n = vlerp(n, R[i], Math.min(1, stiff * dtScale * (0.6 + 0.4 * (1 - i / spec.segs))));
        return n;
      });
      // keep segment lengths
      for (let it = 0; it < 2; it++) for (let i = 1; i < np.length; i++) {
        const d = vs(np[i], np[i - 1]);
        const l = vl(d) || 1e-6;
        np[i] = va(np[i - 1], vm(d, seg / l));
        if (spec.floor !== undefined && np[i][1] < spec.floor) np[i][1] = spec.floor;
      }
      prev = pts;
      pts = np;
      if (c === cycles - 1 && s % sub === 0) out.push(pts.map((q) => [...q] as V3));
    }
  }
  while (out.length < frames) out.push(out[out.length - 1]);
  return out.slice(0, frames);
}
