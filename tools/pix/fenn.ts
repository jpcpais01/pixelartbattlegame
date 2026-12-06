/**
 * Fenn Bogwhistle, hand-drawn. A little frog-folk swamp alchemist: lime skin
 * with violet poison spots and a pale belly, huge golden eyes on top of a wide
 * head, a drooping toadstool-cap hat, a patched moss-green coat, a leather
 * bandolier of glowing vials, and a long reed blowpipe.
 */
import { Canvas, mat, hex, add, sub, mul, norm, cross, type V3 } from './core';
import { track, offset, E, type Pose } from './anim';
import { HUMAN, basePose, solve as solveH, n1, legs, arm, hpt, cpt, ppt, flow, strand, facing, idleAnim, runAnim, hitKeys, deathKeys, withSecondary, type Body, type AnimSpec, type HeroArt } from './humanoid';

export const INK = hex('#0c1008');
export const M = {
  skin: mat(['#1e3a0a', '#3a6a12', '#62a01e', '#96cc3a', '#cef07a'], 'soft', { ink: hex('#0c1a04') }),
  belly: mat(['#5a6a30', '#8a9a54', '#bccc80', '#e0eca8', '#fafcd8'], 'soft'),
  spot: mat(['#2a0e3a', '#4a1a6a', '#7a2eaa', '#a85ad8', '#d49aff'], 'soft'),
  coat: mat(['#14200e', '#22361a', '#344e26', '#4a6a36', '#668a4a'], 'cloth'),
  patch: mat(['#3a2410', '#5c3a1c', '#80562e', '#a47844', '#c69a62'], 'cloth'),
  cap: mat(['#3a0c18', '#6a1428', '#a0243a', '#d04a52', '#f08a7a'], 'cloth'),
  capDot: mat(['#8a7a6a', '#c0b4a4', '#e6dccc', '#f8f2e6', '#ffffff'], 'soft'),
  leather: mat(['#1e120a', '#3a2414', '#5a3a20', '#7a5630', '#9a7448'], 'soft'),
  reed: mat(['#3a3010', '#64561e', '#8e7e34', '#b6a654', '#dccc80'], 'soft'),
  vial: mat(['#2a5a10', '#4aa01a', '#8ae03a', '#c8ff7a', '#f4ffd0'], 'metal', { emis: 0.8 }),
  vialP: mat(['#3a1a5a', '#6a2aa0', '#a85ae0', '#d8a8ff', '#f8eaff'], 'metal', { emis: 0.8 }),
  eye: mat(['#3a2a04', '#8a6a0a', '#e8b81a', '#ffe87a', '#ffffff'], 'soft', { emis: 0.25 }),
  pupil: mat(['#000000', '#080604', '#100c08', '#ffffff', '#ffffff'], 'flat', { tone: 0 }),
};

const B: Body = { ...HUMAN, upper: 0.14, fore: 0.135, thigh: 0.15, shin: 0.15, ankle: 0.06, shoulder: 0.15, hip: 0.08, torso: 0.2, neck: 0.1, head: 0.14, stance: 0.11 };
const ANKLE = B.ankle;
const PEL = 0.32;

// a squat crouch, blowpipe held loose in the right hand
export const BASE: Pose = basePose(B, {
  pelvis: [0, PEL, 0],
  lean: 10,
  headPitch: -8,
  handR: [-0.18, 0.4, 0.14],
  handL: [0.17, 0.42, 0.12],
  footR: [-0.12, ANKLE, 0.06],
  footL: [0.13, ANKLE, -0.04],
  wpn: [0.1, 0.85, 0.5],
  cape: 0.15, hair: 0.2,
});

const solve = (p: Pose) => {
  const r = solveH(B, p);
  return { ...r, tip: add(r.haR, mul(r.wpn, 0.42)) };
};

