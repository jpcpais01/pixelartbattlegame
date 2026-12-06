/**
 * Tobin Shellguard, hand-drawn. A stocky turtle-folk monk: sea-green scaly
 * skin, a great domed shell of jade scutes rimmed in bone, a cream plastron, a
 * saffron monk sash and wrap, a hooked beak, sleepy kind eyes, a little topknot
 * of kelp, and a staff of living coral crowned with a glowing pearl.
 */
import { Canvas, mat, hex, add, sub, mul, norm, cross, type V3 } from './core';
import { track, offset, E, type Pose } from './anim';
import { HUMAN, basePose, solve as solveH, n1, legs, arm, hpt, cpt, ppt, flow, strand, smear, facing, idleAnim, runAnim, hitKeys, deathKeys, withSecondary, trailOf, type Body, type AnimSpec, type HeroArt } from './humanoid';

export const INK = hex('#0a140e');
export const M = {
  face: mat(['#1a4428', '#2a663c', '#3e8c52', '#62b470', '#9ad89a'], 'soft', { ink: hex('#08180e') }),
  skin: mat(['#123422', '#1e5236', '#2e7a4c', '#4ea268', '#86cc90'], 'soft', { ink: hex('#08180e') }),
  shell: mat(['#0c2a1e', '#16443a', '#1e6450', '#2e8a6a', '#5ab894'], 'soft'),
  scute: mat(['#1a3a20', '#2e5a2c', '#4a7c38', '#76a44a', '#a8cc6a'], 'soft'),
  rim: mat(['#4a3e2a', '#7c6a48', '#b09a6c', '#d6c49a', '#f2e6c4'], 'soft'),
  plastron: mat(['#5a4a2a', '#8e7a4c', '#c2ac74', '#e2d0a0', '#fff2d0'], 'soft'),
  sash: mat(['#5a1e04', '#9a3a0a', '#d4661a', '#f29a3a', '#ffd08a'], 'cloth'),
  wrap: mat(['#4a3a28', '#7a6448', '#a8906a', '#cdb894', '#ece0c4'], 'cloth'),
  beak: mat(['#2a2414', '#4e4428', '#7a6c40', '#a8986a', '#d0c49a'], 'metal'),
  coral: mat(['#5a1428', '#9a2a40', '#e0505a', '#ff8a7a', '#ffc8b4'], 'soft'),
  wood: mat(['#2a1a10', '#46301c', '#664828', '#88643a', '#ae8a58'], 'soft'),
  pearl: mat(['#3a6a7a', '#6aa8b8', '#a8e4ee', '#e0fcff', '#ffffff'], 'metal', { emis: 0.7 }),
  kelp: mat(['#0e2a10', '#1a4a1c', '#2a6e28', '#4a9a3a', '#7ac85a'], 'cloth'),
  eye: mat(['#0a0a08', '#141410', '#1e1e18', '#f0e8c0', '#ffffff'], 'flat', { tone: 0 }),
  smear: mat(['#2a8a8a', '#6ae0d0', '#b8fff0', '#ffffff', '#ffffff'], 'flat', { tone: 2, emis: 0.8 }),
};

const B: Body = { ...HUMAN, upper: 0.19, fore: 0.18, thigh: 0.22, shin: 0.22, ankle: 0.07, shoulder: 0.22, hip: 0.11, torso: 0.28, neck: 0.18, head: 0.14, stance: 0.14 };
const ANKLE = B.ankle;
const PEL = 0.47;

// planted wide, staff upright in the right hand, left palm raised in a blessing
export const BASE: Pose = basePose(B, {
  pelvis: [0, PEL, 0],
  lean: 6,
  headPitch: -8,
  handR: [-0.26, 0.72, 0.18],
  handL: [0.2, 0.74, 0.22],
  footR: [-0.14, ANKLE, 0.06],
  footL: [0.15, ANKLE, -0.05],
  wpn: [0.02, 1, 0.08],
  cape: 0.1, hair: 0.2,
});

