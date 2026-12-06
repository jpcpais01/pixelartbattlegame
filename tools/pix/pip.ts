/**
 * Pip Sparkwhistle, hand-drawn. A small goblin tinkerer: olive-green skin, huge
 * pointed ears with brass rings, brass goggles pushed up on a messy orange
 * tuft, a patched leather vest over a mustard shirt, rolled sleeves, a giant
 * brass backpack-contraption with a smoking chimney, gauges and a wind-up key,
 * and a bandolier of little iron bombs. He lobs bombs underhand and overhand.
 */
import { Canvas, mat, hex, add, sub, mul, norm, cross, apply, type V3 } from './core';
import { track, offset, E, type Pose } from './anim';
import { HUMAN, basePose, solve as solveH, n1, legs, arm, head, hpt, cpt, ppt, flow, strand, facing, idleAnim, runAnim, hitKeys, deathKeys, withSecondary, type Body, type AnimSpec, type HeroArt } from './humanoid';

export const INK = hex('#100c08');
export const M = {
  skin: mat(['#24300e', '#3e5418', '#5e7a26', '#86a23a', '#b4cc66'], 'soft', { ink: hex('#141a06') }),
  vest: mat(['#1a0e08', '#341c10', '#52301c', '#70462a', '#94643e'], 'soft'),
  patch: mat(['#2a1e14', '#4a3624', '#6a5034', '#8c6c48', '#b08e64'], 'cloth'),
  shirt: mat(['#4a3a30', '#7a6650', '#a89276', '#d0bea0', '#f0e4cc'], 'cloth'),
  pants: mat(['#141822', '#242a3a', '#363e54', '#4c5672', '#68749a'], 'cloth'),
  boot: mat(['#140c08', '#281a10', '#3e2a1a', '#583e26', '#765636'], 'soft'),
  brass: mat(['#3a2408', '#7a5214', '#b8842a', '#e4b85a', '#fff0b0'], 'metal'),
  copper: mat(['#3a1408', '#6e2e14', '#a84e26', '#d4783e', '#f4ae78'], 'metal'),
  iron: mat(['#0e0e14', '#1e1e28', '#323444', '#4e5266', '#767c94'], 'metal'),
  lens: mat(['#103a3a', '#1a6a6a', '#2aa8a0', '#7ae8d8', '#e0fff8'], 'metal', { emis: 0.5 }),
  hair: mat(['#5a1a06', '#9a3a0c', '#d8601a', '#f4943a', '#ffc87a'], 'soft'),
  eye: mat(['#1a0a02', '#3a1a06', '#ffd23a', '#fff4a0', '#ffffff'], 'flat', { tone: 2, emis: 0.6 }),
  mouth: mat(['#1a0806', '#2a0e0a', '#4a1a12', '#ffffff', '#ffffff'], 'flat', { tone: 1 }),
  spark: mat(['#ff6a1a', '#ffb02a', '#ffe070', '#fff8d0', '#ffffff'], 'flat', { tone: 3, emis: 1 }),
  glass: mat(['#3a1a06', '#ff6a1a', '#ffb02a', '#ffe070', '#ffffff'], 'flat', { tone: 2, emis: 0.9 }),
};

const B: Body = { ...HUMAN, upper: 0.14, fore: 0.135, thigh: 0.135, shin: 0.135, ankle: 0.06, shoulder: 0.14, hip: 0.07, torso: 0.2, neck: 0.12, head: 0.16, stance: 0.09 };
const ANKLE = B.ankle;
const PEL = 0.335;

export const BASE: Pose = basePose(B, {
  pelvis: [0, PEL, 0],
  lean: 8,
  headPitch: -8,
  handR: [-0.2, 0.36, 0.14],
  handL: [0.19, 0.38, 0.12],
  footR: [-0.09, ANKLE, 0.06],
  footL: [0.09, ANKLE, -0.05],
  bomb: 1, bombBig: 0, key: 0,
  cape: 0.1, hair: 0.15,
});

const solve = (p: Pose) => solveH(B, p);

