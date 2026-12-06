/**
 * Kira Windstep, hand-drawn. A wind monk: lean and quick, a sleeveless jade
 * wrap top with a white mantle collar, a long sea-green sash whose tails stream
 * behind her, loose ivory trousers bound at the shin, wrapped hands and feet,
 * a high black ponytail tied with a mint ribbon and a jade headband. Unarmed:
 * palm strikes, knees and spinning kicks.
 */
import { Canvas, mat, hex, add, mul, apply, type V3 } from './core';
import { track, offset, E, type Pose } from './anim';
import { HUMAN, basePose, solve as solveH, n1, legs, arm, head, hpt, cpt, ppt, flow, strand, facing, idleAnim, runAnim, hitKeys, deathKeys, withSecondary, trailOf, smear, type Body, type AnimSpec, type HeroArt } from './humanoid';

export const INK = hex('#0a1210');
export const M = {
  top: mat(['#062a24', '#0c4a3e', '#167060', '#2a9a84', '#5ac8b0'], 'cloth'),
  topIn: mat(['#041a16', '#08302a', '#0e4a40', '#186458', '#2a8070'], 'cloth'),
  mantle: mat(['#5a6a68', '#94a6a2', '#c8d8d2', '#e8f4ee', '#ffffff'], 'cloth'),
  pants: mat(['#4a4438', '#7c7460', '#ada48a', '#d4ccb2', '#f0ead8'], 'cloth'),
  sash: mat(['#0a4a3a', '#14806a', '#2ac0a0', '#7ae8cc', '#c8fff0'], 'cloth', { emis: 0.1 }),
  wrap: mat(['#5a5448', '#8a8270', '#b8b09a', '#dcd6c2', '#f6f2e6'], 'cloth'),
  skin: mat(['#5a3424', '#9a6448', '#d49a78', '#efc0a0', '#fde0c8'], 'soft', { ink: hex('#24120c') }),
  hair: mat(['#06060a', '#121420', '#1e2234', '#2e344c', '#4a5470'], 'soft'),
  jade: mat(['#0a4a30', '#14805a', '#2ac08a', '#7af0c0', '#e0fff0'], 'metal', { emis: 0.3 }),
  ribbon: mat(['#2a8a70', '#4ac8a8', '#9dffd8', '#d8fff0', '#ffffff'], 'cloth', { emis: 0.2 }),
  eye: mat(['#06201a', '#0a2e26', '#14403a', '#9dffd8', '#ffffff'], 'flat', { tone: 0 }),
  smear: mat(['#2ac0a0', '#9dffd8', '#d8fff0', '#ffffff', '#ffffff'], 'flat', { tone: 2, emis: 0.8 }),
};

const B: Body = { ...HUMAN, shoulder: 0.17, hip: 0.085, thigh: 0.28, shin: 0.28, torso: 0.28, stance: 0.13, upper: 0.19, fore: 0.18 };
const ANKLE = B.ankle;
const PEL = 0.55;

// a low, wide fighting stance: left palm forward, right fist chambered
export const BASE: Pose = basePose(B, {
  pelvis: [0, PEL, -0.02],
  lean: 8,
  headPitch: -6,
  twist: -14, hipYaw: -10, headYaw: 14,
  handR: [-0.2, 0.84, 0.02],
  handL: [0.1, 0.96, 0.3],
  footR: [-0.16, ANKLE, -0.1],
  footL: [0.14, ANKLE, 0.14],
  cape: 0.2, hair: 0.25,
});

const solve = (p: Pose) => solveH(B, p);

