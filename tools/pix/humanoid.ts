/**
 * Shared humanoid rig, drawing helpers and animation builders for the
 * hand-drawn heroes. Each hero file supplies its look (palette, head, outfit,
 * weapon) and its own action keys; walking, idling, hits, deaths and the
 * secondary motion (capes, hair, plumes following the body) live here so every
 * hero moves with the same care.
 */
import { Canvas, type RGB, add, sub, mul, norm, cross, dot, lerp3, ik, frameFrom, apply, mmul, rotX, rotY, rotZ, project, type V3, type M3, type Mat } from './core';
import { offset, springSeries, E, type Pose, type Key } from './anim';

export interface Body {
  upper: number; fore: number; thigh: number; shin: number; ankle: number;
  /** shoulder joint half width */
  shoulder: number;
  /** hip joint half width */
  hip: number;
  /** pelvis -> chest centre */
  torso: number;
  /** chest centre -> neck */
  neck: number;
  /** neck -> head centre */
  head: number;
  /** foot stance half width */
  stance: number;
}

export const HUMAN: Body = { upper: 0.2, fore: 0.19, thigh: 0.27, shin: 0.27, ankle: 0.07, shoulder: 0.2, hip: 0.09, torso: 0.3, neck: 0.17, head: 0.16, stance: 0.11 };

export const v3 = (p: Pose, k: string) => p[k] as V3;
export const n1 = (p: Pose, k: string) => (p[k] as number) ?? 0;

/** neutral pose for a body (hero files override pieces) */
export function basePose(b: Body, o: Pose = {}): Pose {
  const legLen = b.thigh + b.shin;
  return {
    pelvis: [0, b.ankle + legLen * 0.955 + 0.035, 0],
    hipYaw: 0, lean: 4, roll: 0, twist: 0,
    headYaw: 0, headPitch: 0,
    handR: [-b.shoulder - 0.01, 0.62, 0.17],
    handL: [b.shoulder - 0.03, 0.78, 0.2],
    footR: [-b.stance, b.ankle, 0.07],
    footL: [b.stance + 0.01, b.ankle, -0.05],
    toeR: 0, toeL: 0,
    wpn: [-0.12, 0.42, 0.9], wpnUp: [0, 0, -1],
    off: [0.3, 0.05, 1], offUp: [0, 1, 0.05],
    cape: 0.12, capeSide: 0, hair: 0.1, hairSide: 0,
    glow: 0, smear: 0, smearGold: 0,
    ...o,
  };
}

export interface Rig {
  b: Body;
  pelvis: V3; Rp: M3; Rc: M3; Rh: M3;
  chest: V3; neck: V3; head: V3;
  shR: V3; shL: V3; elR: V3; elL: V3; haR: V3; haL: V3;
  hipR: V3; hipL: V3; knR: V3; knL: V3; anR: V3; anL: V3;
  wpn: V3; off: V3;
  fwd: V3; up: V3; right: V3;
}

/** the rig and pose of the last solve (the one the hero's draw used); skins read it to fit armour and props */
export const LAST: { r: Rig | null; p: Pose | null } = { r: null, p: null };

