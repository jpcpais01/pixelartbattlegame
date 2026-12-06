/**
 * Nyra Dawnwing, hand-drawn. A valkyrie of the dawn: great white-gold wings
 * that fold and spread with her actions, a winged silver helm with a gold
 * crest, a long golden braid, a white tabard with a sun emblem over silver
 * scale, gold greaves, a short cape, and a long spear of light with a leaf
 * blade and a sun ring at its neck.
 */
import { Canvas, mat, hex, add, sub, mul, norm, cross, apply, type V3 } from './core';
import { track, offset, E, type Pose } from './anim';
import { HUMAN, basePose, solve as solveH, n1, legs, arm, head, hpt, cpt, ppt, cape, flow, strand, ring, facing, idleAnim, runAnim, hitKeys, deathKeys, withSecondary, type Body, type AnimSpec, type HeroArt } from './humanoid';

export const INK = hex('#14100a');
export const M = {
  silver: mat(['#2e3442', '#5a6478', '#94a0b8', '#cad4e6', '#f4f8ff'], 'metal'),
  gold: mat(['#5a3208', '#a8701a', '#f0b43a', '#ffe08a', '#fff8d8'], 'metal', { emis: 0.2 }),
  tabard: mat(['#6a6458', '#a8a294', '#dcd6c6', '#f4f0e4', '#ffffff'], 'cloth'),
  tabardIn: mat(['#4a4438', '#6a6458', '#8c8676', '#aca694', '#c8c2b0'], 'cloth'),
  cape: mat(['#5a2a08', '#9a4a10', '#d8781e', '#f4a84a', '#ffd690'], 'cloth'),
  capeIn: mat(['#3a1a06', '#5a2a0a', '#7a3c10', '#9a5018', '#b86a28'], 'cloth'),
  scale: mat(['#2a2e3a', '#4a5264', '#727c92', '#a2acc2', '#d4dcee'], 'soft'),
  skin: mat(['#5a3828', '#a06e52', '#e6b494', '#f8d6bc', '#fff0e2'], 'soft', { ink: hex('#2a1810') }),
  hair: mat(['#7a4a10', '#c08424', '#f0c050', '#ffe08a', '#fff6d0'], 'soft'),
  wing: mat(['#8a8478', '#c4beb0', '#ece8dc', '#fbf9f2', '#ffffff'], 'cloth'),
  wingIn: mat(['#6a5a3a', '#9a845a', '#c8ae7a', '#e6d0a0', '#fff0c8'], 'cloth'),
  wingTip: mat(['#a8701a', '#f0b43a', '#ffe08a', '#fff8d8', '#ffffff'], 'cloth', { emis: 0.3 }),
  shaft: mat(['#3a2a10', '#6a4e22', '#9a7838', '#c4a050', '#e8c878'], 'metal'),
  light: mat(['#f0b43a', '#ffe08a', '#fff8d8', '#ffffff', '#ffffff'], 'metal', { emis: 0.9 }),
  eye: mat(['#0a1a2a', '#16304a', '#2a5a8a', '#8ad0ff', '#ffffff'], 'flat', { tone: 1 }),
};

const B: Body = { ...HUMAN, shoulder: 0.18, hip: 0.09, thigh: 0.29, shin: 0.29, torso: 0.3, stance: 0.11 };
const ANKLE = B.ankle;
const PEL = 0.6;

export const BASE: Pose = basePose(B, {
  pelvis: [0, PEL, 0],
  lean: 2,
  headPitch: -6,
  // spear upright at her right side, butt near the ground
  handR: [-0.26, 0.8, 0.14],
  handL: [0.24, 0.66, 0.08],
  footR: [-0.1, ANKLE, 0.07],
  footL: [0.11, ANKLE, -0.05],
  wpn: [-0.05, 1, 0.12],
  spread: 0.15, beat: 0, thrown: 0,
  cape: 0.15, hair: 0.2,
});

function solve(p: Pose) {
  const r = solveH(B, p);
  const tip = add(r.haR, mul(r.wpn, 0.98));
  return { ...r, tip };
}

