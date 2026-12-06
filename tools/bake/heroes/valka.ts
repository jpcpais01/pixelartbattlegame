/**
 * Valka Frostbrand — Ironclad / Hunter, frost. A stocky Nordic frost huntress
 * in a white fur mantle over icy-teal scale armour, horned bronze-banded helm,
 * thick silver braids, frost crystals growing from her pauldrons and a heavy
 * two-handed harpoon launcher (a chunky ballista loaded with an ice harpoon).
 *
 * The launcher lives on its own matrix ("gun"), posed per keyframe either in
 * chest space or in world space, and both arms are solved with 2-bone IK every
 * frame so the hands stay locked to the grips.
 */
import { ramp, hex } from '../color';
import { type HeroArt, humanoidRig, idlePose, runPose, hitPose, addPose, track, pat, S, C, vnoise } from '../kit';
import { Builder, type Pose, type Rig } from '../sdf';
import { type M, type V3, mul, trans, rot, scaleM, inv, apply, easeOut, easeIn, clamp } from '../mat';

const rig = humanoidRig({ hip: 0.6, torso: 0.92, shoulder: 0.27, arm: 1.15, leg: 0.82, hipW: 0.13, neck: 0.06 });

// ---------------------------------------------------------------- materials

const furPat = (lx: number, ly: number, lz: number) => (vnoise(lx * 22, ly * 5, lz * 22) > 0.64 ? -0.8 : 0) + (vnoise(lx * 7, ly * 7, lz * 7) - 0.5) * 0.6;

const materials: HeroArt['materials'] = {
  fur: { ramp: ramp('#dbe6f2', { shift: 12, spread: 0.9 }), sheen: 0.8, pattern: furPat },
  furTip: { ramp: ramp('#9fc0dc', { shift: 12 }), sheen: 0.8, pattern: pat.grain(20, 0.6) },
  scale: { ramp: ramp('#1fa5b0', { shift: 16 }), metal: 0.6, pattern: pat.scales(16, 0.9) },
  cloth: { ramp: ramp('#2b3f5e', { shift: 10 }), sheen: 0.85, pattern: pat.bands(10, 0.5, 1) },
  steel: { ramp: ramp('#8494ae', { shift: 14 }), metal: 0.9, pattern: pat.mottle(10, 0.2) },
  helm: { ramp: ramp('#475b82', { shift: 16, spread: 0.6 }), metal: 0.9, pattern: pat.mottle(9, 0.25) },
  bronze: { ramp: ramp('#c2884a', { shift: 16 }), metal: 1 },
  leather: { ramp: ramp('#6a4a3c', { shift: 12 }), sheen: 0.8 },
  skin: { ramp: ramp('#f3d6c8', { shift: 6, spread: 0.6 }), sheen: 0.7, outline: hex('#2e2036') },
  hair: { ramp: ramp('#c9cfe2', { shift: 12 }), sheen: 0.85, pattern: pat.bands(16, 0.7, 1) },
  hairBack: { ramp: ramp('#c9cfe2', { shift: 12 }), sheen: 0.85, pattern: pat.grain(24, 0.7) },
  horn: { ramp: ramp('#e6dcc4', { shift: 14 }), sheen: 0.9, pattern: pat.bands(14, 0.6, 1) },
  wood: { ramp: ramp('#6e4a33', { shift: 12 }), sheen: 0.9, pattern: pat.grain(16, 0.6) },
  iron: { ramp: ramp('#4b566c', { shift: 14 }), metal: 0.8 },
  ice: { ramp: ramp('#8fdcff', { shift: 10, spread: 0.8 }), metal: 1, emissive: 0.35 },
  iceGlow: { ramp: ramp('#a8ecff', { shift: 8 }), metal: 1, emissive: 0.7 },
  rune: { ramp: ramp('#6fdcff', { shift: 8 }), emissive: 1, flat: 3 },
  eye: { ramp: [hex('#0c1226'), hex('#141c36'), hex('#1c2846'), hex('#2a3a5e'), hex('#3a4e78')], flat: 1 },
  brow: { ramp: ramp('#9aa2bc', { shift: 12 }), flat: 1 },
  mouth: { ramp: [hex('#4a2030'), hex('#5c2a3a'), hex('#6e3446'), hex('#804050'), hex('#924c5c')], flat: 1 },
};

// ---------------------------------------------------------------- launcher + IK

const GS = 0.86; // launcher scale
const GRIP_R: V3 = [0, -0.07, 0.0];
const GRIP_L: V3 = [0, -0.085, 0.17];

type P = Pose & Record<string, V3 | undefined>;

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
const R2D = 180 / Math.PI;

function gunMatrix(world: Record<string, M>, p: P): M {
  const T = p.gunT ?? [0, 0, 0];
  const R = p.gunR ?? [0, 0, 0];
  const base = p.gunW && p.gunW[0] > 0.5 ? world['world'] : world['chest'];
  return mul(base, mul(trans(T[0], T[1], T[2]), mul(rot(R[0], R[1], R[2]), scaleM(GS, GS, GS))));
}

/** 2-bone IK: returns arm/elbow Euler angles putting the hand joint at `target` (world). */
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
  if (v3.len(q) < 1e-4) q = v3.sub([0, 0, -1], v3.mul(dir, dir[2] * -1));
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

