/**
 * Oakheart the Elder — Ironclad / Oracle, nature. A huge ancient treant
 * guardian: barrel trunk of gnarled bark, mossy shoulders sprouting blossoms,
 * a leafy canopy crown with antler-branches, deep-set glowing green eyes and a
 * glowing heart-knot, long branch arms ending in root-fingers, stumpy root legs.
 */
import { ramp, hex } from '../color';
import { type HeroArt, type BuildCtx, addPose, lerpPose, track, pat, vnoise, S, C } from '../kit';
import type { Builder, Pose, Rig } from '../sdf';
import type { V3 } from '../mat';
import { easeOut, easeIn } from '../mat';

// ------------------------------------------------------------------ rig (custom, ~2.45 units tall)
const rig: Rig = {
  hips: { parent: null, offset: [0, 0.8, 0] },
  petalRoot: { parent: null, offset: [0, 0, 0] },
  spine: { parent: 'hips', offset: [0, 0.18, 0] },
  chest: { parent: 'spine', offset: [0, 0.32, 0] },
  neck: { parent: 'chest', offset: [0, 0.33, 0.12] },
  head: { parent: 'neck', offset: [0, 0.06, 0] },
  shoulderR: { parent: 'chest', offset: [-0.44, 0.17, 0] },
  armR: { parent: 'shoulderR', offset: [0, 0, 0] },
  elbowR: { parent: 'armR', offset: [0, -0.46, 0] },
  handR: { parent: 'elbowR', offset: [0, -0.44, 0] },
  shoulderL: { parent: 'chest', offset: [0.44, 0.17, 0] },
  armL: { parent: 'shoulderL', offset: [0, 0, 0] },
  elbowL: { parent: 'armL', offset: [0, -0.46, 0] },
  handL: { parent: 'elbowL', offset: [0, -0.44, 0] },
  thighR: { parent: 'hips', offset: [-0.2, -0.04, 0] },
  kneeR: { parent: 'thighR', offset: [0, -0.35, 0] },
  footR: { parent: 'kneeR', offset: [0, -0.34, 0] },
  thighL: { parent: 'hips', offset: [0.2, -0.04, 0] },
  kneeL: { parent: 'thighL', offset: [0, -0.35, 0] },
  footL: { parent: 'kneeL', offset: [0, -0.34, 0] },
};

// ------------------------------------------------------------------ materials
const barkGrain = pat.grain(11, 0.9);
const barkMottle = pat.mottle(7, 0.35);
const leafy = (lx: number, ly: number, lz: number) => {
  const v = vnoise(lx * 13 + 3.1, ly * 13, lz * 13);
  return v > 0.64 ? 1 : v < 0.33 ? -1 : 0;
};
const mossy = (lx: number, ly: number, lz: number) => {
  const v = vnoise(lx * 16, ly * 16, lz * 16 + 7);
  return v > 0.66 ? 0.9 : v < 0.3 ? -0.8 : 0;
};

const materials: HeroArt['materials'] = {
  bark: { ramp: ramp('#64432f', { shift: 20, spread: 1.1, hiWarm: 0.7 }), sheen: 0.95, pattern: (x, y, z) => barkGrain(x, y, z) + barkMottle(x, y, z) },
  barkDark: { ramp: ramp('#43291d', { shift: 18 }), sheen: 0.9, pattern: pat.mottle(9, 0.3) },
  root: { ramp: ramp('#5a3b29', { shift: 18, hiWarm: 0.7 }), sheen: 0.9, pattern: pat.grain(16, 0.7) },
  hangMoss: { ramp: ramp('#5d7a3a', { shift: 14, spread: 1.1 }), sheen: 0.7, pattern: pat.grain(20, 0.7) },
  moss: { ramp: ramp('#7f9a34', { shift: 16, spread: 0.9 }), sheen: 0.8, pattern: mossy },
  leaf: { ramp: ramp('#2b7a3a', { shift: 22, spread: 0.85 }), sheen: 0.85, pattern: leafy },
  leafLight: { ramp: ramp('#4f9e3a', { shift: 20, spread: 0.85 }), sheen: 0.8, pattern: leafy },
  canopyBloom: { ramp: ramp('#ec8fbf', { shift: 14, spread: 0.9 }), sheen: 0.75, pattern: (x, y, z) => leafy(x, y, z) + pat.sparkle(26, 0.9, 1.5)(x, y, z) },
  blossom: { ramp: ramp('#f492bd', { shift: 10 }), sheen: 0.5 },
  blossomW: { ramp: ramp('#fbe4ee', { shift: 6 }), sheen: 0.5 },
  bloomGlow: { ramp: ramp('#ffb3d9', { shift: 8 }), emissive: 0.8, flat: 3 },
  pollen: { ramp: ramp('#ffe27a', { shift: 6 }), emissive: 1, flat: 4 },
  socket: { ramp: [hex('#0d0a08'), hex('#16100c'), hex('#1f1710'), hex('#2a1f16'), hex('#35271c')], sheen: 0.2 },
  eye: { ramp: ramp('#8dff6a', { shift: 8 }), emissive: 1, flat: 4 },
  heart: { ramp: ramp('#5cf06a', { shift: 10 }), emissive: 1, flat: 3 },
  heartCore: { ramp: ramp('#d6ffb0', { shift: 6 }), emissive: 1, flat: 4 },
  dead: { ramp: ramp('#3a3a2c', { shift: 6 }), sheen: 0.4 },
};

