/**
 * Garrick Dawnshield — Ironclad / Blademaster. A sun-sworn paladin in steel
 * plate with a winged great-helm, royal-blue tabard and cape, a kite shield
 * bearing a radiant sun and a rune-etched longsword.
 */
import { ramp, hex } from '../color';
import { type HeroArt, humanoidRig, idlePose, runPose, hitPose, deathPose, addPose, track, pat, S } from '../kit';
import type { Builder } from '../sdf';
import { easeOut, easeIn } from '../mat';

const rig = humanoidRig({ hip: 0.68, shoulder: 0.25 });

const materials: HeroArt['materials'] = {
  steel: { ramp: ramp('#6a7898', { shift: 16 }), metal: 0.9, pattern: pat.mottle(9, 0.25) },
  steelDark: { ramp: ramp('#4d5878', { shift: 14 }), metal: 0.5 },
  gold: { ramp: ramp('#e0a83a', { shift: 18 }), metal: 1 },
  tabard: { ramp: ramp('#2a40a0', { shift: 10 }), sheen: 0.85, pattern: pat.bands(9, 0.6, 1) },
  cape: { ramp: ramp('#22328a', { shift: 12 }), sheen: 0.8, pattern: pat.bands(7, 0.7, 0) },
  capeIn: { ramp: ramp('#9c2236', { shift: 10 }), sheen: 0.8 },
  leather: { ramp: ramp('#7a4a2c'), sheen: 0.8 },
  plume: { ramp: ramp('#e2e8f0', { shift: 8 }), sheen: 0.7, pattern: pat.grain(18, 0.7) },
  visor: { ramp: [hex('#0b0812'), hex('#120d1d'), hex('#1b1429'), hex('#251c36'), hex('#2f2443')], sheen: 0.3 },
  eye: { ramp: ramp('#ffd65a', { shift: 6 }), emissive: 1, flat: 4 },
  sun: { ramp: ramp('#ffc23d', { shift: 10 }), emissive: 0.85, metal: 0.4 },
  blade: { ramp: ramp('#b9c8e4', { shift: 18 }), metal: 1 },
  rune: { ramp: ramp('#ffd86b'), emissive: 1, flat: 3 },
};

