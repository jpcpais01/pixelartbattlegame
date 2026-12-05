/**
 * Korrin Runehammer — Ironclad / Arcanist, earth runes. A stout dwarf in
 * stone-and-bronze plate with a huge braided red-orange beard ringed in gold,
 * a leather apron and an enormous two-handed warhammer whose carved stone
 * head is veined with molten-amber runes.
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
    const pole = mv(RR, [sd === 'R' ? -0.3 : 0.3, 0, 1]);
    const s = solveLimb(b, rig, 'thigh' + sd, 'knee' + sd, 'foot' + sd, ft, pole, -1);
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

const rig = humanoidRig({ hip: 0.46, torso: 0.85, shoulder: 0.29, arm: 0.85, leg: 0.65, neck: 0.04, hipW: 0.13 });

const materials: HeroArt['materials'] = {
  stone: { ramp: ramp('#6f6862', { shift: 12 }), metal: 0.15, sheen: 0.8, pattern: pat.mottle(11, 0.45) },
  hstone: { ramp: ramp('#5e5853', { shift: 12 }), metal: 0.1, pattern: pat.mottle(13, 0.55) },
  bronze: { ramp: ramp('#b0581a', { shift: 14, spread: 0.85 }), metal: 0.6, sheen: 0.7, pattern: pat.mottle(8, 0.2) },
  bronzeDk: { ramp: ramp('#7a3e20', { shift: 12 }), metal: 0.5, sheen: 0.8 },
  gold: { ramp: ramp('#f2c443', { shift: 16 }), metal: 1 },
  mail: { ramp: ramp('#5b5862', { shift: 10 }), metal: 0.6, pattern: pat.scales(26, 0.7) },
  leather: { ramp: ramp('#6a3e26', { shift: 10 }), sheen: 0.7, pattern: pat.mottle(10, 0.3) },
  leatherDk: { ramp: ramp('#4f3424', { shift: 10 }), sheen: 0.8 },
  fur: { ramp: ramp('#6a4a34', { shift: 10 }), sheen: 0.6, pattern: pat.grain(30, 0.8) },
  beard: { ramp: ramp('#cc4a1c', { shift: 14 }), sheen: 0.65, pattern: pat.grain(34, 0.9) },
  beardHi: { ramp: ramp('#e0682a', { shift: 14 }), sheen: 0.65, pattern: pat.grain(30, 0.6) },
  skin: { ramp: ramp('#eeb592', { shift: 10 }), sheen: 0.85 },
  eye: { ramp: [hex('#0e0912'), hex('#1a0f16'), hex('#22141c'), hex('#341f24'), hex('#4a2c2c')], flat: 1 },
  horn: { ramp: ramp('#d8c8a2', { shift: 10 }), sheen: 0.8, pattern: pat.bands(28, 0.6, 1) },
  haft: { ramp: ramp('#5e3c24', { shift: 10 }), sheen: 0.8, pattern: pat.grain(40, 0.6) },
  rune: { ramp: ramp('#ff9a2a', { shift: 10 }), emissive: 1, flat: 3 },
  runeHot: { ramp: ramp('#ffc85a', { shift: 8 }), emissive: 1, flat: 4 },
};

/** a small chunky glyph on a plane facing local +x (strokes span y/z) */
function glyph(b: Builder, j: string, c: V3, s: number, mat: string, g: string, ro: V3 = [0, 0, 0], var_ = 0) {
  const t = 0.018;
  b.box(j, c, [t, 0.09 * s, 0.022 * s], 0.008, mat, { group: g, rot: ro });
  if (var_ === 0) {
    b.box(j, vadd(c, mv(eul(ro), [0, 0.04 * s, 0.035 * s])), [t, 0.022 * s, 0.05 * s], 0.008, mat, { group: g, rot: vadd(ro, [-35, 0, 0]) });
    b.box(j, vadd(c, mv(eul(ro), [0, -0.035 * s, -0.035 * s])), [t, 0.022 * s, 0.05 * s], 0.008, mat, { group: g, rot: vadd(ro, [35, 0, 0]) });
  } else {
    b.box(j, vadd(c, mv(eul(ro), [0, 0.0, 0.0])), [t, 0.022 * s, 0.07 * s], 0.008, mat, { group: g, rot: ro });
    b.box(j, vadd(c, mv(eul(ro), [0, 0.06 * s, 0.04 * s])), [t, 0.022 * s, 0.04 * s], 0.008, mat, { group: g, rot: vadd(ro, [45, 0, 0]) });
  }
}

