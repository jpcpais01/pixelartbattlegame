/**
 * Mirelle Tidecaller — Hunter / Oracle, water. A graceful sea-elf archer with a
 * long flowing aqua-teal mane, pointed ears, a pearl-and-coral circlet, a white
 * seafoam and deep-teal gown with a scale-patterned bodice, a shell quiver and a
 * curved bow of living water (coral grip) held in her left hand.
 *
 * The bow lives on its own matrix ("bow", chest space), both hands are solved
 * with 2-bone IK: the left onto the grip, the right onto the nocking point of
 * the string while drawing.
 */
import { ramp, hex } from '../color';
import { type HeroArt, humanoidRig, idlePose, runPose, hitPose, addPose, track, pat, S, C, vnoise } from '../kit';
import { Builder, type Pose, type Rig } from '../sdf';
import { type M, type V3, mul, trans, rot, inv, apply, easeOut, easeIn, clamp } from '../mat';

const rig = humanoidRig({ hip: 0.7, torso: 0.95, shoulder: 0.2, arm: 1.02, leg: 1.04, hipW: 0.085, neck: 0.075 });

// ---------------------------------------------------------------- materials

const hairPat = (lx: number, ly: number, lz: number) => (vnoise(lx * 34, ly * 2.5, lz * 34) > 0.66 ? -0.7 : 0);
const waterPat = (_lx: number, _ly: number, _lz: number, wx: number, wy: number, wz: number) => (vnoise(wx * 9, wy * 9 + wz * 3, wz * 9) > 0.62 ? 1 : 0);

const materials: HeroArt['materials'] = {
  hair: { ramp: ramp('#2fc3bd', { shift: 18, spread: 0.95 }), sheen: 0.9, pattern: hairPat },
  skin: { ramp: ramp('#f7e0d4', { shift: 4, spread: 0.5 }), sheen: 0.6, outline: hex('#2c2034') },
  dressW: { ramp: ramp('#e6f5f0', { shift: 14, spread: 0.85 }), sheen: 0.8, pattern: pat.bands(8, 0.5, 1) },
  dressT: { ramp: ramp('#14707a', { shift: 12 }), sheen: 0.85, pattern: pat.mottle(9, 0.3) },
  bodice: { ramp: ramp('#178a90', { shift: 14 }), metal: 0.5, pattern: pat.scales(20, 0.9) },
  coral: { ramp: ramp('#ff6a5c', { shift: 12, hiWarm: 0.5 }), sheen: 0.9 },
  pearl: { ramp: ramp('#efe8f2', { shift: 10 }), metal: 0.9 },
  shell: { ramp: ramp('#e8d6c8', { shift: 14 }), sheen: 0.9, pattern: pat.bands(16, 0.7, 1) },
  water: { ramp: ramp('#45d8ff', { shift: 10, spread: 0.8 }), emissive: 0.75, metal: 0.6, pattern: waterPat },
  waterCore: { ramp: ramp('#bff8ff', { shift: 6 }), emissive: 1, flat: 4 },
  eye: { ramp: [hex('#0b2a3c'), hex('#0f3a52'), hex('#134a66'), hex('#1b6080'), hex('#2a7a9a')], flat: 1 },
  mouth: { ramp: [hex('#8a3a48'), hex('#9c4654'), hex('#ae5260'), hex('#c0606c'), hex('#d27078')], flat: 2 },
};

// ---------------------------------------------------------------- bow + IK

