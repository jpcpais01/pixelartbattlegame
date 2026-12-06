/**
 * Sol Pyrewright, hand-drawn. A flamboyant pyromancer gunslinger-mage: hair of
 * living flame, a charcoal-red long coat with ember-gold trim and flared tails,
 * brass bracers, and an ornate brass flame-lance crowned with an ember crystal.
 */
import { Canvas, mat, hex, add, sub, mul, norm, cross, type V3 } from './core';
import { track, offset, E, type Pose, type Key } from './anim';
import { HUMAN, basePose, solve as solveH, n1, legs, arm, head, hpt, cpt, ppt, cape, flow, strand, facing, idleAnim, runAnim, hitKeys, deathKeys, withSecondary, twoHand, type Body, type AnimSpec, type HeroArt } from './humanoid';

export const INK = hex('#140a0a');
export const M = {
  coat: mat(['#1e0c0c', '#3a1414', '#5c1e1a', '#842c22', '#b44a30'], 'cloth'),
  coatIn: mat(['#100808', '#201010', '#341a16', '#4a2620', '#64362a'], 'cloth'),
  shirt: mat(['#1a1418', '#2e2428', '#4a3a3a', '#665252', '#8a7270'], 'cloth'),
  trim: mat(['#7a3a08', '#c4700e', '#ffb02a', '#ffd86a', '#fff4c0'], 'metal', { emis: 0.35 }),
  brass: mat(['#4a2a0c', '#8a5a1c', '#c8923a', '#ecc070', '#fff0c0'], 'metal'),
  leather: mat(['#1e120c', '#3a2418', '#583a26', '#7a5636', '#9c764e'], 'soft'),
  skin: mat(['#5e3428', '#a8684e', '#e8b090', '#f8d4b8', '#fff0e0'], 'soft', { ink: hex('#2a1410') }),
  fire: mat(['#a01a08', '#ff3a1a', '#ff7a1a', '#ffb02a', '#ffe070'], 'flat', { tone: 2, emis: 1 }),
  fireHot: mat(['#ff7a1a', '#ffb02a', '#ffe070', '#fff8d0', '#ffffff'], 'flat', { tone: 2, emis: 1 }),
  ember: mat(['#c22a0a', '#ff6a1a', '#ffaa3a', '#ffe08a', '#ffffff'], 'metal', { emis: 0.9 }),
  eye: mat(['#3a0e06', '#5a1a0a', '#8a2a10', '#ffd86a', '#ffffff'], 'flat', { tone: 0 }),
};

const B: Body = { ...HUMAN, shoulder: 0.19, hip: 0.09, thigh: 0.27, shin: 0.28, torso: 0.3, stance: 0.1 };
const ANKLE = B.ankle;
const PEL = 0.6;

export const BASE: Pose = basePose(B, {
  pelvis: [0, PEL, 0],
  lean: 2,
  headPitch: -5,
  // lance slung over the right shoulder, left fist on the hip
  handR: [-0.2, 0.92, 0.1],
  handL: [0.25, 0.62, -0.02],
  footR: [-0.11, ANKLE, 0.08],
  footL: [0.11, ANKLE, -0.06],
  wpn: [-0.08, 0.7, -0.7],
  grip: 0, gripAt: 0.36,
  cape: 0.2, hair: 0.2,
});

function solve(p: Pose) {
  const r = solveH(B, twoHand(p, 0.36));
  return { ...r, tip: add(r.haR, mul(r.wpn, 0.92)) };
}