// deterministic pseudo-random in [0,1)
const rnd = (i: number) => {
  const x = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};

// canopy blob layout (head space): a crown sitting high and toward the back so the face reads
const CANOPY: { p: V3; r: V3; m: string }[] = [
  { p: [0, 0.4, -0.14], r: [0.34, 0.19, 0.29], m: 'leaf' },
  { p: [-0.25, 0.3, -0.08], r: [0.18, 0.15, 0.18], m: 'leaf' },
  { p: [0.26, 0.32, -0.1], r: [0.18, 0.15, 0.18], m: 'leaf' },
  { p: [0.03, 0.56, -0.1], r: [0.24, 0.17, 0.21], m: 'leafLight' },
  { p: [-0.15, 0.47, -0.25], r: [0.17, 0.14, 0.16], m: 'leaf' },
  { p: [0.16, 0.45, -0.27], r: [0.17, 0.14, 0.16], m: 'leaf' },
  { p: [0.0, 0.32, -0.34], r: [0.22, 0.16, 0.14], m: 'leaf' },
  { p: [-0.1, 0.62, -0.14], r: [0.12, 0.09, 0.12], m: 'leafLight' },
  { p: [-0.36, 0.38, -0.2], r: [0.16, 0.13, 0.15], m: 'leafLight' },
  { p: [0.37, 0.4, -0.22], r: [0.16, 0.13, 0.15], m: 'leaf' },
];

// blossom spots on the canopy
const CS = 1.18; // canopy scale
const A = (v: V3): V3 => [v[0] * CS, v[1] * CS + 0.02, v[2] * CS];
// blossom spots scattered over the upper/outer canopy surface (first 8 always open, rest burst with bloom)
const BLOSSOMS_CANOPY: V3[] = [];
for (let i = 0; BLOSSOMS_CANOPY.length < 24 && i < 400; i++) {
  const c = CANOPY[i % CANOPY.length];
  const th = rnd(i * 3 + 1) * Math.PI * 2;
  const up = 0.15 + rnd(i * 3 + 2) * 0.85; // cos of angle from +y
  const sr = Math.sqrt(1 - up * up);
  const d: V3 = [Math.cos(th) * sr, up, Math.sin(th) * sr];
  if (d[2] < -0.2 && rnd(i * 7) < 0.6) continue; // favour the visible front/top
  const p: V3 = [c.p[0] + d[0] * c.r[0] * 0.92, c.p[1] + d[1] * c.r[1] * 0.92, c.p[2] + d[2] * c.r[2] * 0.92];
  if (CANOPY.some((o) => o !== c && ((p[0] - o.p[0]) / o.r[0]) ** 2 + ((p[1] - o.p[1]) / o.r[1]) ** 2 + ((p[2] - o.p[2]) / o.r[2]) ** 2 < 1.05)) continue;
  if (BLOSSOMS_CANOPY.some((q) => Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]) < 0.11)) continue;
  BLOSSOMS_CANOPY.push(p);
}

