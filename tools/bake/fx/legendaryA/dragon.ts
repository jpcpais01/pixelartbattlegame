/**
 * The Covenant Wyrm: an ancient obsidian-crimson dragon for Dragon's Covenant.
 * Long horned head with a glowing furnace maw, an S-curved spiked neck, barrel
 * chest with molten seams, vast scalloped bat-wings on three-finger spars, a
 * long spiked tail ending in a blade-spade. Baked side-on (facing +x, 35 deg
 * camera) in four actions: fly (wing beat), breath (glide, jaw open, neck
 * down), roar (rearing, wings flared) and dive (wings swept).
 * Anchor = body centre.
 */
import { hex } from '../../color';
import { Builder, render, type Material, type Rig, type Pose, type PrimOpts } from '../../sdf';
import { vnoise, pat } from '../../kit';
import type { V3 } from '../../mat';
import { trim, type Trimmed } from './pack';

const rig: Rig = {
  root: { parent: null, offset: [0, 0, 0] },
  chest: { parent: 'root', offset: [0, 0.05, 0.7] },
  neck1: { parent: 'chest', offset: [0, 0.18, 0.55] },
  neck2: { parent: 'neck1', offset: [0, 0, 0.42] },
  neck3: { parent: 'neck2', offset: [0, 0, 0.4] },
  neck4: { parent: 'neck3', offset: [0, 0, 0.38] },
  head: { parent: 'neck4', offset: [0, 0, 0.36] },
  jaw: { parent: 'head', offset: [0, -0.13, 0.0] },
  hips: { parent: 'root', offset: [0, 0, -0.8] },
  tail1: { parent: 'hips', offset: [0, 0, -0.55] },
  tail2: { parent: 'tail1', offset: [0, 0, -0.46] },
  tail3: { parent: 'tail2', offset: [0, 0, -0.46] },
  tail4: { parent: 'tail3', offset: [0, 0, -0.45] },
  tail5: { parent: 'tail4', offset: [0, 0, -0.43] },
  tail6: { parent: 'tail5', offset: [0, 0, -0.41] },
  tail7: { parent: 'tail6', offset: [0, 0, -0.39] },
  tail8: { parent: 'tail7', offset: [0, 0, -0.37] },
  shoulderL: { parent: 'chest', offset: [0.36, 0.3, 0.0] },
  elbowL: { parent: 'shoulderL', offset: [1.3, 0, 0] },
  wristL: { parent: 'elbowL', offset: [1.2, 0, 0] },
  shoulderR: { parent: 'chest', offset: [-0.36, 0.3, 0.0] },
  elbowR: { parent: 'shoulderR', offset: [-1.3, 0, 0] },
  wristR: { parent: 'elbowR', offset: [-1.2, 0, 0] },
  armFL: { parent: 'chest', offset: [0.3, -0.3, 0.15] },
  armFR: { parent: 'chest', offset: [-0.3, -0.3, 0.15] },
  legHL: { parent: 'hips', offset: [0.32, -0.15, 0.1] },
  legHR: { parent: 'hips', offset: [-0.32, -0.15, 0.1] },
};

// ------------------------------------------------------------------ materials
const scaleTex = (lx: number, ly: number, lz: number) => {
  const v = vnoise(lx * 7, ly * 7, lz * 7);
  const s = vnoise(lx * 16 + 3, ly * 16, lz * 16);
  return (v > 0.64 ? 0.5 : v < 0.28 ? -0.4 : 0) + (s > 0.78 ? -0.6 : 0);
};
const veins = (lx: number, ly: number, lz: number) => {
  const w = lz * 4.2 + (vnoise(lx * 2.5, ly, lz * 2.5) - 0.5) * 0.9;
  const f = w - Math.floor(w);
  const m = vnoise(lx * 5 + 9, ly * 5, lz * 5);
  return (f < 0.09 ? -1.2 : 0) + (m > 0.68 ? 0.4 : m < 0.25 ? -0.35 : 0);
};
const plates = (lx: number, ly: number, lz: number) => {
  const v = lz * 9;
  const f = v - Math.floor(v);
  return f < 0.2 ? -0.9 : 0;
};

