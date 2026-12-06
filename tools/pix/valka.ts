/**
 * Valka Frostbrand, hand-drawn. Stocky Nordic frost huntress: white fur mantle
 * over icy-teal scale armour, a horned bronze-banded helm, thick silver braids,
 * frost crystals growing from her shoulders and a two-handed ballista launcher
 * loaded with a glowing ice harpoon.
 */
import { Canvas, mat, hex, add, sub, mul, norm, cross, lerp3, apply, type V3 } from './core';
import { track, offset, E, type Pose } from './anim';
import { HUMAN, basePose, solve as solveH, n1, v3, legs, arm, head, hpt, cpt, ppt, cape, bell, flow, strand, facing, idleAnim, runAnim, hitKeys, deathKeys, withSecondary, twoHand, type Body, type AnimSpec, type HeroArt } from './humanoid';

export const INK = hex('#14101f');
export const M = {
  fur: mat(['#56658a', '#8ea2c6', '#c6d4ea', '#eef4fb', '#ffffff'], 'soft'),
  scale: mat(['#0c3440', '#155c6a', '#1f8c98', '#45bfc4', '#a2ece6'], 'metal'),
  cloth: mat(['#121a32', '#20304f', '#30466e', '#4a6490', '#7792ba'], 'cloth'),
  bronze: mat(['#4a2412', '#8a4e24', '#c2884a', '#ecbe78', '#fff1c4'], 'metal'),
  helm: mat(['#1e2740', '#36486e', '#56709e', '#8aa4cc', '#d6e4f6'], 'metal'),
  leather: mat(['#24130e', '#46291e', '#6a4a3a', '#8e6a52', '#b8927a'], 'soft'),
  skin: mat(['#6a3a40', '#ac6c66', '#e6ac9c', '#f8d6c4', '#fff0e6'], 'soft', { ink: hex('#2e1c2c') }),
  hair: mat(['#26405e', '#4a78a2', '#82b2d6', '#bcdcf0', '#effaff'], 'cloth'),
  horn: mat(['#483828', '#88725a', '#c8b48e', '#ece0c4', '#fffaf0'], 'soft'),
  iron: mat(['#1a2030', '#303a50', '#4a556c', '#6c7890', '#9aa6be'], 'metal'),
  wood: mat(['#22130b', '#432819', '#6c4830', '#94694a', '#b88e68'], 'soft'),
  ice: mat(['#2a5a90', '#4a92c8', '#8edcff', '#ccf4ff', '#ffffff'], 'metal', { emis: 0.35 }),
  iceGlow: mat(['#4a92c8', '#8edcff', '#ccf4ff', '#ffffff', '#ffffff'], 'flat', { tone: 2, emis: 0.85 }),
  eye: mat(['#0c1226', '#141c36', '#1c2846', '#2a3a5e', '#3a4e78'], 'flat', { tone: 0 }),
};

const B: Body = { ...HUMAN, shoulder: 0.215, hip: 0.1, thigh: 0.25, shin: 0.25, torso: 0.29, neck: 0.19, stance: 0.12, upper: 0.19, fore: 0.18 };
const ANKLE = B.ankle;

export const BASE: Pose = basePose(B, {
  pelvis: [0, 0.55, 0],
  lean: 3,
  handR: [-0.15, 0.6, 0.1],
  handL: [0.1, 0.62, 0.3],
  footR: [-0.13, ANKLE, 0.04],
  footL: [0.13, ANKLE, -0.02],
  wpn: [0.14, 0.12, 1],
  grip: 1, gripAt: 0.3, loaded: 1,
  cape: 0.1, hair: 0.1,
});

function solve(p: Pose) {
  const r = solveH(B, twoHand(p, 0.3));
  const a = r.wpn;
  const side = norm(cross(a, Math.abs(a[1]) > 0.92 ? r.fwd : [0, 1, 0]));
  return { ...r, a, side, muzzle: add(r.haR, mul(a, 0.5)), butt: add(r.haR, mul(a, -0.22)) };
}

