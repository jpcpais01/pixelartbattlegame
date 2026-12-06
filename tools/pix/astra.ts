/**
 * Astra Starweaver, hand-drawn. An ethereal celestial mage who floats above
 * the ground: a long hooded star-cloak of indigo and violet with a glowing
 * golden rim, silver-white hair, a circlet with a star gem, a crescent-moon
 * staff, and three golden-white star orbs orbiting her.
 */
import { Canvas, mat, hex, add, sub, mul, norm, cross, type V3 } from './core';
import { track, offset, E, type Pose } from './anim';
import { HUMAN, basePose, solve as solveH, n1, arm, head, hpt, cpt, ppt, cape, bell, flow, strand, ring, facing, idleAnim, runAnim, hitKeys, withSecondary, type Body, type AnimSpec, type HeroArt } from './humanoid';

export const INK = hex('#0c0a1e');
export const M = {
  cloak: mat(['#141238', '#22205e', '#33308a', '#4c48b4', '#7a74dc'], 'cloth'),
  cloakIn: mat(['#2a0e4a', '#46187a', '#6a2aa8', '#9a52d4', '#c890f4'], 'cloth'),
  robe: mat(['#1e1a4a', '#302a72', '#463ea0', '#6a5ec8', '#9e94ec'], 'cloth'),
  gold: mat(['#6a3a10', '#b07a1e', '#f2c84a', '#ffe8a0', '#fffbe8'], 'metal', { emis: 0.35 }),
  skin: mat(['#5e4060', '#a88098', '#ecd4dc', '#faeaf0', '#ffffff'], 'soft', { ink: hex('#2a1e3a') }),
  hair: mat(['#4a4a72', '#8a8ab4', '#c8c8e6', '#ececfa', '#ffffff'], 'cloth'),
  star: mat(['#f2c84a', '#ffe8a0', '#fff8dc', '#ffffff', '#ffffff'], 'flat', { tone: 2, emis: 1 }),
  orb: mat(['#c89a3a', '#ffe8a0', '#fff8dc', '#ffffff', '#ffffff'], 'metal', { emis: 1 }),
  staff: mat(['#1e1a3a', '#3a3460', '#5a5288', '#8078b0', '#aaa4d4'], 'metal'),
  eye: mat(['#2a1e5a', '#4a3a8a', '#8a6bff', '#c8b8ff', '#ffffff'], 'flat', { tone: 1 }),
};

const B: Body = { ...HUMAN, shoulder: 0.16, hip: 0.085, torso: 0.29, stance: 0.08, upper: 0.19, fore: 0.18 };
const HOVER = 0.14;
const PEL = 0.62 + HOVER;

export const BASE: Pose = basePose(B, {
  pelvis: [0, PEL, 0],
  lean: 0,
  headPitch: -6,
  handR: [-0.24, 0.84, 0.16],
  handL: [0.22, 0.72, 0.16],
  footR: [-0.08, 0.2, 0.02],
  footL: [0.08, 0.2, -0.02],
  wpn: [0, 1, 0.05],
  orbit: 0, orbR: 0.44,
  cape: 0.2, hair: 0.2,
});

function solve(p: Pose) {
  const r = solveH(B, p);
  const orbs: V3[] = [];
  const base = add(r.pelvis, [0, 0.28, 0]);
  const R = n1(p, 'orbR');
  for (let i = 0; i < 3; i++) {
    const a = (n1(p, 'orbit') + i / 3) * Math.PI * 2;
    orbs.push(add(base, [Math.cos(a) * R, 0.1 * Math.sin(a * 2 + i), Math.sin(a) * R * 0.8]));
  }
  return { ...r, orbs, staffTop: add(r.haR, mul(r.wpn, 0.6)) };
}

const STAR = ['..X..', '.XOX.', 'XOOOX', '.XOX.', '..X..'];
const STAR_S = ['.X.', 'XOX', '.X.'];

