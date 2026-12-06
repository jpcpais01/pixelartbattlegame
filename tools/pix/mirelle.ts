/**
 * Mirelle Tidecaller, hand-drawn. Graceful sea-elf archer: a long flowing
 * aqua mane, pointed ears, a pearl circlet, a white seafoam gown over a
 * teal scale bodice, a shell quiver, and a curved bow of living water with a
 * coral grip held in her left hand.
 */
import { Canvas, mat, hex, add, sub, mul, norm, cross, dot, lerp3, type V3 } from './core';
import { track, offset, E, type Pose } from './anim';
import { HUMAN, basePose, solve as solveH, n1, v3, legs, arm, head, hpt, cpt, ppt, bell, flow, strand, facing, idleAnim, runAnim, hitKeys, deathKeys, withSecondary, type Body, type AnimSpec, type HeroArt } from './humanoid';

export const INK = hex('#121429');
export const M = {
  hair: mat(['#0b4a5a', '#13808a', '#2fc3bd', '#7ee8d8', '#d0fff4'], 'cloth'),
  skin: mat(['#6e4656', '#b47c84', '#f0c8bc', '#fde6dc', '#fff6f0'], 'soft', { ink: hex('#2c2034') }),
  dress: mat(['#4a7486', '#8ab8c2', '#c8e8e8', '#eefaf6', '#ffffff'], 'cloth'),
  teal: mat(['#06323a', '#0c5560', '#14707a', '#239aa0', '#56c8c4'], 'cloth'),
  bodice: mat(['#063840', '#0e5e66', '#178a90', '#3cbab4', '#9aeee0'], 'metal'),
  coral: mat(['#6e1a2a', '#b43a3a', '#ff6a5c', '#ff9e86', '#ffd6c4'], 'soft'),
  pearl: mat(['#7a7290', '#b4aec8', '#e4dcef', '#f8f4ff', '#ffffff'], 'metal'),
  shell: mat(['#6a4a44', '#a88478', '#e8d0c0', '#f8ece2', '#ffffff'], 'soft'),
  water: mat(['#1a6ea8', '#2aa6e0', '#45d8ff', '#a8f2ff', '#ffffff'], 'metal', { emis: 0.6 }),
  waterCore: mat(['#45d8ff', '#a8f2ff', '#dffcff', '#ffffff', '#ffffff'], 'flat', { tone: 2, emis: 1 }),
  string: mat(['#5ab8d8', '#a8f2ff', '#dffcff', '#ffffff', '#ffffff'], 'flat', { tone: 1, emis: 0.7 }),
  eye: mat(['#061a28', '#0f3a52', '#134a66', '#1b6080', '#2a7a9a'], 'flat', { tone: 0 }),
  boot: mat(['#20363e', '#34525a', '#4c7078', '#6e949a', '#9cc0c2'], 'soft'),
};

const B: Body = { ...HUMAN, shoulder: 0.165, hip: 0.085, thigh: 0.27, shin: 0.27, torso: 0.28, stance: 0.09, upper: 0.19, fore: 0.18 };
const ANKLE = B.ankle;

export const BASE: Pose = basePose(B, {
  pelvis: [0, 0.6, 0],
  lean: 2,
  headPitch: -5,
  handR: [-0.2, 0.6, 0.04],
  handL: [0.22, 0.58, 0.14],
  footR: [-0.09, ANKLE, 0.06],
  footL: [0.1, ANKLE, -0.04],
  aim: [0.25, -0.45, 1],
  pull: 0, draw: 0, arrow: 0,
  cape: 0.1, hair: 0.15,
});

function solve(p: Pose) {
  const a = norm(v3(p, 'aim'));
  const hl = v3(p, 'handL');
  const nock = sub(hl, mul(a, 0.1 + 0.42 * n1(p, 'draw')));
  const pull = Math.min(1, n1(p, 'pull'));
  const r = solveH(B, { ...p, handR: lerp3(v3(p, 'handR'), nock, pull) });
  // bow frame: up is the world up made perpendicular to the aim (canted a little outward)
  let bu = sub([0.12, 1, 0], mul(a, dot([0.12, 1, 0], a)));
  bu = norm(bu);
  return { ...r, a, bu, pull };
}