const materials: Record<string, Material> = {
  scale: { ramp: [hex('#0a0610'), hex('#1c1220'), hex('#34202e'), hex('#523038'), hex('#7c4a44')], sheen: 0.95, metal: 0.35, pattern: scaleTex },
  scaleDark: { ramp: [hex('#07040a'), hex('#120a14'), hex('#22141e'), hex('#382028'), hex('#583430')], sheen: 0.9, pattern: pat.mottle(12, 0.4) },
  belly: { ramp: [hex('#3a140e'), hex('#7a2c14'), hex('#b8561e'), hex('#e08a34'), hex('#f6c26a')], sheen: 0.9, pattern: plates },
  membrane: { ramp: [hex('#12030a'), hex('#32081a'), hex('#5c1020'), hex('#8c222a'), hex('#c44a34')], sheen: 0.85, pattern: veins },
  horn: { ramp: [hex('#3a2a26'), hex('#7a6450'), hex('#b8a07a'), hex('#e2d0a4'), hex('#fff2d0')], sheen: 0.9, pattern: pat.bands(9, 0.6, 2) },
  spike: { ramp: [hex('#0e070c'), hex('#22121a'), hex('#3c1e22'), hex('#5e3028'), hex('#8a4a30')], sheen: 0.9 },
  claw: { ramp: [hex('#1a1214'), hex('#3a2a26'), hex('#6a5444'), hex('#a08a6a'), hex('#d8c4a0')], sheen: 0.9 },
  tooth: { ramp: [hex('#6a5a4a'), hex('#a8987a'), hex('#e0d4b8'), hex('#f6eedc'), hex('#ffffff')], sheen: 0.7 },
  eye: { ramp: [hex('#ff9a10'), hex('#ffc030'), hex('#ffe070'), hex('#fff4b0'), hex('#ffffff')], emissive: 1, flat: 3 },
  maw: { ramp: [hex('#c02808'), hex('#ff5a10'), hex('#ff9a28'), hex('#ffd060'), hex('#fff2b0')], emissive: 1, flat: 3 },
  ember: { ramp: [hex('#a02008'), hex('#e0400c'), hex('#ff7a1a'), hex('#ffb040'), hex('#ffe08a')], emissive: 1, flat: 2 },
};
const matNames = Object.keys(materials);
const mats = matNames.map((m) => materials[m]);

// ------------------------------------------------------------------ build
interface DF { jaw: number; glow: number }

