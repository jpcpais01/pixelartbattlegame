/**
 * Shared pieces for humanoid frame-by-frame heroes: where the body is for a
 * pose (frames + joint marks, no bones), and drawing helpers for legs, arms,
 * faces, hair locks, capes and weapon smears. Every helper only draws
 * shapes; each hero still designs its own look on top.
 */
import type { Ctx } from './hero';
import { type Mat, type Layer, type P2, lerp2, add2 } from './paint';
import { type Pose, type V3, bend, va, vs, vm, vn, vlerp, vcross, rotYv, E } from './pose';
import { frame, at, ring, volume, limb, facing, hull, type Frame } from './kit';

export interface Dims {
  shin: number; thigh: number; upper: number; fore: number; ank: number;
  /** hip joint half width, shoulder half width */
  hipW: number; shW: number;
  /** pelvis -> chest centre, chest -> head centre */
  chest: number; head: number;
  /** head drawing scale */
  hs: number;
}

export interface Body {
  Fp: Frame; Fc: Frame; Fh: Frame;
  hipR: V3; hipL: V3; kneeR: V3; kneeL: V3; ankR: V3; ankL: V3; fR: V3; fL: V3;
  shR: V3; shL: V3; elR: V3; elL: V3; hR: V3; hL: V3;
}

export const n = (p: Pose, k: string, d = 0) => (p[k] as number) ?? d;
export const v3 = (p: Pose, k: string) => p[k] as V3;

/** body frames and joints for a pose (pel, yaw, lean, roll, hYaw, hTilt, fR, fL, hR, hL) */
export function body(p: Pose, D: Dims): Body {
  const pel = v3(p, 'pel');
  const yaw = n(p, 'yaw'), lean = n(p, 'lean'), roll = n(p, 'roll');
  const Fp = frame(pel, yaw * 0.35 + n(p, 'hipYaw'), lean * 0.25, roll * 0.5);
  const Fc = frame(at(frame(pel, yaw, lean, roll), 0, D.chest, 0), yaw, lean, roll);
  const Fh0 = frame(at(Fc, 0, D.head, 1), yaw + n(p, 'hYaw'), lean * 0.3 + n(p, 'hTilt'), roll * 0.5 + n(p, 'hRoll'));
  const Fh: Frame = { o: Fh0.o, x: vm(Fh0.x, D.hs), y: vm(Fh0.y, D.hs), z: vm(Fh0.z, D.hs) };
  const fR = v3(p, 'fR'), fL = v3(p, 'fL');
  const ankR = va(fR, [0, D.ank, 0]), ankL = va(fL, [0, D.ank, 0]);
  const hipR = at(Fp, -D.hipW, -1.2, 0), hipL = at(Fp, D.hipW, -1.2, 0);
  const kneeR = bend(hipR, ankR, D.thigh, D.shin, va(vm(Fp.z, 1), vm(Fp.x, -0.25)));
  const kneeL = bend(hipL, ankL, D.thigh, D.shin, va(vm(Fp.z, 1), vm(Fp.x, 0.25)));
  const shR = at(Fc, -D.shW, D.chest * 0.45, -0.4), shL = at(Fc, D.shW, D.chest * 0.45, -0.4);
  const hR = v3(p, 'hR'), hL = v3(p, 'hL');
  const elR = bend(shR, hR, D.upper, D.fore, va(vm(Fc.z, -0.7), va(vm(Fc.x, -0.5), [0, -0.6, 0])));
  const elL = bend(shL, hL, D.upper, D.fore, va(vm(Fc.z, -0.6), va(vm(Fc.x, 0.7), [0, -0.5, 0])));
  return { Fp, Fc, Fh, hipR, hipL, kneeR, kneeL, ankR, ankL, fR, fL, shR, shL, elR, elL, hR, hL };
}

/** squash & stretch around the feet: wraps the context's projection, returns the restore fn */
export function squash(c: Ctx, sq: number) {
  const pr0 = c.pr;
  const k = 1 + (1 - sq) * 0.6;
  c.pr = (q: V3) => pr0([q[0] * k, q[1] * sq, q[2] * k]);
  return { S: (q: V3): V3 => [q[0] * k, q[1] * sq, q[2] * k], restore: () => { c.pr = pr0; } };
}

export const zOf = (c: Ctx, q: V3) => c.pr(q).z;