function build(b: Builder, ctx: { anim: string; t: number; fx: Record<string, number> }) {
  const glow = ctx.fx.glow ?? 0;
  const cloth = ctx.fx.cloth ?? 0; // cape flare
  // --- pelvis + skirt
  b.ellip('hips', [0, 0.02, 0], [0.17, 0.12, 0.13], 'steelDark', { group: 'body', k: 0.04 });
  b.torus('hips', [0, 0.06, 0], 0.16, 0.035, 'leather', { group: 'belt', scale: [1, 1, 0.85] });
  b.sphere('hips', [0, 0.06, 0.15], 0.04, 'gold', { group: 'buckle' });
  // tabard front panel
  b.box('hips', [0, -0.16, 0.12], [0.11, 0.17, 0.02], 0.015, 'tabard', { group: 'tabard', rot: [8 - cloth * 10, 0, 0] });
  b.box('hips', [0, -0.16, -0.12], [0.12, 0.16, 0.02], 0.015, 'tabard', { group: 'tabardB', rot: [-8 + cloth * 10, 0, 0] });
  // --- torso
  b.ellip('spine', [0, 0.06, 0], [0.18, 0.15, 0.14], 'steelDark', { group: 'body', k: 0.05 });
  b.ellip('chest', [0, 0.06, 0.01], [0.25, 0.21, 0.18], 'steel', { group: 'chest', k: 0.03 });
  b.box('chest', [0, -0.04, 0.165], [0.1, 0.15, 0.025], 0.02, 'tabard', { group: 'tabardC', rot: [-6, 0, 0] });
  // sun emblem on chest
  b.cyl('chest', [0, 0.02, 0.19], 0.05, 0.012, 0.005, 'sun', { group: 'emblem', rot: [90, 0, 0] });
  b.torus('chest', [0, 0.11, 0.0], 0.2, 0.022, 'gold', { group: 'collar', scale: [1, 1, 0.85] });
  // gorget
  b.cyl('neck', [0, 0.0, 0], 0.09, 0.06, 0.03, 'steelDark', { group: 'body', k: 0.03 });

  // --- head: winged great-helm
  b.sphere('head', [0, 0.13, 0.0], 0.2, 'steel', { group: 'helm', k: 0.02 });
  b.cyl('head', [0, 0.02, 0.0], 0.185, 0.07, 0.04, 'steel', { group: 'helm', k: 0.05 });
  b.box('head', [0, 0.15, 0.175], [0.13, 0.026, 0.05], 0.012, 'visor', { group: 'visor' });
  b.box('head', [0, 0.06, 0.18], [0.025, 0.07, 0.04], 0.01, 'visor', { group: 'visor' });
  b.sphere('head', [-0.06, 0.15, 0.212], 0.021, 'eye', { group: 'eyes' });
  b.sphere('head', [0.06, 0.15, 0.212], 0.021, 'eye', { group: 'eyes' });
  b.box('head', [0, 0.27, 0.02], [0.03, 0.07, 0.19], 0.02, 'gold', { group: 'crest' });
  // wings
  for (const sx of [-1, 1]) {
    b.ellip('head', [sx * 0.2, 0.2, -0.04], [0.035, 0.13, 0.1], 'gold', { group: 'wing' + sx, rot: [-25, 0, sx * -28] });
    b.ellip('head', [sx * 0.24, 0.27, -0.1], [0.025, 0.1, 0.07], 'gold', { group: 'wing' + sx, rot: [-40, 0, sx * -40], k: 0.02 });
  }
  // plume
  const pw = S(ctx.t) * 4 + cloth * 12;
  b.cone('head', [0, 0.33, 0.0], [0, 0.36, -0.2], 0.06, 0.05, 'plume', { group: 'plume', k: 0.04, rot: [pw, 0, 0] });
  b.cone('head', [0, 0.36, -0.2], [0, 0.18, -0.4], 0.05, 0.02, 'plume', { group: 'plume', k: 0.04, rot: [pw * 1.6, 0, 0] });

  // --- arms
  for (const sd of ['R', 'L'] as const) {
    const sx = sd === 'R' ? -1 : 1;
    // pauldron
    b.ellip('shoulder' + sd, [sx * 0.04, 0.05, 0], [0.15, 0.12, 0.15], 'steel', { group: 'paul' + sd, rot: [0, 0, sx * 18] });
    b.torus('shoulder' + sd, [sx * 0.05, 0.0, 0], 0.13, 0.022, 'gold', { group: 'paulRim' + sd, rot: [0, 0, sx * 18] });
    b.cone('arm' + sd, [0, -0.02, 0], [0, -0.24, 0], 0.07, 0.062, 'steelDark', { group: 'arm' + sd, k: 0.03 });
    b.cone('elbow' + sd, [0, 0, 0], [0, -0.19, 0], 0.07, 0.08, 'steel', { group: 'gaunt' + sd, k: 0.02 });
    b.sphere('hand' + sd, [0, -0.02, 0.01], 0.07, 'steelDark', { group: 'hand' + sd });
  }

  // --- legs
  for (const sd of ['R', 'L'] as const) {
    b.cone('thigh' + sd, [0, 0, 0], [0, -0.3, 0], 0.09, 0.075, 'steelDark', { group: 'leg' + sd, k: 0.04 });
    b.sphere('knee' + sd, [0, 0, 0.03], 0.07, 'steel', { group: 'kneecap' + sd });
    b.cone('knee' + sd, [0, -0.02, 0], [0, -0.28, 0], 0.08, 0.075, 'steel', { group: 'greave' + sd, k: 0.03 });
    b.ellip('foot' + sd, [0, -0.02, 0.06], [0.08, 0.06, 0.13], 'steelDark', { group: 'boot' + sd, k: 0.03 });
  }

  // --- cape (two segments for drape)
  const sway = S(ctx.t) * 3;
  b.ellip('chest', [0, -0.12, -0.2], [0.25, 0.3, 0.035], 'cape', { group: 'cape', k: 0.06, rot: [12 + cloth * 18 + sway, 0, 0] });
  b.ellip('chest', [0, -0.5, -0.31 - cloth * 0.15], [0.27, 0.24, 0.035], 'cape', { group: 'cape', k: 0.06, rot: [20 + cloth * 40 + sway * 2, 0, 0] });

  // --- shield on left forearm (face points along forearm local -y side)
  b.box('elbowL', [0.04, -0.13, 0.0], [0.19, 0.03, 0.14], 0.03, 'steel', { group: 'shield', rot: [0, 0, 0] });
  b.cone('elbowL', [0.04, -0.13, -0.08], [0.04, -0.13, -0.4], 0.19, 0.03, 'steel', { group: 'shield', k: 0.04, scale: [1, 0.16, 1] });
  b.torus('elbowL', [0.04, -0.165, -0.04], 0.15, 0.018, 'gold', { group: 'shieldRim', rot: [90, 0, 0], scale: [1.05, 1, 1.5] });
  b.cyl('elbowL', [0.04, -0.175, -0.04], 0.075, 0.012, 0.006, 'sun', { group: 'shieldSun', rot: [0, 0, 0] });
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    b.cone('elbowL', [0.04 + Math.cos(a) * 0.07, -0.175, -0.04 + Math.sin(a) * 0.07], [0.04 + Math.cos(a) * 0.12, -0.175, -0.04 + Math.sin(a) * 0.12], 0.018, 0.004, 'sun', { group: 'shieldSun' });
  }

  // --- sword in right hand: blade along hand-local +z, angled slightly down
  b.cyl('handR', [0, -0.02, 0.0], 0.03, 0.08, 0.01, 'leather', { group: 'grip', rot: [90, 0, 0] });
  b.box('handR', [0, -0.02, 0.09], [0.13, 0.025, 0.028], 0.012, 'gold', { group: 'guard' });
  b.sphere('handR', [0, -0.02, -0.1], 0.04, 'gold', { group: 'pommel' });
  b.cone('handR', [0, -0.02, 0.1], [0, -0.05, 0.8], 0.06, 0.03, 'blade', { group: 'blade', scale: [1, 0.55, 1] });
  if (glow > 0) b.cone('handR', [0, -0.012, 0.16], [0, -0.05, 0.74], 0.014, 0.006, 'rune', { group: 'bladeRune' });
}

