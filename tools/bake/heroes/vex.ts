/**
 * Vex Stormstrike — Blademaster / Hunter, lightning. A lean, agile assassin in a
 * deep-navy hooded storm cloak with electric-yellow trim, a mask over the lower
 * face, cyan eyes burning in the hood shadow, long fluttering scarf tails and two
 * large circular bladed chakrams with crackling electric-yellow edges.
 */
import { ramp, hex } from '../color';
import { type HeroArt, humanoidRig, idlePose, runPose, hitPose, addPose, track, pat, S, C } from '../kit';
import { Builder, type Pose } from '../sdf';
import { type V3, rot, apply, easeOut, easeIn, clamp } from '../mat';

const rig = humanoidRig({ hip: 0.72, torso: 0.95, shoulder: 0.21, arm: 1.0, leg: 1.06, hipW: 0.1, neck: 0.07 });

const materials: HeroArt['materials'] = {
  cloak: { ramp: ramp('#212a66', { shift: 12, spread: 0.95 }), sheen: 0.85, pattern: pat.mottle(8, 0.35) },
  cloakIn: { ramp: ramp('#161a3e', { shift: 10 }), sheen: 0.7 },
  suit: { ramp: ramp('#2c3352', { shift: 10 }), sheen: 0.8, pattern: pat.bands(14, 0.35, 1) },
  wrap: { ramp: ramp('#4a5274', { shift: 10 }), sheen: 0.8, pattern: pat.bands(22, 0.8, 1) },
  leather: { ramp: ramp('#4e3a3a', { shift: 12 }), sheen: 0.8 },
  trim: { ramp: ramp('#ffd024', { shift: 14, hiWarm: 0.4 }), emissive: 0.45, sheen: 0.6 },
  scarf: { ramp: ramp('#ffc61a', { shift: 16, hiWarm: 0.4 }), sheen: 0.7, emissive: 0.2, pattern: pat.bands(9, 0.6, 2) },
  mask: { ramp: ramp('#3e4668', { shift: 10 }), sheen: 0.6, pattern: pat.bands(30, 0.4, 1) },
  shade: { ramp: [hex('#05060d'), hex('#080a16'), hex('#0d1020'), hex('#13172b'), hex('#1a1f38')], sheen: 0.3 },
  eye: { ramp: ramp('#6ff4ff', { shift: 6 }), emissive: 1, flat: 4 },
  steel: { ramp: ramp('#8692b8', { shift: 16 }), metal: 1 },
  steelDark: { ramp: ramp('#40486a', { shift: 12 }), metal: 0.7 },
  volt: { ramp: ramp('#ffe23a', { shift: 10, hiWarm: 0.3 }), emissive: 1, flat: 3 },
  voltHot: { ramp: ramp('#fff6b0', { shift: 6 }), emissive: 1, flat: 4 },
};

// ---------------------------------------------------------------- chakram

/** chakram held at the rim: ring centre forward of the fist, ring plane tilted `tilt` deg about the hand's forward axis */
const RING_C: V3 = [0, -0.035, 0.2];
const RING_R = 0.19;

