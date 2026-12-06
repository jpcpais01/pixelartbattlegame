/**
 * Ren, the Pale Ronin, hand-drawn. A wandering spirit swordsman: a wide straw
 * kasa hat shading a pale face with glowing eyes, a tattered grey-blue haori
 * over a white kimono, a prayer-bead rope, a hakama that frays into drifting
 * ghost-mist at the hem, a paper lantern hanging at the hip, and a long katana
 * whose spectral blade glows the colour of moonlight.
 */
import { Canvas, mat, hex, add, sub, mul, norm, cross, type V3 } from './core';
import { track, offset, E, type Pose } from './anim';
import { HUMAN, basePose, solve as solveH, n1, legs, arm, hpt, cpt, ppt, flow, strand, bell, smear, facing, idleAnim, runAnim, hitKeys, deathKeys, withSecondary, trailOf, twoHand, type Body, type AnimSpec, type HeroArt } from './humanoid';

export const INK = hex('#080c14');
export const M = {
  haori: mat(['#141c2a', '#243246', '#3a4c66', '#566c8a', '#7e94b2'], 'cloth'),
  haoriIn: mat(['#0c1018', '#161e2c', '#222e40', '#324058', '#465672'], 'cloth'),
  kimono: mat(['#5a6470', '#9aa4b0', '#cad4de', '#e8f0f6', '#ffffff'], 'cloth'),
  hakama: mat(['#10141e', '#1c2232', '#2a3248', '#3c4660', '#56607c'], 'cloth'),
  mist: mat(['#3a6a8a', '#6aa8c8', '#a8e0f0', '#e0faff', '#ffffff'], 'cloth', { emis: 0.5 }),
  skin: mat(['#4a5a6a', '#7e909e', '#b4c4ce', '#d8e4ea', '#f4faff'], 'soft', { ink: hex('#1a2430') }),
  straw: mat(['#3a2a10', '#665020', '#968034', '#c4ac5a', '#e6d48a'], 'cloth'),
  rope: mat(['#3a0a0a', '#6a1414', '#9a2424', '#c84040', '#ec7070'], 'cloth'),
  bead: mat(['#1a1008', '#3a2414', '#5e3c22', '#845a36', '#aa7e52'], 'soft'),
  paper: mat(['#7a5a2a', '#c49a4a', '#f0d080', '#fff0b8', '#ffffff'], 'cloth', { emis: 0.6 }),
  lacquer: mat(['#06060a', '#121218', '#1e1e28', '#2e2e3c', '#44445a'], 'metal'),
  spirit: mat(['#4a8ab8', '#8ad0f0', '#d0f4ff', '#ffffff', '#ffffff'], 'metal', { emis: 0.85 }),
  eye: mat(['#2a7aa8', '#6ad8ff', '#c8f8ff', '#ffffff', '#ffffff'], 'flat', { tone: 2, emis: 1 }),
  smear: mat(['#3a7ab0', '#8ad0f0', '#d0f4ff', '#ffffff', '#ffffff'], 'flat', { tone: 2, emis: 0.9 }),
};

const B: Body = { ...HUMAN, shoulder: 0.19, hip: 0.09, thigh: 0.29, shin: 0.29, torso: 0.31, stance: 0.13 };
const ANKLE = B.ankle;
const PEL = 0.6;

// relaxed draw stance: right hand on the hilt, blade low and forward
export const BASE: Pose = basePose(B, {
  pelvis: [0, PEL, 0],
  lean: 7,
  headPitch: 4,
  twist: -8, hipYaw: -8, headYaw: 6,
  handR: [-0.16, 0.78, 0.22],
  handL: [0.04, 0.74, 0.22],
  footR: [-0.14, ANKLE, -0.08],
  footL: [0.13, ANKLE, 0.12],
  wpn: [-0.2, -0.45, 0.85],
  grip: 1, gripAt: 0.12,
  cape: 0.25, hair: 0.25,
});

