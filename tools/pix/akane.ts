/**
 * Akane Inkblade, hand-drawn. A calligrapher swordswoman: ink-black hair in a
 * high bun pierced by two brush hairpins, a white kosode with black-dipped
 * sleeves splashed in ink, a crimson obi with a long bow, flowing indigo
 * hakama, a lacquered katana whose black blade bleeds red ink along its edge,
 * and a great calligraphy brush slung across her back.
 */
import { Canvas, mat, hex, add, sub, mul, norm, cross, type V3 } from './core';
import { track, offset, E, type Pose } from './anim';
import { HUMAN, basePose, solve as solveH, n1, legs, arm, head, hpt, cpt, ppt, flow, strand, bell, smear, facing, idleAnim, runAnim, hitKeys, deathKeys, withSecondary, trailOf, twoHand, type Body, type AnimSpec, type HeroArt } from './humanoid';

export const INK = hex('#0a080e');
export const M = {
  kosode: mat(['#6a6a74', '#a4a4b0', '#d2d2da', '#eeeef4', '#ffffff'], 'cloth'),
  sleeve: mat(['#08080c', '#121218', '#1e1e28', '#2e2e3c', '#444456'], 'cloth'),
  hakama: mat(['#0a0c20', '#141a3a', '#202a58', '#30407a', '#48609c'], 'cloth'),
  obi: mat(['#3a0408', '#6a0a12', '#a01a22', '#d2343a', '#f27070'], 'cloth'),
  skin: mat(['#5a3a34', '#9e7064', '#e0b4a0', '#f6d6c4', '#fff0e6'], 'soft', { ink: hex('#2a1814') }),
  hair: mat(['#040408', '#0a0a12', '#14141e', '#20202e', '#343448'], 'soft'),
  lacquer: mat(['#1a0406', '#3a080c', '#5e1016', '#861c22', '#b03a3a'], 'metal'),
  blade: mat(['#06060a', '#121218', '#24242e', '#3e3e4c', '#9a9aac'], 'metal'),
  edge: mat(['#6a0a12', '#b01a22', '#ff3a3a', '#ff9a8a', '#ffe8e0'], 'metal', { emis: 0.6 }),
  gold: mat(['#4a2c06', '#8a5e10', '#c8962a', '#f0c85a', '#fff0b0'], 'metal'),
  wood: mat(['#2a1408', '#4a2812', '#6e401e', '#94602e', '#bc8a4e'], 'soft'),
  bristle: mat(['#040406', '#0c0c10', '#18181e', '#26262e', '#3a3a46'], 'cloth'),
  eye: mat(['#0a0608', '#1a0e12', '#2a1418', '#ff5a5a', '#ffffff'], 'flat', { tone: 0 }),
  smear: mat(['#14141c', '#3a3a4a', '#d2343a', '#ff8a7a', '#ffe8e0'], 'flat', { tone: 2, emis: 0.5 }),
};

const B: Body = { ...HUMAN, shoulder: 0.17, hip: 0.09, thigh: 0.28, shin: 0.29, torso: 0.29, stance: 0.13, upper: 0.2, fore: 0.19 };
const ANKLE = B.ankle;
const PEL = 0.59;

// iai stance: low, hand on the hilt, blade sheathed-low pointing back
export const BASE: Pose = basePose(B, {
  pelvis: [0, PEL - 0.03, 0],
  lean: 10,
  headPitch: -4,
  twist: -12, hipYaw: -12, headYaw: 14,
  handR: [-0.12, 0.74, 0.22],
  handL: [0.1, 0.72, 0.18],
  footR: [-0.15, ANKLE, -0.12],
  footL: [0.13, ANKLE, 0.16],
  wpn: [-0.35, -0.25, -0.9],
  grip: 0.8, gripAt: 0.12,
  cape: 0.2, hair: 0.25,
});

const solve = (p: Pose) => {
  const r = solveH(B, twoHand(p, 0.12));
  return { ...r, tip: add(r.haR, mul(r.wpn, 0.74)) };
};