function solve(p: Pose) {
  const r = solveH(B, p);
  const w = r.wpn;
  return { ...r, tip: add(r.haR, mul(w, 0.62)), butt: add(r.haR, mul(w, -0.42)) };
}

export function draw(cv: Canvas, p: Pose, o: { t?: number; trail?: V3[] } = {}): Record<string, V3> {
  const r = solve(p);
  const glow = n1(p, 'glow');
  const tuck = n1(p, 'tuck');
  const t = o.t ?? 0;
  const back = mul(r.fwd, -1);
  // ---- the shell: a domed carapace off the back, scutes and a bone rim
  const sc = cpt(r, 0, -0.09 - tuck * 0.04, -0.17 + tuck * 0.06);
  cv.ellipsoid('shell', M.shell, sc, [0.27 + tuck * 0.03, 0.26 + tuck * 0.04, 0.17 + tuck * 0.05], r.Rc, { bias: -0.02 });
  cv.ellipsoid('rim', M.rim, cpt(r, 0, -0.11 - tuck * 0.04, -0.13 + tuck * 0.06), [0.29 + tuck * 0.03, 0.27, 0.08], r.Rc, { bias: -0.025 });
  if (facing(cv, back) > -0.25) {
    const sp: [number, number, number][] = [[0, 0.1, 0.06], [0, -0.1, 0.055], [-0.13, 0.02, 0.05], [0.13, 0.02, 0.05], [-0.1, -0.17, 0.04], [0.1, -0.17, 0.04], [-0.1, 0.18, 0.04], [0.1, 0.18, 0.04]];
    sp.forEach(([x, y, rr], i) => {
      const dz = 0.15 + tuck * 0.05 - Math.abs(x) * 0.25 - Math.abs(y) * 0.2;
      cv.ellipsoid('scute' + i, M.scute, cpt(r, x, -0.09 - tuck * 0.04 + y * 0.85, -0.17 + tuck * 0.06 - dz), [rr + 0.02, rr + 0.025, 0.035], r.Rc, { bias: 0.004 + i * 0.0005 });
    });
  }
  // ---- stumpy legs, wrapped shins, broad scaly feet
  legs(cv, r, p, { thigh: M.skin, shin: M.wrap, boot: M.skin, rT: 0.1, rS: 0.075, rB: [0.075, 0.05, 0.11] });
  // ---- hips, plastron and sash
  cv.ellipsoid('pelvis', M.sash, add(r.pelvis, [0, -0.01, 0]), [0.19, 0.12, 0.15], r.Rp);
  for (const sx of [-1, 1]) cv.poly('flap' + sx, M.sash, [ppt(r, p, sx * 0.02, 0.0, 0.15), ppt(r, p, sx * 0.13, 0.0, 0.12), ppt(r, p, sx * 0.14, -0.2, 0.1), ppt(r, p, sx * 0.04, -0.22, 0.14)], { back: M.wrap, bias: 0.008 });
  cv.ellipsoid('belly', M.skin, cpt(r, 0, -0.16, 0.0), [0.19, 0.14, 0.16], r.Rc);
  cv.ellipsoid('chest', M.skin, r.chest, [0.21, 0.16, 0.15], r.Rc);
  if (facing(cv, r.fwd) > -0.15) {
    cv.ellipsoid('plastron', M.plastron, cpt(r, 0, -0.08, 0.06), [0.15, 0.2, 0.12], r.Rc, { bias: 0.005 });
    for (const y of [0.02, -0.08, -0.18]) cv.capsule('seam' + y, M.rim, cpt(r, -0.1, y, 0.165), cpt(r, 0.1, y, 0.165), 0.008, 0.008, { decal: true, bias: 0.03 });
  }
  cv.ellipsoid('sashBand', M.sash, ppt(r, p, 0, 0.07, 0), [0.2, 0.04, 0.16], r.Rp, { bias: 0.014 });
  // a monk's saffron wrap over the left shoulder
  cv.capsule('wrapS', M.sash, cpt(r, 0.18, 0.12, 0.04), cpt(r, -0.12, -0.2, 0.15), 0.04, 0.04, { bias: 0.02 });
  const tails = flow(r, p, ppt(r, p, -0.12, 0.06, 0.12), { len: 0.3, n: 4, dir: add(back, [0, -1, 0]), back: 0.6, grav: 1, side: 0.6, wave: 0.3, t, stiff: 0.4 });
  strand(cv, 'sashTail', M.sash, tails, 0.04, 0.03, { bias: 0.01 });
  // ---- head: rounded, beak, sleepy eyes, kelp topknot
  cv.ellipsoid('neck', M.skin, add(r.neck, [0, -0.02, 0.01]), [0.1, 0.09, 0.1], r.Rc);
  cv.ellipsoid('head', M.face, hpt(r, 0, 0, 0.03), [0.145, 0.13, 0.15], r.Rh);
  const hf = r.Rh[2];
  if (facing(cv, hf) > -0.3) {
    cv.ellipsoid('beak', M.beak, hpt(r, 0, -0.045, 0.16), [0.06, 0.045, 0.05], r.Rh, { bias: 0.012 });
    cv.ellipsoid('beakTip', M.beak, hpt(r, 0, -0.075, 0.19), [0.025, 0.025, 0.025], r.Rh, { bias: 0.02 });
    for (const sx of [-1, 1]) {
      const e = hpt(r, sx * 0.07, 0.015, 0.15);
      if (facing(cv, sub(e, r.head)) > 0.2) cv.decal('eye' + sx, M.eye, e, sx > 0 ? ['BA', 'AA'] : ['AB', 'AA'], { A: 0, B: 3 }, { depthBias: 0.06, noLine: true });
      cv.capsule('lid' + sx, M.shell, hpt(r, sx * 0.04, 0.045, 0.15), hpt(r, sx * 0.1, 0.035, 0.14), 0.012, 0.012, { bias: 0.03, decal: true });
    }
  }
  const knot = hpt(r, 0, 0.12, -0.03);
  cv.ellipsoid('topknot', M.kelp, knot, [0.04, 0.035, 0.04], r.Rh, { bias: 0.01 });
  for (const sx of [-1, 1]) {
    const kp = flow(r, p, knot, { len: 0.22, n: 4, dir: add(back, [sx * 0.5, 0.2, 0]), back: 1, grav: 0.8, side: 0.6, wave: 0.5, t, phase: sx * 0.3, stiff: 0.5 });
    strand(cv, 'kelp' + sx, M.kelp, kp, 0.022, 0.01, { bias: 0.0 });
  }
  // ---- thick arms, wrapped forearms, beads
  for (const s of ['R', 'L'] as const) arm(cv, r, s, { upper: M.skin, fore: M.wrap, hand: M.skin, rU: 0.068, rF: 0.06, rH: 0.055, foreEnd: 0.055 });
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    cv.ellipsoid('bead' + i, i % 2 ? M.coral : M.wood, cpt(r, Math.cos(a) * 0.1, 0.12 + Math.sin(a) * 0.02, 0.1 + Math.sin(a) * 0.05), [0.022, 0.022, 0.022], r.Rc, { bias: 0.03 });
  }
  // ---- coral staff: twisted shaft, branching coral crown, the pearl
  const w = r.wpn;
  const side = norm(cross(w, Math.abs(w[1]) > 0.9 ? r.fwd : [0, 1, 0]));
  const up2 = norm(cross(side, w));
  cv.capsule('shaft', M.wood, r.butt, add(r.haR, mul(w, 0.5)), 0.026, 0.03, { bias: 0.02 });
  const hd = add(r.haR, mul(w, 0.5));
  const br: [number, number, number][] = [[1, 0.3, 0.22], [-1, 0.25, 0.2], [0.4, -0.8, 0.17], [-0.5, 0.9, 0.15], [0.1, 0.2, 0.12]];
  br.forEach(([a, b2, l], i) => {
    const d = norm(add(add(w, mul(side, a * 0.7)), mul(up2, b2 * 0.5)));
    const m = add(hd, mul(d, l * 0.6));
    cv.capsule('coral' + i, M.coral, hd, m, 0.03, 0.022, { bias: 0.024 });
    cv.capsule('coralT' + i, M.coral, m, add(m, mul(norm(add(d, w)), l * 0.5)), 0.022, 0.012, { bias: 0.024 });
  });
  const pr = 0.055 + glow * 0.02;
  cv.ellipsoid('pearl', M.pearl, add(hd, mul(w, 0.08)), [pr, pr, pr], undefined, { bias: 0.03, noLine: glow > 0.5 });
  if (o.trail && n1(p, 'smear') > 0.05) smear(cv, M.smear, r.haR, o.trail, n1(p, 'smear'), 0.6);
  return { handR: r.haR, handL: r.haL, head: r.head, chest: r.chest, tip: add(hd, mul(w, 0.08)), footR: r.anR, footL: r.anL };
}

