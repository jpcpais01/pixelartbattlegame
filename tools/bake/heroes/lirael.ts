/**
 * Lirael Crimsonveil — Blademaster / Oracle, blood magic. A pale dancer-duelist
 * in a flowing crimson-and-black gown with gold filigree, a long dark-crimson
 * high ponytail and silk ribbons that trail and flare as she moves. She wields
 * twin crescent sickle blades whose inner edges burn blood-red.
 */
import { ramp } from '../color';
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

const rig = humanoidRig({ hip: 0.74, torso: 0.95, shoulder: 0.175, arm: 1.0, leg: 1.08, neck: 0.07, hipW: 0.075 });

const materials: HeroArt['materials'] = {
  skin: { ramp: ramp('#f2d4cc', { shift: 10 }), sheen: 0.8 },
  hair: { ramp: ramp('#5a0c22', { shift: 12 }), sheen: 0.75, pattern: pat.grain(36, 0.7) },
  gown: { ramp: ramp('#b8142f', { shift: 12 }), sheen: 0.8, pattern: pat.bands(10, 0.45, 1) },
  gownDk: { ramp: ramp('#6e0a20', { shift: 10 }), sheen: 0.8 },
  black: { ramp: ramp('#2a1a26', { shift: 10 }), sheen: 0.75, pattern: pat.mottle(12, 0.2) },
  gold: { ramp: ramp('#eab64a', { shift: 16 }), metal: 1 },
  steel: { ramp: ramp('#8a7890', { shift: 12 }), metal: 1 },
  edge: { ramp: ramp('#ff2440', { shift: 8 }), emissive: 1, flat: 2 },
  eye: { ramp: ramp('#ff2a48', { shift: 8 }), emissive: 1, flat: 2 },
  lips: { ramp: ramp('#b01a3a', { shift: 8 }), flat: 2 },
  lash: { ramp: ramp('#2a0e18', { shift: 6 }), flat: 1 },
  gem: { ramp: ramp('#ff2a44', { shift: 8 }), emissive: 0.9, flat: 2 },
  ribbon: { ramp: ramp('#d01a3c', { shift: 12 }), sheen: 0.7 },
  ribbonDk: { ramp: ramp('#2c1222', { shift: 10 }), sheen: 0.7 },
};

const vrot = (pitch: number, yaw: number): V3 => {
  // direction from "straight down", pitched back (toward -z) then yawed
  const p = (pitch * Math.PI) / 180, y = (yaw * Math.PI) / 180;
  return [Math.sin(y) * Math.sin(p), -Math.cos(p), -Math.cos(y) * Math.sin(p)];
};

/** silk ribbon: a chain of flat strips whose angle waves (and twists) along its length */
function ribbon(b: Builder, j: string, root: V3, n: number, seg: number, w0: number, w1: number, pitch0: number, dPitch: number, yaw0: number, dYaw: number, wave: number, phase: number, mat: string, g: string) {
  let p = root;
  for (let i = 0; i < n; i++) {
    const u = i / (n - 1);
    const w = Math.sin(phase - i * 0.9) * wave * (0.3 + u);
    const d = vrot(pitch0 + dPitch * u + w, yaw0 + dYaw * u + w * 0.6);
    const q = vadd(p, vsc(d, seg));
    // frame: y along the strip, x across its width, z its thin normal
    let side = vsub([1, 0, 0], vsc(d, d[0]));
    if (vlen(side) < 0.3) side = vsub([0, 0, 1], vsc(d, d[2]));
    side = vn(side);
    const tw = (Math.sin(phase * 0.7 - i * 0.6) * 35 * u * Math.PI) / 180;
    const nrm0 = vcross(side, d);
    const sd2 = vadd(vsc(side, Math.cos(tw)), vsc(nrm0, Math.sin(tw)));
    const nr2 = vcross(sd2, d);
    const R = cols(sd2, d, nr2);
    const mid = vsc(vadd(p, q), 0.5);
    b.box(j, mid, [w0 + (w1 - w0) * u, seg * 0.5 + 0.012, 0.016], 0.012, mat, { group: g, k: 0.025, rot: toEul(R) });
    p = q;
  }
}