export function draw(cv: Canvas, p: Pose, o: { t?: number } = {}): Record<string, V3> {
  const r = solve(p);
  const glow = n1(p, 'glow');
  const t = o.t ?? 0;
  // ---- flared coat tails
  cape(cv, r, p, M.coat, M.coatIn, { len: 0.5, w0: 0.14, w1: 0.2, top: -0.2 });
  // ---- legs: dark trousers, tall boots with brass buckles
  legs(cv, r, p, { thigh: M.shirt, shin: M.leather, boot: M.leather, cuff: M.brass, rT: 0.075, rS: 0.068, rB: [0.06, 0.052, 0.11] });
  // ---- coat body
  cv.ellipsoid('pelvis', M.coat, add(r.pelvis, [0, -0.01, 0]), [0.14, 0.11, 0.12], r.Rp);
  for (const sx of [-1, 1]) cv.poly('skirt' + sx, M.coat, [ppt(r, p, sx * 0.03, 0.06, 0.13), ppt(r, p, sx * 0.15, 0.06, 0.06), ppt(r, p, sx * 0.17, -0.26, 0.04), ppt(r, p, sx * 0.07, -0.28, 0.12)], { back: M.coatIn, bias: 0.008 });
  cv.ellipsoid('belt', M.leather, ppt(r, p, 0, 0.08, 0), [0.145, 0.03, 0.125], r.Rp, { bias: 0.012 });
  cv.ellipsoid('buckle', M.brass, ppt(r, p, 0, 0.08, 0.125), [0.03, 0.025, 0.018], r.Rp, { bias: 0.03, decal: true });
  cv.ellipsoid('waist', M.coat, cpt(r, 0, -0.14, 0), [0.14, 0.12, 0.11], r.Rc);
  cv.ellipsoid('chest', M.coat, r.chest, [0.175, 0.16, 0.13], r.Rc);
  if (facing(cv, r.fwd) > 0) {
    cv.poly('shirt', M.shirt, [cpt(r, -0.05, 0.13, 0.115), cpt(r, 0.05, 0.13, 0.115), cpt(r, 0.02, -0.12, 0.12), cpt(r, -0.02, -0.12, 0.12)], { bias: 0.01 });
    for (const sx of [-1, 1]) cv.capsule('lapel' + sx, M.trim, cpt(r, sx * 0.06, 0.13, 0.12), cpt(r, sx * 0.03, -0.12, 0.125), 0.014, 0.014, { decal: true, bias: 0.03 });
  }
  cv.ellipsoid('collar', M.coat, cpt(r, 0, 0.14, -0.05), [0.16, 0.08, 0.1], r.Rc, { bias: 0.004 });
  cv.capsule('collarTrim', M.trim, cpt(r, -0.15, 0.18, -0.06), cpt(r, 0.15, 0.18, -0.06), 0.014, 0.014, { bias: 0.006 });
  for (const sx of [-1, 1]) cv.ellipsoid('epaulet' + sx, M.trim, cpt(r, sx * 0.19, 0.12, -0.01), [0.075, 0.04, 0.075], r.Rc, { bias: 0.03 });
  // ---- head + hair of living flame
  head(cv, r, { skin: M.skin, eye: M.eye, r: [0.142, 0.15, 0.14], eyeY: 0.01, eyeX: 0.055, eyeTone: 0 });
  cv.ellipsoid('hairBase', M.fire, hpt(r, 0, 0.07, -0.04), [0.152, 0.115, 0.145], r.Rh, { clipBelow: 0.0, noLine: true });
  const tongues: [number, number, number][] = [[0, 0.1, 0.3], [-0.09, 0.07, 0.22], [0.09, 0.07, 0.24], [-0.04, 0.04, 0.26], [0.05, 0.02, 0.2], [0, -0.04, 0.22]];
  tongues.forEach(([x, z, l], i) => {
    const root = hpt(r, x, 0.1, z - 0.06);
    const lf = l * (1 + 0.18 * Math.sin((t * 3 + i * 0.37) * Math.PI * 2) + 0.4 * glow);
    const pts = flow(r, p, root, { len: lf, n: 4, dir: add(add([0, 1, 0], mul(r.fwd, -0.4)), mul(r.right, -x * 2)), grav: -0.8, back: 0.8, side: 0.4, wave: 0.5, t: t * 2, phase: i * 0.29, stiff: 0.5 });
    strand(cv, 'flame' + i, M.fire, pts, 0.055, 0.008, { bias: -0.005, decal: false });
    strand(cv, 'flameIn' + i, M.fireHot, pts.slice(0, 3), 0.028, 0.008, { bias: 0.0, decal: true });
  });
  // ---- arms with brass bracers
  for (const s of ['R', 'L'] as const) {
    arm(cv, r, s, { upper: M.coat, fore: M.brass, hand: M.leather, rU: 0.058, rF: 0.06, rH: 0.05 });
    const el = s === 'R' ? r.elR : r.elL;
    cv.ellipsoid('cuff' + s, M.coat, el, [0.07, 0.07, 0.07], r.Rc, { bias: 0.01 });
  }
  // ---- the flame-lance: brass barrel, wooden stock, ornate head with an ember crystal
  const w = r.wpn, ha = r.haR;
  const side = norm(cross(w, Math.abs(w[1]) > 0.9 ? r.fwd : [0, 1, 0]));
  cv.capsule('stock', M.leather, add(ha, mul(w, -0.24)), add(ha, mul(w, 0.04)), 0.04, 0.03, { bias: 0.02 });
  cv.capsule('barrel', M.brass, add(ha, mul(w, 0.02)), add(ha, mul(w, 0.76)), 0.034, 0.028, { bias: 0.022 });
  for (const k of [0.2, 0.5]) cv.capsule('band' + k, M.trim, add(ha, mul(w, k)), add(ha, mul(w, k + 0.03)), 0.034, 0.034, { bias: 0.024 });
  const hd = add(ha, mul(w, 0.8));
  for (const sx of [-1, 1]) cv.capsule('prong' + sx, M.brass, hd, add(add(hd, mul(w, 0.12)), mul(side, sx * 0.07)), 0.022, 0.01, { bias: 0.024 });
  cv.ellipsoid('crystal', glow > 0.4 ? M.fireHot : M.ember, add(hd, mul(w, 0.1)), [0.05 + 0.02 * glow, 0.05 + 0.02 * glow, 0.05 + 0.02 * glow], undefined, { bias: 0.03, noLine: true });
  void sub;
  return { handR: r.haR, handL: r.haL, head: r.head, chest: r.chest, tip: r.tip };
}