export function draw(cv: Canvas, p: Pose, o: { t?: number } = {}): Record<string, V3> {
  const r = solve(p);
  const glow = n1(p, 'glow');
  const h = n1(p, 'hair');
  // ---- hair: a long mane flowing down the back
  for (let i = 0; i < 5; i++) {
    const x = (i - 2) * 0.055;
    const root = hpt(r, x, 0.06 - Math.abs(x) * 0.4, -0.1);
    const pts = flow(r, p, root, { len: 0.5 - Math.abs(i - 2) * 0.05, n: 5, dir: add(mul(r.fwd, -0.6), [x * 2, -1, 0]), back: 0.7, side: 0.5, wave: 0.12 + h * 0.08, t: o.t, phase: i * 0.13, stiff: 0.6 });
    strand(cv, 'mane' + i, M.hair, pts, 0.055, 0.03, { bias: -0.04 });
  }
  // ---- shell quiver on the back
  const q0 = cpt(r, -0.06, 0.06, -0.15), q1 = cpt(r, 0.1, -0.24, -0.14);
  cv.capsule('quiver', M.shell, q0, q1, 0.06, 0.045, { bias: -0.01 });
  for (const dx of [-0.03, 0.02]) cv.capsule('fletch' + dx, M.coral, add(q0, sub(cpt(r, dx, 0.02, 0), r.chest)), add(q0, sub(cpt(r, dx - 0.04, 0.14, 0.01), r.chest)), 0.022, 0.012, { bias: -0.012 });
  // ---- legs (mostly under the gown), soft boots
  legs(cv, r, p, { thigh: M.teal, shin: M.teal, boot: M.boot, rT: 0.07, rS: 0.06, rB: [0.055, 0.048, 0.1], hide: 0.45 });
  // ---- gown: seafoam skirt with a teal hem, slit at the front so the stride reads
  const sway: V3 = mul(r.fwd, -0.04 * h);
  bell(cv, 'skirt', M.dress, r, p, { top: r.pelvis[1] + 0.03, bottom: 0.2, r0: 0.13, r1: 0.22, n: 6, depth: 0.95, sway, bias: 0.03 });
  cv.ellipsoid('hem', M.teal, add(add(r.pelvis, [0, 0.2 - r.pelvis[1], 0]), sway), [0.225, 0.04, 0.18], r.Rp, { bias: -0.003 });
  // ---- bodice
  cv.ellipsoid('waist', M.bodice, cpt(r, 0, -0.13, 0), [0.12, 0.11, 0.1], r.Rc);
  cv.ellipsoid('chest', M.bodice, r.chest, [0.15, 0.14, 0.115], r.Rc);
  cv.ellipsoid('sash', M.coral, ppt(r, p, 0, 0.09, 0), [0.132, 0.028, 0.11], r.Rp, { bias: 0.015 });
  cv.ellipsoid('collar', M.dress, cpt(r, 0, 0.11, -0.01), [0.15, 0.04, 0.11], r.Rc, { bias: 0.012 });
  cv.decal('pendant', M.pearl, cpt(r, 0, 0.06, 0.12), ['X'], { X: 3 }, { depthBias: 0.04 });
  // ---- head: face, ears, bangs, pearl circlet
  head(cv, r, { skin: M.skin, eye: M.eye, elf: true, r: [0.145, 0.15, 0.14], eyeY: 0.005, eyeX: 0.055 });
  cv.ellipsoid('hairCap', M.hair, hpt(r, 0, 0.06, -0.045), [0.158, 0.125, 0.15], r.Rh, { clipBelow: 0.0 });
  cv.ellipsoid('bangs', M.hair, hpt(r, 0.03, 0.1, 0.05), [0.13, 0.05, 0.08], r.Rh, { bias: 0.01 });
  for (const sx of [-1, 1]) cv.capsule('lock' + sx, M.hair, hpt(r, sx * 0.13, 0.04, 0.03), hpt(r, sx * 0.14, -0.14, 0.02), 0.04, 0.026, { bias: 0.012 });
  cv.capsule('circlet', M.pearl, hpt(r, -0.12, 0.09, 0.07), hpt(r, 0.12, 0.09, 0.07), 0.012, 0.012, { bias: 0.03, decal: true });
  if (facing(cv, r.fwd) > 0.1) cv.decal('pearl', M.coral, hpt(r, 0, 0.1, 0.14), ['X'], { X: 3 }, { depthBias: 0.06 });
  // ---- arms (bare), coral bracer on the bow arm
  arm(cv, r, 'R', { upper: M.skin, fore: M.skin, hand: M.skin, rU: 0.045, rF: 0.042, rH: 0.04 });
  arm(cv, r, 'L', { upper: M.skin, fore: M.coral, hand: M.skin, rU: 0.045, rF: 0.05, rH: 0.04 });
  for (const s of ['R', 'L'] as const) cv.ellipsoid('puff' + s, M.dress, s === 'R' ? r.shR : r.shL, [0.07, 0.06, 0.07], r.Rc, { bias: 0.02 });
  // ---- bow of living water
  const g = r.haL, a = r.a, bu = r.bu, dr = n1(p, 'draw');
  const limb = (k: number): V3 => add(add(g, mul(bu, 0.42 * k)), mul(a, -(0.13 + 0.07 * dr) * k * k + 0.02));
  const pts: V3[] = [];
  for (let i = 0; i <= 8; i++) pts.push(limb(-1 + i / 4));
  for (let i = 0; i < 8; i++) {
    const k = Math.abs(-1 + (i + 0.5) / 4);
    cv.capsule('bow' + i, glow > 0.5 ? M.waterCore : M.water, pts[i], pts[i + 1], 0.034 - 0.016 * k, 0.034 - 0.016 * Math.min(1, k + 0.25), { bias: 0.03 });
  }
  cv.capsule('grip', M.coral, limb(-0.12), limb(0.12), 0.034, 0.034, { bias: 0.035 });
  const top = pts[8], bot = pts[0];
  const nockAt = r.pull > 0.5 ? r.haR : lerp3(top, bot, 0.5);
  cv.capsule('stringT', M.string, top, nockAt, 0.009, 0.009, { bias: 0.02, noLine: true, snapEnds: false });
  cv.capsule('stringB', M.string, bot, nockAt, 0.009, 0.009, { bias: 0.02, noLine: true, snapEnds: false });
  if (n1(p, 'arrow') > 0.5) {
    const tail = r.pull > 0.5 ? r.haR : add(r.haR, mul(a, 0.05));
    const tipA = add(tail, mul(a, 0.62 + 0.04 * glow));
    cv.capsule('arrow', M.water, tail, tipA, 0.016, 0.016, { bias: 0.04 });
    cv.poly('arrowHead', M.waterCore, [add(tipA, mul(a, 0.08)), add(tipA, mul(bu, 0.04)), add(tipA, mul(a, -0.02)), add(tipA, mul(bu, -0.04))], { bias: 0.045, noLine: true });
    if (glow > 0.3) cv.ellipsoid('arrowGlow', M.waterCore, tipA, [0.05 + 0.03 * glow, 0.05 + 0.03 * glow, 0.05 + 0.03 * glow], undefined, { bias: 0.05, noLine: true });
  }
  const nock = r.pull > 0.5 ? r.haR : nockAt;
  void cross;
  return { handR: r.haR, handL: r.haL, head: r.head, chest: r.chest, tip: add(nock, mul(a, 0.66)), nock };
}

