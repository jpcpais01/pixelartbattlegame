/**
 * Astra Starweaver — Arcanist / Oracle, cosmic. An ethereal celestial mage
 * who floats above the ground: a long hooded star-cloak of indigo and violet
 * with a glowing golden rim, silver-white hair, a circlet with a star gem,
 * a crescent-moon staff, and three golden-white star orbs orbiting her.
 */
import { ramp, hex } from '../color';
import { type HeroArt, type BuildCtx, humanoidRig, hitPose, addPose, track, pat, S, C } from '../kit';
import { Builder, type Pose, type Rig } from '../sdf';
import type { V3 } from '../mat';
import { easeOut, easeIn, clamp, smooth } from '../mat';

const rig: Rig = {
  ...humanoidRig({ hip: 0.7, shoulder: 0.2, neck: 0.09, arm: 0.95 }),
  // orbit centre for the star orbs: follows the root (hover), not the body's lean
  orbC: { parent: null, offset: [0, 1.05, 0] },
};

const starCloth = (base: number) => (lx: number, ly: number, lz: number) => pat.sparkle(34, 0.955, 2.2)(lx, ly, lz) + pat.mottle(6, base)(lx, ly, lz);

const materials: HeroArt['materials'] = {
  robe: { ramp: [hex('#5a4a9a'), hex('#8a7cc4'), hex('#b8b0e2'), hex('#dcd8f4'), hex('#f6f4ff')], sheen: 0.75, pattern: (x, y, z) => pat.mottle(7, 0.2)(x, y, z) + pat.sparkle(30, 0.965, 1.5)(x, y, z), outline: hex('#2a1c5a') },
  cloak: { ramp: [hex('#0f0a30'), hex('#1a1450'), hex('#271e70'), hex('#3a2f92'), hex('#5e50b8')], sheen: 0.85, pattern: starCloth(0.25) },
  cloakIn: { ramp: [hex('#24104a'), hex('#3a1a6e'), hex('#55278e'), hex('#7440ae'), hex('#9a6ccc')], sheen: 0.8, pattern: pat.sparkle(30, 0.96, 2) },
  rim: { ramp: [hex('#b07a2a'), hex('#e8b048'), hex('#ffd36a'), hex('#ffe9a8'), hex('#fff8e0')], emissive: 1, flat: 3 },
  robeV: { ramp: [hex('#2a1260'), hex('#46208e'), hex('#6a3cb8'), hex('#9068d4'), hex('#b898ea')], sheen: 0.8, pattern: starCloth(0.2) },
  gold: { ramp: ramp('#e2b04e', { shift: 18 }), metal: 1 },
  silver: { ramp: [hex('#4a4e78'), hex('#7a80aa'), hex('#aab2d4'), hex('#d4daf0'), hex('#f4f6ff')], metal: 0.8 },
  skin: { ramp: [hex('#b07a9a'), hex('#d8a8b8'), hex('#f2d2d4'), hex('#fbe6e4'), hex('#fff6f2')], sheen: 0.7, outline: hex('#3a1c4a') },
  hair: { ramp: [hex('#7a7ea8'), hex('#a8acd0'), hex('#cfd2ec'), hex('#eceefc'), hex('#ffffff')], sheen: 0.75, pattern: pat.grain(24, 0.6) },
  eye: { ramp: [hex('#1e1440'), hex('#2a1c5a'), hex('#3a2a78'), hex('#4c3a92'), hex('#6a58b0')], flat: 1 },
  gem: { ramp: ramp('#9fe4ff', { shift: 8 }), emissive: 1, flat: 4 },
  moon: { ramp: [hex('#d09a3a'), hex('#f0c050'), hex('#ffe07a'), hex('#fff0b0'), hex('#fffbe8')], emissive: 1, sheen: 0.6 },
  orb: { ramp: [hex('#e0a030'), hex('#ffcc55'), hex('#ffe9a0'), hex('#fff8dc'), hex('#ffffff')], emissive: 1, sheen: 0.5 },
  orbDim: { ramp: ramp('#8a7a5a', { shift: 6 }), sheen: 0.6 },
  starCore: { ramp: ramp('#ffffff', { shift: 0 }), emissive: 1, flat: 4 },
};