/** Solve both arms onto the launcher grips (unless freed with freeR / freeL). */
function solve(p0: P): P {
  const p: P = { ...p0 };
  const B = new Builder(rig, p, 0, []);
  const G = gunMatrix(B.world, p);
  for (const sd of ['R', 'L'] as const) {
    const free = p['free' + sd];
    if (free && free[0] > 0.5) continue;
    const sl = p.sledge && p.sledge[0] > 0.5;
    const tgt = apply(G, sd === 'R' ? (sl ? SLEDGE_R : GRIP_R) : sl ? SLEDGE_L : GRIP_L);
    const pole = p['pole' + sd] ?? (sd === 'R' ? [-0.7, -0.3, -0.6] : [0.8, -0.5, -0.2]);
    const s = ikArm(rig, B, sd, tgt, pole);
    p['arm' + sd] = s.arm;
    p['elbow' + sd] = s.elbow;
    if (process.env.VALKA_IK && Math.abs(s.err) > 0.01) console.warn('ik', sd, s.err.toFixed(3));
  }
  return p;
}

/** Convert a chest-space launcher pose into world space (for anims that plant it on the ground). */
function gunToWorld(p: P): P {
  const B = new Builder(rig, p, 0, []);
  const G = gunMatrix(B.world, p);
  // recover T and Euler R (strip scale)
  const s = GS;
  const x: V3 = [G[0] / s, G[4] / s, G[8] / s], y: V3 = [G[1] / s, G[5] / s, G[9] / s], z: V3 = [G[2] / s, G[6] / s, G[10] / s];
  const rx = Math.asin(clamp(-z[1], -1, 1)) * R2D;
  const ry = Math.atan2(z[0], z[2]) * R2D;
  const rz = Math.atan2(x[1], y[1]) * R2D;
  return { ...p, gunW: [1, 0, 0], gunT: [G[3], G[7], G[11]], gunR: [rx, ry, rz] };
}

const SLEDGE_R: V3 = [0, -0.03, 0.27];
const SLEDGE_L: V3 = [0, -0.03, 0.41];
/** launcher pose gripped like a sledgehammer: grip centre at `hand` (world mode), pitched rx (continuous), yawed ry */
function sledge(hand: V3, rx: number, ry: number): { gunT: V3; gunR: V3 } {
  const R = rot(rx, ry, 0);
  const o = apply(R, [0, -0.03 * GS, 0.34 * GS]);
  return { gunT: [hand[0] - o[0], hand[1] - o[1], hand[2] - o[2]], gunR: [rx, ry, 0] };
}

// ---------------------------------------------------------------- build

function ensureGun(b: Builder, ctx: { anim: string; t: number }) {
  if (b.world['gun']) return;
  const p = anims[ctx.anim].pose(ctx.t) as P;
  b.world['gun'] = gunMatrix(b.world, p);
}

