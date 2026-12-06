/**
 * Morwen Hollowveil, hand-drawn. A raven witch: a tall crooked pointed hat
 * with a wide, drooping brim and a violet band, long ash-silver hair, pale
 * skin and violet eyes, a black feathered mantle over a deep plum gown with a
 * ragged hem, a corset belt with a bone clasp, and a gnarled staff ending in a
 * crook from which a horned skull-lantern hangs, burning violet. A raven
 * perches on her left shoulder and flaps when she casts.
 */
import { Canvas, mat, hex, add, sub, mul, norm, cross, apply, type V3 } from './core';
import { track, offset, E, type Pose } from './anim';
import { HUMAN, basePose, solve as solveH, n1, arm, head, hpt, cpt, ppt, cape, bell, flow, strand, facing, idleAnim, runAnim, hitKeys, deathKeys, withSecondary, type Body, type AnimSpec, type HeroArt } from './humanoid';

export const INK = hex('#0a0610');
export const M = {
  gown: mat(['#140a1e', '#26123a', '#3a1c56', '#562a78', '#7a429c'], 'cloth'),
  gownIn: mat(['#0a0610', '#140a1e', '#20102e', '#2e1840', '#3e2254'], 'cloth'),
  feather: mat(['#06060a', '#10101a', '#1c1c2c', '#2c2c44', '#46466a'], 'cloth'),
  hat: mat(['#08060e', '#14101e', '#221a30', '#342844', '#4a3a5e'], 'cloth'),
  band: mat(['#3a1060', '#6a2aa0', '#9a52d4', '#c890f4', '#f0d8ff'], 'cloth', { emis: 0.25 }),
  skin: mat(['#4a3a52', '#8a7890', '#cabcce', '#e6dcea', '#fbf6fc'], 'soft', { ink: hex('#1e1428') }),
  hair: mat(['#3a3844', '#6a6878', '#9e9cae', '#cccad8', '#f0eefa'], 'soft'),
  bone: mat(['#4a4030', '#8a7c60', '#c4b898', '#e6dcc0', '#fffaea'], 'soft'),
  wood: mat(['#140c08', '#281a12', '#3e2a1c', '#584030', '#765846'], 'soft'),
  iron: mat(['#0c0c12', '#1c1c26', '#2e2e3e', '#464658', '#6a6a82'], 'metal'),
  flame: mat(['#3a1060', '#9a52d4', '#c77bff', '#f0d8ff', '#ffffff'], 'flat', { tone: 2, emis: 1 }),
  eye: mat(['#3a1060', '#6a2aa0', '#c77bff', '#f0d8ff', '#ffffff'], 'flat', { tone: 2, emis: 0.8 }),
  lips: mat(['#2a0a1a', '#4a1430', '#6a2046', '#8a3060', '#aa4a7a'], 'flat', { tone: 2 }),
  beak: mat(['#1a1a20', '#2e2e38', '#4a4a58', '#6a6a7a', '#8a8a9a'], 'metal'),
};

const B: Body = { ...HUMAN, shoulder: 0.16, hip: 0.085, torso: 0.3, stance: 0.09, upper: 0.2, fore: 0.19 };
const ANKLE = B.ankle;
const PEL = 0.6;

export const BASE: Pose = basePose(B, {
  pelvis: [0, PEL, 0],
  lean: 3,
  headPitch: -6,
  // staff planted at her right side; left hand resting at the waist
  handR: [-0.27, 0.8, 0.12],
  handL: [0.2, 0.62, 0.1],
  footR: [-0.08, ANKLE, 0.06],
  footL: [0.09, ANKLE, -0.04],
  wpn: [-0.12, 1, 0.08],
  flap: 0, crow: 0,
  cape: 0.15, hair: 0.2,
});

function solve(p: Pose) {
  const r = solveH(B, p);
  const w = r.wpn;
  const top = add(r.haR, mul(w, 0.62));
  const side = norm(cross(w, [0, 0, 1]));
  // the crook bends over toward her front-outside; the lantern hangs straight down from its end
  const crook = add(add(top, mul(side, -0.1)), mul(r.fwd, 0.08));
  const lantern = add(crook, [0, -0.13, 0]);
  return { ...r, top, crook, lantern, side };
}

