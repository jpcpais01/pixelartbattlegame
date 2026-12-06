/**
 * Zahra Dunewind, hand-drawn. A desert skirmisher: deep brown skin, a sand
 * headwrap whose long tail streams behind her and a teal face veil, kohl-dark
 * eyes, a cropped saffron vest over a white wrap, wide indigo trousers bound at
 * the ankle, gold bangles and coin belt, a scimitar at the hip, a quiver of
 * javelins on her back and one in hand, tipped in polished bronze.
 */
import { Canvas, mat, hex, add, mul, norm, cross, type V3 } from './core';
import { track, offset, E, type Pose } from './anim';
import { HUMAN, basePose, solve as solveH, n1, legs, arm, head, hpt, cpt, ppt, flow, strand, smear, facing, idleAnim, runAnim, hitKeys, deathKeys, withSecondary, trailOf, type Body, type AnimSpec, type HeroArt } from './humanoid';

export const INK = hex('#140c08');
export const M = {
  wrap: mat(['#4a3a24', '#7a6440', '#b09464', '#d8c090', '#f6e8c4'], 'cloth'),
  veil: mat(['#06323a', '#0c5560', '#16808a', '#36aab0', '#7ad8d6'], 'cloth'),
  vest: mat(['#4a1e04', '#8a3c0c', '#c46a1a', '#e8983a', '#ffc87a'], 'cloth'),
  shirt: mat(['#6a6258', '#9a9284', '#c8c0b0', '#e6e0d2', '#ffffff'], 'cloth'),
  pants: mat(['#120e2a', '#201a4a', '#30286c', '#48408e', '#6a62b0'], 'cloth'),
  skin: mat(['#24120a', '#4a2a18', '#76482a', '#9c6a44', '#c08c64'], 'soft', { ink: hex('#100804') }),
  gold: mat(['#4a2c06', '#8a5e10', '#c8962a', '#f0c85a', '#fff0b0'], 'metal'),
  bronze: mat(['#3a1e0c', '#6a3a18', '#a8642e', '#dc9a5a', '#ffd8a8'], 'metal'),
  shaft: mat(['#2a1a0e', '#4a3018', '#6c4a26', '#8e6838', '#b08a52'], 'soft'),
  steel: mat(['#2a2e36', '#4a505c', '#7a828e', '#b4bcc6', '#eef2f8'], 'metal'),
  leather: mat(['#1e120a', '#3a2414', '#5a3a20', '#7a5630', '#9a7448'], 'soft'),
  eye: mat(['#0a0604', '#160e08', '#24180e', '#f6c24a', '#ffffff'], 'flat', { tone: 0 }),
  smear: mat(['#c8962a', '#f0c85a', '#fff0b0', '#ffffff', '#ffffff'], 'flat', { tone: 2, emis: 0.7 }),
};

const B: Body = { ...HUMAN, shoulder: 0.17, hip: 0.09, thigh: 0.28, shin: 0.29, torso: 0.29, stance: 0.12, upper: 0.2, fore: 0.19 };
const ANKLE = B.ankle;
const PEL = 0.6;

// a light skirmisher's stance: javelin cocked at the shoulder, left hand forward to sight
export const BASE: Pose = basePose(B, {
  pelvis: [0, PEL, 0],
  lean: 5,
  headPitch: -4,
  twist: -10, hipYaw: -8, headYaw: 10,
  handR: [-0.2, 1.0, -0.04],
  handL: [0.16, 0.86, 0.26],
  footR: [-0.13, ANKLE, -0.08],
  footL: [0.12, ANKLE, 0.12],
  wpn: [0.12, 0.75, 0.55],
  thrown: 0,
  cape: 0.2, hair: 0.3,
});

const solve = (p: Pose) => {
  const r = solveH(B, p);
  return { ...r, tip: add(r.haR, mul(r.wpn, 0.6)) };
};