function buildLauncher(b: Builder, fx: Record<string, number>) {
  const load = fx.load ?? 1;
  const glow = fx.glow ?? 0;
  const g = 'gun';
  // rear grip + stock
  b.cyl(g, [0, -0.05, -0.01], 0.04, 0.075, 0.015, 'wood', { group: 'gGrip', rot: [18, 0, 0] });
  b.box(g, [0, 0.04, -0.18], [0.06, 0.08, 0.16], 0.035, 'wood', { group: 'gStock' });
  b.box(g, [0, 0.03, -0.35], [0.075, 0.1, 0.035], 0.02, 'iron', { group: 'gButt' });
  b.cone(g, [0, 0.03, -0.37], [0, 0.03, -0.46], 0.06, 0.015, 'ice', { group: 'gSpike' });
  // body
  b.box(g, [0, 0.055, 0.22], [0.065, 0.065, 0.27], 0.03, 'wood', { group: 'gBody' });
  for (const z of [0.02, 0.3]) b.box(g, [0, 0.055, z], [0.078, 0.078, 0.032], 0.02, 'iron', { group: 'gBand' });
  b.box(g, [0, 0.07, 0.5], [0.09, 0.09, 0.055], 0.025, 'iron', { group: 'gNose' });
  // winch drum
  b.cyl(g, [0, -0.02, 0.15], 0.065, 0.1, 0.02, 'iron', { group: 'gWinch', rot: [0, 0, 90] });
  b.cyl(g, [0, -0.02, 0.15], 0.045, 0.105, 0.01, 'bronze', { group: 'gWinchB', rot: [0, 0, 90] });
  // fore grip
  b.cyl(g, [0, -0.07, 0.17], 0.038, 0.06, 0.015, 'wood', { group: 'gFore' });
  // runes along the sides
  for (const sx of [-1, 1]) for (const z of [0.1, 0.2]) b.sphere(g, [sx * 0.06, 0.06, z], 0.024, 'rune', { group: 'gRune' });
  // bow limbs with ice-crystal tips
  for (const sx of [-1, 1]) {
    b.cone(g, [0, 0.1, 0.48], [sx * 0.2, 0.1, 0.43], 0.055, 0.042, 'iron', { group: 'gLimb', k: 0.03 });
    b.cone(g, [sx * 0.2, 0.1, 0.43], [sx * 0.34, 0.1, 0.3], 0.042, 0.03, 'iron', { group: 'gLimb', k: 0.03 });
    b.cone(g, [sx * 0.34, 0.1, 0.3], [sx * 0.42, 0.13, 0.2], 0.05, 0.012, 'ice', { group: 'gLimbIce' + sx });
    b.cone(g, [sx * 0.33, 0.1, 0.32], [sx * 0.4, 0.18, 0.33], 0.035, 0.01, 'ice', { group: 'gLimbIce' + sx });
  }
  // harpoon
  if (load > 0.05) {
    const L = load;
    b.cone(g, [0, 0.15, 0.0], [0, 0.15, 0.62], 0.032, 0.032, 'steel', { group: 'hShaft' });
    b.cone(g, [0, 0.15, 0.58], [0, 0.15, 0.58 + 0.3 * L], 0.085 * L, 0.012, glow > 0 ? 'iceGlow' : 'ice', { group: 'hTip', scale: [1, 0.8, 1] });
    for (const sx of [-1, 1]) b.cone(g, [0, 0.15, 0.66], [sx * 0.1 * L, 0.15, 0.58], 0.035 * L, 0.01, 'ice', { group: 'hBarb' });
  }
  // frost muzzle burst on the shot frame
  const flash = fx.flash ?? 0;
  if (flash > 0) {
    b.sphere(g, [0, 0.12, 0.62], 0.09 * flash, 'iceGlow', { group: 'flashC' });
    const rays: V3[] = [[0, 0.12, 0.95], [0.2, 0.2, 0.8], [-0.2, 0.2, 0.8], [0.14, -0.05, 0.82], [-0.14, -0.05, 0.82], [0, 0.32, 0.78]];
    rays.forEach((r, i) => b.cone(g, [0, 0.12, 0.6], [r[0] * flash, 0.12 + (r[1] - 0.12) * flash, 0.6 + (r[2] - 0.6) * flash], 0.05, 0.008, i === 0 ? 'iceGlow' : 'ice', { group: 'flash' + i }));
  }
  // fired chain
  const chain = fx.chain ?? 0;
  if (chain > 0) {
    const n = Math.round(chain / 0.07);
    for (let i = 0; i < n; i++) {
      const z = 0.58 + i * 0.07;
      const sag = Math.sin((i / Math.max(1, n - 1)) * Math.PI) * (fx.sag ?? 0);
      b.sphere(g, [0, 0.15 - sag, z], 0.042, i % 2 ? 'steel' : 'iron', { group: 'chain' + (i % 2) });
    }
    if (fx.hook) {
      const z = 0.58 + n * 0.07;
      b.cone(g, [0, 0.15, z - 0.04], [0, 0.15, z + 0.26], 0.085, 0.012, 'iceGlow', { group: 'hTip', scale: [1, 0.8, 1] });
      for (const sx of [-1, 1]) b.cone(g, [0, 0.15, z + 0.04], [sx * 0.11, 0.15, z - 0.05], 0.035, 0.01, 'ice', { group: 'hBarb' });
    }
  }
}