/** a dangling braid as a chain of beads swinging about its root */
function braid(b: Builder, j: string, root: V3, len: number, n: number, r0: number, r1: number, swing: V3, mat: string, g: string, rings: number[] = []) {
  const R = eul(swing);
  for (let i = 0; i <= n; i++) {
    const u = i / n;
    const off = mv(R, [((i % 2) - 0.5) * r0 * 0.35, -len * u, 0]);
    b.sphere(j, vadd(root, off), r0 + (r1 - r0) * u, mat, { group: g, k: 0.025 });
  }
  for (const u of rings) {
    const off = mv(R, [0, -len * u, 0]);
    b.torus(j, vadd(root, off), (r0 + (r1 - r0) * u) * 0.95, 0.024, 'gold', { group: g + 'ring', rot: swing });
  }
  b.sphere(j, vadd(root, mv(R, [0, -len - r1 * 0.9, 0])), r1 * 0.9, 'gold', { group: g + 'ring' });
}

function build(b: Builder, ctx: { anim: string; t: number; fx: Record<string, number> }) {
  const glow = ctx.fx.glow ?? 0;
  const flow = ctx.fx.beard ?? 0; // + = beard/braids fling forward, - = trail back
  const lift = ctx.fx.lift ?? 0; // braids flung upward (airborne)
  const cloth = ctx.fx.cloth ?? 0;
  const rn = glow > 0.5 ? 'runeHot' : 'rune';
  const sw = S(ctx.t);

  // ---------------- hips, belt, apron
  b.ellip('hips', [0, 0.02, 0], [0.23, 0.13, 0.18], 'mail', { group: 'body', k: 0.05 });
  b.torus('hips', [0, 0.08, 0], 0.215, 0.048, 'leather', { group: 'belt', scale: [1, 1, 0.86] });
  b.box('hips', [0, 0.08, 0.19], [0.08, 0.065, 0.03], 0.02, 'bronze', { group: 'buckle' });
  b.box('hips', [0, 0.08, 0.215], [0.04, 0.035, 0.012], 0.01, 'stone', { group: 'buckleS' });
  b.box('hips', [0, 0.08, 0.228], [0.012, 0.024, 0.006], 0.004, rn, { group: 'buckleR' });
  b.box('hips', [0, -0.13, 0.165], [0.12, 0.13, 0.025], 0.02, 'leather', { group: 'apron', rot: [6 - cloth * 14, 0, 0] });
  b.box('hips', [0, -0.12, -0.16], [0.15, 0.12, 0.025], 0.02, 'leather', { group: 'apronB', rot: [-6 + cloth * 14, 0, 0] });
  for (const sx of [-1, 1]) {
    b.box('hips', [sx * 0.2, -0.04, 0.01], [0.055, 0.1, 0.12], 0.035, 'stone', { group: 'tasset' + sx, rot: [0, 0, sx * 14] });
    b.box('hips', [sx * 0.215, -0.13, 0.01], [0.05, 0.022, 0.115], 0.015, 'bronze', { group: 'tassetB' + sx, rot: [0, 0, sx * 14] });
  }

  // ---------------- torso
  b.ellip('spine', [0, 0.06, 0], [0.25, 0.16, 0.2], 'mail', { group: 'body', k: 0.05 });
  b.ellip('chest', [0, 0.05, 0.01], [0.3, 0.22, 0.24], 'stone', { group: 'chest', k: 0.03 });
  b.torus('chest', [0, -0.11, 0.0], 0.27, 0.032, 'bronze', { group: 'chestBand', scale: [1, 1, 0.84] });
  b.torus('chest', [0, 0.17, 0], 0.19, 0.08, 'fur', { group: 'fur', scale: [1.15, 1, 1] });
  // back plate runes
  b.torus('chest', [0, 0.02, -0.235], 0.085, 0.02, rn, { group: 'backRune', rot: [90, 0, 0] });
  b.box('chest', [0, 0.02, -0.245], [0.018, 0.075, 0.014], 0.008, rn, { group: 'backRune' });
  b.box('chest', [0, 0.02, -0.245], [0.05, 0.018, 0.014], 0.008, rn, { group: 'backRune', rot: [0, 0, 45] });
  // side runes (visible past the beard)
  for (const sx of [-1, 1]) glyph(b, 'chest', [sx * 0.24, 0.02, 0.13], 0.8, rn, 'chestRune', [0, sx > 0 ? 35 : 145, 0], 1);

  // ---------------- head
  b.sphere('head', [0, 0.12, 0.04], 0.195, 'skin', { group: 'face' });
  b.ellip('head', [0, 0.08, 0.235], [0.058, 0.062, 0.052], 'skin', { group: 'nose' });
  for (const sx of [-1, 1]) {
    b.sphere('head', [sx * 0.07, 0.155, 0.215], 0.03, 'eye', { group: 'eyes' });
    b.ellip('head', [sx * 0.08, 0.2, 0.21], [0.08, 0.03, 0.045], 'beardHi', { group: 'brow' + sx, rot: [0, 0, sx * 16] });
    b.sphere('head', [sx * 0.195, 0.12, 0.01], 0.045, 'skin', { group: 'ear' + sx });
  }
  // helm: a skullcap tilted back off the brow, with a jutting rim
  b.sphere('head', [0, 0.15, -0.04], 0.215, 'bronze', { group: 'helm' });
  b.box('head', [0, 0.037, 0.076], [0.4, 0.18, 0.4], 0, 'bronze', { group: 'helm', sub: true, rot: [-25, 0, 0] });
  b.torus('head', [0, 0.175, -0.052], 0.212, 0.03, 'bronzeDk', { group: 'helmRim', rot: [-25, 0, 0] });
  b.box('head', [0, 0.345, -0.06], [0.034, 0.04, 0.15], 0.03, 'stone', { group: 'crest', rot: [-10, 0, 0] });
  b.box('head', [0, 0.27, 0.11], [0.028, 0.028, 0.014], 0.01, rn, { group: 'helmRune', rot: [-55, 0, 45] });
  for (const sx of [-1, 1]) {
    b.cone('head', [sx * 0.18, 0.24, -0.06], [sx * 0.3, 0.32, -0.09], 0.055, 0.04, 'horn', { group: 'horn' + sx, k: 0.03 });
    b.cone('head', [sx * 0.3, 0.32, -0.09], [sx * 0.32, 0.45, -0.12], 0.04, 0.024, 'horn', { group: 'horn' + sx, k: 0.03 });
  }
  // beard mass
  const bf = flow * 10;
  b.ellip('head', [0, -0.03, 0.12], [0.21, 0.11, 0.13], 'beard', { group: 'beard', k: 0.05 });
  b.ellip('head', [0, -0.15, 0.17], [0.19, 0.16, 0.11], 'beard', { group: 'beard', k: 0.07, rot: [bf * 0.5, 0, 0] });
  b.ellip('head', [0, -0.3, 0.2 + flow * 0.03], [0.14, 0.12, 0.08], 'beard', { group: 'beard', k: 0.07, rot: [bf, 0, 0] });
  for (const sx of [-1, 1]) b.sphere('head', [sx * 0.15, 0.0, 0.08], 0.07, 'beard', { group: 'beard', k: 0.05 });
  // mustache
  for (const sx of [-1, 1]) b.ellip('head', [sx * 0.07, 0.045, 0.215], [0.085, 0.036, 0.045], 'beardHi', { group: 'stache', rot: [0, sx * -20, -sx * 24], k: 0.02 });
  // two braids with gold rings
  for (const sx of [-1, 1]) {
    const sw2: V3 = [-flow * 28 - lift * 60 + sw * 4, 0, sx * (4 + lift * 15)];
    braid(b, 'head', [sx * 0.075, -0.36, 0.2 + flow * 0.03], 0.2, 4, 0.05, 0.036, sw2, sx < 0 ? 'beardHi' : 'beard', 'braid' + sx, [0.35, 0.8]);
  }
  // hair braid down the back
  braid(b, 'head', [0, 0.04, -0.2], 0.3, 5, 0.055, 0.04, [12 + flow * 20 - lift * 50 + sw * 3, 0, 0], 'beard', 'hairBraid', [0.45]);

  // ---------------- arms
  for (const sd of ['R', 'L'] as const) {
    const sx = sd === 'R' ? -1 : 1;
    b.ellip('shoulder' + sd, [sx * 0.05, 0.05, 0], [0.17, 0.13, 0.17], 'stone', { group: 'paul' + sd, rot: [0, 0, sx * 20] });
    b.torus('shoulder' + sd, [sx * 0.065, 0.0, 0], 0.15, 0.03, 'bronze', { group: 'paulRim' + sd, rot: [0, 0, sx * 20] });
    glyph(b, 'shoulder' + sd, [sx * 0.17, 0.09, 0.0], 0.7, rn, 'paulRune' + sd, [0, sx > 0 ? 0 : 180, sx * 40], 0);
    b.cone('arm' + sd, [0, -0.02, 0], [0, -0.19, 0], 0.085, 0.078, 'mail', { group: 'arm' + sd, k: 0.03 });
    b.cone('elbow' + sd, [0, 0, 0], [0, -0.15, 0], 0.085, 0.098, 'bronze', { group: 'gaunt' + sd, k: 0.02 });
    b.torus('elbow' + sd, [0, -0.14, 0], 0.09, 0.022, 'stone', { group: 'gauntR' + sd });
    b.sphere('hand' + sd, [0, -0.02, 0.01], 0.078, 'leather', { group: 'hand' + sd });
  }

  // ---------------- legs
  for (const sd of ['R', 'L'] as const) {
    b.cone('thigh' + sd, [0, 0, 0], [0, -0.19, 0], 0.105, 0.095, 'leatherDk', { group: 'leg' + sd, k: 0.04 });
    b.sphere('knee' + sd, [0, 0.0, 0.035], 0.075, 'stone', { group: 'kneecap' + sd });
    b.cone('knee' + sd, [0, -0.02, 0], [0, -0.16, 0], 0.09, 0.1, 'bronze', { group: 'greave' + sd, k: 0.03 });
    b.ellip('foot' + sd, [0, 0.0, 0.06], [0.105, 0.065, 0.15], 'leather', { group: 'boot' + sd, k: 0.03 });
    b.box('foot' + sd, [0, 0.03, 0.12], [0.08, 0.035, 0.07], 0.03, 'bronze', { group: 'toecap' + sd });
  }

  // ---------------- the hammer (haft along handR +z, head long axis along hand y)
  b.cone('handR', [0, 0, -0.27], [0, 0, 0.6], 0.042, 0.04, 'haft', { group: 'haft' });
  b.cyl('handR', [0, 0, 0.3], 0.052, 0.02, 0.01, 'bronze', { group: 'band', rot: [90, 0, 0] });
  b.cyl('handR', [0, 0, -0.2], 0.05, 0.018, 0.01, 'bronze', { group: 'band', rot: [90, 0, 0] });
  b.sphere('handR', [0, 0, -0.3], 0.058, 'bronze', { group: 'pommel' });
  b.box('handR', [0, 0, 0.53], [0.075, 0.075, 0.05], 0.02, 'bronze', { group: 'collar' });
  const hz = 0.74;
  b.box('handR', [0, 0, hz], [0.165, 0.23, 0.165], 0.04, 'hstone', { group: 'hhead' });
  for (const sy of [-1, 1]) {
    b.cyl('handR', [0, sy * 0.23, hz], 0.175, 0.032, 0.015, 'bronze', { group: 'hcap' });
    b.cyl('handR', [0, sy * 0.27, hz], 0.11, 0.014, 0.01, 'stone', { group: 'hcapS' });
  }
  for (const sx of [-1, 1]) {
    glyph(b, 'handR', [sx * 0.167, 0.0, hz], 1.3, rn, 'hRune', [0, sx > 0 ? 0 : 180, 0], 0);
    b.box('handR', [0, 0.0, hz + sx * 0.167], [0.1, 0.02, 0.018], 0.008, rn, { group: 'hRune', rot: [0, 90, 0] });
    b.box('handR', [0, 0.0, hz + sx * 0.167], [0.018, 0.14, 0.018], 0.008, rn, { group: 'hRune' });
  }
  if (glow > 0.5) {
    // molten seams cracking open across the stone
    for (const sx of [-1, 1]) {
      b.box('handR', [sx * 0.168, 0.14, hz], [0.016, 0.022, 0.13], 0.008, 'runeHot', { group: 'hSeam' });
      b.box('handR', [sx * 0.168, -0.14, hz], [0.016, 0.022, 0.13], 0.008, 'runeHot', { group: 'hSeam' });
    }
  }
}