function chakram(b: Builder, side: 'R' | 'L', tilt: number, spin: number, charge: number) {
  const j = 'hand' + side;
  const R = rot(0, 0, tilt);
  const g = 'chak' + side;
  // grip wrap at the rim
  b.cyl(j, [0, -0.02, 0.02], 0.045, 0.06, 0.012, 'leather', { group: g + 'grip', rot: [0, 0, tilt + 90] });
  // blade ring (flattened) + glowing edge ring
  b.torus(j, RING_C, RING_R, 0.055, 'steel', { group: g, rot: [0, 0, tilt], scale: [1, 0.42, 1] });
  b.torus(j, RING_C, RING_R + 0.05, 0.03, charge > 0.5 ? 'voltHot' : 'volt', { group: g + 'edge', rot: [0, 0, tilt], scale: [1, 0.6, 1] });
  // inner hub ring + cross spokes
  b.torus(j, RING_C, 0.07, 0.028, 'steelDark', { group: g + 'hub', rot: [0, 0, tilt] });
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + spin;
    const p0 = apply(R, [Math.cos(a) * 0.08, 0, Math.sin(a) * 0.08]);
    const p1 = apply(R, [Math.cos(a) * 0.15, 0, Math.sin(a) * 0.15]);
    b.cone(j, [RING_C[0] + p0[0], RING_C[1] + p0[1], RING_C[2] + p0[2]], [RING_C[0] + p1[0], RING_C[1] + p1[1], RING_C[2] + p1[2]], 0.022, 0.022, 'steelDark', { group: g + 'hub' });
  }
  // hooked teeth around the rim
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + spin + 0.4;
    const a2 = a + 0.42;
    const p0 = apply(R, [Math.cos(a) * (RING_R + 0.04), 0, Math.sin(a) * (RING_R + 0.04)]);
    const p1 = apply(R, [Math.cos(a2) * (RING_R + 0.13), 0, Math.sin(a2) * (RING_R + 0.13)]);
    b.cone(j, [RING_C[0] + p0[0], RING_C[1] + p0[1], RING_C[2] + p0[2]], [RING_C[0] + p1[0], RING_C[1] + p1[1], RING_C[2] + p1[2]], 0.04, 0.008, 'volt', { group: g + 'teeth' + i });
  }
}

// ---------------------------------------------------------------- build