function skull(cv: Canvas, at: V3, fwd: V3, burn: number) {
  const R = frameOf(fwd);
  cv.ellipsoid('skull', M.bone, at, [0.07, 0.065, 0.075], R, { bias: 0.03 });
  cv.ellipsoid('jaw', M.bone, add(at, apply(R, [0, -0.055, 0.03])), [0.045, 0.025, 0.045], R, { bias: 0.031 });
  for (const sx of [-1, 1]) {
    cv.capsule('horn' + sx, M.bone, add(at, apply(R, [sx * 0.05, 0.04, -0.01])), add(at, apply(R, [sx * 0.11, 0.1, -0.06])), 0.02, 0.006, { bias: 0.028 });
    cv.decal('sock' + sx, burn > 0.3 ? M.flame : M.eye, add(at, apply(R, [sx * 0.026, 0.0, 0.07])), ['X'], { X: 3 }, { depthBias: 0.1, noLine: true });
  }
  cv.ellipsoid('soul', M.flame, add(at, [0, 0.0, 0]), [0.03 + 0.02 * burn, 0.03 + 0.02 * burn, 0.03 + 0.02 * burn], undefined, { bias: 0.02, noLine: true });
}

function frameOf(fwd: V3): [V3, V3, V3] {
  const z = norm([fwd[0], 0, fwd[2]]);
  const x = norm(cross([0, 1, 0], z));
  return [x, [0, 1, 0], z];
}

