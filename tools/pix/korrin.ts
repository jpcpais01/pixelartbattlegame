/**
 * Korrin Runehammer, hand-drawn. A stout dwarf in bronze plate with stone
 * pauldrons, a huge braided red-orange beard ringed in gold, a horned helm,
 * a leather apron and an enormous two-handed warhammer whose carved stone
 * head is veined with molten-amber runes.
 */
import { Canvas, mat, hex, add, sub, mul, norm, cross, lerp3, apply, type V3 } from './core';
import { track, offset, E, type Pose } from './anim';
import { HUMAN, basePose, solve as solveH, n1, legs, arm, head, hpt, cpt, ppt, flow, strand, smear, ring, facing, idleAnim, runAnim, hitKeys, deathKeys, withSecondary, twoHand, trailOf, type Body, type AnimSpec, type HeroArt } from './humanoid';

export const INK = hex('#170e12');
export const M = {
  stone: mat(['#34313a', '#55525c', '#7c7a84', '#a6a4ac', '#d2d0d6'], 'soft'),
  bronze: mat(['#3e1a0c', '#7a3e20', '#b0581a', '#e08a3a', '#ffc47a'], 'metal'),
  gold: mat(['#5a2a10', '#a8661c', '#f2c443', '#ffe48a', '#fff8d0'], 'metal'),
  mail: mat(['#1e1c24', '#36343e', '#5b5862', '#7e7a86', '#a6a2ae'], 'soft'),
  leather: mat(['#241208', '#46261a', '#6a3e26', '#8e5c3a', '#b48058'], 'soft'),
  beard: mat(['#4a1206', '#8a2a0e', '#cc4a1c', '#ec7a34', '#ffb070'], 'cloth'),
  skin: mat(['#5a2e28', '#a05e4a', '#eeb592', '#fcd4b6', '#fff0e0'], 'soft', { ink: hex('#2a1418') }),
  eye: mat(['#0e0912', '#1a0f16', '#22141c', '#341f24', '#4a2c2c'], 'flat', { tone: 0 }),
  horn: mat(['#4a3a26', '#8a7454', '#d8c8a2', '#f0e4c8', '#fffaf0'], 'soft'),
  haft: mat(['#20120a', '#3e2414', '#5e3c24', '#845a38', '#a87c54'], 'soft'),
  rune: mat(['#c2400a', '#ff7a1a', '#ff9a2a', '#ffc85a', '#fff0b0'], 'flat', { tone: 2, emis: 1 }),
  runeHot: mat(['#ff7a1a', '#ffc85a', '#fff0b0', '#ffffff', '#ffffff'], 'flat', { tone: 2, emis: 1 }),
  smear: mat(['#c2400a', '#ff9a2a', '#ffc85a', '#fff0b0', '#ffffff'], 'flat', { tone: 2, emis: 0.8 }),
};

const B: Body = { ...HUMAN, thigh: 0.19, shin: 0.18, ankle: 0.065, torso: 0.27, neck: 0.15, head: 0.15, shoulder: 0.245, hip: 0.115, stance: 0.13, upper: 0.17, fore: 0.17 };
const ANKLE = B.ankle;
const PEL = 0.44;

export const BASE: Pose = basePose(B, {
  pelvis: [0, PEL, 0],
  lean: 4,
  // hammer shouldered on the right
  handR: [-0.2, 0.62, 0.2],
  handL: [0.0, 0.6, 0.3],
  footR: [-0.14, ANKLE, 0.05],
  footL: [0.14, ANKLE, -0.03],
  wpn: [-0.1, 0.62, -0.78],
  grip: 1, gripAt: 0.2,
  cape: 0.1, hair: 0.1,
});

function solve(p: Pose) {
  const r = solveH(B, twoHand(p, 0.2, [0, 0, 0]));
  const d = r.wpn;
  const s = norm(cross(d, Math.abs(d[1]) > 0.9 ? r.fwd : [0, 1, 0]));
  const hc = add(r.haR, mul(d, 0.62));
  return { ...r, d, s, hc, butt: add(r.haR, mul(d, -0.14)) };
}

