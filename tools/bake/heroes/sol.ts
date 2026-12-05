/**
 * Sol Pyrewright — Arcanist / Hunter, fire. A flamboyant pyromancer
 * gunslinger-mage: hair of living flame, a charcoal-red long coat with
 * ember-gold trim and flared tails, brass bracers, and an ornate brass
 * flame-lance (staff-rifle) crowned with a glowing ember crystal.
 */
import { ramp, hex } from '../color';
import { type HeroArt, type BuildCtx, humanoidRig, idlePose, runPose, hitPose, deathPose, addPose, track, pat, S, C } from '../kit';
import { Builder, type Pose } from '../sdf';
import type { V3 } from '../mat';
import { easeOut, easeIn, clamp, smooth } from '../mat';

const rig = humanoidRig({ hip: 0.7, shoulder: 0.22, neck: 0.11 });

const materials: HeroArt['materials'] = {
  coat: { ramp: [hex('#1c0a14'), hex('#38121f'), hex('#561a26'), hex('#78262c'), hex('#9a3e34')], sheen: 0.85, pattern: pat.mottle(10, 0.25) },
  coatIn: { ramp: ramp('#c8461e', { shift: 12 }), sheen: 0.8 },
  vest: { ramp: ramp('#2c2230', { shift: 10 }), sheen: 0.7, pattern: pat.bands(14, 0.5, 1) },
  trim: { ramp: ramp('#f0b040', { shift: 18 }), metal: 0.9 },
  brass: { ramp: [hex('#3a1c16'), hex('#6e3a1e'), hex('#a0642a'), hex('#c48a38'), hex('#ecc46c')], metal: 0.5, pattern: pat.mottle(12, 0.25) },
  brassDark: { ramp: ramp('#8a5626', { shift: 16 }), metal: 0.6 },
  wood: { ramp: ramp('#5a2a22', { shift: 12 }), sheen: 0.8, pattern: pat.grain(20, 0.6) },
  leather: { ramp: ramp('#4a2a22', { shift: 12 }), sheen: 0.8 },
  pants: { ramp: ramp('#352834', { shift: 10 }), sheen: 0.8 },
  skin: { ramp: ramp('#eeb08a', { shift: 12 }), sheen: 0.75 },
  eye: { ramp: [hex('#1a0b0e'), hex('#22101a'), hex('#2a1420'), hex('#3a1c26'), hex('#4a2430')], flat: 1 },
  eyeGlow: { ramp: ramp('#ffd36a', { shift: 6 }), emissive: 1, flat: 4 },
  flame: { ramp: [hex('#b0201e'), hex('#e8401c'), hex('#ff7a1e'), hex('#ffb030'), hex('#ffe88a')], emissive: 1, sheen: 0.9, pattern: pat.mottle(9, 0.35) },
  flameR: { ramp: ramp('#f2461e', { shift: 10 }), emissive: 1, flat: 2 },
  flameO: { ramp: ramp('#ff8a24', { shift: 10 }), emissive: 1, flat: 3 },
  flameY: { ramp: ramp('#ffd85a', { shift: 6 }), emissive: 1, flat: 4 },
  crystal: { ramp: [hex('#c02a10'), hex('#ff4a14'), hex('#ff7a1a'), hex('#ffb040'), hex('#ffe890')], emissive: 1, sheen: 0.8 },
  ash: { ramp: [hex('#1a1214'), hex('#2a1e20'), hex('#3c2c2a'), hex('#544038'), hex('#6e5444')], sheen: 0.8, pattern: pat.sparkle(30, 0.9, 3) },
  ember: { ramp: ramp('#ff7a26', { shift: 10 }), emissive: 1, flat: 3 },
  emberCore: { ramp: ramp('#fff0b0', { shift: 4 }), emissive: 1, flat: 4 },
};

// deterministic pseudo-random
const rnd = (i: number) => {
  const x = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};

