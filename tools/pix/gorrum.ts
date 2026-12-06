/**
 * Gorrum Siegebreaker, hand-drawn. A barrel-chested dwarf siege gunner: a riveted
 * iron helm with brass goggles pushed up, a huge braided copper beard with
 * iron rings, a soot-stained leather apron over chainmail, a hissing steam boiler
 * on his back with a stubby chimney and pressure gauge, heavy iron boots, and a
 * flared brass hand-cannon braced in both arms.
 */
import { Canvas, mat, hex, add, sub, mul, norm, cross, type V3 } from './core';
import { track, offset, E, type Pose } from './anim';
import { HUMAN, basePose, solve as solveH, n1, legs, arm, hpt, cpt, ppt, flow, strand, facing, idleAnim, runAnim, hitKeys, deathKeys, withSecondary, twoHand, type Body, type AnimSpec, type HeroArt } from './humanoid';

export const INK = hex('#0e0a08');
export const M = {
  iron: mat(['#1a1c24', '#323644', '#525868', '#7a8294', '#b0b8c8'], 'metal'),
  mail: mat(['#262a34', '#424858', '#646c7e', '#8c94a6', '#bcc4d4'], 'metal'),
  brass: mat(['#3e2408', '#7a4e14', '#b8822a', '#e6b85a', '#fff0b4'], 'metal'),
  copper: mat(['#3a1406', '#6e2a0e', '#a8461c', '#d8703a', '#f8a06a'], 'metal'),
  leather: mat(['#1e120a', '#3a2414', '#5a3a20', '#7a5630', '#9a7448'], 'soft'),
  apron: mat(['#1a100a', '#2e1e14', '#46301e', '#5e442c', '#7a5c40'], 'cloth'),
  skin: mat(['#5a3424', '#9a6044', '#d0926c', '#eab694', '#fcd8bc'], 'soft', { ink: hex('#2a140c') }),
  beard: mat(['#3a1004', '#6a200a', '#a03c14', '#d4642a', '#f49450'], 'soft'),
  glass: mat(['#2a6a8a', '#4aa8d0', '#8ae0ff', '#d8f8ff', '#ffffff'], 'metal', { emis: 0.4 }),
  fire: mat(['#a01a08', '#ff4a1a', '#ff8a2a', '#ffc85a', '#fff0b0'], 'flat', { tone: 2, emis: 1 }),
  eye: mat(['#0a0604', '#140c08', '#20140c', '#ffe08a', '#ffffff'], 'flat', { tone: 0 }),
};

const B: Body = { ...HUMAN, upper: 0.19, fore: 0.18, thigh: 0.19, shin: 0.19, ankle: 0.08, shoulder: 0.25, hip: 0.12, torso: 0.3, neck: 0.13, head: 0.15, stance: 0.15 };
const ANKLE = B.ankle;
const PEL = 0.42;

// cannon braced at the hip, muzzle toward the foe
export const BASE: Pose = basePose(B, {
  pelvis: [0, PEL, 0],
  lean: 8,
  headPitch: -10,
  twist: -10, hipYaw: -6, headYaw: 8,
  handR: [-0.2, 0.6, 0.0],
  footR: [-0.16, ANKLE, -0.06],
  footL: [0.16, ANKLE, 0.08],
  wpn: [0.1, 0.12, 1],
  grip: 1, gripAt: 0.32,
  cape: 0.1, hair: 0.1,
});

function solve(p: Pose) {
  const r = solveH(B, twoHand(p, 0.32, [0.02, -0.03, 0]));
  return { ...r, muzzle: add(r.haR, mul(r.wpn, 0.72)) };
}