function build(b: Builder, ctx: BuildCtx) {
  const t = ctx.t;
  const bloom = ctx.fx.bloom ?? 0; // 0..1 canopy burst into bloom
  const rustle = ctx.fx.rustle ?? 1;
  const dead = ctx.fx.dead ?? 0; // eyes/heart fade
  const sway = ctx.fx.sway ?? 0; // extra secondary motion (canopy/beard lag)
  const eyeM = dead > 0.5 ? 'dead' : 'eye';
  const heartM = dead > 0.7 ? 'dead' : 'heart';

  // ---------------- trunk
  b.ellip('hips', [0, 0.02, 0], [0.33, 0.24, 0.28], 'bark', { group: 'trunk', k: 0.1 });
  b.ellip('spine', [0, 0.14, 0], [0.4, 0.3, 0.33], 'bark', { group: 'trunk', k: 0.1 });
  b.ellip('chest', [0, 0.12, 0.02], [0.47, 0.37, 0.37], 'bark', { group: 'trunk', k: 0.1 });
  // fluted bark ridges around the barrel
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + 0.35;
    const sx = Math.sin(a), cz = Math.cos(a);
    b.cone('spine', [sx * 0.36, -0.12, cz * 0.29], [sx * 0.43, 0.42, cz * 0.35], 0.07, 0.085, 'bark', { group: 'trunk', k: 0.08 });
  }
  // knots on the bark
  b.sphere('chest', [0.3, -0.12, 0.24], 0.06, 'barkDark', { group: 'knot1' });
  b.sphere('spine', [-0.26, 0.02, -0.25], 0.065, 'barkDark', { group: 'knot2' });
  b.sphere('chest', [-0.14, 0.33, -0.3], 0.05, 'barkDark', { group: 'knot3' });
  // heart knot: carved hollow with a glowing core and a gnarled ring
  b.sphere('chest', [0, -0.06, 0.44], 0.15, 'bark', { group: 'trunk', sub: true, k: 0.04 });
  b.ellip('chest', [0, -0.06, 0.31], [0.11, 0.13, 0.1], heartM, { group: 'heart' });
  const hc = 1 + bloom * 0.5;
  if (dead < 0.7) b.ellip('chest', [0, -0.05, 0.38], [0.05 * hc, 0.065 * hc, 0.04], 'heartCore', { group: 'heartCore' });
  b.torus('chest', [0, -0.06, 0.37], 0.14, 0.045, 'barkDark', { group: 'heartRing', rot: [90, 0, 0], scale: [1, 1, 1.2] });
  // root-tendrils wrapping the heart
  for (const sx of [-1, 1]) {
    b.cone('chest', [sx * 0.13, 0.02, 0.34], [sx * 0.28, 0.2, 0.27], 0.045, 0.03, 'barkDark', { group: 'heartRing', k: 0.03 });
    b.cone('chest', [sx * 0.11, -0.16, 0.35], [sx * 0.24, -0.34, 0.3], 0.045, 0.03, 'barkDark', { group: 'heartRing', k: 0.03 });
  }
  // moss collar / mantle across the shoulders and top of the trunk
  b.ellip('chest', [0, 0.3, -0.1], [0.42, 0.1, 0.27], 'moss', { group: 'mantle', k: 0.08 });
  b.ellip('chest', [0, 0.26, -0.24], [0.36, 0.14, 0.14], 'moss', { group: 'mantle', k: 0.08 });
  // hanging moss strands at the back
  for (let i = 0; i < 4; i++) {
    const x = -0.27 + i * 0.18;
    const len = 0.22 + rnd(i) * 0.12;
    const sw = S(t + i * 0.2) * 0.02 * rustle + sway * 0.06;
    b.cone('chest', [x, 0.24, -0.33], [x + sw, 0.24 - len, -0.39 - sway * 0.05], 0.05, 0.03, 'hangMoss', { group: 'hang', k: 0.05 });
  }
  // branches growing out of the back (N silhouette)
  b.cone('chest', [-0.18, 0.22, -0.26], [-0.36, 0.62, -0.42], 0.07, 0.04, 'bark', { group: 'backBranch', k: 0.03 });
  b.cone('chest', [-0.36, 0.62, -0.42], [-0.5, 0.72, -0.38], 0.04, 0.03, 'bark', { group: 'backBranch', k: 0.03 });
  b.ellip('chest', [-0.48, 0.74, -0.42], [0.12, 0.09, 0.1], 'leaf', { group: 'backLeaves', rot: [0, 0, 20 + S(t) * 4 * rustle] });
  b.cone('chest', [0.2, 0.2, -0.28], [0.3, 0.52, -0.46], 0.065, 0.04, 'bark', { group: 'backBranch', k: 0.03 });
  b.ellip('chest', [0.32, 0.56, -0.5], [0.1, 0.08, 0.1], 'leafLight', { group: 'backLeaves', rot: [0, 0, -20 - S(t + 0.3) * 4 * rustle] });

  // ---------------- head (stump face emerging from the trunk)
  b.ellip('head', [0, 0.1, 0.02], [0.27, 0.26, 0.24], 'bark', { group: 'head', k: 0.06 });
  b.ellip('head', [0, -0.04, 0.06], [0.22, 0.16, 0.2], 'bark', { group: 'head', k: 0.06 });
  // eye sockets carved under a heavy brow
  for (const sx of [-1, 1]) {
    b.sphere('head', [sx * 0.105, 0.05, 0.28], 0.075, 'bark', { group: 'head', sub: true, k: 0.02 });
    b.sphere('head', [sx * 0.105, 0.05, 0.17], 0.07, 'socket', { group: 'socket' });
    b.ellip('head', [sx * 0.105, 0.05, 0.23], [0.06, 0.038, 0.035], eyeM, { group: 'eyes', rot: [0, 0, sx * -14] });
  }
  // brow: two gnarled ridges meeting at a knot
  for (const sx of [-1, 1]) {
    b.cone('head', [sx * 0.02, 0.15, 0.25], [sx * 0.24, 0.19, 0.17], 0.055, 0.045, 'barkDark', { group: 'brow', k: 0.04 });
  }
  // nose knot
  b.cone('head', [0, 0.04, 0.24], [0, -0.03, 0.31], 0.045, 0.035, 'barkDark', { group: 'nose', k: 0.02 });
  // moss beard
  const bw = S(t + 0.15) * 3 * rustle + sway * 14;
  for (let i = 0; i < 5; i++) {
    const x = (i - 2) * 0.075;
    const len = 0.2 + (2 - Math.abs(i - 2)) * 0.06;
    b.cone('head', [x, -0.11, 0.17], [x * 1.2, -0.11 - len, 0.2], 0.06, 0.03, 'moss', { group: 'beard', k: 0.05, rot: [bw - 4, 0, 0] });
  }

  // canopy crown
  for (let i = 0; i < CANOPY.length; i++) {
    const c = CANOPY[i];
    const ph = rnd(i + 10);
    const rs = rustle * 0.012 + sway * 0.04;
    const p: V3 = [c.p[0] * CS + S(t * 2 + ph) * rs, c.p[1] * CS + 0.02 + C(t * 2 + ph) * rs * 0.6, c.p[2] * CS - sway * 0.05 * (i % 2)];
    const bs = (1 + bloom * 0.12) * CS;
    const m = bloom > 0.5 && (c.m === 'leafLight' || i === 0) ? 'canopyBloom' : c.m;
    b.ellip('head', p, [c.r[0] * bs, c.r[1] * bs, c.r[2] * bs], m, { group: 'canopy', k: 0.07 });
  }
  // leaf tufts breaking the canopy outline
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + 0.2;
    if (Math.sin(a) > 0.55) continue; // keep the face clear
    const ph = rnd(i + 30);
    const wob = S(t * 2 + ph) * 0.03 * rustle;
    const o: V3 = [Math.cos(a) * 0.36, 0.46, Math.sin(a) * 0.3 - 0.16];
    const e: V3 = [Math.cos(a) * 0.58 + wob, 0.42 + rnd(i) * 0.14, Math.sin(a) * 0.46 - 0.16];
    b.cone('head', o, e, 0.08, 0.035, i % 2 ? 'leaf' : 'leafLight', { group: 'tuft', k: 0.04 });
  }
  // antler branches rising from the crown (forked, leaf-tipped)
  for (const sx of [-1, 1]) {
    const w = S(t + (sx > 0 ? 0.25 : 0)) * 2 * rustle;
    const o = { group: 'antler' + sx, k: 0.03, rot: [0, 0, w] as V3 };
    b.cone('head', A([sx * 0.2, 0.24, -0.06]), A([sx * 0.38, 0.58, -0.12]), 0.06, 0.042, 'bark', o);
    b.cone('head', A([sx * 0.38, 0.58, -0.12]), A([sx * 0.42, 0.8, -0.16]), 0.042, 0.03, 'bark', o);
    b.cone('head', A([sx * 0.37, 0.56, -0.12]), A([sx * 0.58, 0.66, -0.1]), 0.038, 0.028, 'bark', o);
    b.cone('head', A([sx * 0.42, 0.78, -0.16]), A([sx * 0.52, 0.86, -0.16]), 0.03, 0.026, 'bark', o);
    // pointed leaves on the tips
    b.cone('head', A([sx * 0.58, 0.66, -0.1]), A([sx * 0.7, 0.74, -0.08]), 0.045, 0.02, 'leafLight', { group: 'antLeaf' + sx, rot: [0, 0, w * 2] });
    b.cone('head', A([sx * 0.52, 0.86, -0.16]), A([sx * 0.6, 0.97, -0.16]), 0.042, 0.02, 'leaf', { group: 'antLeaf' + sx, rot: [0, 0, w * 2] });
    b.cone('head', A([sx * 0.42, 0.8, -0.16]), A([sx * 0.38, 0.94, -0.18]), 0.04, 0.02, 'leafLight', { group: 'antLeaf' + sx, rot: [0, 0, w * 2] });
  }

  // blossoms on the canopy (grow + glow with bloom)
  for (let i = 0; i < BLOSSOMS_CANOPY.length; i++) {
    const p = BLOSSOMS_CANOPY[i];
    const open = i < 8 ? 1 : Math.max(0, Math.min(1, bloom * 2.2 - (i - 8) * 0.07));
    const r = (0.04 + bloom * 0.035) * open;
    if (r < 0.022) continue;
    const m = bloom > 0.45 ? (i % 3 === 2 ? 'blossomW' : 'bloomGlow') : i % 3 === 2 ? 'blossomW' : 'blossom';
    const pp: V3 = [p[0] * CS, p[1] * CS + 0.02 + bloom * 0.03, p[2] * CS];
    b.sphere('head', pp, r, m, { group: 'bl' + (i % 3) });
    if (bloom > 0.45 && i % 2 === 0) b.sphere('head', [pp[0], pp[1] + r * 0.5, pp[2] + r * 0.5], r * 0.42, 'pollen', { group: 'pollen' });
  }
  // drifting petals (special / victory)
  const petals = ctx.fx.petals ?? 0;
  if (petals > 0) {
    for (let i = 0; i < 10; i++) {
      const ph = rnd(i + 90);
      const u = (t * (ctx.anim === 'victory' ? 1 : 1.6) + ph) % 1;
      const ang = (ph * 6.28 + u * 3.2) ;
      const rad = 0.55 + rnd(i + 120) * 0.45;
      const y = 2.75 - u * 1.9;
      const r = 0.038 * Math.min(1, petals * 1.5) * Math.sin(Math.min(1, u * 1.2) * Math.PI) + 0.012;
      if (r < 0.025) continue;
      b.sphere('petalRoot', [Math.cos(ang) * rad, y, Math.sin(ang) * rad * 0.8], r, i % 3 === 0 ? 'blossomW' : 'bloomGlow', { group: 'petal' + i });
    }
  }

  // ---------------- arms (branch arms, root fingers)
  for (const sd of ['R', 'L'] as const) {
    const sx = sd === 'R' ? -1 : 1;
    // mossy shoulder pad with blossoms + sprouting twig
    b.ellip('shoulder' + sd, [sx * 0.02, 0.07, -0.01], [0.21, 0.15, 0.2], 'moss', { group: 'shMoss' + sd, k: 0.05 });
    b.ellip('shoulder' + sd, [sx * -0.06, 0.02, 0.02], [0.18, 0.12, 0.18], 'bark', { group: 'shMoss' + sd, k: 0.05 });
    const flowers: V3[] = [[sx * 0.06, 0.2, 0.09], [sx * -0.07, 0.21, -0.05], [sx * 0.18, 0.13, -0.02], [sx * 0.08, 0.17, -0.14]];
    flowers.forEach((f, i) => {
      const r = 0.052 + bloom * 0.025;
      b.sphere('shoulder' + sd, f, r, bloom > 0.45 ? 'bloomGlow' : i % 2 === 1 ? 'blossomW' : 'blossom', { group: 'shFl' + sd + i });
    });
    b.sphere('shoulder' + sd, [sx * 0.06, 0.22, 0.1], 0.022 + bloom * 0.012, 'pollen', { group: 'shPol' + sd });
    b.cone('shoulder' + sd, [sx * 0.1, 0.12, -0.08], [sx * 0.2, 0.4, -0.12], 0.04, 0.025, 'bark', { group: 'shTwig' + sd, k: 0.02 });
    b.cone('shoulder' + sd, [sx * 0.2, 0.4, -0.12], [sx * 0.3, 0.5, -0.1], 0.045, 0.02, 'leafLight', { group: 'shTwigLeaf' + sd, rot: [0, 0, sx * S(t + 0.4) * 6 * rustle] });
    // upper arm: gnarled branch
    b.cone('arm' + sd, [0, -0.02, 0], [0, -0.42, 0], 0.13, 0.105, 'bark', { group: 'arm' + sd, k: 0.06 });
    b.sphere('arm' + sd, [sx * 0.05, -0.2, 0.06], 0.07, 'bark', { group: 'arm' + sd, k: 0.05 });
    // forearm: thick, club-like
    b.cone('elbow' + sd, [0, 0, 0], [0, -0.36, 0.01], 0.115, 0.15, 'bark', { group: 'fore' + sd, k: 0.06 });
    b.sphere('elbow' + sd, [0, 0, 0], 0.12, 'barkDark', { group: 'elbowKnot' + sd });
    // twig off the forearm
    b.cone('elbow' + sd, [sx * 0.1, -0.12, -0.02], [sx * 0.3, -0.04, -0.06], 0.04, 0.025, 'bark', { group: 'foreTwig' + sd, k: 0.02 });
    b.cone('elbow' + sd, [sx * 0.3, -0.04, -0.06], [sx * 0.42, 0.04, -0.06], 0.045, 0.02, 'leaf', { group: 'foreLeaf' + sd });
    // fist knot + root fingers
    b.sphere('hand' + sd, [0, -0.05, 0.01], 0.15, 'bark', { group: 'hand' + sd, k: 0.04 });
    const fingers: [number, number][] = [[-0.09, 0.07], [-0.02, 0.1], [0.06, 0.08], [0.11, -0.02]];
    fingers.forEach(([fx, fz], i) => {
      const len = 0.24 + rnd(i + 50) * 0.09;
      b.cone('hand' + sd, [fx * -sx, -0.12, fz], [fx * 2.3 * -sx, -0.12 - len, fz * 2.2], 0.052, 0.028, 'root', { group: 'hand' + sd, k: 0.03 });
    });
    // thumb root
    b.cone('hand' + sd, [sx * 0.08, -0.06, 0.08], [sx * 0.1, -0.2, 0.2], 0.045, 0.026, 'root', { group: 'hand' + sd, k: 0.03 });
  }

  // ---------------- legs: stumpy root legs
  for (const sd of ['R', 'L'] as const) {
    const sx = sd === 'R' ? -1 : 1;
    b.cone('thigh' + sd, [0, 0.02, 0], [0, -0.35, 0], 0.17, 0.15, 'bark', { group: 'leg' + sd, k: 0.06 });
    b.cone('knee' + sd, [0, 0, 0], [0, -0.3, 0], 0.15, 0.19, 'bark', { group: 'leg' + sd, k: 0.06 });
    b.sphere('knee' + sd, [0, 0, 0.06], 0.1, 'barkDark', { group: 'kneeKnot' + sd });
    // root foot: splayed roots
    b.ellip('foot' + sd, [0, 0.0, 0.03], [0.2, 0.1, 0.22], 'root', { group: 'foot' + sd, k: 0.06 });
    const toes: [number, number][] = [[-0.6, 1], [0, 1], [0.6, 1], [sx * 1.3, 0.2], [-sx * 0.2, -1]];
    toes.forEach(([a, f], i) => {
      const ang = Math.atan2(a, f);
      const len = 0.18 + rnd(i + 70) * 0.08;
      const dx = Math.sin(ang), dz = Math.cos(ang);
      b.cone('foot' + sd, [dx * 0.1, -0.01, dz * 0.12 + 0.03], [dx * (0.12 + len), -0.07, dz * (0.14 + len) + 0.03], 0.06, 0.03, 'root', { group: 'foot' + sd, k: 0.04 });
    });
    // moss on the knee
    b.ellip('knee' + sd, [sx * 0.04, 0.06, 0.02], [0.12, 0.06, 0.12], 'moss', { group: 'kneeMoss' + sd, k: 0.03 });
  }
}

