/**
 * Chronia, the Hourglass Sage, hand-drawn. A serene time-mage: long silver hair
 * braided down her back, a high-collared midnight-blue robe falling to a
 * sand-gold hem, a golden clockwork belt, a sweeping half-cape lined with
 * sky-teal, a slowly turning halo of clock hands behind her head, and a tall
 * brass staff crowned with a glowing hourglass of running starlight sand.
 */
import { Canvas, mat, hex, add, sub, mul, norm, cross, type V3 } from './core';
import { track, offset, E, type Pose } from './anim';
import { HUMAN, basePose, solve as solveH, n1, arm, head, hpt, cpt, ppt, cape, flow, strand, bell, ring, facing, idleAnim, runAnim, hitKeys, deathKeys, withSecondary, type Body, type AnimSpec, type HeroArt } from './humanoid';

export const INK = hex('#0a0a14');
export const M = {
  robe: mat(['#080a20', '#10163a', '#1a2458', '#283a7c', '#3e56a4'], 'cloth'),
  robeIn: mat(['#062a2e', '#0c4a50', '#167072', '#289a96', '#4ec6bc'], 'cloth'),
  sand: mat(['#5a3e14', '#8e6a28', '#c49a44', '#e6c470', '#fff0b0'], 'cloth'),
  gold: mat(['#4a2c06', '#8a5e10', '#c8962a', '#f0c85a', '#fff0b0'], 'metal'),
  skin: mat(['#5a3a34', '#a06e60', '#e4b6a2', '#f8d8c8', '#fff2ea'], 'soft', { ink: hex('#2a1814') }),
  hair: mat(['#4a4a5a', '#7a7a8e', '#acacbe', '#d6d6e4', '#f6f6ff'], 'soft'),
  glass: mat(['#3a6a8a', '#7ab8d8', '#c8f0ff', '#f0fcff', '#ffffff'], 'metal', { emis: 0.5 }),
  star: mat(['#c49a44', '#f0c85a', '#fff0b0', '#ffffff', '#ffffff'], 'flat', { tone: 2, emis: 1 }),
  halo: mat(['#8a6a28', '#c49a44', '#f0d070', '#fff4c0', '#ffffff'], 'metal', { emis: 0.7 }),
  eye: mat(['#06181e', '#0c2a34', '#164452', '#8af0ff', '#ffffff'], 'flat', { tone: 0 }),
};

const B: Body = { ...HUMAN, shoulder: 0.17, hip: 0.09, thigh: 0.28, shin: 0.28, torso: 0.3, stance: 0.1 };
const ANKLE = B.ankle;
const PEL = 0.6;

export const BASE: Pose = basePose(B, {
  pelvis: [0, PEL, 0],
  lean: 2,
  headPitch: -6,
  handR: [-0.22, 0.9, 0.14],
  handL: [0.2, 0.72, 0.16],
  footR: [-0.1, ANKLE, 0.04],
  footL: [0.1, ANKLE, -0.03],
  wpn: [0.02, 1, 0.1],
  flip: 0,
  cape: 0.15, hair: 0.2,
});

function solve(p: Pose) {
  const r = solveH(B, p);
  return { ...r, top: add(r.haR, mul(r.wpn, 0.62)) };
}

