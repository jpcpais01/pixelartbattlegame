/**
 * Vex Stormstrike, hand-drawn. Lean, agile assassin: deep-navy hooded storm
 * cloak with electric-yellow trim, a mask over the lower face, cyan eyes
 * burning in the hood's shadow, long fluttering yellow scarf tails and two
 * large bladed chakrams with crackling edges.
 */
import { Canvas, mat, hex, add, sub, mul, norm, cross, dot, len, rotY, apply, type V3 } from './core';
import { track, offset, E, type Pose } from './anim';
import { HUMAN, basePose, solve as solveH, n1, v3, legs, arm, hpt, cpt, ppt, cape, flow, strand, ring, smear, facing, idleAnim, runAnim, hitKeys, deathKeys, withSecondary, trailOf, type Body, type AnimSpec, type HeroArt, type Rig } from './humanoid';

export const INK = hex('#0b0a18');
export const M = {
  cloak: mat(['#0e1236', '#1a2160', '#28338a', '#3c4cb0', '#6276d4'], 'cloth'),
  cloakIn: mat(['#07081a', '#0e1030', '#161a46', '#20265c', '#2e3676'], 'cloth'),
  suit: mat(['#10131f', '#1c2236', '#2c3352', '#404a70', '#5e6a94'], 'cloth'),
  wrap: mat(['#1e2236', '#343a58', '#4a5274', '#687296', '#8e98ba'], 'soft'),
  leather: mat(['#1e1214', '#38262a', '#4e3a3a', '#6c5250', '#8e7068'], 'soft'),
  trim: mat(['#8a5a08', '#d49a10', '#ffd024', '#ffe97a', '#fffbd0'], 'metal', { emis: 0.4 }),
  scarf: mat(['#7a3e06', '#c47a0c', '#ffc61a', '#ffe36a', '#fff8c8'], 'cloth', { emis: 0.15 }),
  mask: mat(['#161a2c', '#262c44', '#3e4668', '#58628a', '#7a86ac'], 'soft'),
  shade: mat(['#030408', '#05060d', '#080a16', '#0d1020', '#13172b'], 'flat', { tone: 1 }),
  eye: mat(['#2ab8e0', '#6ff4ff', '#b8fcff', '#ffffff', '#ffffff'], 'flat', { tone: 2, emis: 1 }),
  steel: mat(['#2a3050', '#4e5a82', '#8692b8', '#c6d0ec', '#ffffff'], 'metal'),
  volt: mat(['#d49a10', '#ffe23a', '#fff6b0', '#ffffff', '#ffffff'], 'flat', { tone: 1, emis: 1 }),
  smear: mat(['#c47a0c', '#ffe23a', '#fff6b0', '#ffffff', '#ffffff'], 'flat', { tone: 2, emis: 0.9 }),
};

const B: Body = { ...HUMAN, shoulder: 0.18, hip: 0.085, thigh: 0.275, shin: 0.28, torso: 0.29, stance: 0.105, upper: 0.2, fore: 0.2 };
const ANKLE = B.ankle;

export const BASE: Pose = basePose(B, {
  pelvis: [0, 0.56, 0],
  lean: 10,
  handR: [-0.27, 0.62, 0.14],
  handL: [0.27, 0.6, 0.1],
  footR: [-0.12, ANKLE, 0.1],
  footL: [0.12, ANKLE, -0.08],
  // ring normals
  wpn: [0.75, 0.45, 0.5],
  off: [-0.75, 0.45, 0.5],
  spin: 0, thrownR: 0, thrownL: 0,
  cape: 0.2, hair: 0.3,
});

/** chakram centre: held at its inner rim, pushed out along the forearm, in the ring's plane */
function ringAt(r: Rig, s: 'R' | 'L', n: V3): { c: V3; n: V3; u: V3; v: V3 } {
  const el = s === 'R' ? r.elR : r.elL, ha = s === 'R' ? r.haR : r.haL;
  n = norm(n);
  let f = sub(ha, el);
  f = sub(f, mul(n, dot(f, n)));
  if (len(f) < 1e-4) f = cross(n, [0, 1, 0]);
  const u = norm(f);
  const v = cross(n, u);
  return { c: add(ha, mul(u, 0.13)), n, u, v };
}

function solve(p: Pose) {
  const r = solveH(B, p);
  return { ...r, cR: ringAt(r, 'R', v3(p, 'wpn')), cL: ringAt(r, 'L', v3(p, 'off')) };
}