function bomb(cv: Canvas, name: string, at: V3, R: number, lit: number, big = false) {
  cv.ellipsoid(name, big ? M.brass : M.iron, at, [R, R, R], undefined, { bias: 0.03 });
  if (big) for (const k of [-0.5, 0, 0.5]) cv.ellipsoid(name + 'band' + k, M.copper, add(at, [0, k * R, 0]), [R * 1.02 * Math.cos(k), R * 0.12, R * 1.02 * Math.cos(k)], undefined, { bias: 0.032 });
  const cap = add(at, [0, R * 0.92, 0]);
  cv.ellipsoid(name + 'cap', M.brass, cap, [R * 0.38, R * 0.22, R * 0.38], undefined, { bias: 0.034 });
  const f1 = add(cap, [0.02, R * 0.5, -0.01]);
  cv.capsule(name + 'fuse', M.vest, cap, f1, 0.008, 0.006, { bias: 0.035 });
  if (lit > 0) cv.ellipsoid(name + 'spark', M.spark, f1, [0.022, 0.022, 0.022], undefined, { bias: 0.05, noLine: true });
}

export function draw(cv: Canvas, p: Pose, o: { t?: number } = {}): Record<string, V3> {
  const r = solve(p);
  const t = o.t ?? 0;
  const back = mul(r.fwd, -1);
  // ---- legs: short trousers, big floppy boots
  legs(cv, r, p, { thigh: M.pants, shin: M.pants, boot: M.boot, cuff: M.patch, rT: 0.07, rS: 0.06, rB: [0.064, 0.055, 0.11] });
  // ---- body
  cv.ellipsoid('pelvis', M.pants, add(r.pelvis, [0, -0.005, 0]), [0.105, 0.08, 0.09], r.Rp);
  cv.ellipsoid('belt', M.vest, ppt(r, p, 0, 0.05, 0), [0.11, 0.024, 0.096], r.Rp, { bias: 0.012 });
  cv.ellipsoid('buckle', M.brass, ppt(r, p, 0, 0.05, 0.095), [0.022, 0.018, 0.012], r.Rp, { bias: 0.03, decal: true });
  // pouches on the belt
  for (const sx of [-1, 1]) cv.ellipsoid('pouch' + sx, M.patch, ppt(r, p, sx * 0.1, 0.02, 0.04), [0.035, 0.035, 0.03], r.Rp, { bias: 0.02 });
  cv.ellipsoid('belly', M.shirt, cpt(r, 0, -0.1, 0.01), [0.11, 0.09, 0.095], r.Rc);
  cv.ellipsoid('chest', M.shirt, r.chest, [0.12, 0.1, 0.09], r.Rc);
  // open vest panels
  for (const sx of [-1, 1]) cv.poly('vest' + sx, M.vest, [cpt(r, sx * 0.04, 0.1, 0.085), cpt(r, sx * 0.13, 0.08, 0.02), cpt(r, sx * 0.12, -0.16, 0.03), cpt(r, sx * 0.05, -0.16, 0.09)], { back: M.vest, bias: 0.012 });
  cv.ellipsoid('vestBack', M.vest, cpt(r, 0, -0.02, -0.03), [0.125, 0.12, 0.08], r.Rc, { bias: 0.004 });
  // bandolier of bombs across the chest
  const b0 = cpt(r, 0.11, 0.1, 0.08), b1 = cpt(r, -0.1, -0.14, 0.1);
  cv.capsule('bandolier', M.vest, b0, b1, 0.016, 0.016, { bias: 0.02 });
  if (facing(cv, r.fwd) > -0.2) for (let i = 0; i < 3; i++) {
    const q = add(add(b0, mul(sub(b1, b0), 0.25 + i * 0.25)), mul(r.fwd, 0.02));
    cv.ellipsoid('belt' + i, M.iron, q, [0.026, 0.026, 0.026], undefined, { bias: 0.03 });
  }
  // ---- the backpack contraption
  const pk = cpt(r, 0, 0.0, -0.17);
  const Rk = r.Rc;
  cv.ellipsoid('pack', M.brass, pk, [0.13, 0.15, 0.08], Rk, { bias: -0.01 });
  cv.ellipsoid('packBand', M.copper, cpt(r, 0, 0.03, -0.17), [0.135, 0.02, 0.085], Rk, { bias: -0.005 });
  cv.ellipsoid('tank', M.copper, cpt(r, 0.1, -0.06, -0.2), [0.05, 0.09, 0.05], Rk, { bias: -0.012 });
  // gauge
  const g = cpt(r, -0.07, 0.07, -0.25);
  cv.ellipsoid('gauge', M.brass, g, [0.04, 0.04, 0.02], Rk, { bias: -0.008 });
  if (facing(cv, back) > 0) cv.ellipsoid('gaugeFace', M.glass, add(g, mul(back, 0.012)), [0.026, 0.026, 0.01], Rk, { bias: -0.006, noLine: true });
  // chimney
  const ch0 = cpt(r, 0.07, 0.12, -0.2), ch1 = cpt(r, 0.09, 0.32, -0.22);
  cv.capsule('chimney', M.iron, ch0, ch1, 0.026, 0.03, { bias: -0.012 });
  cv.ellipsoid('chimTop', M.iron, ch1, [0.036, 0.016, 0.036], undefined, { bias: -0.01 });
  // wind-up key turning on the back
  const kc = cpt(r, -0.02, -0.02, -0.26);
  const ka = n1(p, 'key') * Math.PI * 2 + t * Math.PI * 4;
  const kd: V3 = norm(add(mul(r.right, Math.cos(ka)), mul(r.up, Math.sin(ka))));
  cv.capsule('keyStem', M.brass, kc, add(kc, mul(back, 0.06)), 0.012, 0.012, { bias: -0.006 });
  const kh = add(kc, mul(back, 0.07));
  cv.capsule('keyBow', M.brass, add(kh, mul(kd, -0.06)), add(kh, mul(kd, 0.06)), 0.022, 0.022, { bias: -0.005 });
  // straps
  for (const sx of [-1, 1]) cv.capsule('strap' + sx, M.vest, cpt(r, sx * 0.08, 0.12, 0.03), cpt(r, sx * 0.09, -0.12, 0.07), 0.014, 0.014, { bias: 0.016 });
  // ---- head: big, with long pointed ears, goggles and a tuft
  head(cv, r, { skin: M.skin, eye: M.eye, r: [0.15, 0.135, 0.14], eyeY: 0.0, eyeX: 0.058, eyeArt: ['XX', 'XX'], eyeTone: 2 });
  for (const sx of [-1, 1]) {
    const a = hpt(r, sx * 0.13, 0.01, -0.02);
    const tip = hpt(r, sx * 0.34, 0.1, -0.08);
    cv.capsule('ear' + sx, M.skin, a, tip, 0.05, 0.01, { bias: -0.004 });
    cv.capsule('earIn' + sx, M.copper, hpt(r, sx * 0.16, 0.015, -0.005), hpt(r, sx * 0.28, 0.075, -0.06), 0.02, 0.006, { bias: 0.0, decal: true });
    cv.ellipsoid('earRing' + sx, M.brass, hpt(r, sx * 0.2, -0.015, -0.03), [0.02, 0.02, 0.02], r.Rh, { bias: 0.01 });
  }
  const hf = apply(r.Rh, [0, 0, 1]);
  if (facing(cv, hf) > -0.1) {
    // long nose and a wide toothy grin
    cv.capsule('nose', M.skin, hpt(r, 0, -0.02, 0.12), hpt(r, 0, -0.06, 0.19), 0.03, 0.02, { bias: 0.03 });
    cv.decal('grin', M.mouth, hpt(r, 0, -0.085, 0.13), ['XXXX', '.WW.'], { X: 0, W: 3 }, { depthBias: 0.08, noLine: true });
  }
  // goggles strap + lenses pushed up on the brow
  cv.ellipsoid('goggleStrap', M.vest, hpt(r, 0, 0.085, -0.01), [0.152, 0.024, 0.142], r.Rh, { bias: 0.01 });
  for (const sx of [-1, 1]) {
    const gq = hpt(r, sx * 0.058, 0.105, 0.1);
    cv.ellipsoid('goggle' + sx, M.brass, gq, [0.045, 0.04, 0.03], r.Rh, { bias: 0.03 });
    if (facing(cv, hf) > 0) cv.ellipsoid('lens' + sx, M.lens, add(gq, apply(r.Rh, [0, 0.004, 0.018])), [0.03, 0.027, 0.012], r.Rh, { bias: 0.04, noLine: true });
  }
  // orange tuft
  for (let i = 0; i < 4; i++) {
    const root = hpt(r, (i - 1.5) * 0.04, 0.125, -0.03 - i * 0.015);
    const pts = flow(r, p, root, { len: 0.13, n: 3, dir: add([0, 1, 0], mul(r.fwd, 0.4 - i * 0.2)), grav: -0.4, back: 0.6, side: 0.3, t, phase: i * 0.3, stiff: 0.6 });
    strand(cv, 'tuft' + i, M.hair, pts, 0.032, 0.008, { bias: 0.0 });
  }
  // ---- arms: rolled sleeves, bare green forearms, leather gloves
  for (const s of ['R', 'L'] as const) {
    arm(cv, r, s, { upper: M.shirt, fore: M.skin, hand: M.boot, rU: 0.045, rF: 0.04, rH: 0.042, foreEnd: 0.038 });
    const el = s === 'R' ? r.elR : r.elL;
    cv.ellipsoid('roll' + s, M.shirt, el, [0.05, 0.05, 0.05], r.Rc, { bias: 0.01 });
  }
  // ---- bomb in hand
  const held = n1(p, 'bomb'), big = n1(p, 'bombBig');
  if (big > 0.5) bomb(cv, 'bigBomb', add(mul(add(r.haR, r.haL), 0.5), [0, 0.14, 0.02]), 0.15, 1, true);
  else if (held > 0.5) bomb(cv, 'bombR', add(r.haR, [0, 0.03, 0.02]), 0.05, n1(p, 'glow'));
  return { handR: r.haR, handL: r.haL, head: r.head, chest: r.chest, tip: add(r.haR, [0, 0.05, 0]), pack: ch1 };
}