// ---------------------------------------------------------------- orbs
const TAU = Math.PI * 2;
/** orb centres (orbC space) per anim + t; also merged-star strength */
function orbState(anim: string, t: number): { p: V3[]; star: number; dim: number } {
  const orbit = (ang: number, R: number, h: number, i: number, tilt = 0.22): V3 => {
    const a = ang + (i / 3) * TAU;
    return [Math.cos(a) * R, h + Math.sin(a) * R * tilt + 0.05 * Math.sin(a * 2 + i), Math.sin(a) * R];
  };
  const p: V3[] = [];
  let star = 0, dim = 0;
  for (let i = 0; i < 3; i++) {
    if (anim === 'idle' || anim === 'victory') p.push(orbit(TAU * t, 0.5, 0.05 + 0.04 * S(t + i / 3), i));
    else if (anim === 'run') p.push(addV(orbit(TAU * t, 0.46, 0.08, i), [0, 0, -0.15]));
    else if (anim === 'attack') {
      const push = Math.sin(clamp((t - 0.35) / 0.4) * Math.PI);
      p.push(addV(orbit(TAU * (t * 0.6), 0.5 + push * 0.12, 0.05, i), [0, 0.04 * push, 0.12 * push]));
    } else if (anim === 'cast') {
      const e = Math.sin(clamp(t / 0.9) * Math.PI) ** 0.7; // expand to t=0.5 then return
      p.push(orbit(TAU * (t * 0.9), 0.5 + e * 0.5, 0.05 + e * 0.25, i, 0.3));
    } else if (anim === 'special') {
      const target: V3 = [0, 1.32, 0.06];
      if (t < 0.3) p.push(orbit(TAU * t * 1.6, 0.5 + t * 0.4, 0.05 + t * 0.8, i));
      else {
        const u = smooth(clamp((t - 0.3) / 0.3));
        const o = orbit(TAU * (0.48 + (t - 0.3) * 2.4), (0.62 - 0.62 * u), 0.29 + (target[1] - 0.29) * u, i);
        p.push([o[0], o[1], o[2] + target[2] * u]);
      }
      star = t < 0.5 ? 0 : clamp((t - 0.5) / 0.12) * (t > 0.92 ? 0.85 : 1);
    } else if (anim === 'hit') {
      const k = Math.sin(Math.min(1, t * 1.3) * Math.PI);
      p.push(orbit(TAU * t * 0.3 + 0.4, 0.5 + 0.18 * k, 0.05 - 0.05 * k, i));
    } else if (anim === 'death') {
      const u = clamp(t / 0.7);
      const o = orbit(TAU * (t * 0.5), 0.5 + 0.2 * u, 0.05, i);
      const fall = easeIn(u);
      p.push([o[0], o[1] + (-0.78 - o[1]) * fall + 0.06 * Math.sin(u * Math.PI) , o[2]]);
      dim = clamp((t - 0.55) / 0.3);
    } else p.push(orbit(TAU * t, 0.5, 0.05, i));
  }
  return { p, star, dim };
}
function addV(a: V3, b: V3): V3 {
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
}