function chakram(cv: Canvas, name: string, q: { c: V3; u: V3; v: V3 }, spin: number, hot: number) {
  ring(cv, name, M.steel, q.c, q.u, q.v, 0.14, 0.028, { segs: 14, bias: 0.03 });
  ring(cv, name + 'e', hot > 0.5 ? M.volt : M.trim, q.c, q.u, q.v, 0.168, 0.012, { segs: 16, bias: 0.025 });
  // four swept blades round the rim
  for (let i = 0; i < 4; i++) {
    const a = (spin + i * 90) * Math.PI / 180;
    const d = add(mul(q.u, Math.cos(a)), mul(q.v, Math.sin(a)));
    const t = add(mul(q.u, -Math.sin(a)), mul(q.v, Math.cos(a)));
    const b0 = add(q.c, mul(d, 0.15));
    cv.capsule(name + 'b' + i, M.steel, b0, add(add(q.c, mul(d, 0.24)), mul(t, 0.07)), 0.026, 0.008, { bias: 0.028 });
  }
}

export function draw(cv: Canvas, p: Pose, o: { t?: number; trail?: V3[] } = {}): Record<string, V3> {
  const r = solve(p);
  const hot = n1(p, 'glow');
  // ---- scarf tails stream from the back of the neck
  for (const sx of [-1, 1]) {
    const root = cpt(r, sx * 0.05, 0.17, -0.1);
    const pts = flow(r, p, root, { len: 0.62, n: 6, dir: add(mul(r.fwd, -1), [sx * 0.2, -0.5, 0]), back: 1.3, grav: 0.55, side: 0.6, wave: 0.35, t: o.t, phase: sx * 0.25, stiff: 0.45 });
    strand(cv, 'scarf' + sx, M.scarf, pts, 0.04, 0.026, { bias: -0.03 });
  }
  // ---- short ragged shoulder cloak
  cape(cv, r, p, M.cloak, M.cloakIn, { len: 0.5, w0: 0.16, w1: 0.22, tattered: true, top: 0.15 });
  // ---- legs
  legs(cv, r, p, { thigh: M.suit, shin: M.wrap, boot: M.leather, rT: 0.08, rS: 0.07, rB: [0.06, 0.05, 0.105] });
  // ---- torso
  cv.ellipsoid('pelvis', M.suit, add(r.pelvis, [0, -0.01, 0]), [0.135, 0.1, 0.11], r.Rp);
  cv.ellipsoid('belt', M.leather, ppt(r, p, 0, 0.07, 0), [0.142, 0.03, 0.118], r.Rp, { bias: 0.012 });
  cv.ellipsoid('buckle', M.trim, ppt(r, p, 0, 0.07, 0.12), [0.03, 0.024, 0.018], r.Rp, { bias: 0.03, decal: true });
  // cloak flaps over the hips
  for (const sx of [-1, 1]) cv.poly('flap' + sx, M.cloak, [ppt(r, p, sx * 0.04, 0.08, 0.12), ppt(r, p, sx * 0.15, 0.08, 0.08), ppt(r, p, sx * 0.17, -0.22, 0.06), ppt(r, p, sx * 0.06, -0.17, 0.12)], { back: M.cloakIn, bias: 0.01 });
  cv.ellipsoid('waist', M.suit, cpt(r, 0, -0.14, 0), [0.135, 0.11, 0.105], r.Rc);
  cv.ellipsoid('chest', M.suit, r.chest, [0.17, 0.15, 0.125], r.Rc);
  cv.capsule('strapA', M.leather, cpt(r, -0.13, 0.11, 0.09), cpt(r, 0.12, -0.13, 0.11), 0.022, 0.022, { bias: 0.012 });
  cv.capsule('strapB', M.leather, cpt(r, 0.13, 0.11, 0.09), cpt(r, -0.12, -0.13, 0.11), 0.022, 0.022, { bias: 0.011 });
  cv.ellipsoid('mantle', M.cloak, cpt(r, 0, 0.1, -0.02), [0.22, 0.08, 0.16], r.Rc, { bias: 0.02 });
  cv.capsule('mantleTrim', M.trim, cpt(r, -0.2, 0.06, 0.06), cpt(r, 0.2, 0.06, 0.06), 0.014, 0.014, { bias: 0.035 });
  // ---- hood: shadowed opening, mask, burning eyes, swept point
  cv.ellipsoid('hood', M.cloak, hpt(r, 0, 0.015, -0.015), [0.175, 0.18, 0.18], r.Rh);
  cv.capsule('hoodTip', M.cloak, hpt(r, 0, 0.12, -0.1), hpt(r, 0, 0.02 - 0.05 * n1(p, 'hair'), -0.3 - 0.06 * n1(p, 'hair')), 0.07, 0.015, { bias: -0.01 });
  const hf = apply(r.Rh, [0, 0, 1]);
  if (facing(cv, hf) > -0.2) {
    cv.ellipsoid('shade', M.shade, hpt(r, 0, -0.005, 0.1), [0.12, 0.125, 0.1], r.Rh, { bias: 0.01, noLine: true });
    cv.capsule('hoodTrim', M.trim, hpt(r, -0.12, 0.08, 0.12), hpt(r, 0, 0.13, 0.15), 0.014, 0.014, { bias: 0.02, decal: true });
    cv.capsule('hoodTrim2', M.trim, hpt(r, 0, 0.13, 0.15), hpt(r, 0.12, 0.08, 0.12), 0.014, 0.014, { bias: 0.02, decal: true });
    cv.ellipsoid('mask', M.mask, hpt(r, 0, -0.075, 0.11), [0.105, 0.055, 0.085], r.Rh, { bias: 0.025 });
    for (const sx of [-1, 1]) {
      const e = hpt(r, sx * 0.05, 0.0, 0.19);
      if (facing(cv, sub(e, r.head)) > 0.15) cv.decal('eye' + sx, M.eye, e, ['XX'], { X: 2 }, { depthBias: 0.12, noLine: true, flipX: sx > 0 });
    }
  }
  // ---- arms + wrapped forearms
  arm(cv, r, 'R', { upper: M.suit, fore: M.wrap, hand: M.leather, rU: 0.058, rF: 0.06, rH: 0.05 });
  arm(cv, r, 'L', { upper: M.suit, fore: M.wrap, hand: M.leather, rU: 0.058, rF: 0.06, rH: 0.05 });
  // ---- chakrams
  const spin = n1(p, 'spin');
  if (n1(p, 'thrownR') < 0.5) chakram(cv, 'chakR', r.cR, spin, hot);
  if (n1(p, 'thrownL') < 0.5) chakram(cv, 'chakL', r.cL, -spin + 45, hot);
  if (o.trail && n1(p, 'smear') > 0.05) smear(cv, M.smear, r.chest, o.trail, n1(p, 'smear'), 0.62);
  return { handR: r.haR, handL: r.haL, head: r.head, chest: r.chest, tip: r.cR.c, tipL: r.cL.c };
}

