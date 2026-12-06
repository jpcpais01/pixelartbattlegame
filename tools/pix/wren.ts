/**
 * Wren Songweaver, hand-drawn. A travelling bard-archer: auburn curls under a
 * floppy plum cap with a long golden plume, a teal doublet with gold buttons
 * and slashed sleeves, a short half-cape, a music-note sash, tall boots, and a
 * lyre-bow of pale ash whose curling horns are strung with glowing strings.
 */
import { Canvas, mat, hex, add, sub, mul, norm, dot, lerp3, type V3 } from './core';
import { track, offset, E, type Pose } from './anim';
import { HUMAN, basePose, solve as solveH, n1, v3, legs, arm, head, hpt, cpt, ppt, cape, flow, strand, facing, idleAnim, runAnim, hitKeys, deathKeys, withSecondary, type Body, type AnimSpec, type HeroArt } from './humanoid';

export const INK = hex('#0c0a10');
export const M = {
  doublet: mat(['#062a2c', '#0c4a4c', '#14706e', '#28988e', '#5ac4b4'], 'cloth'),
  slash: mat(['#5a4a1a', '#9a7e2a', '#d4b04a', '#f0d888', '#fff6d0'], 'cloth'),
  cape: mat(['#1e0a24', '#3a1444', '#5a2266', '#7c3488', '#a252aa'], 'cloth'),
  capeIn: mat(['#3a2e10', '#6a5420', '#9a7c34', '#c4a254', '#e6c87e'], 'cloth'),
  hat: mat(['#1e0a24', '#3a1444', '#5a2266', '#7c3488', '#a252aa'], 'cloth'),
  plume: mat(['#7a4a08', '#c48014', '#f0b42a', '#ffdc6a', '#fff6c0'], 'cloth', { emis: 0.1 }),
  pants: mat(['#2a2018', '#46382a', '#685440', '#8a725a', '#ae9478'], 'cloth'),
  boot: mat(['#160c08', '#2c1a10', '#46301c', '#64462a', '#86623e'], 'soft'),
  skin: mat(['#5a3a2c', '#a06c54', '#e4b090', '#f8d4b8', '#fff0e2'], 'soft', { ink: hex('#2a1610') }),
  hair: mat(['#2a0a04', '#4e160a', '#7a2a12', '#a8461e', '#d06e36'], 'soft'),
  gold: mat(['#4a2c06', '#8a5e10', '#c8962a', '#f0c85a', '#fff0b0'], 'metal'),
  ash: mat(['#4a3a2a', '#7e6a50', '#b4a07c', '#dacca8', '#f6eed6'], 'soft'),
  string: mat(['#5ad8c8', '#a8fff0', '#e0fffa', '#ffffff', '#ffffff'], 'flat', { tone: 1, emis: 0.8 }),
  note: mat(['#2a8a7a', '#5ae0c8', '#b0fff0', '#ffffff', '#ffffff'], 'flat', { tone: 2, emis: 0.9 }),
  eye: mat(['#06140e', '#0c2418', '#163a28', '#7affc8', '#ffffff'], 'flat', { tone: 0 }),
};

const B: Body = { ...HUMAN, shoulder: 0.18, hip: 0.09, thigh: 0.28, shin: 0.29, torso: 0.3, stance: 0.11 };
const ANKLE = B.ankle;
const PEL = 0.61;

export const BASE: Pose = basePose(B, {
  pelvis: [0, PEL, 0],
  lean: 3,
  headPitch: -6,
  handR: [-0.2, 0.66, 0.1],
  handL: [0.22, 0.66, 0.14],
  footR: [-0.11, ANKLE, 0.07],
  footL: [0.12, ANKLE, -0.05],
  aim: [0.3, -0.5, 1],
  pull: 0, draw: 0, arrow: 0, strum: 0,
  cape: 0.15, hair: 0.2,
});

