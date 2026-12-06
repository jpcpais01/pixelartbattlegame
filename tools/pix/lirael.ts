/**
 * Lirael Crimsonveil, hand-drawn. Pale dancer-duelist in a flowing crimson and
 * black gown with gold filigree, a long dark-crimson high ponytail and silk
 * ribbons that trail and flare as she moves; twin crescent sickles whose inner
 * edges burn blood-red.
 */
import { Canvas, mat, hex, add, sub, mul, norm, cross, dot, len, type V3 } from './core';
import { track, offset, E, type Pose } from './anim';
import { HUMAN, basePose, solve as solveH, n1, v3, legs, arm, head, hpt, cpt, ppt, flow, strand, smear, facing, idleAnim, runAnim, hitKeys, deathKeys, withSecondary, trailOf, type Body, type AnimSpec, type HeroArt, type Rig } from './humanoid';

export const INK = hex('#14080f');
export const M = {
  skin: mat(['#5e3a4c', '#a8788a', '#ecd0d4', '#fbeaea', '#ffffff'], 'soft', { ink: hex('#2a1420') }),
  hair: mat(['#2a040e', '#520a1e', '#8a1430', '#b8283e', '#e05058'], 'cloth'),
  crimson: mat(['#3a0612', '#6e0e22', '#a8182e', '#d63a44', '#ff7a6a'], 'cloth'),
  black: mat(['#0a060c', '#1a1018', '#2a1a26', '#3e2a38', '#5a4254'], 'cloth'),
  gold: mat(['#5a2a10', '#a8661c', '#f2c443', '#ffe48a', '#fff8d0'], 'metal'),
  ribbon: mat(['#4a0816', '#8a1228', '#c8243a', '#f05058', '#ff9a8a'], 'cloth'),
  steel: mat(['#2a2236', '#4e4462', '#8a84a6', '#c8c4e0', '#ffffff'], 'metal'),
  blood: mat(['#8a0a1e', '#d61a34', '#ff4d6d', '#ff9aa8', '#ffffff'], 'flat', { tone: 2, emis: 1 }),
  eye: mat(['#1e020a', '#3a0612', '#8a1430', '#b8283e', '#e05058'], 'flat', { tone: 0 }),
  smear: mat(['#8a0a1e', '#ff4d6d', '#ff9aa8', '#ffffff', '#ffffff'], 'flat', { tone: 2, emis: 0.9 }),
};

const B: Body = { ...HUMAN, thigh: 0.28, shin: 0.28, shoulder: 0.16, hip: 0.085, torso: 0.28, stance: 0.09, upper: 0.19, fore: 0.18 };
const ANKLE = B.ankle;

export const BASE: Pose = basePose(B, {
  pelvis: [0, 0.62, 0],
  lean: 4,
  headPitch: -6,
  handR: [-0.24, 0.66, 0.14],
  handL: [0.24, 0.66, 0.1],
  footR: [-0.09, ANKLE, 0.08],
  footL: [0.1, ANKLE, -0.06],
  // blade directions (grip -> tip) and the side each crescent bulges to
  wpn: [-0.35, -0.3, 0.9], wpnE: [-0.3, 1, 0],
  off: [0.35, -0.3, 0.9], offE: [0.3, 1, 0],
  cape: 0.15, hair: 0.2,
});

interface Sickle { hilt: V3; d: V3; e: V3; pts: V3[]; tip: V3 }
function sickle(r: Rig, s: 'R' | 'L', d0: V3, e0: V3): Sickle {
  const ha = s === 'R' ? r.haR : r.haL;
  const d = norm(d0);
  let e = sub(e0, mul(d, dot(e0, d)));
  if (len(e) < 1e-4) e = cross(d, [0, 0, 1]);
  e = norm(e);
  const hilt = add(ha, mul(d, 0.08));
  const pts: V3[] = [];
  for (let i = 0; i <= 6; i++) {
    const k = i / 6;
    pts.push(add(add(hilt, mul(d, 0.3 * k - 0.05 * k * k)), mul(e, 0.17 * Math.sin(Math.PI * k * 0.92) - 0.06 * k)));
  }
  return { hilt, d, e, pts, tip: pts[6] };
}

function solve(p: Pose) {
  const r = solveH(B, p);
  return { ...r, sR: sickle(r, 'R', v3(p, 'wpn'), v3(p, 'wpnE')), sL: sickle(r, 'L', v3(p, 'off'), v3(p, 'offE')) };
}