// ---------------------------------------------------------------- animation
type P3 = [number, number, number];
const rest: Pose = {
  spine: [4, 0, 0],
  chest: [6, 0, 0],
  neck: [0, 0, 0],
  head: [-6, 0, 0],
  armR: [-6, 0, -10],
  armL: [-6, 0, 10],
  elbowR: [-18, 0, 0],
  elbowL: [-18, 0, 0],
  handR: [-10, 0, 0],
  handL: [-10, 0, 0],
  thighR: [-4, 0, -4],
  thighL: [4, 0, 4],
  kneeR: [6, 0, 0],
  kneeL: [4, 0, 0],
  footR: [-2, 0, 0],
  footL: [-6, 0, 0],
};

function idle(t: number): Pose {
  const s = S(t), c = C(t);
  return addPose(rest, {
    _root: [0, -0.015 * (1 - c) * 0.5, 0],
    hips: [0, 0, 2 * s],
    spine: [2.5 * c, 0, -3 * s],
    chest: [2 * c, 3 * s, -1.5 * s],
    head: [-3 * c, 5 * S(t + 0.2), 3 * S(t - 0.1)],
    armR: [4 * S(t + 0.1), 0, -3 * c],
    armL: [4 * S(t + 0.6), 0, 3 * c],
    elbowR: [-3 * S(t + 0.2), 0, 0],
    elbowL: [-3 * S(t + 0.7), 0, 0],
    thighR: [0, 0, -2 * s],
    thighL: [0, 0, -2 * s],
  });
}