/** one wing: a fan of feather rows from the shoulder blade, spread 0 (folded) .. 1 (wide) */
function wing(cv: Canvas, r: ReturnType<typeof solve>, sx: number, spread: number, beat: number): V3 {
  const back = mul(r.fwd, -1);
  const root = cpt(r, sx * 0.07, 0.1, -0.13);
  // wing frame: arm goes out and up when spread, down and back when folded
  const outDir = norm(add(add(mul(r.right, -sx * (0.25 + 0.9 * spread)), mul(back, 0.9 - 0.5 * spread)), [0, 0.35 + 0.3 * spread + 0.4 * beat, 0]));
  const span = 0.36 + 0.3 * spread;
  const elbow = add(root, mul(outDir, span * 0.5));
  const tip = add(add(root, mul(outDir, span)), [0, -0.05 + 0.1 * beat, 0]);
  const down = norm(add([0, -1, 0], mul(back, 0.25)));
  // primaries hang from the outer arm, secondaries from the inner
  const rows = 7;
  for (let i = 0; i < rows; i++) {
    const k = i / (rows - 1);
    const base = add(root, mul(sub(tip, root), 0.15 + 0.85 * k));
    const L = 0.2 + 0.32 * Math.sin(k * Math.PI * 0.85) + 0.1 * spread;
    const fd = norm(add(down, mul(outDir, 0.5 + 0.7 * k)));
    const end = add(base, mul(fd, L));
    cv.capsule('fth' + sx + i, i === rows - 1 ? M.wingTip : M.wing, base, end, 0.045, 0.02, { bias: -0.03 - i * 0.002 });
  }
  cv.capsule('warm' + sx, M.wing, root, elbow, 0.05, 0.045, { bias: -0.02 });
  cv.capsule('warm2' + sx, M.wingIn, elbow, tip, 0.045, 0.03, { bias: -0.02 });
  return tip;
}