export function draw(cv: Canvas, p: Pose, o: { t?: number } = {}): Record<string, V3> {
  const r = solve(p);
  const glow = n1(p, 'glow');
  const t = o.t ?? 0;
  const back = mul(r.fwd, -1);
  // ---- steam boiler on the back
  const bc = cpt(r, 0, 0.0, -0.22);
  cv.capsule('boiler', M.copper, add(bc, [0, -0.14, 0]), add(bc, [0, 0.14, 0]), 0.13, 0.13, { bias: -0.03 });
  for (const y of [-0.1, 0.0, 0.1]) cv.ellipsoid('hoop' + y, M.iron, add(bc, [0, y, 0]), [0.135, 0.02, 0.135], r.Rc, { bias: -0.028 });
  cv.capsule('chimney', M.iron, add(bc, add([0, 0.12, 0], mul(r.right, 0.06))), add(bc, add([0, 0.32, 0], mul(r.right, 0.07))), 0.035, 0.04, { bias: -0.026 });
  cv.ellipsoid('chimTop', M.iron, add(bc, add([0, 0.32, 0], mul(r.right, 0.07))), [0.05, 0.02, 0.05], r.Rc, { bias: -0.024 });
  if (facing(cv, back) > -0.2) {
    cv.ellipsoid('gauge', M.brass, add(bc, add(mul(back, 0.13), [0, 0.05, 0])), [0.04, 0.04, 0.015], r.Rc, { bias: -0.01 });
    cv.decal('needle', M.fire, add(bc, add(mul(back, 0.15), [0, 0.05, 0])), ['X'], { X: 2 }, { depthBias: 0.05, noLine: true });
  }
  cv.capsule('pipe', M.brass, add(bc, add(mul(r.right, -0.12), [0, 0.06, 0])), cpt(r, -0.2, 0.12, 0.02), 0.018, 0.018, { bias: -0.01 });
  // ---- stumpy legs, iron boots
  legs(cv, r, p, { thigh: M.leather, shin: M.iron, boot: M.iron, rT: 0.1, rS: 0.085, rB: [0.08, 0.06, 0.13] });
  cv.ellipsoid('pelvis', M.mail, add(r.pelvis, [0, -0.01, 0]), [0.19, 0.12, 0.15], r.Rp);
  // ---- barrel torso: mail, apron, belt
  cv.ellipsoid('belly', M.mail, cpt(r, 0, -0.14, 0.02), [0.22, 0.16, 0.19], r.Rc);
  cv.ellipsoid('chest', M.mail, r.chest, [0.24, 0.17, 0.18], r.Rc);
  if (facing(cv, r.fwd) > -0.2) cv.poly('apron', M.apron, [cpt(r, -0.13, 0.06, 0.15), cpt(r, 0.13, 0.06, 0.15), ppt(r, p, 0.15, -0.2, 0.16), ppt(r, p, -0.15, -0.2, 0.16)], { bias: 0.01 });
  cv.ellipsoid('belt', M.leather, ppt(r, p, 0, 0.08, 0), [0.21, 0.045, 0.18], r.Rp, { bias: 0.016 });
  cv.ellipsoid('buckle', M.brass, ppt(r, p, 0, 0.08, 0.18), [0.045, 0.04, 0.02], r.Rp, { bias: 0.03 });
  for (const sx of [-1, 1]) cv.capsule('strap' + sx, M.leather, cpt(r, sx * 0.13, 0.15, 0.1), cpt(r, sx * 0.13, 0.15, -0.14), 0.025, 0.025, { bias: 0.012 });
  // ---- head: helm, goggles, nose, huge braided beard
  cv.ellipsoid('head', M.skin, r.head, [0.13, 0.13, 0.13], r.Rh);
  cv.ellipsoid('helm', M.iron, hpt(r, 0, 0.05, -0.01), [0.145, 0.11, 0.145], r.Rh, { clipBelow: -0.02, bias: 0.006 });
  cv.ellipsoid('helmRim', M.iron, hpt(r, 0, 0.03, 0.0), [0.155, 0.025, 0.155], r.Rh, { bias: 0.01 });
  for (let i = 0; i < 5; i++) cv.decal('rivet' + i, M.brass, hpt(r, -0.1 + i * 0.05, 0.03, 0.14 - Math.abs(i - 2) * 0.02), ['X'], { X: 3 }, { depthBias: 0.05, noLine: true });
  const hf = r.Rh[2];
  if (facing(cv, hf) > -0.25) {
    for (const sx of [-1, 1]) {
      cv.ellipsoid('goggle' + sx, M.brass, hpt(r, sx * 0.055, 0.09, 0.1), [0.04, 0.035, 0.03], r.Rh, { bias: 0.02 });
      cv.ellipsoid('lens' + sx, M.glass, hpt(r, sx * 0.055, 0.09, 0.125), [0.025, 0.022, 0.012], r.Rh, { bias: 0.03 });
    }
    cv.ellipsoid('nose', M.skin, hpt(r, 0, -0.005, 0.13), [0.04, 0.035, 0.035], r.Rh, { bias: 0.02 });
    for (const sx of [-1, 1]) cv.decal('eye' + sx, M.eye, hpt(r, sx * 0.05, 0.025, 0.12), ['X'], { X: 0 }, { depthBias: 0.06, noLine: true });
    cv.ellipsoid('stache', M.beard, hpt(r, 0, -0.04, 0.12), [0.09, 0.025, 0.04], r.Rh, { bias: 0.024 });
  }
  cv.ellipsoid('beard', M.beard, hpt(r, 0, -0.1, 0.07), [0.13, 0.1, 0.1], r.Rh, { bias: 0.014 });
  for (const sx of [-1, 0, 1]) {
    const root = hpt(r, sx * 0.07, -0.16, 0.1);
    const br = flow(r, p, root, { len: 0.2 - Math.abs(sx) * 0.05, n: 3, dir: add([0, -1, 0], mul(r.fwd, 0.4)), back: -0.3, grav: 1, side: 0.3, wave: 0.2, t, phase: sx, stiff: 0.6 });
    strand(cv, 'braid' + sx, M.beard, br, 0.04, 0.025, { bias: 0.016 });
    cv.ellipsoid('ring' + sx, M.iron, br[br.length - 1], [0.03, 0.025, 0.03], r.Rh, { bias: 0.02 });
  }
  // ---- arms: thick, bracers
  for (const s of ['R', 'L'] as const) {
    arm(cv, r, s, { upper: M.mail, fore: M.skin, hand: M.leather, rU: 0.07, rF: 0.062, rH: 0.055, foreEnd: 0.055 });
    const el = s === 'R' ? r.elR : r.elL, ha = s === 'R' ? r.haR : r.haL;
    cv.capsule('bracer' + s, M.leather, add(el, mul(sub(ha, el), 0.4)), add(el, mul(sub(ha, el), 0.85)), 0.068, 0.064, { bias: 0.01 });
    cv.ellipsoid('pauldron' + s, M.iron, add(s === 'R' ? r.shR : r.shL, [0, 0.03, 0]), [0.1, 0.07, 0.1], r.Rc, { bias: 0.014 });
  }
  // ---- the hand-cannon: wooden stock, banded brass barrel, flared muzzle
  const w = r.wpn, ha = r.haR;
  const side = norm(cross(w, Math.abs(w[1]) > 0.9 ? r.fwd : [0, 1, 0]));
  cv.capsule('stock', M.leather, add(ha, mul(w, -0.24)), add(ha, mul(w, 0.08)), 0.05, 0.045, { bias: 0.02 });
  cv.capsule('barrel', M.brass, add(ha, mul(w, 0.06)), add(ha, mul(w, 0.66)), 0.055, 0.06, { bias: 0.022 });
  for (const k of [0.16, 0.36, 0.56]) cv.capsule('band' + k, M.iron, add(ha, mul(w, k)), add(ha, mul(w, k + 0.04)), 0.062, 0.062, { bias: 0.024 });
  cv.capsule('flare', M.brass, add(ha, mul(w, 0.64)), add(ha, mul(w, 0.74)), 0.07, 0.09, { bias: 0.024 });
  cv.capsule('sight', M.iron, add(add(ha, mul(w, 0.5)), mul(side, 0.0)), add(add(ha, mul(w, 0.5)), mul(norm(cross(side, w)), 0.08)), 0.012, 0.012, { bias: 0.026 });
  if (glow > 0.3) cv.ellipsoid('muzzleFire', M.fire, add(r.muzzle, mul(w, 0.08)), [0.08 * glow, 0.08 * glow, 0.08 * glow], undefined, { bias: 0.04, noLine: true });
  return { handR: r.haR, handL: r.haL, head: r.head, chest: r.chest, tip: r.muzzle, chimney: add(bc, add([0, 0.34, 0], mul(r.right, 0.07))), footR: r.anR, footL: r.anL };
}