// ---------------------------------------------------------------- animation

const guard = {
  armL: [-40, -28, 8] as [number, number, number],
  elbowL: [-68, 0, 0] as [number, number, number],
  armR: [6, 0, -18] as [number, number, number],
  elbowR: [-38, 0, 0] as [number, number, number],
  handR: [55, 0, -10] as [number, number, number],
};

const anims: HeroArt['anims'] = {
  idle: {
    frames: 8,
    loop: true,
    pose: (t) => addPose(idlePose(t), guard, { thighR: [-6, 0, -4], thighL: [8, 0, 4], kneeL: [6, 0, 0] }),
  },
  run: {
    frames: 8,
    loop: true,
    pose: (t) => addPose(runPose(t, { arms: 0.35, lean: 1.2 }), guard),
  },
  attack: {
    frames: 8,
    loop: false,
    pose: track([
      { t: 0, p: addPose(idlePose(0), guard) },
      { t: 0.35, p: { _root: [0, 0, -0.03], spine: [-8, -25, 0], chest: [-6, -18, 0], head: [6, 20, 0], armR: [-165, 0, -30], elbowR: [-40, 0, 0], handR: [20, 0, 0], armL: [-30, 0, 25], elbowL: [-70, 0, 0], thighR: [10, 0, -4], thighL: [-14, 0, 4], kneeL: [10, 0, 0] }, e: easeOut },
      { t: 0.55, p: { _root: [0, -0.04, 0.1], spine: [20, 30, 0], chest: [12, 22, 0], head: [-10, -20, 0], armR: [-30, 0, 30], elbowR: [-10, 0, 0], handR: [-20, 0, 0], armL: [-10, 0, 30], elbowL: [-60, 0, 0], thighR: [-30, 0, -4], kneeR: [30, 0, 0], thighL: [20, 0, 4], kneeL: [20, 0, 0] }, e: easeIn },
      { t: 1, p: addPose(idlePose(0), guard) },
    ]),
  },
  // Bulwark Charge: shield thrust, low lunge
  cast: {
    frames: 10,
    loop: false,
    pose: track([
      { t: 0, p: addPose(idlePose(0), guard) },
      { t: 0.3, p: { _root: [0, -0.06, -0.05], spine: [10, 25, 0], chest: [8, 15, 0], armL: [-60, 30, 30], elbowL: [-80, 0, 0], armR: [20, 0, -30], elbowR: [-60, 0, 0], thighR: [20, 0, -6], kneeR: [30, 0, 0], thighL: [-20, 0, 6], kneeL: [40, 0, 0] }, e: easeOut },
      { t: 0.55, p: { _root: [0, -0.08, 0.22], spine: [28, -10, 0], chest: [10, -10, 0], head: [-18, 10, 0], armL: [-85, -10, 10], elbowL: [-30, 0, 0], armR: [30, 0, -35], elbowR: [-50, 0, 0], thighR: [-45, 0, -6], kneeR: [20, 0, 0], thighL: [40, 0, 6], kneeL: [50, 0, 0] }, e: easeIn },
      { t: 0.8, p: { _root: [0, -0.06, 0.18], spine: [22, -6, 0], chest: [8, -6, 0], head: [-14, 6, 0], armL: [-80, -10, 10], elbowL: [-40, 0, 0], armR: [20, 0, -30], elbowR: [-50, 0, 0], thighR: [-35, 0, -6], kneeR: [20, 0, 0], thighL: [30, 0, 6], kneeL: [40, 0, 0] } },
      { t: 1, p: addPose(idlePose(0), guard) },
    ]),
  },
  // Oathkeeper's Stand: raise sword to the sun, plunge it into the earth on one knee
  special: {
    frames: 12,
    loop: false,
    pose: track([
      { t: 0, p: addPose(idlePose(0), guard) },
      { t: 0.35, p: { _root: [0, 0.05, 0], spine: [-14, 0, 0], chest: [-10, 0, 0], head: [-25, 0, 0], armR: [-175, 0, -8], elbowR: [-5, 0, 0], handR: [-80, 0, 0], armL: [-20, 0, 40], elbowL: [-60, 0, 0], thighR: [0, 0, -6], thighL: [0, 0, 6] }, e: easeOut },
      { t: 0.5, p: { _root: [0, 0.07, 0], spine: [-16, 0, 0], chest: [-12, 0, 0], head: [-28, 0, 0], armR: [-178, 0, -6], elbowR: [-5, 0, 0], handR: [-85, 0, 0], armL: [-20, 0, 45], elbowL: [-60, 0, 0], thighR: [0, 0, -6], thighL: [0, 0, 6] } },
      { t: 0.68, p: { _root: [0, -0.3, 0.06], spine: [30, 0, 0], chest: [12, 0, 0], head: [-10, 0, 0], armR: [-70, 0, -4], elbowR: [-20, 0, 0], handR: [-100, 0, 0], armL: [-40, 0, 25], elbowL: [-70, 0, 0], thighR: [-90, 0, -6], kneeR: [90, 0, 0], thighL: [20, 0, 6], kneeL: [110, 0, 0] }, e: easeIn },
      { t: 1, p: { _root: [0, -0.3, 0.06], spine: [26, 0, 0], chest: [10, 0, 0], head: [-14, 0, 0], armR: [-68, 0, -4], elbowR: [-20, 0, 0], handR: [-100, 0, 0], armL: [-40, 0, 25], elbowL: [-70, 0, 0], thighR: [-90, 0, -6], kneeR: [90, 0, 0], thighL: [20, 0, 6], kneeL: [110, 0, 0] } },
    ]),
  },
  hit: { frames: 4, loop: false, pose: (t) => addPose(hitPose(t), { armL: [-30, 0, 10], elbowL: [-60, 0, 0] }) },
  death: { frames: 10, loop: false, pose: deathPose },
  victory: {
    frames: 8,
    loop: true,
    pose: (t) => ({ _root: [0, 0.01 * S(t), 0], spine: [-6, 0, 0], head: [-14, 0, 0], armR: [-170, 0, -10], elbowR: [-8 + 4 * S(t), 0, 0], handR: [-80, 0, 0], armL: [-30, 0, 18], elbowL: [-70, 0, 0], thighR: [0, 0, -6], thighL: [0, 0, 6] }),
  },
};

/** per-anim fx values, e.g. glowing runes during the special */
export function fxFor(anim: string, t: number): Record<string, number> {
  if (anim === 'special') return { glow: t > 0.25 ? 1 : 0, cloth: t > 0.55 && t < 0.8 ? 0.6 : 0.2 };
  if (anim === 'run') return { cloth: 0.7 };
  if (anim === 'cast') return { cloth: t > 0.4 ? 0.9 : 0.3 };
  if (anim === 'attack') return { cloth: 0.3 };
  if (anim === 'victory') return { glow: 1 };
  return {};
}

const garrick: HeroArt = {
  id: 'garrick',
  rig,
  materials,
  anims,
  build,
  cell: { w: 96, h: 96, ax: 48, ay: 72 },
  ppu: 30,
  portrait: { center: [0, 1.4, 0], ppu: 80 },
  fxFor,
  points: (b) => ({ tip: b.pt('handR', [0, -0.05, 0.8]) }),
};
export default garrick;