export function draw(cv: Canvas, p: Pose, o: { t?: number } = {}): Record<string, V3> {
  const r = solve(p);
  const glow = n1(p, 'glow');
  const puff = n1(p, 'puff');
  const t = o.t ?? 0;
  const back = mul(r.fwd, -1);
  // ---- coat tails behind
  for (const sx of [-1, 1]) {
    const pts = flow(r, p, ppt(r, p, sx * 0.07, 0.02, -0.09), { len: 0.18, n: 3, dir: add(back, [sx * 0.2, -1, 0]), back: 0.9, grav: 1, side: 0.5, wave: 0.3, t, phase: sx * 0.3, stiff: 0.5 });
    strand(cv, 'tail' + sx, M.coat, pts, 0.05, 0.04, { bias: -0.02 });
  }
  // ---- frog legs: long feet, splayed toes
  legs(cv, r, p, { thigh: M.skin, shin: M.skin, boot: M.skin, rT: 0.07, rS: 0.05, rB: [0.05, 0.03, 0.1] });
  for (const s of ['R', 'L'] as const) {
    const an = s === 'R' ? r.anR : r.anL;
    for (let i = 0; i < 3; i++) {
      const d = norm(add(r.fwd, mul(r.right, (i - 1) * 0.6)));
      cv.capsule('toe' + s + i, M.skin, add(an, [0, -0.04, 0]), add(add(an, [0, -0.045, 0]), mul(d, 0.09)), 0.018, 0.022, { bias: 0.006 });
    }
  }
  cv.ellipsoid('pelvis', M.coat, add(r.pelvis, [0, -0.01, 0]), [0.14, 0.1, 0.12], r.Rp);
  // ---- body: round belly, coat open in front
  cv.ellipsoid('body', M.coat, cpt(r, 0, -0.06, -0.01), [0.17, 0.17, 0.14], r.Rc);
  if (facing(cv, r.fwd) > -0.2) {
    cv.ellipsoid('belly', M.belly, cpt(r, 0, -0.08, 0.06), [0.1, 0.13, 0.1], r.Rc, { bias: 0.005 });
    cv.ellipsoid('patchA', M.patch, cpt(r, 0.12, -0.12, 0.08), [0.04, 0.035, 0.03], r.Rc, { bias: 0.01 });
  }
  // bandolier with vials
  cv.capsule('strap', M.leather, cpt(r, 0.13, 0.08, 0.06), cpt(r, -0.12, -0.16, 0.11), 0.02, 0.02, { bias: 0.015 });
  for (let i = 0; i < 4; i++) {
    const k = 0.15 + i * 0.22;
    const at = add(cpt(r, 0.13, 0.08, 0.08), mul(sub(cpt(r, -0.12, -0.16, 0.13), cpt(r, 0.13, 0.08, 0.08)), k));
    cv.ellipsoid('vial' + i, i % 2 ? M.vialP : M.vial, at, [0.022, 0.032, 0.022], r.Rc, { bias: 0.025 });
  }
  // ---- head: wide and flat, eyes bulging on top, a wide mouth line
  const H = r.head;
  cv.ellipsoid('head', M.skin, H, [0.17, 0.1 + puff * 0.01, 0.15], r.Rh);
  if (puff > 0.05) cv.ellipsoid('cheeks', M.belly, hpt(r, 0, -0.06, 0.06), [0.1 * (0.6 + puff * 0.6), 0.06 * (0.6 + puff * 0.6), 0.08], r.Rh, { bias: 0.01 });
  for (const [x, z] of [[-0.09, 0.04], [0.06, -0.06], [0.11, 0.06]]) cv.ellipsoid('spot' + x, M.spot, hpt(r, x, 0.06, z), [0.03, 0.02, 0.03], r.Rh, { bias: 0.012 });
  const hf = r.Rh[2];
  for (const sx of [-1, 1]) {
    const e = hpt(r, sx * 0.09, 0.085, 0.075);
    cv.ellipsoid('eyeball' + sx, M.eye, e, [0.065, 0.065, 0.06], r.Rh, { bias: 0.03 });
    const pp = hpt(r, sx * 0.095, 0.09, 0.14);
    if (facing(cv, sub(pp, e)) > 0.15) cv.decal('pupil' + sx, M.pupil, pp, ['XX', 'XX'], { X: 0 }, { depthBias: 0.14, noLine: true });
  }
  if (facing(cv, hf) > -0.1) cv.capsule('mouth', M.spot, hpt(r, -0.1, -0.035, 0.11), hpt(r, 0.1, -0.035, 0.11), 0.008, 0.008, { decal: true, bias: 0.03 });
  // toadstool hat, drooping to one side
  const hc = hpt(r, 0.03, 0.13, -0.1);
  cv.ellipsoid('cap', M.cap, hc, [0.12, 0.06, 0.11], r.Rh, { bias: 0.02 });
  cv.ellipsoid('capTop', M.cap, hpt(r, 0.05, 0.17, -0.11), [0.07, 0.045, 0.07], r.Rh, { bias: 0.022 });
  for (const [x, z] of [[-0.06, 0.03], [0.06, -0.02], [0.0, 0.07], [0.08, 0.06], [-0.03, -0.07]]) cv.ellipsoid('dot' + x + z, M.capDot, add(hc, add(mul(r.right, -x), add(mul(hf, z), [0, 0.04, 0]))), [0.02, 0.012, 0.02], r.Rh, { bias: 0.03 });
  // ---- skinny arms
  for (const s of ['R', 'L'] as const) arm(cv, r, s, { upper: M.coat, fore: M.skin, hand: M.skin, rU: 0.04, rF: 0.032, rH: 0.04, foreEnd: 0.03 });
  // ---- reed blowpipe with bound joints
  const w = r.wpn;
  const a = add(r.haR, mul(w, -0.22)), b = add(r.haR, mul(w, 0.42));
  cv.capsule('pipe', M.reed, a, b, 0.018, 0.02, { bias: 0.02 });
  for (const k of [-0.1, 0.1, 0.3]) cv.capsule('bind' + k, M.leather, add(r.haR, mul(w, k)), add(r.haR, mul(w, k + 0.03)), 0.022, 0.022, { bias: 0.022 });
  const side = norm(cross(w, [0, 1, 0]));
  cv.capsule('feather', M.cap, add(b, mul(w, -0.04)), add(add(b, mul(w, -0.14)), mul(side, 0.05)), 0.012, 0.004, { bias: 0.024 });
  if (glow > 0.05) cv.ellipsoid('flask', M.vial, add(r.haL, [0, 0.04, 0]), [0.04 + glow * 0.01, 0.05, 0.04], undefined, { bias: 0.03 });
  return { handR: r.haR, handL: r.haL, head: r.head, chest: r.chest, tip: b, footR: r.anR, footL: r.anL };
}