export function draw(cv: Canvas, p: Pose, o: { t?: number; trail?: V3[] } = {}): Record<string, V3> {
  const r = solve(p);
  const t = o.t ?? 0;
  const back = mul(r.fwd, -1);
  // ---- sash tails streaming from the back of the waist
  for (const sx of [-1, 1]) {
    const root = ppt(r, p, sx * 0.05, 0.08, -0.12);
    const pts = flow(r, p, root, { len: 0.5, n: 5, dir: add(back, [sx * 0.15, -0.8, 0]), back: 1.4, grav: 0.6, side: 0.7, wave: 0.4, t, phase: sx * 0.3, stiff: 0.4 });
    strand(cv, 'sash' + sx, M.sash, pts, 0.035, 0.022, { bias: -0.02 });
  }
  // ---- legs: loose trousers ballooning over shin wraps
  legs(cv, r, p, { thigh: M.pants, shin: M.wrap, boot: M.wrap, rT: 0.085, rS: 0.058, rB: [0.05, 0.045, 0.1] });
  for (const s of ['R', 'L'] as const) {
    const hip = s === 'R' ? r.hipR : r.hipL, kn = s === 'R' ? r.knR : r.knL, an = s === 'R' ? r.anR : r.anL;
    cv.capsule('knee' + s, M.pants, kn, add(kn, mul(add(an, mul(kn, -1)), 0.35)), 0.082, 0.07, { bias: 0.005 });
    void hip;
  }
  // ---- hips + sash knot
  cv.ellipsoid('pelvis', M.pants, add(r.pelvis, [0, -0.01, 0]), [0.13, 0.1, 0.11], r.Rp);
  cv.ellipsoid('sash', M.sash, ppt(r, p, 0, 0.07, 0), [0.135, 0.04, 0.115], r.Rp, { bias: 0.012 });
  cv.ellipsoid('knot', M.sash, ppt(r, p, 0.06, 0.07, 0.1), [0.035, 0.03, 0.02], r.Rp, { bias: 0.03 });
  // ---- torso: wrap top crossing over, white mantle collar
  cv.ellipsoid('waist', M.skin, cpt(r, 0, -0.15, 0), [0.11, 0.09, 0.09], r.Rc);
  cv.ellipsoid('chest', M.top, r.chest, [0.15, 0.14, 0.115], r.Rc);
  cv.ellipsoid('ribs', M.top, cpt(r, 0, -0.07, 0), [0.125, 0.07, 0.1], r.Rc, { bias: 0.002 });
  if (facing(cv, r.fwd) > -0.1) cv.capsule('wrapEdge', M.mantle, cpt(r, -0.08, 0.12, 0.09), cpt(r, 0.07, -0.1, 0.11), 0.014, 0.014, { bias: 0.02, decal: true });
  cv.ellipsoid('mantle', M.mantle, cpt(r, 0, 0.11, -0.01), [0.165, 0.05, 0.12], r.Rc, { bias: 0.01 });
  // ---- head
  head(cv, r, { skin: M.skin, eye: M.eye, r: [0.125, 0.14, 0.13], eyeY: 0.01, eyeX: 0.048, eyeTone: 0 });
  cv.ellipsoid('hair', M.hair, hpt(r, 0, 0.04, -0.03), [0.135, 0.12, 0.13], r.Rh, { clipBelow: -0.02 });
  const hf = apply(r.Rh, [0, 0, 1]);
  if (facing(cv, hf) > -0.3) {
    cv.ellipsoid('bangs', M.hair, hpt(r, 0.02, 0.075, 0.07), [0.1, 0.045, 0.06], r.Rh, { bias: 0.02 });
    cv.ellipsoid('band', M.jade, hpt(r, 0, 0.065, 0.02), [0.132, 0.018, 0.122], r.Rh, { bias: 0.012, clipBelow: -0.5 });
  }
  // high ponytail + ribbon
  const top = hpt(r, 0, 0.12, -0.07);
  cv.ellipsoid('bun', M.hair, top, [0.045, 0.04, 0.045], r.Rh, { bias: 0.0 });
  cv.ellipsoid('ribbonKnot', M.ribbon, add(top, mul(back, 0.02)), [0.03, 0.022, 0.03], r.Rh, { bias: 0.01 });
  const tail = flow(r, p, top, { len: 0.42, n: 5, dir: add(back, [0, 0.3, 0]), back: 1.2, grav: 0.7, side: 0.6, wave: 0.25, t, phase: 0.1, stiff: 0.55 });
  strand(cv, 'tail', M.hair, tail, 0.045, 0.012, { bias: -0.01 });
  for (const sx of [-1, 1]) {
    const rb = flow(r, p, add(top, mul(back, 0.03)), { len: 0.22, n: 3, dir: add(back, [sx * 0.4, -0.4, 0]), back: 1.2, grav: 0.6, side: 0.8, wave: 0.6, t, phase: sx * 0.4, stiff: 0.4 });
    strand(cv, 'ribbon' + sx, M.ribbon, rb, 0.016, 0.01, { bias: -0.005 });
  }
  // ---- bare arms with wrapped forearms and fists
  for (const s of ['R', 'L'] as const) arm(cv, r, s, { upper: M.skin, fore: M.wrap, hand: M.wrap, rU: 0.048, rF: 0.046, rH: 0.046, foreEnd: 0.044 });
  // jade bead bracelet
  cv.ellipsoid('beads', M.jade, add(r.elL, mul(add(r.haL, mul(r.elL, -1)), 0.75)), [0.05, 0.05, 0.05], r.Rc, { bias: 0.012 });
  if (o.trail && n1(p, 'smear') > 0.05) smear(cv, M.smear, r.pelvis, o.trail, n1(p, 'smear'), 0.55);
  return { handR: r.haR, handL: r.haL, head: r.head, chest: r.chest, footR: r.anR, footL: r.anL, tip: r.haL };
}

