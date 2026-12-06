/**
 * Drakhar Ashwyrm, hand-drawn. A towering dragon-blooded knight: obsidian
 * scales split by glowing magma seams, a horned draconic head with a long snout
 * and ember eyes, a spined crest down the neck, folded leathery wing-stubs on
 * the back, blackened plate armour with molten trim, a heavy scaled tail, and a
 * colossal greatsword whose edge runs with liquid fire.
 */
import { Canvas, mat, hex, add, sub, mul, norm, cross, type V3 } from './core';
import { track, offset, E, type Pose } from './anim';
import { HUMAN, basePose, solve as solveH, n1, arm, hpt, cpt, ppt, flow, strand, smear, facing, idleAnim, runAnim, hitKeys, deathKeys, withSecondary, twoHand, trailOf, type Body, type AnimSpec, type HeroArt } from './humanoid';

export const INK = hex('#0c0606');
export const M = {
  scale: mat(['#140a0c', '#26121a', '#3a1c24', '#542a30', '#74403e'], 'soft'),
  belly: mat(['#4a2414', '#7a3e20', '#a85e30', '#d08646', '#ecb070'], 'soft'),
  plate: mat(['#16161c', '#2a2a34', '#42424e', '#62626e', '#8e8e9c'], 'metal'),
  magma: mat(['#8a1a04', '#d23a0a', '#ff7a1a', '#ffc04a', '#fff0b0'], 'metal', { emis: 0.85 }),
  horn: mat(['#1a1410', '#342a20', '#54463a', '#7a6a58', '#a8967e'], 'soft'),
  wing: mat(['#2a0a0e', '#4a1218', '#6e1e22', '#962e2c', '#c04a3e'], 'cloth'),
  wingIn: mat(['#1a0608', '#2e0a0e', '#461216', '#5e1c1e', '#7a2a2a'], 'cloth'),
  steel: mat(['#1a1a20', '#34343e', '#56566a', '#84849a', '#c0c0d4'], 'metal'),
  grip: mat(['#1a0e08', '#341c10', '#52301c', '#70482a', '#92643c'], 'soft'),
  eye: mat(['#7a1a04', '#ff5a1a', '#ffb04a', '#fff0a0', '#ffffff'], 'flat', { tone: 2, emis: 1 }),
  smear: mat(['#d23a0a', '#ff7a1a', '#ffc04a', '#fff0b0', '#ffffff'], 'flat', { tone: 2, emis: 0.9 }),
};

const B: Body = { ...HUMAN, upper: 0.25, fore: 0.24, thigh: 0.31, shin: 0.31, ankle: 0.08, shoulder: 0.27, hip: 0.12, torso: 0.36, neck: 0.18, head: 0.13, stance: 0.16 };
const ANKLE = B.ankle;
const PEL = 0.69;

// greatsword resting point-down before him, both hands on the pommel... then raised to guard
export const BASE: Pose = basePose(B, {
  pelvis: [0, PEL, 0],
  lean: 8,
  headPitch: -8,
  twist: -10, hipYaw: -6, headYaw: 8,
  handR: [-0.14, 0.9, 0.3],
  footR: [-0.17, ANKLE, -0.08],
  footL: [0.17, ANKLE, 0.1],
  wpn: [0.25, -0.55, 0.75],
  grip: 1, gripAt: -0.12,
  cape: 0.15, hair: 0.15,
});

function solve(p: Pose) {
  const r = solveH(B, twoHand(p, -0.12, [0, 0, 0]));
  return { ...r, tip: add(r.haR, mul(r.wpn, 1.02)) };
}