// flame tongues of the hair: base on scalp (head space), direction, length, material
const HAIR: { o: V3; d: V3; len: number; r: number; m: string }[] = [
  { o: [0, 0.29, -0.06], d: [0, 0.8, -0.6], len: 0.44, r: 0.11, m: 'flame' },
  { o: [-0.1, 0.27, -0.03], d: [-0.4, 0.82, -0.42], len: 0.36, r: 0.09, m: 'flame' },
  { o: [0.1, 0.27, -0.03], d: [0.4, 0.82, -0.42], len: 0.36, r: 0.09, m: 'flame' },
  { o: [-0.16, 0.18, -0.1], d: [-0.7, 0.45, -0.55], len: 0.3, r: 0.08, m: 'flame' },
  { o: [0.16, 0.18, -0.1], d: [0.7, 0.45, -0.55], len: 0.3, r: 0.08, m: 'flame' },
  { o: [0, 0.16, -0.17], d: [0, 0.3, -0.95], len: 0.36, r: 0.1, m: 'flame' },
  { o: [-0.06, 0.3, 0.04], d: [-0.2, 0.95, -0.2], len: 0.3, r: 0.075, m: 'flame' },
  { o: [0.07, 0.3, 0.03], d: [0.25, 0.92, -0.3], len: 0.32, r: 0.075, m: 'flame' },
];