export function solve(b: Body, p: Pose): Rig {
  const pelvis = v3(p, 'pelvis');
  const Rp = rotY(n1(p, 'hipYaw'));
  const Rc = mmul(mmul(mmul(Rp, rotY(n1(p, 'twist'))), rotX(n1(p, 'lean'))), rotZ(n1(p, 'roll')));
  const chest = add(pelvis, apply(Rc, [0, b.torso, 0]));
  const neck = add(chest, apply(Rc, [0, b.neck, 0.005]));
  const Rh = mmul(mmul(Rc, rotY(n1(p, 'headYaw'))), rotX(n1(p, 'headPitch') - n1(p, 'lean') * 0.45));
  const head = add(neck, apply(Rh, [0, b.head, 0.012]));
  const shR = add(chest, apply(Rc, [-b.shoulder, 0.11, -0.01]));
  const shL = add(chest, apply(Rc, [b.shoulder, 0.11, -0.01]));
  const armR = ik(shR, v3(p, 'handR'), b.upper, b.fore, apply(Rc, [-0.45, -0.25, -0.85]));
  const armL = ik(shL, v3(p, 'handL'), b.upper, b.fore, apply(Rc, [0.55, -0.35, -0.75]));
  const hipR = add(pelvis, apply(Rp, [-b.hip, -0.035, 0]));
  const hipL = add(pelvis, apply(Rp, [b.hip, -0.035, 0]));
  const legR = ik(hipR, v3(p, 'footR'), b.thigh, b.shin, apply(Rp, [-0.12, 0, 1]));
  const legL = ik(hipL, v3(p, 'footL'), b.thigh, b.shin, apply(Rp, [0.12, 0, 1]));
  const rig: Rig = {
    b, pelvis, Rp, Rc, Rh, chest, neck, head, shR, shL,
    elR: armR.mid, elL: armL.mid, haR: armR.end, haL: armL.end,
    hipR, hipL, knR: legR.mid, knL: legL.mid, anR: legR.end, anL: legL.end,
    wpn: norm(v3(p, 'wpn')), off: norm(v3(p, 'off')),
    fwd: apply(Rc, [0, 0, 1]), up: apply(Rc, [0, 1, 0]), right: apply(Rc, [-1, 0, 0]),
  };
  LAST.r = rig; LAST.p = p;
  return rig;
}

// ------------------------------------------------------------------ drawing helpers
export const camDir = (cv: Canvas): V3 => norm([Math.sin(cv.v.yaw * Math.PI / 180), 0.57, Math.cos(cv.v.yaw * Math.PI / 180)]);
/** how much a direction faces the viewer (-1..1) */
export const facing = (cv: Canvas, n: V3) => dot(norm(n), camDir(cv));
/** point in chest space */
export const cpt = (r: Rig, x: number, y: number, z: number): V3 => add(r.chest, apply(r.Rc, [x, y, z]));
/** point in head space */
export const hpt = (r: Rig, x: number, y: number, z: number): V3 => add(r.head, apply(r.Rh, [x, y, z]));
/** point in pelvis space (follows a little of the lean) */
export const ppt = (r: Rig, p: Pose, x: number, y: number, z: number): V3 => add(r.pelvis, apply(mmul(r.Rp, rotX(n1(p, 'lean') * 0.3)), [x, y, z]));

export interface LegLook { thigh: Mat; shin: Mat; boot: Mat; knee?: Mat; rT?: number; rS?: number; rB?: V3; cuff?: Mat; /** long skirts: draw only the lower shin (fraction of the shin hidden) */ hide?: number }
export function legs(cv: Canvas, r: Rig, p: Pose, L: LegLook) {
  for (const s of ['R', 'L'] as const) {
    const hip = s === 'R' ? r.hipR : r.hipL, kn = s === 'R' ? r.knR : r.knL, an = s === 'R' ? r.anR : r.anL;
    const rT = L.rT ?? 0.09, rS = L.rS ?? 0.08;
    if (L.hide === undefined) cv.capsule('thigh' + s, L.thigh, hip, kn, rT, rT * 0.9);
    cv.capsule('shin' + s, L.shin, L.hide === undefined ? kn : lerp3(kn, an, L.hide), an, rS, rS * 0.86);
    if (L.knee) {
      const kf = norm(add(sub(kn, hip), sub(kn, an)));
      cv.ellipsoid('knee' + s, L.knee, add(kn, mul(kf, 0.035)), [rS * 0.8, rS * 0.75, rS * 0.75], frameFrom(sub(hip, kn), kf), { bias: 0.02 });
    }
    if (L.cuff) cv.ellipsoid('cuff' + s, L.cuff, lerp3(kn, an, 0.72), [rS * 1.08, rS * 0.5, rS * 1.08], frameFrom(sub(kn, an), r.fwd), { bias: 0.01 });
    const toe = n1(p, s === 'R' ? 'toeR' : 'toeL');
    const Rf = mmul(r.Rp, rotX(-toe));
    const ff = norm(apply(Rf, [0, 0, 1]));
    const rb = L.rB ?? [0.068, 0.055, 0.11];
    cv.ellipsoid('boot' + s, L.boot, add(an, add(mul(ff, rb[2] * 0.4), [0, -0.025, 0])), rb, frameFrom(apply(Rf, [0, 1, 0]), ff));
  }
}