export function draw(cv: Canvas, p: Pose, o: { t?: number } = {}): Record<string, V3> {
  const r = solve(p);
  const glow = n1(p, 'glow');
  // ---- short ragged fur cape behind
  cape(cv, r, p, M.cloth, M.fur, { len: 0.52, w0: 0.17, w1: 0.23, tattered: true, top: 0.1 });
  // ---- legs: padded trousers, fur-cuffed boots
  legs(cv, r, p, { thigh: M.cloth, shin: M.cloth, boot: M.leather, cuff: M.fur, rT: 0.095, rS: 0.082, rB: [0.075, 0.06, 0.115] });
  // ---- hips: leather strip skirt over scale
  cv.ellipsoid('pelvis', M.scale, add(r.pelvis, [0, -0.01, 0]), [0.16, 0.11, 0.13], r.Rp);
  bell(cv, 'skirt', M.leather, r, p, { top: r.pelvis[1] + 0.02, bottom: r.pelvis[1] - 0.2, r0: 0.16, r1: 0.2, n: 4, depth: 0.82 });
  cv.ellipsoid('belt', M.bronze, ppt(r, p, 0, 0.07, 0), [0.168, 0.034, 0.138], r.Rp, { bias: 0.012 });
  // ---- torso: scale coat
  cv.ellipsoid('waist', M.scale, cpt(r, 0, -0.14, 0), [0.16, 0.12, 0.125], r.Rc);
  cv.ellipsoid('chest', M.scale, r.chest, [0.2, 0.17, 0.145], r.Rc);
  cv.capsule('strap', M.leather, cpt(r, -0.15, 0.12, 0.1), cpt(r, 0.14, -0.14, 0.13), 0.026, 0.026, { bias: 0.012 });
  // ---- fur mantle: big soft collar round the shoulders
  cv.ellipsoid('mantle', M.fur, cpt(r, 0, 0.065, -0.05), [0.25, 0.08, 0.17], r.Rc, { bias: 0.02 });
  for (const sx of [-1, 1]) cv.ellipsoid('mantleS' + sx, M.fur, cpt(r, sx * 0.2, 0.06, -0.01), [0.11, 0.09, 0.125], r.Rc, { bias: 0.024 });
  // frost crystals growing from the shoulders
  for (const sx of [-1, 1]) {
    const base = cpt(r, sx * 0.22, 0.15, -0.02);
    for (const [dx, dy, dz, l] of [[0.06, 0.16, -0.03, 0.16], [0.12, 0.08, 0.02, 0.12], [0.02, 0.12, -0.08, 0.1]]) {
      const tip = cpt(r, sx * (0.22 + dx), 0.15 + dy, -0.02 + dz);
      cv.capsule('crystal' + sx + l, glow > 0.4 ? M.iceGlow : M.ice, base, lerp3(base, tip, l / 0.16), 0.03, 0.008, { bias: 0.02 });
    }
  }
  // ---- head: face, silver braids, horned helm
  head(cv, r, { skin: M.skin, eye: M.eye, r: [0.15, 0.155, 0.146], eyeY: -0.025 });
  const hb = apply(r.Rh, [0, 0, -1]);
  void hb;
  for (const sx of [-1, 1]) {
    // braids hang in front of the shoulders
    const root = hpt(r, sx * 0.14, -0.03, -0.09);
    const pts = flow(r, p, root, { len: 0.34, n: 4, dir: add(add(mul(r.fwd, 0.2), mul(r.right, -sx * 0.25)), [0, -1, 0]), back: -0.05, side: 0.3, t: o.t, stiff: 0.7 });
    strand(cv, 'braid' + sx, M.hair, pts, 0.044, 0.032, { bias: 0.0 });
    cv.ellipsoid('braidTie' + sx, M.bronze, pts[pts.length - 2], [0.038, 0.032, 0.038], r.Rc, { bias: 0.01 });
  }
  cv.ellipsoid('hairBack', M.hair, hpt(r, 0, -0.04, -0.07), [0.145, 0.12, 0.11], r.Rh, { bias: -0.01 });
  cv.ellipsoid('helm', M.helm, hpt(r, 0, 0.06, -0.015), [0.17, 0.135, 0.166], r.Rh, { clipBelow: 0.0 });
  cv.ellipsoid('helmBand', M.bronze, hpt(r, 0, 0.065, -0.006), [0.172, 0.03, 0.168], r.Rh, { bias: 0.01 });
  cv.capsule('nasal', M.bronze, hpt(r, 0, 0.06, 0.16), hpt(r, 0, -0.005, 0.165), 0.018, 0.014, { bias: 0.02, decal: true });
  for (const sx of [-1, 1]) {
    const h0 = hpt(r, sx * 0.15, 0.08, 0), h1 = hpt(r, sx * 0.25, 0.12, -0.02), h2 = hpt(r, sx * 0.3, 0.24, -0.05), h3 = hpt(r, sx * 0.27, 0.33, -0.08);
    strand(cv, 'horn' + sx, M.horn, [h0, h1, h2, h3], 0.045, 0.012, { bias: 0.01 });
  }
  // ---- arms
  arm(cv, r, 'R', { upper: M.scale, fore: M.leather, hand: M.leather, rU: 0.066, rF: 0.07 });
  arm(cv, r, 'L', { upper: M.scale, fore: M.leather, hand: M.leather, rU: 0.066, rF: 0.07 });
  // ---- launcher: wooden stock, iron chamber, bronze ballista arms and string, ice harpoon
  const A = (k: number): V3 => add(r.haR, mul(r.a, k));
  const S2 = (q: V3, k: number): V3 => add(q, mul(r.side, k));
  cv.capsule('stock', M.wood, A(-0.22), A(0.02), 0.055, 0.045, { bias: 0.03 });
  cv.capsule('chamber', M.iron, A(-0.02), A(0.36), 0.068, 0.06, { bias: 0.035 });
  cv.capsule('chamberBand', M.bronze, A(0.08), A(0.1), 0.066, 0.066, { bias: 0.04 });
  cv.capsule('chamberBand2', M.bronze, A(0.3), A(0.32), 0.064, 0.064, { bias: 0.04 });
  const prong = A(0.3);
  const up = norm(cross(r.side, r.a));
  for (const sx of [-1, 1]) {
    const tip = add(S2(A(0.18), sx * 0.3), mul(up, 0.03));
    cv.capsule('limb' + sx, M.bronze, S2(prong, sx * 0.04), tip, 0.03, 0.016, { bias: 0.03 });
    cv.capsule('string' + sx, M.iron, tip, A(n1(p, 'loaded') > 0.5 ? 0.02 : 0.16), 0.01, 0.01, { bias: 0.028, noLine: true });
  }
  if (n1(p, 'loaded') > 0.5) {
    cv.capsule('harpoon', M.ice, A(0.02), A(0.52), 0.022, 0.022, { bias: 0.05 });
    cv.poly('harpoonHead', M.iceGlow, [A(0.62), S2(A(0.5), 0.06), A(0.53), S2(A(0.5), -0.06)], { bias: 0.055, noLine: true });
  }
  if (glow > 0.05) cv.ellipsoid('frostCore', M.iceGlow, A(0.18), [0.045, 0.045, 0.045], undefined, { bias: 0.07, noLine: true, lift: glow > 0.6 ? 1 : 0 });
  void facing; void sub; void v3;
  return { handR: r.haR, handL: r.haL, head: r.head, chest: r.chest, tip: r.muzzle, muzzle: r.muzzle, butt: r.butt };
}