function build(b: Builder, ctx: BuildCtx) {
  const t = ctx.t;
  const cloth = ctx.fx.cloth ?? 0.15;
  const flare = ctx.fx.flare ?? 0; // hair + lance eruption
  const flash = ctx.fx.flash ?? 0; // muzzle flash
  const dim = ctx.fx.dim ?? 0; // death: fire dies down
  const flick = (k: number, ph: number) => S(t * k + ph);
  const fk = ctx.anim === 'idle' || ctx.anim === 'run' || ctx.anim === 'victory' ? 2 : 3;

  // ---------------- legs
  for (const sd of ['R', 'L'] as const) {
    const sx = sd === 'R' ? -1 : 1;
    b.cone('thigh' + sd, [0, 0, 0], [0, -0.3, 0], 0.08, 0.065, 'pants', { group: 'leg' + sd, k: 0.03 });
    b.cone('knee' + sd, [0, -0.02, 0], [0, -0.28, 0], 0.075, 0.07, 'leather', { group: 'boot' + sd, k: 0.03 });
    b.ellip('knee' + sd, [0, 0.0, 0.02], [0.085, 0.06, 0.09], 'leather', { group: 'boot' + sd, k: 0.03 });
    b.torus('knee' + sd, [0, -0.05, 0], 0.072, 0.02, 'trim', { group: 'bootTrim' + sd });
    b.ellip('foot' + sd, [0, -0.02, 0.06], [0.075, 0.055, 0.13], 'leather', { group: 'boot' + sd, k: 0.03 });
    void sx;
  }

  // ---------------- coat body
  b.ellip('hips', [0, 0.02, 0], [0.16, 0.12, 0.12], 'coat', { group: 'body', k: 0.04 });
  b.ellip('spine', [0, 0.06, 0], [0.16, 0.14, 0.12], 'coat', { group: 'body', k: 0.05 });
  b.ellip('chest', [0, 0.06, 0], [0.21, 0.19, 0.15], 'coat', { group: 'body', k: 0.04 });
  // vest + shirt front (V opening)
  b.box('chest', [0, -0.02, 0.12], [0.07, 0.16, 0.04], 0.03, 'vest', { group: 'vest', rot: [-6, 0, 0] });
  b.box('spine', [0, 0.02, 0.1], [0.07, 0.13, 0.04], 0.03, 'vest', { group: 'vest' });
  // gold lapel trims
  for (const sx of [-1, 1]) {
    b.box('chest', [sx * 0.085, 0.0, 0.135], [0.022, 0.17, 0.025], 0.012, 'trim', { group: 'lapel', rot: [-6, 0, sx * 12] });
  }
  b.sphere('chest', [0, 0.1, 0.16], 0.03, 'ember', { group: 'brooch' });
  // belt
  b.torus('hips', [0, 0.07, 0], 0.155, 0.03, 'leather', { group: 'belt', scale: [1, 1, 0.82] });
  b.box('hips', [0, 0.07, 0.13], [0.04, 0.035, 0.02], 0.01, 'trim', { group: 'buckle' });
  // flared collar behind the head
  b.ellip('chest', [0, 0.26, -0.08], [0.2, 0.12, 0.05], 'coat', { group: 'collar', rot: [-28, 0, 0], k: 0.03 });
  b.ellip('chest', [0, 0.27, -0.065], [0.19, 0.11, 0.04], 'coatIn', { group: 'collarIn', rot: [-28, 0, 0] });
  b.torus('chest', [0, 0.27, -0.09], 0.19, 0.018, 'trim', { group: 'collarTrim', rot: [62, 0, 0], scale: [1, 1, 0.6] });

  // coat skirt (open at the front) + gold hem
  const sk = { group: 'skirt', k: 0.04 };
  b.cone('hips', [0, 0.02, -0.01], [0, -0.3, -0.05], 0.16, 0.21, 'coat', { ...sk, scale: [1, 1, 0.85] });
  b.box('hips', [0, -0.24, 0.2], [0.05, 0.22, 0.12], 0.02, 'coat', { group: 'skirt', sub: true, rot: [0, 0, 0] });
  b.torus('hips', [0, -0.3, -0.05], 0.205, 0.024, 'trim', { group: 'hem', scale: [1, 1, 0.85] });
  b.box('hips', [0, -0.27, 0.2], [0.06, 0.1, 0.1], 0.02, 'trim', { group: 'hem', sub: true });
  // coat tails: two long swallowtails at the back, flaring with motion
  for (const sx of [-1, 1]) {
    const th = 10 + cloth * 55 + S(t + (sx > 0 ? 0.1 : 0)) * 4 + (sx > 0 ? 3 : 0);
    const L = 0.62;
    const a: V3 = [sx * 0.08, -0.12, -0.12];
    const r = (th * Math.PI) / 180;
    const c: V3 = [a[0] + sx * 0.03, a[1] - (L / 2) * Math.cos(r), a[2] - (L / 2) * Math.sin(r)];
    b.ellip('hips', c, [0.095, L / 2, 0.028], 'coat', { group: 'tail' + sx, rot: [th, 0, sx * -6] });
    const e: V3 = [a[0] + sx * 0.05, a[1] - L * Math.cos(r) * 0.97, a[2] - L * Math.sin(r) * 0.97];
    b.ellip('hips', [e[0], e[1] + 0.03 * Math.cos(r), e[2] + 0.03 * Math.sin(r)], [0.09, 0.035, 0.03], 'trim', { group: 'tailTrim' + sx, rot: [th, 0, sx * -6] });
    // flame-orange lining peeking on the inside
    b.ellip('hips', [c[0], c[1] + 0.01, c[2] + 0.02 * Math.cos(r)], [0.075, L / 2 - 0.04, 0.02], 'coatIn', { group: 'tailIn' + sx, rot: [th, 0, sx * -6] });
  }

  // ---------------- arms
  for (const sd of ['R', 'L'] as const) {
    const sx = sd === 'R' ? -1 : 1;
    // pauldron-ish puffed shoulder with gold epaulette
    b.ellip('shoulder' + sd, [sx * 0.03, 0.03, 0], [0.11, 0.09, 0.1], 'coat', { group: 'sh' + sd, k: 0.03 });
    b.ellip('shoulder' + sd, [sx * 0.05, 0.08, 0], [0.09, 0.035, 0.08], 'trim', { group: 'ep' + sd });
    b.cone('arm' + sd, [0, -0.02, 0], [0, -0.24, 0], 0.065, 0.055, 'coat', { group: 'arm' + sd, k: 0.03 });
    // brass bracer
    b.cone('elbow' + sd, [0, -0.02, 0], [0, -0.17, 0], 0.062, 0.06, 'brass', { group: 'bracer' + sd, k: 0.02 });
    b.torus('elbow' + sd, [0, -0.04, 0], 0.062, 0.018, 'trim', { group: 'bracerRim' + sd });
    b.sphere('elbow' + sd, [0, -0.11, 0.058], 0.025, 'ember', { group: 'bracerGem' + sd });
    b.sphere('hand' + sd, [0, -0.02, 0.01], 0.058, 'leather', { group: 'hand' + sd });
  }

  // ---------------- head
  b.cone('neck', [0, -0.04, 0], [0, 0.06, 0], 0.06, 0.055, 'skin', { group: 'neck' });
  b.sphere('head', [0, 0.12, 0.01], 0.2, 'skin', { group: 'head', k: 0.03 });
  b.ellip('head', [0, 0.03, 0.05], [0.14, 0.1, 0.13], 'skin', { group: 'head', k: 0.05 });
  const eyeM = flare > 0.5 ? 'eyeGlow' : 'eye';
  for (const sx of [-1, 1]) {
    b.ellip('head', [sx * 0.078, 0.12, 0.182], [0.028, 0.045, 0.02], eyeM, { group: 'eyes' });
    // brow (flame-coloured)
    b.box('head', [sx * 0.08, 0.185, 0.165], [0.05, 0.016, 0.022], 0.008, 'flameR', { group: 'brow', rot: [0, 0, sx * -14] });
  }
  // ears
  b.ellip('head', [-0.18, 0.1, 0.0], [0.03, 0.05, 0.04], 'skin', { group: 'head', k: 0.02 });
  b.ellip('head', [0.18, 0.1, 0.0], [0.03, 0.05, 0.04], 'skin', { group: 'head', k: 0.02 });
  // hair base cap (flames) over the top/back of the head
  const capM = dim > 0.6 ? 'ash' : 'flame';
  b.ellip('head', [0, 0.19, -0.07], [0.205, 0.16, 0.18], capM, { group: 'hair', k: 0.04 });
  b.ellip('head', [0, 0.265, 0.05], [0.185, 0.065, 0.12], capM, { group: 'hair', k: 0.04 });
  // sideburn flames
  for (const sx of [-1, 1]) b.cone('head', [sx * 0.17, 0.16, 0.02], [sx * 0.19, 0.04, 0.04], 0.05, 0.02, capM, { group: 'hair', k: 0.03 });
  // flame tongues
  const hairScale = (1 + flare * 0.9) * (1 - dim * 0.7);
  // fire rises: bend the tongues toward world-up expressed in head space
  const hm = b.world['head'];
  const yaw = (ctx.yaw * Math.PI) / 180;
  // world up in head-local coordinates = 2nd row of the head rotation (yaw only rotates about y, so up is unaffected)
  const upL: V3 = [hm[4], hm[5], hm[6]];
  void yaw;
  const rise = 0.35 + flare * 0.5 + dim * 0.2;
  HAIR.forEach((h, i) => {
    const ph = rnd(i + 3);
    const len = h.len * hairScale * (1 + 0.22 * flick(fk, ph));
    const wob = 0.05 * flick(fk, ph + 0.33) * (1 + flare);
    const d0 = h.d;
    const dd: V3 = [d0[0] * (1 - rise) + upL[0] * rise, d0[1] * (1 - rise) + upL[1] * rise, d0[2] * (1 - rise) + upL[2] * rise];
    const dl = Math.hypot(dd[0], dd[1], dd[2]) || 1;
    const d: V3 = [dd[0] / dl, dd[1] / dl, dd[2] / dl];
    const tip: V3 = [h.o[0] + d[0] * len + wob * 0.6, h.o[1] + d[1] * len, h.o[2] + d[2] * len + wob * 0.3];
    const m = dim > 0.6 ? 'ash' : h.m;
    b.cone('head', h.o, tip, h.r * (1 + flare * 0.3), 0.022, m, { group: 'hair', k: 0.05 });
  });
  // inner bright core licks
  if (dim < 0.6) {
    for (let i = 0; i < 3; i++) {
      const ph = rnd(i + 40);
      const sx = (i - 1) * 0.08;
      const len = (0.14 + 0.06 * flick(fk, ph)) * hairScale;
      b.cone('head', [sx, 0.32, -0.08], [sx * 1.4, 0.34 + len, -0.14 - len * 0.6], 0.045, 0.02, 'flameY', { group: 'hairCore', k: 0.03 });
    }
  }
  // embers floating off the hair
  if (dim < 0.6) {
    for (let i = 0; i < 3 + Math.round(flare * 4); i++) {
      const ph = rnd(i + 60);
      const u = (t * (fk === 2 ? 1 : 2) + ph) % 1;
      const ex = (rnd(i + 70) - 0.5) * 0.4 + S(u + ph) * 0.05;
      const up = 0.3 + u * (0.45 + flare * 0.5);
      b.sphere('head', [ex + upL[0] * up, 0.2 + upL[1] * up, -0.1 - u * 0.1 + upL[2] * up], 0.03 * (1 - u * 0.6), u < 0.5 ? 'flameY' : 'flameO', { group: 'emb' + i });
    }
  }

  // ---------------- flame-lance (right hand; barrel along hand +z)
  const L = { group: 'lance', k: 0.02 };
  b.box('handR', [0, -0.045, -0.27], [0.035, 0.065, 0.14], 0.025, 'wood', { group: 'stock', rot: [8, 0, 0] });
  b.box('handR', [0, -0.08, -0.4], [0.04, 0.08, 0.03], 0.015, 'brass', { group: 'butt', rot: [8, 0, 0] });
  b.cone('handR', [0, -0.02, -0.14], [0, -0.02, 0.78], 0.046, 0.04, 'brass', L);
  b.cone('handR', [0, -0.07, 0.12], [0, -0.06, 0.5], 0.035, 0.03, 'wood', { group: 'fore', k: 0.02 });
  for (const z of [0.08, 0.3, 0.55]) b.torus('handR', [0, -0.02, z], 0.05, 0.02, 'trim', { group: 'ring', rot: [90, 0, 0] });
  // glowing vents along the barrel
  for (const z of [0.2, 0.42, 0.64]) b.sphere('handR', [0, 0.02, z], 0.026, 'ember', { group: 'vent' });
  // muzzle crown holding the ember crystal
  b.cone('handR', [0, -0.02, 0.76], [0, -0.02, 0.86], 0.045, 0.075, 'brass', { group: 'crown', k: 0.02 });
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + Math.PI / 2;
    const cx = Math.cos(a), cy = Math.sin(a);
    b.cone('handR', [cx * 0.06, -0.02 + cy * 0.06, 0.86], [cx * 0.035, -0.02 + cy * 0.035, 1.02], 0.026, 0.016, 'trim', { group: 'prong' });
  }
  b.ellip('handR', [0, -0.02, 0.95], [0.065, 0.065, 0.095], 'crystal', { group: 'crystal' });
  b.sphere('handR', [0, -0.01, 0.99], 0.03, 'emberCore', { group: 'crystalCore' });
  // a small living flame always licking off the crystal
  if (dim < 0.6) {
    const fl = 1 + 0.3 * flick(fk, 0.2);
    b.cone('handR', [0, 0.02, 0.98], [0.02 * flick(fk, 0.5), 0.13 * fl, 1.06], 0.045, 0.015, 'flame', { group: 'muzFlame', k: 0.02 });
  }
  // muzzle flash / eruption
  if (flash > 0.05) {
    const fl = flash;
    b.cone('handR', [0, -0.02, 1.0], [0, -0.02, 1.0 + 0.45 * fl], 0.1 * fl, 0.03, 'flameO', { group: 'flash', k: 0.03 });
    b.cone('handR', [0, -0.02, 1.0], [0, -0.02, 1.0 + 0.3 * fl], 0.06 * fl, 0.02, 'flameY', { group: 'flashCore', k: 0.03 });
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      b.cone('handR', [0, -0.02, 1.0], [Math.cos(a) * 0.17 * fl, -0.02 + Math.sin(a) * 0.17 * fl, 1.04], 0.04 * fl, 0.012, 'flameO', { group: 'flash', k: 0.02 });
    }
  }
  if (flare > 0.05) {
    // column of fire erupting from the muzzle
    for (let i = 0; i < 5; i++) {
      const ph = rnd(i + 80);
      const len = (0.4 + i * 0.12) * flare * (1 + 0.18 * flick(3, ph));
      const w = 0.05 * flick(3, ph + 0.4);
      const ang = i * 2.1;
      const off: V3 = [Math.cos(ang) * 0.05 * (i % 3), Math.sin(ang) * 0.05 * (i % 3), 0];
      const m = i < 3 ? 'flame' : i < 4 ? 'crystal' : 'flameY';
      b.cone('handR', [off[0], -0.02 + off[1], 1.0], [off[0] * 2 + w, -0.02 + off[1] * 2 + w, 1.0 + len], (0.17 - i * 0.025) * flare + 0.02, 0.025, m, { group: 'erupt' + m, k: 0.04 });
    }
    // flames licking along the barrel
    for (let i = 0; i < 3; i++) {
      const z = 0.25 + i * 0.22;
      const len = (0.12 + 0.05 * flick(3, i * 0.3)) * flare;
      b.cone('handR', [0, 0.02, z], [0.03 * flick(3, i * 0.2 + 0.1), 0.04 + len * 0.6, z + len], 0.04 * flare + 0.01, 0.012, 'flame', { group: 'barrelFire', k: 0.02 });
    }
  }
}