function build(b: Builder, ctx: { anim: string; t: number; fx: Record<string, number> }) {
  const fx = ctx.fx;
  const cloth = fx.cloth ?? 0;
  const t = ctx.t;
  const charge = fx.charge ?? 0;

  // --- pelvis, belt, flaps
  b.ellip('hips', [0, 0.02, 0], [0.15, 0.11, 0.12], 'suit', { group: 'body', k: 0.04 });
  b.torus('hips', [0, 0.07, 0], 0.15, 0.03, 'leather', { group: 'belt', scale: [1, 1, 0.85] });
  b.box('hips', [0, 0.07, 0.13], [0.04, 0.035, 0.02], 0.01, 'trim', { group: 'buckle' });
  b.box('hips', [0, -0.14, 0.11], [0.08, 0.15, 0.02], 0.015, 'cloak', { group: 'flapF', rot: [8 - cloth * 16, 0, 0] });
  b.box('hips', [0, -0.27, 0.13 + cloth * 0.03], [0.08, 0.025, 0.022], 0.01, 'trim', { group: 'flapFT', rot: [8 - cloth * 16, 0, 0] });

  // --- torso: lean, bandolier strap
  b.ellip('spine', [0, 0.06, 0], [0.15, 0.14, 0.12], 'suit', { group: 'body', k: 0.05 });
  b.ellip('chest', [0, 0.04, 0.0], [0.2, 0.19, 0.15], 'suit', { group: 'chest', k: 0.03 });
  b.box('chest', [0, -0.0, 0.135], [0.035, 0.2, 0.025], 0.012, 'leather', { group: 'strap', rot: [-4, 0, 32] });
  b.sphere('chest', [-0.04, 0.05, 0.155], 0.03, 'trim', { group: 'strapB' });

  // --- capelet + hood
  b.ellip('chest', [0, 0.14, -0.02], [0.27, 0.11, 0.21], 'cloak', { group: 'capelet', k: 0.05 });
  b.torus('chest', [0, 0.08, -0.02], 0.255, 0.03, 'trim', { group: 'capeletTrim', scale: [1, 1, 0.82] });

  // scarf wrap round the neck
  b.torus('neck', [0, 0.0, 0.0], 0.1, 0.055, 'scarf', { group: 'scarf', k: 0.03 });

  // head: shadowed face, glowing eyes, mask
  b.sphere('head', [0, 0.11, 0.02], 0.17, 'shade', { group: 'face' });
  for (const sx of [-1, 1]) b.ellip('head', [sx * 0.062, 0.13, 0.172], [0.042, 0.025, 0.022], 'eye', { group: 'eyes', rot: [0, 0, sx * -14] });
  b.ellip('head', [0, 0.04, 0.09], [0.16, 0.085, 0.12], 'mask', { group: 'mask', k: 0.02 });
  b.box('head', [0, 0.04, 0.205], [0.012, 0.06, 0.01], 0.006, 'trim', { group: 'maskLine' });
  // hood shell: round crown, a beak-like brow peak, drape falling to the capelet, face carved open
  b.ellip('head', [0, 0.14, -0.03], [0.21, 0.22, 0.22], 'cloak', { group: 'hood', k: 0.05 });
  b.cone('head', [0, 0.3, 0.03], [0, 0.25, 0.2], 0.075, 0.026, 'cloak', { group: 'hood', k: 0.06 });
  b.cone('head', [0, 0.14, -0.14], [0, -0.06, -0.24 - cloth * 0.05], 0.14, 0.09, 'cloak', { group: 'hood', k: 0.06 });
  b.ellip('head', [0, 0.09, 0.17], [0.15, 0.16, 0.13], 'cloak', { group: 'hood', k: 0.03, sub: true });
  // --- scarf tails streaming from the back of the neck
  const flare = clamp(fx.scarf ?? 0.3, 0, 1);
  for (const sx of [-1, 1]) {
    const ph = sx * 0.13;
    let prev: V3 = [sx * 0.05, 0.04, -0.1];
    const n = 5;
    for (let i = 1; i <= n; i++) {
      const u = i / n;
      const wave = Math.sin((t + ph) * Math.PI * 2 * (fx.scarfFreq ?? 1) - u * 4.2) * (0.03 + 0.05 * u) * (0.5 + flare);
      const p: V3 = [sx * (0.07 + 0.11 * u) + wave * 0.6 * sx, 0.04 - (0.46 - 0.26 * flare) * u + wave, -0.1 - (0.16 + 0.36 * flare) * u * 1.1];
      b.cone('neck', prev, p, 0.05 - 0.012 * (i - 1) * 0.6, 0.05 - 0.012 * i * 0.6, 'scarf', { group: 'scarfT' + sx, k: 0.02, scale: [1, 1, 1] });
      prev = p;
    }
  }

  // --- back cloak with tattered, trimmed tails
  const sway = S(t) * 3;
  b.ellip('chest', [0, -0.16, -0.18], [0.21, 0.3, 0.04], 'cloak', { group: 'cloak', k: 0.06, rot: [10 + cloth * 26 + sway, 0, 0] });
  for (const sx of [-1, 1]) {
    const r = 18 + cloth * 50 + sway * 2 + sx * 3 * S(t + 0.25);
    b.ellip('chest', [sx * 0.09, -0.5, -0.27 - cloth * 0.16], [0.1, 0.2, 0.03], 'cloak', { group: 'cloak', k: 0.05, rot: [r, 0, sx * -6] });
    b.box('chest', [sx * 0.095, -0.67, -0.31 - cloth * 0.26], [0.085, 0.025, 0.025], 0.012, 'trim', { group: 'cloakTrim' + sx, rot: [r + 4, 0, sx * -6] });
  }
  // lightning sigil on the back
  const zz: V3[] = [[0.04, 0.02, -0.22], [-0.03, -0.08, -0.215], [0.03, -0.1, -0.215], [-0.04, -0.22, -0.2]];
  for (let i = 0; i < 3; i++) b.cone('chest', zz[i], zz[i + 1], 0.024, 0.024, 'volt', { group: 'sigil', rot: [10 + cloth * 26 + sway, 0, 0] });

  // --- arms
  for (const sd of ['R', 'L'] as const) {
    const sx = sd === 'R' ? -1 : 1;
    b.ellip('shoulder' + sd, [sx * 0.03, 0.03, 0], [0.09, 0.08, 0.09], 'steelDark', { group: 'paul' + sd });
    b.cone('arm' + sd, [0, -0.02, 0], [0, -0.24, 0], 0.062, 0.052, 'suit', { group: 'arm' + sd, k: 0.03 });
    b.cone('elbow' + sd, [0, 0, 0], [0, -0.2, 0], 0.056, 0.06, 'wrap', { group: 'fore' + sd, k: 0.02 });
    b.torus('elbow' + sd, [0, -0.17, 0], 0.062, 0.022, 'trim', { group: 'cuff' + sd });
    b.sphere('hand' + sd, [0, -0.02, 0.01], 0.062, 'suit', { group: 'hand' + sd });
  }

  // --- legs
  for (const sd of ['R', 'L'] as const) {
    b.cone('thigh' + sd, [0, 0, 0], [0, -0.32, 0], 0.078, 0.06, 'suit', { group: 'leg' + sd, k: 0.04 });
    b.ellip('knee' + sd, [0, 0, 0.04], [0.05, 0.06, 0.04], 'steelDark', { group: 'kneecap' + sd });
    b.cone('knee' + sd, [0, -0.02, 0], [0, -0.3, 0], 0.062, 0.058, 'wrap', { group: 'shin' + sd, k: 0.03 });
    b.ellip('foot' + sd, [0, -0.01, 0.06], [0.065, 0.05, 0.13], 'cloakIn', { group: 'boot' + sd, k: 0.03 });
    b.ellip('foot' + sd, [0, -0.02, 0.15], [0.05, 0.035, 0.05], 'trim', { group: 'toe' + sd });
  }

  // --- motion smears: electric trails along the real chakram paths over the last frame
  for (const sd of ['R', 'L'] as const) {
    const amt = fx['smear' + sd] ?? 0;
    if (amt <= 0) continue;
    const dt = fx.smearDt ?? 0.1;
    const pts: V3[] = [];
    const N = 6;
    for (let i = 0; i <= N; i++) {
      const tt = t - (i / N) * dt * amt;
      const B = new Builder(rig, anims[ctx.anim].pose(tt), 0, []);
      pts.push(B.pt('hand' + sd, RING_C));
    }
    for (let i = 0; i < N; i++) {
      const r0 = 0.06 * (1 - i / N) + 0.012, r1 = 0.06 * (1 - (i + 1) / N) + 0.012;
      b.cone('world', pts[i], pts[i + 1], r0, r1, i < 2 ? 'voltHot' : 'volt', { group: 'smear' + sd });
    }
  }

  // --- chakrams
  const spin = (fx.spin ?? 0) + t * 0.6;
  if (!(fx.hideR > 0.5)) chakram(b, 'R', fx.tiltR ?? 60, spin, charge);
  if (!(fx.hideL > 0.5)) chakram(b, 'L', fx.tiltL ?? -60, -spin, charge);
}

