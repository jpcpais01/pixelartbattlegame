/**
 * Seren Voidblade — Blademaster / Arcanist, void. A tall spellblade knight in
 * dark-violet armour inlaid with black-glass plates, a horned crown-helm with a
 * burning violet visor slit, a long tattered cape fading from black to deep
 * purple, crystal shards orbiting his shoulders and a long crystal greatsword
 * with a glowing void core.
 */
import { ramp, hex } from '../color';
import { type HeroArt, humanoidRig, runPose, hitPose, deathPose, addPose, track, pat, S, C } from '../kit';
import { Builder, type Pose, type Rig } from '../sdf';
import { easeOut, easeIn, rot, type V3 } from '../mat';

// ============================================================ IK / aim helper
// Extra pose keys (interpolated by track like any joint, then solved here):
//   ikFootR / ikFootL : ankle target in world (ground) space -> planted feet
//   wR / wL           : weapon/hand orientation [pitch, yaw, roll] in root space
//                       ([0,0,0] = hand +z forward; pitch -90 = up, +90 = down; yaw +90 = to char's left)
//   gripL / gripR     : [s, 0, 0] put that hand on the other hand's weapon axis at local z = s
//   ikHandL / ikHandR : hand target in root space
type R3 = number[];
const r3 = (m: Float64Array): R3 => [m[0], m[1], m[2], m[4], m[5], m[6], m[8], m[9], m[10]];
const eul = (v: V3): R3 => r3(rot(v[0], v[1], v[2]));
const mm = (a: R3, b: R3): R3 => {
  const o: R3 = new Array(9).fill(0);
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) o[r * 3 + c] = a[r * 3] * b[c] + a[r * 3 + 1] * b[3 + c] + a[r * 3 + 2] * b[6 + c];
  return o;
};
const mt = (a: R3): R3 => [a[0], a[3], a[6], a[1], a[4], a[7], a[2], a[5], a[8]];
const mv = (a: R3, v: V3): V3 => [a[0] * v[0] + a[1] * v[1] + a[2] * v[2], a[3] * v[0] + a[4] * v[1] + a[5] * v[2], a[6] * v[0] + a[7] * v[1] + a[8] * v[2]];
const vsub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const vadd = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const vsc = (a: V3, s: number): V3 => [a[0] * s, a[1] * s, a[2] * s];
const vdot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const vcross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const vlen = (a: V3) => Math.hypot(a[0], a[1], a[2]);
const vn = (a: V3): V3 => vsc(a, 1 / (vlen(a) || 1));
const cols = (a: V3, b: V3, c: V3): R3 => [a[0], b[0], c[0], a[1], b[1], c[1], a[2], b[2], c[2]];
const R2D = 180 / Math.PI;
function toEul(R: R3): V3 {
  const s = Math.max(-1, Math.min(1, -R[5]));
  const rx = Math.asin(s);
  if (Math.abs(s) > 0.9999) return [rx * R2D, Math.atan2(-R[6], R[0]) * R2D, 0];
  return [rx * R2D, Math.atan2(R[2], R[8]) * R2D, Math.atan2(R[3], R[4]) * R2D];
}
function solveLimb(b: Builder, rig: Rig, up: string, mid: string, end: string, target: V3, pole: V3, bend: 1 | -1): { up: V3; flex: V3 } {
  const S0 = b.pt(up);
  const Rp = r3(b.world[rig[up].parent!]);
  const a = vlen(rig[mid].offset), c = vlen(rig[end].offset);
  const d = vsub(target, S0);
  const dist = Math.max(Math.abs(a - c) + 1e-3, Math.min((a + c) * 0.9995, vlen(d)));
  const ct = Math.max(-1, Math.min(1, (dist * dist - a * a - c * c) / (2 * a * c)));
  const th = Math.acos(ct);
  const E: V3 = [0, -a, 0];
  const H: V3 = [0, -a - c * Math.cos(th), bend * c * Math.sin(th)];
  const dl = vn(H);
  let pl = vsub(E, vsc(dl, vdot(E, dl)));
  pl = vlen(pl) < 1e-5 ? [0, 0, -bend] : vn(pl);
  const dw = vn(d);
  let pw = vsub(pole, vsc(dw, vdot(pole, dw)));
  pw = vlen(pw) < 1e-5 ? vn(vcross(dw, [1, 0, 0])) : vn(pw);
  const Rw = mm(cols(dw, pw, vcross(dw, pw)), mt(cols(dl, pl, vcross(dl, pl))));
  return { up: toEul(mm(mt(Rp), Rw)), flex: [-bend * th * R2D, 0, 0] };
}
const localRot = (b: Builder, rig: Rig, j: string, Rw: R3): V3 => toEul(mm(mt(r3(b.world[rig[j].parent!])), Rw));
function solvePose(rig: Rig, p0: Pose): Pose {
  const p: Pose = { ...p0 };
  const P = p as Record<string, V3 | undefined>;
  const rr = p._rootRot ?? [0, 0, 0];
  const RR = eul(rr);
  const rt = p._root ?? [0, 0, 0];
  const mk = () => new Builder(rig, p, 0, [], 1);
  let b = mk();
  let legs = false;
  for (const sd of ['R', 'L']) {
    const ft = P['ikFoot' + sd];
    if (!ft) continue;
    const pole = mv(RR, P['kp' + sd] ?? [sd === 'R' ? -0.3 : 0.3, 0, 1]);
    const s = solveLimb(b, rig, 'thigh' + sd, 'knee' + sd, 'foot' + sd, mv(eul([0, rr[1], 0]), ft), pole, -1);
    P['thigh' + sd] = s.up;
    P['knee' + sd] = s.flex;
    legs = true;
  }
  if (legs) {
    b = mk();
    for (const sd of ['R', 'L']) {
      if (!P['ikFoot' + sd]) continue;
      const fr = P['fr' + sd] ?? [0, 0, 0];
      P['foot' + sd] = localRot(b, rig, 'foot' + sd, eul([fr[0], rr[1] + fr[1], fr[2]]));
    }
  }
  for (const sd of ['R', 'L']) {
    const ih = P['ikHand' + sd];
    if (!ih) continue;
    const pole = mv(RR, P['pole' + sd] ?? [sd === 'L' ? 0.7 : -0.7, -0.4, -0.6]);
    const s = solveLimb(b, rig, 'arm' + sd, 'elbow' + sd, 'hand' + sd, vadd(mv(RR, ih), rt), pole, 1);
    P['arm' + sd] = s.up;
    P['elbow' + sd] = s.flex;
    b = mk();
  }
  let aimed = false;
  for (const sd of ['R', 'L']) {
    const w = P['w' + sd];
    if (!w) continue;
    P['hand' + sd] = localRot(b, rig, 'hand' + sd, P.wWorld ? eul(w) : mm(RR, eul(w)));
    aimed = true;
  }
  if (aimed) b = mk();
  for (const [sd, o] of [['L', 'R'], ['R', 'L']]) {
    const g = P['grip' + sd];
    if (!g) continue;
    const target = b.pt('hand' + o, [0, 0.025, g[0]]);
    const pole = mv(RR, P['pole' + sd] ?? [sd === 'L' ? 0.7 : -0.7, -0.4, -0.6]);
    const s = solveLimb(b, rig, 'arm' + sd, 'elbow' + sd, 'hand' + sd, target, pole, 1);
    P['arm' + sd] = s.up;
    P['elbow' + sd] = s.flex;
    b = mk();
    P['hand' + sd] = localRot(b, rig, 'hand' + sd, r3(b.world['hand' + o]));
    b = mk();
  }
  return p;
}
// ============================================================ /helper

