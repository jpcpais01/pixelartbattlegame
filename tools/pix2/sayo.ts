/**
 * Sayo, Ninefold Edge — Blademaster / Oracle, cost 3.
 * A fox-eared ronin: silver hair in a high tail, amber eyes, white kosode
 * under an indigo haori with wide hanging sleeves, crimson hakama, black obi
 * with a gold cord, three white fox tails and paper talismans orbiting her.
 * She fights with a long nodachi.
 */
import { sketch, type SketchOpts } from './sketch';
import * as SRC from '../pix/ren';
import { twoHand } from '../pix/humanoid';
import type { AnimSpec } from './hero';
import type { Hero2, Ctx } from './hero';
import { type Mat, lerp2, add2 } from './paint';
import { ramp, tones } from './color';
import { E, track, type Pose, type V3, va, vs, vm, vn, vlerp, vcross } from './pose';
import { at, ring, volume, facing, hull } from './kit';
import { body, squash, zOf, leg, arm, face, band, runCycle, smearArc, n, v3, type Dims } from './human';

const M = {
  skin: { ramp: ramp('#f6d2b4', { shift: 6, cool: 10, spread: 0.8 }) } as Mat,
  hair: { ramp: ramp('#b4b8de', { shift: 8, cool: 260, spread: 1.2 }) } as Mat,
  fur: { ramp: tones('#6a5a78', '#9a8aa8', '#d0c8dc', '#f0ecf6', '#fffaff', '#ffffff') } as Mat,
  furTip: { ramp: ramp('#2a2236', { shift: 6 }) } as Mat,
  white: { ramp: ramp('#ecebf2', { shift: 6, cool: 240 }) } as Mat,
  indigo: { ramp: ramp('#2c3a7a', { shift: 9, cool: 260 }) } as Mat,
  red: { ramp: ramp('#c22a3a', { shift: 9, cool: 300 }) } as Mat,
  black: { ramp: ramp('#2a2632', { shift: 6, spread: 1.4 }) } as Mat,
  gold: { ramp: ramp('#e8b84a', { shift: 10, cool: 10 }), form: 'metal' } as Mat,
  blade: { ramp: tones('#2a3146', '#5b6680', '#a0acc4', '#d6deec', '#f2f6fc', '#ffffff'), form: 'metal' } as Mat,
  paper: { ramp: ramp('#f2e6c4', { shift: 6, cool: 30 }), form: 'flat' } as Mat,
  ink: { ramp: ramp('#c8283a', { shift: 6 }), form: 'flat' } as Mat,
  eye: { ramp: tones('#2a140c', '#2a140c', '#3a2010', '#e89a2a', '#ffffff', '#ffffff'), form: 'flat' } as Mat,
  fox: { ramp: tones('#ff5a2a', '#ff8a3a', '#ffb44a', '#ffd88a', '#fff4d0', '#ffffff'), form: 'glow', emis: 1 } as Mat,
  smear: { ramp: tones('#5b6680', '#8e9ac0', '#c4cef0', '#e4eaff', '#f6f8ff', '#ffffff'), form: 'flat', ink: [60, 70, 120] } as Mat,
};
const INK: [number, number, number] = [26, 20, 36];
for (const m of Object.values(M)) if (!m.ink) m.ink = [0, 1, 2].map((i) => Math.round(m.ramp[0][i] * 0.5 + INK[i] * 0.5)) as [number, number, number];

const D: Dims = { shin: 9.5, thigh: 9.5, upper: 8, fore: 8, ank: 2.4, hipW: 3.3, shW: 6.2, chest: 10, head: 15.8, hs: 1.12 };

const base: Pose = {
  pel: [0, 19.6, 0], yaw: -12, lean: 8, roll: 0, hYaw: 10, hTilt: 0, hRoll: 0,
  fR: [-4.5, 0, -2.5], fL: [4.5, 0, 3.5], tR: 0, tL: 0,
  hR: [-4, 18, 7], hL: [1, 17.5, 8.5],
  sw: [-0.3, -0.25, 1], swN: [0, 1, 0], sm: 0,
  sq: 1, blink: 0, ear: 0, glow: 0, mouth: 0, spin: 0, tailFan: 0,
};