export function draw(cv: Canvas, p: Pose, o: { t?: number } = {}): Record<string, V3> {
  const r = solve(p);
  const glow = n1(p, 'glow');
  const t = o.t ?? 0;
  const back = mul(r.fwd, -1);
  cape(cv, r, p, M.robe, M.robeIn, { len: 0.82, w0: 0.15, w1: 0.26, top: 0.12 });
  // ---- braid down the back
  const br = flow(r, p, hpt(r, 0, -0.02, -0.12), { len: 0.5, n: 6, dir: add(back, [0, -1, 0]), back: 0.8, grav: 1, side: 0.5, wave: 0.2, t, stiff: 0.6 });
  strand(cv, 'braid', M.hair, br, 0.045, 0.02, { bias: -0.015 });
  cv.ellipsoid('braidTie', M.gold, br[br.length - 1], [0.025, 0.025, 0.025], r.Rp, { bias: -0.012 });
  // ---- robe to the ground with a sand-gold hem
  const sway: V3 = mul(r.fwd, -0.06 * n1(p, 'hair'));
  bell(cv, 'robe', M.robe, r, p, { top: r.pelvis[1] + 0.04, bottom: 0.12, r0: 0.13, r1: 0.24, n: 6, depth: 0.9, sway });
  const hem: V3 = add([r.pelvis[0], 0.13, r.pelvis[2]], sway);
  ring(cv, 'hem', M.sand, hem, r.right, norm(cross(r.right, [0, 1, 0])), 0.24, 0.03, { segs: 18, bias: 0.005 });
  if (facing(cv, r.fwd) > 0.1) {
    // a clock face embroidered on the robe front
    const cf = ppt(r, p, 0, -0.28, 0.19);
    cv.ellipsoid('clockFace', M.sand, cf, [0.07, 0.07, 0.01], r.Rp, { bias: 0.02 });
    cv.capsule('clockH', M.robe, cf, add(cf, [0, 0.05, 0]), 0.008, 0.008, { bias: 0.03, decal: true });
    cv.capsule('clockM', M.robe, cf, add(cf, mul(r.right, -0.04)), 0.008, 0.008, { bias: 0.03, decal: true });
  }
  // ---- body: high collar, clockwork belt
  cv.ellipsoid('waist', M.robe, cpt(r, 0, -0.13, 0), [0.12, 0.11, 0.1], r.Rc);
  cv.ellipsoid('chest', M.robe, r.chest, [0.15, 0.14, 0.115], r.Rc);
  cv.ellipsoid('belt', M.gold, ppt(r, p, 0, 0.1, 0), [0.128, 0.028, 0.108], r.Rp, { bias: 0.015 });
  for (let i = 0; i < 4; i++) {
    const a = -0.9 + i * 0.6;
    cv.ellipsoid('cog' + i, M.gold, ppt(r, p, Math.sin(a) * 0.13, 0.1, Math.cos(a) * 0.11), [0.03, 0.03, 0.012], r.Rp, { bias: 0.03 });
  }
  cv.ellipsoid('collar', M.robeIn, cpt(r, 0, 0.16, -0.02), [0.12, 0.08, 0.1], r.Rc, { bias: 0.012 });
  cv.ellipsoid('collarRim', M.gold, cpt(r, 0, 0.12, 0.0), [0.13, 0.015, 0.11], r.Rc, { bias: 0.014 });
  if (facing(cv, r.fwd) > 0.1) cv.ellipsoid('brooch', M.glass, cpt(r, 0, 0.08, 0.12), [0.025, 0.03, 0.015], r.Rc, { bias: 0.03 });
  // ---- head: silver hair framing the face, circlet
  head(cv, r, { skin: M.skin, eye: M.eye, r: [0.125, 0.14, 0.13], eyeY: 0.005, eyeX: 0.05, eyeTone: 0 });
  cv.ellipsoid('hair', M.hair, hpt(r, 0, 0.045, -0.03), [0.14, 0.125, 0.14], r.Rh, { clipBelow: -0.02 });
  for (const sx of [-1, 1]) {
    const lk = flow(r, p, hpt(r, sx * 0.11, 0.02, 0.04), { len: 0.24, n: 3, dir: [0, -1, 0], back: 0.3, grav: 1, side: 0.4, wave: 0.3, t, phase: sx, stiff: 0.6 });
    strand(cv, 'lock' + sx, M.hair, lk, 0.035, 0.015, { bias: 0.012 });
  }
  cv.ellipsoid('circlet', M.gold, hpt(r, 0, 0.07, 0.0), [0.142, 0.014, 0.142], r.Rh, { bias: 0.02, clipBelow: -0.5 });
  // ---- halo of clock hands, turning behind the head
  const hc = add(hpt(r, 0, 0.06, -0.12), mul(back, 0.04));
  const hu = r.right, hv = norm(add(r.up, mul(back, 0.2)));
  ring(cv, 'halo', M.halo, hc, hu, hv, 0.2, 0.012, { segs: 20, bias: -0.03 });
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const q = add(hc, add(mul(hu, Math.cos(a) * 0.2), mul(hv, Math.sin(a) * 0.2)));
    if (i % 3 === 0) cv.ellipsoid('tick' + i, M.halo, q, [0.018, 0.018, 0.018], undefined, { bias: -0.028 });
  }
  const ha = t * Math.PI * 2 + glow * 4;
  cv.capsule('hand1', M.halo, hc, add(hc, add(mul(hu, Math.cos(ha) * 0.15), mul(hv, Math.sin(ha) * 0.15))), 0.01, 0.006, { bias: -0.029 });
  cv.capsule('hand2', M.halo, hc, add(hc, add(mul(hu, Math.cos(-ha * 0.3 + 1) * 0.1), mul(hv, Math.sin(-ha * 0.3 + 1) * 0.1))), 0.012, 0.008, { bias: -0.029 });
  // ---- arms: wide bell sleeves
  for (const s of ['R', 'L'] as const) {
    arm(cv, r, s, { upper: M.robe, fore: M.robe, hand: M.skin, rU: 0.048, rF: 0.05, rH: 0.038, foreEnd: 0.04 });
    const el = s === 'R' ? r.elR : r.elL, han = s === 'R' ? r.haR : r.haL;
    cv.capsule('sleeve' + s, M.robe, el, add(el, mul(sub(han, el), 0.75)), 0.06, 0.085, { bias: 0.008 });
    cv.capsule('cuff' + s, M.sand, add(el, mul(sub(han, el), 0.72)), add(el, mul(sub(han, el), 0.8)), 0.066, 0.068, { bias: 0.01 });
  }
  // ---- hourglass staff
  const w = r.wpn;
  const side = norm(cross(w, Math.abs(w[1]) > 0.9 ? r.fwd : [0, 1, 0]));
  cv.capsule('staff', M.gold, add(r.haR, mul(w, -0.5)), add(r.haR, mul(w, 0.44)), 0.02, 0.022, { bias: 0.02 });
  const top = r.top;
  const flip = n1(p, 'flip');
  for (const k of [-1, 1]) {
    cv.ellipsoid('cap' + k, M.gold, add(top, mul(w, k * 0.14)), [0.07, 0.025, 0.07], undefined, { bias: 0.03 });
    cv.capsule('post' + k, M.gold, add(add(top, mul(w, -0.13)), mul(side, k * 0.06)), add(add(top, mul(w, 0.13)), mul(side, k * 0.06)), 0.01, 0.01, { bias: 0.032 });
  }
  cv.ellipsoid('bulbA', M.glass, add(top, mul(w, 0.065)), [0.05, 0.06, 0.05], undefined, { bias: 0.028 });
  cv.ellipsoid('bulbB', M.glass, add(top, mul(w, -0.065)), [0.05, 0.06, 0.05], undefined, { bias: 0.028 });
  // the sand: settles in the lower bulb, the trickle glows while casting
  const lower = flip > 0.5 ? 1 : -1;
  cv.ellipsoid('sand', M.star, add(top, mul(w, lower * 0.08)), [0.035, 0.03 + glow * 0.01, 0.035], undefined, { bias: 0.034, noLine: true });
  if (glow > 0.2) cv.capsule('trickle', M.star, add(top, mul(w, 0.04)), add(top, mul(w, -0.04)), 0.008, 0.008, { bias: 0.035, noLine: true });
  return { handR: r.haR, handL: r.haL, head: r.head, chest: r.chest, tip: top, halo: hc, footR: r.anR, footL: r.anL };
}