export function draw(cv: Canvas, p: Pose, o: { t?: number } = {}): Record<string, V3> {
  const r = solve(p);
  const t = o.t ?? 0;
  const glow = n1(p, 'glow');
  const back = mul(r.fwd, -1);
  // ---- feathered mantle-cape, ragged
  cape(cv, r, p, M.feather, M.gownIn, { len: 0.78, w0: 0.17, w1: 0.27, tattered: true, top: 0.13 });
  // ---- gown to the floor with a ragged hem (feet just peeking out)
  bell(cv, 'gown', M.gown, r, p, { top: r.pelvis[1] + 0.02, bottom: 0.09, r0: 0.13, r1: 0.26, n: 6, depth: 0.9, sway: mul(back, 0.06 * n1(p, 'hair')) });
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const q = add(add(r.pelvis, [0, 0.06 - r.pelvis[1], 0]), add(mul(r.right, Math.cos(a) * 0.26), mul(r.fwd, Math.sin(a) * 0.23)));
    cv.ellipsoid('tatter' + i, M.gown, q, [0.05, 0.04, 0.03], frameOf(sub(q, add(r.pelvis, [0, 0.06 - r.pelvis[1], 0]))), { bias: -0.004 });
  }
  for (const s of ['R', 'L'] as const) {
    const an = s === 'R' ? r.anR : r.anL;
    cv.ellipsoid('shoe' + s, M.feather, add(an, [0, -0.03, 0.03]), [0.05, 0.035, 0.08], r.Rp, { bias: -0.01 });
  }
  // ---- bodice + corset belt with bone clasp
  cv.ellipsoid('waist', M.gown, cpt(r, 0, -0.14, 0), [0.115, 0.1, 0.095], r.Rc);
  cv.ellipsoid('corset', M.feather, cpt(r, 0, -0.17, 0.004), [0.12, 0.05, 0.1], r.Rc, { bias: 0.008 });
  if (facing(cv, r.fwd) > -0.1) cv.ellipsoid('clasp', M.bone, cpt(r, 0, -0.17, 0.1), [0.028, 0.03, 0.016], r.Rc, { bias: 0.03 });
  cv.ellipsoid('chest', M.gown, r.chest, [0.14, 0.13, 0.11], r.Rc);
  // feather collar: overlapping plumes round the shoulders
  for (let i = 0; i < 7; i++) {
    const k = i / 6 - 0.5;
    const q = cpt(r, k * 0.36, 0.11 - Math.abs(k) * 0.06, -0.02 - Math.abs(k) * 0.02);
    cv.ellipsoid('plume' + i, M.feather, q, [0.065, 0.045, 0.08], r.Rc, { bias: 0.012 + (i % 2) * 0.002 });
  }
  // ---- head, long hair, the hat
  const hair = [-0.09, -0.03, 0.03, 0.09].map((x, i) => {
    const root = hpt(r, x, 0.02, -0.06);
    return flow(r, p, root, { len: 0.42, n: 5, dir: add([0, -1, 0], mul(back, 0.5)), back: 0.7, grav: 1.1, side: 0.4, wave: 0.12, t, phase: i * 0.2, stiff: 0.6 });
  });
  hair.forEach((pts, i) => strand(cv, 'hair' + i, M.hair, pts, 0.05, 0.02, { bias: -0.02 }));
  // side locks framing the face
  for (const sx of [-1, 1]) {
    const pts = flow(r, p, hpt(r, sx * 0.13, 0.02, 0.0), { len: 0.3, n: 4, dir: [0, -1, 0], back: 0.3, grav: 1.2, side: 0.3, t, phase: sx * 0.2, stiff: 0.7 });
    strand(cv, 'lock' + sx, M.hair, pts, 0.03, 0.014, { bias: -0.004 });
  }
  head(cv, r, { skin: M.skin, eye: M.eye, r: [0.125, 0.14, 0.13], eyeY: 0.012, eyeX: 0.048, eyeTone: 2 });
  const hf = apply(r.Rh, [0, 0, 1]);
  if (facing(cv, hf) > 0.1) cv.decal('lips', M.lips, hpt(r, 0, -0.08, 0.12), ['XX'], { X: 2 }, { depthBias: 0.05, noLine: true });
  cv.ellipsoid('hairTop', M.hair, hpt(r, 0, 0.05, -0.02), [0.135, 0.1, 0.135], r.Rh, { clipBelow: -0.1 });
  // wide drooping brim, crooked cone, violet band
  const brimC = hpt(r, 0, 0.105, -0.02);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const dir = apply(r.Rh, [Math.cos(a), 0, Math.sin(a)]);
    const droop = 0.015 + 0.035 * (1 - Math.sin(a)) + 0.012 * Math.cos(a * 3);
    const q0 = add(brimC, mul(dir, 0.11)), q1 = add(add(brimC, mul(dir, 0.25)), [0, -droop, 0]);
    cv.capsule('brim' + i, M.hat, q0, q1, 0.03, 0.016, { bias: 0.004 });
  }
  const c0 = hpt(r, 0, 0.1, -0.02);
  const cTip = add(hpt(r, 0, 0.42, -0.14), add(mul(back, 0.06 * n1(p, 'hair')), mul(r.right, 0.05)));
  const cMid = add(hpt(r, 0, 0.28, -0.05), mul(r.right, -0.02));
  cv.capsule('cone0', M.hat, c0, cMid, 0.12, 0.065, { bias: 0.006 });
  cv.capsule('cone1', M.hat, cMid, cTip, 0.065, 0.012, { bias: 0.006 });
  cv.ellipsoid('hatBand', M.band, hpt(r, 0, 0.115, -0.02), [0.122, 0.025, 0.122], r.Rh, { bias: 0.01 });
  cv.decal('buckle', M.bone, hpt(r, 0.0, 0.115, 0.115), ['XX', 'XX'], { X: 3 }, { depthBias: 0.04 });
  // ---- arms: long bell sleeves
  for (const s of ['R', 'L'] as const) {
    arm(cv, r, s, { upper: M.gown, fore: M.gown, hand: M.skin, rU: 0.05, rF: 0.055, rH: 0.04, foreEnd: 0.085 });
  }
  // ---- staff, crook, skull lantern on a chain
  cv.capsule('staff', M.wood, add(r.haR, mul(r.wpn, -0.5)), r.top, 0.026, 0.022, { bias: 0.02 });
  cv.capsule('crook', M.wood, r.top, add(r.top, add(mul(r.side, -0.07), [0, 0.06, 0])), 0.022, 0.018, { bias: 0.02 });
  cv.capsule('crook2', M.wood, add(r.top, add(mul(r.side, -0.07), [0, 0.06, 0])), r.crook, 0.018, 0.014, { bias: 0.02 });
  cv.capsule('chain', M.iron, r.crook, add(r.lantern, [0, 0.07, 0]), 0.008, 0.008, { bias: 0.021 });
  skull(cv, r.lantern, r.fwd, glow);
  // knots of twine on the staff
  cv.ellipsoid('wrap', M.band, add(r.haR, mul(r.wpn, 0.1)), [0.03, 0.03, 0.03], undefined, { bias: 0.024 });
  // ---- the raven on her left shoulder
  const flap = n1(p, 'flap');
  const perch = add(cpt(r, 0.17, 0.16, -0.02), [0, 0.02 + 0.06 * flap, 0]);
  const rf = norm(add(r.fwd, mul(r.right, -0.3)));
  const Rr = frameOf(rf);
  cv.ellipsoid('crow', M.feather, add(perch, [0, 0.05, 0]), [0.045, 0.055, 0.07], Rr, { bias: 0.03 });
  cv.ellipsoid('crowHead', M.feather, add(perch, add([0, 0.11, 0], mul(rf, 0.04))), [0.032, 0.032, 0.035], Rr, { bias: 0.032 });
  cv.capsule('crowBeak', M.beak, add(perch, add([0, 0.11, 0], mul(rf, 0.07))), add(perch, add([0, 0.1, 0], mul(rf, 0.11))), 0.012, 0.004, { bias: 0.033 });
  if (facing(cv, rf) > -0.3) cv.decal('crowEye', M.eye, add(perch, add([0, 0.12, 0], mul(rf, 0.055))), ['X'], { X: 3 }, { depthBias: 0.12, noLine: true });
  cv.capsule('crowTail', M.feather, add(perch, mul(rf, -0.04)), add(add(perch, mul(rf, -0.13)), [0, -0.04, 0]), 0.025, 0.01, { bias: 0.029 });
  for (const sx of [-1, 1]) {
    const wr = apply(Rr, [sx, 0, 0]);
    const tip = add(add(perch, mul(wr, 0.04 + 0.12 * flap)), [0, 0.06 + 0.1 * flap * Math.sin(t * 40 + sx), -0.02]);
    cv.capsule('crowWing' + sx, M.feather, add(perch, [0, 0.06, 0]), tip, 0.03, 0.012, { bias: 0.031 });
  }
  return { handR: r.haR, handL: r.haL, head: r.head, chest: r.chest, tip: r.lantern, lantern: r.lantern, crow: perch };
}