export function draw(cv: Canvas, p: Pose, o: { t?: number; trail?: V3[] } = {}): Record<string, V3> {
  const r = solve(p);
  const glow = n1(p, 'glow');
  const t = o.t ?? 0;
  const back = mul(r.fwd, -1);
  const hot = glow > 0.5 ? { ...M.magma, emis: 1 } : M.magma;
  // ---- tail: heavy, swinging behind
  const tr = ppt(r, p, 0, -0.06, -0.14);
  const tail = flow(r, p, tr, { len: 0.75, n: 6, dir: add(back, [0, -0.35, 0]), back: 1.6, grav: 0.5, side: 0.9, wave: 0.3, t: t * 0.8, stiff: 0.6 });
  strand(cv, 'tail', M.scale, tail, 0.09, 0.02, { bias: -0.03 });
  for (let i = 1; i < 5; i++) cv.capsule('tailSpike' + i, M.horn, tail[i], add(tail[i], [0, 0.07 - i * 0.01, 0]), 0.025, 0.005, { bias: -0.028 });
  // ---- folded bat wings: an arm bone up and back, three finger spines fanning down, membrane between
  for (const sx of [-1, 1]) {
    const root = cpt(r, sx * 0.12, 0.12, -0.13);
    const open = glow;
    const elbow = add(add(root, mul(back, 0.14)), add(mul(r.up, 0.24 + open * 0.08), mul(r.right, -sx * (0.12 + open * 0.16))));
    cv.capsule('wingArm' + sx, M.scale, root, elbow, 0.03, 0.022, { bias: -0.02 });
    cv.capsule('wingClaw' + sx, M.horn, elbow, add(elbow, add(mul(r.up, 0.06), mul(r.right, -sx * 0.02))), 0.016, 0.004, { bias: -0.018 });
    const tips: V3[] = [0, 1, 2].map((i) => add(elbow, add(add(mul(r.up, -0.16 - i * 0.1), mul(back, 0.1 - i * 0.03)), mul(r.right, -sx * (0.16 + open * 0.14 - i * 0.07)))));
    let prev = elbow;
    tips.forEach((tp, i) => {
      cv.capsule('wingF' + sx + i, M.scale, elbow, tp, 0.014, 0.006, { bias: -0.021 });
      const anchor = i === 0 ? elbow : tips[i - 1];
      const mid = mul(add(anchor, tp), 0.5);
      const dip = add(mid, mul(r.up, 0.03));
      cv.poly('mem' + sx + i, M.wing, [elbow, anchor, dip, tp], { back: M.wingIn, bias: -0.024 });
      prev = tp;
    });
    cv.poly('memRoot' + sx, M.wing, [root, elbow, tips[2], add(root, mul(r.up, -0.16))], { back: M.wingIn, bias: -0.025 });
    void prev;
  }
  // ---- legs: armoured thighs, scaled shins, clawed feet
  for (const s of ['R', 'L'] as const) {
    const hip = s === 'R' ? r.hipR : r.hipL, kn = s === 'R' ? r.knR : r.knL, an = s === 'R' ? r.anR : r.anL;
    cv.capsule('thigh' + s, M.plate, hip, kn, 0.11, 0.095);
    cv.ellipsoid('knee' + s, M.plate, kn, [0.08, 0.075, 0.08], r.Rp, { bias: 0.008 });
    cv.capsule('shin' + s, M.scale, kn, an, 0.08, 0.065);
    cv.capsule('greave' + s, M.plate, add(kn, mul(sub(an, kn), 0.15)), add(kn, mul(sub(an, kn), 0.75)), 0.085, 0.075, { bias: 0.006 });
    const toe = n1(p, s === 'R' ? 'toeR' : 'toeL');
    const ff = norm(add(r.fwd, [0, -toe / 200, 0]));
    cv.ellipsoid('foot' + s, M.scale, add(an, add(mul(ff, 0.06), [0, -0.035, 0])), [0.08, 0.045, 0.13], r.Rp, { bias: 0.004 });
    for (const k of [-1, 0, 1]) cv.capsule('claw' + s + k, M.horn, add(an, add(mul(ff, 0.15), add(mul(r.right, k * 0.04), [0, -0.04, 0]))), add(an, add(mul(ff, 0.21), add(mul(r.right, k * 0.05), [0, -0.06, 0]))), 0.016, 0.006, { bias: 0.01 });
  }
  // ---- hips: plated faulds
  cv.ellipsoid('pelvis', M.scale, add(r.pelvis, [0, -0.01, 0]), [0.2, 0.13, 0.16], r.Rp);
  for (let i = 0; i < 5; i++) {
    const a = -1.1 + i * 0.55;
    cv.ellipsoid('fauld' + i, M.plate, ppt(r, p, Math.sin(a) * 0.19, -0.06, Math.cos(a) * 0.15), [0.08, 0.1, 0.05], r.Rp, { bias: 0.006 + (i % 2) * 0.001 });
  }
  cv.ellipsoid('belt', M.plate, ppt(r, p, 0, 0.07, 0), [0.21, 0.04, 0.17], r.Rp, { bias: 0.014 });
  cv.ellipsoid('beltGem', hot, ppt(r, p, 0, 0.07, 0.17), [0.03, 0.03, 0.02], r.Rp, { bias: 0.03 });
  // ---- torso: breastplate with magma seams, scaled belly peeking
  cv.ellipsoid('waist', M.belly, cpt(r, 0, -0.18, 0.02), [0.17, 0.13, 0.14], r.Rc);
  cv.ellipsoid('chest', M.plate, r.chest, [0.25, 0.21, 0.18], r.Rc);
  if (facing(cv, r.fwd) > -0.15) {
    cv.capsule('seamA', hot, cpt(r, 0, 0.16, 0.16), cpt(r, 0, -0.14, 0.17), 0.012, 0.012, { decal: true, bias: 0.04 });
    for (const sx of [-1, 1]) cv.capsule('seam' + sx, hot, cpt(r, sx * 0.03, 0.02, 0.17), cpt(r, sx * 0.17, -0.06, 0.12), 0.01, 0.008, { decal: true, bias: 0.04 });
  }
  // ---- neck, crest, head
  cv.ellipsoid('neck', M.scale, add(r.neck, apply3(r.Rc, [0, -0.02, 0.02])), [0.1, 0.12, 0.1], r.Rc, { bias: 0.004 });
  for (let i = 0; i < 4; i++) cv.capsule('crest' + i, M.horn, cpt(r, 0, 0.2 + i * 0.05, -0.08 - i * 0.01), cpt(r, 0, 0.26 + i * 0.05, -0.15 - i * 0.01), 0.025, 0.005, { bias: -0.004 });
  const H = r.head;
  cv.ellipsoid('skull', M.scale, H, [0.12, 0.11, 0.13], r.Rh);
  const snout = hpt(r, 0, -0.04, 0.16);
  cv.ellipsoid('snout', M.scale, snout, [0.075, 0.06, 0.11], r.Rh, { bias: 0.008 });
  cv.ellipsoid('jaw', M.belly, hpt(r, 0, -0.08, 0.12), [0.065, 0.03, 0.09], r.Rh, { bias: 0.006 });
  const hf = r.Rh[2];
  if (facing(cv, hf) > -0.2) {
    for (const sx of [-1, 1]) {
      const e = hpt(r, sx * 0.07, 0.02, 0.1);
      cv.decal('eye' + sx, M.eye, e, ['XX'], { X: 2 }, { depthBias: 0.08, noLine: true });
      cv.decal('nostril' + sx, hot, hpt(r, sx * 0.03, -0.01, 0.26), ['X'], { X: 2 }, { depthBias: 0.06, noLine: true });
    }
    cv.ellipsoid('brow', M.scale, hpt(r, 0, 0.05, 0.09), [0.11, 0.03, 0.05], r.Rh, { bias: 0.014 });
  }
  for (const sx of [-1, 1]) {
    const h0 = hpt(r, sx * 0.08, 0.08, -0.02), h1 = hpt(r, sx * 0.13, 0.14, -0.14), h2 = hpt(r, sx * 0.12, 0.2, -0.3);
    cv.capsule('horn' + sx, M.horn, h0, h1, 0.035, 0.026, { bias: 0.01 });
    cv.capsule('hornT' + sx, M.horn, h1, h2, 0.026, 0.006, { bias: 0.01 });
    cv.capsule('frill' + sx, M.wing, hpt(r, sx * 0.11, -0.02, -0.04), hpt(r, sx * 0.2, 0.0, -0.12), 0.02, 0.006, { bias: 0.004 });
  }
  // ---- arms: pauldrons, scaled forearms, gauntlets
  for (const s of ['R', 'L'] as const) {
    arm(cv, r, s, { upper: M.scale, fore: M.plate, hand: M.plate, rU: 0.075, rF: 0.072, rH: 0.06, foreEnd: 0.068 });
    const sh = s === 'R' ? r.shR : r.shL;
    cv.ellipsoid('pauldron' + s, M.plate, add(sh, [0, 0.04, 0]), [0.13, 0.09, 0.13], r.Rc, { bias: 0.016 });
    cv.ellipsoid('pauldronTrim' + s, hot, add(sh, [0, 0.0, 0]), [0.135, 0.016, 0.135], r.Rc, { bias: 0.018 });
    cv.capsule('pSpike' + s, M.horn, add(sh, [0, 0.1, 0]), add(sh, add([0, 0.2, 0], mul(r.right, s === 'R' ? 0.06 : -0.06))), 0.03, 0.006, { bias: 0.02 });
  }
  // ---- greatsword: long grip, flared crossguard, broad blade with a molten edge
  const w = r.wpn, ha = r.haR;
  const s = norm(cross(w, Math.abs(w[1]) > 0.9 ? r.fwd : [0, 1, 0]));
  cv.capsule('swGrip', M.grip, add(ha, mul(w, -0.22)), add(ha, mul(w, 0.04)), 0.026, 0.026, { bias: 0.03 });
  cv.ellipsoid('pommel', hot, add(ha, mul(w, -0.24)), [0.035, 0.035, 0.035], undefined, { bias: 0.032 });
  cv.capsule('guard', M.plate, add(add(ha, mul(w, 0.06)), mul(s, -0.13)), add(add(ha, mul(w, 0.06)), mul(s, 0.13)), 0.03, 0.03, { bias: 0.032 });
  const b0 = add(ha, mul(w, 0.08)), b1 = r.tip;
  cv.poly('blade', M.steel, [add(b0, mul(s, 0.07)), add(add(b1, mul(w, -0.12)), mul(s, 0.06)), b1, add(add(b1, mul(w, -0.12)), mul(s, -0.06)), add(b0, mul(s, -0.07))], { back: M.steel, bias: 0.034 });
  cv.capsule('fuller', M.plate, add(b0, mul(w, 0.04)), add(b1, mul(w, -0.2)), 0.014, 0.012, { bias: 0.036, decal: true });
  for (const k of [-1, 1]) cv.capsule('edge' + k, hot, add(b0, mul(s, k * 0.066)), add(add(b1, mul(w, -0.12)), mul(s, k * 0.058)), 0.01 + glow * 0.006, 0.01, { bias: 0.037 });
  if (o.trail && n1(p, 'smear') > 0.05) smear(cv, M.smear, r.haR, o.trail, n1(p, 'smear'), 0.62);
  return { handR: r.haR, handL: r.haL, head: r.head, chest: r.chest, tip: r.tip, snout, footR: r.anR, footL: r.anL };
}

