/**
 * Brakka Stonehide, hand-drawn. A hulking minotaur: rust-brown hide with a
 * shaggy dark mane over the shoulders, a bull head with a broad muzzle, a brass
 * nose ring, long ivory horns tipped in iron, burning red eyes, a stone
 * pauldron on the left shoulder held by a chain, a hide kilt with a bone belt,
 * cloven hooves, and an enormous double-bitted war axe of dark iron with a
 * red-hot edge.
 */
import { Canvas, mat, hex, add, sub, mul, norm, cross, apply, type V3 } from './core';
import { track, offset, E, type Pose } from './anim';
import { HUMAN, basePose, solve as solveH, n1, arm, hpt, cpt, ppt, flow, strand, smear, facing, idleAnim, runAnim, hitKeys, deathKeys, withSecondary, twoHand, trailOf, type Body, type AnimSpec, type HeroArt } from './humanoid';

export const INK = hex('#140a08');
export const M = {
  hide: mat(['#2a120a', '#4e2414', '#763a20', '#9e5630', '#c47c4c'], 'soft'),
  belly: mat(['#4a2e1e', '#74503a', '#9e7458', '#c49a7a', '#e2c0a0'], 'soft'),
  mane: mat(['#0e0806', '#1e120c', '#301e14', '#462e20', '#604230'], 'cloth'),
  muzzle: mat(['#3a2420', '#6a4840', '#9a7064', '#c09486', '#e0b8aa'], 'soft'),
  horn: mat(['#5a4a30', '#9a8660', '#d6c69c', '#f0e6c8', '#fffaf0'], 'soft'),
  iron: mat(['#0c0c10', '#1e1e26', '#34343e', '#50505e', '#7a7a8a'], 'metal'),
  stone: mat(['#2e2c30', '#4c4a50', '#6e6c72', '#949298', '#bab8be'], 'soft'),
  brass: mat(['#3a2408', '#7a5214', '#b8842a', '#e4b85a', '#fff0b0'], 'metal'),
  kilt: mat(['#1e140c', '#3a2a1a', '#5a4228', '#7a5c3a', '#9c7c54'], 'cloth'),
  bone: mat(['#4a4030', '#8a7c60', '#c4b898', '#e6dcc0', '#fffaea'], 'soft'),
  hoof: mat(['#0a0808', '#181414', '#2a2222', '#3e3434', '#564a4a'], 'metal'),
  haft: mat(['#1a0e08', '#341e10', '#52321c', '#70482a', '#92643c'], 'soft'),
  edge: mat(['#6a1a08', '#c2301a', '#ff7a4a', '#ffc090', '#fff0e0'], 'metal', { emis: 0.55 }),
  eye: mat(['#5a0a04', '#c2200a', '#ff5a2a', '#ffc08a', '#ffffff'], 'flat', { tone: 2, emis: 1 }),
  smear: mat(['#c2301a', '#ff7a4a', '#ffc090', '#fff0e0', '#ffffff'], 'flat', { tone: 2, emis: 0.8 }),
};

const B: Body = { ...HUMAN, upper: 0.24, fore: 0.23, thigh: 0.3, shin: 0.3, ankle: 0.07, shoulder: 0.29, hip: 0.13, torso: 0.38, neck: 0.16, head: 0.14, stance: 0.16 };
const ANKLE = B.ankle;
const PEL = 0.66;

export const BASE: Pose = basePose(B, {
  pelvis: [0, PEL, 0],
  lean: 12,
  headPitch: -14,
  // axe held low across the body in both hands, head to his right
  handR: [-0.26, 0.86, 0.22],
  handL: [0.04, 0.74, 0.34],
  footR: [-0.17, ANKLE, 0.08],
  footL: [0.17, ANKLE, -0.06],
  wpn: [-0.75, 0.3, 0.5],
  grip: 1, gripAt: -0.26,
  cape: 0.1, hair: 0.15,
});

function solve(p: Pose) {
  const r = solveH(B, twoHand(p, -0.26, [0, 0, 0]));
  const d = r.wpn;
  const s = norm(cross(d, Math.abs(d[1]) > 0.9 ? r.fwd : [0, 1, 0]));
  const hc = add(r.haR, mul(d, 0.46));
  return { ...r, d, s, hc };
}

