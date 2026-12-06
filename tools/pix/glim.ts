/**
 * Glim Crystalhusk, hand-drawn. A small cave golem: slate-blue stone body in
 * chunky plates, a glowing prism core set in the chest, amethyst crystals
 * growing out of the back and shoulders, mossy patches, a boulder head with a
 * single cyan eye slit under a crystal crest, and huge crystal-knuckled fists.
 */
import { Canvas, mat, hex, add, sub, mul, norm, type V3 } from './core';
import { track, offset, E, type Pose } from './anim';
import { HUMAN, basePose, solve as solveH, n1, hpt, cpt, smear, facing, idleAnim, runAnim, hitKeys, deathKeys, withSecondary, trailOf, type Body, type AnimSpec, type HeroArt } from './humanoid';

export const INK = hex('#0a0c14');
export const M = {
  stone: mat(['#2a2630', '#4a4450', '#6e6672', '#948c96', '#beb6bc'], 'soft'),
  stoneD: mat(['#1e1a22', '#34303a', '#504a56', '#6e6874', '#908a94'], 'soft'),
  moss: mat(['#142a14', '#204220', '#2e5e2a', '#46803a', '#6aa850'], 'cloth'),
  crystal: mat(['#3a1a6a', '#6a34b0', '#a066ea', '#d4a8ff', '#f8eaff'], 'metal', { emis: 0.35 }),
  crystalB: mat(['#0e3a5a', '#1a6a9a', '#3aa8d8', '#8ae0ff', '#e8fcff'], 'metal', { emis: 0.45 }),
  core: mat(['#4a8ab8', '#8ad8ff', '#d0f6ff', '#ffffff', '#ffffff'], 'flat', { tone: 2, emis: 1 }),
  eye: mat(['#2a8ac0', '#6ad8ff', '#c8f8ff', '#ffffff', '#ffffff'], 'flat', { tone: 2, emis: 1 }),
  smear: mat(['#6a34b0', '#a066ea', '#d4a8ff', '#ffffff', '#ffffff'], 'flat', { tone: 2, emis: 0.8 }),
};

const B: Body = { ...HUMAN, upper: 0.21, fore: 0.21, thigh: 0.2, shin: 0.2, ankle: 0.08, shoulder: 0.27, hip: 0.12, torso: 0.3, neck: 0.15, head: 0.13, stance: 0.15 };
const ANKLE = B.ankle;
const PEL = 0.44;

// hunched, knuckles low and forward like a gorilla
export const BASE: Pose = basePose(B, {
  pelvis: [0, PEL, 0],
  lean: 16,
  headPitch: -14,
  handR: [-0.32, 0.46, 0.2],
  handL: [0.32, 0.48, 0.16],
  footR: [-0.15, ANKLE, 0.04],
  footL: [0.16, ANKLE, -0.04],
  cape: 0.1, hair: 0.1,
});

const solve = (p: Pose) => solveH(B, p);

function rock(cv: Canvas, name: string, m: typeof M.stone, a: V3, b: V3, r0: number, r1: number, bias = 0) {
  cv.capsule(name, m, a, b, r0, r1, { bias });
}