const rig = humanoidRig({ hip: 0.86, torso: 1.08, shoulder: 0.25, arm: 1.12, leg: 1.25, neck: 0.07, hipW: 0.1 });

const materials: HeroArt['materials'] = {
  armor: { ramp: ramp('#3e2470', { shift: 10, spread: 0.75, hiWarm: 0.3 }), metal: 0.6, sheen: 0.85, pattern: pat.mottle(10, 0.2) },
  armorDk: { ramp: ramp('#261840', { shift: 10, spread: 0.85, hiWarm: 0.3 }), metal: 0.4, sheen: 0.8 },
  glass: { ramp: [hex('#07050c'), hex('#0e0a18'), hex('#181228'), hex('#2a2244'), hex('#5a5088')], metal: 1, sheen: 1 },
  trim: { ramp: ramp('#8c7cc8', { shift: 10, spread: 0.8, hiWarm: 0.4 }), metal: 1, sheen: 0.85 },
  capeBk: { ramp: [hex('#0a0710'), hex('#120c1a'), hex('#1c1428'), hex('#2a1e3c'), hex('#3a2a52')], sheen: 0.7, pattern: pat.bands(8, 0.5, 0) },
  capePu: { ramp: [hex('#1a0828'), hex('#2a0c42'), hex('#3e1462'), hex('#561f80'), hex('#6e3098')], sheen: 0.7, pattern: pat.bands(8, 0.5, 0) },
  capeIn: { ramp: ramp('#6a2a9e', { shift: 12 }), sheen: 0.7 },
  visor: { ramp: ramp('#cf7dff', { shift: 8 }), emissive: 1, flat: 2 },
  core: { ramp: ramp('#b56dff', { shift: 8 }), emissive: 1, flat: 3 },
  coreHot: { ramp: ramp('#e7c6ff', { shift: 6 }), emissive: 1, flat: 3 },
  shard: { ramp: ramp('#9a6cf0', { shift: 14 }), metal: 1, emissive: 0.7, pattern: pat.sparkle(40, 0.9, 1) },
  crystal: { ramp: ramp('#6250b8', { shift: 10, spread: 0.85, hiWarm: 0.3 }), metal: 0.8, sheen: 0.8, pattern: pat.sparkle(30, 0.93, 1) },
};