export interface ArmLook { upper: Mat; fore: Mat; hand: Mat; rU?: number; rF?: number; rH?: number; foreEnd?: number }
export function arm(cv: Canvas, r: Rig, s: 'R' | 'L', A: ArmLook) {
  const sh = s === 'R' ? r.shR : r.shL, el = s === 'R' ? r.elR : r.elL, ha = s === 'R' ? r.haR : r.haL;
  const rU = A.rU ?? 0.065, rF = A.rF ?? 0.068;
  cv.capsule('arm' + s, A.upper, sh, el, rU, rU * 0.92);
  cv.capsule('fore' + s, A.fore, el, ha, rF, A.foreEnd ?? rF * 1.12);
  cv.ellipsoid('hand' + s, A.hand, ha, [A.rH ?? 0.056, A.rH ?? 0.056, A.rH ?? 0.056]);
}

/** a flexible strand (hair, plume, scarf, tail) through points with tapering radius */
export function strand(cv: Canvas, name: string, m: Mat, pts: V3[], r0: number, r1: number, o: { bias?: number; decal?: boolean } = {}) {
  for (let i = 0; i < pts.length - 1; i++) {
    const k0 = i / (pts.length - 1), k1 = (i + 1) / (pts.length - 1);
    cv.capsule(name + i, m, pts[i], pts[i + 1], r0 + (r1 - r0) * k0, r0 + (r1 - r0) * k1, { bias: o.bias ?? 0, decal: o.decal });
  }
}

/** bell-shaped skirt / robe from the waist down: stacked ellipsoids widening to the hem */
export function bell(cv: Canvas, name: string, m: Mat, r: Rig, p: Pose, o: { top: number; bottom: number; r0: number; r1: number; depth?: number; sway?: V3; n?: number; bias?: number }) {
  const n = o.n ?? 5;
  const sway = o.sway ?? [0, 0, 0];
  for (let i = 0; i < n; i++) {
    const k = i / (n - 1);
    const y = o.top + (o.bottom - o.top) * k;
    const c = add(add(r.pelvis, apply(r.Rp, [0, y - r.pelvis[1], 0])), mul(sway, k * k));
    c[1] = y;
    const rr = o.r0 + (o.r1 - o.r0) * Math.pow(k, 0.85);
    cv.ellipsoid(name + i, m, c, [rr, 0.07 + 0.03 * k, rr * (o.depth ?? 0.85)], r.Rp, { bias: (o.bias ?? 0) - 0.002 * i });
  }
}

/** straight blade / shaft held at `from` along `dir` */
export function blade(cv: Canvas, name: string, m: Mat, from: V3, dir: V3, len: number, w0: number, w1: number, o: { bias?: number; emis?: number } = {}) {
  return cv.capsule(name, o.emis ? { ...m, emis: o.emis } : m, from, add(from, mul(dir, len)), w0, w1, { bias: o.bias ?? 0.01 });
}

/** a ring (chakram, halo) of radius R around centre c in the plane (u, v) */
export function ring(cv: Canvas, name: string, m: Mat, c: V3, u: V3, v: V3, R: number, w: number, o: { segs?: number; bias?: number; emis?: number } = {}) {
  const n = o.segs ?? 14;
  for (let i = 0; i < n; i++) {
    const a0 = (i / n) * Math.PI * 2, a1 = ((i + 1) / n) * Math.PI * 2;
    const p0 = add(c, add(mul(u, Math.cos(a0) * R), mul(v, Math.sin(a0) * R)));
    const p1 = add(c, add(mul(u, Math.cos(a1) * R), mul(v, Math.sin(a1) * R)));
    cv.capsule(name + i, o.emis ? { ...m, emis: o.emis } : m, p0, p1, w, w, { bias: o.bias ?? 0, snapEnds: false });
  }
}