export function draw(cv: Canvas, p: Pose, o: { t?: number } = {}): Record<string, V3> {
  const r = solve(p);
  const t = o.t ?? 0;
  const glow = n1(p, 'glow');
  const spread = n1(p, 'spread'), beat = n1(p, 'beat');
  // ---- wings and a short cape
  const wR = wing(cv, r, 1, spread, beat), wL = wing(cv, r, -1, spread, beat);
  cape(cv, r, p, M.cape, M.capeIn, { len: 0.5, w0: 0.12, w1: 0.18, top: 0.1 });
  // ---- legs: silver scale with gold greaves
  legs(cv, r, p, { thigh: M.scale, shin: M.gold, boot: M.silver, knee: M.gold, rT: 0.075, rS: 0.066, rB: [0.058, 0.05, 0.11] });
  // ---- tabard over scale
  cv.ellipsoid('pelvis', M.scale, add(r.pelvis, [0, -0.01, 0]), [0.135, 0.1, 0.115], r.Rp);
  for (const sz of [1, -1]) cv.poly('tabard' + sz, M.tabard, [ppt(r, p, -0.09, 0.08, sz * 0.12), ppt(r, p, 0.09, 0.08, sz * 0.12), ppt(r, p, 0.08, -0.3, sz * 0.13), ppt(r, p, -0.08, -0.3, sz * 0.13)], { back: M.tabardIn, bias: 0.012 });
  cv.ellipsoid('belt', M.gold, ppt(r, p, 0, 0.08, 0), [0.14, 0.026, 0.12], r.Rp, { bias: 0.016 });
  cv.ellipsoid('waist', M.scale, cpt(r, 0, -0.13, 0), [0.125, 0.11, 0.1], r.Rc);
  cv.ellipsoid('chest', M.silver, r.chest, [0.16, 0.145, 0.12], r.Rc);
  if (facing(cv, r.fwd) > 0) {
    cv.ellipsoid('chestTab', M.tabard, cpt(r, 0, -0.04, 0.1), [0.1, 0.13, 0.03], r.Rc, { bias: 0.01 });
    cv.decal('sun', M.gold, cpt(r, 0, 0.0, 0.13), ['.X.', 'XXX', '.X.'], { X: 3 }, { depthBias: 0.05 });
  }
  for (const sx of [-1, 1]) {
    cv.ellipsoid('pauldron' + sx, M.silver, cpt(r, sx * 0.19, 0.11, -0.01), [0.08, 0.055, 0.08], r.Rc, { bias: 0.02 });
    cv.ellipsoid('pRim' + sx, M.gold, cpt(r, sx * 0.19, 0.08, -0.01), [0.082, 0.02, 0.082], r.Rc, { bias: 0.022 });
  }
  // ---- head: braid, winged helm
  const braid = flow(r, p, hpt(r, 0, -0.02, -0.12), { len: 0.5, n: 6, dir: [0, -1, -0.2], back: 0.9, grav: 1, side: 0.5, wave: 0.15, t, stiff: 0.6 });
  strand(cv, 'braid', M.hair, braid, 0.045, 0.02, { bias: -0.02 });
  head(cv, r, { skin: M.skin, eye: M.eye, r: [0.13, 0.142, 0.135], eyeY: 0.0, eyeX: 0.05, eyeTone: 1 });
  cv.ellipsoid('helm', M.silver, hpt(r, 0, 0.045, -0.01), [0.142, 0.115, 0.142], r.Rh, { clipBelow: 0.0 });
  cv.capsule('crest', M.gold, hpt(r, 0, 0.14, 0.08), hpt(r, 0, 0.12, -0.12), 0.022, 0.018, { bias: 0.02 });
  const hf = apply(r.Rh, [0, 0, 1]);
  if (facing(cv, hf) > -0.2) {
    cv.capsule('nasal', M.gold, hpt(r, 0, 0.07, 0.14), hpt(r, 0, -0.01, 0.15), 0.014, 0.012, { bias: 0.04, decal: true });
    cv.ellipsoid('fringe', M.hair, hpt(r, 0.05, 0.02, 0.1), [0.06, 0.03, 0.04], r.Rh, { bias: 0.02 });
  }
  for (const sx of [-1, 1]) {
    // little wings on the helm
    for (let i = 0; i < 3; i++) {
      const a = hpt(r, sx * 0.13, 0.05 + i * 0.012, -0.02 - i * 0.02);
      const b = hpt(r, sx * (0.2 + i * 0.02), 0.13 + i * 0.03 - 0.03 * i * i, -0.08 - i * 0.04);
      cv.capsule('hw' + sx + i, i === 0 ? M.wingTip : M.wing, a, b, 0.024, 0.01, { bias: 0.01 });
    }
  }
  // ---- arms
  for (const s of ['R', 'L'] as const) {
    arm(cv, r, s, { upper: M.scale, fore: M.silver, hand: M.silver, rU: 0.052, rF: 0.056, rH: 0.046, foreEnd: 0.06 });
  }
  // ---- spear of light
  if (n1(p, 'thrown') < 0.5) {
    const w = r.wpn;
    const side = norm(cross(w, Math.abs(w[1]) > 0.9 ? r.fwd : [0, 1, 0]));
    cv.capsule('shaft', M.shaft, add(r.haR, mul(w, -0.5)), add(r.haR, mul(w, 0.8)), 0.02, 0.018, { bias: 0.02 });
    ring(cv, 'sunRing', M.gold, add(r.haR, mul(w, 0.8)), side, norm(cross(w, side)), 0.045, 0.012, { segs: 10, bias: 0.024 });
    const b0 = add(r.haR, mul(w, 0.82)), b1 = r.tip;
    const mid = add(r.haR, mul(w, 0.9));
    cv.poly('blade', glow > 0.4 ? M.light : M.silver, [b0, add(mid, mul(side, 0.045)), b1, add(mid, mul(side, -0.045))], { back: M.silver, bias: 0.026 });
    cv.capsule('bladeCore', M.light, b0, add(b0, mul(sub(b1, b0), 0.8)), 0.01, 0.006, { bias: 0.03 });
    cv.capsule('butt', M.gold, add(r.haR, mul(w, -0.5)), add(r.haR, mul(w, -0.56)), 0.026, 0.02, { bias: 0.022 });
  }
  return { handR: r.haR, handL: r.haL, head: r.head, chest: r.chest, tip: r.tip, wingL: wL, wingR: wR };
}

