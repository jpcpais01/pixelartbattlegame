/**
 * Oakheart the Elder, hand-drawn. A huge ancient treant guardian: a barrel
 * trunk of gnarled bark, mossy shoulders sprouting blossoms, a leafy canopy
 * crown with antler-branches, deep-set glowing green eyes, a glowing
 * heart-knot, long branch arms ending in root-fingers and stumpy root legs.
 */
import { Canvas, mat, hex, add, sub, mul, norm, lerp3, type V3 } from './core';
import { track, offset, E, type Pose } from './anim';
import { HUMAN, basePose, solve as solveH, n1, hpt, cpt, ppt, strand, smear, facing, idleAnim, runAnim, hitKeys, withSecondary, trailOf, type Body, type AnimSpec, type HeroArt } from './humanoid';

export const INK = hex('#100c08');
export const M = {
  bark: mat(['#24150c', '#3e2616', '#5e3c22', '#7e5632', '#a47a4e'], 'soft'),
  barkD: mat(['#160c06', '#26160c', '#3a2414', '#52361e', '#6e4c2c'], 'soft'),
  moss: mat(['#12300e', '#1e5216', '#2f7a22', '#52a83a', '#9ad85e'], 'cloth'),
  leaf: mat(['#0e3012', '#1a5a1e', '#2f9a3a', '#5cc84c', '#b4f07a'], 'cloth'),
  leafD: mat(['#0a2010', '#123e18', '#1e6a28', '#3a9a3c', '#78c85c'], 'cloth'),
  blossom: mat(['#a0305a', '#e05a8a', '#ff9ac0', '#ffd0e4', '#ffffff'], 'flat', { tone: 2 }),
  glow: mat(['#2f9a3a', '#8dff6a', '#d8ffb0', '#ffffff', '#ffffff'], 'flat', { tone: 1, emis: 1 }),
  eye: mat(['#2f9a3a', '#8dff6a', '#d8ffb0', '#ffffff', '#ffffff'], 'flat', { tone: 1, emis: 1 }),
  smear: mat(['#1e6a28', '#5cc84c', '#b4f07a', '#ffffff', '#ffffff'], 'flat', { tone: 1, emis: 0.6 }),
};

const B: Body = { ...HUMAN, thigh: 0.24, shin: 0.22, ankle: 0.08, torso: 0.46, neck: 0.16, head: 0.18, shoulder: 0.34, hip: 0.15, upper: 0.36, fore: 0.36, stance: 0.18 };
const ANKLE = B.ankle;
const PEL = 0.5;

export const BASE: Pose = basePose(B, {
  pelvis: [0, PEL, 0],
  lean: 8,
  handR: [-0.46, 0.62, 0.16],
  handL: [0.46, 0.64, 0.12],
  footR: [-0.18, ANKLE, 0.06],
  footL: [0.18, ANKLE, -0.04],
  cape: 0.1, hair: 0.1,
});

const solve = (p: Pose) => solveH(B, p);

/** a clump of root toes / fingers */
function roots(cv: Canvas, name: string, at: V3, dir: V3, side: V3, n: number, l: number, r0: number) {
  for (let i = 0; i < n; i++) {
    const k = n === 1 ? 0 : i / (n - 1) - 0.5;
    const d = norm(add(dir, mul(side, k * 1.4)));
    const mid = add(at, mul(d, l * 0.6));
    strand(cv, name + i, M.bark, [at, mid, add(add(mid, mul(d, l * 0.4)), [0, -0.03, 0])], r0, r0 * 0.35, { bias: 0.01 });
  }
}