export function draw(cv: Canvas, p: Pose, o: { t?: number; trail?: V3[] } = {}): Record<string, V3> {
  const r = solve(p);
  const glow = n1(p, 'glow');
  const t = o.t ?? 0;
  // ---- digitigrade legs: thick thighs, shaggy fetlocks, iron-shod hooves
  for (const s of ['R', 'L'] as const) {
    const hip = s === 'R' ? r.hipR : r.hipL, kn = s === 'R' ? r.knR : r.knL, an = s === 'R' ? r.anR : r.anL;
    cv.capsule('thigh' + s, M.hide, hip, kn, 0.13, 0.1);
    cv.capsule('shin' + s, M.hide, kn, an, 0.085, 0.065);
    cv.ellipsoid('fet' + s, M.mane, add(an, [0, 0.05, 0]), [0.08, 0.06, 0.08], r.Rp, { bias: 0.01 });
    const toe = n1(p, s === 'R' ? 'toeR' : 'toeL');
    const ff = norm(add(r.fwd, [0, -toe / 200, 0]));
    cv.ellipsoid('hoof' + s, M.hoof, add(an, add(mul(ff, 0.03), [0, -0.03, 0])), [0.075, 0.05, 0.09], r.Rp, { bias: 0.005 });
  }
  // ---- hips: hide kilt with bone belt
  cv.ellipsoid('pelvis', M.hide, add(r.pelvis, [0, -0.01, 0]), [0.22, 0.14, 0.17], r.Rp);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.3;
    const q = ppt(r, p, Math.cos(a) * 0.2, -0.1, Math.sin(a) * 0.16);
    cv.ellipsoid('kilt' + i, M.kilt, q, [0.1, 0.12, 0.07], r.Rp, { bias: 0.004 + (i % 2) * 0.002 });
  }
  cv.ellipsoid('belt', M.kilt, ppt(r, p, 0, 0.06, 0), [0.23, 0.04, 0.18], r.Rp, { bias: 0.012 });
  if (facing(cv, r.fwd) > -0.2) cv.ellipsoid('skullBuckle', M.bone, ppt(r, p, 0, 0.06, 0.18), [0.045, 0.04, 0.025], r.Rp, { bias: 0.03 });
  // ---- massive torso
  cv.ellipsoid('waist', M.hide, cpt(r, 0, -0.17, 0), [0.21, 0.16, 0.16], r.Rc);
  cv.ellipsoid('chest', M.hide, r.chest, [0.27, 0.22, 0.19], r.Rc);
  if (facing(cv, r.fwd) > -0.1) {
    cv.ellipsoid('pecs', M.belly, cpt(r, 0, 0.0, 0.07), [0.2, 0.13, 0.13], r.Rc, { bias: 0.004 });
    cv.ellipsoid('abs', M.belly, cpt(r, 0, -0.17, 0.06), [0.13, 0.1, 0.11], r.Rc, { bias: 0.004 });
    // war paint scar
    cv.capsule('scar', M.edge, cpt(r, -0.12, 0.08, 0.17), cpt(r, -0.02, -0.06, 0.18), 0.012, 0.012, { decal: true, bias: 0.04 });
  }
  // shaggy mane over shoulders and back
  for (let i = 0; i < 7; i++) {
    const k = i / 6 - 0.5;
    cv.ellipsoid('mane' + i, M.mane, cpt(r, k * 0.42, 0.16 - Math.abs(k) * 0.08, -0.06 - Math.abs(k) * 0.03), [0.1, 0.09, 0.1], r.Rc, { bias: 0.006 + (i % 2) * 0.002 });
  }
  // stone pauldron (left) on a chain across the chest
  const pl = cpt(r, 0.29, 0.13, 0);
  cv.ellipsoid('pauldron', M.stone, pl, [0.13, 0.09, 0.13], r.Rc, { bias: 0.02 });
  cv.ellipsoid('pauldronRim', M.iron, cpt(r, 0.29, 0.08, 0), [0.135, 0.03, 0.135], r.Rc, { bias: 0.022 });
  cv.capsule('chain', M.iron, cpt(r, 0.22, 0.1, 0.12), cpt(r, -0.14, -0.2, 0.17), 0.014, 0.014, { bias: 0.03 });
  // ---- bull head: thick neck, broad muzzle pushed forward, horns
  const Rh = r.Rh;
  cv.ellipsoid('neck', M.mane, add(r.neck, apply(r.Rc, [0, 0.02, -0.03])), [0.15, 0.12, 0.14], r.Rc, { bias: 0.004 });
  cv.ellipsoid('skull', M.hide, r.head, [0.14, 0.14, 0.15], Rh);
  const snout = hpt(r, 0, -0.06, 0.15);
  cv.ellipsoid('muzzle', M.muzzle, snout, [0.105, 0.08, 0.1], Rh, { bias: 0.01 });
  const hf = apply(Rh, [0, 0, 1]);
  if (facing(cv, hf) > -0.2) {
    for (const sx of [-1, 1]) cv.decal('nostril' + sx, M.hoof, hpt(r, sx * 0.035, -0.06, 0.25), ['X'], { X: 0 }, { depthBias: 0.06, noLine: true });
    // nose ring
    const nr = hpt(r, 0, -0.12, 0.23);
    cv.ellipsoid('ring', M.brass, nr, [0.035, 0.03, 0.012], Rh, { bias: 0.05 });
    // brow ridge + burning eyes
    cv.ellipsoid('brow', M.hide, hpt(r, 0, 0.045, 0.1), [0.13, 0.035, 0.06], Rh, { bias: 0.012 });
    for (const sx of [-1, 1]) {
      const e = hpt(r, sx * 0.075, 0.02, 0.13);
      if (facing(cv, sub(e, r.head)) > 0.1) cv.decal('eye' + sx, M.eye, e, ['XX'], { X: 2 }, { depthBias: 0.1, noLine: true });
    }
  }
  // tufted ears and great horns sweeping out and forward
  for (const sx of [-1, 1]) {
    cv.capsule('ear' + sx, M.hide, hpt(r, sx * 0.12, 0.02, -0.02), hpt(r, sx * 0.22, -0.02, -0.04), 0.035, 0.015, { bias: -0.004 });
    const h0 = hpt(r, sx * 0.1, 0.09, 0.0);
    const h1 = hpt(r, sx * 0.28, 0.13, 0.02);
    const h2 = hpt(r, sx * 0.36, 0.26, 0.1);
    cv.capsule('horn' + sx, M.horn, h0, h1, 0.045, 0.035, { bias: 0.01 });
    cv.capsule('horn2' + sx, M.horn, h1, h2, 0.035, 0.014, { bias: 0.01 });
    cv.capsule('hornCap' + sx, M.iron, add(h1, mul(sub(h2, h1), 0.6)), h2, 0.022, 0.01, { bias: 0.012 });
  }
  // forelock
  const fl = flow(r, p, hpt(r, 0, 0.12, 0.04), { len: 0.12, n: 3, dir: add(hf, [0, 0.3, 0]), grav: 0.6, back: 0.4, t, stiff: 0.6 });
  strand(cv, 'forelock', M.mane, fl, 0.045, 0.015, { bias: 0.02 });
  // ---- huge arms with leather wraps and iron bracers
  for (const s of ['R', 'L'] as const) {
    arm(cv, r, s, { upper: M.hide, fore: M.hide, hand: M.hide, rU: 0.085, rF: 0.08, rH: 0.07, foreEnd: 0.075 });
    const el = s === 'R' ? r.elR : r.elL, ha = s === 'R' ? r.haR : r.haL;
    cv.capsule('bracer' + s, M.iron, add(el, mul(sub(ha, el), 0.45)), add(el, mul(sub(ha, el), 0.85)), 0.085, 0.082, { bias: 0.01 });
  }
  // ---- the double-bitted war axe
  const d = r.d, s = r.s, hc = r.hc;
  const fv = norm(cross(d, s));
  cv.capsule('haft', M.haft, add(r.haR, mul(d, -0.36)), add(hc, mul(d, 0.12)), 0.03, 0.026, { bias: 0.03 });
  for (const k of [-0.2, 0.0]) cv.capsule('wrap' + k, M.kilt, add(r.haR, mul(d, k - 0.04)), add(r.haR, mul(d, k + 0.04)), 0.034, 0.034, { bias: 0.032 });
  cv.capsule('spike', M.iron, add(hc, mul(d, 0.08)), add(hc, mul(d, 0.2)), 0.024, 0.006, { bias: 0.033 });
  for (const k of [-1, 1]) {
    const e0 = add(hc, mul(s, k * 0.05));
    const a = add(add(e0, mul(s, k * 0.08)), mul(d, 0.14));
    const b = add(add(e0, mul(s, k * 0.24)), mul(d, 0.2));
    const c = add(e0, mul(s, k * 0.28));
    const e = add(add(e0, mul(s, k * 0.24)), mul(d, -0.2));
    const f = add(add(e0, mul(s, k * 0.08)), mul(d, -0.12));
    cv.poly('bit' + k, M.iron, [add(e0, mul(d, 0.05)), a, b, c, e, f, add(e0, mul(d, -0.05))], { back: M.iron, bias: 0.034 });
    cv.capsule('edge' + k, glow > 0.4 ? { ...M.edge, emis: 1 } : M.edge, add(add(b, mul(s, k * 0.012)), [0, 0, 0]), add(c, mul(s, k * 0.01)), 0.018, 0.016, { bias: 0.036 });
    cv.capsule('edgeB' + k, glow > 0.4 ? { ...M.edge, emis: 1 } : M.edge, add(c, mul(s, k * 0.01)), add(e, mul(s, k * 0.012)), 0.016, 0.018, { bias: 0.036 });
  }
  cv.ellipsoid('collar', M.brass, hc, [0.045, 0.045, 0.045], undefined, { bias: 0.035 });
  void fv;
  if (o.trail && n1(p, 'smear') > 0.05) smear(cv, M.smear, r.haR, o.trail, n1(p, 'smear'), 0.5);
  return { handR: r.haR, handL: r.haL, head: r.head, chest: r.chest, tip: add(hc, mul(s, 0.26)), snout };
}