function solve(p: Pose) {
  const a = norm(v3(p, 'aim'));
  const hl = v3(p, 'handL');
  const nock = sub(hl, mul(a, 0.1 + 0.42 * n1(p, 'draw')));
  const pull = Math.min(1, n1(p, 'pull'));
  const r = solveH(B, { ...p, handR: lerp3(v3(p, 'handR'), nock, pull) });
  let bu = sub([0.1, 1, 0], mul(a, dot([0.1, 1, 0], a)));
  bu = norm(bu);
  return { ...r, a, bu, pull };
}

export function draw(cv: Canvas, p: Pose, o: { t?: number } = {}): Record<string, V3> {
  const r = solve(p);
  const glow = n1(p, 'glow');
  const t = o.t ?? 0;
  const back = mul(r.fwd, -1);
  cape(cv, r, p, M.cape, M.capeIn, { len: 0.42, w0: 0.13, w1: 0.17 });
  // quiver
  const q0 = cpt(r, 0.1, -0.16, -0.13), q1 = cpt(r, -0.08, 0.18, -0.15);
  cv.capsule('quiver', M.boot, q0, q1, 0.045, 0.04, { bias: -0.04 });
  for (let i = 0; i < 3; i++) cv.capsule('fletch' + i, i === 1 ? M.plume : M.slash, add(q1, mul(r.right, (i - 1) * 0.025)), add(add(q1, mul(r.right, (i - 1) * 0.03)), mul(norm(sub(q1, q0)), 0.08)), 0.014, 0.006, { bias: -0.045 });
  legs(cv, r, p, { thigh: M.pants, shin: M.boot, boot: M.boot, cuff: M.boot, rT: 0.075, rS: 0.066, rB: [0.055, 0.05, 0.11] });
  for (const s of ['R', 'L'] as const) {
    const kn = s === 'R' ? r.knR : r.knL;
    cv.ellipsoid('bootTop' + s, M.boot, add(kn, [0, -0.04, 0]), [0.075, 0.05, 0.075], r.Rp, { bias: 0.006 });
  }
  cv.ellipsoid('pelvis', M.pants, add(r.pelvis, [0, -0.01, 0]), [0.135, 0.105, 0.115], r.Rp);
  // doublet skirt
  cv.ellipsoid('skirt', M.doublet, ppt(r, p, 0, -0.02, 0), [0.15, 0.09, 0.13], r.Rp, { bias: 0.006 });
  cv.ellipsoid('waist', M.doublet, cpt(r, 0, -0.14, 0), [0.13, 0.11, 0.11], r.Rc);
  cv.ellipsoid('chest', M.doublet, r.chest, [0.16, 0.15, 0.125], r.Rc);
  if (facing(cv, r.fwd) > -0.1) {
    for (let i = 0; i < 4; i++) cv.ellipsoid('btn' + i, M.gold, cpt(r, 0, 0.1 - i * 0.07, 0.125 - Math.abs(i - 1.5) * 0.005), [0.016, 0.016, 0.01], r.Rc, { bias: 0.03 });
    cv.ellipsoid('collar', M.slash, cpt(r, 0, 0.16, 0.04), [0.1, 0.03, 0.08], r.Rc, { bias: 0.02 });
  }
  // sash over the shoulder with a note badge
  cv.capsule('sash', M.slash, cpt(r, -0.15, 0.12, 0.03), cpt(r, 0.12, -0.18, 0.11), 0.026, 0.026, { bias: 0.016 });
  if (facing(cv, r.fwd) > -0.1) cv.decal('noteBadge', M.note, cpt(r, -0.02, -0.03, 0.14), [' XX', ' X ', 'XX '], { X: 2 }, { depthBias: 0.04, noLine: true });
  cv.ellipsoid('belt', M.boot, ppt(r, p, 0, 0.07, 0), [0.14, 0.03, 0.12], r.Rp, { bias: 0.012 });
  // ---- head: curls, cap and plume
  head(cv, r, { skin: M.skin, eye: M.eye, r: [0.128, 0.14, 0.13], eyeY: 0.005, eyeX: 0.05, eyeTone: 0 });
  for (const [x, y, z] of [[-0.1, 0.0, -0.02], [0.1, 0.0, -0.02], [-0.06, -0.02, -0.09], [0.06, -0.02, -0.09], [0, 0.0, -0.11]]) cv.ellipsoid('curl' + x + z, M.hair, hpt(r, x, y, z), [0.055, 0.06, 0.055], r.Rh, { bias: 0.002 });
  cv.ellipsoid('hairTop', M.hair, hpt(r, 0, 0.05, -0.02), [0.136, 0.1, 0.136], r.Rh, { clipBelow: 0.0 });
  const hc = hpt(r, 0.03, 0.12, -0.03);
  cv.ellipsoid('hat', M.hat, hc, [0.15, 0.06, 0.14], r.Rh, { bias: 0.02 });
  cv.ellipsoid('hatFlop', M.hat, hpt(r, 0.1, 0.14, -0.06), [0.09, 0.06, 0.09], r.Rh, { bias: 0.022 });
  cv.ellipsoid('hatBand', M.gold, hpt(r, 0.03, 0.1, -0.03), [0.152, 0.015, 0.142], r.Rh, { bias: 0.024 });
  const plume = flow(r, p, hpt(r, -0.08, 0.13, -0.02), { len: 0.36, n: 5, dir: add(add(back, mul(r.up, 0.9)), mul(r.right, 0.3)), back: 1, grav: 0.5, side: 0.7, wave: 0.4, t, stiff: 0.6 });
  strand(cv, 'plume', M.plume, plume, 0.035, 0.012, { bias: 0.025 });
  // ---- arms: slashed puffed sleeves
  for (const s of ['R', 'L'] as const) {
    arm(cv, r, s, { upper: M.doublet, fore: M.doublet, hand: M.skin, rU: 0.05, rF: 0.045, rH: 0.04, foreEnd: 0.04 });
    const sh = s === 'R' ? r.shR : r.shL, el = s === 'R' ? r.elR : r.elL;
    cv.ellipsoid('puff' + s, M.doublet, add(sh, mul(sub(el, sh), 0.3)), [0.068, 0.07, 0.068], r.Rc, { bias: 0.012 });
    cv.capsule('slashS' + s, M.slash, add(sh, mul(sub(el, sh), 0.12)), add(sh, mul(sub(el, sh), 0.5)), 0.016, 0.016, { bias: 0.018, decal: true });
  }
  // ---- lyre-bow: limbs that curl out at the horns, three strings across the grip
  const g = r.haL, a = r.a, bu = r.bu, dr = n1(p, 'draw');
  const side = norm(sub(a, mul(bu, dot(a, bu))));
  const limb = (k: number): V3 => {
    const ak = Math.abs(k);
    const curl = ak > 0.75 ? (ak - 0.75) * 0.5 : 0;
    return add(add(g, mul(bu, 0.4 * k)), mul(side, -(0.13 + 0.07 * dr) * k * k + 0.02 + curl));
  };
  const pts: V3[] = [];
  for (let i = 0; i <= 10; i++) pts.push(limb(-1 + i / 5));
  for (let i = 0; i < 10; i++) {
    const k = Math.abs(-1 + (i + 0.5) / 5);
    cv.capsule('bow' + i, M.ash, pts[i], pts[i + 1], 0.03 - 0.012 * k, 0.03 - 0.012 * Math.min(1, k + 0.2), { bias: 0.03 });
  }
  cv.capsule('grip', M.gold, limb(-0.12), limb(0.12), 0.032, 0.032, { bias: 0.035 });
  const top = pts[9], bot = pts[1];
  const nockAt = r.pull > 0.5 ? r.haR : lerp3(top, bot, 0.5);
  const sm = n1(p, 'strum') + glow * 0.3;
  const sM = sm > 0.3 ? M.note : M.string;
  cv.capsule('stringT', sM, top, nockAt, 0.008, 0.008, { bias: 0.02, noLine: true, snapEnds: false });
  cv.capsule('stringB', sM, bot, nockAt, 0.008, 0.008, { bias: 0.02, noLine: true, snapEnds: false });
  for (const k of [0.55, 0.75]) cv.capsule('lyre' + k, sM, limb(k), limb(-k), 0.006, 0.006, { bias: 0.025, noLine: true, snapEnds: false });
  if (n1(p, 'arrow') > 0.5) {
    const tail = r.pull > 0.5 ? r.haR : add(r.haR, mul(a, 0.05));
    const tipA = add(tail, mul(a, 0.6));
    cv.capsule('arrow', M.ash, tail, tipA, 0.014, 0.014, { bias: 0.04 });
    cv.poly('arrowHead', M.gold, [add(tipA, mul(a, 0.07)), add(tipA, mul(bu, 0.035)), add(tipA, mul(a, -0.02)), add(tipA, mul(bu, -0.035))], { bias: 0.045 });
  }
  return { handR: r.haR, handL: r.haL, head: r.head, chest: r.chest, tip: add(g, mul(a, 0.3)), footR: r.anR, footL: r.anL };
}