function wing(b: Builder, s: 1 | -1) {
  const sh = s > 0 ? 'shoulderL' : 'shoulderR', el = s > 0 ? 'elbowL' : 'elbowR', wr = s > 0 ? 'wristL' : 'wristR';
  const g = s > 0 ? 'wingL' : 'wingR';
  const m = s > 0 ? 'memL' : 'memR';
  // bones
  b.cone(sh, [0, 0, 0], [s * 1.3, 0, 0], 0.16, 0.1, 'scale', { group: g, k: 0.06 });
  b.cone(el, [0, 0, 0], [s * 1.2, 0, 0], 0.1, 0.07, 'scale', { group: g, k: 0.05 });
  b.sphere(el, [0, 0, 0], 0.11, 'scale', { group: g, k: 0.05 });
  // thumb claw at the wrist + elbow spur
  b.cone(wr, [0, 0.02, 0], [s * 0.12, 0.08, 0.32], 0.06, 0.008, 'claw', { group: g + 'c' });
  b.cone(el, [0, 0.06, 0], [-s * 0.05, 0.3, -0.12], 0.06, 0.008, 'spike', { group: g + 'sp' });
  // fingers fanning back (angle from +x toward -z)
  const F = [12, 40, 72, 106];
  const FL = [2.15, 2.25, 1.95, 1.5];
  const tips: V3[] = [];
  for (let i = 0; i < F.length; i++) {
    const a = (F[i] * Math.PI) / 180;
    const tip: V3 = [s * Math.cos(a) * FL[i], 0, -Math.sin(a) * FL[i]];
    tips.push(tip);
    b.cone(wr, [0, 0, 0], tip, 0.06, 0.014, 'scale', { group: g + 'f' + i, k: 0.0 });
  }
  // membrane panels between fingers (thin ellipsoids converging at the wrist; tapering ends scallop the trailing edge)
  for (let i = 0; i < F.length - 1; i++) {
    const a0 = F[i], a1 = F[i + 1];
    const am = ((a0 + a1) / 2) * (Math.PI / 180);
    const L = (FL[i] + FL[i + 1]) / 2;
    const half = ((a1 - a0) * Math.PI) / 360;
    const rr = (L / 2) * Math.sin(half) * 1.32;
    const ry = (s > 0 ? 1 : -1) * ((a0 + a1) / 2);
    const cx = s * Math.cos(am) * L * 0.5, cz = -Math.sin(am) * L * 0.5;
    b.ellip(wr, [cx, -0.01, cz], [L * 0.52, 0.022, rr], 'membrane', { group: m, rot: [0, s > 0 ? ry : 180 + ry, 0], k: 0.04 });
  }
  // inner membrane from the last finger / forearm back to the flank
  b.ellip(el, [s * 0.5, -0.02, -0.85], [1.0, 0.022, 0.95], 'membrane', { group: m, k: 0.06 });
  b.ellip(sh, [s * 0.75, -0.02, -0.75], [0.85, 0.022, 0.8], 'membrane', { group: m, k: 0.06 });
  // scallop cuts on the trailing edge between the inner panels
  b.sphere(el, [s * 0.95, 0, -1.95], 0.42, 'membrane', { group: m, sub: true });
  b.sphere(sh, [s * 0.8, 0, -1.72], 0.32, 'membrane', { group: m, sub: true });
}