const solve = (p: Pose) => {
  const r = solveH(B, twoHand(p, 0.12));
  return { ...r, tip: add(r.haR, mul(r.wpn, 0.86)) };
};

export function draw(cv: Canvas, p: Pose, o: { t?: number; trail?: V3[] } = {}): Record<string, V3> {
  const r = solve(p);
  const t = o.t ?? 0;
  const glow = n1(p, 'glow');
  const back = mul(r.fwd, -1);
  // ---- tattered haori tails behind
  for (const sx of [-1, 0, 1]) {
    const pts = flow(r, p, cpt(r, sx * 0.1, -0.12, -0.1), { len: 0.42, n: 4, dir: add(back, [sx * 0.15, -1, 0]), back: 1.3, grav: 0.8, side: 0.6, wave: 0.4, t, phase: sx * 0.3, stiff: 0.4 });
    strand(cv, 'haoriT' + sx, M.haori, pts, 0.07, 0.03, { bias: -0.02 - Math.abs(sx) * 0.002 });
  }
  // ---- legs inside a hakama that frays into ghost mist
  legs(cv, r, p, { thigh: M.hakama, shin: M.hakama, boot: M.mist, rT: 0.09, rS: 0.085, rB: [0.05, 0.04, 0.09], hide: 0.5 });
  bell(cv, 'hakama', M.hakama, r, p, { top: r.pelvis[1] + 0.03, bottom: 0.26, r0: 0.13, r1: 0.21, n: 5, depth: 0.9, sway: mul(r.fwd, -0.05 * n1(p, 'cape')), bias: 0.01 });
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + t * 2;
    const root = add(r.pelvis, [Math.cos(a) * 0.17, 0.22 - r.pelvis[1] + 0.02, Math.sin(a) * 0.15]);
    root[1] = 0.24;
    const mp = flow(r, p, root, { len: 0.18, n: 3, dir: add(back, [Math.cos(a) * 0.5, -0.6, Math.sin(a) * 0.5]), back: 1, grav: 0.3, side: 0.6, wave: 0.8, t: t * 2, phase: i * 0.4, stiff: 0.3 });
    strand(cv, 'mist' + i, M.mist, mp, 0.05, 0.012, { bias: 0.012 });
  }
  // ---- torso: white kimono, haori, prayer beads
  cv.ellipsoid('waist', M.kimono, cpt(r, 0, -0.15, 0), [0.135, 0.11, 0.115], r.Rc);
  cv.ellipsoid('chest', M.haori, r.chest, [0.17, 0.155, 0.13], r.Rc);
  if (facing(cv, r.fwd) > -0.15) {
    cv.poly('kimonoV', M.kimono, [cpt(r, -0.07, 0.15, 0.1), cpt(r, 0.07, 0.15, 0.1), cpt(r, 0.0, -0.08, 0.13)], { bias: 0.008 });
    for (let i = 0; i < 7; i++) {
      const a = -1.1 + i * 0.36;
      cv.ellipsoid('bead' + i, i === 3 ? M.rope : M.bead, cpt(r, Math.sin(a) * 0.12, 0.1 - Math.cos(a) * 0.12 + 0.12, 0.12), [0.02, 0.02, 0.02], r.Rc, { bias: 0.03 });
    }
  }
  cv.ellipsoid('obi', M.rope, ppt(r, p, 0, 0.12, 0), [0.14, 0.035, 0.12], r.Rp, { bias: 0.014 });
  // paper lantern at the left hip
  const lan = add(ppt(r, p, 0.17, -0.04, 0.02), [0, -0.06, 0]);
  cv.capsule('lanCord', M.rope, ppt(r, p, 0.15, 0.08, 0.02), lan, 0.008, 0.008, { bias: 0.01 });
  cv.ellipsoid('lantern', M.paper, add(lan, [0, -0.06, 0]), [0.05 + glow * 0.01, 0.065, 0.05], r.Rp, { bias: 0.012 });
  // ---- head: pale face, glowing eyes, topknot under a wide kasa
  cv.ellipsoid('head', M.skin, r.head, [0.125, 0.14, 0.13], r.Rh);
  const hf = r.Rh[2];
  if (facing(cv, hf) > -0.1) for (const sx of [-1, 1]) cv.decal('eye' + sx, M.eye, hpt(r, sx * 0.05, 0.0, 0.125), ['XX'], { X: 2 }, { depthBias: 0.08, noLine: true });
  cv.ellipsoid('hairBack', M.hakama, hpt(r, 0, 0.02, -0.05), [0.13, 0.12, 0.12], r.Rh, { bias: -0.002 });
  const lk = flow(r, p, hpt(r, 0, 0.0, -0.12), { len: 0.3, n: 4, dir: add(back, [0, -0.8, 0]), back: 1, grav: 0.8, side: 0.5, wave: 0.3, t, stiff: 0.5 });
  strand(cv, 'tail', M.hakama, lk, 0.035, 0.01, { bias: -0.006 });
  const kc = hpt(r, 0, 0.1, 0.0);
  cv.ellipsoid('kasa', M.straw, kc, [0.3, 0.05, 0.29], r.Rh, { bias: 0.03 });
  cv.ellipsoid('kasaTop', M.straw, hpt(r, 0, 0.15, 0.0), [0.13, 0.05, 0.13], r.Rh, { bias: 0.032 });
  cv.ellipsoid('kasaTip', M.straw, hpt(r, 0, 0.19, 0.0), [0.04, 0.03, 0.04], r.Rh, { bias: 0.034 });
  for (const sx of [-1, 1]) cv.capsule('chin' + sx, M.rope, hpt(r, sx * 0.11, 0.06, 0.02), hpt(r, sx * 0.05, -0.12, 0.06), 0.006, 0.006, { bias: 0.02 });
  // ---- arms: wide haori sleeves
  for (const s of ['R', 'L'] as const) {
    arm(cv, r, s, { upper: M.haori, fore: M.kimono, hand: M.skin, rU: 0.055, rF: 0.045, rH: 0.04, foreEnd: 0.04 });
    const sh = s === 'R' ? r.shR : r.shL, el = s === 'R' ? r.elR : r.elL;
    cv.capsule('sleeve' + s, M.haori, add(sh, mul(sub(el, sh), 0.3)), add(el, [0, -0.07, 0]), 0.075, 0.1, { bias: 0.006 });
  }
  // ---- the spectral katana
  const w = r.wpn, ha = r.haR;
  const side = norm(cross(w, Math.abs(w[1]) > 0.9 ? r.fwd : [0, 1, 0]));
  cv.capsule('tsuka', M.lacquer, add(ha, mul(w, -0.18)), add(ha, mul(w, 0.04)), 0.022, 0.022, { bias: 0.02 });
  cv.ellipsoid('tsuba', M.straw, add(ha, mul(w, 0.05)), [0.04, 0.04, 0.04], undefined, { bias: 0.024 });
  const bA = add(ha, mul(w, 0.07)), bB = add(ha, mul(w, 0.86));
  cv.poly('blade', M.spirit, [add(bA, mul(side, 0.02 + glow * 0.01)), bB, add(bA, mul(side, -0.02 - glow * 0.01))], { bias: 0.022 });
  if (o.trail && n1(p, 'smear') > 0.05) smear(cv, M.smear, r.haR, o.trail, n1(p, 'smear'), 0.8);
  return { handR: r.haR, handL: r.haL, head: r.head, chest: r.chest, tip: r.tip, lantern: lan, footR: r.anR, footL: r.anL };
}