// ------------------------------------------------------------------ animation
const S = (t: number) => Math.sin(t * Math.PI * 2);
const GUARD = BASE;
export const STRIDE = 0.56;

const idle = idleAnim(GUARD, { breath: 1.1, sway: 1.4, extra: (t) => ({ aim: [0, 0.04 * S(t + 0.2), 0], headYaw: 6 * S(t * 0.5), hipYaw: 3 * S(t) }) });
const run = runAnim(B, GUARD, {
  stride: STRIDE, lift: 0.11, lean: 9, bob: 0.024, swing: 0.11,
  hands: () => ({ handL: [-0.02, 0.06, -0.08], aim: [0.2, 0.35, -0.6] }),
});

const DRAWN: Pose = { handL: [0.04, 1.0, 0.48], aim: [0, 0.04, 1], pull: 1, draw: 1, arrow: 1, twist: -40, hipYaw: -24, headYaw: 52, lean: 0, footR: [-0.12, ANKLE, -0.02], footL: [0.12, ANKLE, 0.1] };
const atk = track([
  { t: 0, p: {} },
  { t: 0.18, p: { handR: [-0.12, 0.9, -0.12], handL: [0.12, 0.78, 0.3], aim: [0.1, 0.2, 1], arrow: 1, twist: -16, hipYaw: -10, headYaw: 20 }, e: E.out },
  { t: 0.26, p: { handL: [0.08, 0.92, 0.4], aim: [0.05, 0.08, 1], pull: 1, draw: 0.1, arrow: 1, twist: -26, hipYaw: -16, headYaw: 34 }, e: E.inOut },
  { t: 0.44, p: { ...DRAWN }, e: E.out },
  { t: 0.48, p: { ...DRAWN, draw: 1.04 }, e: E.inOut },
  { t: 0.5, p: { ...DRAWN, pull: 0, arrow: 0, draw: 0, strum: 1, handR: [-0.14, 1.08, -0.1] }, e: E.lin },
  { t: 0.64, p: { ...DRAWN, pull: 0, arrow: 0, draw: 0, strum: 0.4, handR: [-0.22, 1.02, -0.2], handL: [0.05, 1.02, 0.46], aim: [0, 0.12, 1] }, e: E.out3 },
  { t: 1, p: {}, e: E.inOut },
], GUARD);