export function draw(cv: Canvas, p: Pose, o: { t?: number; trail?: V3[] } = {}): Record<string, V3> {
  const r = solve(p);
  const t = o.t ?? 0;
  const back = mul(r.fwd, -1);
  // ---- quiver of javelins across the back
  const q0 = cpt(r, 0.12, -0.14, -0.15), q1 = cpt(r, -0.1, 0.22, -0.16);
  cv.capsule('quiver', M.leather, q0, q1, 0.05, 0.045, { bias: -0.02 });
  for (let i = 0; i < 3; i++) {
    const a = add(q1, cpt(r, (i - 1) * 0.03, 0, 0).map((v, k) => v - r.chest[k]) as V3);
    const tipq = add(a, mul(norm(add(add(r.up, mul(r.right, 0.35)), mul(back, 0.1))), 0.22 + i * 0.03));
    cv.capsule('qj' + i, M.shaft, a, tipq, 0.012, 0.012, { bias: -0.025 });
    cv.capsule('qt' + i, M.bronze, tipq, add(tipq, mul(norm(add(r.up, mul(r.right, 0.35))), 0.06)), 0.018, 0.004, { bias: -0.025 });
  }
  // ---- headwrap tail streaming
  const wroot = hpt(r, 0, 0.04, -0.1);
  const tail = flow(r, p, wroot, { len: 0.42, n: 5, dir: add(back, [0, -0.8, 0]), back: 1.1, grav: 0.8, side: 0.5, wave: 0.35, t, stiff: 0.45 });
  strand(cv, 'wrapTail', M.wrap, tail, 0.06, 0.03, { bias: -0.03 });
  // ---- legs: wide trousers gathered at the ankle, bare feet in sandals
  legs(cv, r, p, { thigh: M.pants, shin: M.pants, boot: M.leather, cuff: M.gold, rT: 0.088, rS: 0.075, rB: [0.048, 0.04, 0.1] });
  // ---- hips: coin belt, sash ends
  cv.ellipsoid('pelvis', M.pants, add(r.pelvis, [0, -0.01, 0]), [0.14, 0.11, 0.12], r.Rp);
  cv.ellipsoid('sash', M.veil, ppt(r, p, 0, 0.07, 0), [0.145, 0.04, 0.125], r.Rp, { bias: 0.012 });
  for (let i = 0; i < 7; i++) {
    const a = -1.2 + i * 0.4;
    cv.ellipsoid('coin' + i, M.gold, ppt(r, p, Math.sin(a) * 0.15, 0.02, Math.cos(a) * 0.13), [0.018, 0.022, 0.012], r.Rp, { bias: 0.03 });
  }
  const st = flow(r, p, ppt(r, p, 0.1, 0.06, 0.1), { len: 0.26, n: 3, dir: [0, -1, 0], back: 0.8, grav: 1, side: 0.5, wave: 0.3, t, stiff: 0.4 });
  strand(cv, 'sashEnd', M.veil, st, 0.035, 0.03, { bias: 0.01 });
  // scimitar at the left hip
  const hilt = ppt(r, p, 0.16, 0.02, 0.02);
  const sd = norm(add(add(back, [0, -0.9, 0]), mul(r.right, -0.2)));
  cv.capsule('scabbard', M.leather, hilt, add(add(hilt, mul(sd, 0.4)), mul(r.fwd, 0.06)), 0.03, 0.02, { bias: -0.01 });
  cv.capsule('hilt', M.gold, hilt, add(hilt, mul(sd, -0.1)), 0.02, 0.02, { bias: 0.0 });
  // ---- torso: white wrap, cropped vest, bare midriff
  cv.ellipsoid('waist', M.skin, cpt(r, 0, -0.15, 0), [0.11, 0.09, 0.09], r.Rc);
  cv.ellipsoid('chest', M.shirt, r.chest, [0.15, 0.14, 0.115], r.Rc);
  for (const sx of [-1, 1]) cv.poly('vest' + sx, M.vest, [cpt(r, sx * 0.04, 0.14, 0.11), cpt(r, sx * 0.17, 0.13, 0.0), cpt(r, sx * 0.16, -0.08, 0.0), cpt(r, sx * 0.06, -0.09, 0.12)], { back: M.vest, bias: 0.008 });
  cv.ellipsoid('vestBack', M.vest, cpt(r, 0, 0.0, -0.05), [0.155, 0.13, 0.08], r.Rc, { bias: 0.002 });
  for (const sx of [-1, 1]) cv.capsule('trim' + sx, M.gold, cpt(r, sx * 0.04, 0.14, 0.12), cpt(r, sx * 0.06, -0.09, 0.125), 0.01, 0.01, { decal: true, bias: 0.03 });
  // ---- head: headwrap dome, veil over the lower face, kohl eyes
  head(cv, r, { skin: M.skin, eye: M.eye, r: [0.125, 0.135, 0.13], eyeY: 0.02, eyeX: 0.05, eyeArt: ['XX'], eyeTone: 0 });
  cv.ellipsoid('wrapHead', M.wrap, hpt(r, 0, 0.05, -0.02), [0.145, 0.12, 0.145], r.Rh, { clipBelow: -0.01 });
  cv.ellipsoid('wrapBand', M.wrap, hpt(r, 0, 0.045, 0.02), [0.14, 0.03, 0.135], r.Rh, { bias: 0.01, clipBelow: -0.5 });
  const hf = r.Rh[2];
  if (facing(cv, hf) > -0.25) {
    cv.ellipsoid('veil', M.veil, hpt(r, 0, -0.055, 0.04), [0.13, 0.07, 0.12], r.Rh, { bias: 0.012 });
    cv.ellipsoid('gem', M.gold, hpt(r, 0, 0.06, 0.14), [0.02, 0.02, 0.012], r.Rh, { bias: 0.03 });
  }
  // ---- arms: bangles, wrapped right hand
  for (const s of ['R', 'L'] as const) {
    arm(cv, r, s, { upper: M.skin, fore: M.skin, hand: M.leather, rU: 0.045, rF: 0.042, rH: 0.042, foreEnd: 0.04 });
    const el = s === 'R' ? r.elR : r.elL, ha = s === 'R' ? r.haR : r.haL;
    for (const k of [0.6, 0.72]) cv.ellipsoid('bangle' + s + k, M.gold, add(el, mul(add(ha, mul(el, -1)), k)), [0.045, 0.045, 0.045], r.Rc, { bias: 0.012 });
    cv.ellipsoid('pad' + s, M.vest, add(s === 'R' ? r.shR : r.shL, [0, 0.01, 0]), [0.06, 0.05, 0.06], r.Rc, { bias: 0.01 });
  }
  // ---- the javelin in hand (gone for a beat after the throw)
  if (n1(p, 'thrown') < 0.5) {
    const w = r.wpn;
    const a = add(r.haR, mul(w, -0.5)), b = add(r.haR, mul(w, 0.5));
    cv.capsule('jav', M.shaft, a, b, 0.016, 0.016, { bias: 0.02 });
    const side = norm(cross(w, Math.abs(w[1]) > 0.9 ? r.fwd : [0, 1, 0]));
    cv.poly('javTip', M.bronze, [add(b, mul(side, 0.03)), add(b, mul(w, 0.13)), add(b, mul(side, -0.03))], { bias: 0.022 });
    cv.capsule('javWrap', M.veil, add(r.haR, mul(w, -0.05)), add(r.haR, mul(w, 0.05)), 0.02, 0.02, { bias: 0.024 });
  }
  if (o.trail && n1(p, 'smear') > 0.05) smear(cv, M.smear, r.chest, o.trail, n1(p, 'smear'), 0.65);
  return { handR: r.haR, handL: r.haL, head: r.head, chest: r.chest, tip: r.tip, footR: r.anR, footL: r.anL };
}