// ------------------------------------------------------------------ animation
const S = (t: number) => Math.sin(t * Math.PI * 2);
const GUARD = BASE;
export const STRIDE = 0.55;

const idle = idleAnim(GUARD, { breath: 1.1, sway: 1.3, extra: (t) => ({ aim: [0, 0.04 * S(t + 0.2), 0] }) });
const run = runAnim(B, GUARD, {
  stride: STRIDE, lift: 0.1, lean: 9, bob: 0.022, swing: 0.1,
  hands: () => ({ handL: [-0.02, 0.06, -0.08], aim: [0.2, 0.35, -0.6] }),
});

// full draw, side-on: left arm out at shoulder height toward the target
const DRAWN: Pose = { handL: [0.04, 1.0, 0.48], aim: [0, 0.04, 1], pull: 1, draw: 1, arrow: 1, twist: -40, hipYaw: -24, headYaw: 52, lean: 0, footR: [-0.12, ANKLE, -0.02], footL: [0.12, ANKLE, 0.1] };
const atk = track([
  { t: 0, p: {} },
  // reach back and nock
  { t: 0.16, p: { handR: [-0.12, 0.9, -0.12], handL: [0.12, 0.78, 0.3], aim: [0.1, 0.2, 1], arrow: 1, twist: -16, hipYaw: -10, headYaw: 20 }, e: E.out },
  { t: 0.24, p: { handL: [0.08, 0.92, 0.4], aim: [0.05, 0.08, 1], pull: 1, draw: 0.1, arrow: 1, twist: -26, hipYaw: -16, headYaw: 34 }, e: E.inOut },
  { t: 0.42, p: { ...DRAWN }, e: E.out },
  { t: 0.48, p: { ...DRAWN, draw: 1.04 }, e: E.inOut },
  // loose: the string hand flicks back past the ear
  { t: 0.5, p: { ...DRAWN, pull: 0, arrow: 0, draw: 0, handR: [-0.14, 1.08, -0.1] }, e: E.lin },
  { t: 0.62, p: { ...DRAWN, pull: 0, arrow: 0, draw: 0, handR: [-0.22, 1.02, -0.2], handL: [0.05, 1.02, 0.46], aim: [0, 0.12, 1] }, e: E.out3 },
  { t: 1, p: {}, e: E.inOut },
], GUARD);