// ------------------------------------------------------------------ animation
const S = (t: number) => Math.sin(t * Math.PI * 2);
const GUARD = BASE;
export const STRIDE = 0.4;

// fidgety idle: bounces on his toes, tosses the bomb a little
const idle = idleAnim(GUARD, {
  breath: 1.3, sway: 1.3,
  extra: (t) => ({ handR: [0, 0.06 * Math.max(0, S(t)), 0], pelvis: [0, 0.006 * Math.abs(S(t * 2)), 0], headYaw: 8 * S(t + 0.2), key: t }),
});
const run = runAnim(B, GUARD, {
  stride: STRIDE, lift: 0.09, lean: 14, bob: 0.024, swing: 0.1,
  hands: (sw) => ({ handR: [-0.02, 0.02, 0.04 * sw], handL: [0.02, 0.02, -0.04 * sw] }),
  extra: (_sw, t) => ({ key: t * 2 }),
});

// overhand lob: wind back, step, release at 0.5
const atk = track([
  { t: 0, p: {} },
  { t: 0.3, p: { handR: [-0.18, 0.62, -0.18], twist: -26, hipYaw: -8, lean: 0, headYaw: 14, footL: [0.1, ANKLE, 0.08], glow: 1 }, e: E.out },
  { t: 0.46, p: { handR: [-0.1, 0.7, 0.16], twist: 12, hipYaw: 6, lean: 14, glow: 1 }, e: E.in },
  { t: 0.5, p: { handR: [-0.08, 0.62, 0.26], twist: 18, lean: 18, bomb: 0, footL: [0.1, ANKLE, 0.12] }, e: E.out },
  { t: 0.72, p: { handR: [-0.12, 0.48, 0.22], twist: 8, lean: 12, bomb: 0 }, e: E.inOut },
  { t: 0.86, p: { bomb: 1 }, e: E.lin },
  { t: 1, p: {}, e: E.inOut },
], GUARD);