function apply3(m: [V3, V3, V3], v: V3): V3 { return add(add(mul(m[0], v[0]), mul(m[1], v[1])), mul(m[2], v[2])); }

// ------------------------------------------------------------------ animation
const S = (t: number) => Math.sin(t * Math.PI * 2);
const GUARD = BASE;
export const STRIDE = 0.54;

const idle = idleAnim(GUARD, { breath: 1.5, sway: 0.7, extra: (t) => ({ wpn: [0, 0.03 * S(t + 0.3), 0], glow: 0.25 + 0.25 * S(t) }) });
const run = runAnim(B, { ...GUARD, twist: 0, hipYaw: 0, headYaw: 0, wpn: [0.5, 0.6, -0.6], handR: [-0.24, 0.9, 0.1] }, {
  stride: STRIDE, lift: 0.1, lean: 18, bob: 0.035, swing: 0.04,
  extra: (sw) => ({ roll: -3 * sw }),
});

// overhead chop: up past the shoulder, down in a heavy arc
const atk = track([
  { t: 0, p: {} },
  { t: 0.32, p: { twist: -24, hipYaw: -10, handR: [-0.22, 1.34, -0.04], wpn: [-0.3, 0.6, -0.75], lean: -6, headPitch: -12 }, e: E.out },
  { t: 0.48, p: { twist: 12, hipYaw: 6, handR: [-0.08, 0.86, 0.44], wpn: [0.1, -0.55, 0.85], lean: 22, pelvis: [0, PEL - 0.06, 0.1], footL: [0.17, ANKLE, 0.26], smear: 1, glow: 0.8 }, e: E.in3 },
  { t: 0.58, p: { twist: 14, hipYaw: 8, handR: [-0.06, 0.8, 0.44], wpn: [0.1, -0.7, 0.7], lean: 24, pelvis: [0, PEL - 0.07, 0.1], footL: [0.17, ANKLE, 0.26], smear: 0.3, glow: 0.5 }, e: E.out },
  { t: 0.84, p: { twist: 0, pelvis: [0, PEL - 0.02, 0.03] }, e: E.inOut },
  { t: 1, p: {}, e: E.inOut },
], GUARD);