// ------------------------------------------------------------------ animation
const S = (t: number) => Math.sin(t * Math.PI * 2);
const GUARD = BASE;
export const STRIDE = 0.6;

const idle = idleAnim(GUARD, { breath: 1, extra: (t) => ({ spread: 0.15 + 0.08 * S(t), beat: 0.1 * Math.max(0, S(t)) }) });
const run = runAnim(B, GUARD, {
  stride: STRIDE, lift: 0.12, lean: 14, bob: 0.024, swing: 0.1,
  hands: () => ({ handR: [0, -0.04, 0.02], wpn: [0, 0, 0.5] }),
  extra: (_sw, t) => ({ spread: 0.3, beat: 0.15 * S(t * 2) }),
});

// sunlance: draw back, hurl at 0.5, a fresh lance of light forms in her hand
const atk = track([
  { t: 0, p: {} },
  { t: 0.32, p: { handR: [-0.28, 1.18, -0.2], wpn: [0, 0.3, 1], twist: -26, hipYaw: -10, lean: -6, handL: [0.3, 0.9, 0.3], footL: [0.12, ANKLE, 0.14], spread: 0.4, glow: 0.8 }, e: E.out },
  { t: 0.46, p: { handR: [-0.16, 1.14, 0.26], wpn: [0, 0.15, 1], twist: 18, hipYaw: 8, lean: 12, handL: [0.26, 0.72, -0.1], spread: 0.5, glow: 1 }, e: E.in },
  { t: 0.5, p: { handR: [-0.12, 1.06, 0.4], wpn: [0, 0, 1], twist: 22, lean: 14, thrown: 1, spread: 0.5 }, e: E.out },
  { t: 0.78, p: { handR: [-0.24, 0.9, 0.24], twist: 6, thrown: 1, spread: 0.25 }, e: E.inOut },
  { t: 0.86, p: { thrown: 0, glow: 1 }, e: E.lin },
  { t: 1, p: { glow: 0 }, e: E.inOut },
], GUARD);

// judgement spear: wings flare wide, a huge overhead throw
const castT = track([
  { t: 0, p: {} },
  { t: 0.3, p: { handR: [-0.3, 1.3, -0.24], wpn: [0, 0.35, 1], twist: -32, hipYaw: -12, lean: -10, headPitch: -10, handL: [0.34, 1.0, 0.36], spread: 1, beat: 0.4, glow: 1, footL: [0.12, ANKLE, 0.18] }, e: E.out },
  { t: 0.47, p: { handR: [-0.14, 1.2, 0.34], wpn: [0, 0.1, 1], twist: 24, hipYaw: 10, lean: 16, handL: [0.28, 0.7, -0.14], spread: 1, beat: 0, glow: 1 }, e: E.in3 },
  { t: 0.52, p: { handR: [-0.1, 1.08, 0.46], wpn: [0, -0.05, 1], twist: 26, lean: 18, thrown: 1, spread: 0.9, beat: -0.2 }, e: E.out },
  { t: 0.8, p: { handR: [-0.22, 0.9, 0.26], thrown: 1, spread: 0.4 }, e: E.inOut },
  { t: 0.88, p: { thrown: 0, glow: 1 }, e: E.lin },
  { t: 1, p: { glow: 0 }, e: E.inOut },
], GUARD);