export function draw(cv: Canvas, p: Pose, o: { t?: number } = {}): Record<string, V3> {
  const r = solve(p);
  const glow = n1(p, 'glow');
  // ---- star-cloak: long, flowing, with a golden rim
  cape(cv, r, p, M.cloak, M.cloakIn, { len: 0.92, w0: 0.16, w1: 0.3, top: 0.14 });
  // ---- robe to the ground (she floats: no feet)
  const sway: V3 = mul(r.fwd, -0.08 * n1(p, 'hair'));
  bell(cv, 'robe', M.robe, r, p, { top: r.pelvis[1] + 0.04, bottom: r.pelvis[1] - 0.5, r0: 0.13, r1: 0.25, n: 6, depth: 0.9, sway });
  const hem = add(add(r.pelvis, [0, -0.5, 0]), sway);
  ring(cv, 'hem', M.gold, hem, r.right, norm(cross(r.right, [0, 1, 0])), 0.25, 0.018, { segs: 16, bias: 0.005 });
  // stars on the robe front
  if (facing(cv, r.fwd) > 0.1) for (const [x, y] of [[-0.08, -0.2], [0.1, -0.34], [-0.02, -0.42]]) cv.decal('rs' + x, M.star, ppt(r, p, x, y, 0.2 + y * 0.12), ['X'], { X: 3 }, { depthBias: 0.05 });
  // ---- body
  cv.ellipsoid('waist', M.robe, cpt(r, 0, -0.13, 0), [0.12, 0.11, 0.1], r.Rc);
  cv.ellipsoid('chest', M.robe, r.chest, [0.15, 0.14, 0.115], r.Rc);
  cv.ellipsoid('sash', M.gold, ppt(r, p, 0, 0.1, 0), [0.125, 0.024, 0.105], r.Rp, { bias: 0.015 });
  cv.ellipsoid('mantle', M.cloak, cpt(r, 0, 0.1, -0.02), [0.2, 0.07, 0.15], r.Rc, { bias: 0.02 });
  cv.capsule('clasp', M.gold, cpt(r, -0.1, 0.08, 0.12), cpt(r, 0.1, 0.08, 0.12), 0.014, 0.014, { bias: 0.035 });
  if (facing(cv, r.fwd) > 0.2) cv.decal('claspStar', M.star, cpt(r, 0, 0.08, 0.13), STAR_S, { X: 2, O: 3 }, { depthBias: 0.06 });
  // ---- head: hood thrown back, silver hair, circlet with a star gem
  cv.ellipsoid('hood', M.cloak, hpt(r, 0, -0.02, -0.08), [0.18, 0.17, 0.15], r.Rh, { bias: -0.01 });
  cv.capsule('hoodRim', M.gold, hpt(r, -0.16, -0.08, -0.02), hpt(r, 0, 0.14, -0.04), 0.014, 0.014, { bias: -0.005 });
  cv.capsule('hoodRim2', M.gold, hpt(r, 0, 0.14, -0.04), hpt(r, 0.16, -0.08, -0.02), 0.014, 0.014, { bias: -0.005 });
  for (const sx of [-1, 1]) {
    const pts = flow(r, p, hpt(r, sx * 0.12, 0.02, 0.0), { len: 0.32, n: 4, dir: add(mul(r.fwd, 0.15), [sx * 0.15, -1, 0]), back: 0.4, side: 0.4, wave: 0.15, t: o.t, phase: sx * 0.2, stiff: 0.7 });
    strand(cv, 'lock' + sx, M.hair, pts, 0.045, 0.025, { bias: 0.01 });
  }
  head(cv, r, { skin: M.skin, eye: M.eye, r: [0.14, 0.148, 0.136], eyeY: 0.01, eyeX: 0.052, eyeTone: 1 });
  cv.ellipsoid('hair', M.hair, hpt(r, 0, 0.06, -0.035), [0.15, 0.12, 0.14], r.Rh, { clipBelow: 0.0 });
  cv.capsule('circlet', M.gold, hpt(r, -0.13, 0.08, 0.06), hpt(r, 0.13, 0.08, 0.06), 0.012, 0.012, { bias: 0.02, decal: true });
  if (facing(cv, r.fwd) > 0) cv.decal('gem', M.star, hpt(r, 0, 0.1, 0.14), STAR_S, { X: 2, O: 4 }, { depthBias: 0.08 });
  // ---- arms: wide sleeves
  for (const s of ['R', 'L'] as const) {
    arm(cv, r, s, { upper: M.robe, fore: M.cloak, hand: M.skin, rU: 0.05, rF: 0.055, rH: 0.04, foreEnd: 0.085 });
    const el = s === 'R' ? r.elR : r.elL, ha = s === 'R' ? r.haR : r.haL;
    cv.capsule('cuff' + s, M.gold, add(el, mul(sub(ha, el), 0.78)), add(el, mul(sub(ha, el), 0.84)), 0.075, 0.075, { bias: 0.01 });
  }
  // ---- crescent-moon staff
  const w = r.wpn, ha = r.haR;
  cv.capsule('staff', M.staff, add(ha, mul(w, -0.5)), add(ha, mul(w, 0.48)), 0.022, 0.02, { bias: 0.02 });
  const top = r.staffTop;
  const u = norm(cross(w, [0, 0, 1])), v = w;
  for (let i = 0; i < 7; i++) {
    const a0 = (-0.15 + i / 7 * 1.3) * Math.PI, a1 = (-0.15 + (i + 1) / 7 * 1.3) * Math.PI;
    const P = (a: number, rr: number) => add(add(top, mul(u, Math.cos(a) * rr)), mul(v, Math.sin(a) * rr + 0.1));
    cv.capsule('moon' + i, M.gold, P(a0, 0.13), P(a1, 0.13), 0.03 - Math.abs(i - 3) * 0.004, 0.03 - Math.abs(i - 2.5) * 0.004, { bias: 0.025 });
  }
  cv.decal('moonStar', M.star, add(top, mul(v, 0.1)), glow > 0.5 ? STAR : STAR_S, { X: 2, O: 4 }, { depthBias: 0.1, emis: 1 });
  // ---- orbiting star orbs (behind her when they pass behind)
  r.orbs.forEach((q, i) => {
    cv.decal('orbStar' + i, M.orb, q, glow > 0.5 ? STAR : STAR_S, { X: 1, O: 3 }, { depthBias: 0.02, emis: 1, noInk: true });
  });
  return { handR: r.haR, handL: r.haL, head: r.head, chest: r.chest, tip: add(top, mul(v, 0.1)), orb0: r.orbs[0], orb1: r.orbs[1], orb2: r.orbs[2] };
}