// barrage: crank the key, then three quick lobs (both hands)
const castT = track([
  { t: 0, p: {} },
  { t: 0.2, p: { handL: [0.05, 0.4, -0.18], twist: 30, key: 0.5, lean: 4, headYaw: -20 }, e: E.out },
  { t: 0.32, p: { handL: [0.08, 0.36, -0.2], twist: 30, key: 1.5, lean: 4 }, e: E.inOut },
  { t: 0.42, p: { handR: [-0.16, 0.66, -0.14], handL: [0.18, 0.5, 0.1], twist: -20, lean: 6, key: 2, glow: 1 }, e: E.out },
  { t: 0.5, p: { handR: [-0.08, 0.64, 0.26], twist: 14, lean: 16, bomb: 0 }, e: E.in },
  { t: 0.58, p: { handL: [0.08, 0.66, 0.26], handR: [-0.18, 0.5, 0.0], twist: -14, lean: 16, bomb: 1 }, e: E.out },
  { t: 0.68, p: { handR: [-0.08, 0.66, 0.26], handL: [0.18, 0.46, 0.06], twist: 14, lean: 18, bomb: 0 }, e: E.out },
  { t: 0.86, p: { bomb: 1, lean: 10 }, e: E.inOut },
  { t: 1, p: {}, e: E.inOut },
], GUARD);