export function draw(cv: Canvas, p: Pose, o: { t?: number; trail?: V3[] } = {}): Record<string, V3> {
  const r = solve(p);
  const glow = n1(p, 'glow');
  const back = mul(r.fwd, -1);
  // ---- crystal growths out of the back
  const spikes: [number, number, number, number][] = [[0, 0.1, 0.34, 0.075], [-0.13, 0.02, 0.26, 0.06], [0.14, 0.05, 0.28, 0.06], [-0.06, -0.12, 0.2, 0.05], [0.09, -0.1, 0.18, 0.05]];
  spikes.forEach(([x, y, l, w], i) => {
    const root = cpt(r, x, y, -0.13);
    const d = norm(add(add(back, mul(r.up, 0.9)), mul(r.right, -x * 2.5)));
    cv.capsule('spike' + i, i % 2 ? M.crystalB : M.crystal, root, add(root, mul(d, l + glow * 0.04)), w, 0.008, { bias: -0.01 - i * 0.001 });
  });
  // ---- stubby boulder legs
  for (const s of ['R', 'L'] as const) {
    const hip = s === 'R' ? r.hipR : r.hipL, kn = s === 'R' ? r.knR : r.knL, an = s === 'R' ? r.anR : r.anL;
    rock(cv, 'thigh' + s, M.stoneD, hip, kn, 0.1, 0.09);
    rock(cv, 'shin' + s, M.stone, kn, an, 0.09, 0.085);
    cv.ellipsoid('foot' + s, M.stone, add(an, add(mul(r.fwd, 0.04), [0, -0.03, 0])), [0.1, 0.055, 0.12], r.Rp, { bias: 0.004 });
  }
  cv.ellipsoid('pelvis', M.stoneD, add(r.pelvis, [0, -0.01, 0]), [0.19, 0.12, 0.15], r.Rp);
  // ---- barrel torso of stacked plates
  cv.ellipsoid('belly', M.stone, cpt(r, 0, -0.15, 0.01), [0.2, 0.14, 0.17], r.Rc);
  cv.ellipsoid('chest', M.stone, r.chest, [0.25, 0.19, 0.19], r.Rc);
  cv.ellipsoid('mossBack', M.moss, cpt(r, 0.05, 0.12, -0.08), [0.16, 0.07, 0.12], r.Rc, { bias: 0.004 });
  if (facing(cv, r.fwd) > -0.2) {
    // prism core: a faceted gem in a stone socket
    cv.ellipsoid('socket', M.stoneD, cpt(r, 0, 0.0, 0.15), [0.085, 0.085, 0.05], r.Rc, { bias: 0.006 });
    const cr = 0.05 + glow * 0.015;
    cv.ellipsoid('core', M.core, cpt(r, 0, 0.0, 0.18), [cr, cr * 1.15, 0.03], r.Rc, { bias: 0.02, noLine: true });
    cv.capsule('crack1', M.crystalB, cpt(r, 0.07, 0.03, 0.17), cpt(r, 0.15, 0.1, 0.13), 0.008, 0.006, { decal: true, bias: 0.03 });
    cv.capsule('crack2', M.crystalB, cpt(r, -0.06, -0.05, 0.17), cpt(r, -0.13, -0.13, 0.12), 0.008, 0.006, { decal: true, bias: 0.03 });
  }
  // ---- boulder head sunk between the shoulders
  cv.ellipsoid('head', M.stone, add(r.head, [0, -0.03, 0]), [0.14, 0.11, 0.13], r.Rh, { bias: 0.004 });
  cv.ellipsoid('brow', M.stoneD, hpt(r, 0, 0.0, 0.07), [0.13, 0.04, 0.07], r.Rh, { bias: 0.01 });
  const hf = r.Rh[2];
  if (facing(cv, hf) > -0.15) cv.decal('eye', M.eye, hpt(r, 0, -0.02, 0.135), ['XXXXX', ' XXX '], { X: 2 }, { depthBias: 0.08, noLine: true });
  const crest: [number, number, number][] = [[0, 0.2, 0.04], [-0.07, 0.14, 0.032], [0.07, 0.15, 0.032]];
  crest.forEach(([x, l, w], i) => {
    const root = hpt(r, x, 0.06, -0.02);
    cv.capsule('crest' + i, M.crystal, root, add(root, mul(norm(add(r.up, add(mul(back, 0.4), mul(r.right, -x * 4)))), l)), w, 0.006, { bias: 0.008 });
  });
  // ---- shoulders: big plates with crystal clusters
  for (const s of ['R', 'L'] as const) {
    const sh = s === 'R' ? r.shR : r.shL, sx = s === 'R' ? -1 : 1;
    cv.ellipsoid('pauldron' + s, M.stone, add(sh, [0, 0.03, 0]), [0.12, 0.1, 0.12], r.Rc, { bias: 0.012 });
    const cl = add(sh, add(mul(r.up, 0.08), mul(r.right, -sx * 0.03)));
    cv.capsule('shc' + s, M.crystalB, cl, add(cl, mul(norm(add(r.up, mul(r.right, -sx * 0.8))), 0.13)), 0.03, 0.006, { bias: 0.014 });
    cv.capsule('shc2' + s, M.crystal, cl, add(cl, mul(norm(add(add(r.up, mul(back, 0.6)), mul(r.right, -sx * 0.3))), 0.1)), 0.024, 0.006, { bias: 0.013 });
  }
  // ---- huge arms ending in crystal-knuckled fists
  for (const s of ['R', 'L'] as const) {
    const sh = s === 'R' ? r.shR : r.shL, el = s === 'R' ? r.elR : r.elL, ha = s === 'R' ? r.haR : r.haL;
    rock(cv, 'upper' + s, M.stoneD, sh, el, 0.08, 0.075, 0.004);
    rock(cv, 'fore' + s, M.stone, el, ha, 0.085, 0.1, 0.006);
    const fd = norm(sub(ha, el));
    cv.ellipsoid('fist' + s, M.stone, add(ha, mul(fd, 0.05)), [0.11, 0.1, 0.11], r.Rc, { bias: 0.01 });
    for (let i = 0; i < 3; i++) {
      const k = add(add(ha, mul(fd, 0.13)), mul(r.right, (i - 1) * 0.05));
      cv.capsule('knuck' + s + i, i === 1 ? M.crystalB : M.crystal, sub(k, mul(fd, 0.04)), add(k, mul(fd, 0.05 + glow * 0.03)), 0.022, 0.006, { bias: 0.014 });
    }
  }
  if (o.trail && n1(p, 'smear') > 0.05) smear(cv, M.smear, r.chest, o.trail, n1(p, 'smear'), 0.6);
  return { handR: r.haR, handL: r.haL, head: r.head, chest: cpt(r, 0, 0, 0.18), tip: r.haR, footR: r.anR, footL: r.anL };
}