// ---------------------------------------------------------------- animation

type P = Pose & Record<string, V3 | undefined>;
const FR: V3 = [-0.17, 0.03, 0.06];
const FL: V3 = [0.17, 0.03, -0.05];
const sol = (f: (t: number) => Pose) => (t: number) => solvePose(rig, f(t));
const G: V3 = [-0.15, 0, 0];
/** keyframe: root offset, right-hand target (root space), hammer direction, body extras */
const K = (root: V3, hand: V3, w: V3, x: P = {}): P => ({ _root: root, ikFootR: FR, ikFootL: FL, hips: [0, 0, 0], spine: [0, 0, 0], chest: [0, 0, 0], head: [0, 0, 0], ikHandR: hand, wR: w, gripL: G, ...x });

/** the leaning-on-the-hammer stance */
const stance = (t: number): P => {
  const s = S(t), c = C(t);
  const br = (1 - c) * 0.5;
  return K([0, -0.04 - 0.014 * br, 0], [-0.2, 0.64 + 0.008 * s, 0.22], [35 + 1.5 * s, -28, 0], {
    hips: [0, -12, 0],
    spine: [8 + 2 * s, 4, 0],
    chest: [2 + 2 * s, 6, 0],
    head: [-10 - 2.5 * s, 6, 2 * S(t + 0.2)],
  });
};