// ---------------------------------------------------------------- animation

const F = (i: number, n: number) => i / (n - 1);
const V = (x: number, y: number, z: number): V3 => [x, y, z];

// low ready stance: knees bent, chakrams held out at the hips
const ready: Pose = {
  _root: [0, -0.06, 0],
  hips: [0, -10, 0],
  spine: [12, 4, 0],
  chest: [4, 4, 0],
  head: [-10, 4, 0],
  armR: [-20, 0, -30],
  elbowR: [-40, 0, 0],
  handR: [20, 0, 0],
  armL: [-10, 0, 30],
  elbowL: [-50, 0, 0],
  handL: [20, 0, 0],
  thighR: [-10, 0, -10],
  kneeR: [26, 0, 0],
  footR: [-14, -10, 0],
  thighL: [-30, 0, 10],
  kneeL: [30, 0, 0],
  footL: [2, 10, 0],
};

const throwPose = {
  cock: {
    _root: V(0, -0.08, -0.04),
    hips: V(0, -26, 0),
    spine: V(10, -30, 0),
    chest: V(4, -24, 0),
    head: V(-8, 46, 0),
    armR: V(-30, 50, -86),
    elbowR: V(-110, 0, 0),
    handR: V(0, 0, 40),
    armL: V(-60, 0, 46),
    elbowL: V(-30, 0, 0),
    thighR: V(10, 0, -16),
    kneeR: V(34, 0, 0),
    thighL: V(-36, 0, 12),
    kneeL: V(26, 0, 0),
  } as Pose,
  release: {
    _root: V(0, -0.1, 0.1),
    hips: V(0, 26, 0),
    spine: V(20, 24, 0),
    chest: V(8, 20, 0),
    head: V(-12, -36, 0),
    armR: V(-84, -50, -20),
    elbowR: V(-8, 0, 0),
    handR: V(-10, 0, 0),
    armL: V(-10, 0, 50),
    elbowL: V(-60, 0, 0),
    thighR: V(-40, 0, -12),
    kneeR: V(40, 0, 0),
    thighL: V(20, 0, 12),
    kneeL: V(20, 0, 0),
  } as Pose,
};