export interface LegLook {
  thigh: Mat; shin: Mat; boot: Mat;
  /** widths [hip, thigh, knee, calf, ankle] */
  w?: number[];
  /** boot: length forward, half width, top height above the ankle */
  bootLen?: number; bootW?: number; bootTop?: number;
  /** cuff/fold line on the boot top */
  cuff?: Mat;
  /** pattern on the thigh */
  thighPattern?: (x: number, y: number) => number;
  /** draw the thigh at all (long skirts hide it) */
  noThigh?: boolean;
  shinForm?: 'cyl' | 'round' | 'metal';
}

export function leg(c: Ctx, B: Body, p: Pose, side: 'R' | 'L', look: LegLook) {
  const P = c.P;
  const hip = side === 'R' ? B.hipR : B.hipL, knee = side === 'R' ? B.kneeR : B.kneeL, ank = side === 'R' ? B.ankR : B.ankL, foot = side === 'R' ? B.fR : B.fL;
  const toe = n(p, side === 'R' ? 'tR' : 'tL');
  const lz = zOf(c, knee) + (zOf(c, ank) - zOf(c, hip)) * 0.2;
  const w = look.w ?? [6.5, 6.4, 5, 5.4, 4.2];
  if (!look.noThigh) {
    const T = c.L('thigh' + side, look.thigh, lz - 0.3, { form: 'cyl', pattern: look.thighPattern, frame: look.thighPattern ? { o: c.pr(hip), u: { x: 1, y: 0 }, v: { x: 0, y: 1 } } : undefined });
    limb(c, T, hip, knee, vlerp(knee, ank, 0.25), [w[0], w[1], w[2], w[2], w[2]]);
  }
  const S = c.L('shin' + side, look.shin, lz, { form: look.shinForm ?? 'cyl', sep: look.shin === look.thigh ? false : true });
  limb(c, S, vlerp(hip, knee, 0.75), knee, ank, [w[2], w[2] * 1.02, w[2], w[3], w[4]]);
  // boot
  const fwd = rotYv([0, 0, 1], n(p, 'yaw') * 0.3);
  const tdir = vn(va(fwd, [0, Math.sin((toe * Math.PI) / 180) * 0.45, 0]));
  const bl = look.bootLen ?? 5, bw = look.bootW ?? 2.8, bt = look.bootTop ?? 2;
  const heel = va(ank, va(vm(tdir, -2), [0, -2, 0]));
  const toeP = va(foot, va(vm(tdir, bl), [0, 0.6, 0]));
  const sideV = vn(vcross([0, 1, 0], tdir));
  const Bt = c.L('boot' + side, look.boot, lz + 0.25, { form: 'round', sep: true });
  const pts = [va(heel, vm(sideV, bw)), va(ank, va(vm(sideV, bw * 1.05), [0, bt, 0])), va(ank, va(vm(sideV, -bw * 1.05), [0, bt, 0])), va(heel, vm(sideV, -bw)), va(toeP, vm(sideV, -bw * 0.65)), va(toeP, vm(sideV, bw * 0.65)), va(toeP, [0, 0.8, 0.8])];
  P.poly(Bt, hull(pts.map((q) => c.pr(q))));
  if (look.cuff) {
    const C = c.L('cuff' + side, look.cuff, lz + 0.3, { form: 'round', sep: true });
    const cc = c.pr(va(ank, [0, bt + 0.8, 0]));
    P.ellipse(C, cc, bw * 1.15, 1.6, 0);
  }
  return { lz, toe: toeP, knee, ank };
}

export interface ArmLook {
  upper: Mat; fore: Mat; hand: Mat;
  w?: number[];
  /** sleeve flare at the wrist (cuff) */
  cuff?: Mat;
  handR?: number;
  upperPattern?: (x: number, y: number) => number;
}