export function draw(cv: Canvas, p: Pose, o: { t?: number; trail?: V3[] } = {}): Record<string, V3> {
  const r = solve(p);
  const glow = n1(p, 'glow');
  // ---- legs: mail breeches, bronze-capped boots
  legs(cv, r, p, { thigh: M.mail, shin: M.leather, boot: M.leather, knee: M.bronze, cuff: M.mail, rT: 0.1, rS: 0.09, rB: [0.085, 0.065, 0.12] });
  // ---- body: barrel chest, belt, apron
  cv.ellipsoid('pelvis', M.mail, add(r.pelvis, [0, -0.01, 0]), [0.19, 0.11, 0.15], r.Rp);
  cv.ellipsoid('waist', M.mail, cpt(r, 0, -0.13, 0), [0.2, 0.13, 0.16], r.Rc);
  cv.ellipsoid('chest', M.bronze, r.chest, [0.25, 0.19, 0.18], r.Rc);
  cv.ellipsoid('belt', M.leather, ppt(r, p, 0, 0.08, 0), [0.205, 0.045, 0.165], r.Rp, { bias: 0.012 });
  cv.ellipsoid('buckle', M.gold, ppt(r, p, 0, 0.08, 0.16), [0.045, 0.04, 0.02], r.Rp, { bias: 0.03, decal: true });
  cv.poly('apron', M.leather, [ppt(r, p, -0.13, 0.06, 0.16), ppt(r, p, 0.13, 0.06, 0.16), ppt(r, p, 0.12, -0.27, 0.15), ppt(r, p, 0, -0.3, 0.16), ppt(r, p, -0.12, -0.27, 0.15)], { bias: 0.01 });
  // ---- stone pauldrons with bronze rims
  for (const sx of [-1, 1]) {
    const c = cpt(r, sx * 0.25, 0.13, -0.01);
    cv.ellipsoid('pRim' + sx, M.bronze, add(c, [0, -0.03, 0]), [0.14, 0.09, 0.14], r.Rc, { bias: 0.03 });
    cv.ellipsoid('pauldron' + sx, M.stone, c, [0.13, 0.1, 0.13], r.Rc, { bias: 0.035 });
    if (facing(cv, sub(c, r.chest)) > -0.2) cv.decal('pRune' + sx, glow > 0.4 ? M.runeHot : M.rune, add(c, [0, 0.05, 0]), ['.X.', 'XXX', '.X.'], { X: 2 }, { depthBias: 0.1, emis: 0.6 + 0.4 * glow });
  }
  // ---- head: face, beard, helm
  head(cv, r, { skin: M.skin, eye: M.eye, r: [0.155, 0.16, 0.15], eyeY: -0.0, eyeX: 0.06 });
  // brow + nose
  cv.ellipsoid('nose', M.skin, hpt(r, 0, -0.04, 0.15), [0.04, 0.035, 0.035], r.Rh, { bias: 0.02 });
  // the beard: a big mass from the chin over the chest, with two gold-ringed braids
  cv.ellipsoid('beard', M.beard, hpt(r, 0, -0.19, 0.07), [0.155, 0.14, 0.11], r.Rh, { bias: 0.02 });
  cv.ellipsoid('stache', M.beard, hpt(r, 0, -0.075, 0.14), [0.1, 0.035, 0.045], r.Rh, { bias: 0.04 });
  for (const sx of [-1, 1]) {
    const root = hpt(r, sx * 0.07, -0.27, 0.11);
    const pts = flow(r, p, root, { len: 0.22, n: 3, dir: add(mul(r.fwd, 0.4), [0, -1, 0]), back: 0.2, side: 0.3, t: o.t, stiff: 0.75 });
    strand(cv, 'braid' + sx, M.beard, pts, 0.045, 0.03, { bias: 0.045 });
    cv.ellipsoid('ring' + sx, M.gold, lerp3(pts[1], pts[2], 0.3), [0.042, 0.03, 0.042], r.Rc, { bias: 0.06 });
  }
  cv.ellipsoid('helm', M.bronze, hpt(r, 0, 0.055, -0.01), [0.175, 0.14, 0.17], r.Rh, { clipBelow: 0.0 });
  cv.ellipsoid('helmBand', M.gold, hpt(r, 0, 0.06, -0.005), [0.178, 0.03, 0.172], r.Rh, { bias: 0.01 });
  cv.ellipsoid('helmCap', M.stone, hpt(r, 0, 0.15, -0.02), [0.09, 0.06, 0.09], r.Rh, { bias: 0.005 });
  for (const sx of [-1, 1]) {
    strand(cv, 'horn' + sx, M.horn, [hpt(r, sx * 0.15, 0.08, 0.01), hpt(r, sx * 0.25, 0.08, 0.03), hpt(r, sx * 0.31, 0.16, 0.05), hpt(r, sx * 0.3, 0.25, 0.06)], 0.05, 0.015, { bias: 0.01 });
  }
  // ---- arms: thick, bronze vambraces
  arm(cv, r, 'R', { upper: M.mail, fore: M.bronze, hand: M.leather, rU: 0.075, rF: 0.08, rH: 0.065 });
  arm(cv, r, 'L', { upper: M.mail, fore: M.bronze, hand: M.leather, rU: 0.075, rF: 0.08, rH: 0.065 });
  // ---- the hammer: haft, then a big carved stone head with bronze caps and molten runes
  cv.capsule('haft', M.haft, r.butt, add(r.haR, mul(r.d, 0.56)), 0.03, 0.03, { bias: 0.04 });
  cv.ellipsoid('pommel', M.bronze, r.butt, [0.04, 0.04, 0.04], undefined, { bias: 0.045 });
  const hc = r.hc, s = r.s;
  cv.capsule('hammer', M.stone, add(hc, mul(s, -0.16)), add(hc, mul(s, 0.16)), 0.115, 0.115, { bias: 0.05 });
  for (const k of [-1, 1]) cv.capsule('face' + k, M.stone, add(hc, mul(s, k * 0.17)), add(hc, mul(s, k * 0.2)), 0.1, 0.09, { bias: 0.053 });
  const fv = norm(cross(s, r.d));
  for (const k of [-1, 1]) ring(cv, 'cap' + k, M.bronze, add(hc, mul(s, k * 0.14)), r.d, fv, 0.112, 0.022, { segs: 12, bias: 0.055 });
  cv.capsule('collar', M.gold, add(hc, mul(r.d, -0.13)), add(hc, mul(r.d, -0.09)), 0.04, 0.04, { bias: 0.055 });
  // runes on whichever broad face looks at the viewer
  const faceN = norm(cross(s, r.d));
  const fn = facing(cv, faceN) >= 0 ? faceN : mul(faceN, -1);
  const rc = add(hc, mul(fn, 0.11));
  cv.decal('hRune', glow > 0.4 ? M.runeHot : M.rune, rc, ['X.X.X', '.XXX.', 'X.X.X'], { X: 2 }, { depthBias: 0.2, emis: 0.7 + 0.3 * glow });
  if (glow > 0.3) cv.ellipsoid('hGlow', M.runeHot, hc, [0.05, 0.05, 0.05], undefined, { bias: 0.3, noLine: true });
  if (o.trail && n1(p, 'smear') > 0.05) smear(cv, M.smear, r.haR, o.trail, n1(p, 'smear'), 0.55);
  void apply;
  return { handR: r.haR, handL: r.haL, head: r.head, chest: r.chest, tip: hc };
}