function drawSickle(cv: Canvas, name: string, q: Sickle, ha: V3, hot: number) {
  cv.capsule(name + 'grip', M.black, add(ha, mul(q.d, -0.06)), q.hilt, 0.022, 0.022, { bias: 0.02 });
  cv.ellipsoid(name + 'guard', M.gold, q.hilt, [0.032, 0.032, 0.032], undefined, { bias: 0.025 });
  for (let i = 0; i < 6; i++) {
    const w0 = 0.04 - i * 0.005, w1 = 0.04 - (i + 1) * 0.0055;
    cv.capsule(name + 'b' + i, M.steel, q.pts[i], q.pts[i + 1], w0, w1, { bias: 0.02 });
    // inner edge burns
    const a = add(q.pts[i], mul(q.e, -w0 * 0.6)), b = add(q.pts[i + 1], mul(q.e, -w1 * 0.6));
    if (i > 0) cv.capsule(name + 'edge' + i, hot > 0.4 ? { ...M.blood, emis: 1 } : M.blood, a, b, 0.012, 0.01, { bias: 0.03, decal: true });
  }
}

export function draw(cv: Canvas, p: Pose, o: { t?: number; trail?: V3[] } = {}): Record<string, V3> {
  const r = solve(p);
  const glow = n1(p, 'glow');
  const h = n1(p, 'hair');
  // ---- silk ribbons from the back of the waist
  for (const sx of [-1, 1]) {
    const root = ppt(r, p, sx * 0.07, 0.08, -0.12);
    const pts = flow(r, p, root, { len: 0.6, n: 6, dir: add(mul(r.fwd, -0.8), [sx * 0.3, -0.6, 0]), back: 1.4, grav: 0.6, side: 0.8, wave: 0.4, t: o.t, phase: sx * 0.3, stiff: 0.4 });
    strand(cv, 'ribbon' + sx, M.ribbon, pts, 0.022, 0.022, { bias: -0.04 });
  }
  // ---- high ponytail: up from the crown, then a long fall
  const pr = hpt(r, 0, 0.14, -0.11);
  const pony = flow(r, p, pr, { len: 0.6, n: 7, dir: add(mul(r.fwd, -1), [0, 0.45, 0]), back: 0.8, grav: 1, side: 0.6, wave: 0.18, t: o.t, stiff: 0.72 });
  strand(cv, 'pony', M.hair, pony, 0.055, 0.022, { bias: -0.02 });
  cv.ellipsoid('ponyTie', M.gold, pr, [0.04, 0.04, 0.04], r.Rh, { bias: 0.01 });
  // ---- legs: black leggings, the gown splits round them
  legs(cv, r, p, { thigh: M.black, shin: M.black, boot: M.black, rT: 0.068, rS: 0.058, rB: [0.05, 0.045, 0.1] });
  // ---- gown: crimson skirt open at the front, black bodice with gold filigree
  const sway: V3 = mul(r.fwd, -0.05 * h);
  for (const sx of [-1, 1]) {
    const q = (x: number, y: number, z: number) => ppt(r, p, sx * x, y, z);
    const tail = add(q(0.12, -0.5, -0.1), sway);
    cv.poly('skirt' + sx, M.crimson, [q(0.02, 0.06, 0.13), q(0.15, 0.06, 0.02), q(0.13, 0.06, -0.12), add(q(0.2, -0.46, -0.18), sway), tail, add(q(0.24, -0.44, 0.04), sway), add(q(0.1, -0.36, 0.17), sway)], { back: M.black, bias: -0.005 });
  }
  cv.ellipsoid('hips', M.crimson, add(r.pelvis, [0, 0.01, 0]), [0.14, 0.1, 0.12], r.Rp);
  cv.ellipsoid('waist', M.black, cpt(r, 0, -0.13, 0), [0.11, 0.11, 0.095], r.Rc);
  cv.ellipsoid('chest', M.black, r.chest, [0.145, 0.14, 0.11], r.Rc);
  cv.ellipsoid('sash', M.gold, ppt(r, p, 0, 0.1, 0), [0.122, 0.024, 0.104], r.Rp, { bias: 0.015 });
  if (facing(cv, r.fwd) > 0) cv.decal('filigree', M.gold, cpt(r, 0, -0.04, 0.11), ['X.X', '.X.', 'X.X', '.X.'], { X: 2 }, { depthBias: 0.03 });
  cv.ellipsoid('collar', M.gold, cpt(r, 0, 0.1, -0.02), [0.12, 0.025, 0.09], r.Rc, { bias: 0.012 });
  // ---- head
  head(cv, r, { skin: M.skin, eye: M.eye, r: [0.142, 0.15, 0.138], eyeY: 0.01, eyeX: 0.052 });
  cv.ellipsoid('hairCap', M.hair, hpt(r, 0, 0.06, -0.035), [0.152, 0.12, 0.14], r.Rh, { clipBelow: 0.0 });
  cv.ellipsoid('fringe', M.hair, hpt(r, -0.07, 0.11, 0.04), [0.07, 0.035, 0.06], r.Rh, { bias: 0.012 });
  for (const sx of [-1, 1]) cv.capsule('lock' + sx, M.hair, hpt(r, sx * 0.13, 0.05, 0.04), hpt(r, sx * 0.135, -0.13, 0.04), 0.035, 0.022, { bias: 0.012 });
  // ---- arms: bare, gold arm-rings
  for (const s of ['R', 'L'] as const) {
    arm(cv, r, s, { upper: M.skin, fore: M.black, hand: M.skin, rU: 0.042, rF: 0.045, rH: 0.038 });
    const el = s === 'R' ? r.elR : r.elL, sh = s === 'R' ? r.shR : r.shL;
    cv.capsule('armRing' + s, M.gold, add(sh, mul(sub(el, sh), 0.55)), add(sh, mul(sub(el, sh), 0.65)), 0.05, 0.05, { bias: 0.01 });
    cv.ellipsoid('puff' + s, M.crimson, sh, [0.065, 0.055, 0.065], r.Rc, { bias: 0.02 });
  }
  // ---- twin crescents
  drawSickle(cv, 'sR', r.sR, r.haR, glow);
  drawSickle(cv, 'sL', r.sL, r.haL, glow);
  if (o.trail && n1(p, 'smear') > 0.05) smear(cv, M.smear, r.chest, o.trail, n1(p, 'smear'), 0.6);
  return { handR: r.haR, handL: r.haL, head: r.head, chest: r.chest, tip: r.sR.tip, tipL: r.sL.tip };
}