function build(b: Builder, ctx: { anim: string; t: number; fx: Record<string, number> }) {
  ensureGun(b, ctx);
  const fx = ctx.fx;
  const cloth = fx.cloth ?? 0;
  const glow = fx.glow ?? 0;
  const sway = S(ctx.t) * 3;

  // --- pelvis, belt, tassets
  b.ellip('hips', [0, 0.02, 0], [0.19, 0.13, 0.15], 'cloth', { group: 'body', k: 0.04 });
  b.torus('hips', [0, 0.07, 0], 0.18, 0.04, 'leather', { group: 'belt', scale: [1, 1, 0.85] });
  b.box('hips', [0, 0.07, 0.16], [0.06, 0.05, 0.02], 0.015, 'bronze', { group: 'buckle' });
  b.sphere('hips', [0, 0.07, 0.18], 0.022, 'rune', { group: 'buckleRune' });
  b.box('hips', [0, -0.12, 0.13], [0.12, 0.14, 0.025], 0.02, 'scale', { group: 'tasF', rot: [10 - cloth * 12, 0, 0] });
  b.box('hips', [0, -0.12, -0.13], [0.13, 0.14, 0.025], 0.02, 'scale', { group: 'tasB', rot: [-10 + cloth * 12, 0, 0] });
  for (const sx of [-1, 1]) b.box('hips', [sx * 0.17, -0.1, 0], [0.025, 0.12, 0.1], 0.02, 'scale', { group: 'tasS' + sx, rot: [0, 0, sx * 12] });

  // --- torso (scale armour)
  b.ellip('spine', [0, 0.06, 0], [0.21, 0.16, 0.16], 'scale', { group: 'body', k: 0.05 });
  b.ellip('chest', [0, 0.04, 0.01], [0.27, 0.21, 0.19], 'scale', { group: 'chest', k: 0.03 });
  b.box('chest', [0, -0.07, 0.17], [0.07, 0.07, 0.02], 0.02, 'steel', { group: 'chestPlate', rot: [-8, 0, 0] });
  b.sphere('chest', [0, -0.07, 0.195], 0.03, 'rune', { group: 'chestRune' });

  // --- fur mantle: collar ring, front lapels, back cape
  b.ellip('chest', [0, 0.08, -0.04], [0.33, 0.1, 0.25], 'fur', { group: 'mantle', k: 0.06 });
  b.ellip('chest', [0, 0.1, 0.07], [0.27, 0.085, 0.16], 'fur', { group: 'mantle', k: 0.06, rot: [14, 0, 0] });
  b.ellip('chest', [0, -0.1, -0.21], [0.3, 0.3, 0.07], 'fur', { group: 'mantle', k: 0.08, rot: [10 + cloth * 20 + sway, 0, 0] });
  b.ellip('chest', [0, -0.42, -0.3 - cloth * 0.12], [0.27, 0.16, 0.05], 'furTip', { group: 'mantleTip', k: 0.06, rot: [22 + cloth * 40 + sway * 2, 0, 0] });

  // gorget
  b.cyl('neck', [0, 0.0, 0], 0.09, 0.06, 0.03, 'skin', { group: 'neck' });

  // --- head
  b.sphere('head', [0, 0.09, 0.01], 0.19, 'skin', { group: 'face', k: 0.02 });
  b.ellip('head', [0, 0.0, 0.08], [0.13, 0.08, 0.1], 'skin', { group: 'face', k: 0.06 }); // jaw / cheeks
  for (const sx of [-1, 1]) {
    b.sphere('head', [sx * 0.07, 0.08, 0.17], 0.034, 'eye', { group: 'eyes' });
    b.box('head', [sx * 0.075, 0.135, 0.172], [0.05, 0.014, 0.02], 0.008, 'brow', { group: 'brow', rot: [0, sx * 20, sx * -14] });
  }
  b.box('head', [0, -0.03, 0.19], [0.03, 0.008, 0.01], 0.006, 'mouth', { group: 'mouth' });
  // hair mass at the back + side locks framing the face
  b.ellip('head', [0, 0.04, -0.08], [0.21, 0.19, 0.16], 'hairBack', { group: 'hair', k: 0.03 });
  for (const sx of [-1, 1]) b.ellip('head', [sx * 0.165, 0.07, 0.05], [0.06, 0.13, 0.08], 'hairBack', { group: 'hair', k: 0.04, rot: [0, 0, sx * 8] });
  // helm: tilted dome cap, bronze brow band, horns
  b.ellip('head', [0, 0.235, -0.03], [0.22, 0.13, 0.22], 'helm', { group: 'helm', k: 0.02, rot: [-14, 0, 0] });
  b.torus('head', [0, 0.195, -0.02], 0.21, 0.032, 'bronze', { group: 'helmBand', rot: [-14, 0, 0] });
  b.sphere('head', [0, 0.25, 0.2], 0.03, 'rune', { group: 'helmRune' });
  for (const sx of [-1, 1]) {
    const hp: V3[] = [[sx * 0.17, 0.25, -0.03], [sx * 0.3, 0.3, -0.01], [sx * 0.37, 0.42, 0.01], [sx * 0.35, 0.55, -0.02]];
    const hr = [0.07, 0.055, 0.04, 0.012];
    for (let i = 0; i < 3; i++) b.cone('head', hp[i], hp[i + 1], hr[i], hr[i + 1], 'horn', { group: 'horn' + sx, k: 0.03 });
  }
  // braids: thick, banded, hanging over the mantle
  const bs = S(ctx.t + 0.1) * 0.02 + cloth * 0.05;
  for (const sx of [-1, 1]) {
    const pts: V3[] = [[sx * 0.17, 0.06, 0.02], [sx * 0.21, -0.08, 0.06 + bs * 0.3], [sx * 0.21, -0.22, 0.08 + bs * 0.6], [sx * 0.19, -0.34, 0.08 + bs]];
    const rr = [0.06, 0.055, 0.05, 0.04];
    for (let i = 0; i < 3; i++) b.cone('head', pts[i], pts[i + 1], rr[i], rr[i + 1], 'hair', { group: 'braid' + sx, k: 0.03 });
    b.cyl('head', v3.add(pts[3], [0, -0.03, 0]), 0.045, 0.025, 0.01, 'bronze', { group: 'braidCap' + sx });
    b.cone('head', v3.add(pts[3], [0, -0.05, 0]), v3.add(pts[3], [0, -0.13, 0.01]), 0.04, 0.012, 'hair', { group: 'braidTip' + sx });
  }

  // --- arms
  for (const sd of ['R', 'L'] as const) {
    const sx = sd === 'R' ? -1 : 1;
    // pauldron + frost crystals
    b.ellip('shoulder' + sd, [sx * 0.04, 0.05, 0], [0.16, 0.12, 0.16], 'steel', { group: 'paul' + sd, rot: [0, 0, sx * 20] });
    b.torus('shoulder' + sd, [sx * 0.05, 0.0, 0], 0.14, 0.025, 'bronze', { group: 'paulRim' + sd, rot: [0, 0, sx * 20] });
    const cr: [V3, V3, number][] = [
      [[sx * 0.06, 0.12, 0.0], [sx * 0.14, 0.36, -0.03], 0.06],
      [[sx * 0.11, 0.1, 0.06], [sx * 0.24, 0.26, 0.09], 0.045],
      [[sx * 0.1, 0.1, -0.07], [sx * 0.2, 0.25, -0.15], 0.045],
      [[sx * 0.0, 0.12, -0.04], [sx * 0.02, 0.27, -0.1], 0.04],
    ];
    cr.forEach(([a, c, r], i) => b.cone('shoulder' + sd, a, c, r, 0.008, i === 0 ? 'iceGlow' : 'ice', { group: 'crys' + sd + i }));
    b.cone('arm' + sd, [0, -0.02, 0], [0, -0.26, 0], 0.08, 0.07, 'scale', { group: 'arm' + sd, k: 0.03 });
    b.cone('elbow' + sd, [0, 0, 0], [0, -0.21, 0], 0.075, 0.085, 'steel', { group: 'brace' + sd, k: 0.02 });
    b.torus('elbow' + sd, [0, -0.04, 0], 0.075, 0.022, 'furTip', { group: 'braceFur' + sd });
    b.sphere('elbow' + sd, [sx * 0.07, -0.13, 0.0], 0.022, 'rune', { group: 'braceRune' + sd });
    b.sphere('hand' + sd, [0, -0.02, 0.01], 0.075, 'leather', { group: 'hand' + sd });
  }

  // --- legs
  for (const sd of ['R', 'L'] as const) {
    b.cone('thigh' + sd, [0, 0, 0], [0, -0.25, 0], 0.1, 0.085, 'cloth', { group: 'leg' + sd, k: 0.04 });
    b.sphere('knee' + sd, [0, 0, 0.04], 0.07, 'steel', { group: 'kneecap' + sd });
    b.cone('knee' + sd, [0, -0.02, 0], [0, -0.23, 0], 0.085, 0.085, 'leather', { group: 'boot' + sd, k: 0.03 });
    b.torus('knee' + sd, [0, -0.06, 0], 0.09, 0.04, 'fur', { group: 'bootFur' + sd });
    b.ellip('foot' + sd, [0, -0.01, 0.05], [0.09, 0.06, 0.14], 'leather', { group: 'boot' + sd, k: 0.04 });
  }

  // --- launcher
  buildLauncher(b, fx);

  // --- ice eruption around the slam point (special)
  const burst = fx.burst ?? 0;
  if (burst > 0) {
    const P = apply(b.world['gun'], [0, 0.03, -0.42]);
    const Lw = inv(b.world['world']);
    const lp = apply(Lw, P);
    const spikes: [number, number, number, number][] = [
      [0.0, 0.1, 0.36, 0.1], [-0.2, 0.02, 0.24, 0.075], [0.21, 0.04, 0.26, 0.08], [-0.1, 0.26, 0.3, 0.085], [0.13, 0.3, 0.34, 0.09], [0.02, 0.42, 0.24, 0.07], [-0.28, 0.16, 0.16, 0.06], [0.3, 0.2, 0.18, 0.06],
    ];
    spikes.forEach(([x, z, hgt, r], i) => {
      const k = clamp(burst * 1.6 - (z / 0.42) * 0.6, 0, 1);
      if (k <= 0.05) return;
      const base: V3 = [lp[0] + x, 0, lp[2] + z];
      const lean = 0.25;
      const top: V3 = [base[0] + x * lean, hgt * k, base[2] + (z - 0.1) * lean * 0.6];
      b.cone('ground', base, top, r * (0.5 + 0.5 * k), 0.01, i % 3 === 0 ? 'iceGlow' : 'ice', { group: 'spike' + i });
    });
  }
  void glow;
}