export function draw(cv: Canvas, p: Pose, o: { t?: number; trail?: V3[] } = {}): Record<string, V3> {
  const r = solve(p);
  const t = o.t ?? 0;
  const ink = n1(p, 'glow');
  const back = mul(r.fwd, -1);
  // ---- the great brush slung across the back
  const b0 = cpt(r, 0.2, -0.22, -0.15), b1 = cpt(r, -0.2, 0.3, -0.16);
  cv.capsule('brushHandle', M.wood, b0, b1, 0.024, 0.024, { bias: -0.03 });
  cv.capsule('brushFerrule', M.gold, b1, add(b1, mul(norm(sub(b1, b0)), 0.04)), 0.03, 0.03, { bias: -0.03 });
  cv.capsule('brushTip', M.bristle, add(b1, mul(norm(sub(b1, b0)), 0.04)), add(b1, mul(norm(sub(b1, b0)), 0.17)), 0.04, 0.006, { bias: -0.03 });
  // ---- obi bow tails
  for (const sx of [-1, 1]) {
    const pts = flow(r, p, ppt(r, p, sx * 0.05, 0.1, -0.12), { len: 0.34, n: 4, dir: add(back, [sx * 0.2, -0.9, 0]), back: 1.2, grav: 0.8, side: 0.6, wave: 0.4, t, phase: sx * 0.25, stiff: 0.4 });
    strand(cv, 'obiTail' + sx, M.obi, pts, 0.04, 0.03, { bias: -0.02 });
  }
  // ---- hakama: wide legs under a pleated bell
  legs(cv, r, p, { thigh: M.hakama, shin: M.hakama, boot: M.kosode, rT: 0.09, rS: 0.085, rB: [0.045, 0.04, 0.09], hide: 0.45 });
  const sway: V3 = mul(add(r.fwd, [0, 0, 0]), -0.04 * n1(p, 'cape'));
  bell(cv, 'hakama', M.hakama, r, p, { top: r.pelvis[1] + 0.03, bottom: 0.24, r0: 0.13, r1: 0.21, n: 5, depth: 0.9, sway, bias: 0.01 });
  // ---- torso: crossed kosode, ink-dipped sleeves, obi
  cv.ellipsoid('chest', M.kosode, r.chest, [0.15, 0.14, 0.12], r.Rc);
  cv.ellipsoid('waist', M.kosode, cpt(r, 0, -0.14, 0), [0.13, 0.1, 0.11], r.Rc);
  if (facing(cv, r.fwd) > -0.1) {
    cv.capsule('collarL', M.sleeve, cpt(r, 0.07, 0.15, 0.08), cpt(r, -0.03, -0.12, 0.125), 0.014, 0.014, { decal: true, bias: 0.03 });
    cv.capsule('collarR', M.sleeve, cpt(r, -0.07, 0.15, 0.08), cpt(r, 0.0, -0.02, 0.13), 0.012, 0.012, { decal: true, bias: 0.031 });
    cv.ellipsoid('splash', M.sleeve, cpt(r, 0.08, -0.04, 0.1), [0.03, 0.02, 0.02], r.Rc, { bias: 0.02, decal: true });
  }
  cv.ellipsoid('obi', M.obi, ppt(r, p, 0, 0.14, 0), [0.14, 0.055, 0.125], r.Rp, { bias: 0.014 });
  cv.ellipsoid('obiCord', M.gold, ppt(r, p, 0, 0.14, 0.0), [0.142, 0.01, 0.127], r.Rp, { bias: 0.02 });
  cv.ellipsoid('bow', M.obi, ppt(r, p, 0, 0.15, -0.13), [0.09, 0.05, 0.035], r.Rp, { bias: 0.02 });
  // ---- head: high bun with brush pins, side locks
  head(cv, r, { skin: M.skin, eye: M.eye, r: [0.125, 0.14, 0.13], eyeY: 0.01, eyeX: 0.05, eyeArt: ['XX'], eyeTone: 0 });
  cv.ellipsoid('hair', M.hair, hpt(r, 0, 0.05, -0.05), [0.136, 0.12, 0.13], r.Rh, { clipBelow: 0.0 });
  const hf = r.Rh[2];
  if (facing(cv, hf) > -0.3) cv.ellipsoid('fringe', M.hair, hpt(r, -0.04, 0.09, 0.07), [0.08, 0.03, 0.05], r.Rh, { bias: 0.02 });
  for (const sx of [-1, 1]) {
    const lk = flow(r, p, hpt(r, sx * 0.11, 0.02, 0.04), { len: 0.18, n: 3, dir: [0, -1, 0], back: 0.3, grav: 1, side: 0.4, wave: 0.3, t, phase: sx, stiff: 0.6 });
    strand(cv, 'lock' + sx, M.hair, lk, 0.03, 0.012, { bias: 0.012 });
  }
  const bun = hpt(r, 0, 0.15, -0.06);
  cv.ellipsoid('bun', M.hair, bun, [0.07, 0.06, 0.07], r.Rh, { bias: 0.004 });
  for (const sx of [-1, 1]) {
    const d = norm(add(add(r.right, mul(r.up, 0.4)), [0, 0, 0]));
    const a = add(bun, mul(d, sx * 0.12)), b = add(bun, mul(d, -sx * 0.1));
    cv.capsule('pin' + sx, M.lacquer, a, b, 0.01, 0.01, { bias: 0.01 + sx * 0.001 });
    cv.capsule('pinTip' + sx, M.bristle, a, add(a, mul(d, sx * 0.04)), 0.014, 0.004, { bias: 0.012 });
  }
  const tail = flow(r, p, add(bun, mul(back, 0.04)), { len: 0.26, n: 4, dir: add(back, [0, -0.6, 0]), back: 1, grav: 0.7, side: 0.6, wave: 0.3, t, stiff: 0.5 });
  strand(cv, 'tail', M.hair, tail, 0.035, 0.01, { bias: -0.005 });
  // ---- arms: wide ink-black sleeves over white
  for (const s of ['R', 'L'] as const) {
    arm(cv, r, s, { upper: M.kosode, fore: M.skin, hand: M.skin, rU: 0.05, rF: 0.04, rH: 0.04, foreEnd: 0.038 });
    const sh = s === 'R' ? r.shR : r.shL, el = s === 'R' ? r.elR : r.elL;
    cv.capsule('sleeve' + s, M.sleeve, add(sh, mul(sub(el, sh), 0.4)), add(el, [0, -0.06, 0]), 0.07, 0.09, { bias: 0.006 });
  }
  // ---- the katana
  const w = r.wpn, ha = r.haR;
  const side = norm(cross(w, Math.abs(w[1]) > 0.9 ? r.fwd : [0, 1, 0]));
  cv.capsule('tsuka', M.lacquer, add(ha, mul(w, -0.16)), add(ha, mul(w, 0.04)), 0.022, 0.022, { bias: 0.02 });
  cv.ellipsoid('tsuba', M.gold, add(ha, mul(w, 0.05)), [0.04, 0.04, 0.04], undefined, { bias: 0.024 });
  const bA = add(ha, mul(w, 0.07)), bB = add(ha, mul(w, 0.74));
  const curve = mul(side, 0.0);
  cv.poly('blade', M.blade, [add(bA, mul(side, 0.018)), add(add(bB, curve), mul(side, 0.0)), add(bA, mul(side, -0.018))], { bias: 0.022 });
  cv.capsule('edge', M.edge, add(bA, mul(side, -0.016)), add(bB, mul(w, -0.02)), 0.008 + ink * 0.006, 0.004, { bias: 0.024 });
  if (o.trail && n1(p, 'smear') > 0.05) smear(cv, M.smear, r.haR, o.trail, n1(p, 'smear'), 0.72);
  return { handR: r.haR, handL: r.haL, head: r.head, chest: r.chest, tip: r.tip, footR: r.anR, footL: r.anL };
}