function run(t: number): Pose {
  // heavy lumbering stomp: big sideways rock, low lift, weight drop on each footfall
  const s = S(t), c = C(t);
  const s2 = Math.abs(s);
  const drop = Math.pow(1 - s2, 3); // 1 at footfall
  return addPose(rest, {
    _root: [0.03 * s, 0.05 * s2 - 0.05 * drop - 0.02, 0],
    hips: [0, 10 * s, 6 * s],
    spine: [10, -6 * s, -6 * s],
    chest: [4 + 3 * drop, -8 * s, -4 * s],
    head: [-10 - 3 * drop, 8 * s, 6 * s],
    thighR: [-24 * s - 4, 0, -6],
    thighL: [24 * s - 4, 0, 6],
    kneeR: [Math.max(0, 42 * -c) + 8 + 10 * drop, 0, 0],
    kneeL: [Math.max(0, 42 * c) + 8 + 10 * drop, 0, 0],
    footR: [-10 * s - 4, 0, 0],
    footL: [10 * s - 4, 0, 0],
    armR: [30 * s - 6, 0, -14 - 4 * drop],
    armL: [-30 * s - 6, 0, 14 + 4 * drop],
    elbowR: [-24 - 14 * Math.max(0, -s), 0, 0],
    elbowL: [-24 - 14 * Math.max(0, s), 0, 0],
  });
}