export function draw(cv: Canvas, p: Pose, o: { t?: number; trail?: V3[] } = {}): Record<string, V3> {
  const r = solve(p);
  const glow = n1(p, 'glow');
  const h = n1(p, 'hair'), hs = n1(p, 'hairSide');
  // ---- stumpy root legs
  for (const s of ['R', 'L'] as const) {
    const hip = s === 'R' ? r.hipR : r.hipL, kn = s === 'R' ? r.knR : r.knL, an = s === 'R' ? r.anR : r.anL;
    cv.capsule('thigh' + s, M.bark, hip, kn, 0.14, 0.125);
    cv.capsule('shin' + s, M.bark, kn, an, 0.125, 0.13);
    const ff = norm([r.fwd[0], 0, r.fwd[2]]);
    const sd = norm([ff[2], 0, -ff[0]]);
    cv.ellipsoid('foot' + s, M.barkD, add(an, [0, -0.03, 0]), [0.15, 0.06, 0.15], r.Rp);
    roots(cv, 'toe' + s, add(an, add(mul(ff, 0.06), [0, -0.03, 0])), ff, sd, 3, 0.16, 0.05);
  }
  // ---- trunk: barrel of gnarled bark with grooves and a moss belt
  cv.ellipsoid('pelvis', M.bark, add(r.pelvis, [0, 0.02, 0]), [0.25, 0.17, 0.21], r.Rp);
  cv.ellipsoid('waist', M.bark, cpt(r, 0, -0.22, 0), [0.28, 0.2, 0.23], r.Rc);
  cv.ellipsoid('chest', M.bark, r.chest, [0.34, 0.27, 0.26], r.Rc);
  cv.ellipsoid('mossBelt', M.moss, ppt(r, p, 0, 0.13, 0.02), [0.27, 0.06, 0.225], r.Rp, { bias: 0.01 });
  const fr = facing(cv, r.fwd);
  if (fr > -0.3) {
    for (const [x, y0, y1] of [[-0.18, 0.12, -0.3], [0.2, 0.08, -0.32], [-0.06, -0.12, -0.36], [0.1, 0.2, 0.02]]) {
      cv.capsule('groove' + x, M.barkD, cpt(r, x, y0, 0.24 - Math.abs(x) * 0.3), cpt(r, x * 1.1, y1, 0.22 - Math.abs(x) * 0.3), 0.016, 0.012, { decal: true, bias: 0.02 });
    }
  }
  // the heart-knot
  if (fr > -0.2) {
    cv.ellipsoid('knot', M.barkD, cpt(r, 0.02, 0.02, 0.24), [0.12, 0.12, 0.05], r.Rc, { bias: 0.02 });
    cv.ellipsoid('heart', M.glow, cpt(r, 0.02, 0.02, 0.27), [0.065 + 0.02 * glow, 0.07 + 0.02 * glow, 0.03], r.Rc, { bias: 0.05, noLine: true, lift: glow > 0.5 ? 1 : 0 });
  }
  // ---- mossy shoulders with blossoms
  for (const sx of [-1, 1]) {
    const c = cpt(r, sx * 0.3, 0.17, -0.02);
    cv.ellipsoid('shoulder' + sx, M.bark, c, [0.15, 0.13, 0.15], r.Rc, { bias: 0.02 });
    cv.ellipsoid('moss' + sx, M.moss, add(c, mul(r.up, 0.07)), [0.15, 0.07, 0.15], r.Rc, { bias: 0.03 });
    cv.decal('bloom' + sx, M.blossom, add(add(c, mul(r.up, 0.13)), mul(r.right, -sx * 0.04)), ['.X.', 'XOX', '.X.'], { X: 2, O: 4 }, { depthBias: 0.1 });
  }
  // ---- head: a bark stump with a heavy brow and hanging moss beard
  cv.ellipsoid('head', M.bark, r.head, [0.17, 0.18, 0.16], r.Rh);
  cv.ellipsoid('brow', M.barkD, hpt(r, 0, 0.04, 0.1), [0.16, 0.04, 0.07], r.Rh, { bias: 0.02 });
  cv.ellipsoid('beard', M.moss, hpt(r, 0, -0.16, 0.08), [0.13, 0.08, 0.09], r.Rh, { bias: 0.01 });
  for (const x of [-0.07, 0, 0.07]) strand(cv, 'beardL' + x, M.moss, [hpt(r, x, -0.18, 0.1), add(hpt(r, x * 1.2, -0.3, 0.1), mul(r.fwd, -0.05 * h))], 0.035, 0.015, { bias: 0.012 });
  if (facing(cv, r.fwd) > -0.1) for (const sx of [-1, 1]) {
    const e = hpt(r, sx * 0.065, 0.0, 0.16);
    if (facing(cv, sub(e, r.head)) > 0.2) cv.decal('eye' + sx, M.eye, e, ['XX'], { X: 2 }, { depthBias: 0.1, noLine: true, emis: 1 });
  }
  // ---- antler branches
  for (const sx of [-1, 1]) {
    const a0 = hpt(r, sx * 0.13, 0.12, -0.02), a1 = hpt(r, sx * 0.26, 0.3, -0.05), a2 = hpt(r, sx * 0.34, 0.52, -0.02);
    strand(cv, 'antler' + sx, M.bark, [a0, a1, a2], 0.045, 0.014, { bias: -0.01 });
    strand(cv, 'twig' + sx, M.bark, [lerp3(a1, a2, 0.3), hpt(r, sx * 0.46, 0.4, 0.02)], 0.022, 0.01, { bias: -0.01 });
    cv.ellipsoid('bud' + sx, M.leaf, hpt(r, sx * 0.46, 0.41, 0.02), [0.05, 0.035, 0.05], r.Rh, { bias: -0.005 });
  }
  // ---- leafy canopy crown, rustling with the body (spring-driven)
  const sway = add(mul(r.fwd, -0.05 * h), mul(r.right, 0.04 * hs));
  const leaves: [number, number, number, number][] = [[0, 0.26, -0.08, 0.16], [-0.17, 0.2, -0.06, 0.12], [0.17, 0.21, -0.07, 0.12], [-0.07, 0.34, -0.14, 0.12], [0.09, 0.34, -0.02, 0.1], [0, 0.16, -0.2, 0.14]];
  leaves.forEach(([x, y, z, rr], i) => {
    const c = add(hpt(r, x, y, z), mul(sway, y * 3));
    cv.ellipsoid('leaf' + i, i % 2 ? M.leafD : M.leaf, c, [rr * 1.3, rr * 0.95, rr * 1.25], r.Rh, { bias: 0.005 + i * 0.001 });
  });
  for (const [x, y, z] of [[-0.1, 0.32, 0.04], [0.12, 0.28, 0.06], [0.02, 0.4, -0.04]]) {
    const q = add(hpt(r, x, y, z), mul(sway, y * 3));
    cv.decal('blossom' + x, M.blossom, q, ['.X.', 'XOX', '.X.'], { X: 2, O: 4 }, { depthBias: 0.2 });
  }
  // ---- long branch arms with root fingers
  for (const s of ['R', 'L'] as const) {
    const sh = s === 'R' ? r.shR : r.shL, el = s === 'R' ? r.elR : r.elL, ha = s === 'R' ? r.haR : r.haL;
    cv.capsule('arm' + s, M.bark, sh, el, 0.1, 0.085);
    cv.capsule('fore' + s, M.bark, el, ha, 0.085, 0.1);
    cv.ellipsoid('fist' + s, M.barkD, ha, [0.1, 0.09, 0.1], r.Rc, { bias: 0.005 });
    const d = norm(sub(ha, el));
    const side = norm([d[2], 0, -d[0]]);
    roots(cv, 'finger' + s, ha, add(d, [0, -0.3, 0]), side, 3, 0.18, 0.04);
    cv.ellipsoid('elbowMoss' + s, M.moss, add(el, mul(r.up, 0.05)), [0.07, 0.04, 0.07], r.Rc, { bias: 0.02 });
  }
  if (o.trail && n1(p, 'smear') > 0.05) smear(cv, M.smear, r.shR, o.trail, n1(p, 'smear'), 0.6);
  return { handR: r.haR, handL: r.haL, head: r.head, chest: r.chest, tip: r.haR };
}