// ------------------------------------------------------------------ animation
const S = (t: number) => Math.sin(t * Math.PI * 2);
const GUARD = BASE;
export const STRIDE = 0.6;

// a ghost hovers: a slow float on top of the breath
const idle = idleAnim(GUARD, { breath: 0.8, sway: 0.7, extra: (t) => ({ pelvis: [0, 0.012 * S(t), 0], glow: 0.3 + 0.2 * S(t) }) });
const run = runAnim(B, { ...GUARD, twist: 0, hipYaw: 0, headYaw: 0, wpn: [-0.3, -0.3, -0.9], grip: 0, handR: [-0.2, 0.7, 0.0] }, {
  stride: STRIDE, lift: 0.08, lean: 16, bob: 0.015, swing: 0.06,
  hands: () => ({ handL: [-0.02, -0.04, -0.16] }),
});

// a clean descending diagonal: high guard, one flowing cut
const atk = track([
  { t: 0, p: {} },
  { t: 0.3, p: { twist: -20, hipYaw: -10, handR: [-0.2, 1.18, 0.02], handL: [-0.08, 1.14, 0.04], wpn: [0.1, 0.9, -0.5], lean: -2, headPitch: -2 }, e: E.out },
  { t: 0.47, p: { twist: 18, hipYaw: 12, handR: [0.0, 0.74, 0.42], handL: [0.06, 0.74, 0.36], wpn: [0.55, -0.55, 0.65], lean: 18, pelvis: [0, PEL - 0.04, 0.08], footL: [0.13, ANKLE, 0.24], smear: 1, glow: 1 }, e: E.in3 },
  { t: 0.56, p: { twist: 22, hipYaw: 14, handR: [0.04, 0.68, 0.38], handL: [0.08, 0.68, 0.32], wpn: [0.6, -0.65, 0.4], lean: 20, pelvis: [0, PEL - 0.045, 0.09], footL: [0.13, ANKLE, 0.24], smear: 0.3, glow: 0.6 }, e: E.out },
  { t: 0.84, p: { twist: 4, pelvis: [0, PEL - 0.01, 0.02] }, e: E.inOut },
  { t: 1, p: {}, e: E.inOut },
], GUARD);