/** crescent sickle in hand space: handle along +z, blade arcs forward and up (+y) */
function sickle(b: Builder, hand: string, g: string) {
  b.cyl(hand, [0, 0, 0.02], 0.03, 0.09, 0.012, 'black', { group: g + 'h', rot: [90, 0, 0] });
  b.sphere(hand, [0, 0, -0.08], 0.034, 'gold', { group: g + 'h' });
  b.cyl(hand, [0, 0.0, 0.11], 0.04, 0.02, 0.01, 'gold', { group: g + 'h', rot: [90, 0, 0] });
  const c: V3 = [0, 0.17, 0.12];
  const disc = (o: V3, r: number, mat: string, grp: string, sub = false) => b.cyl(hand, vadd(c, o), r, sub ? 0.06 : 0.022, sub ? 0 : 0.012, mat, { group: grp, rot: [0, 0, 90], sub });
  const cut = (grp: string) => b.box(hand, vadd(c, [0, 0, -0.2]), [0.12, 0.32, 0.2], 0, 'steel', { group: grp, sub: true });
  // dark steel outer band
  disc([0, 0, 0], 0.185, 'steel', g + 's');
  disc([0, 0, -0.04], 0.175, 'steel', g + 's', true);
  cut(g + 's');
  // blood-red inner edge
  disc([0, 0, -0.04], 0.177, 'edge', g + 'e');
  disc([0, 0, -0.085], 0.17, 'edge', g + 'e', true);
  cut(g + 'e');
}