// ---------------------------------------------------------------- pose solving
// A tiny numeric solver: orient the right hand so the lance points along a
// body-space direction, and reach the left hand onto the barrel.
type P3 = [number, number, number];
function bld(p: Pose) {
  return new Builder(rig, p, 0, []);
}
function axisOf(b: Builder, joint: string, v: V3): V3 {
  const o = b.pt(joint, [0, 0, 0]);
  const e = b.pt(joint, v);
  return [e[0] - o[0], e[1] - o[1], e[2] - o[2]];
}
function norm3(v: V3): V3 {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
}
function descend(p: Pose, vars: { j: string; c: number; lo?: number; hi?: number }[], cost: (q: Pose) => number): Pose {
  const q: Pose = {};
  for (const [k, v] of Object.entries(p)) if (v) q[k] = [v[0], v[1], v[2]];
  for (const v of vars) q[v.j] ??= [0, 0, 0];
  let best = cost(q);
  for (const step of [24, 12, 6, 3, 1.5, 0.75]) {
    for (let it = 0; it < 12; it++) {
      let improved = false;
      for (const v of vars) {
        for (const sgn of [1, -1]) {
          const arr = q[v.j] as P3;
          const old = arr[v.c];
          const nv = clamp(old + sgn * step, v.lo ?? -400, v.hi ?? 400);
          if (nv === old) continue;
          arr[v.c] = nv;
          const c = cost(q);
          if (c < best - 1e-9) {
            best = c;
            improved = true;
          } else arr[v.c] = old;
        }
      }
      if (!improved) break;
    }
  }
  return q;
}
/** orient handR so the lance (+z) points along dir and its top (+y) faces roughly up */
function aim(p: Pose, dir: V3, up: V3 = [0, 1, 0]): Pose {
  const d = norm3(dir);
  const u = norm3(up);
  return descend(p, [{ j: 'handR', c: 0 }, { j: 'handR', c: 1 }, { j: 'handR', c: 2 }], (q) => {
    const b = bld(q);
    const z = norm3(axisOf(b, 'handR', [0, 0, 1]));
    const y = norm3(axisOf(b, 'handR', [0, 1, 0]));
    const ez = (z[0] - d[0]) ** 2 + (z[1] - d[1]) ** 2 + (z[2] - d[2]) ** 2;
    const yu = y[0] * u[0] + y[1] * u[1] + y[2] * u[2];
    return ez * 10 + (1 - yu) * 0.5;
  });
}
const GRIP_L: V3 = [0, -0.085, 0.34];
/** left hand onto the lance barrel */
function gripL(p: Pose, w = 1, at: V3 = GRIP_L): Pose {
  if (w <= 0.001) return p;
  const tgt = bld(p).pt('handR', at);
  const hint = (p.armL ?? [0, 0, 0]) as P3;
  const hintE = (p.elbowL ?? [0, 0, 0]) as P3;
  const q = descend(
    p,
    [
      { j: 'armL', c: 0, lo: -200, hi: 80 },
      { j: 'armL', c: 1, lo: -90, hi: 90 },
      { j: 'armL', c: 2, lo: -30, hi: 120 },
      { j: 'elbowL', c: 0, lo: -150, hi: -2 },
    ],
    (qq) => {
      const h = bld(qq).pt('handL', [0, -0.02, 0]);
      const a = qq.armL as P3, e = qq.elbowL as P3;
      const reg = ((a[0] - hint[0]) ** 2 + (a[1] - hint[1]) ** 2 * 2 + (a[2] - hint[2]) ** 2 + (e[0] - hintE[0]) ** 2) * 2e-7;
      return (h[0] - tgt[0]) ** 2 + (h[1] - tgt[1]) ** 2 + (h[2] - tgt[2]) ** 2 + reg;
    },
  );
  if (w >= 0.999) return q;
  const o: Pose = { ...p };
  for (const k of ['armL', 'elbowL']) {
    const a = (p[k] ?? [0, 0, 0]) as P3, c = q[k] as P3;
    o[k] = [a[0] + (c[0] - a[0]) * w, a[1] + (c[1] - a[1]) * w, a[2] + (c[2] - a[2]) * w];
  }
  return o;
}
/** memoise per-t poses (the baker asks for the same t once per direction) */
function memo(f: (t: number) => Pose): (t: number) => Pose {
  const m = new Map<number, Pose>();
  return (t) => {
    const k = Math.round(t * 1e6);
    let v = m.get(k);
    if (!v) m.set(k, (v = f(t)));
    return v;
  };
}