/** hammer slung over the right shoulder */
const SHOULDER_W: V3 = [-22, 186, 0];
const SHOULDER_H: V3 = [-0.22, 0.9, 0.2];

const anims: HeroArt['anims'] = {
  idle: { frames: 8, loop: true, pose: sol(stance) },
  run: {
    frames: 8,
    loop: true,
    pose: sol((t) => {
      const base = runPose(t, { arms: 0.9, lean: 1.6, stride: 0.85, bounce: 1.3 }) as P;
      const s = S(t);
      return {
        ...base,
        ikHandR: [SHOULDER_H[0], SHOULDER_H[1] + 0.015 * Math.abs(s), SHOULDER_H[2]],
        wR: [SHOULDER_W[0] + 5 * Math.abs(s), SHOULDER_W[1], 0],
        armL: [-48 * s, 0, 18],
        elbowL: [-75 - 10 * Math.max(0, -s), 0, 0],
        head: [-16, 6 * s, 0],
      };
    }),
  },
  // overhead two-handed smash, impact at frame 4 (t=0.571)
  attack: {
    frames: 8,
    loop: false,
    pose: sol(track([
      { t: 0, p: stance(0) },
      { t: 0.22, p: K([0, -0.01, -0.02], [-0.12, 1.08, 0.22], [-95, -6, 0], { spine: [-4, 0, 0], chest: [-6, 0, 0], head: [-14, 0, 0] }), e: easeOut },
      { t: 0.43, p: K([0, 0.03, -0.06], [-0.08, 1.2, -0.04], [-168, -4, 0], { ikFootR: [-0.17, 0.06, 0.06], spine: [-16, 0, 0], chest: [-14, 0, 0], head: [-10, 0, 0] }) },
      { t: 0.571, p: K([0, -0.11, 0.08], [-0.08, 0.63, 0.36], [26, -4, 0], { spine: [30, 0, 0], chest: [14, 0, 0], head: [-26, 0, 0] }), e: easeIn },
      { t: 0.714, p: K([0, -0.14, 0.09], [-0.08, 0.56, 0.36], [22, -4, 0], { spine: [34, 0, 0], chest: [16, 0, 0], head: [-30, 0, 0] }) },
      { t: 1, p: stance(0) },
    ])),
  },
  // Rune Quake: hoist the hammer straight up, slam it down dead-centre, runes flare
  cast: {
    frames: 10,
    loop: false,
    pose: sol(track([
      { t: 0, p: stance(0) },
      { t: 0.2, p: K([0, -0.09, 0], [-0.24, 0.6, 0.1], [-40, -40, 0], { ikFootR: [-0.21, 0.03, 0.05], ikFootL: [0.21, 0.03, -0.04], hips: [0, -14, 0], spine: [18, -10, 0], chest: [6, -8, 0], head: [-14, 10, 0] }), e: easeOut },
      { t: 0.42, p: K([0, 0.05, 0], [-0.03, 1.24, 0.06], [-96, 0, 0], { ikFootR: [-0.21, 0.07, 0.05], ikFootL: [0.21, 0.07, -0.04], spine: [-14, 0, 0], chest: [-12, 0, 0], head: [-24, 0, 0] }) },
      { t: 0.556, p: K([0, -0.16, 0.04], [-0.02, 0.68, 0.4], [32, 0, 0], { ikFootR: [-0.25, 0.03, 0.05], ikFootL: [0.25, 0.03, -0.04], spine: [32, 0, 0], chest: [14, 0, 0], head: [-30, 0, 0] }), e: easeIn },
      { t: 0.78, p: K([0, -0.18, 0.04], [-0.02, 0.64, 0.4], [30, 0, 0], { ikFootR: [-0.25, 0.03, 0.05], ikFootL: [0.25, 0.03, -0.04], spine: [30, 0, 0], chest: [12, 0, 0], head: [-34, 0, 0] }) },
      { t: 1, p: stance(0) },
    ])),
  },
  // Mountain's Wrath: crouch, leap, crash down hammer-first (impact t=0.6 -> frame 7)
  special: {
    frames: 12,
    loop: false,
    pose: sol(track([
      { t: 0, p: stance(0) },
      { t: 0.18, p: K([0, -0.2, -0.04], [-0.22, 0.56, -0.08], [165, -20, 0], { spine: [32, 0, 0], chest: [10, 0, 0], head: [-30, 0, 0] }), e: easeOut },
      { t: 0.3, p: K([0, 0.55, 0.06], [-0.1, 1.02, 0.28], [-62, 0, 0], { ikFootR: [-0.12, 0.26, -0.06], ikFootL: [0.12, 0.3, -0.14], spine: [-10, 0, 0], chest: [-6, 0, 0], head: [-20, 0, 0] }), e: easeOut },
      { t: 0.455, p: K([0, 1.12, 0.12], [-0.05, 1.2, -0.06], [-172, 0, 0], { ikFootR: [-0.14, 1.36, 0.04], ikFootL: [0.14, 1.3, -0.06], spine: [-20, 0, 0], chest: [-16, 0, 0], head: [-12, 0, 0] }), e: easeOut },
      { t: 0.545, p: K([0, 0.62, 0.2], [-0.04, 1.18, 0.2], [-55, 0, 0], { ikFootR: [-0.17, 0.42, 0.16], ikFootL: [0.17, 0.4, 0.04], spine: [12, 0, 0], chest: [6, 0, 0], head: [-20, 0, 0] }), e: easeIn },
      { t: 0.636, p: K([0, -0.17, 0.24], [-0.02, 0.66, 0.4], [32, 0, 0], { ikFootR: [-0.23, 0.03, 0.3], ikFootL: [0.23, 0.03, 0.12], spine: [36, 0, 0], chest: [16, 0, 0], head: [-30, 0, 0] }), e: easeIn },
      { t: 0.75, p: K([0, -0.2, 0.24], [-0.02, 0.6, 0.4], [28, 0, 0], { ikFootR: [-0.23, 0.03, 0.3], ikFootL: [0.23, 0.03, 0.12], spine: [40, 0, 0], chest: [18, 0, 0], head: [-34, 0, 0] }) },
      { t: 0.88, p: K([0, -0.1, 0.16], [-0.12, 0.62, 0.32], [32, -14, 0], { ikFootR: [-0.2, 0.03, 0.18], ikFootL: [0.2, 0.03, 0.02], hips: [0, -6, 0], spine: [20, 0, 0], chest: [8, 0, 0], head: [-16, 0, 0] }) },
      { t: 1, p: stance(0) },
    ])),
  },
  hit: { frames: 4, loop: false, pose: (t) => solvePose(rig, addPose(stance(0), hitPose(t), { armL: [0, 0, 0] })) },
  death: {
    frames: 10,
    loop: false,
    pose: (t) => {
      const p = deathPose(t) as P;
      const a = Math.min(1, t / 0.4), b2 = Math.max(0, (t - 0.4) / 0.6);
      const ea = 1 - (1 - a) * (1 - a), eb = b2 * b2 * (3 - 2 * b2);
      p.armR = [-40 + 30 * ea + 10 * eb, 0, -20 - 40 * eb];
      p.elbowR = [-40 + 20 * eb, 0, 0];
      p.wR = [35 + 35 * ea - 75 * eb, -28 - 20 * ea - 20 * eb, 0];
      p.wWorld = [1, 0, 0];
      p.head = [(p.head as V3)[0] - 10, (p.head as V3)[1], (p.head as V3)[2]];
      return solvePose(rig, p);
    },
  },
  // hammer on the shoulder, fist on hip, beard thrust proudly out, a hearty laugh
  victory: {
    frames: 8,
    loop: true,
    pose: sol((t) => {
      const s = S(t), s2 = Math.abs(S(t * 2));
      return {
        _root: [0, 0.018 * s2, 0],
        ikFootR: [-0.17, 0.03, 0.03], ikFootL: [0.17, 0.03, -0.02],
        spine: [-10, 0, 0],
        chest: [-8 - 3 * s2, 0, 0],
        head: [-22 - 6 * s2, 6 * s, 0],
        ikHandR: [SHOULDER_H[0], SHOULDER_H[1] + 0.02 * s2, SHOULDER_H[2]],
        wR: [SHOULDER_W[0] - 4 * s2, SHOULDER_W[1], 0],
        armL: [16, 0, 42],
        elbowL: [-95, 0, 0],
        handL: [0, 0, 20],
      };
    }),
  },
};