const idle = track(base, [
  { t: 0, p: {} },
  { t: 0.5, p: { pel: [0, 19, 0.2], hR: [-4, 17.4, 7.2], hL: [1, 17, 8.7], lean: 9.5, sw: [-0.3, -0.3, 1], ear: 1 }, e: E.io },
  { t: 0.7, p: { blink: 1, ear: 0 }, e: E.step },
  { t: 0.76, p: { blink: 0 }, e: E.step },
  { t: 1, p: {}, e: E.io },
], true);

const run = track(base, runCycle({ pelY: 19, bounce: 1.6, lean: 26, stride: 9, lift: 5, swing: 0, hR: [-5, 16, -3], hL: [5, 18, 4], extra: (s) => ({ sw: [-0.2, 0.3, -1], swN: [1, 0, 0], yaw: s * 6, hYaw: 0, ear: 1 }) }).map((p, i) => ({ t: i / 8, p, e: E.lin })), true, 0.6);

// attack: a rising diagonal cut from the low guard
const attack = track(base, [
  { t: 0, p: {} },
  { t: 0.25, p: { pel: [0, 18.5, -1], yaw: -30, lean: 14, hR: [-7, 12, 2], hL: [-4, 12.5, 4], sw: [-0.5, -0.6, -0.6], hYaw: 26, sq: 0.96 }, e: E.out },
  { t: 0.36, p: { pel: [0, 18.4, -1.2], yaw: -32, hR: [-7.2, 11.8, 1.8], hL: [-4.2, 12.2, 3.8] }, e: E.io },
  { t: 0.46, p: { pel: [0, 19.5, 3], yaw: 10, lean: 6, hR: [2, 24, 9], hL: [3, 23, 8], sw: [0.55, 0.75, 0.35], sm: 1, fL: [4.5, 0, 6.5], fR: [-4.5, 0, -3], sq: 1.04 }, e: E.in },
  { t: 0.54, p: { pel: [0, 20, 3.5], yaw: 26, lean: 2, hR: [6, 29, 4], hL: [6, 27.5, 3], sw: [0.5, 0.85, -0.2], sm: 1, hYaw: -10 }, e: E.lin },
  { t: 0.68, p: { pel: [0, 19.5, 3], yaw: 28, hR: [6, 28, 3], hL: [5.5, 26.5, 2], sw: [0.45, 0.8, -0.35], sm: 0, sq: 0.98 }, e: E.out3 },
  { t: 1, p: {}, e: E.io },
], false, 0.6);

// attack2: a full spinning draw-cut
const attack2 = track(base, [
  { t: 0, p: {} },
  { t: 0.22, p: { pel: [0, 17.5, 0], lean: 16, yaw: -40, hR: [-6, 15, -2], hL: [-2, 15, 3], sw: [-0.8, 0, -0.6], hYaw: 30, sq: 0.94 }, e: E.out },
  { t: 0.4, p: { pel: [0, 17.8, 1], yaw: 60, lean: 12, hR: [6, 18, 8], hL: [3, 17, 8], sw: [0.9, 0.1, 0.4], sm: 1, spin: 0.4 }, e: E.in },
  { t: 0.56, p: { pel: [0, 18, 1.5], yaw: 180, lean: 12, hR: [6, 18, -8], sw: [0.6, 0.05, -0.9], sm: 1, spin: 0.75 }, e: E.lin },
  { t: 0.7, p: { pel: [0, 18, 1.5], yaw: 300, lean: 12, hR: [-8, 18, 4], sw: [-0.9, 0, 0.4], sm: 1, spin: 1 }, e: E.lin },
  { t: 0.82, p: { pel: [0, 18.6, 1], yaw: 348, lean: 9, hR: [-6, 16, 6], sw: [-0.4, -0.3, 1], sm: 0 }, e: E.out },
  { t: 1, p: { yaw: 348 }, e: E.io },
], false, 0.5);