// spirit draw: a wide horizontal arc in front, then frozen follow-through
const castT = track([
  { t: 0, p: {} },
  { t: 0.3, p: { twist: -40, hipYaw: -20, pelvis: [0, PEL - 0.08, -0.02], lean: 18, handR: [0.12, 0.74, 0.0], handL: [0.14, 0.72, 0.04], wpn: [0.8, -0.1, -0.6], glow: 0.6, footR: [-0.16, ANKLE, -0.16], footL: [0.15, ANKLE, 0.18] }, e: E.out },
  { t: 0.48, p: { twist: 36, hipYaw: 22, pelvis: [0, PEL - 0.1, 0.08], lean: 22, handR: [-0.36, 0.82, 0.26], handL: [-0.22, 0.8, 0.26], wpn: [-0.95, 0.0, 0.3], glow: 1, footR: [-0.16, ANKLE, -0.1], footL: [0.15, ANKLE, 0.26], smear: 1 }, e: E.in3 },
  { t: 0.58, p: { twist: 46, hipYaw: 26, pelvis: [0, PEL - 0.1, 0.09], lean: 22, handR: [-0.42, 0.8, 0.02], handL: [-0.28, 0.8, 0.06], wpn: [-0.85, -0.1, -0.5], glow: 0.8, footR: [-0.16, ANKLE, -0.1], footL: [0.15, ANKLE, 0.26], smear: 0.4 }, e: E.out },
  { t: 0.86, p: { twist: 40, hipYaw: 22, pelvis: [0, PEL - 0.09, 0.08], lean: 20, handR: [-0.4, 0.8, 0.04], handL: [-0.26, 0.8, 0.08], wpn: [-0.85, -0.1, -0.5], glow: 0.3, footR: [-0.16, ANKLE, -0.1], footL: [0.15, ANKLE, 0.26] }, e: E.inOut },
  { t: 1, p: {}, e: E.inOut },
], GUARD);