// ---------------------------------------------------------------- animation

const F = (i: number, n: number) => i / (n - 1);

// launcher held at the hip, body bladed left-shoulder-forward
const hold = (o: Partial<Record<string, V3>> = {}): P => ({
  hips: [0, -18, 0],
  spine: [6, -8, 0],
  chest: [2, -6, 0],
  head: [-2, 26, 0],
  thighR: [8, 0, -10],
  kneeR: [14, 0, 0],
  footR: [-6, 18, 0],
  thighL: [-16, 0, 8],
  kneeL: [12, 0, 0],
  footL: [4, 18, 0],
  gunT: [-0.07, -0.15, 0.19],
  gunR: [6, 40, 0],
  ...o,
});

const idleBase = (t: number): P => {
  const ip = idlePose(t, { breathe: 1.2 });
  const h = hold();
  const p = addPose(ip, h) as P;
  // arms are IK; strip idle arm values
  p.gunT = [-0.07, -0.17 + 0.012 * S(t), 0.17];
  p.gunR = [24 + 2 * S(t - 0.1), 36, 0];
  p._root = [0, -0.03 - 0.012 * (1 - C(t)) * 0.5, 0];
  return p;
};

// aiming: launcher level, pointing straight down range
const aim = (o: Partial<Record<string, V3>> = {}): P =>
  hold({
    _root: [0, -0.05, 0],
    hips: [0, -26, 0],
    spine: [10, -12, 0],
    chest: [4, -8, 0],
    head: [4, 40, 0],
    thighR: [14, 0, -12],
    kneeR: [22, 0, 0],
    thighL: [-24, 0, 10],
    kneeL: [22, 0, 0],
    gunT: [-0.07, -0.03, 0.25],
    gunR: [-4, 72, -10],
    ...o,
  });