// ------------------------------------------------------------------ animation
const S = (t: number) => Math.sin(t * Math.PI * 2);
const GUARD = BASE;
export const STRIDE = 0.6;

const idle = idleAnim(GUARD, { breath: 1, sway: 0.8, extra: (t) => ({ hair: 0.25 + 0.08 * S(t) }) });
const run = runAnim(B, { ...GUARD, twist: 0, hipYaw: 0, headYaw: 0, handR: [-0.2, 0.78, 0.04], wpn: [-0.2, -0.2, -1], grip: 0 }, {
  stride: STRIDE, lift: 0.11, lean: 18, bob: 0.024, swing: 0.1,
  hands: () => ({ handL: [-0.02, -0.06, -0.2] }),
});

// draw-cut: the blade leaves the low guard in a rising diagonal
const atk = track([
  { t: 0, p: {} },
  { t: 0.28, p: { twist: -26, hipYaw: -20, handR: [0.04, 0.68, 0.06], handL: [0.1, 0.68, 0.06], wpn: [0.35, -0.5, -0.8], grip: 1, pelvis: [0, PEL - 0.06, -0.02], lean: 14 }, e: E.out },
  { t: 0.46, p: { twist: 24, hipYaw: 16, handR: [-0.24, 1.06, 0.36], handL: [-0.12, 1.0, 0.3], wpn: [-0.6, 0.6, 0.55], grip: 1, pelvis: [0, PEL - 0.05, 0.1], lean: 8, footL: [0.13, ANKLE, 0.28], smear: 1 }, e: E.in3 },
  { t: 0.56, p: { twist: 30, hipYaw: 18, handR: [-0.28, 1.1, 0.3], handL: [-0.16, 1.04, 0.26], wpn: [-0.75, 0.6, 0.2], grip: 1, pelvis: [0, PEL - 0.05, 0.11], lean: 6, footL: [0.13, ANKLE, 0.28], smear: 0.3 }, e: E.out },
  { t: 0.8, p: { twist: 4, handR: [-0.14, 0.82, 0.24], wpn: [-0.4, -0.1, 0.9], grip: 0.6 }, e: E.inOut },
  { t: 1, p: {}, e: E.inOut },
], GUARD);