// ------------------------------------------------------------------ animation
const S = (t: number) => Math.sin(t * Math.PI * 2);
const GUARD = BASE;
export const STRIDE = 0.42;

const idle = idleAnim(GUARD, { breath: 1.4, sway: 0.8, extra: (t) => ({ glow: 0.3 + 0.3 * S(t), handR: [0, 0.01 * S(t), 0], handL: [0, 0.01 * S(t + 0.5), 0] }) });
// lumbering knuckle-walk
const run = runAnim(B, GUARD, {
  stride: STRIDE, lift: 0.08, lean: 22, bob: 0.04, swing: 0.2,
  extra: (sw) => ({ roll: 6 * sw, handR: [0, 0.04 * Math.max(0, sw), 0], handL: [0, 0.04 * Math.max(0, -sw), 0] }),
});

// a hook punch with the right fist
const atk = track([
  { t: 0, p: {} },
  { t: 0.3, p: { twist: -30, lean: 10, handR: [-0.4, 0.74, -0.14], handL: [0.28, 0.6, 0.26], pelvis: [0, PEL, -0.03] }, e: E.out },
  { t: 0.47, p: { twist: 26, lean: 24, handR: [-0.06, 0.62, 0.5], handL: [0.3, 0.5, 0.02], pelvis: [0, PEL - 0.03, 0.08], footR: [-0.15, ANKLE, 0.1], smear: 1 }, e: E.in3 },
  { t: 0.56, p: { twist: 30, lean: 26, handR: [-0.04, 0.6, 0.52], handL: [0.3, 0.5, 0.0], pelvis: [0, PEL - 0.035, 0.09], footR: [-0.15, ANKLE, 0.1], smear: 0.3 }, e: E.out },
  { t: 0.82, p: { twist: 8, handR: [-0.3, 0.5, 0.26] }, e: E.inOut },
  { t: 1, p: {}, e: E.inOut },
], GUARD);