type P = Pose & Record<string, V3 | undefined>;
const R2D = 180 / Math.PI;
const v3 = {
  sub: (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  add: (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
  mul: (a: V3, s: number): V3 => [a[0] * s, a[1] * s, a[2] * s],
  dot: (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  len: (a: V3) => Math.hypot(a[0], a[1], a[2]),
  norm: (a: V3): V3 => {
    const l = Math.hypot(a[0], a[1], a[2]) || 1;
    return [a[0] / l, a[1] / l, a[2] / l];
  },
  cross: (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
};

/** bow frame: origin = grip, +z = arrow direction, +y = upper limb; string rests at z = -BRACE */
const BRACE = 0.18;
function bowMatrix(world: Record<string, M>, p: P): M {
  const T = p.bowT ?? [0, 0, 0];
  const R = p.bowR ?? [0, 0, 0];
  return mul(world['chest'], mul(trans(T[0], T[1], T[2]), rot(R[0], R[1], R[2])));
}

function ikArm(r: Rig, B: Builder, side: 'R' | 'L', target: V3, pole: V3): { arm: V3; elbow: V3; err: number } {
  const Msh = B.world['shoulder' + side];
  const p = apply(inv(Msh), target);
  const L1 = Math.abs(r['elbow' + side].offset[1]);
  const L2 = Math.abs(r['hand' + side].offset[1]);
  const d = v3.len(p);
  const dir = v3.norm(p);
  const dc = clamp(d, Math.abs(L1 - L2) + 0.01, (L1 + L2) * 0.995);
  const cosA = clamp((L1 * L1 + dc * dc - L2 * L2) / (2 * L1 * dc), -1, 1);
  const sinA = Math.sqrt(1 - cosA * cosA);
  let q = v3.sub(pole, v3.mul(dir, v3.dot(pole, dir)));
  if (v3.len(q) < 1e-4) q = [0, 0, -1];
  q = v3.norm(q);
  const e = v3.add(v3.mul(dir, L1 * cosA), v3.mul(q, L1 * sinA));
  const u = v3.norm(e);
  const f = v3.norm(v3.sub(v3.mul(dir, dc), e));
  const y = v3.mul(u, -1);
  let zc = v3.sub(f, v3.mul(u, v3.dot(f, u)));
  if (v3.len(zc) < 1e-4) zc = v3.sub(q, v3.mul(u, v3.dot(q, u)));
  const z = v3.norm(zc);
  const x = v3.cross(y, z);
  const rx = Math.asin(clamp(-z[1], -1, 1)) * R2D;
  const ry = Math.atan2(z[0], z[2]) * R2D;
  const rz = Math.atan2(x[1], y[1]) * R2D;
  const bend = Math.acos(clamp(v3.dot(u, f), -1, 1)) * R2D;
  return { arm: [rx, ry, rz], elbow: [-bend, 0, 0], err: d - dc };
}

/** left hand onto the bow grip, right hand onto the drawn string (when `draw` is set) */
function solve(p0: P): P {
  const p: P = { ...p0 };
  const B = new Builder(rig, p, 0, []);
  const G = bowMatrix(B.world, p);
  if (!(p.freeL && p.freeL[0] > 0.5)) {
    const s = ikArm(rig, B, 'L', apply(G, [0, -0.02, -0.02]), p.poleL ?? [0.6, -0.8, -0.2]);
    p.armL = s.arm;
    p.elbowL = s.elbow;
    if (process.env.MIR_IK && Math.abs(s.err) > 0.01) console.warn('ik L', s.err.toFixed(3));
  }
  if (p.draw) {
    const s = ikArm(rig, B, 'R', apply(G, [0, 0.02, -BRACE - p.draw[0]]), p.poleR ?? [-0.6, -0.5, -0.6]);
    p.armR = s.arm;
    p.elbowR = s.elbow;
    if (process.env.MIR_IK && Math.abs(s.err) > 0.01) console.warn('ik R', s.err.toFixed(3));
  }
  return p;
}

// ---------------------------------------------------------------- build

function ensureBow(b: Builder, ctx: { anim: string; t: number }): P {
  const p = anims[ctx.anim].pose(ctx.t) as P;
  if (!b.world['bow']) b.world['bow'] = bowMatrix(b.world, p);
  return p;
}

function buildBow(b: Builder, p: P, fx: Record<string, number>, t: number) {
  const draw = p.draw ? p.draw[0] : 0;
  const bend = draw * 0.35; // limbs flex when drawn
  const g = 'bow';
  b.cyl(g, [0, 0, 0], 0.042, 0.075, 0.015, 'coral', { group: 'bGrip' });
  for (const sy of [-1, 1]) {
    const pts: V3[] = [
      [0, sy * 0.06, 0.0],
      [0, sy * 0.22, -0.03 - bend * 0.2],
      [0, sy * 0.36, -0.1 - bend * 0.5],
      [0, sy * 0.45, -BRACE - bend],
      [0, sy * 0.52, -BRACE + 0.05 - bend],
    ];
    const rr = [0.055, 0.046, 0.036, 0.027, 0.014];
    for (let i = 0; i < 4; i++) b.cone(g, pts[i], pts[i + 1], rr[i], rr[i + 1], 'water', { group: 'bLimb', k: 0.03 });
    // coral fins at the grip
    b.cone(g, [0, sy * 0.05, 0.02], [0, sy * 0.12, 0.09], 0.03, 0.008, 'coral', { group: 'bFin' + sy });
    // string: tip -> nock
    const tip: V3 = [0, sy * 0.45, -BRACE - bend];
    const nock: V3 = [0, 0.02, -BRACE - draw];
    b.cone(g, tip, nock, 0.019, 0.019, 'waterCore', { group: 'bString' });
  }
  // droplets orbiting the bow
  for (let i = 0; i < 4; i++) {
    const a = t * Math.PI * 2 + i * 1.7;
    const y = Math.sin(a + i) * 0.36;
    b.sphere(g, [Math.cos(a) * 0.06, y, -0.08 + Math.sin(a) * 0.08], 0.022, 'waterCore', { group: 'bDrop' + i });
  }
  // arrow of water
  if ((fx.arrow ?? 0) > 0) {
    const ch = 1 + (fx.charge ?? 0) * 0.8;
    const nz = -BRACE - draw;
    b.cone(g, [0, 0.02, nz], [0, 0.02, 0.24], 0.022, 0.022, 'waterCore', { group: 'aShaft' });
    b.cone(g, [0, 0.02, 0.2], [0, 0.02, 0.2 + 0.16 * ch], 0.055 * ch, 0.01, 'water', { group: 'aHead' });
    for (const sx of [-1, 1]) b.cone(g, [0, 0.02, nz + 0.02], [sx * 0.05, 0.04, nz + 0.1], 0.025, 0.008, 'coral', { group: 'aFletch' });
    if ((fx.charge ?? 0) > 0) b.torus(g, [0, 0.02, 0.12], 0.07 * ch, 0.022, 'waterCore', { group: 'aRing', rot: [90, 0, 0] });
  }
}

function build(b: Builder, ctx: { anim: string; t: number; fx: Record<string, number> }) {
  const p = ensureBow(b, ctx);
  const fx = ctx.fx;
  const t = ctx.t;
  const cloth = fx.cloth ?? 0;
  const hairF = fx.hair ?? 0.2;
  const sway = S(t) * 3;

  // --- skirt layers
  b.ellip('hips', [0, 0.03, 0], [0.14, 0.11, 0.11], 'bodice', { group: 'body', k: 0.04 });
  b.cone('hips', [0, 0.04, 0], [0, -0.34, -0.01], 0.15, 0.25, 'dressW', { group: 'skirt', k: 0.03, rot: [-cloth * 8, 0, 0], scale: [1, 1, 0.82] });
  b.torus('hips', [0, -0.355, -0.01], 0.235, 0.032, 'dressT', { group: 'skirtHem', rot: [-cloth * 8, 0, 0], scale: [1, 1, 0.82] });
  b.torus('hips', [0, 0.07, 0], 0.15, 0.028, 'pearl', { group: 'sash', scale: [1, 1, 0.82] });
  b.sphere('hips', [0.06, 0.07, 0.125], 0.035, 'pearl', { group: 'sashPearl' });
  // flowing teal train behind and side tails of the sash
  b.ellip('hips', [0, -0.22, -0.17 - cloth * 0.1], [0.2, 0.22, 0.035], 'dressT', { group: 'train', k: 0.06, rot: [22 + cloth * 40 + sway * 2, 0, 0] });
  b.cone('hips', [0.08, 0.05, 0.11], [0.12, -0.25, 0.15 - cloth * 0.12], 0.03, 0.025, 'dressT', { group: 'sashTail', rot: [sway, 0, 0] });

  // --- torso
  b.ellip('spine', [0, 0.05, 0], [0.14, 0.13, 0.11], 'bodice', { group: 'body', k: 0.05 });
  b.ellip('chest', [0, 0.03, 0.0], [0.18, 0.17, 0.135], 'bodice', { group: 'chest', k: 0.03 });
  b.ellip('chest', [0, 0.14, 0.0], [0.2, 0.07, 0.14], 'dressW', { group: 'collar', k: 0.03 });
  b.torus('chest', [0, 0.17, 0.0], 0.13, 0.022, 'pearl', { group: 'necklace', scale: [1, 1, 0.9] });
  b.sphere('chest', [0, 0.13, 0.15], 0.03, 'coral', { group: 'pendant' });
  b.cyl('neck', [0, 0.0, 0], 0.06, 0.06, 0.03, 'skin', { group: 'neck' });

  // --- head
  b.sphere('head', [0, 0.1, 0.01], 0.18, 'skin', { group: 'face', k: 0.02 });
  b.ellip('head', [0, 0.02, 0.07], [0.12, 0.08, 0.1], 'skin', { group: 'face', k: 0.06 });
  for (const sx of [-1, 1]) {
    b.ellip('head', [sx * 0.066, 0.085, 0.16], [0.03, 0.04, 0.02], 'eye', { group: 'eyes' });
    // pointed ears sweeping back
    b.cone('head', [sx * 0.16, 0.09, -0.01], [sx * 0.31, 0.19, -0.07], 0.045, 0.01, 'skin', { group: 'ear' + sx, k: 0.02 });
  }
  b.box('head', [0, -0.015, 0.17], [0.022, 0.007, 0.01], 0.005, 'mouth', { group: 'mouth' });

  // hair: crown cap, bangs, side locks, and the big flowing mane down the back
  b.ellip('head', [0, 0.16, -0.03], [0.205, 0.16, 0.2], 'hair', { group: 'hair', k: 0.04 });
  b.ellip('head', [0, 0.2, 0.11], [0.15, 0.07, 0.08], 'hair', { group: 'hair', k: 0.05, rot: [20, 0, 0] });
  b.ellip('head', [-0.08, 0.18, 0.14], [0.08, 0.06, 0.05], 'hair', { group: 'hair', k: 0.04, rot: [30, 0, -30] });
  for (const sx of [-1, 1]) {
    const lk = S(t + 0.2) * 0.015 * sx;
    b.cone('head', [sx * 0.165, 0.12, 0.05], [sx * 0.2 + lk, -0.12, 0.08], 0.08, 0.05, 'hair', { group: 'lock' + sx, k: 0.03 });
    b.cone('head', [sx * 0.2 + lk, -0.12, 0.08], [sx * 0.18 + lk * 2, -0.28, 0.07 + hairF * 0.06], 0.05, 0.015, 'hair', { group: 'lock' + sx, k: 0.03 });
  }
  // mane: hangs under gravity in world space (not stiffly glued to the neck), streaming back from the
  // chest's facing with hairF; built from overlapping flat ellipsoids aligned to each segment
  {
    const Wi = inv(b.world['world']);
    let prev = apply(Wi, b.pt('head', [0, 0.12, -0.12]));
    const cb = apply(Wi, b.pt('chest', [0, 0, -1]));
    const c0 = apply(Wi, b.pt('chest'));
    let bx = cb[0] - c0[0], bz = cb[2] - c0[2];
    const bl = Math.hypot(bx, bz) || 1;
    bx /= bl;
    bz /= bl;
    const yawB = Math.atan2(bx, bz) * R2D;
    const seg = 4;
    for (let i = 1; i <= seg; i++) {
      const u = i / seg;
      const aDeg = 6 + hairF * (20 + 60 * u * u) + 6 * S(t - u * 0.35) + (i === 1 ? 16 : 0);
      const ar = (aDeg * Math.PI) / 180;
      const len = 0.17;
      const side = Math.sin((t - u * 0.4) * Math.PI * 2) * 0.025 * u * (1 + hairF);
      const d: V3 = [bx * Math.sin(ar) + bz * side, -Math.cos(ar), bz * Math.sin(ar) - bx * side];
      const mid = v3.add(prev, v3.mul(d, len * 0.5));
      const w = 0.19 - 0.022 * i;
      b.ellip('world', mid, [w, len * 0.62, 0.06], 'hair', { group: 'mane', k: 0.05, rot: [-aDeg, yawB, 0] });
      prev = v3.add(prev, v3.mul(d, len));
    }
    // tapered tips
    const ar = ((10 + hairF * 80) * Math.PI) / 180;
    const d: V3 = [bx * Math.sin(ar), -Math.cos(ar), bz * Math.sin(ar)];
    for (const sx of [-1, 1]) {
      const off: V3 = [bz * sx * 0.07, 0, -bx * sx * 0.07];
      b.cone('world', v3.add(prev, off), v3.add(v3.add(prev, v3.mul(off, 1.4)), v3.mul(d, 0.16)), 0.065, 0.015, 'hair', { group: 'mane', k: 0.04 });
    }
  }

  // pearl-and-coral circlet
  b.torus('head', [0, 0.17, 0.0], 0.195, 0.022, 'pearl', { group: 'circlet', rot: [-14, 0, 0] });
  b.sphere('head', [0, 0.215, 0.2], 0.036, 'pearl', { group: 'circletGem' });
  for (const sx of [-1, 1]) {
    b.cone('head', [sx * 0.03, 0.22, 0.19], [sx * 0.1, 0.33, 0.16], 0.026, 0.01, 'coral', { group: 'coralC' + sx });
    b.cone('head', [sx * 0.07, 0.27, 0.175], [sx * 0.03, 0.34, 0.16], 0.02, 0.008, 'coral', { group: 'coralC' + sx });
  }

  // --- arms: shell pauldrons, bare upper arms, teal bracers
  for (const sd of ['R', 'L'] as const) {
    const sx = sd === 'R' ? -1 : 1;
    b.ellip('shoulder' + sd, [sx * 0.03, 0.04, 0], [0.09, 0.07, 0.09], 'pearl', { group: 'paul' + sd, rot: [0, 0, sx * 20] });
    b.cone('arm' + sd, [0, -0.02, 0], [0, -0.24, 0], 0.055, 0.05, 'dressW', { group: 'arm' + sd, k: 0.03 });
    b.cone('elbow' + sd, [0, -0.02, 0], [0, -0.2, 0], 0.048, 0.05, 'dressT', { group: 'fore' + sd, k: 0.02 });
    b.torus('elbow' + sd, [0, -0.04, 0], 0.052, 0.018, 'pearl', { group: 'cuff' + sd });
    b.sphere('hand' + sd, [0, -0.02, 0.01], 0.05, 'skin', { group: 'hand' + sd });
  }

  // --- legs: teal leggings, shell-cuffed boots
  for (const sd of ['R', 'L'] as const) {
    b.cone('thigh' + sd, [0, 0, 0], [0, -0.31, 0], 0.07, 0.055, 'dressT', { group: 'leg' + sd, k: 0.04 });
    b.cone('knee' + sd, [0, -0.02, 0], [0, -0.3, 0], 0.052, 0.05, 'dressT', { group: 'shin' + sd, k: 0.03 });
    b.torus('knee' + sd, [0, -0.12, 0], 0.058, 0.02, 'pearl', { group: 'bootCuff' + sd });
    b.ellip('foot' + sd, [0, -0.01, 0.055], [0.055, 0.045, 0.115], 'dressW', { group: 'boot' + sd, k: 0.03 });
  }

  // --- shell quiver at the right hip, coral-fletched arrows
  b.cone('hips', [-0.19, -0.18, -0.06], [-0.23, 0.1, -0.12], 0.042, 0.062, 'shell', { group: 'quiver', k: 0.02 });
  b.cone('hips', [-0.19, -0.18, -0.06], [-0.18, -0.26, -0.04], 0.042, 0.012, 'shell', { group: 'quiver', k: 0.02 });
  for (let i = 0; i < 3; i++) {
    const ox = (i - 1) * 0.025;
    b.cone('hips', [-0.23 + ox, 0.1, -0.12], [-0.25 + ox * 2, 0.2, -0.15], 0.022, 0.022, i === 1 ? 'coral' : 'pearl', { group: 'fletch' + i });
  }

  // --- bow
  buildBow(b, p, fx, t);
}

// ---------------------------------------------------------------- animation

const F = (i: number, n: number) => i / (n - 1);
const V = (x: number, y: number, z: number): V3 => [x, y, z];

// relaxed: bow held low in the left hand, limbs vertical, right hand at rest
const relaxed = (o: Partial<Record<string, V3>> = {}): P => ({
  hips: [0, 8, -3],
  spine: [-2, -4, 2],
  chest: [-2, -4, 1],
  head: [-4, 0, -4],
  armR: [6, 0, -14],
  elbowR: [-24, 0, 0],
  handR: [0, 0, -10],
  thighR: [-4, 0, -2],
  kneeR: [4, 0, 0],
  thighL: [-10, 0, 8],
  kneeL: [18, 0, 0],
  footL: [8, 10, 0],
  bowT: [0.28, -0.32, 0.1],
  bowR: [10, 64, 4],
  poleL: [0.8, -0.2, -0.6],
  ...o,
});

// archery stance: body bladed, left side to the target, bow at full extension
const stance = (draw: number, o: Partial<Record<string, V3>> = {}): P => ({
  _root: [0, -0.02, 0],
  hips: [0, -40, 0],
  spine: [4, -20, 0],
  chest: [0, -14, 0],
  head: [0, 68, 0],
  thighR: [8, 0, -12],
  kneeR: [12, 0, 0],
  footR: [0, 30, 0],
  thighL: [-6, 0, 12],
  kneeL: [8, 0, 0],
  footL: [0, 40, 0],
  bowT: [0.62, 0.15, 0.1],
  bowR: [-2, 74, 0],
  draw: [draw, 0, 0],
  poleL: [0.2, -1, -0.3],
  poleR: [-0.4, -0.4, -1],
  ...o,
});

const anims: HeroArt['anims'] = {
  idle: {
    frames: 8,
    loop: true,
    pose: (t) => {
      const p = addPose(idlePose(t, { breathe: 0.9, sway: 1.2 }), relaxed()) as P;
      p.bowT = [0.28, -0.32 + 0.01 * S(t), 0.1];
      p.bowR = [10, 64, 4 + 2 * S(t)];
      p.poleL = [0.8, -0.2, -0.6];
      p._root = [0.01 * S(t), -0.008 * (1 - C(t)), 0];
      p.hips = [0, 8, -3 + 2 * S(t)];
      return solve(p);
    },
  },
  run: {
    frames: 8,
    loop: true,
    pose: (t) => {
      const r = runPose(t, { stride: 1.0, lean: 1.3, bounce: 1 }) as P;
      r.bowT = [0.26, -0.16 + 0.03 * Math.abs(S(t)), 0.16];
      r.bowR = [-10 + 6 * S(t), 20, -60];
      r.armR = [30 * S(t), 0, -16];
      r.elbowR = [-50, 0, 0];
      return solve(r);
    },
  },
  // draw to the cheek (frame 3), loose on frame 4, follow-through and lower
  attack: {
    frames: 8,
    loop: false,
    pose: (() => {
      const tr = track([
        { t: 0, p: addPose(idlePose(0), relaxed()) },
        { t: F(1, 8), p: stance(0.0, { _root: V(0, -0.01, 0), hips: V(0, -30, 0), spine: V(2, -14, 0), chest: V(2, -10, 0), head: V(0, 50, 0), bowT: V(0.55, 0.06, 0.16), bowR: V(-6, 66, 0), draw: V(0.05, 0, 0) }), e: easeOut },
        { t: F(2, 8), p: stance(0.22) },
        { t: F(3, 8), p: stance(0.38, { spine: V(2, -22, 0), _root: V(0, -0.03, 0) }) },
        { t: F(4, 8), p: stance(0.0, { _root: V(0, -0.02, -0.03), spine: V(-4, -20, 0), chest: V(-4, -14, 0), head: V(-4, 66, 0), bowT: V(0.6, 0.18, 0.08), bowR: V(-10, 74, 0) }), e: (x) => x },
        { t: F(5, 8), p: stance(0.0, { _root: V(0, -0.02, -0.02), bowR: V(-6, 74, 0) }), e: easeOut },
        { t: F(6, 8), p: stance(0.0, { hips: V(0, -24, 0), spine: V(0, -10, 0), chest: V(0, -6, 0), head: V(0, 34, 0), bowT: V(0.48, -0.04, 0.16), bowR: V(4, 50, 0) }) },
        { t: 1, p: addPose(idlePose(0), relaxed()) },
      ]);
      return (t: number) => {
        const p = tr(t) as P;
        // right hand: free (FK) unless drawing; after the loose it flies back open
        const f = Math.round(t * 7);
        if (f === 4 || f === 5) {
          p.draw = undefined;
          p.armR = f === 4 ? [-60, 0, -70] : [-40, 0, -60];
          p.elbowR = [-20, 0, 0];
          p.handR = [0, 0, 0];
        } else if (f === 0 || f >= 6) p.draw = undefined;
        return solve(p);
      };
    })(),
  },
  // Healing Rain: lift the bow skyward, free hand sweeping up (release t = 0.5, frame 5)
  cast: {
    frames: 10,
    loop: false,
    pose: (() => {
      const sky = (o: Partial<Record<string, V3>> = {}): P =>
        relaxed({
          _root: V(0, 0.04, 0),
          hips: V(0, 0, 0),
          spine: V(-12, 0, 0),
          chest: V(-10, 0, 0),
          head: V(-28, 0, 0),
          bowT: V(0.14, 0.64, 0.1),
          bowR: V(-80, 0, 0),
          armR: V(-160, 0, -40),
          elbowR: V(-10, 0, 0),
          handR: V(0, 0, 0),
          thighR: V(4, 0, -4),
          kneeR: V(4, 0, 0),
          footR: V(24, 0, 0),
          thighL: V(-4, 0, 4),
          kneeL: V(4, 0, 0),
          footL: V(24, 0, 0),
          poleL: V(1, 0, 0),
          ...o,
        });
      return (t: number) =>
        solve(
          track([
            { t: 0, p: addPose(idlePose(0), relaxed()) },
            // gather: dip, bow drawn in to the chest, free hand low and back
            { t: F(1, 10), p: relaxed({ _root: V(0, -0.06, 0), spine: V(14, 0, 0), chest: V(6, 0, 0), head: V(10, 0, 0), bowT: V(0.18, -0.12, 0.2), bowR: V(-10, 0, 10), armR: V(30, 0, -30), elbowR: V(-30, 0, 0), kneeR: V(20, 0, 0), kneeL: V(26, 0, 0) }), e: easeOut },
            { t: F(2, 10), p: relaxed({ _root: V(0, -0.08, 0), spine: V(18, 0, 0), chest: V(8, 0, 0), head: V(14, 0, 0), bowT: V(0.16, -0.14, 0.22), bowR: V(-20, 0, 10), armR: V(40, 0, -36), elbowR: V(-30, 0, 0), kneeR: V(26, 0, 0), kneeL: V(30, 0, 0) }) },
            // sweep up
            { t: F(3, 10), p: sky({ _root: V(0, 0.0, 0), spine: V(0, 0, 0), chest: V(-4, 0, 0), head: V(-10, 0, 0), bowT: V(0.22, 0.4, 0.2), bowR: V(-50, 0, 0), armR: V(-80, 0, -60), elbowR: V(-30, 0, 0) }), e: easeIn },
            { t: F(4, 10), p: sky({ armR: V(-140, 0, -50), elbowR: V(-20, 0, 0) }) },
            { t: F(5, 10), p: sky({ _root: V(0, 0.06, 0), spine: V(-16, 0, 0), chest: V(-12, 0, 0), head: V(-32, 0, 0), bowT: V(0.13, 0.67, 0.06), armR: V(-170, 0, -30) }), e: easeOut },
            { t: F(6, 10), p: sky({ _root: V(0, 0.05, 0), spine: V(-14, 0, 0), armR: V(-168, 0, -34) }) },
            { t: F(8, 10), p: relaxed({ _root: V(0, -0.02, 0), spine: V(4, 0, 0), head: V(4, 0, 0), armR: V(-30, 0, -50), elbowR: V(-20, 0, 0) }) },
            { t: 1, p: addPose(idlePose(0), relaxed()) },
          ])(t) as P,
        );
    })(),
  },
  // Maelstrom Shot: deep crouching full draw, loose on frame 7 (t = 0.6) with strong recoil
  special: {
    frames: 12,
    loop: false,
    pose: (() => {
      const crouch = (draw: number, o: Partial<Record<string, V3>> = {}): P =>
        stance(draw, {
          _root: V(0, -0.3, 0),
          hips: V(0, -44, 0),
          spine: V(12, -18, 0),
          chest: V(-4, -12, 0),
          head: V(-6, 62, 0),
          thighR: V(46, 0, -28),
          kneeR: V(96, 0, 0),
          footR: V(-30, 30, 0),
          thighL: V(-70, 0, 16),
          kneeL: V(84, 0, 0),
          footL: V(0, 40, 0),
          bowT: V(0.6, 0.2, 0.12),
          bowR: V(-14, 74, 0),
          ...o,
        });
      const tr = track([
        { t: 0, p: addPose(idlePose(0), relaxed()) },
        { t: F(1, 12), p: stance(0.0, { _root: V(0, -0.08, 0), bowT: V(0.5, 0.0, 0.18), bowR: V(0, 60, 0), draw: V(0.05, 0, 0) }), e: easeOut },
        { t: F(2, 12), p: crouch(0.12) },
        { t: F(3, 12), p: crouch(0.26) },
        { t: F(4, 12), p: crouch(0.36, { _root: V(0, -0.31, 0) }) },
        { t: F(5, 12), p: crouch(0.42, { _root: V(0, -0.32, -0.01), spine: V(8, -22, 0) }) },
        { t: F(6, 12), p: crouch(0.46, { _root: V(0, -0.33, -0.02), spine: V(6, -24, 0), bowR: V(-16, 74, 0) }) },
        // LOOSE: recoil throws her back and up
        { t: F(7, 12), p: crouch(0.0, { _root: V(0, -0.14, -0.14), hips: V(0, -36, 0), spine: V(-18, -16, 0), chest: V(-14, -10, 0), head: V(-20, 56, 0), thighR: V(30, 0, -26), kneeR: V(40, 0, 0), thighL: V(-50, 0, 16), kneeL: V(30, 0, 0), bowT: V(0.56, 0.3, 0.06), bowR: V(-34, 70, 0) }), e: (x) => x },
        { t: F(8, 12), p: crouch(0.0, { _root: V(0, -0.12, -0.16), hips: V(0, -34, 0), spine: V(-12, -14, 0), chest: V(-10, -8, 0), head: V(-12, 54, 0), thighR: V(30, 0, -26), kneeR: V(40, 0, 0), thighL: V(-46, 0, 16), kneeL: V(30, 0, 0), bowT: V(0.56, 0.24, 0.08), bowR: V(-24, 70, 0) }), e: easeOut },
        { t: F(10, 12), p: stance(0.0, { _root: V(0, -0.06, -0.08), hips: V(0, -24, 0), head: V(0, 34, 0), bowT: V(0.45, -0.04, 0.16), bowR: V(4, 50, 0) }) },
        { t: 1, p: addPose(idlePose(0), relaxed()) },
      ]);
      return (t: number) => {
        const p = tr(t) as P;
        const f = Math.round(t * 11);
        if (f >= 7 && f <= 9) {
          p.draw = undefined;
          p.armR = f === 7 ? [-40, 0, -90] : f === 8 ? [-30, 0, -80] : [-10, 0, -50];
          p.elbowR = [-10, 0, 0];
          p.handR = [0, 0, 0];
        } else if (f === 0 || f >= 10) p.draw = undefined;
        return solve(p);
      };
    })(),
  },
  hit: { frames: 4, loop: false, pose: (t) => solve({ ...addPose(hitPose(t), relaxed()), bowT: [0.27, -0.3, 0.06], bowR: [10 - 20 * Math.sin(t * Math.PI), 10, 4] } as P) },
  death: {
    frames: 10,
    loop: false,
    pose: (t) => {
      // sink to her knees and fold sideways like a wave settling; bow slips from her fingers
      const a = Math.min(1, t / 0.45);
      const bb = clamp((t - 0.4) / 0.55, 0, 1);
      const ea = 1 - (1 - a) * (1 - a);
      const eb = bb * bb * (3 - 2 * bb);
      const L = (x: number, y: number) => x + (y - x) * eb;
      const r = (70 * eb * Math.PI) / 180;
      const H = 0.7;
      const ty = L(H - 0.38 * ea, 0.16), tx = L(0, -0.12);
      return {
        _root: [tx + H * Math.sin(r), ty - H * Math.cos(r), -0.04 * ea],
        _rootRot: [0, 0, 70 * eb],
        hips: [0, 0, 0],
        spine: [L(20 * ea, 4), 0, L(-6 * ea, -14)],
        chest: [L(10 * ea, 0), 0, L(0, -10)],
        head: [L(26 * ea, 0), 10, L(-10, -24)],
        thighR: [-80 * ea, 0, -4],
        kneeR: [130 * ea, 0, 0],
        thighL: [-80 * ea, 0, 4],
        kneeL: [130 * ea, 0, 0],
        footR: [30 * ea, 0, 0],
        footL: [30 * ea, 0, 0],
        armR: [L(-20, -30), 0, L(-20, -60)],
        elbowR: [L(-50, -30), 0, 0],
        armL: [L(-30, -10), 0, L(20, 40)],
        elbowL: [L(-40, -20), 0, 0],
        bowT: [L(0.3, 0.5), L(-0.3, -0.4), L(0.1, 0.2)],
        bowR: [L(10, 80), 10, L(4, 60)],
        freeL: [1, 0, 0],
      } as P;
    },
  },
  // graceful pirouette, bow raised, hair fanning out
  victory: {
    frames: 8,
    loop: true,
    pose: (t) =>
      solve(
        relaxed({
          _root: V(0, 0.02 + 0.02 * S(t * 2), 0),
          _rootRot: V(0, -(t - 0.25) * 360, 0),
          hips: V(0, 0, 0),
          spine: V(-8, 0, 4),
          chest: V(-6, 0, 2),
          head: V(-16, 0, 8),
          armR: V(-20, 0, -80),
          elbowR: V(-20, 0, 0),
          handR: V(0, 0, -20),
          thighR: V(0, 0, -4),
          kneeR: V(4, 0, 0),
          footR: V(30, 0, 0),
          thighL: V(-30, 0, 10),
          kneeL: V(70, 0, 0),
          footL: V(20, 0, 0),
          bowT: V(0.36, 0.5, 0.1),
          bowR: V(-40, 30, 30),
          poleL: V(1, -0.3, 0),
        }),
      ),
  },
};

export function fxFor(anim: string, t: number): Record<string, number> {
  const fi = (n: number) => Math.round(t * (n - 1));
  if (anim === 'idle') return { hair: 0.15 };
  if (anim === 'run') return { hair: 0.42, cloth: 0.8 };
  if (anim === 'attack') {
    const f = fi(8);
    return { arrow: f >= 1 && f <= 3 ? 1 : 0, hair: f === 4 ? 0.6 : f === 5 ? 0.45 : 0.25, cloth: f >= 4 && f <= 5 ? 0.5 : 0.1 };
  }
  if (anim === 'cast') {
    const f = fi(10);
    return { hair: f >= 3 && f <= 6 ? 0.4 : 0.2, cloth: f >= 4 && f <= 6 ? 0.6 : 0.1 };
  }
  if (anim === 'special') {
    const f = fi(12);
    return { arrow: f >= 1 && f <= 6 ? 1 : 0, charge: f >= 3 && f <= 6 ? (f - 2) / 4 : 0, hair: f === 7 ? 1 : f === 8 ? 0.85 : f >= 4 && f <= 6 ? 0.45 : 0.3, cloth: f >= 7 && f <= 9 ? 1 : 0.35 };
  }
  if (anim === 'victory') return { hair: 0.5, cloth: 0.6 };
  if (anim === 'hit') return { hair: 0.5, cloth: 0.3 };
  return { hair: 0.2 };
}

const mirelle: HeroArt = {
  id: 'mirelle',
  rig,
  materials,
  anims,
  build,
  cell: { w: 112, h: 120, ax: 56, ay: 84 },
  ppu: 30,
  portrait: { center: [0, 1.42, 0], ppu: 80 },
  fxFor,
  points: (b, ctx) => {
    ensureBow(b, ctx);
    return { tip: b.pt('bow', [0, 0.02, 0.05]), nock: b.pt('bow', [0, 0.02, -BRACE]) };
  },
};
export default mirelle;