function build(b: Builder, ctx: { anim: string; t: number; fx: Record<string, number> }) {
  const flare = ctx.fx.flare ?? 0; // ribbons / skirt lift (0..1)
  const side = ctx.fx.side ?? 0; // ribbons flung sideways (spin)
  const hairF = ctx.fx.hair ?? 0; // ponytail flung back
  const ph = ctx.t * Math.PI * 2 * (ctx.fx.wf ?? 1);
  const sw = S(ctx.t);

  // ---------------- hips + skirt
  b.ellip('hips', [0, 0.02, 0], [0.125, 0.1, 0.1], 'black', { group: 'body', k: 0.04 });
  b.ellip('hips', [0, -0.05, -0.01], [0.17, 0.12, 0.14], 'gown', { group: 'skirt', k: 0.05 });
  b.torus('hips', [0, 0.07, 0], 0.12, 0.026, 'gownDk', { group: 'sash', scale: [1, 1, 0.85] });
  b.sphere('hips', [0, 0.07, 0.105], 0.032, 'gold', { group: 'clasp' });
  b.sphere('hips', [0, 0.07, 0.128], 0.016, 'gem', { group: 'claspGem' });
  // floor-length bell skirt with a high front slit for the legs
  const fl = flare * 0.12;
  b.cone('hips', [0, -0.02, -0.01], [0, -0.66, -0.06 - fl * 1.5], 0.15, 0.23 + fl, 'black', { group: 'skirt', k: 0.05, rot: [sw * 2, 0, 0], scale: [1.05, 1, 0.85] });
  b.box('hips', [0, -0.9, 0], [0.5, 0.24, 0.5], 0, 'black', { group: 'skirt', sub: true });
  b.box('hips', [0, -0.5, 0.3], [0.085, 0.42, 0.2], 0.02, 'black', { group: 'skirt', sub: true, rot: [-14, 0, 0], k: 0.03 });
  b.torus('hips', [0, -0.63, -0.06 - fl * 1.5], 0.2 + fl, 0.03, 'gold', { group: 'hem', rot: [sw * 2 + flare * 6, 0, 0], scale: [1.05, 1, 0.85] });
  b.box('hips', [0, -0.66, 0.3], [0.11, 0.1, 0.2], 0.02, 'gold', { group: 'hem', sub: true });
  // crimson open-front overskirt panels
  for (const sx of [-1, 1]) b.ellip('hips', [sx * 0.13, -0.33, -0.03 - fl], [0.1, 0.33, 0.13], 'gown', { group: 'over' + sx, rot: [6 + flare * 16 + sw * 2, sx * -18, sx * 10], k: 0.04 });
  // back train
  b.ellip('hips', [0, -0.42, -0.16 - flare * 0.12], [0.19, 0.3, 0.06], 'gown', { group: 'train', rot: [18 + flare * 40 + sw * 3, 0, 0], k: 0.06 });

  // ---------------- torso
  b.ellip('spine', [0, 0.05, 0], [0.11, 0.12, 0.085], 'black', { group: 'body', k: 0.04 });
  b.ellip('chest', [0, 0.05, 0.01], [0.14, 0.13, 0.1], 'black', { group: 'chest', k: 0.03 });
  b.ellip('chest', [0, 0.1, 0.035], [0.12, 0.06, 0.085], 'gown', { group: 'bust', k: 0.03 });
  for (const sx of [-1, 1]) {
    b.box('spine', [sx * 0.045, 0.06, 0.088], [0.014, 0.08, 0.012], 0.006, 'gold', { group: 'filigree', rot: [8, 0, sx * 24] });
    b.box('chest', [sx * 0.075, 0.12, 0.07], [0.06, 0.04, 0.035], 0.02, 'gold', { group: 'shoulderG' + sx, rot: [0, 0, -sx * 20] });
  }
  b.cone('neck', [0, -0.05, 0], [0, 0.07, 0.01], 0.05, 0.04, 'skin', { group: 'neck' });
  b.torus('neck', [0, 0.0, 0.0], 0.05, 0.016, 'gold', { group: 'choker' });
  b.sphere('neck', [0, -0.015, 0.06], 0.018, 'gem', { group: 'chokerGem' });

  // ---------------- head
  b.sphere('head', [0, 0.12, 0.02], 0.168, 'skin', { group: 'face', k: 0.05 });
  b.ellip('head', [0, 0.04, 0.06], [0.1, 0.08, 0.1], 'skin', { group: 'face', k: 0.05 });
  for (const sx of [-1, 1]) {
    b.ellip('head', [sx * 0.065, 0.13, 0.155], [0.036, 0.034, 0.022], 'eye', { group: 'eyes', rot: [0, sx * 22, sx * 10] });
    b.ellip('head', [sx * 0.07, 0.158, 0.152], [0.046, 0.014, 0.022], 'lash', { group: 'lash', rot: [0, sx * 22, sx * 14] });
  }
  b.ellip('head', [0, 0.04, 0.152], [0.024, 0.01, 0.014], 'lips', { group: 'lips' });
  b.sphere('head', [0, 0.15, -0.025], 0.186, 'hair', { group: 'hair' });
  b.box('head', [0, 0.015, 0.2], [0.125, 0.18, 0.12], 0.02, 'hair', { group: 'hair', sub: true, rot: [-12, 0, 0] });
  for (const sx of [-1, 1]) {
    b.ellip('head', [sx * 0.075, 0.235, 0.115], [0.1, 0.045, 0.06], 'hair', { group: 'bang' + sx, rot: [-25, 0, sx * -30] });
    b.cone('head', [sx * 0.14, 0.12, 0.04], [sx * (0.16 + flare * 0.02), -0.08, 0.02 - hairF * 0.04], 0.05, 0.03, 'hair', { group: 'lock' + sx, k: 0.03 });
  }
  // diadem with a blood gem
  b.box('head', [0, 0.265, 0.12], [0.07, 0.016, 0.02], 0.01, 'gold', { group: 'diadem', rot: [-40, 0, 0] });
  b.sphere('head', [0, 0.27, 0.14], 0.024, 'gem', { group: 'diademGem' });
  // high ponytail
  b.torus('head', [0, 0.28, -0.13], 0.045, 0.02, 'gold', { group: 'tie', rot: [-50, 0, 0] });
  {
    let p: V3 = [0, 0.29, -0.15];
    let ang = 120 - hairF * 30; // pitch from straight up toward back
    const n = 8;
    for (let i = 0; i < n; i++) {
      const u = i / (n - 1);
      ang += 8 - hairF * 4 + Math.sin(ph - i * 0.8) * 4 * (0.5 + u);
      const a = (ang * Math.PI) / 180;
      const d: V3 = [Math.sin(ph * 0.5 - i * 0.7) * 0.15 * u, Math.cos(a), -Math.sin(a)];
      const q = vadd(p, vsc(vn(d), 0.085));
      b.cone('head', p, q, 0.075 - 0.05 * u, 0.075 - 0.05 * Math.min(1, u + 1 / n), 'hair', { group: 'tail', k: 0.04 });
      p = q;
    }
  }

  // ---------------- arms
  for (const sd of ['R', 'L'] as const) {
    b.sphere('arm' + sd, [0, 0, 0], 0.055, 'skin', { group: 'arm' + sd });
    b.cone('arm' + sd, [0, -0.02, 0], [0, -0.23, 0], 0.048, 0.04, 'skin', { group: 'arm' + sd, k: 0.03 });
    b.cone('elbow' + sd, [0, 0, 0], [0, -0.2, 0], 0.042, 0.036, 'black', { group: 'glove' + sd, k: 0.02 });
    b.torus('elbow' + sd, [0, -0.01, 0], 0.045, 0.018, 'gold', { group: 'cuff' + sd });
    b.sphere('hand' + sd, [0, -0.02, 0.01], 0.044, 'black', { group: 'hand' + sd });
    sickle(b, 'hand' + sd, 'blade' + sd);
  }

  // ---------------- legs
  for (const sd of ['R', 'L'] as const) {
    b.cone('thigh' + sd, [0, 0, 0], [0, -0.3, 0], 0.07, 0.05, 'black', { group: 'leg' + sd, k: 0.04 });
    b.cone('knee' + sd, [0, 0, 0], [0, -0.3, 0], 0.05, 0.038, 'black', { group: 'leg' + sd, k: 0.04 });
    b.ellip('foot' + sd, [0, 0.0, 0.05], [0.045, 0.042, 0.1], 'black', { group: 'shoe' + sd, k: 0.02 });
    b.torus('knee' + sd, [0, -0.25, 0], 0.045, 0.014, 'gold', { group: 'anklet' + sd });
  }

  // ---------------- waist ribbons (the big trailing sashes)
  for (const sx of [-1, 1]) {
    ribbon(b, 'hips', [sx * 0.06, 0.06, -0.12], 9, 0.105, 0.042, 0.055, 10 + flare * 42, 6 + flare * 10, sx * (12 + side * 70), sx * (8 + side * 20), 10 + flare * 8, ph + (sx > 0 ? 0 : 2), sx > 0 ? 'ribbon' : 'ribbonDk', 'sash' + sx);
  }
}

