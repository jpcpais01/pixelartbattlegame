/**
 * Seren Voidblade, hand-drawn. Tall spellblade knight in dark-violet armour
 * inlaid with black-glass plates, a horned crown-helm with a burning violet
 * visor slit, a long tattered cape fading from black to deep purple, crystal
 * shards orbiting his shoulders and a long crystal greatsword with a void core.
 */
import { Canvas, mat, hex, add, sub, mul, norm, cross, type V3 } from './core';
import { track, offset, E, type Pose } from './anim';
import { HUMAN, basePose, solve as solveH, n1, legs, arm, hpt, cpt, ppt, cape, strand, smear, facing, idleAnim, runAnim, hitKeys, deathKeys, withSecondary, twoHand, trailOf, type Body, type AnimSpec, type HeroArt } from './humanoid';

export const INK = hex('#0a0614');
export const M = {
  armor: mat(['#1e1238', '#3a2668', '#5e42a4', '#8e70d4', '#d0bcf6'], 'metal'),
  glass: mat(['#05040a', '#0c0a18', '#1a1430', '#2c2450', '#5a4a8a'], 'metal'),
  trim: mat(['#3a1a6a', '#6a34b0', '#b46bff', '#dcb0ff', '#ffffff'], 'metal', { emis: 0.3 }),
  cape: mat(['#05040a', '#0e0a1a', '#1a1230', '#2a1e48', '#3e2e66'], 'cloth'),
  capeIn: mat(['#1a0a34', '#2e1258', '#4b1aa0', '#7a3ad0', '#b07af0'], 'cloth'),
  mail: mat(['#14101e', '#262036', '#3a3252', '#544a72', '#766c96'], 'soft'),
  crystal: mat(['#4a2490', '#7a48d0', '#b48af6', '#e4d4ff', '#ffffff'], 'metal', { emis: 0.5 }),
  void: mat(['#b46bff', '#dcb0ff', '#f4e8ff', '#ffffff', '#ffffff'], 'flat', { tone: 1, emis: 1 }),
  visor: mat(['#b46bff', '#dcb0ff', '#f4e8ff', '#ffffff', '#ffffff'], 'flat', { tone: 0, emis: 1 }),
  horn: mat(['#05040a', '#141028', '#2a2244', '#463a6a', '#6e5e9a'], 'metal'),
  smear: mat(['#4b1aa0', '#b46bff', '#dcb0ff', '#ffffff', '#ffffff'], 'flat', { tone: 2, emis: 0.9 }),
};

const B: Body = { ...HUMAN, thigh: 0.3, shin: 0.3, torso: 0.32, shoulder: 0.22, hip: 0.1, upper: 0.21, fore: 0.2, neck: 0.17, stance: 0.12 };
const ANKLE = B.ankle;
const PEL = 0.66;

export const BASE: Pose = basePose(B, {
  pelvis: [0, PEL, 0],
  lean: 5,
  handR: [-0.12, 0.74, 0.24],
  handL: [0, 0.7, 0.2],
  footR: [-0.13, ANKLE, 0.1],
  footL: [0.13, ANKLE, -0.08],
  wpn: [-0.28, 0.22, 0.93],
  grip: 1, gripAt: -0.1,
  cape: 0.15, hair: 0.1,
});

function solve(p: Pose) {
  const r = solveH(B, twoHand(p, -0.1, [0, 0, 0]));
  return { ...r, tip: add(r.haR, mul(r.wpn, 1.02)) };
}