// hundred lanterns: rises off the ground, blade raised to the sky, then a downward cut
const specT = track([
  { t: 0, p: {} },
  { t: 0.3, p: { pelvis: [0, PEL + 0.16, 0], twist: 0, hipYaw: 0, headYaw: 0, lean: -8, headPitch: -20, handR: [-0.04, 1.5, 0.04], handL: [0.04, 1.48, 0.04], wpn: [0, 1, 0.05], glow: 1, footR: [-0.1, ANKLE + 0.18, -0.06], footL: [0.1, ANKLE + 0.14, 0.04] }, e: E.out },
  { t: 0.52, p: { pelvis: [0, PEL + 0.2, 0], twist: 0, hipYaw: 0, headYaw: 0, lean: -10, headPitch: -22, handR: [-0.04, 1.54, 0.04], handL: [0.04, 1.52, 0.04], wpn: [0, 1, 0.0], glow: 1, footR: [-0.1, ANKLE + 0.22, -0.06], footL: [0.1, ANKLE + 0.18, 0.04] }, e: E.inOut },
  { t: 0.6, p: { pelvis: [0, PEL - 0.1, 0.12], twist: 0, hipYaw: 0, headYaw: 0, lean: 30, headPitch: 6, handR: [-0.04, 0.66, 0.42], handL: [0.04, 0.66, 0.38], wpn: [0, -0.8, 0.6], glow: 1, footR: [-0.16, ANKLE, -0.18], footL: [0.15, ANKLE, 0.28], smear: 1 }, e: E.in3 },
  { t: 0.86, p: { pelvis: [0, PEL - 0.09, 0.11], twist: 0, hipYaw: 0, headYaw: 0, lean: 26, headPitch: 4, handR: [-0.04, 0.64, 0.4], handL: [0.04, 0.64, 0.36], wpn: [0, -0.85, 0.5], glow: 0.5, footR: [-0.16, ANKLE, -0.18], footL: [0.15, ANKLE, 0.28] }, e: E.out },
  { t: 1, p: {}, e: E.inOut },
], GUARD);

const hitT = track(hitKeys(GUARD), GUARD);
const deathT = track(deathKeys(B, GUARD, { end: { wpn: [-0.8, -0.1, 0.6], grip: 0 } }), GUARD);

function victory(t: number): Pose {
  // sheathed blade, a slow bow, floating gently
  const k = Math.min(1, t * 3);
  return offset(GUARD, {
    lean: 18 * k, headPitch: 12 * k,
    handR: [0.02, 0.0, -0.1 * k],
    wpn: [0.4 * k, 0.6 * k, -0.6 * k],
    grip: -k,
    pelvis: [0, 0.03 + 0.015 * S(t), 0],
    glow: 0.4 + 0.2 * S(t),
  });
}

const RAW: Record<string, AnimSpec> = {
  idle: { frames: 12, loop: true, pose: idle, dur: 2.0 },
  run: { frames: 12, loop: true, pose: run, travel: 2.4, dur: 0.44 },
  attack: { frames: 14, loop: false, pose: atk, dur: 0.65 },
  cast: { frames: 16, loop: false, pose: castT, dur: 0.9 },
  special: { frames: 22, loop: false, pose: specT, dur: 1.6 },
  hit: { frames: 6, loop: false, pose: hitT, dur: 0.22 },
  death: { frames: 18, loop: false, pose: deathT, dur: 1.0 },
  victory: { frames: 16, loop: true, pose: victory, dur: 2 },
};
export const ANIMS = withSecondary(B, RAW);
export const trail = (spec: AnimSpec, t: number) => trailOf(spec, t, (p) => solve(p).tip, 4, 0.1);
export const CELL = { w: 220, h: 216, ax: 110, ay: 152 };
export const PPU = 50;

const art: HeroArt = { INK, PPU, CELL, STRIDE, ANIMS, draw, trail };
export default art;
export const BODY = B;