function build(b: Builder, ctx: { anim: string; t: number; fx: Record<string, number> }) {
  const cloth = ctx.fx.cloth ?? 0;
  const glow = ctx.fx.glow ?? 0;
  const orbit = ctx.fx.orbit ?? 1;
  const sw = S(ctx.t);
  const coreM = glow > 0.5 ? 'coreHot' : 'core';

  // ---------------- hips + faulds
  b.ellip('hips', [0, 0.02, 0], [0.16, 0.11, 0.12], 'armorDk', { group: 'body', k: 0.04 });
  b.torus('hips', [0, 0.07, 0], 0.155, 0.026, 'trim', { group: 'belt', scale: [1, 1, 0.82] });
  b.box('hips', [0, 0.07, 0.13], [0.04, 0.035, 0.02], 0.012, 'glass', { group: 'buckle' });
  b.box('hips', [0, 0.07, 0.15], [0.012, 0.022, 0.008], 0.005, coreM, { group: 'buckleCore' });
  b.box('hips', [0, -0.14, 0.12], [0.1, 0.13, 0.02], 0.015, 'glass', { group: 'fauldF', rot: [6 - cloth * 10, 0, 0] });
  b.box('hips', [0, -0.14, 0.14], [0.012, 0.1, 0.01], 0.005, 'trim', { group: 'fauldFT', rot: [6 - cloth * 10, 0, 0] });
  for (const sx of [-1, 1]) b.box('hips', [sx * 0.15, -0.08, 0.0], [0.05, 0.12, 0.1], 0.025, 'armor', { group: 'fauld' + sx, rot: [0, 0, sx * 14] });

  // ---------------- torso
  b.ellip('spine', [0, 0.06, 0], [0.15, 0.14, 0.11], 'armorDk', { group: 'body', k: 0.04 });
  b.ellip('chest', [0, 0.07, 0.01], [0.21, 0.18, 0.15], 'armor', { group: 'chest', k: 0.03 });
  b.box('chest', [0, 0.05, 0.12], [0.1, 0.12, 0.03], 0.03, 'glass', { group: 'chestGlass', rot: [-10, 0, 0] });
  b.box('chest', [0, 0.05, 0.155], [0.014, 0.085, 0.01], 0.006, coreM, { group: 'chestCore', rot: [-10, 0, 0] });
  b.box('chest', [0, 0.06, 0.158], [0.035, 0.035, 0.01], 0.006, coreM, { group: 'chestCore', rot: [-10, 0, 45] });
  b.cyl('neck', [0, 0.0, 0], 0.08, 0.06, 0.03, 'armorDk', { group: 'body', k: 0.03 });

  // ---------------- head: horned crown-helm
  b.sphere('head', [0, 0.12, 0], 0.175, 'armor', { group: 'helm', k: 0.03 });
  b.ellip('head', [0, 0.04, 0.03], [0.13, 0.1, 0.14], 'armor', { group: 'helm', k: 0.04 });
  b.box('head', [0, 0.1, 0.14], [0.11, 0.075, 0.05], 0.04, 'glass', { group: 'face' });
  b.box('head', [0, 0.12, 0.186], [0.095, 0.02, 0.024], 0.012, 'visor', { group: 'visor', rot: [0, 0, 0] });
  for (const sx of [-1, 1]) b.box('head', [sx * 0.06, 0.112, 0.184], [0.04, 0.02, 0.024], 0.012, 'visor', { group: 'visor', rot: [0, 0, sx * -14] });
  b.torus('head', [0, 0.215, -0.01], 0.15, 0.022, 'trim', { group: 'crownBand', rot: [-8, 0, 0] });
  for (let i = 0; i < 5; i++) {
    const a = ((i - 2) * 32 * Math.PI) / 180;
    const h = i === 2 ? 0.17 : i % 2 ? 0.12 : 0.09;
    const bx = Math.sin(a) * 0.14, bz = Math.cos(a) * 0.14 - 0.01;
    b.cone('head', [bx, 0.22, bz], [bx * 1.15, 0.22 + h, bz * 1.1], 0.03, 0.01, 'trim', { group: 'crown' });
  }
  b.sphere('head', [0, 0.235, 0.14], 0.022, coreM, { group: 'crownGem' });
  for (const sx of [-1, 1]) {
    b.cone('head', [sx * 0.13, 0.2, -0.04], [sx * 0.24, 0.3, -0.15], 0.05, 0.034, 'glass', { group: 'horn' + sx, k: 0.03 });
    b.cone('head', [sx * 0.24, 0.3, -0.15], [sx * 0.25, 0.44, -0.27], 0.034, 0.018, 'glass', { group: 'horn' + sx, k: 0.03 });
  }

  // ---------------- arms
  for (const sd of ['R', 'L'] as const) {
    const sx = sd === 'R' ? -1 : 1;
    b.box('shoulder' + sd, [sx * 0.05, 0.06, 0], [0.12, 0.05, 0.13], 0.045, 'armor', { group: 'paul' + sd, rot: [0, 0, sx * 24] });
    b.box('shoulder' + sd, [sx * 0.1, -0.01, 0], [0.1, 0.035, 0.12], 0.03, 'glass', { group: 'paulG' + sd, rot: [0, 0, sx * 38] });
    b.box('shoulder' + sd, [sx * 0.13, -0.07, 0], [0.08, 0.03, 0.11], 0.025, 'armor', { group: 'paulL' + sd, rot: [0, 0, sx * 50] });
    b.box('shoulder' + sd, [sx * 0.03, 0.105, 0], [0.1, 0.014, 0.115], 0.01, 'trim', { group: 'paulT' + sd, rot: [0, 0, sx * 24] });
    b.cone('shoulder' + sd, [sx * 0.07, 0.11, -0.01], [sx * 0.15, 0.26, -0.04], 0.04, 0.012, 'trim', { group: 'paulSpike' + sd });
    b.cone('arm' + sd, [0, -0.02, 0], [0, -0.26, 0], 0.062, 0.055, 'armorDk', { group: 'arm' + sd, k: 0.03 });
    b.cone('elbow' + sd, [0, 0, 0], [0, -0.21, 0], 0.062, 0.068, 'armor', { group: 'gaunt' + sd, k: 0.02 });
    b.torus('elbow' + sd, [0, -0.19, 0], 0.065, 0.018, 'trim', { group: 'gauntT' + sd });
    b.sphere('hand' + sd, [0, -0.02, 0.01], 0.058, 'glass', { group: 'hand' + sd });
  }

  // ---------------- legs
  for (const sd of ['R', 'L'] as const) {
    b.cone('thigh' + sd, [0, 0, 0], [0, -0.37, 0], 0.08, 0.065, 'armorDk', { group: 'leg' + sd, k: 0.04 });
    b.sphere('knee' + sd, [0, 0.0, 0.03], 0.062, 'armor', { group: 'kneecap' + sd });
    b.cone('knee' + sd, [0, -0.02, 0], [0, -0.35, 0], 0.068, 0.06, 'armor', { group: 'greave' + sd, k: 0.03 });
    b.box('knee' + sd, [0, -0.15, 0.055], [0.025, 0.12, 0.02], 0.012, 'glass', { group: 'greaveG' + sd });
    b.ellip('foot' + sd, [0, 0.0, 0.06], [0.07, 0.055, 0.14], 'glass', { group: 'boot' + sd, k: 0.03 });
  }

  // ---------------- cape: black at the shoulders fading to deep purple, tattered hem
  const fl = cloth;
  b.ellip('chest', [0, -0.06, -0.17], [0.22, 0.26, 0.035], 'capeBk', { group: 'cape', k: 0.06, rot: [10 + fl * 18 + sw * 2, 0, 0] });
  b.ellip('chest', [0, -0.44, -0.27 - fl * 0.15], [0.24, 0.26, 0.035], 'capeBk', { group: 'cape', k: 0.07, rot: [16 + fl * 36 + sw * 3, 0, 0] });
  b.ellip('chest', [0, -0.78, -0.38 - fl * 0.34], [0.25, 0.2, 0.035], 'capePu', { group: 'capeLo', k: 0.07, rot: [22 + fl * 50 + sw * 4, 0, 0] });
  for (let i = 0; i < 5; i++) {
    const x = (i - 2) * 0.1;
    const len = [0.12, 0.2, 0.14, 0.22, 0.1][i];
    const sway = Math.sin(ctx.t * Math.PI * 2 * 2 + i * 1.7) * 6;
    const top: V3 = [x, -0.9 - fl * 0.05, -0.42 - fl * 0.45];
    const ang = ((26 + fl * 55 + sway) * Math.PI) / 180;
    b.cone('chest', top, vadd(top, [(i - 2) * 0.012, -Math.cos(ang) * len, -Math.sin(ang) * len]), 0.05, 0.016, 'capePu', { group: 'capeLo', k: 0.03, scale: [1, 1, 0.6] });
  }
  b.torus('chest', [0, 0.17, -0.02], 0.17, 0.035, 'trim', { group: 'capeClasp', scale: [1.15, 1, 0.9] });

  // ---------------- floating crystal shards orbiting the shoulders
  for (let i = 0; i < 3; i++) {
    const a = ((i / 3) + ctx.t * orbit * (ctx.fx.loopOrbit ?? 1)) * Math.PI * 2;
    const c: V3 = [Math.cos(a) * 0.36, 0.26 + 0.05 * Math.sin(ctx.t * Math.PI * 2 * 2 + i * 2.1) + 0.06 * glow, Math.sin(a) * 0.26 - 0.02];
    b.cone('chest', c, vadd(c, [0, 0.12, 0]), 0.05, 0.01, 'shard', { group: 'shard' + i, rot: [i * 12, a * 30, 14] });
    b.cone('chest', c, vadd(c, [0, -0.08, 0]), 0.05, 0.01, 'shard', { group: 'shard' + i, rot: [i * 12, a * 30, 14] });
  }

  // ---------------- crystal greatsword along handR +z
  b.cyl('handR', [0, 0, -0.02], 0.03, 0.11, 0.012, 'armorDk', { group: 'grip', rot: [90, 0, 0] });
  b.sphere('handR', [0, 0, -0.15], 0.045, 'shard', { group: 'pommel' });
  b.box('handR', [0, 0, 0.11], [0.17, 0.035, 0.04], 0.02, 'trim', { group: 'guard' });
  for (const sx of [-1, 1]) b.cone('handR', [sx * 0.15, 0, 0.11], [sx * 0.22, 0, 0.2], 0.035, 0.012, 'trim', { group: 'guard' });
  b.sphere('handR', [0, 0, 0.12], 0.035, coreM, { group: 'guardGem' });
  b.cone('handR', [0, 0, 0.15], [0, 0, 1.22], 0.09, 0.022, 'crystal', { group: 'blade', scale: [1, 0.38, 1] });
  b.cone('handR', [0, 0, 0.17], [0, 0, 1.1], 0.04, 0.014, coreM, { group: 'core', scale: [1, 0.95, 1] });
}