const atkWind: Pose = addPose(rest, {
  _root: [0, 0.07, -0.08],
  hips: [0, -10, 0],
  spine: [-12, -16, 6],
  chest: [-10, -14, 4],
  head: [-6, 18, 0],
  armR: [-172, 10, -20],
  elbowR: [-6, 0, 0],
  handR: [0, 0, 0],
  armL: [-24, 0, 34],
  elbowL: [-40, 0, 0],
  thighR: [10, 0, -6],
  thighL: [-18, 0, 6],
  kneeL: [12, 0, 0],
  kneeR: [4, 0, 0],
});
const atkSlam: Pose = addPose(rest, {
  _root: [0, -0.18, 0.12],
  hips: [0, 12, 0],
  spine: [14, 16, -6],
  chest: [12, 12, -2],
  head: [-16, -16, 4],
  armR: [-42, 0, -22],
  elbowR: [-4, 0, 0],
  handR: [-30, 0, 0],
  armL: [14, 0, 34],
  elbowL: [-30, 0, 0],
  thighR: [-36, 0, -10],
  kneeR: [52, 0, 0],
  footR: [-14, 0, 0],
  thighL: [16, 0, 10],
  kneeL: [36, 0, 0],
  footL: [-24, 0, 0],
});

const castRaise: Pose = addPose(rest, {
  _root: [0, 0.09, -0.05],
  spine: [-14, 0, 0],
  chest: [-10, 0, 0],
  head: [-18, 0, 0],
  armR: [-165, 0, -22],
  elbowR: [-26, 0, 0],
  handR: [-20, 0, 0],
  armL: [-165, 0, 22],
  elbowL: [-26, 0, 0],
  handL: [-20, 0, 0],
  thighR: [0, 0, -8],
  thighL: [0, 0, 8],
});
const castPlunge: Pose = addPose(rest, {
  _root: [0, -0.3, 0.06],
  spine: [18, 0, 0],
  chest: [12, 0, 0],
  head: [-24, 0, 0],
  armR: [-36, 0, -16],
  elbowR: [-4, 0, 0],
  handR: [-10, 0, 0],
  armL: [-36, 0, 16],
  elbowL: [-4, 0, 0],
  handL: [-10, 0, 0],
  thighR: [-44, 0, -14],
  kneeR: [76, 0, 0],
  footR: [-28, 0, 0],
  thighL: [-44, 0, 14],
  kneeL: [76, 0, 0],
  footL: [-28, 0, 0],
});