// ------------------------------------------------------------------ animation
const S = (t: number) => Math.sin(t * Math.PI * 2);
const GUARD = BASE;
export const STRIDE = 0.4;

const idle = idleAnim(GUARD, { breath: 1.2, extra: (t) => ({ wpn: [0, 0.03 * S(t + 0.3), 0] }) });
const run = runAnim(B, GUARD, { stride: STRIDE, lift: 0.08, lean: 10, bob: 0.03, swing: 0.05, extra: (sw) => ({ roll: -2 * sw, hipYaw: -4 * sw }) });

const OVER: Pose = { handR: [-0.06, 1.12, -0.04], wpn: [0, 0.35, -0.94], lean: -12, headPitch: -8, pelvis: [0, PEL + 0.02, -0.04], footL: [0.14, ANKLE, 0.1] };
const SLAM: Pose = { handR: [-0.04, 0.42, 0.4], wpn: [0, -0.62, 0.78], lean: 30, headPitch: 10, pelvis: [0, PEL - 0.08, 0.08], footL: [0.14, ANKLE, 0.18], footR: [-0.14, ANKLE, -0.08], toeR: 20 };
const atk = track([
  { t: 0, p: {} },
  { t: 0.3, p: { ...OVER }, e: E.out },
  { t: 0.4, p: { ...OVER, handR: [-0.06, 1.16, -0.06], wpn: [0, 0.25, -0.97] }, e: E.inOut },
  { t: 0.5, p: { ...SLAM, smear: 1 }, e: E.in3 },
  { t: 0.66, p: { ...SLAM, pelvis: [0, PEL - 0.06, 0.08], smear: 0 }, e: E.out },
  { t: 1, p: {}, e: E.inOut },
], GUARD);