function build(b: Builder, ctx: BuildCtx) {
  const t = ctx.t;
  const cloth = ctx.fx.cloth ?? 0.1; // cloak trail
  const lift = ctx.fx.lift ?? 0; // robe flutter upward
  const robeLen = ctx.fx.robeLen ?? 1;
  const sway = S(t) * 3;

  // ---------------- robe body
  b.ellip('hips', [0, 0.02, 0], [0.15, 0.12, 0.12], 'robe', { group: 'body', k: 0.05 });
  b.ellip('spine', [0, 0.06, 0], [0.14, 0.14, 0.11], 'robe', { group: 'body', k: 0.05 });
  b.ellip('chest', [0, 0.05, 0.0], [0.18, 0.17, 0.13], 'robe', { group: 'body', k: 0.04 });
  // gold sash + star clasp
  b.torus('spine', [0, 0.02, 0], 0.14, 0.025, 'gold', { group: 'sash', scale: [1, 1, 0.82] });
  b.sphere('chest', [0, 0.16, 0.14], 0.035, 'gem', { group: 'clasp' });
  // flowing skirt: cone flaring down from the hips, trailing back with motion
  const skirtTilt = 6 + cloth * 26 + sway * 0.6 - lift * 10;
  const skL = 0.62 * robeLen;
  const hemR = 0.3 + lift * 0.06;
  b.cone('hips', [0, 0.0, 0], [0, -skL, -0.02], 0.15, hemR, 'robe', { group: 'skirt', k: 0.06, rot: [skirtTilt, 0, 0], scale: [1, 1, 0.92] });
  const f0 = 0.5;
  b.cone('hips', [0, -skL * f0, -0.01], [0, -skL, -0.02], 0.15 + (hemR - 0.15) * f0 + 0.006, hemR + 0.006, 'robeV', { group: 'skirtV', rot: [skirtTilt, 0, 0], scale: [1, 1, 0.92] });
  b.cone('hips', [0, -skL - 0.06, -0.02], [0, -skL - 0.32, -0.02], 0.26, 0.2, 'robeV', { group: 'skirtV', sub: true, k: 0.04, rot: [skirtTilt, 0, 0] });
  // inner hollow under the hem so it reads as cloth, plus the glowing hem
  b.cone('hips', [0, -skL - 0.06, -0.02], [0, -skL - 0.32, -0.02], 0.26, 0.2, 'robe', { group: 'skirt', sub: true, k: 0.04, rot: [skirtTilt, 0, 0] });
  b.torus('hips', [0, -skL + 0.02, -0.02], 0.285 + lift * 0.05, 0.026, 'rim', { group: 'hem', rot: [skirtTilt, 0, 0], scale: [1, 1, 0.92] });
  // little pointed feet peeking below the hem
  for (const sd of ['R', 'L'] as const) b.ellip('foot' + sd, [0, -0.03, 0.03], [0.045, 0.04, 0.08], 'silver', { group: 'foot' + sd, rot: [30, 0, 0] });

  // ---------------- cloak (hooded, trailing, star-lined)
  const cw = S(t + 0.15) * 3;
  b.ellip('chest', [0, 0.16, -0.02], [0.23, 0.1, 0.17], 'cloak', { group: 'capelet', k: 0.05 });
  b.torus('chest', [0, 0.11, 0.0], 0.2, 0.022, 'rim', { group: 'capeletRim', scale: [1.08, 1, 0.9] });
  const c1 = 14 + cloth * 22 + cw;
  const c2 = 18 + cloth * 52 + cw * 1.8;
  b.ellip('chest', [0, -0.16, -0.19], [0.25, 0.33, 0.035], 'cloak', { group: 'cloak', k: 0.06, rot: [c1, 0, 0] });
  const r2 = (c2 * Math.PI) / 180;
  const p2: V3 = [0, -0.62 - 0.05 * cloth, -0.27 - Math.sin(r2) * 0.32];
  b.ellip('chest', p2, [0.3, 0.32, 0.035], 'cloak', { group: 'cloak', k: 0.06, rot: [c2, 0, 0] });
  b.ellip('chest', [p2[0], p2[1] - Math.cos(r2) * 0.14, p2[2] - Math.sin(r2) * 0.14], [0.285, 0.19, 0.041], 'robeV', { group: 'cloakV', rot: [c2, 0, 0] });
  // lining (violet) on the inside face
  b.ellip('chest', [0, -0.18, -0.165], [0.22, 0.3, 0.025], 'cloakIn', { group: 'cloakIn', rot: [c1, 0, 0] });
  // golden rim at the trailing hem
  const hem: V3 = [0, p2[1] - Math.cos(r2) * 0.31, p2[2] - Math.sin(r2) * 0.31];
  b.ellip('chest', hem, [0.3, 0.035, 0.045], 'rim', { group: 'cloakRim', rot: [c2, 0, 0] });

  // ---------------- arms: bell sleeves
  for (const sd of ['R', 'L'] as const) {
    const sx = sd === 'R' ? -1 : 1;
    b.ellip('shoulder' + sd, [sx * 0.02, 0.02, 0], [0.09, 0.08, 0.09], 'cloak', { group: 'sh' + sd, k: 0.03 });
    b.cone('arm' + sd, [0, -0.02, 0], [0, -0.23, 0], 0.055, 0.06, 'robe', { group: 'arm' + sd, k: 0.03 });
    b.cone('elbow' + sd, [0, 0, 0], [0, -0.17, 0.0], 0.06, 0.1, 'robe', { group: 'sleeve' + sd, k: 0.03 });
    b.torus('elbow' + sd, [0, -0.17, 0], 0.095, 0.02, 'rim', { group: 'cuff' + sd });
    b.sphere('hand' + sd, [0, -0.01, 0.01], 0.048, 'skin', { group: 'hand' + sd });
  }

  // ---------------- head: hood, face, hair, circlet
  b.cone('neck', [0, -0.04, 0], [0, 0.06, 0], 0.05, 0.05, 'skin', { group: 'neck' });
  b.sphere('head', [0, 0.12, 0.03], 0.195, 'skin', { group: 'face', k: 0.03 });
  b.ellip('head', [0, 0.03, 0.06], [0.13, 0.1, 0.12], 'skin', { group: 'face', k: 0.05 });
  for (const sx of [-1, 1]) {
    b.ellip('head', [sx * 0.074, 0.105, 0.198], [0.03, 0.048, 0.02], 'eye', { group: 'eyes' });
    b.sphere('head', [sx * 0.066, 0.122, 0.212], 0.012, 'starCore', { group: 'eyeHi' });
  }
  // hair: bangs + long front locks + flowing back hair
  b.ellip('head', [0, 0.25, 0.07], [0.17, 0.065, 0.12], 'hair', { group: 'hair', k: 0.04 });
  b.ellip('head', [0.08, 0.22, 0.15], [0.07, 0.05, 0.05], 'hair', { group: 'hair', k: 0.04, rot: [0, 0, 24] });
  const hs = S(t + 0.3) * 0.02 + cloth * 0.03;
  for (const sx of [-1, 1]) {
    b.cone('head', [sx * 0.14, 0.14, 0.06], [sx * 0.16, -0.12, 0.08 - hs], 0.06, 0.05, 'hair', { group: 'lock' + sx, k: 0.03 });
    b.cone('head', [sx * 0.16, -0.12, 0.08 - hs], [sx * 0.15, -0.3, 0.05 - hs * 2], 0.05, 0.028, 'hair', { group: 'lock' + sx, k: 0.03 });
  }
  b.cone('chest', [0, 0.3, -0.18], [0, -0.1, -0.27 - cloth * 0.1], 0.13, 0.1, 'hair', { group: 'backHair', k: 0.05 });
  b.cone('chest', [0, -0.1, -0.27 - cloth * 0.1], [0, -0.42, -0.3 - cloth * 0.25], 0.1, 0.03, 'hair', { group: 'backHair', k: 0.05 });
  // circlet + star gem
  b.torus('head', [0, 0.22, 0.0], 0.185, 0.018, 'gold', { group: 'circlet', rot: [-16, 0, 0] });
  b.sphere('head', [0, 0.25, 0.19], 0.038, 'gem', { group: 'gem' });
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU;
    b.cone('head', [0, 0.25, 0.195], [Math.cos(a) * 0.07, 0.25 + Math.sin(a) * 0.07, 0.195], 0.018, 0.006, 'gem', { group: 'gem' });
  }
  // hood: a shell over the head, opened at the front, with a glowing rim
  b.sphere('head', [0, 0.16, -0.04], 0.245, 'cloak', { group: 'hood', k: 0.03 });
  b.cone('head', [0, 0.28, -0.17], [0, 0.22 - cloth * 0.05, -0.42 - cloth * 0.06], 0.12, 0.035, 'cloak', { group: 'hood', k: 0.08 });
  b.sphere('head', [0, 0.1, 0.21], 0.215, 'cloak', { group: 'hood', sub: true, k: 0.03 });
  b.torus('head', [0, 0.124, 0.111], 0.19, 0.024, 'rim', { group: 'hoodRim', rot: [103.5, 0, 0] });

  // ---------------- crescent-moon staff (right hand, shaft along hand +z)
  b.cone('handR', [0, -0.01, -0.45], [0, -0.01, 1.1], 0.032, 0.03, 'silver', { group: 'shaft', k: 0.01 });
  b.sphere('handR', [0, -0.01, -0.47], 0.05, 'gold', { group: 'pommel' });
  b.cyl('handR', [0, -0.01, 0.1], 0.045, 0.06, 0.01, 'gold', { group: 'grip', rot: [90, 0, 0] });
  b.cone('handR', [0, -0.01, 1.02], [0, -0.01, 1.13], 0.035, 0.055, 'gold', { group: 'collar', k: 0.01 });
  // crescent: a disc in the hand's xz plane, carved by an offset disc (horns point up the staff)
  b.cyl('handR', [0, -0.01, 1.28], 0.18, 0.035, 0.02, 'moon', { group: 'moon' });
  b.cyl('handR', [0.075, -0.01, 1.33], 0.155, 0.08, 0.0, 'moon', { group: 'moon', sub: true, k: 0.01 });
  // floating star gem cradled by the crescent
  const pulse = ctx.fx.staffGlow ?? 0;
  b.sphere('handR', [0.07, -0.01, 1.3 + 0.02 * S(t)], 0.045 + pulse * 0.03, 'orb', { group: 'staffStar' });

  // ---------------- star orbs
  const os = orbState(ctx.anim, t);
  const orbM = os.dim > 0.5 ? 'orbDim' : 'orb';
  os.p.forEach((p, i) => {
    if (os.star >= 0.99) return;
    const r = 0.065 * (1 - os.star * 0.5) * (1 - os.dim * 0.3);
    b.sphere('orbC', p, r, orbM, { group: 'orb' + i });
    if (os.dim < 0.5) {
      // tiny cross glint so the orbs read as stars
      b.cone('orbC', [p[0], p[1] - r * 1.9, p[2]], [p[0], p[1] + r * 1.9, p[2]], 0.018, 0.018, 'orb', { group: 'orb' + i, k: 0.02 });
    }
  });
  if (os.star > 0) {
    const c: V3 = [0, 1.32, 0.06];
    const s = os.star;
    const tw = 1 + 0.12 * S(t * 3);
    b.sphere('orbC', c, 0.15 * s, 'orb', { group: 'bigStar', k: 0.04 });
    b.sphere('orbC', c, 0.09 * s, 'starCore', { group: 'bigStarCore' });
    const dirs: V3[] = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
    dirs.forEach((d) => b.cone('orbC', c, [c[0] + d[0] * 0.5 * s * tw, c[1] + d[1] * 0.5 * s * tw, c[2] + d[2] * 0.5 * s * tw], 0.08 * s, 0.012, 'orb', { group: 'bigStar', k: 0.04 }));
    const dg = 0.26 * s / tw;
    for (const [x, y] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) b.cone('orbC', c, [c[0] + x * dg, c[1] + y * dg, c[2]], 0.045 * s, 0.01, 'orb', { group: 'bigStar', k: 0.04 });
  }
}