// ------------------------------------------------------------------ animation
const S = (t: number) => Math.sin(t * Math.PI * 2);
const GUARD = BASE;
export const STRIDE = 0.38;

const idle = idleAnim(GUARD, { breath: 1.5, sway: 0.9, extra: (t) => ({ wpn: [0, 0.03 * S(t), 0] }) });
const run = runAnim(B, { ...GUARD, twist: 0, hipYaw: 0, headYaw: 0, wpn: [0.3, 0.5, 0.8] }, {
  stride: STRIDE, lift: 0.08, lean: 12, bob: 0.04, swing: 0.06,
  extra: (sw) => ({ roll: 5 * sw }),
});

// shoulder the cannon, boom, a hard recoil step back
const AIM: Pose = { handR: [-0.12, 0.84, 0.06], wpn: [0.04, 0.05, 1], twist: -20, hipYaw: -10, headYaw: 14, headPitch: 0, lean: 4 };
const atk = track([
  { t: 0, p: {} },
  { t: 0.3, p: { ...AIM }, e: E.out },
  { t: 0.48, p: { ...AIM, glow: 0.2 }, e: E.inOut },
  { t: 0.5, p: { ...AIM, handR: [-0.12, 0.88, -0.08], wpn: [0.04, 0.3, 1], lean: -10, pelvis: [0, PEL, -0.06], glow: 1 }, e: E.out3 },
  { t: 0.62, p: { ...AIM, handR: [-0.12, 0.86, -0.04], wpn: [0.04, 0.2, 1], lean: -6, pelvis: [0, PEL, -0.05], glow: 0.3 }, e: E.out },
  { t: 1, p: {}, e: E.inOut },
], GUARD);