/** cape from the shoulders down the back */
export function cape(cv: Canvas, r: Rig, p: Pose, outer: Mat, inner: Mat, o: { len?: number; w0?: number; w1?: number; tattered?: boolean; top?: number } = {}) {
  const c = n1(p, 'cape'), cs = n1(p, 'capeSide');
  const back = mul(r.fwd, -1);
  const top = add(r.chest, add(mul(r.up, o.top ?? 0.12), mul(back, 0.12)));
  const L = (o.len ?? 0.62) - c * 0.1;
  const flare = 0.05 + c * 0.42;
  const mid = add(add(top, [0, -L * 0.5, 0]), add(mul(back, flare * 0.45 + 0.04), mul(r.right, cs * 0.06)));
  const bot = add(add(top, [0, -L, 0]), add(mul(back, flare + 0.06), mul(r.right, cs * 0.14)));
  const w0 = o.w0 ?? 0.15, w1 = o.w1 ?? 0.24;
  const W = (k: number) => w0 + (w1 - w0) * k;
  const R = (q: V3, w: number) => add(q, mul(r.right, w));
  const pts: V3[] = [R(top, -W(0)), R(mid, -W(0.5)), R(bot, -W(1))];
  if (o.tattered) {
    // ragged hem: zig-zag points along the bottom
    for (let i = 1; i < 6; i++) {
      const k = i / 6;
      const q = R(bot, -W(1) + 2 * W(1) * k);
      pts.push(i % 2 ? add(q, [0, 0.07, 0]) : add(q, mul(back, 0.02)));
    }
  } else pts.push(add(bot, mul(back, 0.03)));
  pts.push(R(bot, W(1)), R(mid, W(0.5)), R(top, W(0)));
  cv.poly('cape', outer, pts, { back: inner, bias: -0.05 });
}

/** sword-swing smear: a crescent swept by `tip` samples around `pivot` */
export function smear(cv: Canvas, m: Mat, pivot: V3, trail: V3[], strength: number, inner = 0.7) {
  if (trail.length < 2 || strength <= 0.05) return;
  const v = cv.v;
  const L = cv.raw('smear', m, { noLine: true, bias: -0.02, emis: m.emis ?? 0.3 });
  const P = trail.map((q) => project(v, q));
  const H = project(v, pivot);
  for (let i = 0; i < P.length - 1; i++) {
    const a = P[i], b = P[i + 1];
    const tone = i === 0 ? 3 : i < P.length / 2 ? 2 : 1;
    const tri = [H, a, b];
    const minx = Math.floor(Math.min(...tri.map((q) => q.x))), maxx = Math.ceil(Math.max(...tri.map((q) => q.x)));
    const miny = Math.floor(Math.min(...tri.map((q) => q.y))), maxy = Math.ceil(Math.max(...tri.map((q) => q.y)));
    for (let y = miny; y <= maxy; y++) for (let x = minx; x <= maxx; x++) {
      const px = x + 0.5, py = y + 0.5;
      const d1 = (px - b.x) * (H.y - b.y) - (H.x - b.x) * (py - b.y);
      const d2 = (px - a.x) * (b.y - a.y) - (b.x - a.x) * (py - a.y);
      const d3 = (px - H.x) * (a.y - H.y) - (a.x - H.x) * (py - H.y);
      if ((d1 < 0 || d2 < 0 || d3 < 0) && (d1 > 0 || d2 > 0 || d3 > 0)) continue;
      const rr = Math.hypot(px - H.x, py - H.y), rmax = Math.max(Math.hypot(a.x - H.x, a.y - H.y), Math.hypot(b.x - H.x, b.y - H.y));
      if (rr < rmax * (inner + 0.15 * (1 - strength))) continue;
      cv.fill(L, x, y, Math.min(a.d, b.d) - 0.05, rr > rmax * 0.86 ? Math.min(4, tone + 1) : tone);
    }
  }
}

/** single bright pixels (sparks, glints, eyes) */
export function pixel(cv: Canvas, name: string, m: Mat, at: V3, tone = 3, o: { depthBias?: number; emis?: number } = {}) {
  return cv.decal(name, m, at, ['X'], { X: tone }, { depthBias: o.depthBias ?? 0.14, noLine: true, emis: o.emis });
}