// ------------------------------------------------------------------ animation
const S = (t: number) => Math.sin(t * Math.PI * 2);
const GUARD = BASE;
export const STRIDE = 0.36;

const idle = idleAnim(GUARD, { breath: 1.6, sway: 1.2, extra: (t) => ({ puff: 0.3 + 0.3 * Math.max(0, S(t * 2)), pelvis: [0, -0.006 * Math.abs(S(t)), 0] }) });
// hoppy scamper
const run = runAnim(B, GUARD, {
  stride: STRIDE, lift: 0.1, lean: 14, bob: 0.04, swing: 0.1,
  hands: () => ({ handR: [0, 0.02, -0.04], handL: [0, 0.0, -0.08] }),
});

// blowpipe to the mouth, cheeks swell, a sharp puff
const PIPE: Pose = { handR: [-0.06, 0.62, 0.24], handL: [0.03, 0.6, 0.38], wpn: [0.02, 0.05, 1], headPitch: 4, lean: 6, twist: -6 };
const atk = track([
  { t: 0, p: {} },
  { t: 0.3, p: { ...PIPE, puff: 0.6 }, e: E.out },
  { t: 0.46, p: { ...PIPE, puff: 1 }, e: E.inOut },
  { t: 0.5, p: { ...PIPE, puff: 0, lean: 2, pelvis: [0, PEL, -0.03] }, e: E.out3 },
  { t: 0.78, p: { ...PIPE, puff: 0 }, e: E.inOut },
  { t: 1, p: {}, e: E.inOut },
], GUARD);