const spGather: Pose = addPose(rest, {
  _root: [0, -0.16, 0],
  spine: [10, 0, 0],
  chest: [8, 0, 0],
  head: [-8, 0, 0],
  armR: [-50, 30, 20],
  elbowR: [-70, 0, 0],
  armL: [-50, -30, -20],
  elbowL: [-70, 0, 0],
  thighR: [-14, 0, -8],
  kneeR: [30, 0, 0],
  thighL: [-14, 0, 8],
  kneeL: [30, 0, 0],
  footR: [-14, 0, 0],
  footL: [-14, 0, 0],
});
const spRise: Pose = addPose(rest, {
  _root: [0, 0.1, 0],
  spine: [-14, 0, 0],
  chest: [-12, 0, 0],
  head: [-26, 0, 0],
  armR: [-150, 0, -48],
  elbowR: [-8, 0, 0],
  handR: [-30, 0, 0],
  armL: [-150, 0, 48],
  elbowL: [-8, 0, 0],
  handL: [-30, 0, 0],
  thighR: [4, 0, -8],
  thighL: [4, 0, 8],
  kneeR: [-6, 0, 0],
  kneeL: [-6, 0, 0],
});

function hit(t: number): Pose {
  const k = Math.sin(Math.min(1, t * 1.3) * Math.PI) * (1 - t * 0.3);
  return addPose(rest, {
    _root: [0, -0.02 * k, -0.06 * k],
    spine: [-10 * k, 0, 4 * k],
    chest: [-8 * k, 6 * k, 0],
    head: [-14 * k, -8 * k, 6 * k],
    armR: [-16 * k, 0, -22 * k],
    armL: [-16 * k, 0, 22 * k],
    elbowR: [-20 * k, 0, 0],
    elbowL: [-20 * k, 0, 0],
    kneeR: [8 * k, 0, 0],
    kneeL: [12 * k, 0, 0],
  });
}

function death(t: number): Pose {
  // shudder, knees buckle, slump forward and settle into the earth
  const a = Math.min(1, t / 0.35);
  const bb = Math.max(0, (t - 0.3) / 0.7);
  const ea = easeOut(a);
  const eb = bb * bb * (3 - 2 * bb);
  const shake = t < 0.35 ? S(t * 6) * 3 * (1 - a) : 0;
  return addPose(rest, {
    _root: [0, -0.1 * ea - 0.4 * eb, -0.04 * ea + 0.1 * eb],
    _rootRot: [18 * eb, 0, 4 * eb],
    spine: [-10 * ea + 24 * eb + shake, 0, shake],
    chest: [-8 * ea + 18 * eb, 0, -shake],
    head: [-20 * ea + 46 * eb, 10 * eb, 10 * eb],
    armR: [-20 * ea + 10 * eb, 0, -30 * ea + 18 * eb],
    armL: [-20 * ea + 4 * eb, 0, 30 * ea - 10 * eb],
    elbowR: [-20 * ea + 6 * eb, 0, 0],
    elbowL: [-20 * ea + 6 * eb, 0, 0],
    thighR: [-20 * ea - 60 * eb, 0, -6],
    kneeR: [30 * ea + 90 * eb, 0, 0],
    footR: [-10 * ea - 20 * eb, 0, 0],
    thighL: [-10 * ea - 70 * eb, 0, 8],
    kneeL: [20 * ea + 100 * eb, 0, 0],
    footL: [-10 * ea - 30 * eb, 0, 0],
  });
}