// ---------------------------------------------------------------- animation
// low ready: lance held across the body, muzzle forward-down to the left
const readyArms: Pose = {
  armR: [-12, 0, -18],
  elbowR: [-62, 0, 0],
  armL: [-40, 0, 10],
  elbowL: [-100, 0, 0],
};
const READY_DIR: V3 = [0.72, 0.62, 0.3];
const ready = (p: Pose) => gripL(aim(addPose(p, readyArms), READY_DIR));

const idleBase = (t: number): Pose => addPose(idlePose(t, { breathe: 1.1 }), { hips: [0, -10, 0], chest: [0, 6, 0], head: [0, -2, 0], thighR: [-4, 0, -6], thighL: [6, 0, 6], kneeL: [6, 0, 0], footL: [0, 14, 0] });

// shouldered aim, lance level and forward
const aimArms: Pose = {
  _root: [0, -0.02, 0],
  hips: [0, -18, 0],
  spine: [4, -6, 0],
  chest: [2, -4, 0],
  head: [6, 22, 0],
  armR: [-14, 0, -42],
  elbowR: [-118, 0, 0],
  armL: [-70, 0, 14],
  elbowL: [-40, 0, 0],
  thighR: [8, 0, -8],
  thighL: [-14, 0, 8],
  kneeR: [10, 0, 0],
  kneeL: [8, 0, 0],
};
const AIM_DIR: V3 = [0, 0.02, 1];
const aimPose = gripL(aim(aimArms, AIM_DIR));
const recoilPose = gripL(
  aim(addPose(aimArms, { _root: [0, 0, -0.06], spine: [-8, 0, 0], chest: [-6, 0, 0], head: [-6, 0, 0], armR: [8, 0, 0], elbowR: [-12, 0, 0] }), [0, 0.38, 1]),
);