/** a human head: skin ellipsoid + eyes that only show when they face the viewer */
export interface FaceLook {
  skin: Mat; eye: Mat;
  r?: V3;
  eyeX?: number; eyeY?: number;
  /** eye art, rows of 'X' (default 1x2) */
  eyeArt?: string[];
  eyeTone?: number;
  ear?: Mat;
  /** pointed elf ears */
  elf?: boolean;
}
export function head(cv: Canvas, r: Rig, f: FaceLook) {
  const R = f.r ?? [0.15, 0.155, 0.148];
  cv.ellipsoid('head', f.skin, r.head, R, r.Rh);
  if (f.ear || f.elf) for (const sx of [-1, 1]) {
    const a = hpt(r, sx * R[0] * 0.92, -0.01, -0.01);
    const tip = hpt(r, sx * (R[0] + (f.elf ? 0.1 : 0.03)), f.elf ? 0.06 : -0.01, -0.05);
    cv.capsule('ear' + sx, f.ear ?? f.skin, a, tip, 0.03, f.elf ? 0.012 : 0.025, { bias: -0.005 });
  }
  const fwd = apply(r.Rh, [0, 0, 1]);
  if (facing(cv, fwd) < -0.15) return;
  for (const sx of [-1, 1]) {
    const e = hpt(r, sx * (f.eyeX ?? 0.06), f.eyeY ?? -0.005, R[2] * 0.96);
    if (facing(cv, sub(e, r.head)) > 0.22) cv.decal('eye' + sx, f.eye, e, f.eyeArt ?? ['X', 'X'], { X: f.eyeTone ?? 1 }, { depthBias: 0.06, noLine: true });
  }
}

/** points of a hanging strand (hair, braid, scarf, ribbon) following the spring-driven `hair` / `hairSide` keys */
export function flow(r: Rig, p: Pose, root: V3, o: { len: number; n?: number; dir: V3; back?: number; grav?: number; side?: number; wave?: number; t?: number; phase?: number; stiff?: number }): V3[] {
  const n = o.n ?? 5;
  const h = n1(p, 'hair'), hs = n1(p, 'hairSide');
  const seg = o.len / n;
  const back = mul(r.fwd, -1);
  const pts: V3[] = [root];
  let d = norm(o.dir);
  let q = root;
  for (let i = 1; i <= n; i++) {
    const k = i / n;
    const st = o.stiff ?? 0.55;
    const want = norm(add(add(add([0, -(o.grav ?? 1), 0], mul(back, (o.back ?? 0.6) * h * (0.4 + k))), mul(r.right, (o.side ?? 0.5) * hs * k)),
      mul(r.right, (o.wave ?? 0) * Math.sin(((o.t ?? 0) * 2 - k * 0.8 + (o.phase ?? 0)) * Math.PI * 2) * k)));
    d = norm(add(mul(d, st), mul(want, 1 - st)));
    q = add(q, mul(d, seg));
    // never through the floor
    if (q[1] < 0.03) q = [q[0], 0.03, q[2]];
    pts.push(q);
  }
  return pts;
}

/** two-handed weapons: pull the off hand onto the weapon's grip line (pose key `grip` 0..1, `gripAt` distance along the weapon) */
export function twoHand(p: Pose, at = 0.26, drop: V3 = [0, -0.02, 0]): Pose {
  const g = n1(p, 'grip');
  if (g <= 0) return p;
  const w = norm(v3(p, 'wpn'));
  const tgt = add(add(v3(p, 'handR'), mul(w, n1(p, 'gripAt') || at)), drop);
  return { ...p, handL: lerp3(v3(p, 'handL'), tgt, Math.min(1, g)) };
}

// ------------------------------------------------------------------ animation builders
const S = (t: number) => Math.sin(t * Math.PI * 2);
const C = (t: number) => Math.cos(t * Math.PI * 2);

export function idleAnim(guard: Pose, o: { breath?: number; sway?: number; extra?: (t: number) => Pose } = {}) {
  const br = o.breath ?? 1, sw = o.sway ?? 1;
  return (t: number): Pose => {
    const p = offset(guard, {
      pelvis: [0.006 * sw * S(t), -0.008 * br - 0.008 * br * C(t), 0],
      lean: 1.5 * br * S(t),
      roll: 1.2 * sw * S(t),
      headPitch: -1.5 * br * S(t),
      headYaw: 4 * sw * S(t + 0.3),
      handR: [0, 0.012 * br * S(t + 0.15), 0],
      handL: [0, 0.01 * br * S(t + 0.1), 0],
      wpn: [0, 0.03 * S(t + 0.2), 0],
    });
    return o.extra ? offset(p, o.extra(t)) : p;
  };
}

export interface RunOpts {
  stride?: number;
  lift?: number;
  lean?: number;
  bob?: number;
  /** arm swing (hand z offset) */
  swing?: number;
  /** hand offsets relative to guard as a function of the swing phase sw (-1..1) */
  hands?: (sw: number, t: number) => Pose;
  extra?: (sw: number, t: number) => Pose;
}