// ------------------------------------------------------------------ animation
const S = (t: number) => Math.sin(t * Math.PI * 2);
const GUARD = BASE;
export const STRIDE = 0.6;

const idle = idleAnim(GUARD, { breath: 1.2, extra: (t) => ({ pelvis: [0, 0.03 * S(t), 0], handR: [0, 0.03 * S(t), 0], handL: [0, 0.03 * S(t + 0.1), 0], orbit: t }) });
// a glide: no stepping, the robe streams back
const run = (t: number): Pose => {
  const p = runAnim(B, GUARD, { stride: 0.0001, lift: 0, lean: 14, bob: 0, swing: 0 })(t);
  return { ...p, pelvis: add(v3o(GUARD, 'pelvis'), [0, 0.02 * Math.sin(t * Math.PI * 2), 0]), hipYaw: 0, twist: 0, roll: 0, orbit: t, handR: add(v3o(GUARD, 'handR'), [0, -0.04, -0.12]), handL: add(v3o(GUARD, 'handL'), [0.04, -0.06, -0.2]), wpn: [0, 0.9, -0.4] };
};
function v3o(p: Pose, k: string) { return p[k] as V3; }

const atk = track([
  { t: 0, p: {} },
  // gather starlight in the free hand, then flick it out
  { t: 0.3, p: { handL: [0.24, 0.98, -0.06], twist: 18, lean: -4, orbit: 0.15, glow: 0.5 }, e: E.out },
  { t: 0.5, p: { handL: [0.08, 1.0, 0.5], twist: -12, lean: 8, orbit: 0.3, glow: 1 }, e: E.back },
  { t: 0.7, p: { handL: [0.1, 0.94, 0.42], twist: -8, lean: 6, orbit: 0.4, glow: 0.4 }, e: E.out },
  { t: 1, p: { orbit: 0.5 }, e: E.inOut },
], GUARD);

const castT = track([
  { t: 0, p: {} },
  { t: 0.3, p: { handR: [-0.26, 1.16, 0.1], handL: [0.3, 1.12, 0.1], lean: -8, headPitch: -16, pelvis: [0, PEL + 0.06, 0], orbR: 0.56, orbit: 0.3, glow: 0.8 }, e: E.out },
  { t: 0.5, p: { handR: [-0.3, 1.24, 0.06], handL: [0.36, 1.2, 0.06], lean: -10, headPitch: -18, pelvis: [0, PEL + 0.1, 0], orbR: 0.6, orbit: 0.6, glow: 1 }, e: E.inOut },
  { t: 0.8, p: { handR: [-0.26, 1.0, 0.1], handL: [0.3, 0.98, 0.1], lean: -4, pelvis: [0, PEL + 0.05, 0], orbR: 0.5, orbit: 0.85, glow: 0.5 }, e: E.out },
  { t: 1, p: { orbit: 1, glow: 0 }, e: E.inOut },
], GUARD);