// ------------------------------------------------------------------ animation
const S = (t: number) => Math.sin(t * Math.PI * 2);
const GUARD = BASE;
export const STRIDE = 0.58;

const idle = idleAnim(GUARD, { sway: 1.2, extra: (t) => ({ wpn: [0, 0.03 * S(t + 0.25), 0], hipYaw: 3 * S(t) }) });
const run = runAnim(B, GUARD, { stride: STRIDE, lift: 0.11, lean: 10, bob: 0.024, swing: 0.1, hands: () => ({ handR: [0, -0.06, 0], handL: [-0.02, -0.02, 0.02] }) });

const AIM: Pose = { handR: [-0.12, 0.98, 0.1], wpn: [0.06, 0.02, 1], grip: 1, twist: -14, hipYaw: -8, headYaw: 10, lean: 4, footL: [0.12, ANKLE, 0.1], footR: [-0.12, ANKLE, -0.06] };
const atk = track([
  { t: 0, p: {} },
  { t: 0.3, p: { ...AIM }, e: E.out },
  { t: 0.48, p: { ...AIM, glow: 0.8 }, e: E.inOut },
  { t: 0.5, p: { ...AIM, glow: 1 }, e: E.lin },
  // kick
  { t: 0.58, p: { ...AIM, handR: [-0.12, 1.02, -0.02], wpn: [0.06, 0.3, 1], lean: -4, glow: 0.4 }, e: E.out3 },
  { t: 0.8, p: { grip: 0.2 }, e: E.inOut },
  { t: 1, p: {}, e: E.inOut },
], GUARD);

const castT = track([
  { t: 0, p: {} },
  // lance raised high, crystal blazing: five shots pump out
  { t: 0.25, p: { handR: [-0.1, 1.28, 0.1], wpn: [0.05, 0.55, 0.84], grip: 1, lean: -6, headPitch: -10, glow: 0.8, footL: [0.12, ANKLE, 0.1] }, e: E.out },
  ...[0.36, 0.46, 0.56, 0.66, 0.76].flatMap((k, i): Key[] => [
    { t: k, p: { handR: [-0.1 + (i % 2 ? 0.05 : -0.05), 1.3, 0.12] as V3, wpn: [0.05 + (i % 2 ? 0.25 : -0.25), 0.5, 0.84] as V3, grip: 1, lean: -6, headPitch: -10, glow: 1, footL: [0.12, ANKLE, 0.1] as V3 }, e: E.out3 },
    { t: k + 0.05, p: { handR: [-0.1 + (i % 2 ? 0.05 : -0.05), 1.32, 0.06] as V3, wpn: [0.05 + (i % 2 ? 0.25 : -0.25), 0.7, 0.7] as V3, grip: 1, lean: -8, headPitch: -10, glow: 0.6, footL: [0.12, ANKLE, 0.1] as V3 }, e: E.out },
  ]),
  { t: 1, p: { glow: 0 }, e: E.inOut },
], GUARD);