// ------------------------------------------------------------------ animation
const S = (t: number) => Math.sin(t * Math.PI * 2);
const GUARD = BASE;
export const STRIDE = 0.5;

const idle = idleAnim(GUARD, { extra: (t) => ({ wpn: [0, 0.04 * S(t + 0.25), 0] }) });
const run = runAnim(B, GUARD, {
  stride: STRIDE, lift: 0.09, lean: 8, bob: 0.024,
  // launcher carried at port arms, bouncing with the stride
  hands: (sw, t) => ({ handR: [0.04, 0.1 + 0.015 * Math.cos(t * 4 * Math.PI), -0.08 - 0.1 * sw], wpn: [0.6, 0.5, -0.4] }),
});

const AIM = { handR: [-0.13, 0.98, 0.16] as V3, wpn: [0.06, 0.02, 1] as V3, headPitch: 6, headYaw: -6, lean: 2, pelvis: [0, 0.53, -0.02] as V3, footL: [0.15, ANKLE, 0.12] as V3, footR: [-0.14, ANKLE, -0.08] as V3, twist: -8 };
const atk = track([
  { t: 0, p: {} },
  { t: 0.3, p: { ...AIM }, e: E.out },
  { t: 0.48, p: { ...AIM, handR: [-0.13, 0.98, 0.18], glow: 0.5 }, e: E.inOut },
  // fire: the bolt leaves, the launcher kicks
  { t: 0.5, p: { ...AIM, loaded: 0, glow: 1 }, e: E.lin },
  { t: 0.58, p: { ...AIM, loaded: 0, handR: [-0.12, 1.02, 0.02], wpn: [0.04, 0.34, 1], lean: -6, pelvis: [0, 0.535, -0.06], headPitch: -2, glow: 0.3 }, e: E.out3 },
  { t: 0.78, p: { handR: [-0.1, 0.78, 0.14], wpn: [0.3, -0.2, 1], loaded: 0.4, lean: 4 }, e: E.inOut },
  { t: 0.86, p: { loaded: 1 }, e: E.lin },
  { t: 1, p: {}, e: E.inOut },
], GUARD);