// ------------------------------------------------------------------ animation
const S = (t: number) => Math.sin(t * Math.PI * 2);
const GUARD = BASE;
export const STRIDE = 0.6;

const idle = idleAnim(GUARD, { sway: 1.5, extra: (t) => ({ hipYaw: 4 * S(t), roll: 2 * S(t), wpn: [0, 0.06 * S(t), 0], off: [0, -0.06 * S(t), 0] }) });
const run = runAnim(B, GUARD, {
  stride: STRIDE, lift: 0.11, lean: 14, bob: 0.024, swing: 0.06,
  hands: () => ({ handR: [-0.02, -0.06, -0.2], handL: [0.02, -0.06, -0.22], wpn: [-0.5, -0.4, -0.6], off: [0.5, -0.4, -0.6] }),
});

const CROSS: Pose = { handR: [0.1, 1.06, 0.22], handL: [-0.1, 1.04, 0.2], wpn: [0.4, 0.8, 0.3], wpnE: [-1, 0, 0], off: [-0.4, 0.8, 0.3], offE: [1, 0, 0], lean: -4, pelvis: [0, 0.63, -0.02] };
const atk = track([
  { t: 0, p: {} },
  { t: 0.3, p: { ...CROSS, footL: [0.1, ANKLE, 0.06] }, e: E.out },
  { t: 0.4, p: { ...CROSS, handR: [0.12, 1.1, 0.2], handL: [-0.12, 1.08, 0.18], footL: [0.1, ANKLE, 0.06] }, e: E.inOut },
  // scissor out and down
  { t: 0.5, p: { handR: [-0.36, 0.72, 0.4], handL: [0.36, 0.7, 0.38], wpn: [-0.8, -0.3, 0.5], wpnE: [0, -1, 0.3], off: [0.8, -0.3, 0.5], offE: [0, -1, 0.3], lean: 18, pelvis: [0, 0.57, 0.1], footR: [-0.1, ANKLE, -0.06], footL: [0.1, ANKLE, 0.26], smear: 1 }, e: E.in3 },
  { t: 0.64, p: { handR: [-0.4, 0.6, 0.2], handL: [0.4, 0.6, 0.18], wpn: [-0.8, -0.5, -0.1], wpnE: [0, -1, 0.3], off: [0.8, -0.5, -0.1], offE: [0, -1, 0.3], lean: 16, pelvis: [0, 0.57, 0.1], footR: [-0.1, ANKLE, -0.06], footL: [0.1, ANKLE, 0.26], smear: 0.2 }, e: E.out },
  { t: 1, p: {}, e: E.inOut },
], GUARD);