export function draw(cv: Canvas, p: Pose, o: { t?: number; trail?: V3[] } = {}): Record<string, V3> {
  const r = solve(p);
  const glow = n1(p, 'glow');
  const t = o.t ?? 0;
  // ---- long tattered cape
  cape(cv, r, p, M.cape, M.capeIn, { len: 0.86, w0: 0.18, w1: 0.28, tattered: true, top: 0.14 });
  // ---- legs: plated
  legs(cv, r, p, { thigh: M.mail, shin: M.armor, boot: M.glass, knee: M.armor, rT: 0.09, rS: 0.082, rB: [0.07, 0.058, 0.12] });
  // ---- hips: tasset plates
  cv.ellipsoid('pelvis', M.mail, add(r.pelvis, [0, -0.01, 0]), [0.16, 0.11, 0.13], r.Rp);
  for (const sx of [-1, 1]) cv.poly('tasset' + sx, M.armor, [ppt(r, p, sx * 0.03, 0.06, 0.14), ppt(r, p, sx * 0.17, 0.06, 0.06), ppt(r, p, sx * 0.18, -0.2, 0.05), ppt(r, p, sx * 0.06, -0.24, 0.13)], { back: M.glass, bias: 0.01 });
  cv.ellipsoid('belt', M.glass, ppt(r, p, 0, 0.08, 0), [0.165, 0.032, 0.135], r.Rp, { bias: 0.012 });
  // ---- torso: violet plate with a black-glass breastplate and a glowing seam
  cv.ellipsoid('waist', M.mail, cpt(r, 0, -0.16, 0), [0.15, 0.12, 0.115], r.Rc);
  cv.ellipsoid('chest', M.armor, r.chest, [0.2, 0.18, 0.14], r.Rc);
  cv.poly('breast', M.glass, [cpt(r, -0.1, 0.1, 0.13), cpt(r, 0.1, 0.1, 0.13), cpt(r, 0.12, -0.04, 0.12), cpt(r, 0, -0.16, 0.115), cpt(r, -0.12, -0.04, 0.12)], { bias: 0.012 });
  if (facing(cv, r.fwd) > 0) cv.capsule('seam', M.void, cpt(r, 0, 0.08, 0.145), cpt(r, 0, -0.12, 0.13), 0.012, 0.012, { decal: true, bias: 0.03, emis: 0.6 + 0.4 * glow });
  // ---- pauldrons
  for (const sx of [-1, 1]) {
    const c = cpt(r, sx * 0.23, 0.13, -0.01);
    cv.ellipsoid('pauldron' + sx, M.armor, c, [0.12, 0.09, 0.12], r.Rc, { bias: 0.035 });
    cv.ellipsoid('pGlass' + sx, M.glass, add(c, [0, 0.04, 0]), [0.07, 0.05, 0.07], r.Rc, { bias: 0.04 });
    strand(cv, 'pSpike' + sx, M.horn, [add(c, mul(r.up, 0.05)), add(c, add(mul(r.up, 0.18), mul(r.right, -sx * 0.08)))], 0.035, 0.01, { bias: 0.035 });
  }
  // ---- helm: horned crown, burning visor slit
  cv.ellipsoid('helm', M.armor, r.head, [0.165, 0.175, 0.17], r.Rh);
  cv.ellipsoid('crown', M.glass, hpt(r, 0, 0.08, -0.01), [0.17, 0.05, 0.17], r.Rh, { bias: 0.008 });
  for (const [x, h] of [[-0.12, 0.12], [-0.05, 0.08], [0.05, 0.08], [0.12, 0.12]]) cv.capsule('crownSpike' + x, M.horn, hpt(r, x, 0.1, 0.1), hpt(r, x * 1.2, 0.1 + h, 0.06), 0.022, 0.008, { bias: 0.01 });
  for (const sx of [-1, 1]) strand(cv, 'horn' + sx, M.horn, [hpt(r, sx * 0.15, 0.06, 0), hpt(r, sx * 0.24, 0.12, -0.03), hpt(r, sx * 0.26, 0.26, 0.02), hpt(r, sx * 0.2, 0.36, 0.1)], 0.045, 0.012, { bias: 0.012 });
  if (facing(cv, r.fwd) > -0.3) cv.capsule('visor', M.visor, hpt(r, -0.1, -0.005, 0.15), hpt(r, 0.1, -0.005, 0.15), 0.02, 0.02, { decal: true, bias: 0.03, emis: 1 });
  // ---- arms
  for (const s of ['R', 'L'] as const) arm(cv, r, s, { upper: M.mail, fore: M.armor, hand: M.glass, rU: 0.062, rF: 0.07, rH: 0.055 });
  // ---- orbiting shards
  for (let i = 0; i < 3; i++) {
    const a = (t + i / 3) * Math.PI * 2;
    const c = add(cpt(r, 0, 0.2, 0), add(mul(r.right, Math.cos(a) * 0.36), add(mul(r.fwd, Math.sin(a) * 0.28), [0, 0.05 * Math.sin(a * 2), 0])));
    cv.poly('shard' + i, glow > 0.5 ? M.void : M.crystal, [add(c, [0, 0.1, 0]), add(c, mul(r.right, 0.04)), add(c, [0, -0.07, 0]), add(c, mul(r.right, -0.04))], { bias: 0.02 });
  }
  // ---- crystal greatsword
  const w = r.wpn, ha = r.haR;
  const side = norm(cross(w, Math.abs(w[1]) > 0.9 ? r.fwd : [0, 1, 0]));
  cv.capsule('grip', M.glass, add(ha, mul(w, -0.2)), add(ha, mul(w, 0.05)), 0.024, 0.024, { bias: 0.005 });
  cv.ellipsoid('pommel', M.crystal, add(ha, mul(w, -0.22)), [0.035, 0.035, 0.035], undefined, { bias: 0.01 });
  const g = add(ha, mul(w, 0.07));
  cv.capsule('guard', M.armor, add(g, mul(side, -0.12)), add(g, mul(side, 0.12)), 0.03, 0.022, { bias: 0.012 });
  cv.capsule('blade', glow > 0.5 ? { ...M.crystal, emis: 0.7 } : M.crystal, add(ha, mul(w, 0.1)), add(ha, mul(w, 1.0)), 0.062, 0.018, { bias: 0.015 });
  cv.capsule('core', M.void, add(ha, mul(w, 0.14)), add(ha, mul(w, 0.7 + 0.2 * glow)), 0.016, 0.01, { decal: true, bias: 0.04, emis: 0.7 + 0.3 * glow });
  if (o.trail && n1(p, 'smear') > 0.05) smear(cv, M.smear, ha, o.trail, n1(p, 'smear'), 0.55);
  void sub;
  return { handR: r.haR, handL: r.haL, head: r.head, chest: r.chest, tip: r.tip };
}