export function fxFor(anim: string, t: number): Record<string, number> {
  if (anim === 'idle') return { glow: 0 };
  if (anim === 'run') return { beard: -0.6 + 0.2 * S(t * 2), cloth: 0.6 };
  if (anim === 'attack') return { glow: t > 0.5 && t < 0.85 ? 1 : 0, beard: t < 0.45 ? -0.4 : t < 0.75 ? 0.7 : 0 };
  if (anim === 'cast') return { glow: t > 0.3 ? 1 : 0.3, beard: t < 0.45 ? -0.3 : t < 0.8 ? 0.6 : 0 };
  if (anim === 'special') return { glow: t > 0.15 ? 1 : 0, lift: t > 0.48 && t < 0.62 ? 1 : 0, beard: t < 0.45 ? -0.8 : t < 0.8 ? 0.8 : 0, cloth: t > 0.25 && t < 0.62 ? 1 : 0 };
  if (anim === 'victory') return { glow: 1, beard: 0.1 };
  return {};
}

const korrin: HeroArt = {
  id: 'korrin',
  rig,
  materials,
  anims,
  build,
  cell: { w: 112, h: 128, ax: 56, ay: 84 },
  ppu: 30,
  portrait: { center: [0, 1.0, 0.05], ppu: 80 },
  fxFor,
  points: (b) => ({ tip: b.pt('handR', [0, 0, 0.74]) }),
};
export default korrin;