export function arm(c: Ctx, B: Body, side: 'R' | 'L', look: ArmLook, zBias = 0) {
  const P = c.P;
  const sh = side === 'R' ? B.shR : B.shL, el = side === 'R' ? B.elR : B.elL, h = side === 'R' ? B.hR : B.hL;
  const az = Math.max(zOf(c, el), zOf(c, h) - 0.5, zOf(c, sh) + 0.6) + zBias;
  const w = look.w ?? [5.5, 5, 4.2, 4.4, 3.6];
  const U = c.L('upper' + side, look.upper, az, { form: 'cyl', pattern: look.upperPattern, frame: look.upperPattern ? { o: c.pr(sh), u: { x: 1, y: 0 }, v: { x: 0, y: 1 } } : undefined });
  limb(c, U, sh, el, vlerp(el, h, 0.2), [w[0], w[1], w[2], w[2], w[2]]);
  const F = c.L('fore' + side, look.fore, az + 0.1, { form: 'cyl', sep: look.fore !== look.upper });
  limb(c, F, vlerp(sh, el, 0.8), el, vlerp(el, h, 0.9), [w[2], w[2], w[2], w[3], w[4]]);
  if (look.cuff) {
    const cc = c.pr(vlerp(h, el, 0.28));
    const CF = c.L('acuff' + side, look.cuff, az + 0.2, { form: 'round', sep: true });
    const ang = Math.atan2(c.pr(el).y - c.pr(h).y, c.pr(el).x - c.pr(h).x) + Math.PI / 2;
    P.ellipse(CF, cc, w[3] * 0.7, 1.8, ang);
  }
  const hr = look.handR ?? 2.4;
  const H = c.L('hand' + side, look.hand, az + 0.3, { form: 'round', sep: true });
  const hc = c.pr(h);
  P.ellipse(H, hc, hr, hr * 0.92, 0);
  return { az, hc };
}

export interface FaceLook {
  skin: Mat; eye: Mat;
  /** face patch: azimuth range (deg) and elevation rows */
  az?: number; elTop?: number; elBot?: number;
  /** eye height / spacing / size */
  eyeY?: number; eyeX?: number; eyeH?: number;
  /** eye white/iris colour (2px eyes with a coloured lower pixel) */
  iris?: [number, number, number];
  /** draw the face clipped to a layer (helmet / hood opening) */
  clip?: Layer;
  r?: number;
  blush?: [number, number, number];
}

/** a face patch on the front of the head sphere, eyes that turn with it; returns the face layer */
export function face(c: Ctx, Fh: Frame, p: Pose, look: FaceLook, z: number) {
  const P = c.P;
  const r = look.r ?? 7.2;
  const F = c.L('face', look.skin, z, { form: 'round', clip: look.clip, shade: 0.7 });
  const fo: V3[] = [];
  const A = look.az ?? 70, top = look.elTop ?? 14, bot = look.elBot ?? -48;
  for (let ai = -4; ai <= 4; ai++) for (const el of [top, (top + bot) * 0.33, (top + bot) * 0.66, bot]) {
    const a = ((ai / 4) * A * Math.PI) / 180, e = (el * Math.PI) / 180;
    const rr = r * (el < -30 ? 0.86 : 1);
    fo.push(at(Fh, Math.sin(a) * Math.cos(e) * rr * 0.92, Math.sin(e) * rr, Math.cos(a) * Math.cos(e) * rr));
  }
  const vis = fo.filter((q) => facing(c, vs(q, Fh.o)) > 0.02);
  if (vis.length > 2) P.poly(F, hull(vis.map((q) => c.pr(q))));
  const blink = n(p, 'blink') > 0.5;
  const ey = look.eyeY ?? -0.8, ex = look.eyeX ?? 2.5, eh = look.eyeH ?? 2;
  const eyes: P2[] = [];
  for (const sx of [-1, 1]) {
    const a = Math.asin(Math.min(1, (sx * ex) / r));
    const nrm: V3 = [Math.sin(a), ey / r, Math.cos(a)];
    const e3 = at(Fh, nrm[0] * r * 0.96, ey, nrm[2] * r * 0.98);
    if (facing(c, vs(e3, Fh.o)) < 0.18) continue;
    const q = c.pr(e3);
    eyes.push(q);
    const EY = c.L('eye', look.eye, z + 0.05, { form: 'flat', noLine: true, clip: F });
    if (blink) { P.dot(EY, q.x, q.y + 0.5, 0); P.dot(EY, q.x + sx * 0.0 + 1, q.y + 0.5, 1); }
    else for (let k = 0; k < eh; k++) P.dot(EY, q.x, q.y - 0.5 + k, k === eh - 1 && look.iris ? 3 : 0);
    if (look.blush) {
      const bq = c.pr(at(Fh, nrm[0] * r * 0.9 + sx * 1.2, ey - 2.4, nrm[2] * r * 0.9));
      const BL = c.L('blush', { ramp: [look.blush, look.blush, look.blush, look.blush, look.blush, look.blush] }, z + 0.04, { form: 'flat', noLine: true, clip: F });
      P.dot(BL, bq.x, bq.y, 3);
    }
  }
  return { F, eyes };
}