// ------------------------------------------------------------------ animation
const S = (t: number) => Math.sin(t * Math.PI * 2);
const GUARD = BASE;
export const STRIDE = 0.46;

const idle = idleAnim(GUARD, { breath: 1.3, sway: 1.1, extra: (t) => ({ handL: [0.01 * S(t), 0.015 * S(t + 0.2), 0], glow: 0.2 + 0.2 * S(t) }) });
// a rolling waddle
const run = runAnim(B, { ...GUARD, wpn: [0.1, 0.9, 0.4] }, {
  stride: STRIDE, lift: 0.09, lean: 10, bob: 0.035, swing: 0.08,
  hands: () => ({ handR: [0, -0.04, 0.04], handL: [-0.02, -0.08, -0.06] }),
  extra: (sw) => ({ roll: 5 * sw }),
});

// staff: a heavy two-beat — lift, then a downward crack with the coral head
const atk = track([
  { t: 0, p: {} },
  { t: 0.3, p: { handR: [-0.2, 1.0, 0.02], wpn: [0.1, 0.8, -0.6], twist: -18, lean: -4, pelvis: [0, PEL, -0.03] }, e: E.out },
  { t: 0.48, p: { handR: [-0.12, 0.66, 0.38], wpn: [0.05, -0.35, 1], twist: 14, lean: 18, pelvis: [0, PEL - 0.04, 0.08], footL: [0.15, ANKLE, 0.14], smear: 1 }, e: E.in3 },
  { t: 0.56, p: { handR: [-0.12, 0.62, 0.4], wpn: [0.05, -0.45, 1], twist: 16, lean: 20, pelvis: [0, PEL - 0.05, 0.09], footL: [0.15, ANKLE, 0.14], smear: 0.3 }, e: E.out },
  { t: 0.82, p: { handR: [-0.22, 0.72, 0.22], wpn: [0.03, 0.8, 0.3], lean: 8 }, e: E.inOut },
  { t: 1, p: {}, e: E.inOut },
], GUARD);