// prism lance: both fists together at the core, the beam fires from the chest
const castT = track([
  { t: 0, p: {} },
  { t: 0.3, p: { lean: -6, headPitch: -20, handR: [-0.3, 0.9, -0.06], handL: [0.3, 0.9, -0.06], glow: 1, pelvis: [0, PEL + 0.02, -0.03] }, e: E.out },
  { t: 0.46, p: { lean: 2, headPitch: -10, handR: [-0.12, 0.68, 0.2], handL: [0.12, 0.68, 0.2], glow: 1 }, e: E.in },
  { t: 0.52, p: { lean: 14, headPitch: -4, handR: [-0.3, 0.54, 0.34], handL: [0.3, 0.54, 0.34], glow: 1, pelvis: [0, PEL - 0.02, 0.05], footL: [0.16, ANKLE, 0.08] }, e: E.back },
  { t: 0.82, p: { lean: 12, handR: [-0.32, 0.5, 0.3], handL: [0.32, 0.5, 0.3], glow: 0.6, pelvis: [0, PEL - 0.02, 0.04], footL: [0.16, ANKLE, 0.08] }, e: E.out },
  { t: 1, p: { glow: 0.3 }, e: E.inOut },
], GUARD);

// crystal prison: rears up and hammers both fists into the ground
const specT = track([
  { t: 0, p: {} },
  { t: 0.34, p: { pelvis: [0, PEL + 0.06, -0.06], lean: -16, headPitch: -26, handR: [-0.16, 1.3, -0.02], handL: [0.16, 1.3, -0.02], glow: 1, footR: [-0.16, ANKLE, -0.02], footL: [0.16, ANKLE, 0.02] }, e: E.out },
  { t: 0.52, p: { pelvis: [0, PEL + 0.07, -0.07], lean: -18, headPitch: -28, handR: [-0.14, 1.34, -0.04], handL: [0.14, 1.34, -0.04], glow: 1, footR: [-0.16, ANKLE, -0.02], footL: [0.16, ANKLE, 0.02] }, e: E.inOut },
  { t: 0.6, p: { pelvis: [0, PEL - 0.1, 0.06], lean: 44, headPitch: 6, handR: [-0.16, 0.12, 0.42], handL: [0.16, 0.12, 0.42], glow: 1, footR: [-0.18, ANKLE, -0.06], footL: [0.18, ANKLE, 0.0], smear: 1 }, e: E.in3 },
  { t: 0.86, p: { pelvis: [0, PEL - 0.09, 0.05], lean: 40, headPitch: 4, handR: [-0.16, 0.14, 0.4], handL: [0.16, 0.14, 0.4], glow: 0.6, footR: [-0.18, ANKLE, -0.06], footL: [0.18, ANKLE, 0.0] }, e: E.out },
  { t: 1, p: { glow: 0.3 }, e: E.inOut },
], GUARD);

const hitT = track(hitKeys(GUARD), GUARD);
const deathT = track(deathKeys(B, GUARD), GUARD);

function victory(t: number): Pose {
  // beats its chest, core pulsing
  const k = Math.max(0, S(t * 2));
  return offset(GUARD, {
    lean: -14, headPitch: -22,
    handR: [0.18, 0.38 + 0.04 * k, 0.04 - 0.08 * k],
    handL: [-0.18, 0.38 + 0.04 * (1 - k), 0.04 - 0.08 * (1 - k)],
    pelvis: [0, 0.015 * Math.abs(S(t * 2)), 0],
    glow: 0.4 + 0.6 * k,
  });
}

const RAW: Record<string, AnimSpec> = {
  idle: { frames: 12, loop: true, pose: idle, dur: 1.8 },
  run: { frames: 12, loop: true, pose: run, travel: 1.8, dur: 0.52 },
  attack: { frames: 14, loop: false, pose: atk, dur: 0.75 },
  cast: { frames: 16, loop: false, pose: castT, dur: 1.0 },
  special: { frames: 20, loop: false, pose: specT, dur: 1.4 },
  hit: { frames: 6, loop: false, pose: hitT, dur: 0.22 },
  death: { frames: 18, loop: false, pose: deathT, dur: 0.9 },
  victory: { frames: 16, loop: true, pose: victory, dur: 1.4 },
};
export const ANIMS = withSecondary(B, RAW);
export const trail = (spec: AnimSpec, t: number) => trailOf(spec, t, (p) => solve(p).haR, 4, 0.1);
export const CELL = { w: 196, h: 190, ax: 98, ay: 136 };
export const PPU = 50;

const art: HeroArt = { INK, PPU, CELL, STRIDE, ANIMS, draw, trail };
export default art;
export const BODY = B;