/** ring stroke on the visible (near) half of a body frame ring: belts, collars, bands */
export function band(c: Ctx, L: Layer, F: Frame, h: number, rx: number, rz: number, w: number) {
  const pts = ring(F, h, rx, rz, 28);
  const mid = zOf(c, at(F, 0, h, 0));
  const vis = pts.filter((q) => zOf(c, q) >= mid - 0.4).map((q) => c.pr(q)).sort((a, b) => a.x - b.x);
  if (vis.length > 1) c.P.stroke(L, vis, w, { cap: false });
  return vis;
}

/** cloth panel hanging from two top points along a strand (tabards, loincloths, coat tails) */
export function panel(c: Ctx, L: Layer, topL: V3, topR: V3, strand: V3[], halfW: number[], side: V3) {
  if (!strand.length) return [];
  const pts: P2[] = [c.pr(topL), c.pr(topR)];
  const R: P2[] = [], Lf: P2[] = [];
  strand.slice(1).forEach((q, i) => {
    const hw = halfW[Math.min(halfW.length - 1, i)];
    R.push(c.pr(va(q, vm(side, hw))));
    Lf.push(c.pr(va(q, vm(side, -hw))));
  });
  const poly = [...pts, ...R, ...Lf.reverse()];
  c.P.poly(L, poly);
  return poly;
}

/** cape from three edge strands (left, centre, right) hanging from shoulder points */
export function cape(c: Ctx, L: Layer, top: V3[], sL: V3[], sC: V3[], sR: V3[]) {
  if (!sL.length || !sC.length || !sR.length) return null;
  const outline: P2[] = [...top.map((q) => c.pr(q)), ...sR.slice(1).map((q) => c.pr(q)), c.pr(sC[sC.length - 1]), ...sL.slice(1).reverse().map((q) => c.pr(q))];
  c.P.blob(L, outline);
  return outline;
}

/**
 * weapon smear sampled over the last ~1.6 frames: `tip` and `root` give the weapon's outer and
 * inner points for any pose. Bright leading band, thin tail.
 */
export function smearArc(c: Ctx, m: Mat, z: number, tipRoot: (q: Pose) => [V3, V3], span = 1.7) {
  const P = c.P;
  const T: P2[] = [], R: P2[] = [];
  for (let i = 0; i <= 12; i++) {
    const q = c.at(c.t - c.dt * span * (1 - i / 12));
    const [tp, rt] = tipRoot(q);
    T.push(c.pr(tp)); R.push(c.pr(rt));
  }
  const nn = T.length;
  const inner = R.map((r, i) => lerp2(T[i], r, 0.2 + 0.8 * (i / (nn - 1))));
  const L = c.L('smear', m, z, { form: 'flat', base: 3, noCast: true });
  P.poly(L, [...T, ...inner.slice().reverse()]);
  P.stroke(L, T.slice(Math.floor(nn * 0.5)), 2, { cap: false });
  for (let i = Math.floor(nn * 0.45); i < nn; i++) P.dot(L, T[i].x, T[i].y, 5, true);
  for (let i = 0; i < Math.floor(nn * 0.35); i++) P.dot(L, T[i].x, T[i].y, 2, true);
  return L;
}

/** a standard 8-key run cycle; heroes tune bounce, lean, stride and arm swing */
export function runCycle(o: { pelY: number; bounce?: number; lean?: number; stride?: number; lift?: number; swing?: number; hR: V3; hL: V3; extra?: (s: number, c: number) => Pose }): Pose[] {
  const P: Pose[] = [];
  for (let i = 0; i < 8; i++) {
    const ph = (i / 8) * Math.PI * 2;
    const s = Math.sin(ph), cc = Math.cos(ph);
    const st = o.stride ?? 8, lf = o.lift ?? 4.5, sw = o.swing ?? 5;
    const liftR = Math.max(0, -s), liftL = Math.max(0, s);
    P.push({
      pel: [0, o.pelY - Math.abs(cc) * (o.bounce ?? 1.5) + 0.5, 1.2],
      lean: o.lean ?? 12, yaw: s * 9, roll: cc * 2,
      fR: [-4.2, liftR * lf, 1.5 + s * st], fL: [4.2, liftL * lf, 1.5 - s * st], tR: -s * 30, tL: s * 30,
      hR: va(o.hR, [0, Math.max(0, s) * 2, -s * sw]), hL: va(o.hL, [0, Math.max(0, -s) * 2, s * sw]),
      hYaw: -s * 4,
      ...(o.extra?.(s, cc) ?? {}),
    });
  }
  return P;
}

export { E, lerp2, add2, vlerp, band as beltBand, volume, ring, at, facing, hull };