const WIDE: Pose = { handR: [-0.42, 0.86, 0.06], handL: [0.42, 0.86, 0.06], wpn: [-1, 0.1, 0.3], wpnE: [0, 0, 1], off: [1, 0.1, 0.3], offE: [0, 0, 1] };
const castT = track([
  { t: 0, p: {} },
  { t: 0.15, p: { ...WIDE, lean: 8, pelvis: [0, 0.6, 0] }, e: E.out },
  // the waltz: two whirling turns on the spot
  { t: 0.5, p: { ...WIDE, hipYaw: -400, lean: 10, pelvis: [0, 0.6, 0], smear: 1, glow: 1 }, e: E.lin },
  { t: 0.82, p: { ...WIDE, hipYaw: -720, lean: 6, pelvis: [0, 0.61, 0], smear: 0.6, glow: 0.6 }, e: E.out },
  { t: 1, p: { hipYaw: -720, glow: 0 }, e: E.inOut },
], GUARD);

const MOON: Pose = { handR: [0.02, 1.4, 0.04], handL: [-0.02, 1.4, 0.02], wpn: [0.3, 0.9, 0], wpnE: [-1, 0, 0], off: [-0.3, 0.9, 0], offE: [1, 0, 0], lean: -14, headPitch: -18, pelvis: [0, 0.6, -0.02], footR: [-0.12, ANKLE, 0.02], footL: [0.08, ANKLE, 0.12], toeL: 20 };
const specT = track([
  { t: 0, p: {} },
  { t: 0.3, p: { ...MOON, glow: 0.7 }, e: E.out },
  { t: 0.56, p: { ...MOON, handR: [0.02, 1.46, 0.02], handL: [-0.02, 1.46, 0.0], glow: 1, lean: -18 }, e: E.inOut },
  // the moon breaks: blades flung wide
  { t: 0.62, p: { ...WIDE, handR: [-0.46, 1.0, 0.0], handL: [0.46, 1.0, 0.0], lean: -6, headPitch: -10, pelvis: [0, 0.6, 0], glow: 1, smear: 1 }, e: E.out3 },
  { t: 0.85, p: { ...WIDE, lean: -2, glow: 0.6, smear: 0 }, e: E.out },
  { t: 1, p: { glow: 0 }, e: E.inOut },
], GUARD);

const hitT = track(hitKeys(GUARD), GUARD);
const deathT = track(deathKeys(B, GUARD), GUARD);

function victory(t: number): Pose {
  return offset(GUARD, {
    pelvis: [0, 0.015, 0],
    hipYaw: 360 * t,
    lean: -6,
    headPitch: -8,
    handR: [-0.14, 0.5, -0.1],
    handL: [0.14, 0.2, -0.08],
    wpn: [0, 1.2, -0.9],
    footL: [0.0, 0.06, 0.08],
    toeL: 30,
    glow: 0.4 + 0.3 * S(t),
  });
}

const RAW: Record<string, AnimSpec> = {
  idle: { frames: 12, loop: true, pose: idle, dur: 1.6 },
  run: { frames: 12, loop: true, pose: run, travel: 2.3, dur: 0.48 },
  attack: { frames: 14, loop: false, pose: atk, dur: 0.7 },
  cast: { frames: 16, loop: false, pose: castT, dur: 1.0 },
  special: { frames: 22, loop: false, pose: specT, dur: 1.4 },
  hit: { frames: 6, loop: false, pose: hitT, dur: 0.22 },
  death: { frames: 18, loop: false, pose: deathT, dur: 0.9 },
  victory: { frames: 16, loop: true, pose: victory, dur: 2.0 },
};
export const ANIMS = withSecondary(B, RAW);
export const trail = (spec: AnimSpec, t: number) => trailOf(spec, t, (p) => solve(p).sR.tip, 4, 0.06);
export const CELL = { w: 206, h: 206, ax: 103, ay: 145 };
export const PPU = 50;

const art: HeroArt = { INK, PPU, CELL, STRIDE, ANIMS, draw, trail };
export default art;