// the contraption: haul the giant bomb overhead with both hands and heave it
const specT = track([
  { t: 0, p: {} },
  { t: 0.22, p: { pelvis: [0, PEL - 0.06, -0.02], handR: [-0.1, 0.3, 0.16], handL: [0.1, 0.3, 0.16], lean: 30, bomb: 0, bombBig: 1, footR: [-0.12, ANKLE, 0.06], footL: [0.12, ANKLE, -0.02] }, e: E.out },
  { t: 0.42, p: { pelvis: [0, PEL + 0.01, -0.03], handR: [-0.08, 0.86, -0.06], handL: [0.08, 0.86, -0.06], lean: -14, headPitch: -16, bomb: 0, bombBig: 1, footR: [-0.12, ANKLE, 0.04], footL: [0.12, ANKLE, -0.04] }, e: E.inOut },
  { t: 0.54, p: { pelvis: [0, PEL - 0.01, -0.04], handR: [-0.08, 0.92, -0.14], handL: [0.08, 0.92, -0.14], lean: -20, headPitch: -18, bomb: 0, bombBig: 1 }, e: E.out },
  // heave
  { t: 0.6, p: { pelvis: [0, PEL - 0.02, 0.06], handR: [-0.08, 0.72, 0.3], handL: [0.08, 0.72, 0.3], lean: 22, headPitch: 0, bomb: 0, bombBig: 0, footL: [0.1, ANKLE, 0.16] }, e: E.back },
  { t: 0.8, p: { pelvis: [0, PEL - 0.02, 0.05], handR: [-0.12, 0.6, 0.26], handL: [0.12, 0.6, 0.26], lean: 18, bomb: 0, bombBig: 0, footL: [0.1, ANKLE, 0.14] }, e: E.out },
  { t: 0.9, p: { bomb: 1 }, e: E.lin },
  { t: 1, p: {}, e: E.inOut },
], GUARD);

const hitT = track(hitKeys(GUARD), GUARD);
const deathT = track(deathKeys(B, GUARD, { end: { bomb: 0 } }), GUARD);

function victory(t: number): Pose {
  // hops up and down, juggling a bomb
  const hop = Math.abs(S(t * 2));
  return offset(GUARD, {
    pelvis: [0, 0.05 * hop, 0],
    footR: [0, 0.05 * hop, 0], footL: [0, 0.05 * hop, 0],
    lean: -6,
    headPitch: -14,
    handR: [0.02, 0.2 + 0.12 * Math.max(0, S(t * 2)), 0],
    handL: [-0.02, 0.18, 0],
    key: t * 3,
  });
}

const RAW: Record<string, AnimSpec> = {
  idle: { frames: 12, loop: true, pose: idle, dur: 1.2 },
  run: { frames: 12, loop: true, pose: run, travel: 2.2, dur: 0.4 },
  attack: { frames: 14, loop: false, pose: atk, dur: 0.75 },
  cast: { frames: 16, loop: false, pose: castT, dur: 0.9 },
  special: { frames: 20, loop: false, pose: specT, dur: 1.3 },
  hit: { frames: 6, loop: false, pose: hitT, dur: 0.22 },
  death: { frames: 18, loop: false, pose: deathT, dur: 0.9 },
  victory: { frames: 16, loop: true, pose: victory, dur: 1.4 },
};
export const ANIMS = withSecondary(B, RAW);
export const CELL = { w: 150, h: 140, ax: 75, ay: 106 };
export const PPU = 50;

const art: HeroArt = { INK, PPU, CELL, STRIDE, ANIMS, draw, BUST: 0.8 };
export default art;
void cross; void E;