/** run cycle: feet planted during contact (no skating), low clean arcs, counter-rotating chest */
export function runAnim(b: Body, guard: Pose, o: RunOpts = {}) {
  const STRIDE = o.stride ?? 0.56, LIFT = o.lift ?? 0.1;
  return (t: number): Pose => {
    const foot = (ph: number, side: number): [V3, number] => {
      const q = ((ph % 1) + 1) % 1;
      if (q < 0.5) {
        const k = q / 0.5;
        return [[side * (b.stance - 0.01), b.ankle, STRIDE / 2 - STRIDE * k], k > 0.7 ? (k - 0.7) * 60 : 0];
      }
      const k = (q - 0.5) / 0.5;
      const z = -STRIDE / 2 + STRIDE * E.smooth(k);
      const lift = Math.sin(Math.min(1, k * 1.15) * Math.PI);
      return [[side * (b.stance - 0.01), b.ankle + LIFT * lift, z], k < 0.4 ? 18 * (1 - k / 0.4) : -6 * Math.sin(k * Math.PI)];
    };
    const [fR, tR] = foot(t, -1), [fL, tL] = foot(t + 0.5, 1);
    const bob = -(o.bob ?? 0.02) * Math.cos((t * 2 - 0.08) * Math.PI * 2);
    const sw = S(t);
    const swing = o.swing ?? 0.12;
    let p = offset(guard, {
      pelvis: [0, -0.025 + bob, 0.02],
      footR: sub(fR, v3(guard, 'footR')),
      footL: sub(fL, v3(guard, 'footL')),
      toeR: tR, toeL: tL,
      lean: (o.lean ?? 6) + 1.5 * Math.cos(t * 4 * Math.PI),
      hipYaw: -6 * sw,
      twist: 7 * sw,
      roll: -1.5 * sw,
      headYaw: -3 * sw,
      handR: [-0.02, -0.04 + 0.02 * Math.abs(sw), -0.1 + swing * sw],
      handL: [0.02, 0.015 * Math.cos(t * 4 * Math.PI), -0.04 - swing * 0.5 * sw],
      cape: 0.38,
      hair: 0.3,
    });
    if (o.hands) p = offset(p, o.hands(sw, t));
    if (o.extra) p = offset(p, o.extra(sw, t));
    return p;
  };
}

/** wrap a pose function with secondary motion: cape / hair / plume follow the body with springs */
export function secondary(pose: (t: number) => Pose, b: Body, o: { loop: boolean; dur: number; travel?: number; k?: number; damp?: number }) {
  const N = 240;
  const total = o.loop ? 3 : 1; // loops: warm up two cycles, sample the third
  const drive: number[] = [], side: number[] = [];
  let prev: V3 | null = null;
  for (let i = 0; i <= N * total; i++) {
    const t = (i / N) % 1;
    const p = pose(o.loop ? t : Math.min(1, i / N));
    const r = solve(b, p);
    const c = r.chest;
    const dt = o.dur / N;
    let vz = 0, vx = 0;
    if (prev) { vz = (c[2] - prev[2]) / dt; vx = (c[0] - prev[0]) / dt; }
    prev = c;
    // wind from moving forward (+z in character space) or from the anim's travel
    drive.push(Math.max(0, Math.min(1.2, n1(p, 'cape') + (vz + (o.travel ?? 0)) * 0.22 + Math.max(0, -c[1] + r.pelvis[1] + b.torso) * 0)));
    side.push(Math.max(-1, Math.min(1, -vx * 0.6 + n1(p, 'capeSide'))));
  }
  const sc = springSeries(drive, o.k ?? 110, o.damp ?? 9, o.dur / N);
  const ss = springSeries(side, o.k ?? 110, o.damp ?? 9, o.dur / N);
  const start = o.loop ? N * 2 : 0;
  return (t: number): Pose => {
    const p = pose(t);
    const i = start + Math.min(N, Math.round(t * N));
    const c = sc[i], s = ss[i];
    return { ...p, cape: c, capeSide: s, hair: Math.max(n1(p, 'hair'), c * 0.9), hairSide: s };
  };
}