// mortar volley: barrel pointed skyward, three thumping shots
const UP: Pose = { handR: [-0.12, 0.7, 0.0], wpn: [0.05, 0.85, 0.5], twist: -6, lean: -6, headPitch: -18 };
const castT = track([
  { t: 0, p: {} },
  { t: 0.24, p: { ...UP }, e: E.out },
  { t: 0.3, p: { ...UP, glow: 1, pelvis: [0, PEL - 0.03, -0.02] }, e: E.out3 },
  { t: 0.38, p: { ...UP, glow: 0 }, e: E.out },
  { t: 0.44, p: { ...UP, glow: 1, pelvis: [0, PEL - 0.03, -0.02], wpn: [0.2, 0.85, 0.5] }, e: E.out3 },
  { t: 0.52, p: { ...UP, glow: 0, wpn: [0.2, 0.85, 0.5] }, e: E.out },
  { t: 0.58, p: { ...UP, glow: 1, pelvis: [0, PEL - 0.03, -0.02], wpn: [-0.15, 0.85, 0.5] }, e: E.out3 },
  { t: 0.76, p: { ...UP, glow: 0, wpn: [-0.15, 0.85, 0.5] }, e: E.out },
  { t: 1, p: {}, e: E.inOut },
], GUARD);

// siege cannon: digs his heels in, boiler roaring, one colossal blast that skids him back
const BRACE: Pose = { handR: [-0.1, 0.72, 0.1], wpn: [0, 0.02, 1], twist: 0, hipYaw: 0, headYaw: 0, lean: 18, headPitch: 4, pelvis: [0, PEL - 0.08, 0], footR: [-0.2, ANKLE, -0.2], footL: [0.2, ANKLE, 0.12] };
const specT = track([
  { t: 0, p: {} },
  { t: 0.3, p: { ...BRACE, glow: 0.3 }, e: E.out },
  { t: 0.55, p: { ...BRACE, glow: 0.6, pelvis: [0, PEL - 0.1, 0.02] }, e: E.inOut },
  { t: 0.6, p: { ...BRACE, glow: 1, lean: -14, headPitch: -10, handR: [-0.1, 0.84, -0.06], wpn: [0, 0.35, 1], pelvis: [0, PEL - 0.04, -0.14] }, e: E.out3 },
  { t: 0.86, p: { ...BRACE, glow: 0.2, lean: -4, handR: [-0.1, 0.78, 0.0], wpn: [0, 0.2, 1], pelvis: [0, PEL - 0.06, -0.12] }, e: E.out },
  { t: 1, p: {}, e: E.inOut },
], GUARD);

const hitT = track(hitKeys(GUARD), GUARD);
const deathT = track(deathKeys(B, GUARD, { end: { wpn: [0.8, -0.2, 0.5], grip: 0 } }), GUARD);

function victory(t: number): Pose {
  // cannon raised overhead, a hearty laugh
  const k = Math.abs(S(t * 2));
  return offset(GUARD, {
    twist: 10, hipYaw: 6, headYaw: -8,
    handR: [0.1, 0.62 + 0.03 * k, 0.0],
    wpn: [0.1, 0.9, 0.3],
    lean: -14, headPitch: -20 - 6 * k,
    pelvis: [0, 0.012 * k, 0],
  });
}

const RAW: Record<string, AnimSpec> = {
  idle: { frames: 12, loop: true, pose: idle, dur: 1.8 },
  run: { frames: 12, loop: true, pose: run, travel: 1.9, dur: 0.46 },
  attack: { frames: 14, loop: false, pose: atk, dur: 0.8 },
  cast: { frames: 18, loop: false, pose: castT, dur: 1.0 },
  special: { frames: 20, loop: false, pose: specT, dur: 1.6 },
  hit: { frames: 6, loop: false, pose: hitT, dur: 0.22 },
  death: { frames: 18, loop: false, pose: deathT, dur: 0.9 },
  victory: { frames: 16, loop: true, pose: victory, dur: 1.4 },
};
export const ANIMS = withSecondary(B, RAW);
export const CELL = { w: 210, h: 196, ax: 105, ay: 140 };
export const PPU = 50;

const art: HeroArt = { INK, PPU, CELL, STRIDE, ANIMS, draw };
export default art;
export const BODY = B;