const specT = track([
  { t: 0, p: {} },
  // ascend, curled
  { t: 0.3, p: { pelvis: [0, PEL + 0.22, 0], lean: 18, headPitch: 14, handR: [-0.12, 0.96, 0.2], handL: [0.1, 0.9, 0.24], orbR: 0.3, orbit: 0.4, glow: 0.8 }, e: E.out },
  { t: 0.55, p: { pelvis: [0, PEL + 0.36, 0], lean: 20, headPitch: 16, handR: [-0.1, 1.06, 0.18], handL: [0.08, 1.02, 0.22], orbR: 0.24, orbit: 1.0, glow: 1 }, e: E.inOut },
  // supernova: burst open
  { t: 0.62, p: { pelvis: [0, PEL + 0.38, 0], lean: -16, headPitch: -22, handR: [-0.48, 1.36, 0.04], handL: [0.48, 1.36, 0.04], wpn: [-0.5, 0.86, 0], orbR: 0.8, orbit: 1.2, glow: 1 }, e: E.back },
  { t: 0.85, p: { pelvis: [0, PEL + 0.2, 0], lean: -8, headPitch: -12, handR: [-0.4, 1.2, 0.08], handL: [0.4, 1.2, 0.08], orbR: 0.6, orbit: 1.5, glow: 0.6 }, e: E.out },
  { t: 1, p: { orbit: 1.7, glow: 0 }, e: E.inOut },
], GUARD);

const hitT = track(hitKeys(GUARD, { pelvis: [0, PEL - 0.03, -0.06] }), GUARD);
// her light gutters out and she sinks to the ground
const deathT = track([
  { t: 0, p: {} },
  { t: 0.2, p: { lean: -16, headPitch: -20, pelvis: [0, PEL - 0.02, -0.08], orbR: 0.6, glow: 0.6 }, e: E.out },
  { t: 0.7, p: { lean: 40, headPitch: 20, pelvis: [0, 0.4, 0.02], handR: [-0.26, 0.3, 0.3], handL: [0.24, 0.28, 0.3], wpn: [-0.9, 0.1, 0.4], orbR: 0.2, glow: 0 }, e: E.in },
  { t: 1, p: { lean: 70, headPitch: 14, pelvis: [0, 0.26, 0.04], handR: [-0.28, 0.12, 0.42], handL: [0.26, 0.1, 0.38], wpn: [-0.95, 0.05, 0.3], orbR: 0.0001, glow: 0 }, e: E.out },
], GUARD);

function victory(t: number): Pose {
  return offset(GUARD, {
    pelvis: [0, 0.05 + 0.03 * S(t), 0],
    lean: -8,
    headPitch: -12,
    handL: [0.06, 0.4 + 0.03 * S(t), -0.02],
    orbit: t, orbR: 0.1 * S(t),
    hipYaw: 20 * S(t),
    glow: 0.6 + 0.4 * S(t * 2),
  });
}

const RAW: Record<string, AnimSpec> = {
  idle: { frames: 12, loop: true, pose: idle, dur: 2.0 },
  run: { frames: 12, loop: true, pose: run, travel: 2.2, dur: 0.6 },
  attack: { frames: 14, loop: false, pose: atk, dur: 0.8 },
  cast: { frames: 16, loop: false, pose: castT, dur: 1.0 },
  special: { frames: 22, loop: false, pose: specT, dur: 1.8 },
  hit: { frames: 6, loop: false, pose: hitT, dur: 0.22 },
  death: { frames: 18, loop: false, pose: deathT, dur: 0.9 },
  victory: { frames: 16, loop: true, pose: victory, dur: 2.0 },
};
export const ANIMS = withSecondary(B, RAW);
export const CELL = { w: 242, h: 248, ax: 121, ay: 170 };
export const PPU = 50;

const art: HeroArt = { INK, PPU, CELL, STRIDE, ANIMS, draw };
export default art;
export const BODY = B;