// spring shell: pull into the shell, spin, pop out
const castT = track([
  { t: 0, p: {} },
  { t: 0.22, p: { pelvis: [0, PEL - 0.12, -0.02], lean: 38, headPitch: 30, tuck: 1, handR: [-0.16, 0.5, 0.1], handL: [0.16, 0.5, 0.1], wpn: [0.6, 0.2, 0.7], footR: [-0.1, ANKLE, 0], footL: [0.1, ANKLE, 0] }, e: E.out },
  { t: 0.5, p: { pelvis: [0, PEL - 0.12, 0], lean: 40, headPitch: 32, tuck: 1, hipYaw: -360, handR: [-0.16, 0.5, 0.1], handL: [0.16, 0.5, 0.1], wpn: [0.6, 0.2, 0.7], footR: [-0.1, ANKLE, 0], footL: [0.1, ANKLE, 0], smear: 1 }, e: E.inOut },
  { t: 0.62, p: { pelvis: [0, PEL - 0.1, 0], lean: 36, headPitch: 28, tuck: 0.8, hipYaw: -420, handR: [-0.16, 0.5, 0.1], handL: [0.16, 0.5, 0.1], wpn: [0.6, 0.2, 0.7], footR: [-0.1, ANKLE, 0], footL: [0.1, ANKLE, 0] }, e: E.out },
  { t: 0.8, p: { pelvis: [0, PEL + 0.02, 0], lean: -6, hipYaw: -360, handR: [-0.3, 0.9, 0.12], handL: [0.3, 0.9, 0.12], wpn: [0, 1, 0] }, e: E.back },
  { t: 1, p: { hipYaw: -360 }, e: E.inOut },
], GUARD);