// ------------------------------------------------------------------ animation
const S = (t: number) => Math.sin(t * Math.PI * 2);
const GUARD = BASE;
export const STRIDE = 0.5;

const idle = idleAnim(GUARD, { breath: 1.6, sway: 0.7, extra: (t) => ({ wpn: [0, 0.04 * S(t + 0.3), 0], headYaw: 6 * S(t * 0.5) }) });
const run = runAnim(B, GUARD, {
  stride: STRIDE, lift: 0.1, lean: 20, bob: 0.04, swing: 0.04,
  extra: (sw) => ({ roll: -3 * sw, hipYaw: -5 * sw, headPitch: -4 }),
});

// cleave: a huge horizontal sweep from his right to his left (alternates backhand by mirroring the start)
const WIND: Pose = { twist: 40, hipYaw: 16, handR: [-0.42, 1.0, -0.1], wpn: [-0.6, 0.45, -0.66], lean: 6, headYaw: -18, footL: [0.17, ANKLE, 0.1] };
const CUT: Pose = { twist: -36, hipYaw: -14, handR: [0.12, 0.92, 0.42], wpn: [0.84, 0.0, 0.54], lean: 18, headYaw: 10, pelvis: [0, PEL - 0.05, 0.08], footL: [0.18, ANKLE, 0.2], footR: [-0.17, ANKLE, -0.08] };
const atk = track([
  { t: 0, p: {} },
  { t: 0.3, p: { ...WIND }, e: E.out },
  { t: 0.42, p: { ...WIND, twist: 46, handR: [-0.44, 1.02, -0.16] }, e: E.inOut },
  { t: 0.52, p: { ...CUT, smear: 1, glow: 0.6 }, e: E.in3 },
  { t: 0.66, p: { ...CUT, twist: -42, smear: 0.2 }, e: E.out },
  { t: 1, p: {}, e: E.inOut },
], GUARD);