const castT = track([
  { t: 0, p: {} },
  { t: 0.3, p: { ...OVER, pelvis: [0, PEL + 0.08, -0.02], handR: [-0.04, 1.22, 0], wpn: [0, 0.6, -0.8], glow: 0.7 }, e: E.out },
  { t: 0.5, p: { ...SLAM, handR: [-0.03, 0.34, 0.3], wpn: [0, -0.96, 0.25], lean: 36, glow: 1, smear: 1, footL: [0.16, ANKLE, 0.1], footR: [-0.16, ANKLE, -0.04] }, e: E.in3 },
  { t: 0.75, p: { ...SLAM, handR: [-0.03, 0.36, 0.3], wpn: [0, -0.96, 0.25], lean: 32, glow: 0.6, smear: 0, footL: [0.16, ANKLE, 0.1], footR: [-0.16, ANKLE, -0.04] }, e: E.out },
  { t: 1, p: { glow: 0 }, e: E.inOut },
], GUARD);

const specT = track([
  { t: 0, p: {} },
  // crouch
  { t: 0.2, p: { pelvis: [0, PEL - 0.1, -0.02], lean: 22, handR: [-0.1, 0.5, -0.1], wpn: [0, 0.3, -0.95], glow: 0.6 }, e: E.out },
  // leap, hammer overhead, legs tucked
  { t: 0.42, p: { ...OVER, pelvis: [0, PEL + 0.42, 0.1], handR: [-0.04, 1.6, 0.06], wpn: [0, 0.6, -0.8], footR: [-0.14, ANKLE + 0.3, -0.05], footL: [0.14, ANKLE + 0.34, 0.12], toeR: -20, toeL: -10, glow: 1 }, e: E.out },
  // crash down
  { t: 0.6, p: { ...SLAM, handR: [-0.03, 0.34, 0.34], wpn: [0, -0.9, 0.42], lean: 38, glow: 1, smear: 1 }, e: E.in3 },
  { t: 0.64, p: { ...SLAM, handR: [-0.03, 0.35, 0.34], wpn: [0, -0.9, 0.42], lean: 36, glow: 1, smear: 0 }, e: E.out },
  { t: 0.86, p: { ...SLAM, handR: [-0.03, 0.36, 0.34], wpn: [0, -0.9, 0.42], lean: 32, glow: 0.6, smear: 0 }, e: E.out },
  { t: 1, p: { glow: 0 }, e: E.inOut },
], GUARD);

const hitT = track(hitKeys(GUARD), GUARD);
const deathT = track(deathKeys(B, GUARD, { mid: { grip: 0.3 }, end: { grip: 0, wpn: [-0.8, -0.1, 0.6], pelvis: [0, ANKLE + 0.1, 0.04] } }), GUARD);

function victory(t: number): Pose {
  const b = S(t);
  return offset({ ...GUARD, grip: 0 }, {
    pelvis: [0, 0.015 * Math.cos(t * 4 * Math.PI), 0],
    lean: -8 + 2 * b,
    headPitch: -14,
    handR: [0.06, 0.7 + 0.03 * S(t * 2), -0.2],
    wpn: [0.05, 1.4, 0.75],
    handL: [0.22, 0.02, -0.3],
    glow: 0.5 + 0.4 * S(t),
  });
}

const RAW: Record<string, AnimSpec> = {
  idle: { frames: 12, loop: true, pose: idle, dur: 1.7 },
  run: { frames: 12, loop: true, pose: run, travel: 1.9, dur: 0.44 },
  attack: { frames: 14, loop: false, pose: atk, dur: 0.95 },
  cast: { frames: 16, loop: false, pose: castT, dur: 1.0 },
  special: { frames: 22, loop: false, pose: specT, dur: 1.5 },
  hit: { frames: 6, loop: false, pose: hitT, dur: 0.22 },
  death: { frames: 18, loop: false, pose: deathT, dur: 0.9 },
  victory: { frames: 16, loop: true, pose: victory, dur: 1.8 },
};
export const ANIMS = withSecondary(B, RAW);
export const trail = (spec: AnimSpec, t: number) => trailOf(spec, t, (p) => solve(p).hc, 4, 0.05);
export const CELL = { w: 206, h: 212, ax: 103, ay: 145 };
export const PPU = 50;

const art: HeroArt = { INK, PPU, CELL, STRIDE, ANIMS, draw, trail, BUST: 0.95 };
export default art;