// cast (Foxfire Draw): crouch, then a blur of a dash forward and a cut through
const cast = track(base, [
  { t: 0, p: {} },
  { t: 0.28, p: { pel: [0, 14, -2], lean: 30, yaw: -20, fR: [-5, 0, -6], fL: [5, 0, 4], hR: [-5, 12, 3], hL: [-2, 12, 5], sw: [-0.6, -0.1, -0.8], hYaw: 16, sq: 0.9, glow: 1 }, e: E.out },
  { t: 0.42, p: { pel: [0, 14, -2.2], lean: 32, sq: 0.88, glow: 1 }, e: E.io },
  { t: 0.5, p: { pel: [0, 16, 5], lean: 34, yaw: 30, fR: [-5, 0, -2], fL: [5, 2, 9], hR: [8, 18, 11], hL: [4, 17, 7], sw: [0.9, 0, 0.3], sm: 1, sq: 1.08, glow: 1 }, e: E.in3 },
  { t: 0.62, p: { pel: [0, 15, 5], lean: 28, yaw: 40, fR: [-5, 0, 0], fL: [5, 0, 8], hR: [10, 16, 1], hL: [6, 15, 1], sw: [0.7, -0.2, -0.7], sm: 0, sq: 0.94, glow: 0.4 }, e: E.out },
  { t: 1, p: { glow: 0 }, e: E.io },
], false, 0.5);

// special (Kitsune Bloom): the tails fan out, the blade rises before her eyes, then a flick
const special = track(base, [
  { t: 0, p: {} },
  { t: 0.2, p: { pel: [0, 20, 0], yaw: 0, lean: 0, hR: [-2, 26, 6], hL: [1, 25, 6], sw: [0, 1, 0.08], swN: [0, 0, 1], hYaw: 0, tailFan: 0.6, glow: 0.6 }, e: E.out },
  { t: 0.5, p: { pel: [0, 20.6, 0], yaw: 0, lean: -2, hR: [-1, 27, 6.5], hL: [0.5, 26, 6.5], sw: [0, 1, 0.05], tailFan: 1, glow: 1, blink: 1, hTilt: 6 }, e: E.io },
  { t: 0.62, p: { blink: 0, hTilt: -4, mouth: 1 }, e: E.io },
  { t: 0.72, p: { pel: [0, 18, 3], yaw: 30, lean: 12, hR: [8, 18, 8], hL: [3, 18, 7], sw: [0.9, -0.3, 0.3], sm: 1, tailFan: 1, glow: 1, sq: 0.95 }, e: E.in3 },
  { t: 0.84, p: { pel: [0, 18.4, 3], yaw: 34, hR: [9, 17, 5], sw: [0.7, -0.5, -0.5], sm: 0, tailFan: 0.7, glow: 0.5 }, e: E.out },
  { t: 1, p: { tailFan: 0, glow: 0, mouth: 0 }, e: E.io },
], false, 0.5);

const hit = track(base, [
  { t: 0, p: {} },
  { t: 0.3, p: { pel: [0, 19, -3], lean: -8, yaw: -4, hTilt: -14, blink: 1, ear: 1, sq: 0.96 }, e: E.out3 },
  { t: 1, p: {}, e: E.io },
], false);

const death = track(base, [
  { t: 0, p: {} },
  { t: 0.22, p: { pel: [0, 18.5, -3], lean: -10, hTilt: -16, blink: 1, ear: 1 }, e: E.out },
  { t: 0.5, p: { pel: [0, 9, 0], lean: 30, roll: 6, fL: [5, 0, 3], fR: [-4, 0, -3], hR: [-6, 3, 8], hL: [3, 4, 9], sw: [-0.7, 0, 0.7], blink: 1, sq: 0.95 }, e: E.in },
  { t: 1, p: { pel: [0, 4, 5], lean: 82, roll: 10, fL: [5, 0, 0], fR: [-4, 0, -2], hR: [-10, 1.5, 13], hL: [6, 2, 14], sw: [-1, 0, 0.1], swN: [0, 1, 0], blink: 1, hTilt: 25 }, e: E.in },
], false, 0.4);