const specT = track([
  { t: 0, p: {} },
  // call the meteor: lance to the sky
  { t: 0.32, p: { handR: [-0.06, 1.5, 0.02], wpn: [0, 1, 0.05], grip: 0, handL: [0.3, 1.0, 0.1], lean: -14, headPitch: -26, glow: 1, footR: [-0.14, ANKLE, 0], footL: [0.14, ANKLE, 0.06] }, e: E.out },
  { t: 0.52, p: { handR: [-0.06, 1.54, 0.0], wpn: [0, 1, 0.0], grip: 0, handL: [0.32, 1.06, 0.08], lean: -16, headPitch: -28, glow: 1, footR: [-0.14, ANKLE, 0], footL: [0.14, ANKLE, 0.06] }, e: E.inOut },
  // and bring it down on them
  { t: 0.6, p: { handR: [-0.08, 1.06, 0.42], wpn: [0, -0.2, 1], grip: 0, handL: [0.28, 0.7, -0.1], lean: 16, headPitch: 4, pelvis: [0, PEL - 0.05, 0.08], glow: 1, footL: [0.12, ANKLE, 0.22], footR: [-0.12, ANKLE, -0.06] }, e: E.back },
  { t: 0.86, p: { handR: [-0.08, 1.02, 0.4], wpn: [0, -0.25, 1], grip: 0, handL: [0.28, 0.68, -0.1], lean: 12, pelvis: [0, PEL - 0.04, 0.08], glow: 0.6, footL: [0.12, ANKLE, 0.22], footR: [-0.12, ANKLE, -0.06] }, e: E.out },
  { t: 1, p: { glow: 0 }, e: E.inOut },
], GUARD);

const hitT = track(hitKeys(GUARD), GUARD);
const deathT = track(deathKeys(B, GUARD, { end: { wpn: [-0.7, -0.1, 0.7] } }), GUARD);

function victory(t: number): Pose {
  // twirl the lance, then plant it with a flourish
  return offset(GUARD, {
    pelvis: [0, 0.01 * Math.cos(t * 4 * Math.PI), 0],
    lean: -8,
    headPitch: -10,
    handR: [0.08, 0.1, 0.12],
    wpn: [Math.sin(t * Math.PI * 2) * 0.9, -0.2, -0.3 + Math.cos(t * Math.PI * 2) * 1.2],
    handL: [-0.05, 0.36, 0.2],
    glow: 0.5 + 0.4 * S(t * 2),
    hair: 0.5,
  });
}

const RAW: Record<string, AnimSpec> = {
  idle: { frames: 12, loop: true, pose: idle, dur: 1.6 },
  run: { frames: 12, loop: true, pose: run, travel: 2.2, dur: 0.48 },
  attack: { frames: 14, loop: false, pose: atk, dur: 0.8 },
  cast: { frames: 16, loop: false, pose: castT, dur: 1.0 },
  special: { frames: 22, loop: false, pose: specT, dur: 1.8 },
  hit: { frames: 6, loop: false, pose: hitT, dur: 0.22 },
  death: { frames: 18, loop: false, pose: deathT, dur: 0.9 },
  victory: { frames: 16, loop: true, pose: victory, dur: 1.6 },
};
export const ANIMS = withSecondary(B, RAW);
export const CELL = { w: 218, h: 224, ax: 109, ay: 158 };
export const PPU = 50;

const art: HeroArt = { INK, PPU, CELL, STRIDE, ANIMS, draw };
export default art;