// magma cleave: a huge two-handed horizontal sweep
const castT = track([
  { t: 0, p: {} },
  { t: 0.3, p: { twist: 44, hipYaw: 20, handR: [-0.46, 1.06, -0.12], wpn: [-0.7, 0.35, -0.6], lean: 6, headYaw: -18, glow: 1, footL: [0.17, ANKLE, 0.12] }, e: E.out },
  { t: 0.48, p: { twist: -40, hipYaw: -18, handR: [0.16, 0.96, 0.46], wpn: [0.9, -0.05, 0.4], lean: 20, headYaw: 10, pelvis: [0, PEL - 0.07, 0.1], footL: [0.18, ANKLE, 0.24], footR: [-0.17, ANKLE, -0.1], glow: 1, smear: 1 }, e: E.in3 },
  { t: 0.58, p: { twist: -50, hipYaw: -22, handR: [0.26, 0.9, 0.26], wpn: [0.8, -0.15, -0.5], lean: 20, pelvis: [0, PEL - 0.07, 0.1], footL: [0.18, ANKLE, 0.24], footR: [-0.17, ANKLE, -0.1], glow: 0.8, smear: 0.3 }, e: E.out },
  { t: 0.84, p: { twist: -10, glow: 0.4 }, e: E.inOut },
  { t: 1, p: {}, e: E.inOut },
], GUARD);