// ---------------------------------------------------------------- pose solving (staff orientation)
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
function descend(p: Pose, vars: { j: string; c: number }[], cost: (q: Pose) => number): Pose {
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
          arr[v.c] = old + sgn * step;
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
/** orient handR so the staff (+z) points along dir, its x axis facing `side` (crescent plane) */
function aim(p: Pose, dir: V3, side: V3 = [1, 0, 0]): Pose {
  const d = norm3(dir);
  const u = norm3(side);
  return descend(p, [{ j: 'handR', c: 0 }, { j: 'handR', c: 1 }, { j: 'handR', c: 2 }], (q) => {
    const b = bld(q);
    const z = norm3(axisOf(b, 'handR', [0, 0, 1]));
    const x = norm3(axisOf(b, 'handR', [1, 0, 0]));
    const ez = (z[0] - d[0]) ** 2 + (z[1] - d[1]) ** 2 + (z[2] - d[2]) ** 2;
    const xu = x[0] * u[0] + x[1] * u[1] + x[2] * u[2];
    return ez * 10 + (1 - Math.abs(xu)) * 0.4;
  });
}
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
const HOVER = 0.3;
const floatLegs: Pose = {
  thighR: [-8, 0, -3],
  kneeR: [28, 0, 0],
  footR: [30, 0, 0],
  thighL: [-16, 0, 4],
  kneeL: [40, 0, 0],
  footL: [34, 0, 0],
};
const staffArm: Pose = { armR: [-4, 0, -34], elbowR: [-58, 0, 0] };
const UP: V3 = [-0.12, 1, 0.06];

function idleBase(t: number): Pose {
  const s = S(t), c = C(t);
  return addPose(floatLegs, {
    _root: [0, HOVER + 0.035 * s, 0],
    spine: [2 * c, 0, 1.5 * s],
    chest: [1.5 * c, 0, -1 * s],
    head: [-3 * c, 4, 4 + 2 * s],
    armL: [-8 + 3 * s, 0, 20 + 3 * c],
    elbowL: [-34 - 4 * s, 0, 0],
    handL: [0, 0, 10],
    kneeR: [3 * c, 0, 0],
    kneeL: [-3 * c, 0, 0],
  });
}
const idleT = memo((t) => aim(addPose(idleBase(t), staffArm, { armR: [2 * S(t), 0, 0] }), UP));

const anims: HeroArt['anims'] = {
  idle: { frames: 8, loop: true, pose: idleT },
  run: {
    frames: 8,
    loop: true,
    pose: memo((t) => {
      const s = S(t);
      return aim(
        addPose(floatLegs, {
          _root: [0, HOVER + 0.05 + 0.03 * S(t * 2), 0],
          spine: [11, 0, 2 * s],
          chest: [4, 0, 0],
          head: [-22, 0, 0],
          thighR: [20, 0, 0],
          thighL: [14, 0, 0],
          kneeR: [30, 0, 0],
          kneeL: [30, 0, 0],
          armR: [10, 0, -18],
          elbowR: [-60, 0, 0],
          armL: [24 + 4 * s, 0, 24],
          elbowL: [-20, 0, 0],
        }),
        [0.1, 0.55, -0.85],
      );
    }),
  },
  // flick the staff forward: a star bolt leaves the crescent at t=0.5
  attack: {
    frames: 8,
    loop: false,
    pose: memo((t) => {
      const wind = aim(addPose(idleBase(0), { _root: [0, 0.03, -0.03], spine: [-8, 14, 0], chest: [-6, 10, 0], head: [-4, -14, 0], armR: [-100, 0, -24], elbowR: [-60, 0, 0], armL: [-20, 0, 40], elbowL: [-30, 0, 0] }), [-0.25, 0.85, -0.45]);
      const flick = aim(addPose(idleBase(0), { _root: [0, -0.02, 0.06], spine: [12, -10, 0], chest: [8, -8, 0], head: [-8, 8, 0], armR: [-80, 0, -10], elbowR: [-10, 0, 0], armL: [10, 0, 36], elbowL: [-40, 0, 0] }), [0.0, 0.55, 1]);
      return track([
        { t: 0, p: idleT(0) },
        { t: 0.36, p: wind, e: easeOut },
        { t: 0.55, p: flick, e: easeIn },
        { t: 0.75, p: addPose(flick, { armR: [6, 0, 0], _root: [0, 0.01, -0.02] }) },
        { t: 1, p: idleT(0) },
      ])(t);
    }),
  },
  // Starlight Embrace: arms open wide, gentle rise, orbs expand
  cast: {
    frames: 10,
    loop: false,
    pose: memo((t) => {
      const gather = aim(addPose(idleBase(0), { _root: [0, -0.04, 0], spine: [8, 0, 0], chest: [6, 0, 0], head: [10, 0, 0], armR: [-40, 30, 10], elbowR: [-90, 0, 0], armL: [-40, -30, -10], elbowL: [-90, 0, 0] }), [0.3, 0.9, 0.2]);
      const open = aim(addPose(idleBase(0), { _root: [0, 0.14, 0], spine: [-10, 0, 0], chest: [-8, 0, 0], head: [-16, 0, 0], armR: [-30, 0, -70], elbowR: [-10, 0, 0], armL: [-30, 0, 70], elbowL: [-10, 0, 0], thighR: [10, 0, 0], thighL: [10, 0, 0] }), [-0.35, 0.9, 0.2]);
      return track([
        { t: 0, p: idleT(0) },
        { t: 0.32, p: gather, e: easeOut },
        { t: 0.55, p: open, e: easeOut },
        { t: 0.8, p: addPose(open, { _root: [0, 0.02, 0], armR: [6, 0, 6], armL: [6, 0, -6] }) },
        { t: 1, p: idleT(0) },
      ])(t);
    }),
  },
  // Supernova: ascend, arms raised, orbs converge into one star above her head
  special: {
    frames: 12,
    loop: false,
    pose: memo((t) => {
      const crouch = aim(addPose(idleBase(0), { _root: [0, -0.05, 0], spine: [14, 0, 0], chest: [10, 0, 0], head: [16, 0, 0], armR: [-20, 0, -30], elbowR: [-80, 0, 0], armL: [-10, 0, 40], elbowL: [-40, 0, 0], thighR: [-20, 0, 0], kneeR: [60, 0, 0], thighL: [-24, 0, 0], kneeL: [60, 0, 0] }), [0.1, 0.9, 0.3]);
      const rise = aim(addPose(idleBase(0), { _root: [0, 0.42, 0], spine: [-14, 0, 0], chest: [-10, 0, 0], head: [-30, 0, 0], armR: [-150, 0, -42], elbowR: [-14, 0, 0], armL: [-150, 0, 42], elbowL: [-14, 0, 0], thighR: [14, 0, 0], thighL: [8, 0, 0], kneeR: [16, 0, 0], kneeL: [30, 0, 0], footR: [40, 0, 0], footL: [40, 0, 0] }), [-0.45, 0.9, -0.05]);
      return track([
        { t: 0, p: idleT(0) },
        { t: 0.3, p: crouch, e: easeOut },
        { t: 0.62, p: rise, e: (x) => smooth(x) },
        { t: 0.85, p: addPose(rise, { _root: [0, 0.03, 0] }) },
        { t: 1, p: addPose(rise, { _root: [0, -0.06, 0], head: [10, 0, 0], armR: [20, 0, 8], armL: [20, 0, -8] }) },
      ])(t);
    }),
  },
  hit: {
    frames: 4,
    loop: false,
    pose: memo((t) => aim(addPose(hitPose(t), floatLegs, staffArm, { _root: [0, HOVER, 0] }), [-0.2, 1, -0.2])),
  },
  // the hover fails: she sinks to the ground and folds into her robe
  death: {
    frames: 10,
    loop: false,
    pose: memo((t) => {
      const a = easeOut(clamp(t / 0.35));
      const bb = smooth(clamp((t - 0.3) / 0.7));
      const p = addPose(floatLegs, {
        _root: [0.0, HOVER + 0.05 * a - (HOVER + 0.47) * bb, -0.04 * a + 0.05 * bb],
        _rootRot: [8 * bb, 0, 10 * bb],
        spine: [-12 * a + 34 * bb, 0, 6 * bb],
        chest: [-8 * a + 20 * bb, 0, 0],
        head: [-22 * a + 40 * bb, 0, 16 * bb],
        armR: [-30 * a + 34 * bb, 0, -30 * a + 20 * bb],
        elbowR: [-30, 0, 0],
        armL: [-30 * a + 30 * bb, 0, 40 * a - 26 * bb],
        elbowL: [-20 - 20 * bb, 0, 0],
        thighR: [-60 * bb, 0, 0],
        kneeR: [80 * bb, 0, 0],
        thighL: [-50 * bb, 0, 0],
        kneeL: [80 * bb, 0, 0],
      });
      return aim(p, [-0.3 - 0.6 * bb, 1 - 1.1 * bb, 0.1 + 0.3 * bb]);
    }),
  },
  // serene spin
  victory: {
    frames: 8,
    loop: true,
    pose: memo((t) =>
      aim(
        addPose(idleBase(t), {
          _root: [0, 0.08 + 0.03 * S(t * 2), 0],
          _rootRot: [0, 360 * (t - 0.25), 0],
          spine: [-6, 0, 0],
          head: [-18, 0, 0],
          armR: [-30, 0, -46],
          elbowR: [-20, 0, 0],
          armL: [-40, 0, 60],
          elbowL: [-10, 0, 0],
          thighR: [10, 0, 0],
        }),
        [-0.4, 0.9, 0.1],
      ),
    ),
  },
};

export function fxFor(anim: string, t: number): Record<string, number> {
  if (anim === 'run') return { cloth: 0.95, lift: 0.2 };
  if (anim === 'attack') return { cloth: t > 0.45 && t < 0.8 ? 0.5 : 0.2, staffGlow: t > 0.3 && t < 0.62 ? 1 : 0 };
  if (anim === 'cast') return { cloth: t > 0.35 ? 0.4 : 0.15, lift: t > 0.4 && t < 0.85 ? 0.6 : 0.1 };
  if (anim === 'special') return { cloth: t > 0.45 ? 0.5 : 0.15, lift: t > 0.45 ? 1 : 0, staffGlow: t > 0.5 ? 1 : 0 };
  if (anim === 'death') return { cloth: 0.1, robeLen: 1 - 0.35 * clamp((t - 0.3) / 0.6) };
  if (anim === 'victory') return { cloth: 0.35, lift: 0.3 };
  if (anim === 'hit') return { cloth: 0.4 };
  return { cloth: 0.12 + 0.04 * S(t) };
}

const astra: HeroArt = {
  id: 'astra',
  rig,
  materials,
  anims,
  build,
  cell: { w: 128, h: 150, ax: 64, ay: 112 },
  ppu: 30,
  portrait: { center: [0, 1.62, 0.05], ppu: 74 },
  fxFor,
  points: (b, ctx) => {
    const os = orbState(ctx.anim, ctx.t);
    const star = os.star >= 0.99;
    const c: V3 = [0, 1.32, 0.06];
    return {
      tip: b.pt('handR', [0.03, -0.01, 1.3]),
      orb0: b.pt('orbC', star ? c : os.p[0]),
      orb1: b.pt('orbC', star ? c : os.p[1]),
      orb2: b.pt('orbC', star ? c : os.p[2]),
    };
  },
};
export default astra;