// ballad: the bow held flat like a lyre across the chest, strummed twice
const LYRE: Pose = { handL: [0.12, 0.92, 0.26], aim: [-0.9, 0.2, 0.3], twist: -10, headPitch: 6, headYaw: -10, lean: -2 };
const castT = track([
  { t: 0, p: {} },
  { t: 0.24, p: { ...LYRE, handR: [-0.04, 0.96, 0.32], glow: 0.4 }, e: E.out },
  { t: 0.34, p: { ...LYRE, handR: [-0.1, 0.8, 0.34], strum: 1, glow: 0.8 }, e: E.in },
  { t: 0.42, p: { ...LYRE, handR: [-0.04, 0.98, 0.32], strum: 0.4, glow: 0.8 }, e: E.out },
  { t: 0.5, p: { ...LYRE, handR: [-0.14, 0.76, 0.36], strum: 1, glow: 1, lean: -8, headPitch: -10 }, e: E.in },
  { t: 0.7, p: { ...LYRE, handR: [-0.3, 0.84, 0.2], strum: 0.3, glow: 0.5, lean: -8, headPitch: -10 }, e: E.out3 },
  { t: 1, p: { glow: 0 }, e: E.inOut },
], GUARD);

// crescendo: bow lifted overhead, one great sweeping strum, head thrown back
const UP: Pose = { handL: [0.06, 1.42, 0.14], aim: [-0.9, 0.1, 0.4], lean: -16, headPitch: -26, twist: 0, hipYaw: 0, footR: [-0.15, ANKLE, -0.1], footL: [0.15, ANKLE, 0.12] };
const specT = track([
  { t: 0, p: {} },
  { t: 0.3, p: { ...UP, handR: [0.0, 1.52, 0.22], glow: 0.8 }, e: E.out },
  { t: 0.52, p: { ...UP, handR: [0.02, 1.56, 0.24], glow: 1, pelvis: [0, PEL + 0.02, -0.02] }, e: E.inOut },
  { t: 0.6, p: { ...UP, handR: [-0.36, 1.1, 0.3], strum: 1, glow: 1, lean: -6, headPitch: -6, pelvis: [0, PEL - 0.03, 0.02] }, e: E.in3 },
  { t: 0.86, p: { ...UP, handR: [-0.4, 1.0, 0.24], strum: 0.6, glow: 0.7, lean: -6, headPitch: -6, pelvis: [0, PEL - 0.03, 0.02] }, e: E.out },
  { t: 1, p: { glow: 0 }, e: E.inOut },
], GUARD);