// ------------------------------------------------------------------ animation
const S = (t: number) => Math.sin(t * Math.PI * 2);
const GUARD = BASE;
export const STRIDE = 0.62;

const idle = idleAnim(GUARD, { breath: 1.1, sway: 1.3, extra: (t) => ({ wpn: [0, 0.04 * S(t + 0.25), 0], hair: 0.3 + 0.1 * S(t) }) });
const run = runAnim(B, { ...GUARD, twist: 0, hipYaw: 0, headYaw: 0, handR: [-0.22, 0.86, 0.0], wpn: [0.1, 0.1, 1] }, {
  stride: STRIDE, lift: 0.12, lean: 14, bob: 0.028, swing: 0.12,
  hands: () => ({ handL: [-0.04, -0.14, -0.2] }),
});

// a whip-fast overhand throw
const THROW: Pose = { twist: 24, hipYaw: 10, lean: 16, handR: [-0.1, 1.0, 0.48], wpn: [0.02, -0.05, 1], handL: [0.24, 0.74, -0.06], footL: [0.12, ANKLE, 0.22], headYaw: -8 };
const atk = track([
  { t: 0, p: {} },
  { t: 0.32, p: { twist: -34, hipYaw: -14, lean: 0, handR: [-0.26, 1.18, -0.26], wpn: [0.02, 0.25, 1], handL: [0.12, 0.96, 0.34], headYaw: 22 }, e: E.out },
  { t: 0.46, p: { ...THROW, smear: 1 }, e: E.in3 },
  { t: 0.5, p: { ...THROW, thrown: 1, smear: 0.6 }, e: E.lin },
  { t: 0.7, p: { ...THROW, twist: 12, lean: 10, thrown: 1, handR: [-0.18, 0.9, 0.32], smear: 0 }, e: E.out },
  { t: 0.86, p: { thrown: 0 }, e: E.inOut },
  { t: 1, p: {}, e: E.inOut },
], GUARD);