// ------------------------------------------------------------------ animation
const S = (t: number) => Math.sin(t * Math.PI * 2);
const GUARD = BASE;
export const STRIDE = 0.48;

const idle = idleAnim(GUARD, { breath: 1.6, sway: 1.4, extra: (t) => ({ handR: [0, 0.02 * S(t + 0.3), 0], handL: [0, 0.02 * S(t + 0.6), 0], hair: 0.15 + 0.1 * S(t) }) });
const run = runAnim(B, GUARD, {
  stride: STRIDE, lift: 0.08, lean: 10, bob: 0.035, swing: 0.16,
  extra: (sw) => ({ roll: -3.5 * sw, hipYaw: -5 * sw, handR: [-0.04, 0, 0], handL: [0.04, 0, 0] }),
});

const atk = track([
  { t: 0, p: {} },
  { t: 0.32, p: { handR: [-0.32, 1.72, -0.12], lean: -8, twist: -18, headPitch: -8, footL: [0.18, ANKLE, 0.08] }, e: E.out },
  { t: 0.42, p: { handR: [-0.3, 1.76, -0.1], lean: -10, twist: -20, footL: [0.18, ANKLE, 0.08] }, e: E.inOut },
  { t: 0.5, p: { handR: [-0.14, 0.3, 0.72], lean: 28, twist: 12, pelvis: [0, PEL - 0.06, 0.08], footL: [0.18, ANKLE, 0.2], footR: [-0.18, ANKLE, -0.06], smear: 1 }, e: E.in3 },
  { t: 0.68, p: { handR: [-0.14, 0.32, 0.7], lean: 24, twist: 10, pelvis: [0, PEL - 0.05, 0.08], footL: [0.18, ANKLE, 0.2], footR: [-0.18, ANKLE, -0.06], smear: 0 }, e: E.out },
  { t: 1, p: {}, e: E.inOut },
], GUARD);