function build(b: Builder, f: DF) {
  // ---- body
  b.ellip('root', [0, 0.04, 0.25], [0.64, 0.58, 0.9], 'scale', { group: 'body', k: 0.18 });
  b.ellip('chest', [0, 0.1, 0.16], [0.74, 0.68, 0.7], 'scale', { group: 'body', k: 0.18 });
  b.ellip('hips', [0, 0.02, 0.15], [0.52, 0.48, 0.62], 'scale', { group: 'body', k: 0.18 });
  // belly plates
  b.ellip('root', [0, -0.22, 0.25], [0.44, 0.34, 0.95], 'belly', { group: 'body', k: 0.12 });
  b.ellip('chest', [0, -0.18, 0.15], [0.46, 0.38, 0.55], 'belly', { group: 'body', k: 0.12 });
  // molten seams on the flanks (furnace within)
  for (const s of [-1, 1]) {
    for (let i = 0; i < 3; i++) b.ellip('root', [s * 0.47, -0.02 - i * 0.07, 0.55 - i * 0.32], [0.05, 0.03, 0.2], 'ember', { group: 'seam' + s + i, rot: [0, s * 12, s * 25] });
  }
  // ---- neck
  const NECK = ['neck1', 'neck2', 'neck3', 'neck4'];
  const NR = [0.44, 0.38, 0.33, 0.29, 0.26];
  const NL = [0.42, 0.4, 0.38, 0.34];
  NECK.forEach((j, i) => {
    b.cone(j, [0, 0, -0.05], [0, 0, NL[i] + 0.05], NR[i], NR[i + 1], 'scale', { group: 'body', k: 0.14 });
    b.ellip(j, [0, -NR[i] * 0.45, NL[i] * 0.5], [NR[i] * 0.7, NR[i] * 0.5, NL[i] * 0.6], 'belly', { group: 'body', k: 0.08 });
    // dorsal spikes
    b.cone(j, [0, NR[i] * 0.85, 0.1], [0, NR[i] * 0.85 + 0.26, -0.12], 0.07, 0.006, 'spike', { group: 'nsp' + i });
  });
  b.cone('chest', [0, 0.1, -0.3], [0, 0.92, -0.62], 0.1, 0.008, 'spike', { group: 'csp0' });
  b.cone('root', [0, 0.45, 0.1], [0, 0.95, -0.25], 0.1, 0.008, 'spike', { group: 'csp1' });
  b.cone('root', [0, 0.42, -0.45], [0, 0.85, -0.8], 0.09, 0.008, 'spike', { group: 'csp2' });
  b.cone('hips', [0, 0.38, 0.0], [0, 0.72, -0.32], 0.08, 0.008, 'spike', { group: 'csp3' });
  // ---- head (built at 1.3x: an ancient wyrm's skull is huge)
  const hs = 1.3;
  const sv = (v: V3): V3 => [v[0] * hs, v[1] * hs, v[2] * hs];
  const hb = {
    ellip: (j: string, p: V3, r: V3, m: string, o?: PrimOpts) => b.ellip(j, sv(p), sv(r), m, o),
    cone: (j: string, p: V3, q: V3, ra: number, rb: number, m: string, o?: PrimOpts) => b.cone(j, sv(p), sv(q), ra * hs, rb * hs, m, o),
    sphere: (j: string, p: V3, r: number, m: string, o?: PrimOpts) => b.sphere(j, sv(p), r * hs, m, o),
  };
  const H = 'head';
  hb.ellip(H, [0, 0.06, 0.12], [0.27, 0.24, 0.32], 'scale', { group: 'head', k: 0.1 });
  hb.cone(H, [0, 0.04, 0.25], [0, 0.0, 0.88], 0.21, 0.12, 'scale', { group: 'head', k: 0.1, scale: [1, 0.78, 1] });
  // brow ridges
  for (const s of [-1, 1]) hb.ellip(H, [s * 0.15, 0.2, 0.3], [0.1, 0.06, 0.2], 'scaleDark', { group: 'head', rot: [8, s * 10, s * -15], k: 0.06 });
  // nostrils (carved)
  for (const s of [-1, 1]) hb.sphere(H, [s * 0.07, 0.07, 0.86], 0.04, 'scale', { group: 'head', sub: true, k: 0.02 });
  // eyes
  for (const s of [-1, 1]) hb.ellip(H, [s * 0.19, 0.13, 0.33], [0.045, 0.035, 0.07], 'eye', { group: 'eye' + s, rot: [0, s * 20, 0] });
  // great swept horns
  for (const s of [-1, 1]) {
    const P: V3[] = [[s * 0.14, 0.22, 0.05], [s * 0.26, 0.38, -0.3], [s * 0.32, 0.4, -0.72], [s * 0.3, 0.3, -1.05], [s * 0.26, 0.14, -1.25]];
    const RR = [0.085, 0.07, 0.05, 0.03, 0.006];
    for (let i = 0; i < P.length - 1; i++) hb.cone(H, P[i], P[i + 1], RR[i], RR[i + 1], 'horn', { group: 'horn' + s, k: 0.03 });
    // lesser horns
    hb.cone(H, [s * 0.22, 0.04, 0.0], [s * 0.42, 0.0, -0.36], 0.06, 0.006, 'horn', { group: 'hornb' + s });
    hb.cone(H, [s * 0.2, -0.06, 0.12], [s * 0.36, -0.14, -0.18], 0.045, 0.005, 'horn', { group: 'hornc' + s });
    // upper teeth along the snout
    for (let i = 0; i < 4; i++) {
      const z = 0.48 + i * 0.11;
      hb.cone(H, [s * (0.12 - i * 0.012), -0.07, z], [s * (0.12 - i * 0.012), -0.17 - (i === 0 ? 0.05 : 0), z + 0.01], 0.022, 0.004, 'tooth', { group: 'teeth' });
    }
  }
  // glowing throat / maw (visible when the jaw opens)
  hb.ellip(H, [0, -0.1, 0.45], [0.13, 0.07, 0.32], f.glow > 0 ? 'maw' : 'scaleDark', { group: 'maw' });
  // jaw
  const J = 'jaw';
  hb.cone(J, [0, 0, 0.12], [0, -0.03, 0.8], 0.16, 0.08, 'scale', { group: 'jaw', k: 0.06, scale: [1, 0.55, 1] });
  hb.ellip(J, [0, -0.05, 0.3], [0.13, 0.06, 0.32], 'belly', { group: 'jaw', k: 0.05 });
  for (const s of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const z = 0.45 + i * 0.12;
      hb.cone(J, [s * (0.08 - i * 0.01), 0.03, z], [s * (0.08 - i * 0.01), 0.13, z + 0.01], 0.02, 0.004, 'tooth', { group: 'teethL' });
    }
    // chin spikes
    hb.cone(J, [s * 0.08, -0.04, 0.1], [s * 0.16, -0.2, -0.12], 0.04, 0.005, 'horn', { group: 'chin' + s });
  }
  // ---- tail
  const TR = [0.44, 0.38, 0.32, 0.26, 0.2, 0.15, 0.11, 0.075, 0.045];
  for (let i = 1; i <= 8; i++) {
    const j = 'tail' + i;
    const len = [0.46, 0.46, 0.45, 0.43, 0.41, 0.39, 0.37, 0.35][i - 1];
    b.cone(j, [0, 0, 0.06], [0, 0, -len - 0.02], TR[i - 1], TR[i], 'scale', { group: 'body', k: 0.1 });
    if (i < 7) b.cone(j, [0, TR[i - 1] * 0.85, -0.05], [0, TR[i - 1] * 0.85 + 0.2 - i * 0.015, -0.3], 0.06, 0.005, 'spike', { group: 'tsp' + i });
  }
  // blade-spade
  b.ellip('tail8', [0, 0, -0.62], [0.26, 0.035, 0.34], 'scaleDark', { group: 'spade', k: 0.05 });
  b.cone('tail8', [0, 0, -0.9], [0, 0, -1.12], 0.06, 0.005, 'spike', { group: 'spade', k: 0.03 });
  for (const s of [-1, 1]) b.cone('tail8', [s * 0.18, 0, -0.6], [s * 0.42, 0, -0.5], 0.05, 0.005, 'spike', { group: 'spade' + s });
  // ---- wings
  wing(b, 1);
  wing(b, -1);
  // ---- tucked legs
  for (const s of [-1, 1]) {
    const fa = s > 0 ? 'armFL' : 'armFR', hl = s > 0 ? 'legHL' : 'legHR';
    b.cone(fa, [0, 0, 0], [s * 0.06, -0.3, 0.22], 0.14, 0.09, 'scale', { group: 'fleg' + s, k: 0.04 });
    b.cone(fa, [s * 0.06, -0.3, 0.22], [s * 0.06, -0.42, -0.08], 0.09, 0.07, 'scale', { group: 'fleg' + s, k: 0.04 });
    for (let c = -1; c <= 1; c++) b.cone(fa, [s * 0.06 + c * 0.05, -0.44, -0.08], [s * 0.06 + c * 0.07, -0.52, -0.2], 0.03, 0.004, 'claw', { group: 'fclaw' + s });
    b.ellip(hl, [0, -0.05, 0.0], [0.2, 0.3, 0.3], 'scale', { group: 'hleg' + s, k: 0.06 });
    b.cone(hl, [0, -0.25, -0.05], [s * 0.03, -0.35, -0.5], 0.1, 0.06, 'scale', { group: 'hleg' + s, k: 0.05 });
    for (let c = -1; c <= 1; c++) b.cone(hl, [s * 0.03 + c * 0.05, -0.35, -0.5], [s * 0.03 + c * 0.07, -0.38, -0.7], 0.03, 0.004, 'claw', { group: 'hclaw' + s });
  }
}