// ------------------------------------------------------------------ animation
const S = (t: number) => Math.sin(t * Math.PI * 2);
const GUARD = BASE;
export const STRIDE = 0.64;

const idle = idleAnim(GUARD, { breath: 1.2, sway: 1.4, extra: (t) => ({ pelvis: [0, -0.012 * Math.abs(S(t)), 0], handL: [0.02 * S(t), 0.02 * S(t + 0.3), 0] }) });
const run = runAnim(B, { ...GUARD, twist: 0, hipYaw: 0, headYaw: 0 }, {
  stride: STRIDE, lift: 0.13, lean: 16, bob: 0.03, swing: 0.16,
  hands: () => ({ handR: [0.02, -0.12, -0.08], handL: [-0.08, -0.26, -0.32] }),
});

// palm strike: a step in, the right palm shoots out, a snap back
const atk = track([
  { t: 0, p: {} },
  { t: 0.3, p: { twist: -30, hipYaw: -16, handR: [-0.22, 0.84, -0.1], handL: [0.16, 0.9, 0.2], pelvis: [0, PEL - 0.03, -0.04], lean: 6 }, e: E.out },
  { t: 0.47, p: { twist: 22, hipYaw: 14, handR: [-0.04, 0.92, 0.5], handL: [0.22, 0.82, -0.02], pelvis: [0, PEL - 0.04, 0.1], lean: 16, footL: [0.14, ANKLE, 0.26], smear: 1 }, e: E.in3 },
  { t: 0.55, p: { twist: 26, hipYaw: 16, handR: [-0.03, 0.93, 0.54], handL: [0.22, 0.82, -0.04], pelvis: [0, PEL - 0.045, 0.12], lean: 18, footL: [0.14, ANKLE, 0.28], smear: 0.3 }, e: E.out },
  { t: 0.8, p: { twist: 6, handR: [-0.16, 0.86, 0.14], pelvis: [0, PEL - 0.02, 0.02], footL: [0.14, ANKLE, 0.18] }, e: E.inOut },
  { t: 1, p: {}, e: E.inOut },
], GUARD);

// cyclone kick: crouch, then a full spinning roundhouse at the impact
const castT = track([
  { t: 0, p: {} },
  { t: 0.25, p: { pelvis: [0, PEL - 0.1, 0], lean: 18, twist: 30, hipYaw: 20, handR: [-0.24, 0.6, 0.1], handL: [0.24, 0.62, 0.1], footR: [-0.18, ANKLE, -0.06], footL: [0.18, ANKLE, 0.08] }, e: E.out },
  { t: 0.42, p: { pelvis: [0, PEL + 0.04, 0], lean: -6, hipYaw: -200, twist: -20, handR: [-0.34, 0.9, -0.06], handL: [0.34, 0.92, -0.06], footR: [-0.32, 0.5, 0.2], footL: [0.06, ANKLE, 0.0], smear: 1 }, e: E.in },
  { t: 0.55, p: { pelvis: [0, PEL + 0.04, 0], lean: -10, hipYaw: -360, twist: -20, handR: [-0.36, 0.9, -0.06], handL: [0.36, 0.92, -0.04], footR: [-0.4, 0.56, 0.24], footL: [0.06, ANKLE, 0.0], smear: 1 }, e: E.lin },
  { t: 0.7, p: { pelvis: [0, PEL - 0.02, 0], lean: 10, hipYaw: -380, twist: -14, footR: [-0.16, ANKLE, -0.1], smear: 0 }, e: E.out },
  { t: 1, p: { hipYaw: -360 }, e: E.inOut },
], GUARD);