// gore charge: head down, horns first, axe trailing behind
const CHARGE: Pose = { lean: 42, headPitch: 22, pelvis: [0, PEL - 0.08, 0.06], handR: [-0.3, 0.7, -0.24], wpn: [-0.4, 0.2, -0.9], grip: 0, handL: [0.3, 0.72, -0.1], footL: [0.17, ANKLE, 0.2], footR: [-0.17, ANKLE, -0.2], toeR: 30 };
const castT = track([
  { t: 0, p: {} },
  { t: 0.22, p: { ...CHARGE, lean: 30, headPitch: 10 }, e: E.out },
  { t: 0.45, p: { ...CHARGE }, e: E.inOut },
  { t: 0.52, p: { ...CHARGE, lean: 20, headPitch: -20, pelvis: [0, PEL - 0.02, 0.1] }, e: E.back },
  { t: 0.75, p: { lean: 14, headPitch: -10, grip: 0.6 }, e: E.inOut },
  { t: 1, p: {}, e: E.inOut },
], GUARD);

// earthshaker: crouch, leap (sim moves him), axe raised overhead, both hooves and axe slam down at 0.6
const UP: Pose = { handR: [-0.1, 1.5, -0.04], wpn: [0, 0.6, -0.8], lean: -14, headPitch: -20, pelvis: [0, PEL + 0.04, -0.02] };
const DOWN: Pose = { handR: [-0.06, 0.4, 0.52], wpn: [0, -0.7, 0.72], lean: 40, headPitch: 14, pelvis: [0, PEL - 0.16, 0.08], footL: [0.22, ANKLE, 0.16], footR: [-0.22, ANKLE, -0.06], toeR: 20 };
const specT = track([
  { t: 0, p: {} },
  { t: 0.16, p: { pelvis: [0, PEL - 0.14, 0], lean: 24, handR: [-0.2, 0.7, 0.2], footR: [-0.2, ANKLE, 0], footL: [0.2, ANKLE, 0] }, e: E.out },
  { t: 0.3, p: { ...UP, footR: [-0.17, ANKLE + 0.12, -0.08], footL: [0.17, ANKLE + 0.18, 0.02], toeR: 30, toeL: 30 }, e: E.out },
  { t: 0.5, p: { ...UP, handR: [-0.06, 1.56, -0.1], wpn: [0, 0.4, -0.92], glow: 1, footR: [-0.17, ANKLE + 0.06, 0.04], footL: [0.17, ANKLE + 0.08, 0.08] }, e: E.inOut },
  { t: 0.6, p: { ...DOWN, glow: 1 }, e: E.in3 },
  { t: 0.8, p: { ...DOWN, pelvis: [0, PEL - 0.14, 0.08], glow: 0.5, smear: 0 }, e: E.out },
  { t: 1, p: {}, e: E.inOut },
], GUARD);