const victory = track(base, [
  { t: 0, p: {} },
  { t: 0.3, p: { pel: [0, 19.6, 0], yaw: 0, lean: 2, hR: [-6, 17, 3], hL: [3, 18, 5], sw: [-0.2, -1, 0.1], ear: 1, tailFan: 0.5 }, e: E.out },
  { t: 0.55, p: { pel: [0, 20, 0], yaw: 0, lean: 0, hR: [-6, 21, 1], hL: [5, 20, 7], sw: [0, -1, 0], hTilt: -6, mouth: 1, tailFan: 1, glow: 0.4 }, e: E.back },
  { t: 1, p: { pel: [0, 20, 0], yaw: 0, lean: -2, hR: [-6, 20.5, 1], hL: [5, 20, 7], sw: [0, -1, 0], hTilt: -8, mouth: 1, tailFan: 0.8, ear: 0, glow: 0.2 }, e: E.io },
], false);

function draw(c: Ctx) {
  const p = c.pose;
  const { S, restore } = squash(c, n(p, 'sq', 1));
  const B = body(p, D);
  const { Fp, Fc, Fh } = B;
  const P = c.P;
  const front = facing(c, Fc.z);
  const tz = zOf(c, Fc.o);

  // ---------------------------------------------------------------- fox tails (three, fanning)
  const tails = () => {
    for (const nm of ['tailL', 'tailC', 'tailR']) {
      const tl = c.strand(nm);
      if (!tl.length) continue;
      const z0 = zOf(c, tl[2]);
      const T = c.L(nm, M.fur, z0, { form: 'round' });
      const path = tl.map((q) => c.pr(q));
      P.stroke(T, path, [3, 6.5, 8, 7.5, 5]);
      const tip = c.L(nm + 'tip', M.fur, z0 + 0.01, { form: 'round', clip: T, noLine: true });
      P.stroke(tip, path.slice(-2), [0.1, 9]);
      void tip;
      // fur clumps
      for (let i = 1; i < path.length - 1; i++) { const q = path[i]; P.dot(T, q.x + 1, q.y + 1, 2, true); P.dot(T, q.x - 2, q.y, 4, true); }
    }
  };
  tails();

  // ---------------------------------------------------------------- ponytail (behind)
  const pt = c.strand('pony');
  if (pt.length) {
    const pz = facing(c, Fh.z) > -0.3 ? zOf(c, Fh.o) - 3 : zOf(c, Fh.o) + 2;
    const PT = c.L('pony', M.hair, pz, { form: 'cyl' });
    const path = pt.map((q) => c.pr(q));
    P.stroke(PT, path, [3, 4.6, 4.2, 3, 1]);
    for (let i = 1; i < path.length - 1; i++) P.line(PT, path[i], lerp2(path[i], path[i + 1], 0.8), 4, true);
  }

  // ---------------------------------------------------------------- legs: crimson hakama (wide), white tabi
  const pleat = (x: number) => ((Math.floor(x) % 4) === 0 ? -1 : 0);
  const look = { thigh: M.red, shin: M.red, boot: M.white, w: [7, 7.4, 7, 7.8, 8.2], bootLen: 4, bootW: 2.2, bootTop: 1.4, thighPattern: pleat, shinForm: 'round' as const };
  const lR = leg(c, B, p, 'R', look);
  const lL = leg(c, B, p, 'L', look);
  void lR; void lL;
  // hakama skirt-front over the hips
  const HK = c.L('hakama', M.red, zOf(c, Fp.o) + 0.5, { form: 'round', pattern: pleat, frame: { o: c.pr(Fp.o), u: { x: 1, y: 0 }, v: { x: 0, y: 1 } } });
  volume(c, HK, [ring(Fp, 3, 5.6, 4.4), ring(Fp, -5, 7.8, 6)]);

  // ---------------------------------------------------------------- torso: kosode, obi
  const KS = c.L('kosode', M.white, tz, { form: 'round' });
  volume(c, KS, [ring(Fc, -3, 5, 3.8), ring(Fc, 3, 5.8, 4), ring(Fc, 7, 5.8, 3.8)]);
  // haori over the shoulders and back, open at the front
  const HO = c.L('haori', M.indigo, tz + (front > 0 ? -0.3 : 0.4), { form: 'round' });
  volume(c, HO, [ring(Fc, 8, 6.6, 4.6, 16, -0.6), ring(Fc, -1, 6.4, 4.8, 16, -0.4), ring(Fc, -9, 7.6, 5.6, 16, -0.6)]);
  if (front > -0.2) {
    // collar lapels: white V crossing over
    const VL = c.L('lapel', M.white, tz + 0.5, { form: 'flat', sep: true });
    P.poly(VL, [c.pr(at(Fc, -3, 9.2, 3)), c.pr(at(Fc, -1.4, 9.2, 3.4)), c.pr(at(Fc, 2.4, 0, 4.5)), c.pr(at(Fc, 1, 0, 4.6))]);
    P.poly(VL, [c.pr(at(Fc, 3, 9.2, 3)), c.pr(at(Fc, 1.4, 9.2, 3.4)), c.pr(at(Fc, -0.4, 4.6, 4.4))]);
    // haori front edges with a white flame trim
    const TR = c.L('haoriTrim', M.white, tz + 0.45, { form: 'flat', noLine: true, clip: HO });
    for (const sx of [-1, 1]) P.line(TR, c.pr(at(Fc, sx * 4.4, 8, 4)), c.pr(at(Fc, sx * 6.2, -8.6, 5)), 4);
  } else {
    // a white fox crest on the back of the haori
    const cr = c.pr(at(Fc, 0, 3.5, -5));
    const CR = c.L('crest', M.white, tz + 0.45, { form: 'flat', noLine: true, clip: HO });
    P.stamp(CR, ['4...4', '44.44', '.444.', '..4..'], { '4': 4 }, cr);
  }
  const OBI = c.L('obi', M.black, tz + 0.6, { form: 'cyl', sep: true });
  band(c, OBI, Fc, -3.6, 5.6, 4.4, 3.6);
  const CORD = c.L('cord', M.gold, tz + 0.65, { form: 'flat', noLine: true, clip: OBI });
  band(c, CORD, Fc, -3.6, 5.7, 4.5, 1);
  // scabbard at the left hip
  {
    const so = at(Fp, 5.6, 2.5, 1);
    const sd = vn(va(vm(vn(Fp.z), -1), [0, -0.35, 0]));
    const SC = c.L('saya', M.black, zOf(c, so) + 0.2, { form: 'cyl', sep: true });
    P.stroke(SC, [c.pr(va(so, vm(sd, -6))), c.pr(va(so, vm(sd, 18)))], [2.6, 2.2]);
    P.dot(SC, c.pr(va(so, vm(sd, -5))).x, c.pr(va(so, vm(sd, -5))).y, 5, true);
  }

  // ---------------------------------------------------------------- arms with wide hanging sleeves
  const aLook = { upper: M.indigo, fore: M.indigo, hand: M.skin, w: [4.4, 4.2, 3.6, 3.8, 3], handR: 2 };
  const arms = (['R', 'L'] as const).map((side) => {
    const a = arm(c, B, side, aLook);
    const sh = side === 'R' ? B.shR : B.shL, el = side === 'R' ? B.elR : B.elL, h = side === 'R' ? B.hR : B.hL;
    const sl = c.strand('sleeve' + side);
    const SL = c.L('sleeve' + side, M.indigo, a.az + 0.15, { form: 'round', sep: true });
    const cuff = vlerp(el, h, 0.55);
    const hang = sl.length ? sl[sl.length - 1] : va(cuff, [0, -7, 0]);
    const mid = sl.length ? sl[1] : va(el, [0, -6, 0]);
    P.poly(SL, hull([sh, el, cuff, va(cuff, [0, -1.5, 0]), hang, mid, va(sh, [0, -2, 0])].map((q) => c.pr(q))));
    const TRm = c.L('sleeveTrim' + side, M.white, a.az + 0.16, { form: 'flat', noLine: true, clip: SL });
    P.line(TRm, c.pr(cuff), c.pr(hang), 4);
    return a;
  });

  // ---------------------------------------------------------------- nodachi
  const sword = (q: Pose) => {
    const Bq = q === p ? B : body(q, D);
    const Dd = vn(v3(q, 'sw'));
    const h = vlerp(Bq.hR, Bq.hL, 0.35);
    return { h, Dd, tip: va(h, vm(Dd, 30)) };
  };
  const SW = sword(p);
  {
    const { h, Dd } = SW;
    let Nn = vn(v3(p, 'swN'));
    const W = vn(vcross(Dd, Nn).every((x) => Math.abs(x) < 1e-4) ? [0, 0, 1] : vcross(Dd, Nn));
    const sz = Math.max(...arms.map((a) => a.az)) + 0.4;
    // gentle curve: the blade bows toward its back (W)
    const len = 30;
    const edge: V3[] = [], back: V3[] = [];
    for (let i = 0; i <= 6; i++) {
      const k = i / 6, d = 3 + k * (len - 3), bow = Math.sin(k * Math.PI) * 1.4;
      const w = k > 0.92 ? 1.6 * (1 - (k - 0.92) / 0.08) + 0.1 : 1.6;
      edge.push(va(h, va(vm(Dd, d), vm(W, -w + bow))));
      back.push(va(h, va(vm(Dd, d), vm(W, w * 0.4 + bow))));
    }
    const BL = c.L('blade', M.blade, sz, { form: 'metal' });
    P.poly(BL, [...edge, ...back.reverse()].map((q) => c.pr(q)));
    P.lines(BL, edge.slice(1, 6).map((q) => c.pr(va(q, vm(W, 0.6)))), 5, true);
    // tsuba + wrapped grip
    const TS = c.L('tsuba', M.gold, sz + 0.05, { form: 'metal', sep: true });
    P.ellipse(TS, c.pr(va(h, vm(Dd, 2.6))), 2.4, 2);
    const GR = c.L('tsuka', M.black, sz - 0.05, { form: 'cyl', sep: true });
    const g0 = c.pr(va(h, vm(Dd, -7))), g1 = c.pr(va(h, vm(Dd, 2)));
    P.stroke(GR, [g0, g1], 2.6);
    for (let k = 0; k < 4; k++) { const q = lerp2(g0, g1, (k + 0.5) / 4); P.dot(GR, q.x, q.y, 4, true); }
  }
  if (n(p, 'sm') > 0.5) smearArc(c, M.smear, zOf(c, SW.h) + 3, (q) => { const s = sword(q); return [s.tip, va(s.h, vm(s.Dd, 10))]; });

  // ---------------------------------------------------------------- head
  const hz = zOf(c, Fh.o) + 1;
  const hf = facing(c, Fh.z);
  const HB = c.L('hairBack', M.hair, hz - 0.6, { form: 'round' });
  volume(c, HB, [ring(Fh, 6, 4.8, 4.6, 14, -0.8), ring(Fh, 2, 7.3, 6.8, 14, -1.4), ring(Fh, -4, 7, 5.4, 14, -2.6)]);
  face(c, Fh, p, { skin: M.skin, eye: M.eye, eyeY: -0.8, eyeX: 2.6, eyeH: 3, iris: [232, 154, 42], blush: [240, 150, 150], r: 7.1, elTop: 22, elBot: -58, az: 72 }, hz + 0.1);
  // bangs: pointed locks over the brow, side locks framing the face
  {
    const BG = c.L('bangs', M.hair, hz + 0.3, { form: 'round', sep: true });
    const locks: [number, number][] = [[-5, 1.8], [-2.4, 3], [0.2, 2.2], [2.8, 3.2], [5, 2]];
    for (const [x, y] of locks) {
      const root = at(Fh, x * 0.7, 6.6, 3.4), tip = at(Fh, x, y, 7.2);
      if (facing(c, vs(tip, Fh.o)) < -0.1) continue;
      P.stroke(BG, [c.pr(root), c.pr(tip)], [3.6, 0.8]);
    }
    for (const sx of [-1, 1]) {
      const root = at(Fh, sx * 6.6, 3, 2.4), tip = at(Fh, sx * 6.6, -6, 2.6);
      if (facing(c, vs(tip, Fh.o)) < -0.3) continue;
      P.stroke(BG, [c.pr(root), c.pr(vlerp(root, tip, 0.5)), c.pr(tip)], [2.8, 2.4, 0.8]);
    }
    const sh = at(Fh, -2.4, 5, 5.4);
    if (facing(c, vs(sh, Fh.o)) > 0) { const q = c.pr(sh); P.dot(BG, q.x, q.y, 5, true); P.dot(BG, q.x + 1, q.y, 5, true); }
  }
  // hair tie + red ribbon at the top of the tail
  {
    const ro = at(Fh, 0, 5.6, -5.4);
    const RB = c.L('ribbon', M.red, zOf(c, ro) + 0.1, { form: 'round', sep: true });
    const q = c.pr(ro);
    P.poly(RB, [add2(q, { x: -4, y: -2 }), add2(q, { x: 0, y: 0 }), add2(q, { x: -4, y: 2 })]);
    P.poly(RB, [add2(q, { x: 4, y: -2 }), add2(q, { x: 0, y: 0 }), add2(q, { x: 4, y: 2 })]);
  }
  // fox ears: tall, white with dark tips, twitching
  for (const sx of [-1, 1]) {
    const root = at(Fh, sx * 4.4, 5.8, -0.5);
    const dir = vn(va(vm(vn(Fh.y), 1), va(vm(vn(Fh.x), sx * (0.45 + (sx > 0 ? n(p, 'ear') * 0.3 : 0))), vm(vn(Fh.z), -0.15))));
    const tip = va(root, vm(dir, 7));
    const ez = zOf(c, root) > zOf(c, Fh.o) - 0.5 ? hz + 0.4 : hz - 0.7;
    const EA = c.L('ear' + sx, M.fur, ez, { form: 'round', sep: true });
    P.stroke(EA, [c.pr(root), c.pr(vlerp(root, tip, 0.4)), c.pr(tip)], [5.2, 4.6, 0.8]);
    const ET = c.L('earTip' + sx, M.furTip, ez + 0.01, { form: 'round', clip: EA, noLine: true });
    P.stroke(ET, [c.pr(vlerp(root, tip, 0.8)), c.pr(va(tip, vm(dir, 1)))], [6, 6]);
    if (facing(c, vm(vn(Fh.z), 1)) > 0.2) P.line(EA, c.pr(vlerp(root, tip, 0.15)), c.pr(vlerp(root, tip, 0.55)), 2, true);
  }
  if (hf > 0.3) {
    const mq = c.pr(at(Fh, 0, -4.4, 6.8));
    const ML = c.L('mouth', M.skin, hz + 0.2, { form: 'flat', noLine: true });
    if (n(p, 'mouth') > 0.5) { P.dot(ML, mq.x, mq.y, 1); P.dot(ML, mq.x + 1, mq.y, 1); P.dot(ML, mq.x, mq.y + 1, 0); }
    else P.dot(ML, mq.x, mq.y, 1);
  }

  // ---------------------------------------------------------------- talismans orbiting
  {
    const k = c.anim === 'idle' || c.anim === 'run' ? c.t : c.t * 1.5;
    for (let i = 0; i < 3; i++) {
      const a = (k + i / 3) * Math.PI * 2;
      const o = va(Fc.o, [Math.cos(a) * 13, 6 + Math.sin(a * 2 + i) * 2.5, Math.sin(a) * 13]);
      const q = c.pr(o);
      const TL = c.L('talisman' + i, M.paper, zOf(c, o) + 0.2, { form: 'flat' });
      P.poly(TL, [add2(q, { x: -1.5, y: -3.5 }), add2(q, { x: 1.5, y: -3.5 }), add2(q, { x: 1.5 + Math.sin(a) * 0.6, y: 3.5 }), add2(q, { x: -1.5 + Math.sin(a) * 0.6, y: 3.5 })]);
      const GL = c.L('glyph' + i, M.ink, zOf(c, o) + 0.21, { form: 'flat', noLine: true, clip: TL });
      P.line(GL, add2(q, { x: 0, y: -2 }), add2(q, { x: 0, y: 2 }), 3);
      P.dot(GL, q.x - 1, q.y - 1, 3);
    }
  }
  // foxfire around the hands while channelling
  if (n(p, 'glow') > 0.3) {
    const GL = c.L('foxfire', M.fox, hz + 2, { form: 'glow', noInk: true, noLine: true, noCast: true });
    const g = n(p, 'glow');
    for (let i = 0; i < 4; i++) {
      const a = c.t * 14 + i * 1.6;
      const o = va(SW.h, [Math.cos(a) * 6, 4 + Math.sin(a * 1.3) * 4, Math.sin(a) * 6]);
      P.ellipse(GL, c.pr(o), 1.6 * g, 2.2 * g);
    }
  }
  restore();
  void hull; void band;
  return { head: S(Fh.o), chest: S(Fc.o), tip: S(SW.tip), handR: S(B.hR), handL: S(B.hL) };
}