// ------------------------------------------------------------------ animation
const S = (t: number) => Math.sin(t * Math.PI * 2);
const GUARD = BASE;
export const STRIDE = 0.62;

const idle = idleAnim(GUARD, { breath: 0.9, extra: (t) => ({ wpn: [0, 0.04 * S(t + 0.2), 0] }) });
const run = runAnim(B, GUARD, {
  stride: STRIDE, lift: 0.1, lean: 10, bob: 0.022, swing: 0.04,
  // greatsword trailing low behind
  hands: () => ({ handR: [-0.1, -0.08, -0.22], wpn: [-0.3, -0.35, -0.9], grip: -1 }),
  extra: (sw) => ({ handL: [0.02, -0.06, -0.06 - 0.12 * sw] }),
});

const atk = track([
  { t: 0, p: {} },
  { t: 0.3, p: { handR: [-0.28, 1.1, -0.06], wpn: [-0.65, 0.55, -0.52], twist: -32, hipYaw: -12, lean: 0, headYaw: 20, footL: [0.13, ANKLE, 0.04] }, e: E.out },
  { t: 0.42, p: { handR: [-0.16, 1.02, 0.32], wpn: [-0.3, 0.2, 0.93], twist: -4, hipYaw: -2, lean: 12, smear: 1 }, e: E.in },
  { t: 0.5, p: { handR: [0.14, 0.86, 0.42], wpn: [0.88, -0.12, 0.45], twist: 22, hipYaw: 8, lean: 18, pelvis: [0, PEL - 0.05, 0.12], footR: [-0.13, ANKLE, 0.0], footL: [0.13, ANKLE, 0.22], smear: 1, headYaw: -8 }, e: E.lin },
  { t: 0.64, p: { handR: [0.26, 0.76, 0.2], wpn: [0.85, -0.3, -0.42], twist: 30, hipYaw: 10, lean: 18, pelvis: [0, PEL - 0.05, 0.12], footR: [-0.13, ANKLE, 0.0], footL: [0.13, ANKLE, 0.22], smear: 0.3, headYaw: -12 }, e: E.out },
  { t: 1, p: {}, e: E.inOut },
], GUARD);