const anims: HeroArt['anims'] = {
  idle: {
    frames: 8,
    loop: true,
    pose: (t) =>
      addPose(idlePose(t, { breathe: 0.8, sway: 1.5 }), ready, {
        _root: [0.012 * S(t), -0.012 * Math.abs(C(t)), 0],
        hips: [0, 4 * S(t), -2 * S(t)],
        armR: [6 * S(t + 0.1), 0, 0],
        armL: [-6 * S(t + 0.1), 0, 0],
      }),
  },
  run: {
    frames: 8,
    loop: true,
    pose: (t) => {
      const r = runPose(t, { stride: 1.15, lean: 2.6, bounce: 0.8, arms: 0 });
      return addPose(r, {
        _root: [0, -0.06, 0],
        head: [-16, 0, 0],
        armR: [62 + 6 * S(t), 0, -24],
        elbowR: [-26, 0, 0],
        handR: [40, 0, 0],
        armL: [62 - 6 * S(t), 0, 24],
        elbowL: [-26, 0, 0],
        handL: [40, 0, 0],
      });
    },
  },
  // side-arm throw: right chakram leaves the hand at frame 4, is caught back on frame 7
  attack: {
    frames: 8,
    loop: false,
    pose: track([
      { t: 0, p: addPose(idlePose(0), ready) },
      { t: F(1, 8), p: addPose(throwPose.cock, { _root: V(0, 0.02, 0.02), spine: V(-4, 10, 0), armR: V(20, -20, 30), elbowR: V(40, 0, 0) }), e: easeOut },
      { t: F(2, 8), p: throwPose.cock },
      { t: F(3, 8), p: addPose(throwPose.cock, { hips: V(0, -6, 0), spine: V(0, -8, 0), armR: V(0, 12, 0), _root: V(0, -0.01, -0.02) }) },
      { t: F(4, 8), p: throwPose.release, e: (x) => x },
      { t: F(5, 8), p: addPose(throwPose.release, { _root: V(0, 0.01, 0.02), spine: V(4, 10, 0), armR: V(14, -20, -6), elbowR: V(-20, 0, 0) }), e: easeOut },
      { t: F(6, 8), p: addPose(ready, { armR: V(-50, -20, -10), elbowR: V(-30, 0, 0), _root: V(0, 0, 0.04) }) },
      { t: 1, p: addPose(idlePose(0), ready, { armR: V(-30, 0, 0), elbowR: V(-20, 0, 0) }) },
    ]),
  },
  // Thunderstep: crouch, blur-dash, then a double downward strike with both chakrams (t = 0.5, frame 5)
  cast: {
    frames: 10,
    loop: false,
    pose: track([
      { t: 0, p: addPose(idlePose(0), ready) },
      { t: F(1, 10), p: { _root: V(0, -0.22, -0.06), hips: V(0, 0, 0), spine: V(34, 0, 0), chest: V(10, 0, 0), head: V(-30, 0, 0), armR: V(40, 0, -40), elbowR: V(-30, 0, 0), handR: V(30, 0, 0), armL: V(40, 0, 40), elbowL: V(-30, 0, 0), handL: V(30, 0, 0), thighR: V(-60, 0, -12), kneeR: V(110, 0, 0), footR: V(-30, 0, 0), thighL: V(-20, 0, 12), kneeL: V(110, 0, 0), footL: V(10, 0, 0) }, e: easeOut },
      // blur dash: body almost horizontal, arms streaming back
      { t: F(2, 10), p: { _root: V(0, -0.18, 0.28), hips: V(0, 0, 0), spine: V(50, 0, 0), chest: V(14, 0, 0), head: V(-44, 0, 0), armR: V(80, 0, -24), elbowR: V(-10, 0, 0), handR: V(30, 0, 0), armL: V(80, 0, 24), elbowL: V(-10, 0, 0), handL: V(30, 0, 0), thighR: V(-80, 0, -8), kneeR: V(70, 0, 0), thighL: V(30, 0, 8), kneeL: V(30, 0, 0), footL: V(40, 0, 0) }, e: easeIn },
      { t: F(3, 10), p: { _root: V(0, -0.1, 0.34), hips: V(0, 0, 0), spine: V(30, 0, 0), chest: V(6, 0, 0), head: V(-30, 0, 0), armR: V(60, 0, -30), elbowR: V(-20, 0, 0), handR: V(30, 0, 0), armL: V(60, 0, 30), elbowL: V(-20, 0, 0), handL: V(30, 0, 0), thighR: V(-70, 0, -8), kneeR: V(90, 0, 0), thighL: V(-10, 0, 8), kneeL: V(90, 0, 0) } },
      // leap, both chakrams raised overhead
      { t: F(4, 10), p: { _root: V(0, 0.12, 0.3), hips: V(0, 0, 0), spine: V(-16, 0, 0), chest: V(-12, 0, 0), head: V(-20, 0, 0), armR: V(-170, 0, -24), elbowR: V(-40, 0, 0), handR: V(-30, 0, 0), armL: V(-170, 0, 24), elbowL: V(-40, 0, 0), handL: V(-30, 0, 0), thighR: V(-60, 0, -8), kneeR: V(100, 0, 0), thighL: V(10, 0, 8), kneeL: V(70, 0, 0), footR: V(30, 0, 0), footL: V(30, 0, 0) }, e: easeOut },
      // STRIKE: both chakrams hammer down in front
      { t: F(5, 10), p: { _root: V(0, -0.28, 0.32), hips: V(0, 0, 0), spine: V(40, 0, 0), chest: V(16, 0, 0), head: V(-30, 0, 0), armR: V(-60, 0, -16), elbowR: V(-10, 0, 0), handR: V(40, 0, 0), armL: V(-60, 0, 16), elbowL: V(-10, 0, 0), handL: V(40, 0, 0), thighR: V(-80, 0, -12), kneeR: V(110, 0, 0), thighL: V(10, 0, 12), kneeL: V(110, 0, 0), footL: V(-20, 0, 0) }, e: easeIn },
      { t: F(6, 10), p: { _root: V(0, -0.26, 0.3), hips: V(0, 0, 0), spine: V(36, 0, 0), chest: V(14, 0, 0), head: V(-34, 0, 0), armR: V(-52, 0, -24), elbowR: V(-16, 0, 0), handR: V(30, 0, 0), armL: V(-52, 0, 24), elbowL: V(-16, 0, 0), handL: V(30, 0, 0), thighR: V(-80, 0, -12), kneeR: V(110, 0, 0), thighL: V(10, 0, 12), kneeL: V(110, 0, 0), footL: V(-20, 0, 0) }, e: easeOut },
      { t: F(8, 10), p: addPose(ready, { _root: V(0, -0.04, 0.14) }) },
      { t: 1, p: addPose(idlePose(0), ready) },
    ]),
  },
  // Stormwheel: spin with both chakrams extended, then hurl both (release t = 0.6, frame 7)
  special: {
    frames: 12,
    loop: false,
    pose: (() => {
      const wheel = (yaw: number, o: Pose = {}): Pose =>
        addPose(
          {
            _root: V(0, -0.1, 0),
            _rootRot: V(0, yaw, 0),
            spine: V(10, 0, 0),
            chest: V(-4, 0, 0),
            head: V(-6, 0, 0),
            armR: V(-10, 0, -84),
            elbowR: V(-6, 0, 0),
            handR: V(0, 0, 0),
            armL: V(-10, 0, 84),
            elbowL: V(-6, 0, 0),
            handL: V(0, 0, 0),
            thighR: V(-14, 0, -14),
            kneeR: V(30, 0, 0),
            thighL: V(-10, 0, 14),
            kneeL: V(26, 0, 0),
          },
          o,
        );
      const tr = track([
        { t: 0, p: addPose(idlePose(0), ready) },
        { t: F(1, 12), p: addPose(ready, { _root: V(0, -0.1, 0), hips: V(0, 30, 0), spine: V(14, 30, 0), chest: V(4, 20, 0), head: V(0, -40, 0), armR: V(10, 0, -30), armL: V(-60, 0, 10), elbowL: V(-60, 0, 0) }), e: easeOut },
        { t: F(2, 12), p: wheel(-72) },
        { t: F(3, 12), p: wheel(-144, { _root: V(0, 0.02, 0) }), e: (x) => x },
        { t: F(4, 12), p: wheel(-216, { _root: V(0, 0.06, 0), thighR: V(-30, 0, 0), kneeR: V(60, 0, 0) }), e: (x) => x },
        { t: F(5, 12), p: wheel(-288, { _root: V(0, 0.06, 0), thighR: V(-30, 0, 0), kneeR: V(60, 0, 0) }), e: (x) => x },
        { t: F(6, 12), p: wheel(-340, { _root: V(0, -0.02, 0), armR: V(40, 0, 30), armL: V(40, 0, -30), elbowR: V(-30, 0, 0), elbowL: V(-30, 0, 0) }), e: (x) => x },
        // HURL both
        { t: F(7, 12), p: { _root: V(0, -0.14, 0.12), _rootRot: V(0, -360, 0), spine: V(26, 0, 0), chest: V(10, 0, 0), head: V(-20, 0, 0), armR: V(-90, -24, -8), elbowR: V(-4, 0, 0), handR: V(-10, 0, 0), armL: V(-90, 24, 8), elbowL: V(-4, 0, 0), handL: V(-10, 0, 0), thighR: V(-50, 0, -12), kneeR: V(50, 0, 0), thighL: V(24, 0, 12), kneeL: V(30, 0, 0) }, e: easeIn },
        { t: F(8, 12), p: { _root: V(0, -0.16, 0.14), _rootRot: V(0, -360, 0), spine: V(30, 0, 0), chest: V(12, 0, 0), head: V(-24, 0, 0), armR: V(-80, -30, -16), elbowR: V(-10, 0, 0), handR: V(-10, 0, 0), armL: V(-80, 30, 16), elbowL: V(-10, 0, 0), handL: V(-10, 0, 0), thighR: V(-50, 0, -12), kneeR: V(56, 0, 0), thighL: V(24, 0, 12), kneeL: V(34, 0, 0) }, e: easeOut },
        { t: F(10, 12), p: addPose(ready, { _rootRot: V(0, -360, 0), _root: V(0, -0.02, 0.06), armR: V(-60, 0, 0), armL: V(-60, 0, 0) }) },
        { t: 1, p: addPose(idlePose(0), ready, { _rootRot: V(0, -360, 0) }) },
      ]);
      return tr;
    })(),
  },
  hit: { frames: 4, loop: false, pose: (t) => addPose(hitPose(t), ready, { _root: [0, 0, -0.04 * Math.sin(t * Math.PI)] }) },
  // knees buckle, then a face-down collapse with the chakrams skidding out to the sides
  death: {
    frames: 10,
    loop: false,
    pose: (t) => {
      const a = Math.min(1, t / 0.4);
      const bb = clamp((t - 0.42) / 0.5, 0, 1);
      const ea = 1 - (1 - a) * (1 - a);
      const eb = bb * bb * (3 - 2 * bb);
      const L = (x: number, y: number) => x + (y - x) * eb;
      // rootRot pivots about the ground origin: solve the root offset so the hips land where we want them
      const r = (84 * eb * Math.PI) / 180;
      const H = 0.72;
      const ty = L(H - 0.34 * ea, 0.14), tz = L(0.02 * ea, -0.12);
      return {
        _root: [0, ty - H * Math.cos(r), tz - H * Math.sin(r)],
        _rootRot: [84 * eb, 0, 0],
        spine: [L(26 * ea, -12), 0, 0],
        chest: [L(14 * ea, -6), 0, 0],
        head: [L(30 * ea, -34), L(10 * ea, 50), 0],
        thighR: [L(-60 * ea, -12), 0, -6],
        kneeR: [L(110 * ea, 40), 0, 0],
        thighL: [L(-10 * ea, -4), 0, 8],
        kneeL: [L(110 * ea, 24), 0, 0],
        footR: [L(10 * ea, 40), 0, 0],
        footL: [L(10 * ea, 40), 0, 0],
        armR: [L(-20 * ea, -20), 0, L(-30, -80)],
        elbowR: [L(-40, -20), 0, 0],
        handR: [L(10, 60), 0, 0],
        armL: [L(-20 * ea, -20), 0, L(30, 80)],
        elbowL: [L(-40, -20), 0, 0],
        handL: [L(10, 60), 0, 0],
      };
    },
  },
  // twirl a chakram overhead on one hand, other fist on the hip, scarf streaming
  victory: {
    frames: 8,
    loop: true,
    pose: (t) => ({
      _root: [0, 0.012 * S(t * 2), 0],
      hips: [0, 14, 4],
      spine: [-4, 10, -4],
      chest: [-4, 6, 0],
      head: [-14, -14, 6 + 2 * S(t)],
      armR: [-176, 0, -8],
      elbowR: [-14, 0, 0],
      handR: [-90, 0, 0],
      armL: [10, 0, 34],
      elbowL: [-90, 0, 0],
      handL: [0, -30, 0],
      thighR: [-4, 0, -6],
      kneeR: [6, 0, 0],
      thighL: [14, 0, 10],
      kneeL: [26, 0, 0],
      footL: [-12, 0, 0],
    }),
  },
};