const tailRest = (sx: number) => (p: Pose) => {
  const B = body(p, D);
  const fan = n(p, 'tailFan');
  return va(va(vm(vn(B.Fp.z), -1), vm(vn(B.Fp.x), sx * (0.35 + fan * 0.6))), [0, 0.35 + fan * 0.6, 0]);
};
// ------------------------------------------------------------------ rig sketch (shared humanoid rig motion, drawn over)
const SK: SketchOpts = { rig: SRC.BODY, fit: (q) => body({ ...base, ...q }, D), arm: D.upper + D.fore, leg: D.thigh + D.shin + D.ank, K: 32.7, map: { wpn: 'sw' }, pre: (p) => twoHand(p, 0.12) };
const RG = SRC.ANIMS;
const swN = (_t: number, p: Pose): Pose => {
  const d = vn(p.sw as V3);
  const up: V3 = Math.abs(d[2]) > 0.9 ? [0, 1, 0] : [0, 0, -1];
  return { swN: vn(vcross(d, up)) };
};
const rs = (an: string, extra?: (t: number, p: Pose) => Pose) => {
  const R = RG[an];
  return { frames: R.frames, loop: R.loop, dur: R.dur, sample: sketch(base, R.pose, SK, extra) };
};
const A: Record<string, AnimSpec> = {
  idle: rs('idle', swN),
  run: rs('run', (t, p) => ({ ...swN(t, p), ear: 1 })),
  attack: rs('attack', swN),
  cast: rs('cast', (t, p) => ({ ...swN(t, p), glow: p.glow })),
  special: rs('special', (t, p) => ({ ...swN(t, p), tailFan: Math.min(1, (p.glow as number) * 1.2), glow: p.glow })),
  hit: rs('hit', swN),
  death: rs('death', swN),
  victory: rs('victory', (t, p) => ({ ...swN(t, p), tailFan: 0.6 })),
  attack2: { frames: 12, loop: false, dur: 0.85, sample: attack2 },
};
const H: Hero2 = {
  id: 'sayo', W: 104, H: 104, ax: 52, ay: 90, stride: 1 / (2 * SRC.STRIDE * SK.K), bust: 50, scale: 1.2,
  anims: A,

  strands: {
    pony: { root: (p) => at(body(p, D).Fh, 0, 5.6, -5.6), rest: (p) => va(vm(vn(body(p, D).Fh.z), -0.8), [0, -0.6, 0]), segs: 4, len: 15, stiff: 0.13, damp: 0.82, grav: 0.12 },
    tailL: { root: (p) => at(body(p, D).Fp, 0, -2, -4.5), rest: tailRest(1), segs: 4, len: 15, stiff: 0.14, damp: 0.82 },
    tailC: { root: (p) => at(body(p, D).Fp, 0, -2, -4.5), rest: tailRest(0), segs: 4, len: 16, stiff: 0.12, damp: 0.84 },
    tailR: { root: (p) => at(body(p, D).Fp, 0, -2, -4.5), rest: tailRest(-1), segs: 4, len: 15, stiff: 0.14, damp: 0.82 },
    sleeveR: { root: (p) => body(p, D).elR, rest: () => [0, -1, -0.2], segs: 2, len: 7, stiff: 0.25, damp: 0.75 },
    sleeveL: { root: (p) => body(p, D).elL, rest: () => [0, -1, -0.2], segs: 2, len: 7, stiff: 0.25, damp: 0.75 },
  },
  draw,
};
export default H;