const UP: Pose = { ...DRAWN, handL: [0.04, 1.2, 0.36], aim: [0, 0.75, 0.66], lean: -10, headPitch: -20 };
const castT = track([
  { t: 0, p: {} },
  { t: 0.2, p: { handR: [-0.12, 0.92, -0.1], handL: [0.12, 0.84, 0.3], aim: [0.1, 0.4, 1], arrow: 1, twist: -16, hipYaw: -10, headYaw: 20, glow: 0.4 }, e: E.out },
  { t: 0.42, p: { ...UP, glow: 0.8 }, e: E.out },
  { t: 0.48, p: { ...UP, draw: 1.05, glow: 1 }, e: E.inOut },
  { t: 0.5, p: { ...UP, pull: 0, arrow: 0, draw: 0, handR: [-0.14, 1.12, -0.14], glow: 1 }, e: E.lin },
  { t: 0.66, p: { ...UP, pull: 0, arrow: 0, draw: 0, handR: [-0.24, 1.0, -0.2], glow: 0.5 }, e: E.out3 },
  { t: 1, p: { glow: 0 }, e: E.inOut },
], GUARD);

const BIG: Pose = { ...DRAWN, handL: [0.04, 1.02, 0.5], lean: -6, pelvis: [0, 0.55, -0.04], footR: [-0.14, ANKLE, -0.14], footL: [0.14, ANKLE, 0.18] };
const specT = track([
  { t: 0, p: {} },
  { t: 0.18, p: { handR: [-0.12, 0.9, -0.12], handL: [0.12, 0.8, 0.3], aim: [0.1, 0.2, 1], arrow: 1, twist: -16, hipYaw: -10, headYaw: 20, glow: 0.4 }, e: E.out },
  { t: 0.45, p: { ...BIG, glow: 0.9 }, e: E.out },
  { t: 0.58, p: { ...BIG, draw: 1.1, glow: 1, handL: [0.04, 1.03, 0.52] }, e: E.inOut },
  { t: 0.6, p: { ...BIG, pull: 0, arrow: 0, draw: 0, handR: [-0.16, 1.06, -0.14], glow: 1 }, e: E.lin },
  // the recoil throws her back a step
  { t: 0.72, p: { ...BIG, pull: 0, arrow: 0, draw: 0, pelvis: [0, 0.55, -0.12], lean: -12, handR: [-0.26, 0.98, -0.24], handL: [0.06, 1.06, 0.4], aim: [0, 0.3, 1], glow: 0.5 }, e: E.out3 },
  { t: 1, p: { glow: 0 }, e: E.inOut },
], GUARD);

const hitT = track(hitKeys(GUARD), GUARD);
const deathT = track(deathKeys(B, GUARD, { end: { aim: [0.6, -0.2, 0.7] } }), GUARD);

function victory(t: number): Pose {
  return offset(GUARD, {
    pelvis: [0, 0.01 * Math.cos(t * 4 * Math.PI), 0],
    lean: -6,
    headPitch: -10,
    headYaw: 8 * S(t),
    // bow raised high in salute
    handL: [-0.08, 0.66 + 0.02 * S(t * 2), 0.02],
    aim: [0.2, 1, 0.2],
    handR: [0.06, 0.12, 0.08],
    glow: 0.4 + 0.3 * S(t),
  });
}

const RAW: Record<string, AnimSpec> = {
  idle: { frames: 12, loop: true, pose: idle, dur: 1.7 },
  run: { frames: 12, loop: true, pose: run, travel: 2.1, dur: 0.5 },
  attack: { frames: 14, loop: false, pose: atk, dur: 0.8 },
  cast: { frames: 16, loop: false, pose: castT, dur: 1.0 },
  special: { frames: 22, loop: false, pose: specT, dur: 1.3 },
  hit: { frames: 6, loop: false, pose: hitT, dur: 0.22 },
  death: { frames: 18, loop: false, pose: deathT, dur: 0.9 },
  victory: { frames: 16, loop: true, pose: victory, dur: 1.8 },
};
export const ANIMS = withSecondary(B, RAW);
export const CELL = { w: 200, h: 200, ax: 100, ay: 142 };
export const PPU = 50;

const art: HeroArt = { INK, PPU, CELL, STRIDE, ANIMS, draw };
export default art;
export const BODY = B;