// crescent script: a dashing horizontal cut, ending low on the far side
const castT = track([
  { t: 0, p: {} },
  { t: 0.3, p: { twist: -40, hipYaw: -26, pelvis: [0, PEL - 0.1, -0.06], lean: 24, handR: [0.12, 0.7, -0.04], handL: [0.16, 0.7, 0.0], wpn: [0.7, -0.1, -0.7], grip: 1, footR: [-0.17, ANKLE, -0.2], footL: [0.15, ANKLE, 0.2] }, e: E.out },
  { t: 0.48, p: { twist: 40, hipYaw: 26, pelvis: [0, PEL - 0.12, 0.2], lean: 30, handR: [-0.36, 0.78, 0.3], handL: [-0.2, 0.76, 0.3], wpn: [-0.95, 0.05, 0.25], grip: 1, footR: [-0.17, ANKLE, -0.04], footL: [0.15, ANKLE, 0.42], smear: 1 }, e: E.in3 },
  { t: 0.58, p: { twist: 50, hipYaw: 30, pelvis: [0, PEL - 0.13, 0.22], lean: 32, handR: [-0.4, 0.7, 0.0], handL: [-0.26, 0.7, 0.04], wpn: [-0.8, -0.2, -0.55], grip: 1, footR: [-0.17, ANKLE, -0.04], footL: [0.15, ANKLE, 0.42], smear: 0.4 }, e: E.out },
  { t: 0.84, p: { twist: 10, pelvis: [0, PEL - 0.06, 0.06], footL: [0.13, ANKLE, 0.22], grip: 0.6 }, e: E.inOut },
  { t: 1, p: {}, e: E.inOut },
], GUARD);