const idleT = memo((t) => ready(idleBase(t)));

const anims: HeroArt['anims'] = {
  idle: { frames: 8, loop: true, pose: idleT },
  run: {
    frames: 8,
    loop: true,
    pose: memo((t) =>
      gripL(
        aim(addPose(runPose(t, { arms: 0.15, lean: 1.4 }), { armR: [-30, 0, -14], elbowR: [-70, 0, 0], armL: [-40, 0, 10], elbowL: [-60, 0, 0] }), [0.75, 0.42, 0.55]),
      ),
    ),
  },
  attack: {
    frames: 8,
    loop: false,
    pose: memo((t) => {
      const tr = track([
        { t: 0, p: idleT(0) },
        { t: 0.3, p: addPose(aimPose, { _root: [0, 0.01, 0.02] }), e: easeOut },
        { t: 0.43, p: aimPose },
        { t: 0.57, p: recoilPose, e: easeOut },
        { t: 0.75, p: addPose(aimPose, { _root: [0, 0, -0.02] }) },
        { t: 1, p: idleT(0) },
      ]);
      return gripL(tr(t));
    }),
  },
  // Sunflare Barrage: overhead spinning flourish, then level and rapid-fire
  cast: {
    frames: 10,
    loop: false,
    pose: memo((t) => {
      // flourish: lance overhead in right hand, spinning around the vertical axis
      const over = (spin: number) =>
        aim(
          addPose(idleBase(0), { _root: [0, 0.03, 0], spine: [-6, 0, 0], head: [-14, 0, 0], armR: [-176, 0, -10], elbowR: [-4, 0, 0], armL: [-20, 0, 40], elbowL: [-40, 0, 0] }),
          [Math.sin(spin), 0.12, Math.cos(spin)],
        );
      const fire = (k: number) =>
        gripL(aim(addPose(aimArms, { _root: [0, 0, -0.03 * k], spine: [-4 * k, 0, 0], armR: [5 * k, 0, 0] }), [0, 0.02 + 0.2 * k, 1]));
      const tr = track([
        { t: 0, p: idleT(0) },
        { t: 0.12, p: over(-1.2), e: easeOut },
        { t: 0.24, p: over(1.2), e: (x) => x },
        { t: 0.34, p: over(3.3), e: (x) => x },
        { t: 0.46, p: fire(0), e: easeIn },
        { t: 0.56, p: fire(1), e: easeOut },
        { t: 0.67, p: fire(0.2) },
        { t: 0.78, p: fire(1) },
        { t: 0.89, p: fire(0.3) },
        { t: 1, p: idleT(0) },
      ]);
      const w = t < 0.36 ? (t < 0.08 ? 1 - t / 0.08 : 0) : Math.min(1, (t - 0.36) / 0.08);
      return gripL(tr(t), w);
    }),
  },
  // Cataclysm: crouch, then thrust the lance to the sky with both hands
  special: {
    frames: 12,
    loop: false,
    pose: memo((t) => {
      const crouch = gripL(
        aim(
          addPose(idleBase(0), { _root: [0, -0.16, 0], spine: [18, 0, 0], chest: [8, 0, 0], head: [10, 0, 0], armR: [-20, 0, -20], elbowR: [-90, 0, 0], armL: [-40, 0, 10], elbowL: [-80, 0, 0], thighR: [-40, 0, -8], kneeR: [70, 0, 0], thighL: [-20, 0, 8], kneeL: [60, 0, 0], footR: [-20, 0, 0], footL: [-30, 0, 0] }),
          [0.2, -0.75, 0.6],
        ),
        1,
      );
      const thrust = gripL(
        aim(
          addPose(idleBase(0), { _root: [0, 0.1, 0], hips: [0, 0, 0], spine: [-14, 0, 0], chest: [-10, 0, 0], head: [-34, -8, 0], armR: [-170, 0, -8], elbowR: [-10, 0, 0], armL: [-150, 0, 20], elbowL: [-30, 0, 0], thighR: [0, 0, -8], thighL: [6, 0, 10], kneeL: [4, 0, 0], footL: [0, 0, 0] }),
          [0.05, 1, 0.12],
          [0, 0, -1],
        ),
        1,
        [0, -0.085, 0.24],
      );
      const tr = track([
        { t: 0, p: idleT(0) },
        { t: 0.38, p: crouch, e: easeOut },
        { t: 0.5, p: addPose(crouch, { _root: [0, -0.03, 0] }) },
        { t: 0.63, p: thrust, e: easeOut },
        { t: 0.85, p: addPose(thrust, { _root: [0, -0.02, 0], head: [6, 0, 0] }) },
        { t: 1, p: addPose(thrust, { _root: [0, -0.05, 0], head: [10, 0, 0], armR: [10, 0, 0], armL: [10, 0, 0] }) },
      ]);
      return gripL(tr(t), 1, t > 0.55 ? [0, -0.085, 0.24] : GRIP_L);
    }),
  },
  hit: { frames: 4, loop: false, pose: memo((t) => gripL(aim(addPose(hitPose(t), readyArms), READY_DIR), 1)) },
  death: {
    frames: 10,
    loop: false,
    pose: memo((t) => {
      const u = smooth(clamp((t - 0.2) / 0.7));
      const d: V3 = [READY_DIR[0] * (1 - u) + 0.85 * u, READY_DIR[1] * (1 - u) - 0.12 * u, READY_DIR[2] * (1 - u) + 0.5 * u];
      return aim(addPose(deathPose(t), { armR: [10, 0, -10], elbowR: [-40, 0, 0] }), d);
    }),
  },
  victory: {
    frames: 8,
    loop: true,
    pose: memo((t) =>
      aim(
        addPose(idleBase(t), { _root: [0, 0.01 * S(t), 0], spine: [-6, 0, 0], head: [-10, 22, 3 * S(t)], armR: [-10, 0, -40], elbowR: [-120, 0, 0], armL: [10, 0, 30], elbowL: [-80, 0, 0], handL: [0, 0, 0] }),
        [-0.2, 0.75, -0.6],
      ),
    ),
  },
};