// valkyrie's descent: crouch, great wingbeat up (the sim lifts her), dive spear-first at 0.6
const specT = track([
  { t: 0, p: {} },
  { t: 0.14, p: { pelvis: [0, PEL - 0.12, 0], lean: 20, spread: 1, beat: -0.4, handR: [-0.26, 0.7, 0.1], footR: [-0.14, ANKLE, 0], footL: [0.14, ANKLE, 0] }, e: E.out },
  { t: 0.26, p: { pelvis: [0, PEL + 0.04, 0], lean: -8, spread: 1, beat: 0.8, handR: [-0.2, 1.3, 0], wpn: [0, 1, 0.1], headPitch: -20, footR: [-0.1, ANKLE + 0.1, -0.1], footL: [0.1, ANKLE + 0.14, -0.06], toeR: 40, toeL: 40, glow: 1 }, e: E.out },
  { t: 0.38, p: { pelvis: [0, PEL + 0.04, 0], lean: -4, spread: 1, beat: -0.3, handR: [-0.2, 1.34, 0], wpn: [0, 1, 0.1], footR: [-0.1, ANKLE + 0.1, -0.1], footL: [0.1, ANKLE + 0.14, -0.06], toeR: 40, toeL: 40, glow: 1 }, e: E.inOut },
  { t: 0.5, p: { pelvis: [0, PEL + 0.04, 0], lean: 40, spread: 0.3, beat: 0.6, handR: [-0.1, 1.0, 0.4], wpn: [0, -0.7, 0.7], headPitch: 10, footR: [-0.1, ANKLE + 0.2, -0.24], footL: [0.1, ANKLE + 0.24, -0.2], toeR: 50, toeL: 50, glow: 1 }, e: E.in },
  // impact: spear driven into the ground, wings flung wide
  { t: 0.6, p: { pelvis: [0, PEL - 0.16, 0.08], lean: 34, spread: 1, beat: 0.2, handR: [-0.06, 0.5, 0.4], wpn: [0, -1, 0.3], handL: [0.36, 0.7, 0.1], footR: [-0.18, ANKLE, -0.1], footL: [0.18, ANKLE, 0.18], glow: 1 }, e: E.in3 },
  { t: 0.86, p: { pelvis: [0, PEL - 0.14, 0.08], lean: 28, spread: 0.9, handR: [-0.06, 0.52, 0.4], wpn: [0, -1, 0.3], handL: [0.36, 0.72, 0.1], footR: [-0.18, ANKLE, -0.1], footL: [0.18, ANKLE, 0.18], glow: 0.4 }, e: E.out },
  { t: 1, p: {}, e: E.inOut },
], GUARD);

const hitT = track(hitKeys(GUARD, { spread: 0.5 }), GUARD);
const deathT = track(deathKeys(B, GUARD, { end: { wpn: [-0.8, 0.1, 0.6], spread: 0.9 } }), GUARD);

function victory(t: number): Pose {
  // spear raised to the sky, wings beating slowly
  return offset(GUARD, {
    lean: -6,
    headPitch: -14,
    handR: [0.1, 0.5, -0.08],
    wpn: [0, 0, -0.1],
    spread: 0.85,
    beat: 0.5 * S(t),
    pelvis: [0, 0.02 * S(t), 0],
    glow: 0.6 + 0.4 * S(t * 2),
  });
}

const RAW: Record<string, AnimSpec> = {
  idle: { frames: 12, loop: true, pose: idle, dur: 1.6 },
  run: { frames: 12, loop: true, pose: run, travel: 2.4, dur: 0.46 },
  attack: { frames: 14, loop: false, pose: atk, dur: 0.75 },
  cast: { frames: 16, loop: false, pose: castT, dur: 0.9 },
  special: { frames: 22, loop: false, pose: specT, dur: 1.6 },
  hit: { frames: 6, loop: false, pose: hitT, dur: 0.22 },
  death: { frames: 18, loop: false, pose: deathT, dur: 0.9 },
  victory: { frames: 16, loop: true, pose: victory, dur: 1.8 },
};
export const ANIMS = withSecondary(B, RAW);
export const CELL = { w: 260, h: 250, ax: 130, ay: 176 };
export const PPU = 50;

const art: HeroArt = { INK, PPU, CELL, STRIDE, ANIMS, draw };
export default art;
export const BODY = B;