// eye of the storm: draw the wind in a circle with both arms, then thrust both palms out
const specT = track([
  { t: 0, p: {} },
  { t: 0.2, p: { pelvis: [0, PEL - 0.08, -0.02], twist: 0, hipYaw: 0, headYaw: 0, lean: 4, handR: [-0.4, 1.1, 0.06], handL: [0.4, 1.1, 0.06], footR: [-0.2, ANKLE, 0], footL: [0.2, ANKLE, 0] }, e: E.out },
  { t: 0.4, p: { pelvis: [0, PEL - 0.1, -0.02], twist: 0, hipYaw: 0, headYaw: 0, lean: 2, handR: [-0.3, 0.6, 0.24], handL: [0.3, 1.24, 0.0], footR: [-0.2, ANKLE, 0], footL: [0.2, ANKLE, 0], headPitch: -10 }, e: E.inOut },
  { t: 0.52, p: { pelvis: [0, PEL - 0.12, -0.06], twist: 0, hipYaw: 0, headYaw: 0, lean: -2, handR: [-0.12, 0.84, -0.06], handL: [0.12, 0.88, -0.06], footR: [-0.2, ANKLE, 0], footL: [0.2, ANKLE, 0] }, e: E.inOut },
  { t: 0.6, p: { pelvis: [0, PEL - 0.1, 0.12], twist: 0, hipYaw: 0, headYaw: 0, lean: 16, handR: [-0.07, 0.95, 0.52], handL: [0.07, 0.97, 0.52], footR: [-0.2, ANKLE, -0.14], footL: [0.2, ANKLE, 0.26] }, e: E.back },
  { t: 0.85, p: { pelvis: [0, PEL - 0.09, 0.1], twist: 0, hipYaw: 0, headYaw: 0, lean: 14, handR: [-0.08, 0.93, 0.48], handL: [0.08, 0.95, 0.48], footR: [-0.2, ANKLE, -0.14], footL: [0.2, ANKLE, 0.26] }, e: E.out },
  { t: 1, p: {}, e: E.inOut },
], GUARD);

const hitT = track(hitKeys(GUARD), GUARD);
const deathT = track(deathKeys(B, GUARD), GUARD);

function victory(t: number): Pose {
  // a calm bow: palm over fist, slow breathing
  const k = Math.min(1, t * 3);
  return offset(GUARD, {
    twist: 14 * k, hipYaw: 10 * k, headYaw: -14 * k,
    lean: 10 + 12 * Math.max(0, S(t)) * k,
    headPitch: 8,
    handR: [0.15 * k, 0.12 * k, 0.24 * k],
    handL: [-0.03 * k, -0.1 * k, -0.04 * k],
    footR: [0.06 * k, 0, 0.1 * k],
    footL: [-0.04 * k, 0, -0.14 * k],
  });
}

const RAW: Record<string, AnimSpec> = {
  idle: { frames: 12, loop: true, pose: idle, dur: 1.2 },
  run: { frames: 12, loop: true, pose: run, travel: 2.6, dur: 0.42 },
  attack: { frames: 14, loop: false, pose: atk, dur: 0.6 },
  cast: { frames: 16, loop: false, pose: castT, dur: 0.8 },
  special: { frames: 20, loop: false, pose: specT, dur: 1.2 },
  hit: { frames: 6, loop: false, pose: hitT, dur: 0.22 },
  death: { frames: 18, loop: false, pose: deathT, dur: 0.9 },
  victory: { frames: 16, loop: true, pose: victory, dur: 2 },
};
export const ANIMS = withSecondary(B, RAW);
export const trail = (spec: AnimSpec, t: number) => trailOf(spec, t, (p) => solve(p).anR, 4, 0.1);
export const CELL = { w: 196, h: 200, ax: 98, ay: 142 };
export const PPU = 50;

const art: HeroArt = { INK, PPU, CELL, STRIDE, ANIMS, draw, trail };
export default art;