function victory(t: number): Pose {
  const s = S(t), c = C(t);
  return addPose(rest, {
    _root: [0, 0.02 + 0.02 * s, 0],
    spine: [-10, 0, 2 * s],
    chest: [-8, 4 * s, 0],
    head: [-22 + 3 * c, 6 * s, 0],
    armR: [-160 + 6 * s, 0, -30 - 4 * c],
    elbowR: [-20 - 6 * c, 0, 0],
    handR: [-30, 0, 0],
    armL: [-160 - 6 * s, 0, 30 + 4 * c],
    elbowL: [-20 + 6 * c, 0, 0],
    handL: [-30, 0, 0],
  });
}

const anims: HeroArt['anims'] = {
  idle: { frames: 8, loop: true, pose: idle },
  run: { frames: 8, loop: true, pose: run },
  attack: {
    frames: 8,
    loop: false,
    pose: track([
      { t: 0, p: idle(0) },
      { t: 0.36, p: atkWind, e: easeOut },
      { t: 0.56, p: atkSlam, e: easeIn },
      { t: 0.78, p: addPose(atkSlam, { _root: [0, 0.02, 0], spine: [-4, 0, 0] }) },
      { t: 1, p: idle(0) },
    ]),
  },
  cast: {
    frames: 10,
    loop: false,
    pose: track([
      { t: 0, p: idle(0) },
      { t: 0.34, p: castRaise, e: easeOut },
      { t: 0.55, p: castPlunge, e: easeIn },
      { t: 0.8, p: addPose(castPlunge, { _root: [0, 0.02, 0] }) },
      { t: 1, p: idle(0) },
    ]),
  },
  special: {
    frames: 12,
    loop: false,
    pose: track([
      { t: 0, p: idle(0) },
      { t: 0.36, p: spGather, e: easeOut },
      { t: 0.5, p: addPose(lerpPose(spGather, spRise, 0.45), { _root: [0, 0.04, 0] }), e: easeIn },
      { t: 0.63, p: addPose(spRise, { _root: [0, 0.03, 0], armR: [-6, 0, -6], armL: [-6, 0, 6], head: [-4, 0, 0] }), e: easeOut },
      { t: 0.85, p: addPose(spRise, { _root: [0, 0.02, 0], armR: [6, 0, 4], armL: [6, 0, -4], head: [4, 0, 0] }) },
      { t: 1, p: addPose(spRise, { _root: [0, -0.04, 0], armR: [16, 0, 8], armL: [16, 0, -8], head: [8, 0, 0], spine: [6, 0, 0] }) },
    ]),
  },
  hit: { frames: 4, loop: false, pose: hit },
  death: { frames: 10, loop: false, pose: death },
  victory: { frames: 8, loop: true, pose: victory },
};

export function fxFor(anim: string, t: number): Record<string, number> {
  if (anim === 'special') {
    const bloom = t < 0.45 ? 0 : Math.min(1, (t - 0.45) / 0.17);
    return { bloom, rustle: 1 + bloom * 2, sway: t > 0.5 && t < 0.8 ? 0.5 : 0, petals: bloom };
  }
  if (anim === 'victory') return { bloom: 0.6, rustle: 1.5, petals: 0.7 };
  if (anim === 'run') return { rustle: 2, sway: 0.4 };
  if (anim === 'attack') return { sway: t > 0.45 && t < 0.75 ? 0.6 : t < 0.4 ? -0.3 : 0 };
  if (anim === 'cast') return { sway: t > 0.45 && t < 0.8 ? 0.7 : 0 };
  if (anim === 'death') return { dead: t, sway: 0.3 };
  if (anim === 'hit') return { sway: -0.5 };
  return {};
}

const oakheart: HeroArt = {
  id: 'oakheart',
  rig,
  materials,
  anims,
  build,
  cell: { w: 144, h: 150, ax: 72, ay: 108 },
  ppu: 30,
  portrait: { center: [0, 1.82, 0.12], ppu: 54 },
  fxFor,
  points: (b) => ({ tip: b.pt('handR', [0, -0.18, 0.04]) }),
};
export default oakheart;
void (null as unknown as P3);