const castT = track([
  { t: 0, p: {} },
  // draw back, coil low
  { t: 0.3, p: { handR: [-0.2, 0.92, -0.14], wpn: [0, 0.05, 1], twist: -30, hipYaw: -16, lean: 14, pelvis: [0, PEL - 0.1, -0.06], footR: [-0.14, ANKLE, -0.18], footL: [0.13, ANKLE, 0.14], glow: 1 }, e: E.out },
  // the rift lunge: a long thrust
  { t: 0.5, p: { handR: [-0.06, 0.88, 0.62], wpn: [0, -0.02, 1], twist: 8, hipYaw: 0, lean: 24, pelvis: [0, PEL - 0.14, 0.3], footR: [-0.13, ANKLE, -0.12], toeR: 30, footL: [0.13, ANKLE, 0.48], glow: 1, smear: 0.8 }, e: E.back },
  { t: 0.75, p: { handR: [-0.08, 0.86, 0.56], wpn: [0, -0.05, 1], lean: 20, pelvis: [0, PEL - 0.12, 0.26], footR: [-0.13, ANKLE, -0.1], toeR: 20, footL: [0.13, ANKLE, 0.44], glow: 0.6, smear: 0 }, e: E.out },
  { t: 1, p: { glow: 0 }, e: E.inOut },
], GUARD);

const specT = track([
  { t: 0, p: {} },
  { t: 0.36, p: { handR: [-0.04, 1.48, 0.16], wpn: [0, -1, 0.08], lean: -8, headPitch: -12, glow: 0.8, footR: [-0.15, ANKLE, 0.02], footL: [0.15, ANKLE, 0.02] }, e: E.out },
  { t: 0.5, p: { handR: [-0.04, 1.52, 0.14], wpn: [0, -1, 0.06], lean: -10, headPitch: -14, glow: 1, footR: [-0.15, ANKLE, 0.02], footL: [0.15, ANKLE, 0.02] }, e: E.inOut },
  // plunge it into the earth, dropping to a knee
  { t: 0.6, p: { handR: [-0.04, 0.56, 0.34], wpn: [0, -1, 0.1], lean: 24, headPitch: 6, pelvis: [0, PEL - 0.26, 0.02], footR: [-0.13, ANKLE + 0.02, -0.38], toeR: 55, footL: [0.13, ANKLE, 0.26], glow: 1, smear: 1 }, e: E.in3 },
  { t: 0.86, p: { handR: [-0.04, 0.58, 0.32], wpn: [0, -1, 0.1], lean: 20, headPitch: 2, pelvis: [0, PEL - 0.25, 0.02], footR: [-0.13, ANKLE + 0.02, -0.38], toeR: 55, footL: [0.13, ANKLE, 0.26], glow: 0.7, smear: 0 }, e: E.out },
  { t: 1, p: { glow: 0 }, e: E.inOut },
], GUARD);

const hitT = track(hitKeys(GUARD), GUARD);
const deathT = track(deathKeys(B, GUARD, { mid: { wpn: [-0.2, -0.9, 0.3] }, end: { grip: 0, wpn: [-0.5, -0.1, 0.85] } }), GUARD);

function victory(t: number): Pose {
  // sword planted point-down, both hands resting on the pommel
  return offset(GUARD, {
    pelvis: [0, 0.008 * Math.cos(t * 4 * Math.PI), 0],
    lean: -4,
    headPitch: -6 + 2 * S(t),
    handR: [0.1, 0.12, 0.12],
    wpn: [0.28, -1.22, -0.86],
    glow: 0.4 + 0.3 * S(t),
    capeSide: 0.3 * S(t),
  });
}

const RAW: Record<string, AnimSpec> = {
  idle: { frames: 12, loop: true, pose: idle, dur: 1.8 },
  run: { frames: 12, loop: true, pose: run, travel: 2.3, dur: 0.5 },
  attack: { frames: 14, loop: false, pose: atk, dur: 0.85 },
  cast: { frames: 16, loop: false, pose: castT, dur: 0.9 },
  special: { frames: 22, loop: false, pose: specT, dur: 1.6 },
  hit: { frames: 6, loop: false, pose: hitT, dur: 0.22 },
  death: { frames: 18, loop: false, pose: deathT, dur: 0.9 },
  victory: { frames: 16, loop: true, pose: victory, dur: 2.0 },
};
export const ANIMS = withSecondary(B, RAW);
export const trail = (spec: AnimSpec, t: number) => trailOf(spec, t, (p) => solve(p).tip, 4, 0.06);
export const CELL = { w: 236, h: 236, ax: 118, ay: 167 };
export const PPU = 50;

const art: HeroArt = { INK, PPU, CELL, STRIDE, ANIMS, draw, trail };
export default art;