export const hitKeys = (guard: Pose, d: Pose = {}): Key[] => [
  { t: 0, p: {} },
  { t: 0.25, p: { pelvis: add(v3(guard, 'pelvis'), [0, -0.015, -0.06]), lean: -14, headPitch: -16, twist: -10, handR: add(v3(guard, 'handR'), [-0.05, 0.04, -0.1]), handL: add(v3(guard, 'handL'), [0.05, 0.08, -0.1]), cape: 0.4, ...d }, e: E.out3 },
  { t: 1, p: {}, e: E.inOut },
];

/** fall to the knees, then topple forward */
export function deathKeys(b: Body, guard: Pose, d: { mid?: Pose; end?: Pose } = {}): Key[] {
  const pel = v3(guard, 'pelvis');
  const ground: Pose = { pelvis: [0, b.ankle + 0.09, 0.06] as V3, lean: 78, headPitch: 10, twist: 10, roll: 8, handR: [-0.32, 0.08, 0.5], handL: [0.3, 0.1, 0.3], footR: [-b.stance, b.ankle, -0.36], toeR: 70, footL: [b.stance, b.ankle, -0.32], toeL: 70, cape: 0.05, ...d.end };
  return [
    { t: 0, p: {} },
    { t: 0.18, p: { pelvis: add(pel, [0, -0.025, -0.1]), lean: -18, headPitch: -20, twist: -12, handR: add(v3(guard, 'handR'), [-0.09, 0.02, -0.15]), handL: add(v3(guard, 'handL'), [0.07, -0.08, -0.16]), cape: 0.4 }, e: E.out },
    { t: 0.45, p: { pelvis: [0, pel[1] * 0.52, -0.02], lean: 16, headPitch: 18, twist: 6, handR: [-0.26, pel[1] * 0.52, 0.16], handL: [0.24, pel[1] * 0.6, 0.1], footR: [-b.stance, b.ankle, -0.32], toeR: 60, footL: [b.stance, b.ankle, -0.28], toeL: 60, cape: 0.2, ...d.mid }, e: E.in },
    { t: 0.75, p: ground, e: E.in },
    { t: 0.86, p: { ...ground, pelvis: add(v3(ground, 'pelvis'), [0, 0.02, 0]), lean: (ground.lean as number) - 4 }, e: E.out },
    { t: 1, p: ground, e: E.inOut },
  ];
}

// ------------------------------------------------------------------ hero module contract
export interface AnimSpec {
  frames: number;
  loop: boolean;
  /** pose at t in [0,1) (loops) or [0,1] (one-shots) */
  pose: (t: number) => Pose;
  /** seconds the anim plays for (springs) */
  dur: number;
  /** wind from travel (units/s), for loops like run */
  travel?: number;
}

export interface HeroArt {
  INK: RGB;
  PPU: number;
  CELL: { w: number; h: number; ax: number; ay: number };
  /** run stride in char units (one loop = two strides) */
  STRIDE: number;
  ANIMS: Record<string, AnimSpec>;
  /** draw a pose; returns named points (handR, handL, head, chest, tip, extras) */
  draw(cv: Canvas, p: Pose, o?: { trail?: V3[]; t?: number; anim?: string }): Record<string, V3>;
  /** weapon-tip samples shortly before t (smears) */
  trail?(spec: AnimSpec, t: number): V3[];
  /** portrait framing: head height (char units) to centre the bust on */
  BUST?: number;
}

/** sample a point over the instants before t */
export function trailOf(spec: AnimSpec, t: number, at: (p: Pose) => V3, n = 4, span = 0.08): V3[] {
  const out: V3[] = [];
  for (let i = 0; i < n; i++) out.push(at(spec.pose(Math.max(0, t - (span * i) / (n - 1)))));
  return out;
}

/** wrap every anim with spring-driven secondary motion */
export function withSecondary(b: Body, anims: Record<string, AnimSpec>, o: { k?: number; damp?: number } = {}): Record<string, AnimSpec> {
  const out: Record<string, AnimSpec> = {};
  for (const [k, a] of Object.entries(anims)) out[k] = { ...a, pose: secondary(a.pose, b, { loop: a.loop, dur: a.dur, travel: a.travel, ...o }) };
  return out;
}

void cross; void rotY; void rotZ;