// ------------------------------------------------------------------ animation
const S = (t: number) => Math.sin(t * Math.PI * 2);
const GUARD = BASE;
export const STRIDE = 0.5;

const idle = idleAnim(GUARD, { breath: 1, sway: 0.8, extra: (t) => ({ wpn: [0.03 * S(t), 0, 0.02 * S(t + 0.25)], flap: Math.max(0, S(t * 2 + 0.1)) > 0.97 ? 0.4 : 0 }) });
const run = runAnim(B, GUARD, {
  stride: STRIDE, lift: 0.08, lean: 10, bob: 0.018, swing: 0.06,
  hands: () => ({ handR: [0.02, -0.04, -0.06], wpn: [0, 0, -0.5] }),
  extra: (_sw, t) => ({ flap: 0.3 + 0.2 * S(t * 2) }),
});

// raven bolt: the lantern is thrust forward; the raven leaves from it at 0.5
const atk = track([
  { t: 0, p: {} },
  { t: 0.3, p: { handR: [-0.22, 0.98, -0.02], wpn: [-0.1, 1, -0.4], twist: -16, lean: -2, glow: 0.6, handL: [0.24, 0.8, 0.14] }, e: E.out },
  { t: 0.48, p: { handR: [-0.16, 0.96, 0.32], wpn: [0, 0.55, 1], twist: 12, lean: 10, glow: 1, handL: [0.26, 0.74, 0.2] }, e: E.in },
  { t: 0.56, p: { handR: [-0.16, 0.95, 0.36], wpn: [0, 0.5, 1], twist: 14, lean: 12, glow: 0.6 }, e: E.out },
  { t: 1, p: {}, e: E.inOut },
], GUARD);