// ---------------------------------------------------------------- animation

type P = Pose & Record<string, V3 | undefined>;
const sol = (f: (t: number) => Pose) => (t: number) => solvePose(rig, f(t));
const FR: V3 = [-0.1, 0.04, -0.03];
const FL: V3 = [0.09, 0.04, 0.1];

const guard = (t: number): P => {
  const s = S(t), c = C(t);
  return {
    _root: [0.01 * s, -0.02 - 0.012 * (1 - c) * 0.5, 0],
    _rootRot: [0, 0, 0],
    ikFootR: FR, ikFootL: FL, frL: [0, 18, 0], frR: [0, -20, 0],
    hips: [0, -14, -3 + 2 * s],
    spine: [2, 8, 2 - 1.5 * s],
    chest: [-2 + 1.5 * s, 8, 0],
    head: [-4 - 2 * s, 4, 3],
    ikHandR: [-0.32, 0.8 + 0.01 * s, 0.04],
    ikHandL: [0.2, 1.06 + 0.012 * s, 0.24],
    wR: [40, -30, 0],
    wL: [-30, 30, 0],
  };
};
const G0 = guard(0);
/** keyframe built on the guard so every key carries the same IK channels */
const K = (x: P): P => ({ ...G0, hips: [0, 0, 0], spine: [0, 0, 0], chest: [0, 0, 0], head: [0, 0, 0], frL: [0, 0, 0], frR: [0, 0, 0], ...x });