const castT = track([
  { t: 0, p: {} },
  // brace wide, aim high and long
  { t: 0.32, p: { ...AIM, handR: [-0.13, 1.02, 0.12], wpn: [0.04, 0.2, 1], footL: [0.16, ANKLE, 0.2], footR: [-0.15, ANKLE, -0.16], pelvis: [0, 0.5, 0], glow: 0.6 }, e: E.out },
  { t: 0.48, p: { ...AIM, handR: [-0.13, 1.02, 0.14], wpn: [0.04, 0.22, 1], footL: [0.16, ANKLE, 0.2], footR: [-0.15, ANKLE, -0.16], pelvis: [0, 0.5, 0], glow: 1 }, e: E.inOut },
  { t: 0.5, p: { ...AIM, loaded: 0, handR: [-0.13, 1.02, 0.1], wpn: [0.04, 0.3, 1], footL: [0.16, ANKLE, 0.2], footR: [-0.15, ANKLE, -0.16], pelvis: [0, 0.5, -0.02], glow: 1 }, e: E.lin },
  // yank the chain back: lean hard away, launcher hauled to the hip
  { t: 0.7, p: { loaded: 0, handR: [-0.2, 0.7, -0.12], wpn: [0.2, 0.3, 1], lean: -16, twist: -24, hipYaw: -10, pelvis: [0, 0.5, -0.1], footL: [0.16, ANKLE, 0.18], footR: [-0.15, ANKLE, -0.2], headPitch: -6, glow: 0.4 }, e: E.back },
  { t: 0.86, p: { loaded: 0.6, handR: [-0.16, 0.64, 0.02], lean: -4, twist: -8, pelvis: [0, 0.54, -0.04] }, e: E.inOut },
  { t: 1, p: {}, e: E.inOut },
], GUARD);

const specT = track([
  { t: 0, p: {} },
  // heave the launcher overhead
  { t: 0.3, p: { pelvis: [0, 0.53, -0.04], lean: -12, headPitch: -12, handR: [-0.08, 1.38, -0.1], wpn: [0.05, 0.6, -0.8], gripAt: 0.32, footR: [-0.15, ANKLE, -0.04], footL: [0.15, ANKLE, 0.1], glow: 0.6, cape: 0.2 }, e: E.out },
  { t: 0.45, p: { pelvis: [0, 0.6, -0.02], lean: -16, headPitch: -14, handR: [-0.08, 1.46, -0.06], wpn: [0.05, 0.85, -0.5], gripAt: 0.32, footR: [-0.15, ANKLE, -0.04], footL: [0.15, ANKLE, 0.1], glow: 1, cape: 0.3 }, e: E.inOut },
  // slam it into the ground
  { t: 0.6, p: { pelvis: [0, 0.4, 0.08], lean: 30, headPitch: 8, handR: [-0.06, 0.42, 0.42], wpn: [0.05, -0.75, 0.66], gripAt: 0.24, footR: [-0.15, ANKLE, -0.18], toeR: 30, footL: [0.15, ANKLE, 0.24], glow: 1, cape: 0.8 }, e: E.in3 },
  { t: 0.84, p: { pelvis: [0, 0.42, 0.06], lean: 24, headPitch: 2, handR: [-0.06, 0.44, 0.4], wpn: [0.05, -0.72, 0.68], gripAt: 0.24, footR: [-0.15, ANKLE, -0.18], toeR: 30, footL: [0.15, ANKLE, 0.24], glow: 0.6, cape: 0.2 }, e: E.out },
  { t: 1, p: { glow: 0 }, e: E.inOut },
], GUARD);

const hitT = track(hitKeys(GUARD, { wpn: [0.3, 0.3, 1] }), GUARD);
const deathT = track(deathKeys(B, GUARD, { mid: { grip: 0.5, wpn: [0.4, -0.4, 0.8] }, end: { grip: 0, wpn: [-0.6, -0.08, 0.8] } }), GUARD);

function victory(t: number): Pose {
  const b = S(t);
  return offset({ ...GUARD, grip: 0 }, {
    pelvis: [0, 0.012 * Math.cos(t * 4 * Math.PI), 0],
    lean: -7 + 1.5 * b,
    headPitch: -14,
    handR: [0.03, 0.78 + 0.02 * S(t * 2), -0.12],
    wpn: [-0.16, 0.88, -0.12 + 0.05 * b],
    handL: [0.1, -0.04, -0.3],
    glow: 0.5 + 0.3 * S(t),
    capeSide: 0.4 * b,
  });
}

const RAW: Record<string, AnimSpec> = {
  idle: { frames: 12, loop: true, pose: idle, dur: 1.6 },
  run: { frames: 12, loop: true, pose: run, travel: 2, dur: 0.5 },
  attack: { frames: 14, loop: false, pose: atk, dur: 0.9 },
  cast: { frames: 16, loop: false, pose: castT, dur: 1.0 },
  special: { frames: 22, loop: false, pose: specT, dur: 1.3 },
  hit: { frames: 6, loop: false, pose: hitT, dur: 0.22 },
  death: { frames: 18, loop: false, pose: deathT, dur: 0.9 },
  victory: { frames: 16, loop: true, pose: victory, dur: 1.8 },
};
export const ANIMS = withSecondary(B, RAW);
export const CELL = { w: 194, h: 200, ax: 97, ay: 142 };
export const PPU = 50;

const art: HeroArt = { INK, PPU, CELL, STRIDE, ANIMS, draw };
export default art;