// ------------------------------------------------------------------ poses
const S = (t: number) => Math.sin(t * Math.PI * 2);
const C = (t: number) => Math.cos(t * Math.PI * 2);

function tailWave(t: number, amp: number, lift = 0): Pose {
  const p: Pose = {};
  for (let i = 1; i <= 8; i++) p['tail' + i] = [lift + 3 * S(t - i * 0.09), amp * S(t - i * 0.1), 0];
  return p;
}

const NECK_BASE: Pose = { neck1: [-34, 0, 0], neck2: [-8, 0, 0], neck3: [12, 0, 0], neck4: [16, 0, 0], head: [22, 0, 0] };

function wingPose(up: number, sweep: number, fold: number, whip: number): Pose {
  // up: shoulder raise (deg); sweep: backward sweep; fold: elbow fold back; whip: wrist lag
  return {
    shoulderL: [0, sweep, up], shoulderR: [0, -sweep, -up],
    elbowL: [0, fold, -up * 0.25 + whip], elbowR: [0, -fold, up * 0.25 - whip],
    wristL: [0, fold * 0.6, whip * 1.2], wristR: [0, -fold * 0.6, -whip * 1.2],
  };
}

function merge(...ps: Pose[]): Pose {
  const o: Pose = {};
  for (const p of ps) for (const [k, v] of Object.entries(p)) {
    if (!v) continue;
    const c = o[k];
    o[k] = c ? [c[0] + v[0], c[1] + v[1], c[2] + v[2]] : [v[0], v[1], v[2]];
  }
  return o;
}