const recoil = (o: Partial<Record<string, V3>> = {}): P =>
  hold({
    _root: [0, -0.04, -0.09],
    hips: [0, -24, 0],
    spine: [-2, -12, 0],
    chest: [-4, -8, 0],
    head: [-4, 38, 0],
    thighR: [22, 0, -12],
    kneeR: [26, 0, 0],
    thighL: [-28, 0, 10],
    kneeL: [10, 0, 0],
    gunT: [-0.07, -0.01, 0.14],
    gunR: [-12, 70, -10],
    ...o,
  });

const anims: HeroArt['anims'] = {
  idle: { frames: 8, loop: true, pose: (t) => solve(idleBase(t)) },
  run: {
    frames: 8,
    loop: true,
    pose: (t) => {
      const r = runPose(t, { stride: 0.85, lean: 1.4, bounce: 1.2, arms: 0 }) as P;
      r.gunT = [-0.1, -0.12 + 0.02 * Math.abs(S(t)), 0.24];
      r.gunR = [-20 + 6 * S(t * 2), 30, -25];
      r.head = [-14, 8 * S(t), 0];
      return solve(r);
    },
  },
  attack: {
    frames: 8,
    loop: false,
    pose: (() => {
      const tr = track([
        { t: 0, p: idleBase(0) },
        { t: F(1, 8), p: aim({ _root: [0, -0.07, 0.0], gunR: [6, 64, -8], gunT: [-0.09, -0.08, 0.21] }), e: easeOut },
        { t: F(2, 8), p: aim() },
        { t: F(3, 8), p: aim({ _root: [0, -0.06, 0.02], spine: [14, -12, 0], gunT: [-0.07, -0.03, 0.28] }) },
        { t: F(4, 8), p: recoil(), e: (x) => x },
        { t: F(5, 8), p: recoil({ _root: [0, -0.04, -0.07], spine: [2, -10, 0], gunR: [-8, 70, -10], gunT: [-0.07, -0.02, 0.18] }), e: easeOut },
        { t: F(6, 8), p: aim({ _root: [0, -0.04, -0.03], gunR: [2, 62, -8], gunT: [-0.08, -0.06, 0.22] }) },
        { t: 1, p: idleBase(0) },
      ]);
      return (t: number) => solve(tr(t) as P);
    })(),
  },
  // Hooked Harpoon: brace, fire a chained harpoon, then a huge two-handed yank
  cast: {
    frames: 10,
    loop: false,
    pose: (() => {
      const yank = (o: Partial<Record<string, V3>> = {}): P =>
        hold({
          _root: [0, -0.1, -0.12],
          hips: [0, -40, 0],
          spine: [-16, -20, 0],
          chest: [-10, -14, 0],
          head: [0, 50, 0],
          thighR: [36, 0, -14],
          kneeR: [40, 0, 0],
          footR: [-20, 18, 0],
          thighL: [-40, 0, 12],
          kneeL: [8, 0, 0],
          gunT: [-0.2, -0.16, 0.0],
          gunR: [-10, 70, 0],
          ...o,
        });
      const tr = track([
        { t: 0, p: idleBase(0) },
        { t: F(1, 10), p: aim({ _root: [0, -0.1, 0.0], thighR: [20, 0, -16], kneeR: [34, 0, 0], thighL: [-30, 0, 14], kneeL: [34, 0, 0], gunR: [12, 44, 0], gunT: [-0.13, -0.18, 0.18] }), e: easeOut },
        { t: F(2, 10), p: aim({ _root: [0, -0.12, 0.0], thighR: [20, 0, -16], kneeR: [38, 0, 0], thighL: [-30, 0, 14], kneeL: [38, 0, 0] }) },
        { t: F(3, 10), p: aim({ _root: [0, -0.12, 0.03], spine: [16, -12, 0], thighR: [20, 0, -16], kneeR: [38, 0, 0], thighL: [-32, 0, 14], kneeL: [40, 0, 0], gunT: [-0.12, -0.12, 0.28] }) },
        { t: F(4, 10), p: aim({ _root: [0, -0.12, 0.04], spine: [18, -12, 0], thighR: [20, 0, -16], kneeR: [38, 0, 0], thighL: [-32, 0, 14], kneeL: [40, 0, 0], gunT: [-0.12, -0.12, 0.3] }) },
        { t: F(5, 10), p: recoil({ _root: [0, -0.08, -0.06], thighR: [26, 0, -16], kneeR: [34, 0, 0], thighL: [-30, 0, 14], kneeL: [20, 0, 0], gunR: [-4, 44, 0], gunT: [-0.12, -0.1, 0.15] }), e: (x) => x },
        { t: F(6, 10), p: aim({ _root: [0, -0.1, -0.04], spine: [6, -14, 0], thighR: [24, 0, -16], kneeR: [36, 0, 0], thighL: [-30, 0, 14], kneeL: [30, 0, 0], gunR: [0, 46, 0] }) },
        { t: F(7, 10), p: yank(), e: easeIn },
        { t: F(8, 10), p: yank({ _root: [0, -0.08, -0.15], spine: [-20, -24, 0], chest: [-12, -16, 0], gunT: [-0.22, -0.12, -0.04], gunR: [-18, 76, 0] }), e: easeOut },
        { t: 1, p: idleBase(0) },
      ]);
      return (t: number) => solve(tr(t) as P);
    })(),
  },
  // Avalanche Breaker: heave the launcher overhead, slam it butt-first into the ground
  // Avalanche Breaker: grab the launcher by its nose like a sledgehammer, heave it
  // overhead and slam the iron butt into the ground (impact t = 0.6, frame 7)
  special: {
    frames: 12,
    loop: false,
    pose: (() => {
      const w0 = gunToWorld(idleBase(0));
      const W = (o: Partial<Record<string, V3>>): P => ({ ...hold(), gunW: [1, 0, 0], sledge: [1, 0, 0], ...o });
      const crouch = (o: Partial<Record<string, V3>> = {}): P =>
        W({
          _root: [0, -0.24, 0.06],
          hips: [0, -12, 0],
          spine: [30, -8, 0],
          chest: [12, -6, 0],
          head: [-30, 16, 0],
          thighR: [18, 0, -16],
          kneeR: [72, 0, 0],
          footR: [-12, 14, 0],
          thighL: [-62, 0, 12],
          kneeL: [66, 0, 0],
          footL: [2, 10, 0],
          ...sledge([-0.14, 0.5, 0.4], 230, 24),
          poleR: [-1, -0.4, -0.2],
          poleL: [1, -0.6, -0.2],
          ...o,
        });
      const up = (o: Partial<Record<string, V3>>): P =>
        W({ hips: [0, -4, 0], thighR: [4, 0, -10], kneeR: [6, 0, 0], thighL: [-6, 0, 10], kneeL: [6, 0, 0], poleR: [-1, -0.3, 0], poleL: [1, -0.3, 0], ...o });
      const tr = track([
        { t: 0, p: w0 },
        // anticipation: sink, launcher dropped nose-up in front, butt near the ground
        { t: F(1, 12), p: crouch({ _root: [0, -0.16, 0.0], spine: [22, -10, 0], chest: [8, -6, 0], head: [-18, 18, 0], thighL: [-40, 0, 12], kneeL: [50, 0, 0], kneeR: [50, 0, 0], ...sledge([-0.12, 0.46, 0.34], 225, 20) }), e: easeOut },
        { t: F(2, 12), p: crouch({ _root: [0, -0.22, -0.02], spine: [28, -12, 0], chest: [10, -8, 0], head: [-20, 18, 0], thighL: [-46, 0, 12], kneeL: [62, 0, 0], kneeR: [62, 0, 0], ...sledge([-0.12, 0.42, 0.3], 236, 20) }) },
        // heave: butt swings up in front and over the head
        { t: F(3, 12), p: up({ _root: [0, -0.02, 0], spine: [-4, -4, 0], chest: [-6, -2, 0], head: [-20, 6, 0], ...sledge([-0.06, 1.12, 0.3], 150, 10) }), e: easeIn },
        { t: F(4, 12), p: up({ _root: [0, 0.07, -0.02], spine: [-14, 0, 0], chest: [-12, 0, 0], head: [-26, 0, 0], footR: [22, 0, 0], footL: [22, 0, 0], ...sledge([0, 1.56, 0.04], 90, 0) }), e: easeOut },
        { t: F(5, 12), p: up({ _root: [0, 0.08, -0.05], spine: [-22, 0, 0], chest: [-16, 0, 0], head: [-24, 0, 0], footR: [26, 0, 0], footL: [26, 0, 0], ...sledge([0, 1.52, -0.08], 44, 0) }) },
        // slam
        { t: F(6, 12), p: up({ _root: [0, -0.06, 0.04], spine: [16, -4, 0], chest: [8, -2, 0], head: [-22, 8, 0], thighR: [10, 0, -14], kneeR: [36, 0, 0], thighL: [-40, 0, 12], kneeL: [40, 0, 0], ...sledge([-0.08, 1.02, 0.5], 172, 14) }), e: easeIn },
        { t: F(7, 12), p: crouch(), e: easeIn },
        { t: F(8, 12), p: crouch({ _root: [0, -0.27, 0.06], spine: [34, -8, 0], ...sledge([-0.14, 0.47, 0.4], 232, 24) }), e: easeOut },
        { t: F(9, 12), p: crouch({ _root: [0, -0.23, 0.06], spine: [28, -8, 0], head: [-34, 16, 0] }) },
        { t: F(10, 12), p: crouch({ _root: [0, -0.15, 0.04], spine: [20, -8, 0], head: [-20, 18, 0], thighL: [-44, 0, 12], kneeL: [48, 0, 0], kneeR: [48, 0, 0], ...sledge([-0.14, 0.56, 0.36], 226, 24) }) },
        { t: 1, p: w0, e: easeOut },
      ]);
      return (t: number) => solve(tr(t) as P);
    })(),
  },
  hit: { frames: 4, loop: false, pose: (t) => solve({ ...addPose(hitPose(t), hold()), gunT: [-0.15, -0.2 + 0.05 * Math.sin(t * Math.PI), 0.18], gunR: [8 - 26 * Math.sin(Math.min(1, t * 1.3) * Math.PI), 34, 0] } as P) },
  death: {
    frames: 10,
    loop: false,
    pose: (t) => {
      // stagger to her knees, then pitch forward face-down
      const a = Math.min(1, t / 0.4);
      const bb = clamp((t - 0.42) / 0.5, 0, 1);
      const ea = 1 - (1 - a) * (1 - a);
      const eb = bb * bb * (3 - 2 * bb);
      const L = (x: number, y: number) => x + (y - x) * eb;
      const d: P = {
        _root: [0, L(-0.3 * ea, -0.44), L(0.04 * ea, 0.16)],
        _rootRot: [82 * eb, 0, 0],
        hips: [0, L(-14, 0), 0],
        spine: [L(24 * ea, -14), -6 * (1 - eb), 0],
        chest: [L(12 * ea, -8), -4 * (1 - eb), 0],
        head: [L(26 * ea, -30), L(18 * ea, 40), 0],
        thighR: [L(-70 * ea, -14), 0, -6],
        kneeR: [L(100 * ea, 50), 0, 0],
        thighL: [L(10 * ea, -4), 0, 8],
        kneeL: [L(100 * ea, 30), 0, 0],
        footR: [L(10 * ea, 30), 0, 0],
        footL: [L(10 * ea, 30), 0, 0],
      };
      if (t < 0.3) return solve({ ...hold(), ...d, gunT: [-0.07, -0.15 - 0.08 * a, 0.19], gunR: [8 + 40 * a, 40, 0] });
      // launcher dropped in front of her
      const k = clamp((t - 0.3) / 0.25, 0, 1);
      return {
        ...d,
        armR: [L(-30, -60), 0, L(-20, -60)],
        elbowR: [L(-40, -70), 0, 0],
        armL: [L(-20, -50), 0, L(20, 64)],
        elbowL: [L(-40, -60), 0, 0],
        gunW: [1, 0, 0],
        gunT: [-0.05 + 0.5 * k, 0.4 * (1 - k * k) + 0.09, 0.3 + 0.05 * k],
        gunR: [30 * (1 - k), 40 - 20 * k, 85 * k],
        freeR: [1, 0, 0],
        freeL: [1, 0, 0],
      };
    },
  },
  victory: {
    frames: 8,
    loop: true,
    pose: (t) => {
      const u = 0.5 - 0.5 * C(t); // 0 down-beat .. 1 top of the pump
      const k = 1 - u;
      return solve({
        _root: [0, -0.05 * k + 0.02 * u, 0],
        hips: [0, -10, 0],
        spine: [-6 - 6 * u, -4, 0],
        chest: [-4 - 4 * u, -4, 0],
        head: [-12 - 14 * u, 14 - 4 * u, 0],
        thighR: [6 - 10 * k, 0, -14],
        kneeR: [6 + 22 * k, 0, 0],
        thighL: [-10 - 10 * k, 0, 12],
        kneeL: [6 + 22 * k, 0, 0],
        gunT: [-0.26, 0.5 + 0.16 * u, 0.1],
        gunR: [-62 - 12 * u, 20, -22],
        poleR: [-1, -0.6, 0.2],
        freeL: [1, 0, 0],
        armL: [-40 - 100 * u, 0, 34 - 14 * u],
        elbowL: [-100 + 70 * u, 0, 0],
      } as P);
    },
  },
};