// ------------------------------------------------------------------ animation
const S = (t: number) => Math.sin(t * Math.PI * 2);
const GUARD = BASE;
export const STRIDE = 0.62;

const idle = idleAnim(GUARD, { breath: 1.2, extra: (t) => ({ spin: 90 * t, pelvis: [0, 0.008 * Math.cos(t * 4 * Math.PI), 0] }) });
const run = runAnim(B, GUARD, {
  stride: STRIDE, lift: 0.12, lean: 18, bob: 0.026, swing: 0.04,
  // ninja run: arms swept back, chakrams trailing
  hands: (sw) => ({ handR: [0.04, -0.06, -0.3 + 0.04 * sw], handL: [-0.04, -0.04, -0.26 - 0.04 * sw], wpn: [0.3, 0.6, -0.6], off: [-0.3, 0.6, -0.6] }),
  extra: (_sw, t) => ({ spin: 360 * t }),
});

const atk = track([
  { t: 0, p: {} },
  // wind up: the right arm coils across the body
  { t: 0.3, p: { twist: -34, hipYaw: -10, lean: 8, handR: [0.08, 0.82, -0.12], wpn: [0.2, 1, 0.1], footL: [0.12, ANKLE, 0.04], spin: 60, headYaw: 20 }, e: E.out },
  { t: 0.44, p: { twist: 10, hipYaw: 4, lean: 14, handR: [-0.16, 0.86, 0.34], wpn: [0.1, 1, 0.2], spin: 160, smear: 1 }, e: E.in },
  // release
  { t: 0.5, p: { twist: 26, hipYaw: 8, lean: 16, handR: [-0.08, 0.84, 0.5], wpn: [0.1, 1, 0.2], thrownR: 1, headYaw: -6, smear: 0.6 }, e: E.out },
  { t: 0.72, p: { twist: 14, lean: 12, handR: [-0.18, 0.88, 0.36], thrownR: 1, smear: 0 }, e: E.inOut },
  // catch
  { t: 0.84, p: { twist: 6, lean: 10, handR: [-0.2, 0.84, 0.3], wpn: [0.8, 0.3, 0.5], thrownR: 0, spin: 300 }, e: E.lin },
  { t: 1, p: { spin: 360 }, e: E.inOut },
], GUARD);