// ---------------------------------------------------------------- animation

type P = Pose & Record<string, V3 | undefined>;
const sol = (f: (t: number) => Pose) => (t: number) => solvePose(rig, f(t));
const FR: V3 = [-0.13, 0.055, -0.02];
const FL: V3 = [0.13, 0.055, 0.08];

const guard = (t: number): P => {
  const s = S(t), c = C(t);
  return {
    _root: [0, -0.03 - 0.015 * (1 - c) * 0.5, 0],
    ikFootR: FR, ikFootL: FL, frR: [0, -12, 0], frL: [0, 8, 0],
    hips: [0, -8, 0],
    spine: [3 + 1.5 * s, 6, 0],
    chest: [1.5 * s, 4, 0],
    head: [-3 - 1.5 * s, 2, 0],
    ikHandR: [-0.26, 0.92 + 0.008 * s, 0.18],
    ikHandL: [0.33, 0.96 + 0.01 * s, 0.06],
    wR: [40 + s, -14, 0],
    gripL: undefined,
  };
};
const G0 = guard(0);
const K = (x: P): P => ({ ...G0, hips: [0, 0, 0], spine: [0, 0, 0], chest: [0, 0, 0], head: [0, 0, 0], ...x });

const anims: HeroArt['anims'] = {
  idle: { frames: 8, loop: true, pose: sol(guard) },
  run: {
    frames: 8,
    loop: true,
    pose: sol((t) => {
      const s = S(t);
      return { ...runPose(t, { arms: 0.8, lean: 1.3, stride: 1.05 }), armR: [26 + 6 * s, 0, -22], elbowR: [-22, 0, 0], wR: [150, -14, 0], armL: [-34 * s, 0, 12], elbowL: [-50 - 15 * Math.max(0, -s), 0, 0] };
    }),
  },
  // elegant wide horizontal sweep, impact frame 4
  attack: {
    frames: 8,
    loop: false,
    pose: sol(track([
      { t: 0, p: G0 },
      { t: 0.3, p: K({ _root: [0, -0.02, -0.04], spine: [0, 34, 0], chest: [-4, 18, 0], head: [0, -36, 0], ikHandR: [0.22, 1.32, 0.08], ikHandL: [0.42, 1.0, -0.2], wR: [-8, 150, 0] }), e: easeOut },
      { t: 0.43, p: K({ _root: [0, -0.04, -0.06], spine: [0, 44, 0], chest: [-4, 22, 0], head: [0, -46, 0], ikHandR: [0.3, 1.34, 0.0], ikHandL: [0.44, 0.98, -0.26], wR: [-6, 172, 0] }) },
      { t: 0.571, p: K({ _root: [0, -0.07, 0.12], ikFootL: [0.13, 0.055, 0.22], spine: [8, -24, 0], chest: [2, -14, 0], head: [-4, 26, 0], ikHandR: [-0.28, 1.18, 0.52], ikHandL: [0.4, 1.02, -0.12], wR: [0, -34, 0] }), e: easeIn },
      { t: 0.714, p: K({ _root: [0, -0.07, 0.12], ikFootL: [0.13, 0.055, 0.22], spine: [8, -40, 0], chest: [2, -20, 0], head: [-4, 40, 0], ikHandR: [-0.56, 1.1, 0.06], ikHandL: [0.36, 1.04, 0.1], wR: [6, -112, 0] }) },
      { t: 1, p: G0 },
    ])),
  },
  // Rift Lunge: coil back, then a far-reaching low thrust (release t=0.5 -> frame 5)
  cast: {
    frames: 10,
    loop: false,
    pose: sol(track([
      { t: 0, p: G0 },
      { t: 0.25, p: K({ _root: [0, -0.12, -0.12], ikFootR: [-0.13, 0.055, -0.32], ikFootL: [0.13, 0.055, 0.2], spine: [6, -30, 0], chest: [0, -12, 0], head: [-4, 40, 0], ikHandR: [-0.3, 0.88, -0.2], ikHandL: [0.24, 1.18, 0.36], wR: [-4, 2, 0] }), e: easeOut },
      { t: 0.42, p: K({ _root: [0, -0.17, -0.16], ikFootR: [-0.13, 0.055, -0.34], ikFootL: [0.13, 0.055, 0.2], spine: [8, -36, 0], chest: [0, -14, 0], head: [-6, 46, 0], ikHandR: [-0.32, 0.86, -0.28], ikHandL: [0.26, 1.2, 0.4], wR: [-4, 2, 0] }) },
      { t: 0.556, p: K({ _root: [0, -0.3, 0.55], ikFootR: [-0.13, 0.055, 0.04], ikFootL: [0.15, 0.055, 0.92], frR: [0, -40, 0], spine: [26, 12, 0], chest: [6, 6, 0], head: [-26, -14, 0], ikHandR: [-0.06, 1.12, 0.46], ikHandL: [0.34, 1.12, -0.34], wR: [4, 4, 0] }), e: easeIn },
      { t: 0.78, p: K({ _root: [0, -0.31, 0.56], ikFootR: [-0.13, 0.055, 0.04], ikFootL: [0.15, 0.055, 0.92], frR: [0, -40, 0], spine: [27, 12, 0], chest: [6, 6, 0], head: [-26, -14, 0], ikHandR: [-0.06, 1.1, 0.44], ikHandL: [0.34, 1.1, -0.34], wR: [6, 4, 0] }) },
      { t: 1, p: G0 },
    ])),
  },
  // Event Horizon: sword raised high in both hands, driven into the earth (impact frame 7), then a kneeling channel
  special: {
    frames: 12,
    loop: false,
    pose: sol(track([
      { t: 0, p: G0 },
      { t: 0.28, p: K({ _root: [0, 0.03, 0], spine: [-8, 0, 0], chest: [-8, 0, 0], head: [-18, 0, 0], ikHandR: [-0.02, 2.0, 0.06], ikHandL: [0.3, 0.9, 0.06], gripL: [-0.11, 0, 0], wR: [-92, 0, 0] }), e: easeOut },
      { t: 0.5, p: K({ _root: [0, 0.05, -0.02], ikFootR: [-0.13, 0.08, -0.02], ikFootL: [0.13, 0.08, 0.08], spine: [-12, 0, 0], chest: [-10, 0, 0], head: [-24, 0, 0], ikHandR: [-0.02, 2.08, 0.0], ikHandL: [0.3, 0.9, 0.06], gripL: [-0.11, 0, 0], wR: [-100, 0, 0] }) },
      { t: 0.636, p: K({ _root: [0, -0.36, 0.08], ikFootR: [-0.13, 0.055, -0.34], ikFootL: [0.15, 0.055, 0.32], frR: [60, 0, 0], spine: [14, 0, 0], chest: [6, 0, 0], head: [-10, 0, 0], ikHandR: [-0.02, 1.46, 0.5], ikHandL: [0.3, 0.9, 0.06], gripL: [-0.11, 0, 0], wR: [86, 0, 0] }), e: easeIn },
      { t: 0.8, p: K({ _root: [0, -0.37, 0.08], ikFootR: [-0.13, 0.055, -0.34], ikFootL: [0.15, 0.055, 0.32], frR: [60, 0, 0], spine: [16, 0, 0], chest: [6, 0, 0], head: [-6, 0, 0], ikHandR: [-0.02, 1.44, 0.5], ikHandL: [0.3, 0.9, 0.06], gripL: [-0.11, 0, 0], wR: [86, 0, 0] }) },
      { t: 1, p: K({ _root: [0, -0.36, 0.08], ikFootR: [-0.13, 0.055, -0.34], ikFootL: [0.15, 0.055, 0.32], frR: [60, 0, 0], spine: [15, 0, 0], chest: [6, 0, 0], head: [-8, 0, 0], ikHandR: [-0.02, 1.45, 0.5], ikHandL: [0.3, 0.9, 0.06], gripL: [-0.11, 0, 0], wR: [86, 0, 0] }) },
    ])),
  },
  hit: { frames: 4, loop: false, pose: (t) => solvePose(rig, addPose(G0, hitPose(t))) },
  death: {
    frames: 10,
    loop: false,
    pose: (t) => {
      const p = deathPose(t) as P;
      const a = Math.min(1, t / 0.4), b2 = Math.max(0, (t - 0.4) / 0.6);
      const ea = 1 - (1 - a) * (1 - a), eb = b2 * b2 * (3 - 2 * b2);
      p.wR = [40 + 30 * ea - 66 * eb, -14 - 30 * ea - 30 * eb, 0];
      p.wWorld = [1, 0, 0];
      return solvePose(rig, p);
    },
  },
  // sword planted before him, hand resting on the pommel, cape stirring
  victory: {
    frames: 8,
    loop: true,
    pose: sol((t) => {
      const s = S(t);
      return K({
        _root: [0, -0.01 * (1 - C(t)) * 0.5, 0],
        ikFootR: [-0.14, 0.055, -0.02], ikFootL: [0.14, 0.055, 0.02],
        spine: [-3, 0, 0], chest: [-4 + s, 0, 0], head: [-6 - s, 0, 0],
        ikHandR: [-0.04, 1.3, 0.44], ikHandL: [0.26, 0.96, -0.02], poleL: [1, 0, -0.4],
        wR: [90, 0, 0],
      });
    }),
  },
};