export function fxFor(anim: string, t: number): Record<string, number> {
  const fi = (n: number) => Math.round(t * (n - 1));
  if (anim === 'idle') return { scarf: 0.35, tiltR: 60, tiltL: -60 };
  if (anim === 'run') return { scarf: 0.55, cloth: 0.9, scarfFreq: 2, tiltR: 20, tiltL: -20 };
  if (anim === 'attack') {
    const f = fi(8);
    return { hideR: f >= 4 && f <= 6 ? 1 : 0, smearR: f === 4 ? 1 : 0, smearDt: 1 / 7, scarf: f >= 4 ? 0.8 : 0.45, cloth: f >= 4 ? 0.6 : 0.2, tiltR: f <= 3 ? 10 : 50, charge: f === 3 ? 1 : 0 };
  }
  if (anim === 'cast') {
    const f = fi(10);
    return { smearR: f === 5 ? 1 : 0, smearL: f === 5 ? 1 : 0, smearDt: 1 / 9, scarf: f >= 2 && f <= 6 ? 1 : 0.45, cloth: f >= 2 && f <= 5 ? 1 : 0.3, charge: f >= 4 && f <= 6 ? 1 : 0, tiltR: f === 4 || f === 5 ? 90 : 60, tiltL: f === 4 || f === 5 ? -90 : -60 };
  }
  if (anim === 'special') {
    const f = fi(12);
    const sm = f >= 3 && f <= 6 ? 0.8 : f === 7 ? 1 : 0;
    return { smearR: sm, smearL: sm, smearDt: 1 / 11, hideR: f >= 7 && f <= 10 ? 1 : 0, hideL: f >= 7 && f <= 10 ? 1 : 0, spin: f * 1.3, scarf: f >= 2 ? 1 : 0.4, cloth: f >= 2 && f <= 8 ? 1 : 0.3, charge: f >= 3 && f <= 6 ? 1 : 0, tiltR: f >= 2 && f <= 6 ? 0 : 60, tiltL: f >= 2 && f <= 6 ? 0 : -60, scarfFreq: 2 };
  }
  if (anim === 'victory') return { spin: t * Math.PI * 2, scarf: 0.6, tiltR: 0, tiltL: -60, charge: 1 };
  if (anim === 'hit') return { scarf: 0.6, cloth: 0.4 };
  if (anim === 'death') return { scarf: 0.3 * (1 - t) };
  return {};
}

const vex: HeroArt = {
  id: 'vex',
  rig,
  materials,
  anims,
  build,
  cell: { w: 112, h: 120, ax: 56, ay: 82 },
  ppu: 30,
  portrait: { center: [0, 1.45, 0], ppu: 80 },
  fxFor,
  points: (b) => ({ tip: b.pt('handR', RING_C), tipL: b.pt('handL', RING_C) }),
};
export default vex;