// hex: the free hand traces a sigil, the staff is raised, the curse flies at 0.5
const castT = track([
  { t: 0, p: {} },
  { t: 0.25, p: { handL: [0.32, 1.12, 0.22], handR: [-0.26, 0.96, 0.1], wpn: [-0.1, 1, -0.1], lean: -6, headPitch: -12, glow: 0.8, flap: 1 }, e: E.out },
  { t: 0.4, p: { handL: [0.16, 1.18, 0.3], handR: [-0.26, 0.98, 0.1], lean: -6, headPitch: -12, glow: 1, flap: 0.6 }, e: E.inOut },
  { t: 0.5, p: { handL: [0.1, 1.0, 0.48], handR: [-0.26, 0.92, 0.2], lean: 10, headPitch: 0, glow: 1, flap: 1 }, e: E.back },
  { t: 0.75, p: { handL: [0.16, 0.92, 0.36], lean: 6, glow: 0.4, flap: 0.2 }, e: E.inOut },
  { t: 1, p: {}, e: E.inOut },
], GUARD);

// night of ravens: lantern held high over her head, arms flung wide as the flock bursts out at 0.6
const specT = track([
  { t: 0, p: {} },
  { t: 0.3, p: { pelvis: [0, PEL - 0.03, 0], handR: [-0.12, 1.42, 0.04], wpn: [0, 1, 0], handL: [0.36, 0.9, 0.12], lean: -14, headPitch: -24, glow: 1, flap: 1 }, e: E.out },
  { t: 0.54, p: { pelvis: [0, PEL - 0.05, 0], handR: [-0.1, 1.46, 0.02], wpn: [0, 1, 0], handL: [0.4, 1.0, 0.1], lean: -16, headPitch: -26, glow: 1, flap: 1 }, e: E.inOut },
  { t: 0.6, p: { pelvis: [0, PEL + 0.02, 0], handR: [-0.4, 1.2, 0.1], wpn: [-0.4, 1, 0.2], handL: [0.44, 1.18, 0.1], lean: -20, headPitch: -30, glow: 1, flap: 1, hair: 1 }, e: E.back },
  { t: 0.88, p: { pelvis: [0, PEL, 0], handR: [-0.36, 1.1, 0.12], wpn: [-0.3, 1, 0.2], handL: [0.4, 1.08, 0.12], lean: -16, headPitch: -24, glow: 0.6, flap: 0.6 }, e: E.out },
  { t: 1, p: {}, e: E.inOut },
], GUARD);

const hitT = track(hitKeys(GUARD, { flap: 1 }), GUARD);
const deathT = track(deathKeys(B, GUARD, { end: { wpn: [-0.8, 0.1, 0.6], flap: 1 } }), GUARD);

function victory(t: number): Pose {
  return offset(GUARD, {
    lean: -6,
    headPitch: -10,
    // the raven hops to her raised hand and back
    handL: [0.0, 0.34 + 0.04 * S(t), 0.12],
    wpn: [0.04 * S(t), 0, 0],
    glow: 0.5 + 0.5 * S(t * 2),
    flap: S(t * 2) > 0.6 ? 1 : 0,
  });
}

const RAW: Record<string, AnimSpec> = {
  idle: { frames: 12, loop: true, pose: idle, dur: 1.8 },
  run: { frames: 12, loop: true, pose: run, travel: 2.0, dur: 0.48 },
  attack: { frames: 14, loop: false, pose: atk, dur: 0.8 },
  cast: { frames: 16, loop: false, pose: castT, dur: 1.0 },
  special: { frames: 22, loop: false, pose: specT, dur: 1.5 },
  hit: { frames: 6, loop: false, pose: hitT, dur: 0.22 },
  death: { frames: 18, loop: false, pose: deathT, dur: 0.9 },
  victory: { frames: 16, loop: true, pose: victory, dur: 1.8 },
};
export const ANIMS = withSecondary(B, RAW);
export const CELL = { w: 200, h: 220, ax: 100, ay: 156 };
export const PPU = 50;

const art: HeroArt = { INK, PPU, CELL, STRIDE, ANIMS, draw, BUST: 1.15 };
export default art;
void ppt;
export const BODY = B;