export function fxFor(anim: string, t: number): Record<string, number> {
  if (anim === 'attack') {
    const fl = t > 0.5 && t < 0.72 ? 1 - (t - 0.57) / 0.15 : 0;
    return { flash: Math.max(0, Math.min(1, fl)), cloth: t > 0.5 && t < 0.8 ? 0.45 : 0.2 };
  }
  if (anim === 'cast') {
    const pulses = [0.56, 0.78];
    let fl = 0;
    for (const p of pulses) if (Math.abs(t - p) < 0.04) fl = 1;
    return { flash: fl, cloth: t < 0.36 ? 0.6 : 0.35 };
  }
  if (anim === 'special') {
    const flare = t < 0.5 ? 0 : Math.min(1, (t - 0.5) / 0.13);
    return { flare: t > 0.9 ? flare * 0.7 : flare, cloth: t > 0.55 ? 0.9 : 0.1 };
  }
  if (anim === 'run') return { cloth: 0.8 };
  if (anim === 'death') return { dim: t, cloth: 0.3 };
  if (anim === 'hit') return { cloth: 0.5 };
  if (anim === 'victory') return { cloth: 0.25 + 0.05 * C(t) };
  return { cloth: 0.12 };
}

const sol: HeroArt = {
  id: 'sol',
  rig,
  materials,
  anims,
  build,
  cell: { w: 136, h: 152, ax: 68, ay: 104 },
  ppu: 30,
  portrait: { center: [0, 1.45, 0.05], ppu: 74 },
  fxFor,
  points: (b) => ({ tip: b.pt('handR', [0, -0.02, 1.0]) }),
};
export default sol;