const anims: HeroArt['anims'] = {
  idle: { frames: 8, loop: true, pose: sol(guard) },
  run: {
    frames: 8,
    loop: true,
    pose: sol((t) => {
      const s = S(t);
      return { ...runPose(t, { arms: 0.25, lean: 1.5, stride: 1.1 }), armR: [48 + 8 * s, 0, -26], armL: [48 - 8 * s, 0, 26], elbowR: [-24, 0, 0], elbowL: [-24, 0, 0], wR: [150, -20, 0], wL: [150, 20, 0], head: [-10, 6 * s, 0] };
    }),
  },
  // quick double crossing slash: arms flung wide, then both blades scissor across (impact frame 4)
  attack: {
    frames: 8,
    loop: false,
    pose: sol(track([
      { t: 0, p: G0 },
      { t: 0.3, p: K({ _root: [0, 0.03, -0.05], ikFootR: [-0.1, 0.04, -0.06], ikFootL: [0.1, 0.06, 0.06], spine: [-8, 0, 0], chest: [-8, 0, 0], head: [-6, 0, 0], ikHandR: [-0.44, 1.2, -0.1], ikHandL: [0.44, 1.2, -0.1], wR: [-50, -80, 0], wL: [-50, 80, 0] }), e: easeOut },
      { t: 0.43, p: K({ _root: [0, 0.04, -0.06], ikFootR: [-0.1, 0.04, -0.06], ikFootL: [0.1, 0.07, 0.06], spine: [-10, 0, 0], chest: [-10, 0, 0], head: [-8, 0, 0], ikHandR: [-0.46, 1.26, -0.14], ikHandL: [0.46, 1.26, -0.14], wR: [-60, -95, 0], wL: [-60, 95, 0] }) },
      { t: 0.571, p: K({ _root: [0, -0.08, 0.16], ikFootR: [-0.1, 0.04, -0.22], ikFootL: [0.1, 0.04, 0.3], frR: [0, -20, 0], spine: [18, 0, 0], chest: [8, 0, 0], head: [-14, 0, 0], ikHandR: [0.16, 0.95, 0.42], ikHandL: [-0.16, 1.0, 0.4], wR: [10, 70, 0], wL: [10, -70, 0] }), e: easeIn },
      { t: 0.714, p: K({ _root: [0, -0.1, 0.18], ikFootR: [-0.1, 0.04, -0.22], ikFootL: [0.1, 0.04, 0.3], frR: [0, -20, 0], spine: [22, 0, 0], chest: [10, 0, 0], head: [-16, 0, 0], ikHandR: [0.3, 0.84, 0.3], ikHandL: [-0.3, 0.88, 0.28], wR: [30, 100, 0], wL: [30, -100, 0] }) },
      { t: 1, p: G0 },
    ])),
  },
  // Crimson Waltz: a full pirouette, blades and ribbons flung outward (release at t=0.5)
  cast: {
    frames: 10,
    loop: false,
    pose: sol(track([
      { t: 0, p: G0 },
      { t: 0.14, p: K({ _root: [0, -0.06, 0], _rootRot: [0, -30, 0], ikFootR: [-0.1, 0.04, -0.02], ikFootL: [0.1, 0.04, 0.06], spine: [10, -10, 0], chest: [6, -10, 0], head: [-6, 10, 0], ikHandR: [0.06, 0.95, 0.26], ikHandL: [-0.06, 1.0, 0.24], wR: [-20, 80, 0], wL: [-20, -80, 0] }), e: easeOut },
      { t: 0.33, p: K({ _root: [0, 0.04, 0], _rootRot: [0, 80, 0], ikFootR: [-0.03, 0.08, 0.0], ikFootL: [0.02, 0.4, 0.06], kpL: [1, 0, 0.4], spine: [-4, 0, 0], chest: [-6, 0, 0], head: [-10, 0, 0], ikHandR: [-0.5, 1.12, 0.02], ikHandL: [0.5, 1.16, 0.0], wR: [-10, -90, 0], wL: [-10, 90, 0] }) },
      { t: 0.556, p: K({ _root: [0, 0.06, 0], _rootRot: [0, 215, 0], ikFootR: [-0.03, 0.08, 0.0], ikFootL: [0.02, 0.42, 0.06], kpL: [1, 0, 0.4], spine: [-6, 0, 0], chest: [-8, 0, 0], head: [-14, 0, 0], ikHandR: [-0.56, 1.16, -0.02], ikHandL: [0.56, 1.2, -0.04], wR: [-20, -100, 0], wL: [-20, 100, 0] }) },
      { t: 0.78, p: K({ _root: [0, 0.04, 0], _rootRot: [0, 330, 0], ikFootR: [-0.03, 0.08, 0.0], ikFootL: [0.02, 0.38, 0.06], kpL: [1, 0, 0.4], spine: [-4, 0, 0], chest: [-6, 0, 0], head: [-10, 0, 0], ikHandR: [-0.5, 1.1, 0.04], ikHandL: [0.5, 1.14, 0.02], wR: [-10, -90, 0], wL: [-10, 90, 0] }) },
      { t: 0.9, p: { ...G0, _rootRot: [0, 360, 0] } },
      { t: 1, p: { ...G0, _rootRot: [0, 360, 0] } },
    ])),
  },
  // Blood Moon Requiem: bow low, rise with arms sweeping up, blades crossed overhead (impact frame 7, t=0.6)
  special: {
    frames: 12,
    loop: false,
    pose: sol(track([
      { t: 0, p: G0 },
      { t: 0.2, p: K({ _root: [0, -0.1, 0], ikFootR: [-0.1, 0.04, -0.08], ikFootL: [0.09, 0.04, 0.1], spine: [16, 0, 0], chest: [10, 0, 0], head: [22, 0, 0], ikHandR: [0.1, 0.74, 0.26], ikHandL: [-0.1, 0.76, 0.26], wR: [90, 40, 0], wL: [90, -40, 0] }), e: easeOut },
      { t: 0.42, p: K({ _root: [0, 0.02, 0], ikFootR: [-0.1, 0.06, -0.08], ikFootL: [0.09, 0.06, 0.1], spine: [-6, 0, 0], chest: [-8, 0, 0], head: [-16, 0, 0], ikHandR: [-0.55, 1.3, 0.04], ikHandL: [0.55, 1.32, 0.04], wR: [-60, -80, 0], wL: [-60, 80, 0] }) },
      { t: 0.545, p: K({ _root: [0, 0.05, 0], ikFootR: [-0.08, 0.08, -0.06], ikFootL: [0.06, 0.2, 0.12], spine: [-10, 0, 0], chest: [-12, 0, 0], head: [-26, 0, 0], ikHandR: [-0.3, 1.58, 0.06], ikHandL: [0.3, 1.6, 0.06], wR: [-100, -60, 0], wL: [-100, 60, 0] }) },
      { t: 0.636, p: K({ _root: [0, 0.06, 0], ikFootR: [-0.07, 0.09, -0.05], ikFootL: [0.04, 0.26, 0.12], kpL: [0.6, 0, 1], spine: [-12, 0, 0], chest: [-14, 0, 0], head: [-30, 0, 0], ikHandR: [0.06, 1.64, 0.14], ikHandL: [-0.06, 1.62, 0.12], wR: [-115, 50, 0], wL: [-115, -50, 0] }), e: easeOut },
      { t: 1, p: K({ _root: [0, 0.05, 0], ikFootR: [-0.07, 0.09, -0.05], ikFootL: [0.04, 0.25, 0.12], kpL: [0.6, 0, 1], spine: [-11, 0, 0], chest: [-13, 0, 0], head: [-28, 0, 0], ikHandR: [0.06, 1.62, 0.14], ikHandL: [-0.06, 1.6, 0.12], wR: [-112, 50, 0], wL: [-112, -50, 0] }) },
    ])),
  },
  hit: { frames: 4, loop: false, pose: (t) => solvePose(rig, addPose(G0, hitPose(t))) },
  death: {
    frames: 10,
    loop: false,
    pose: (t) => {
      const p = deathPose(t) as P;
      p.wR = [60, -40, 0];
      p.wL = [60, 40, 0];
      return solvePose(rig, p);
    },
  },
  // a poised flourish: one blade raised behind her head, the other extended low, hip cocked
  victory: {
    frames: 8,
    loop: true,
    pose: sol((t) => {
      const s = S(t), c = C(t);
      return K({
        _root: [0.012 * s, -0.015 + 0.01 * c, 0],
        ikFootR: [-0.07, 0.04, -0.02], ikFootL: [0.0, 0.05, 0.14], frR: [0, -35, 0], frL: [8, -10, 0],
        hips: [0, 10, 6 + 2 * s], spine: [-4, -8, -4 - 1.5 * s], chest: [-6, -8, 0], head: [-8 + s, 14, -8],
        ikHandR: [-0.16, 1.6 + 0.012 * s, -0.04], ikHandL: [0.4, 0.98 + 0.01 * s, 0.24],
        wR: [-70, -50, 0], wL: [10, 70, 0],
      });
    }),
  },
};