// ------------------------------------------------------------------ animation
const S = (t: number) => Math.sin(t * Math.PI * 2);
const GUARD = BASE;
export const STRIDE = 0.5;

const idle = idleAnim(GUARD, { breath: 1, sway: 1, extra: (t) => ({ glow: 0.2 + 0.15 * S(t), handL: [0.01 * S(t), 0.02 * S(t + 0.3), 0] }) });
const run = runAnim(B, { ...GUARD, wpn: [0.1, 0.85, 0.5] }, {
  stride: STRIDE, lift: 0.08, lean: 8, bob: 0.018, swing: 0.08,
  hands: () => ({ handL: [-0.02, -0.04, -0.1] }),
});

// a flick of the free hand: a mote of frozen time
const atk = track([
  { t: 0, p: {} },
  { t: 0.3, p: { handL: [0.24, 0.98, 0.02], twist: 14, headYaw: -8, glow: 0.5 }, e: E.out },
  { t: 0.48, p: { handL: [0.1, 0.96, 0.46], twist: -12, lean: 8, headYaw: 6, glow: 0.8 }, e: E.in3 },
  { t: 0.56, p: { handL: [0.08, 0.94, 0.5], twist: -14, lean: 9, glow: 0.5 }, e: E.out },
  { t: 1, p: {}, e: E.inOut },
], GUARD);