const castT = track([
  { t: 0, p: {} },
  // drop low, both blades cocked back
  { t: 0.3, p: { pelvis: [0, 0.42, -0.06], lean: 30, handR: [-0.3, 0.6, -0.2], handL: [0.3, 0.6, -0.2], wpn: [0.4, 0.8, -0.4], off: [-0.4, 0.8, -0.4], footR: [-0.14, ANKLE, -0.16], toeR: 20, footL: [0.14, ANKLE, 0.18], glow: 1, spin: 120 }, e: E.out },
  // strike through: crossing double cut
  { t: 0.5, p: { pelvis: [0, 0.46, 0.22], lean: 24, twist: 0, handR: [0.12, 0.72, 0.46], handL: [-0.12, 0.7, 0.44], wpn: [0.6, 0.6, 0.5], off: [-0.6, 0.6, 0.5], footR: [-0.14, ANKLE, 0.02], footL: [0.14, ANKLE, 0.4], glow: 1, smear: 1, spin: 300 }, e: E.in },
  { t: 0.66, p: { pelvis: [0, 0.47, 0.24], lean: 26, handR: [0.22, 0.62, 0.3], handL: [-0.22, 0.6, 0.3], wpn: [0.7, 0.4, 0.5], off: [-0.7, 0.4, 0.5], footR: [-0.14, ANKLE, 0.02], footL: [0.14, ANKLE, 0.4], glow: 0.6, smear: 0.3, spin: 380 }, e: E.out },
  { t: 1, p: { spin: 450, glow: 0 }, e: E.inOut },
], GUARD);

const specT = track([
  { t: 0, p: {} },
  { t: 0.18, p: { pelvis: [0, 0.5, 0], lean: 14, twist: -30, handR: [-0.36, 0.84, -0.05], handL: [0.36, 0.82, -0.05], wpn: [0, 1, 0.2], off: [0, 1, 0.2], glow: 1, spin: 90 }, e: E.out },
  // spin a full turn, arms flung wide
  { t: 0.5, p: { pelvis: [0, 0.54, 0.04], lean: 10, twist: 0, hipYaw: -340, handR: [-0.4, 0.9, 0.08], handL: [0.4, 0.88, 0.08], wpn: [0, 1, 0.1], off: [0, 1, 0.1], glow: 1, spin: 540, smear: 1 }, e: E.lin },
  // hurl both
  { t: 0.6, p: { pelvis: [0, 0.52, 0.14], lean: 18, hipYaw: -360, handR: [-0.14, 0.9, 0.5], handL: [0.14, 0.88, 0.5], wpn: [0.1, 1, 0.2], off: [-0.1, 1, 0.2], thrownR: 1, thrownL: 1, glow: 1, spin: 640, footL: [0.12, ANKLE, 0.22] }, e: E.out },
  { t: 0.9, p: { pelvis: [0, 0.54, 0.1], lean: 14, hipYaw: -360, handR: [-0.24, 0.9, 0.36], handL: [0.24, 0.88, 0.36], thrownR: 1, thrownL: 1, glow: 0.4, footL: [0.12, ANKLE, 0.18] }, e: E.inOut },
  { t: 0.94, p: { hipYaw: -360, thrownR: 0, thrownL: 0 }, e: E.lin },
  { t: 1, p: { hipYaw: -360, glow: 0 }, e: E.inOut },
], GUARD);

const hitT = track(hitKeys(GUARD), GUARD);
const deathT = track(deathKeys(B, GUARD, { end: { wpn: [0, 1, 0], off: [0.2, 1, 0.1] } }), GUARD);

function victory(t: number): Pose {
  return offset(GUARD, {
    pelvis: [0, 0.03 + 0.01 * Math.cos(t * 4 * Math.PI), 0],
    lean: -10,
    headPitch: -8,
    // twirl one chakram overhead, the other resting on the hip
    handR: [0.15, 0.78, -0.12],
    wpn: [-0.95, -0.1, -0.35],
    handL: [-0.08, -0.02, -0.12],
    spin: 360 * 2 * t,
    glow: 0.5 + 0.5 * S(t * 2),
  });
}

const RAW: Record<string, AnimSpec> = {
  idle: { frames: 12, loop: true, pose: idle, dur: 1.4 },
  run: { frames: 12, loop: true, pose: run, travel: 2.4, dur: 0.48 },
  attack: { frames: 14, loop: false, pose: atk, dur: 0.75 },
  cast: { frames: 16, loop: false, pose: castT, dur: 0.8 },
  special: { frames: 22, loop: false, pose: specT, dur: 1.2 },
  hit: { frames: 6, loop: false, pose: hitT, dur: 0.22 },
  death: { frames: 18, loop: false, pose: deathT, dur: 0.9 },
  victory: { frames: 16, loop: true, pose: victory, dur: 1.6 },
};
export const ANIMS = withSecondary(B, RAW);
export const trail = (spec: AnimSpec, t: number) => trailOf(spec, t, (p) => solve(p).cR.c);
export const CELL = { w: 200, h: 200, ax: 100, ay: 142 };
export const PPU = 50;

const art: HeroArt = { INK, PPU, CELL, STRIDE, ANIMS, draw, trail };
export default art;
void rotY;