export function fxFor(anim: string, t: number): Record<string, number> {
  const fi = (n: number) => Math.round(t * (n - 1));
  if (anim === 'attack') {
    const f = fi(8);
    return { flash: f === 4 ? 1 : 0, load: f === 4 || f === 5 ? 0 : f === 6 ? 0.6 : 1, cloth: f >= 4 && f <= 5 ? 0.6 : 0.2, glow: f === 3 ? 1 : 0 };
  }
  if (anim === 'cast') {
    const f = fi(10);
    const chain = [0, 0, 0, 0, 0, 1.4, 1.5, 0.9, 0.3, 0][f];
    return { flash: f === 5 ? 0.8 : 0, load: f >= 5 && f <= 8 ? 0 : 1, chain, hook: f === 7 || f === 8 ? 1 : 0, sag: f === 6 ? 0.0 : f === 5 ? 0.06 : 0, cloth: f >= 5 ? 0.7 : 0.2, glow: f === 4 ? 1 : 0 };
  }
  if (anim === 'special') {
    const f = fi(12);
    return { glow: f >= 3 ? 1 : 0, burst: f >= 7 ? [0, 0, 0, 0, 0, 0, 0, 0.55, 1, 1, 0.8, 0.5][f] : 0, cloth: f >= 4 && f <= 7 ? 0.8 : 0.3 };
  }
  if (anim === 'run') return { cloth: 0.7 };
  if (anim === 'victory') return { glow: 1, cloth: 0.2 };
  if (anim === 'hit') return { cloth: 0.5 };
  return {};
}

const valka: HeroArt = {
  id: 'valka',
  rig,
  materials,
  anims,
  build,
  cell: { w: 116, h: 124, ax: 58, ay: 82 },
  ppu: 30,
  portrait: { center: [0, 1.26, 0], ppu: 80 },
  fxFor,
  points: (b, ctx) => {
    ensureGun(b, ctx);
    return { tip: b.pt('gun', [0, 0.15, 0.88]), muzzle: b.pt('gun', [0, 0.1, 0.56]), butt: b.pt('gun', [0, 0.03, -0.46]) };
  },
};
export default valka;