// time lock: the hourglass thrust forward, the free hand clenching
const castT = track([
  { t: 0, p: {} },
  { t: 0.32, p: { handR: [-0.14, 1.2, 0.16], wpn: [0.0, 1, -0.2], handL: [0.24, 1.0, 0.12], lean: -8, headPitch: -16, glow: 1 }, e: E.out },
  { t: 0.48, p: { handR: [-0.08, 1.06, 0.4], wpn: [0.0, 0.7, 0.7], handL: [0.12, 0.96, 0.4], lean: 10, headPitch: -2, glow: 1, footL: [0.1, ANKLE, 0.12] }, e: E.in3 },
  { t: 0.6, p: { handR: [-0.08, 1.04, 0.42], wpn: [0.0, 0.68, 0.72], handL: [0.1, 0.9, 0.36], lean: 12, glow: 0.8, footL: [0.1, ANKLE, 0.12] }, e: E.out },
  { t: 1, p: { glow: 0.2 }, e: E.inOut },
], GUARD);

// rewind: the hourglass lifted high and flipped over
const specT = track([
  { t: 0, p: {} },
  { t: 0.3, p: { handR: [-0.08, 1.4, 0.12], wpn: [0, 1, 0.05], handL: [0.2, 1.3, 0.14], lean: -12, headPitch: -26, glow: 1, pelvis: [0, PEL + 0.05, 0] }, e: E.out },
  { t: 0.52, p: { handR: [-0.06, 1.46, 0.1], wpn: [0.6, 0.2, 0.2], handL: [0.22, 1.36, 0.12], lean: -14, headPitch: -28, glow: 1, pelvis: [0, PEL + 0.08, 0] }, e: E.inOut },
  { t: 0.6, p: { handR: [-0.06, 1.46, 0.1], wpn: [0.1, -0.95, 0.15], flip: 1, handL: [0.32, 1.2, 0.1], lean: -10, headPitch: -20, glow: 1, pelvis: [0, PEL + 0.06, 0] }, e: E.in3 },
  { t: 0.86, p: { handR: [-0.1, 1.2, 0.14], wpn: [0.1, -0.9, 0.2], flip: 1, handL: [0.3, 1.0, 0.1], lean: -6, headPitch: -12, glow: 0.6, pelvis: [0, PEL + 0.03, 0] }, e: E.out },
  { t: 1, p: { glow: 0.2, flip: 1 }, e: E.inOut },
], GUARD);

const hitT = track(hitKeys(GUARD), GUARD);
const deathT = track(deathKeys(B, GUARD, { end: { wpn: [0.8, -0.1, 0.6] } }), GUARD);

function victory(t: number): Pose {
  // the hourglass turns slowly in her palm, a gentle sway
  const a = t * Math.PI * 2;
  return offset(GUARD, {
    handR: [0.12, 0.24, 0.12],
    wpn: [Math.sin(a) * 1.0, Math.cos(a) * 0.3 - 0.3, 0],
    flip: Math.cos(a) < 0 ? 1 : 0,
    handL: [-0.06, 0.22, 0.14],
    roll: 2 * S(t), headPitch: -8,
    glow: 0.5 + 0.3 * S(t * 2),
  });
}

const RAW: Record<string, AnimSpec> = {
  idle: { frames: 12, loop: true, pose: idle, dur: 2 },
  run: { frames: 12, loop: true, pose: run, travel: 2.0, dur: 0.48 },
  attack: { frames: 14, loop: false, pose: atk, dur: 0.75 },
  cast: { frames: 16, loop: false, pose: castT, dur: 1.0 },
  special: { frames: 22, loop: false, pose: specT, dur: 1.8 },
  hit: { frames: 6, loop: false, pose: hitT, dur: 0.22 },
  death: { frames: 18, loop: false, pose: deathT, dur: 0.9 },
  victory: { frames: 16, loop: true, pose: victory, dur: 2 },
};
export const ANIMS = withSecondary(B, RAW);
export const CELL = { w: 210, h: 220, ax: 105, ay: 156 };
export const PPU = 50;

const art: HeroArt = { INK, PPU, CELL, STRIDE, ANIMS, draw };
export default art;