// final calligraphy: blade overhead, ink blazing, then a great vertical stroke
const specT = track([
  { t: 0, p: {} },
  { t: 0.3, p: { twist: 0, hipYaw: 0, headYaw: 0, pelvis: [0, PEL + 0.02, -0.04], lean: -10, headPitch: -18, handR: [-0.04, 1.44, -0.04], handL: [0.04, 1.42, -0.02], wpn: [0, 0.3, -1], grip: 1, glow: 1, footR: [-0.14, ANKLE, -0.08], footL: [0.14, ANKLE, 0.12] }, e: E.out },
  { t: 0.52, p: { twist: 0, hipYaw: 0, headYaw: 0, pelvis: [0, PEL + 0.03, -0.05], lean: -12, headPitch: -20, handR: [-0.04, 1.46, -0.06], handL: [0.04, 1.44, -0.04], wpn: [0, 0.1, -1], grip: 1, glow: 1, footR: [-0.14, ANKLE, -0.08], footL: [0.14, ANKLE, 0.12] }, e: E.inOut },
  { t: 0.6, p: { twist: 0, hipYaw: 0, headYaw: 0, pelvis: [0, PEL - 0.16, 0.12], lean: 34, headPitch: 6, handR: [-0.04, 0.66, 0.4], handL: [0.04, 0.66, 0.36], wpn: [0, -0.7, 0.7], grip: 1, glow: 1, footR: [-0.16, ANKLE, -0.2], footL: [0.15, ANKLE, 0.3], smear: 1 }, e: E.in3 },
  { t: 0.86, p: { twist: 0, hipYaw: 0, headYaw: 0, pelvis: [0, PEL - 0.15, 0.11], lean: 30, headPitch: 4, handR: [-0.04, 0.62, 0.38], handL: [0.04, 0.62, 0.34], wpn: [0, -0.8, 0.6], grip: 1, glow: 0.5, footR: [-0.16, ANKLE, -0.2], footL: [0.15, ANKLE, 0.3] }, e: E.out },
  { t: 1, p: { glow: 0 }, e: E.inOut },
], GUARD);

const hitT = track(hitKeys(GUARD), GUARD);
const deathT = track(deathKeys(B, GUARD, { end: { wpn: [-0.8, -0.1, 0.6], grip: 0 } }), GUARD);

function victory(t: number): Pose {
  // sheathes the blade with a flick, stands tall
  const k = Math.min(1, t * 2.5);
  return offset(GUARD, {
    twist: 12 * k, hipYaw: 12 * k, headYaw: -14 * k, lean: -8 * k,
    pelvis: [0, 0.03 * k, 0],
    handR: [-0.12 * k, 0.2 * k, -0.1 * k],
    wpn: [0.3 * k, 0.6 * k, 0],
    grip: -0.8 * k,
    footR: [0.04 * k, 0, 0.08 * k], footL: [-0.02 * k, 0, -0.1 * k],
    hair: 0.3 + 0.1 * S(t),
  });
}

const RAW: Record<string, AnimSpec> = {
  idle: { frames: 12, loop: true, pose: idle, dur: 1.6 },
  run: { frames: 12, loop: true, pose: run, travel: 2.5, dur: 0.42 },
  attack: { frames: 14, loop: false, pose: atk, dur: 0.6 },
  cast: { frames: 16, loop: false, pose: castT, dur: 0.8 },
  special: { frames: 20, loop: false, pose: specT, dur: 1.4 },
  hit: { frames: 6, loop: false, pose: hitT, dur: 0.22 },
  death: { frames: 18, loop: false, pose: deathT, dur: 0.9 },
  victory: { frames: 16, loop: true, pose: victory, dur: 2 },
};
export const ANIMS = withSecondary(B, RAW);
export const trail = (spec: AnimSpec, t: number) => trailOf(spec, t, (p) => solve(p).tip, 4, 0.1);
export const CELL = { w: 210, h: 210, ax: 105, ay: 150 };
export const PPU = 50;

const art: HeroArt = { INK, PPU, CELL, STRIDE, ANIMS, draw, trail };
export default art;
export const BODY = B;