// dragonfall: wings flare, he rears up with the blade overhead, then crashes down
const specT = track([
  { t: 0, p: {} },
  { t: 0.3, p: { twist: 0, hipYaw: 0, headYaw: 0, pelvis: [0, PEL + 0.08, -0.04], lean: -14, headPitch: -24, handR: [-0.06, 1.58, 0.0], wpn: [0, 0.6, -0.8], glow: 1, footR: [-0.15, ANKLE, -0.06], footL: [0.15, ANKLE, 0.06] }, e: E.out },
  { t: 0.52, p: { twist: 0, hipYaw: 0, headYaw: 0, pelvis: [0, PEL + 0.1, -0.05], lean: -16, headPitch: -26, handR: [-0.06, 1.62, -0.02], wpn: [0, 0.5, -0.86], glow: 1, footR: [-0.15, ANKLE, -0.06], footL: [0.15, ANKLE, 0.06] }, e: E.inOut },
  { t: 0.6, p: { twist: 0, hipYaw: 0, headYaw: 0, pelvis: [0, PEL - 0.16, 0.12], lean: 36, headPitch: 8, handR: [-0.06, 0.8, 0.5], wpn: [0, -0.8, 0.6], glow: 1, footR: [-0.18, ANKLE, -0.16], footL: [0.18, ANKLE, 0.2], smear: 1 }, e: E.in3 },
  { t: 0.86, p: { twist: 0, hipYaw: 0, headYaw: 0, pelvis: [0, PEL - 0.15, 0.11], lean: 32, headPitch: 6, handR: [-0.06, 0.78, 0.48], wpn: [0, -0.85, 0.5], glow: 0.7, footR: [-0.18, ANKLE, -0.16], footL: [0.18, ANKLE, 0.2] }, e: E.out },
  { t: 1, p: { glow: 0.3 }, e: E.inOut },
], GUARD);

const hitT = track(hitKeys(GUARD), GUARD);
const deathT = track(deathKeys(B, GUARD, { end: { wpn: [0.8, -0.1, 0.6], grip: 0 } }), GUARD);

function victory(t: number): Pose {
  // sword planted, a roar to the sky, wings flaring
  const k = Math.min(1, t * 3);
  return offset(GUARD, {
    lean: -16 * k, headPitch: -30 * k,
    wpn: [-0.35 * k, -1.6 * k, -0.4 * k],
    handR: [0.1 * k, -0.08 * k, 0],
    glow: 0.5 + 0.5 * Math.abs(S(t * 2)),
    pelvis: [0, 0.01 * S(t * 2), 0],
  });
}

const RAW: Record<string, AnimSpec> = {
  idle: { frames: 12, loop: true, pose: idle, dur: 2.0 },
  run: { frames: 12, loop: true, pose: run, travel: 2.1, dur: 0.5 },
  attack: { frames: 14, loop: false, pose: atk, dur: 0.8 },
  cast: { frames: 16, loop: false, pose: castT, dur: 1.0 },
  special: { frames: 22, loop: false, pose: specT, dur: 1.6 },
  hit: { frames: 6, loop: false, pose: hitT, dur: 0.22 },
  death: { frames: 18, loop: false, pose: deathT, dur: 1.0 },
  victory: { frames: 16, loop: true, pose: victory, dur: 1.6 },
};
export const ANIMS = withSecondary(B, RAW);
export const trail = (spec: AnimSpec, t: number) => trailOf(spec, t, (p) => solve(p).tip, 4, 0.1);
export const CELL = { w: 260, h: 260, ax: 130, ay: 180 };
export const PPU = 50;

const art: HeroArt = { INK, PPU, CELL, STRIDE, ANIMS, draw, trail };
export default art;