const castT = track([
  { t: 0, p: {} },
  { t: 0.32, p: { handR: [-0.34, 1.6, 0.0], handL: [0.34, 1.6, 0.0], lean: -10, headPitch: -12, glow: 0.8, hair: 0.5 }, e: E.out },
  // both arms driven into the earth
  { t: 0.5, p: { handR: [-0.3, 0.12, 0.5], handL: [0.3, 0.12, 0.5], lean: 38, headPitch: 8, pelvis: [0, PEL - 0.1, 0.04], glow: 1, hair: 0.8 }, e: E.in3 },
  { t: 0.78, p: { handR: [-0.3, 0.14, 0.48], handL: [0.3, 0.14, 0.48], lean: 34, pelvis: [0, PEL - 0.09, 0.04], glow: 0.6 }, e: E.out },
  { t: 1, p: { glow: 0 }, e: E.inOut },
], GUARD);

const specT = track([
  { t: 0, p: {} },
  { t: 0.3, p: { handR: [-0.5, 0.9, 0.2], handL: [0.5, 0.9, 0.2], lean: 16, headPitch: 10, pelvis: [0, PEL - 0.06, 0], glow: 0.6 }, e: E.out },
  // rise and bloom: arms flung wide and high
  { t: 0.6, p: { handR: [-0.7, 1.5, 0.05], handL: [0.7, 1.5, 0.05], lean: -14, headPitch: -18, pelvis: [0, PEL + 0.03, -0.02], glow: 1, hair: 1 }, e: E.back },
  { t: 0.86, p: { handR: [-0.66, 1.42, 0.06], handL: [0.66, 1.42, 0.06], lean: -10, headPitch: -14, glow: 0.8, hair: 0.6 }, e: E.out },
  { t: 1, p: { glow: 0 }, e: E.inOut },
], GUARD);

const hitT = track(hitKeys(GUARD), GUARD);
// a felled tree: totters, then topples backward
const deathT = track([
  { t: 0, p: {} },
  { t: 0.25, p: { lean: 14, pelvis: [0, PEL - 0.04, 0.04], handR: [-0.5, 0.4, 0.3], handL: [0.5, 0.42, 0.3] }, e: E.out },
  { t: 0.75, p: { lean: -80, roll: 6, pelvis: [0, ANKLE + 0.12, -0.16], headPitch: -10, handR: [-0.6, 0.15, -0.3], handL: [0.6, 0.18, -0.2], footR: [-0.18, ANKLE, 0.12], footL: [0.2, ANKLE, 0.04] }, e: E.in },
  { t: 0.86, p: { lean: -76, roll: 6, pelvis: [0, ANKLE + 0.14, -0.16], headPitch: -6, handR: [-0.6, 0.17, -0.3], handL: [0.6, 0.2, -0.2], footR: [-0.18, ANKLE, 0.12], footL: [0.2, ANKLE, 0.04] }, e: E.out },
  { t: 1, p: { lean: -80, roll: 6, pelvis: [0, ANKLE + 0.12, -0.16], headPitch: -10, handR: [-0.6, 0.15, -0.3], handL: [0.6, 0.18, -0.2], footR: [-0.18, ANKLE, 0.12], footL: [0.2, ANKLE, 0.04] }, e: E.inOut },
], GUARD);

function victory(t: number): Pose {
  return offset(GUARD, {
    pelvis: [0, 0.015 * Math.cos(t * 4 * Math.PI), 0],
    lean: -8,
    headPitch: -12,
    handR: [-0.12, 0.9 + 0.04 * S(t), -0.1],
    handL: [0.12, 0.9 + 0.04 * S(t + 0.5), -0.1],
    glow: 0.6 + 0.4 * S(t),
    hair: 0.3 + 0.2 * S(t),
  });
}

const RAW: Record<string, AnimSpec> = {
  idle: { frames: 12, loop: true, pose: idle, dur: 2.0 },
  run: { frames: 12, loop: true, pose: run, travel: 1.6, dur: 0.6 },
  attack: { frames: 14, loop: false, pose: atk, dur: 1.0 },
  cast: { frames: 16, loop: false, pose: castT, dur: 1.1 },
  special: { frames: 22, loop: false, pose: specT, dur: 1.6 },
  hit: { frames: 6, loop: false, pose: hitT, dur: 0.22 },
  death: { frames: 18, loop: false, pose: deathT, dur: 1.0 },
  victory: { frames: 16, loop: true, pose: victory, dur: 2.0 },
};
export const ANIMS = withSecondary(B, RAW, { k: 70, damp: 7 });
export const trail = (spec: AnimSpec, t: number) => trailOf(spec, t, (p) => solve(p).haR, 4, 0.05);
export const CELL = { w: 288, h: 296, ax: 144, ay: 212 };
export const PPU = 50;

const art: HeroArt = { INK, PPU, CELL, STRIDE, ANIMS, draw, trail, BUST: 1.55 };
export default art;