export function fxFor(anim: string, t: number): Record<string, number> {
  if (anim === 'idle') return { cloth: 0.05 };
  if (anim === 'run') return { cloth: 0.8, orbit: 2 };
  if (anim === 'attack') return { cloth: t > 0.45 && t < 0.85 ? 0.5 : 0.15, glow: t > 0.45 && t < 0.8 ? 1 : 0 };
  if (anim === 'cast') return { cloth: t > 0.45 ? 0.8 : 0.2, glow: t > 0.35 ? 1 : 0 };
  if (anim === 'special') return { cloth: t > 0.55 ? 0.5 + 0.2 * Math.sin(t * 20) : 0.2, glow: t > 0.2 ? 1 : 0, orbit: t > 0.6 ? 3 : 1 };
  if (anim === 'victory') return { cloth: 0.25 + 0.1 * S(t), glow: 1 };
  if (anim === 'death') return { cloth: 0.3 * (1 - t) };
  return { cloth: 0.1 };
}

const seren: HeroArt = {
  id: 'seren',
  rig,
  materials,
  anims,
  build,
  cell: { w: 152, h: 164, ax: 76, ay: 104 },
  ppu: 30,
  portrait: { center: [0, 1.64, 0.03], ppu: 80 },
  fxFor,
  points: (b) => ({ tip: b.pt('handR', [0, 0, 1.22]) }),
};
export default seren;