const hitT = track(hitKeys(GUARD), GUARD);
const deathT = track(deathKeys(B, GUARD, { end: { aim: [0.6, -0.3, 0.6] } }), GUARD);

function victory(t: number): Pose {
  // plays a jaunty tune, toe tapping
  const k = Math.max(0, S(t * 2));
  return offset(GUARD, {
    ...{ handL: [-0.1, 0.26, 0.12], aim: [-1.2, 0.7, -0.7] },
    handR: [0.16, 0.3 - 0.08 * k, 0.22],
    strum: k,
    headYaw: -8, headPitch: 6 * S(t * 2), roll: 3 * S(t),
    footL: [0, 0.04 * k, 0],
    glow: 0.3 * k,
  });
}

const RAW: Record<string, AnimSpec> = {
  idle: { frames: 12, loop: true, pose: idle, dur: 1.6 },
  run: { frames: 12, loop: true, pose: run, travel: 2.2, dur: 0.46 },
  attack: { frames: 14, loop: false, pose: atk, dur: 0.8 },
  cast: { frames: 16, loop: false, pose: castT, dur: 1.0 },
  special: { frames: 20, loop: false, pose: specT, dur: 1.4 },
  hit: { frames: 6, loop: false, pose: hitT, dur: 0.22 },
  death: { frames: 18, loop: false, pose: deathT, dur: 0.9 },
  victory: { frames: 16, loop: true, pose: victory, dur: 1.2 },
};
export const ANIMS = withSecondary(B, RAW);
export const CELL = { w: 200, h: 210, ax: 100, ay: 150 };
export const PPU = 50;

const art: HeroArt = { INK, PPU, CELL, STRIDE, ANIMS, draw };
export default art;