// sandstorm volley: three snap throws in a fan
const castT = track([
  { t: 0, p: {} },
  { t: 0.22, p: { twist: -30, hipYaw: -10, handR: [-0.26, 1.16, -0.22], wpn: [0.2, 0.2, 1], handL: [0.14, 0.9, 0.3], headYaw: 18 }, e: E.out },
  { t: 0.32, p: { ...THROW, twist: 10, hipYaw: 20, wpn: [0.5, -0.05, 1], smear: 1 }, e: E.in3 },
  { t: 0.36, p: { twist: -24, hipYaw: -6, handR: [-0.26, 1.14, -0.2], wpn: [0, 0.2, 1], handL: [0.14, 0.9, 0.3] }, e: E.out },
  { t: 0.46, p: { ...THROW, smear: 1 }, e: E.in3 },
  { t: 0.5, p: { twist: -24, hipYaw: -6, handR: [-0.26, 1.14, -0.2], wpn: [-0.2, 0.2, 1], handL: [0.14, 0.9, 0.3] }, e: E.out },
  { t: 0.6, p: { ...THROW, twist: 34, hipYaw: 0, wpn: [-0.5, -0.05, 1], smear: 1 }, e: E.in3 },
  { t: 0.66, p: { ...THROW, twist: 30, thrown: 1, smear: 0.3 }, e: E.lin },
  { t: 0.86, p: { thrown: 0 }, e: E.inOut },
  { t: 1, p: {}, e: E.inOut },
], GUARD);

// dune collapse: leap, drive the javelin into the sand with both hands
const specT = track([
  { t: 0, p: {} },
  { t: 0.3, p: { pelvis: [0, PEL + 0.22, -0.04], lean: -10, twist: 0, hipYaw: 0, headYaw: 0, handR: [-0.08, 1.5, 0.06], handL: [0.08, 1.46, 0.06], wpn: [0, -1, 0.15], footR: [-0.14, ANKLE + 0.2, -0.12], footL: [0.12, ANKLE + 0.28, 0.06] }, e: E.out },
  { t: 0.52, p: { pelvis: [0, PEL + 0.26, 0.02], lean: -4, twist: 0, hipYaw: 0, headYaw: 0, handR: [-0.06, 1.54, 0.1], handL: [0.06, 1.5, 0.1], wpn: [0, -1, 0.1], footR: [-0.14, ANKLE + 0.22, -0.1], footL: [0.12, ANKLE + 0.3, 0.06] }, e: E.inOut },
  { t: 0.6, p: { pelvis: [0, PEL - 0.16, 0.04], lean: 34, twist: 0, hipYaw: 0, headYaw: 0, headPitch: 10, handR: [-0.05, 0.6, 0.36], handL: [0.05, 0.64, 0.34], wpn: [0, -1, 0.05], footR: [-0.18, ANKLE, -0.16], footL: [0.16, ANKLE, 0.16], smear: 1 }, e: E.in3 },
  { t: 0.86, p: { pelvis: [0, PEL - 0.14, 0.04], lean: 30, twist: 0, hipYaw: 0, headYaw: 0, headPitch: 6, handR: [-0.05, 0.62, 0.34], handL: [0.05, 0.66, 0.32], wpn: [0, -1, 0.05], footR: [-0.18, ANKLE, -0.16], footL: [0.16, ANKLE, 0.16] }, e: E.out },
  { t: 1, p: {}, e: E.inOut },
], GUARD);

const hitT = track(hitKeys(GUARD), GUARD);
const deathT = track(deathKeys(B, GUARD, { end: { wpn: [0.8, -0.1, 0.6] } }), GUARD);

function victory(t: number): Pose {
  // twirls the javelin overhead
  const a = t * Math.PI * 2;
  return offset(GUARD, {
    twist: 10, hipYaw: 8, headYaw: -10, lean: -4, headPitch: -12,
    handR: [0.1, 0.34, 0.12],
    wpn: [Math.cos(a) * 1.0 - 0.05, -0.2, Math.sin(a) * 1.0 - 1],
    handL: [-0.04, -0.12, -0.24],
    pelvis: [0, 0.01 * Math.abs(S(t)), 0],
    hair: 0.5,
  });
}

const RAW: Record<string, AnimSpec> = {
  idle: { frames: 12, loop: true, pose: idle, dur: 1.4 },
  run: { frames: 12, loop: true, pose: run, travel: 2.4, dur: 0.44 },
  attack: { frames: 14, loop: false, pose: atk, dur: 0.65 },
  cast: { frames: 18, loop: false, pose: castT, dur: 0.9 },
  special: { frames: 20, loop: false, pose: specT, dur: 1.3 },
  hit: { frames: 6, loop: false, pose: hitT, dur: 0.22 },
  death: { frames: 18, loop: false, pose: deathT, dur: 0.9 },
  victory: { frames: 16, loop: true, pose: victory, dur: 1.4 },
};
export const ANIMS = withSecondary(B, RAW);
export const trail = (spec: AnimSpec, t: number) => trailOf(spec, t, (p) => solve(p).haR, 4, 0.1);
export const CELL = { w: 200, h: 204, ax: 100, ay: 146 };
export const PPU = 50;

const art: HeroArt = { INK, PPU, CELL, STRIDE, ANIMS, draw, trail };
export default art;