// plague flask: a sidearm lob with the left hand
const castT = track([
  { t: 0, p: {} },
  { t: 0.3, p: { twist: 30, hipYaw: 14, lean: 0, handL: [0.24, 0.5, -0.2], glow: 1, headYaw: -14 }, e: E.out },
  { t: 0.48, p: { twist: -26, hipYaw: -10, lean: 14, handL: [0.06, 0.72, 0.36], glow: 1, footR: [-0.12, ANKLE, 0.14] }, e: E.in3 },
  { t: 0.52, p: { twist: -30, hipYaw: -12, lean: 16, handL: [0.02, 0.76, 0.38], glow: 0, footR: [-0.12, ANKLE, 0.14] }, e: E.lin },
  { t: 0.8, p: { twist: -8, handL: [0.14, 0.5, 0.2] }, e: E.inOut },
  { t: 1, p: {}, e: E.inOut },
], GUARD);

// miasma bloom: hops up, smashes a vial into the ground with both hands
const specT = track([
  { t: 0, p: {} },
  { t: 0.3, p: { pelvis: [0, PEL + 0.12, -0.02], lean: -8, headPitch: -16, handR: [-0.1, 0.8, 0.06], handL: [0.08, 0.82, 0.06], glow: 1, footR: [-0.1, ANKLE + 0.1, -0.02], footL: [0.1, ANKLE + 0.12, 0.02], wpn: [0.4, 0.4, -0.8] }, e: E.out },
  { t: 0.5, p: { pelvis: [0, PEL + 0.16, 0], lean: -10, headPitch: -18, handR: [-0.08, 0.86, 0.06], handL: [0.06, 0.88, 0.06], glow: 1, footR: [-0.1, ANKLE + 0.12, -0.02], footL: [0.1, ANKLE + 0.14, 0.02], wpn: [0.4, 0.4, -0.8] }, e: E.inOut },
  { t: 0.6, p: { pelvis: [0, PEL - 0.1, 0.04], lean: 36, headPitch: 10, handR: [-0.06, 0.06, 0.26], handL: [0.06, 0.06, 0.26], glow: 1, footR: [-0.15, ANKLE, -0.06], footL: [0.15, ANKLE, 0.0], wpn: [0.4, 0.4, -0.8], puff: 1 }, e: E.in3 },
  { t: 0.86, p: { pelvis: [0, PEL - 0.09, 0.03], lean: 32, headPitch: 6, handR: [-0.06, 0.08, 0.24], handL: [0.06, 0.08, 0.24], glow: 0, footR: [-0.15, ANKLE, -0.06], footL: [0.15, ANKLE, 0.0], wpn: [0.4, 0.4, -0.8] }, e: E.out },
  { t: 1, p: {}, e: E.inOut },
], GUARD);

const hitT = track(hitKeys(GUARD, { puff: 1 }), GUARD);
const deathT = track(deathKeys(B, GUARD, { end: { wpn: [0.8, -0.1, 0.6] } }), GUARD);

function victory(t: number): Pose {
  // happy hops, croaking
  const h = Math.max(0, S(t * 2));
  return offset(GUARD, {
    pelvis: [0, 0.07 * h, 0],
    footR: [0, 0.07 * h, 0], footL: [0, 0.07 * h, 0],
    lean: -6, headPitch: -14,
    handL: [0.04, 0.34 * h, 0.0],
    puff: Math.max(0, S(t * 4)),
  });
}

const RAW: Record<string, AnimSpec> = {
  idle: { frames: 12, loop: true, pose: idle, dur: 1.4 },
  run: { frames: 12, loop: true, pose: run, travel: 2.1, dur: 0.4 },
  attack: { frames: 14, loop: false, pose: atk, dur: 0.75 },
  cast: { frames: 16, loop: false, pose: castT, dur: 0.9 },
  special: { frames: 20, loop: false, pose: specT, dur: 1.3 },
  hit: { frames: 6, loop: false, pose: hitT, dur: 0.22 },
  death: { frames: 18, loop: false, pose: deathT, dur: 0.9 },
  victory: { frames: 16, loop: true, pose: victory, dur: 1.2 },
};
export const ANIMS = withSecondary(B, RAW);
export const CELL = { w: 150, h: 140, ax: 75, ay: 106 };
export const PPU = 50;

const art: HeroArt = { INK, PPU, CELL, STRIDE, ANIMS, draw, BUST: 0.7 };
export default art;