export function fxFor(anim: string, t: number): Record<string, number> {
  if (anim === 'idle') return { flare: 0.1 };
  if (anim === 'run') return { flare: 0.8, hair: 0.5, wf: 2 };
  if (anim === 'attack') return { flare: t > 0.4 && t < 0.85 ? 0.7 : 0.25, hair: t > 0.45 ? 0.4 : 0 };
  if (anim === 'cast') { const k = Math.sin(Math.min(1, Math.max(0, (t - 0.1) / 0.8)) * Math.PI); return { flare: 0.2 + 0.8 * k, side: k, hair: 0.6 * k, wf: 2 }; }
  if (anim === 'special') return { flare: t > 0.4 ? 0.6 + 0.3 * Math.sin(t * 12) : 0.15, hair: t > 0.5 ? 0.3 : 0, wf: 1.5 };
  if (anim === 'victory') return { flare: 0.3, wf: 1 };
  if (anim === 'death') return { flare: 0.3 * (1 - t) };
  return { flare: 0.2 };
}

const lirael: HeroArt = {
  id: 'lirael',
  rig,
  materials,
  anims,
  build,
  cell: { w: 136, h: 140, ax: 68, ay: 88 },
  ppu: 30,
  portrait: { center: [0, 1.44, 0.03], ppu: 80 },
  fxFor,
  points: (b) => ({ tip: b.pt('handR', [0, 0.33, 0.13]), tipL: b.pt('handL', [0, 0.33, 0.13]) }),
};
export default lirael;