// tidepool sanctuary: raise the staff, pearl blazing, then plant it in the ground
const specT = track([
  { t: 0, p: {} },
  { t: 0.3, p: { handR: [-0.12, 1.3, 0.12], wpn: [0, 1, 0.1], handL: [0.24, 1.1, 0.16], lean: -10, headPitch: -26, glow: 1, pelvis: [0, PEL + 0.02, 0] }, e: E.out },
  { t: 0.5, p: { handR: [-0.12, 1.34, 0.12], wpn: [0, 1, 0.05], handL: [0.26, 1.14, 0.16], lean: -12, headPitch: -28, glow: 1, pelvis: [0, PEL + 0.03, 0] }, e: E.inOut },
  { t: 0.6, p: { handR: [-0.1, 0.56, 0.36], wpn: [0, 1, 0.1], handL: [0.06, 0.62, 0.36], lean: 22, headPitch: 6, glow: 1, pelvis: [0, PEL - 0.08, 0.06], footR: [-0.16, ANKLE, 0], footL: [0.17, ANKLE, 0.08] }, e: E.in3 },
  { t: 0.86, p: { handR: [-0.1, 0.58, 0.34], wpn: [0, 1, 0.1], handL: [0.06, 0.64, 0.34], lean: 18, headPitch: 2, glow: 0.6, pelvis: [0, PEL - 0.07, 0.05], footR: [-0.16, ANKLE, 0], footL: [0.17, ANKLE, 0.08] }, e: E.out },
  { t: 1, p: { glow: 0.2 }, e: E.inOut },
], GUARD);

const hitT = track(hitKeys(GUARD, { tuck: 0.5 }), GUARD);
const deathT = track(deathKeys(B, GUARD, { end: { wpn: [-0.8, 0.1, 0.6], tuck: 1 } }), GUARD);

function victory(t: number): Pose {
  // a slow happy sway, staff tapping
  return offset(GUARD, {
    roll: 5 * S(t),
    pelvis: [0.02 * S(t), 0.01 * Math.abs(S(t)), 0],
    headPitch: -10,
    handL: [0.04, 0.3 + 0.05 * S(t * 2), 0.0],
    handR: [0, 0.03 * Math.abs(S(t)), 0],
    glow: 0.5 + 0.4 * S(t * 2),
  });
}

const RAW: Record<string, AnimSpec> = {
  idle: { frames: 12, loop: true, pose: idle, dur: 1.8 },
  run: { frames: 12, loop: true, pose: run, travel: 1.9, dur: 0.5 },
  attack: { frames: 14, loop: false, pose: atk, dur: 0.75 },
  cast: { frames: 18, loop: false, pose: castT, dur: 1.0 },
  special: { frames: 20, loop: false, pose: specT, dur: 1.4 },
  hit: { frames: 6, loop: false, pose: hitT, dur: 0.22 },
  death: { frames: 18, loop: false, pose: deathT, dur: 0.9 },
  victory: { frames: 16, loop: true, pose: victory, dur: 1.6 },
};
export const ANIMS = withSecondary(B, RAW);
export const trail = (spec: AnimSpec, t: number) => trailOf(spec, t, (p) => solve(p).tip, 4, 0.1);
export const CELL = { w: 200, h: 196, ax: 100, ay: 140 };
export const PPU = 50;

const art: HeroArt = { INK, PPU, CELL, STRIDE, ANIMS, draw, trail };
export default art;
export const BODY = B;