const hitT = track(hitKeys(GUARD, { headPitch: -26 }), GUARD);
const deathT = track(deathKeys(B, GUARD, { end: { wpn: [-0.8, -0.2, 0.6], grip: 0 } }), GUARD);

function victory(t: number): Pose {
  // raises the axe overhead and bellows, beating his chest
  const k = Math.min(1, t * 4);
  return offset(GUARD, {
    lean: -14 * k,
    headPitch: -24 * k,
    handR: [0.06 * k, 0.6 * k, -0.2 * k],
    wpn: [0.75 * k, 0.7 * k, -0.5 * k],
    grip: -1 * k,
    handL: [0.06 * k, 0.24 * k + 0.04 * S(t * 3), -0.2 * k],
    glow: 0.5 + 0.5 * S(t * 2),
  });
}

const RAW: Record<string, AnimSpec> = {
  idle: { frames: 12, loop: true, pose: idle, dur: 1.8 },
  run: { frames: 12, loop: true, pose: run, travel: 2.0, dur: 0.5 },
  attack: { frames: 14, loop: false, pose: atk, dur: 0.85 },
  cast: { frames: 16, loop: false, pose: castT, dur: 1.0 },
  special: { frames: 22, loop: false, pose: specT, dur: 1.5 },
  hit: { frames: 6, loop: false, pose: hitT, dur: 0.24 },
  death: { frames: 18, loop: false, pose: deathT, dur: 1.0 },
  victory: { frames: 16, loop: true, pose: victory, dur: 1.8 },
};
export const ANIMS = withSecondary(B, RAW);
export const trail = (spec: AnimSpec, t: number) => trailOf(spec, t, (p) => { const r = solve(p); return add(r.hc, mul(r.s, 0.26)); }, 4, 0.1);
export const CELL = { w: 372, h: 372, ax: 186, ay: 266 };
/** drawn 1.24x larger than the standard 50 px/unit: he towers over everyone */
export const PPU = 62;

const art: HeroArt = { INK, PPU, CELL, STRIDE, ANIMS, draw, trail, BUST: 1.55 };
export default art;