interface Anim { frames: number; pose: (t: number) => Pose; fx: (t: number) => DF }
const ANIMS: Record<string, Anim> = {
  fly: {
    frames: 8,
    pose: (t) => {
      const fl = C(t); // +1 top of upstroke .. -1 bottom of downstroke
      const up = 12 + 42 * fl;
      const fold = 28 * Math.max(0, S(t)); // folding while rising
      return merge(NECK_BASE, wingPose(up, 6 + 8 * Math.max(0, S(t)), fold, -18 * S(t)), tailWave(t, 7, 2), {
        _root: [0, -0.12 * fl, 0], _rootRot: [-4 + 3 * fl, 0, 0],
        neck1: [3 * fl, 0, 0], head: [-3 * fl, 0, 0], jaw: [4, 0, 0],
      });
    },
    fx: () => ({ jaw: 0, glow: 0 }),
  },
  breath: {
    frames: 6,
    pose: (t) => {
      const fl = C(t);
      return merge(wingPose(4 + 5 * fl, 12, 6, -4 * S(t)), tailWave(t, 5, 3), {
        _root: [0, -0.04 * fl, 0], _rootRot: [10, 0, 0],
        neck1: [-26, 0, 0], neck2: [8, 0, 0], neck3: [18, 0, 0], neck4: [20, 0, 0], head: [30 + 2 * S(t * 2), 0, 0], jaw: [38 + 4 * S(t * 2), 0, 0],
      });
    },
    fx: () => ({ jaw: 1, glow: 1 }),
  },
  roar: {
    frames: 4,
    pose: (t) => {
      const fl = C(t);
      return merge(wingPose(58 + 6 * fl, -14, 0, 10), tailWave(t, 9, -6), {
        _root: [0, 0.05 * fl, 0], _rootRot: [-24, 0, 0],
        neck1: [-50, 0, 0], neck2: [-16, 0, 0], neck3: [0, 0, 0], neck4: [14, 0, 0], head: [34, 0, 0], jaw: [46 + 3 * S(t), 0, 0],
      });
    },
    fx: () => ({ jaw: 1, glow: 1 }),
  },
  dive: {
    frames: 2,
    pose: (t) => merge(NECK_BASE, wingPose(28 + 4 * C(t), 46, 34, -10), tailWave(t, 3, 4), { _rootRot: [26, 0, 0], neck1: [10, 0, 0], head: [-12, 0, 0], jaw: [6, 0, 0] }),
    fx: () => ({ jaw: 0, glow: 0 }),
  },
};

export function bakeDragon(only?: string[], scale = 0.95): Trimmed[] {
  const W = 360, H = 340, ax = 180, ay = 180;
  const out: Trimmed[] = [];
  for (const [name, a] of Object.entries(ANIMS)) {
    if (only && only.length && !only.includes(name)) continue;
    for (let f = 0; f < a.frames; f++) {
      const t = f / a.frames;
      const b = new Builder(rig, a.pose(t), 90, matNames, scale);
      build(b, a.fx(t));
      const t0 = Date.now();
      const fr = render(b, mats, { pitch: 35, ppu: 30, w: W, h: H, ax, ay });
      out.push(trim(`${name}${f}`, fr, ax, ay));
      console.log(`  dragon ${name}${f} ${Date.now() - t0}ms`);
    }
  }
  return out;
}
