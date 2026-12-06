/**
 * Sable, the Ink Wraith — Blademaster / Arcanist, cost 5.
 * A shapeshifter of living ink: a deep hood over a white porcelain mask with
 * a single red brush stroke, a long robe whose hem drips and dissolves,
 * four ink tendrils curling from the back, and a giant calligraphy brush
 * whose bristles are a glossy ink blade.
 */
import { sketch, type SketchOpts } from './sketch';
import * as SRC from '../pix/akane';
import { twoHand } from '../pix/humanoid';
import type { AnimSpec } from './hero';
import type { Hero2, Ctx } from './hero';
import { type Mat, add2, lerp2 } from './paint';
import { ramp, tones } from './color';
import { E, track, type Pose, type V3, va, vs, vm, vn, vlerp, vcross } from './pose';
import { at, ring, volume, facing, hull } from './kit';
import { body, squash, zOf, arm, band, runCycle, smearArc, n, v3, type Dims } from './human';

const M = {
  robe: { ramp: ramp('#262844', { shift: 9, cool: 250, spread: 1.4 }) } as Mat,
  robe2: { ramp: ramp('#4c3c7a', { shift: 9, cool: 270, spread: 1.3 }) } as Mat,
  ink: { ramp: tones('#06060e', '#101224', '#1e2240', '#3a4272', '#8a9ad8', '#e8eeff'), form: 'round' } as Mat,
  mask: { ramp: ramp('#ece6e0', { shift: 6, cool: 240, spread: 0.9 }) } as Mat,
  red: { ramp: ramp('#d0283a', { shift: 8 }), form: 'flat' } as Mat,
  hand: { ramp: ramp('#c8c0d0', { shift: 6, cool: 250 }) } as Mat,
  gold: { ramp: ramp('#d8a84a', { shift: 10, cool: 10 }), form: 'metal' } as Mat,
  wood: { ramp: ramp('#5a2a2a', { shift: 8, cool: 330 }), form: 'cyl' } as Mat,
  eye: { ramp: tones('#ff2a4a', '#ff4a5a', '#ff8a8a', '#ffd0d0', '#ffffff', '#ffffff'), form: 'glow', emis: 1 } as Mat,
  smear: { ramp: tones('#06060e', '#141830', '#262c50', '#3a4272', '#5a64a0', '#8a9ad8'), form: 'flat', ink: [4, 4, 10] } as Mat,
  spark: { ramp: tones('#5a3aff', '#7a5aff', '#a88aff', '#d4c4ff', '#f4f0ff', '#ffffff'), form: 'glow', emis: 1 } as Mat,
};
const INK: [number, number, number] = [8, 6, 16];
for (const m of Object.values(M)) if (!m.ink) m.ink = [0, 1, 2].map((i) => Math.round(m.ramp[0][i] * 0.5 + INK[i] * 0.5)) as [number, number, number];

const D: Dims = { shin: 10, thigh: 10, upper: 8.4, fore: 8.4, ank: 2.4, hipW: 3, shW: 6, chest: 10.5, head: 15.6, hs: 1.1 };

const base: Pose = {
  pel: [0, 20, 0], yaw: -10, lean: 8, roll: 0, hYaw: 6, hTilt: 4, hRoll: 0,
  fR: [-3.6, 0, -1.5], fL: [3.6, 0, 2], tR: 0, tL: 0,
  hR: [-5, 17, 7], hL: [2, 21, 8],
  br: [0.25, 1, 0.35], sm: 0, lash: 0, sink: 0, sq: 1, glow: 0, eye: 1,
};

const idle = track(base, [
  { t: 0, p: {} },
  { t: 0.5, p: { pel: [0, 19.4, 0.2], hR: [-5, 16.4, 7.2], hL: [2, 20.4, 8.2], lean: 10, lash: 0.15 }, e: E.io },
  { t: 1, p: {}, e: E.io },
], true);

const run = track(base, runCycle({ pelY: 19.6, bounce: 0.8, lean: 28, stride: 8, lift: 3, swing: 2, hR: [-6, 14, -6], hL: [4, 16, 2], extra: (s) => ({ br: [0.1, 0.25, -1], hYaw: 0, lash: 0.3 + s * 0.1 }) }).map((p, i) => ({ t: i / 8, p, e: E.lin })), true, 0.6);

// attack: a sweeping horizontal brush stroke
const attack = track(base, [
  { t: 0, p: {} },
  { t: 0.26, p: { pel: [0, 19.4, -1], yaw: -40, lean: 6, hR: [-9, 20, -2], hL: [-5, 21, 1], br: [-1, 0.2, -0.3], hYaw: 30, sq: 0.97 }, e: E.out },
  { t: 0.36, p: { pel: [0, 19.2, -1.2], yaw: -42, hR: [-9.4, 20, -2.4], hL: [-5.4, 21, 0.8] }, e: E.io },
  { t: 0.46, p: { pel: [0, 19.8, 3], yaw: 0, lean: 14, hR: [-2, 18, 12], hL: [2, 18.5, 10], br: [0, 0.05, 1], sm: 1, fL: [3.6, 0, 5], sq: 1.03 }, e: E.in },
  { t: 0.56, p: { pel: [0, 19.6, 3.4], yaw: 32, lean: 12, hR: [8, 18, 8], hL: [6, 18.5, 6], br: [1, 0.05, 0.2], sm: 1, hYaw: -14 }, e: E.lin },
  { t: 0.7, p: { pel: [0, 19.4, 3], yaw: 36, hR: [8.4, 17.6, 7], hL: [6, 18, 5], br: [1, -0.1, -0.2], sm: 0, sq: 0.98 }, e: E.out3 },
  { t: 1, p: {}, e: E.io },
], false, 0.6);

// cast (Ink Lash): the tendrils whip forward while the brush paints a sigil
const cast = track(base, [
  { t: 0, p: {} },
  { t: 0.25, p: { pel: [0, 21, -1], lean: -8, yaw: 0, hYaw: 0, hR: [-4, 26, 8], hL: [3, 24, 9], br: [0, 1, 0.2], lash: -0.4, glow: 0.5, sq: 1.03 }, e: E.out },
  { t: 0.45, p: { pel: [0, 19, 2], lean: 18, hR: [-3, 15, 12], hL: [3, 16, 11], br: [0, -0.3, 1], lash: 1.3, glow: 1, sm: 1, sq: 0.96 }, e: E.in3 },
  { t: 0.62, p: { lash: 1.1, sm: 0, glow: 1 }, e: E.out },
  { t: 1, p: { lash: 0, glow: 0 }, e: E.io },
], false, 0.5);

// special (Abyssal Calligraphy): melts into a pool of ink, then bursts up mid-stroke
const special = track(base, [
  { t: 0, p: {} },
  { t: 0.15, p: { pel: [0, 21, 0], lean: -6, hR: [-6, 30, 4], hL: [6, 30, 4], br: [0, 1, 0], glow: 1, sq: 1.04 }, e: E.out },
  { t: 0.4, p: { sink: 1, sq: 0.6, pel: [0, 12, 0], glow: 1, eye: 1.5 }, e: E.in },
  { t: 0.62, p: { sink: 1, sq: 0.55 }, e: E.lin },
  { t: 0.74, p: { sink: 0, sq: 1.12, pel: [0, 24, 2], lean: 20, yaw: -30, hR: [-8, 30, 4], hL: [-4, 30, 6], br: [-0.4, 1, -0.3], glow: 1 }, e: E.out },
  { t: 0.84, p: { sq: 0.95, pel: [0, 19, 3], yaw: 30, lean: 16, hR: [6, 14, 12], hL: [4, 15, 10], br: [0.5, -0.6, 1], sm: 1 }, e: E.in3 },
  { t: 1, p: { sm: 0, glow: 0, eye: 1 }, e: E.out },
], false, 0.5);

const hit = track(base, [
  { t: 0, p: {} },
  { t: 0.3, p: { pel: [0, 19.4, -3], lean: -8, hTilt: -10, eye: 0.3, sq: 0.96, lash: -0.3 }, e: E.out3 },
  { t: 1, p: {}, e: E.io },
], false);

const death = track(base, [
  { t: 0, p: {} },
  { t: 0.25, p: { pel: [0, 19, -2], lean: -10, hTilt: -14, eye: 0.4 }, e: E.out },
  { t: 1, p: { sink: 1, sq: 0.5, pel: [0, 10, 0], eye: 0, lean: 20, hR: [-8, 6, 6], hL: [6, 6, 7], br: [-1, 0, 0.2] }, e: E.in },
], false, 0.4);

const victory = track(base, [
  { t: 0, p: {} },
  { t: 0.35, p: { pel: [0, 20.5, 0], yaw: 0, lean: 0, hYaw: 0, hR: [-3, 24, 8], hL: [3, 23, 8], br: [0, 1, 0.1], lash: 0.6, glow: 0.4 }, e: E.out },
  { t: 0.6, p: { hR: [-2, 23, 9], br: [0.6, 0.6, 0.6], sm: 1, hTilt: -6 }, e: E.io },
  { t: 1, p: { pel: [0, 20.4, 0], yaw: 0, hR: [-3, 22, 8], hL: [3, 22, 8], br: [0.4, 1, 0.2], sm: 0, lash: 0.4, hTilt: -6, glow: 0.2 }, e: E.io },
], false);

function draw(c: Ctx) {
  const p = c.pose;
  const { S, restore } = squash(c, n(p, 'sq', 1));
  const B = body(p, D);
  const { Fp, Fc, Fh } = B;
  const P = c.P;
  const tz = zOf(c, Fc.o);
  const sink = n(p, 'sink');

  // ---------------------------------------------------------------- ink pool at the feet
  {
    const PO = c.L('pool', M.ink, -40, { form: 'flat', noLine: true, noCast: true, base: 1 });
    const q = c.pr([0, 0, 0]);
    P.ellipse(PO, q, 9 + sink * 7, 3 + sink * 2.4);
    P.dot(PO, q.x - 3, q.y - 1, 3);
  }
  if (sink > 0.9) {
    // just a bubbling pool and the mask's eyes peeking
    const q = c.pr([0, 0, 0]);
    const EY = c.L('poolEyes', M.eye, -39, { form: 'glow', noInk: true, noLine: true, noCast: true });
    P.dot(EY, q.x - 2, q.y - 1, 4); P.dot(EY, q.x + 2, q.y - 1, 4);
    const BU = c.L('bubbles', M.ink, -38.9, { form: 'round' });
    for (let i = 0; i < 3; i++) P.ellipse(BU, add2(q, { x: -6 + i * 6, y: -2 - ((c.f + i) % 3) }), 1.6, 1.6);
    restore();
    return { head: S([0, 4, 0]), chest: S([0, 3, 0]), tip: S([0, 2, 0]), handR: S([0, 2, 0]), handL: S([0, 2, 0]) };
  }

  // ---------------------------------------------------------------- tendrils from the back
  const lash = n(p, 'lash');
  for (let i = 0; i < 4; i++) {
    const sx = i < 2 ? -1 : 1, hi = i % 2;
    const root = at(Fc, sx * 3, 5 - hi * 4, -3.6);
    const out = vn(va(vm(vn(Fc.x), sx * (0.8 - lash * 0.3)), va(vm(vn(Fc.z), -1 + lash * 2.1), [0, 0.3 + hi * -0.5 + lash * 0.1, 0])));
    const len = 13 + lash * 9 + hi * 2;
    const pts: V3[] = [];
    for (let k = 0; k <= 5; k++) {
      const s = k / 5;
      const wig = Math.sin(c.t * Math.PI * 2 + i * 1.7 + s * 3) * 2.2 * s;
      pts.push(va(root, va(vm(out, s * len), [0, wig + (lash > 0.5 ? 0 : -s * s * 3), sx * wig * 0.4])));
    }
    const z = zOf(c, pts[3]);
    const T = c.L('tendril' + i, M.ink, z, { form: 'cyl' });
    P.stroke(T, pts.map((q) => c.pr(q)), [3.6, 3.2, 2.6, 2, 1.4, 0.6]);
    // hooked tip
    const tq = c.pr(pts[5]);
    P.dot(T, tq.x + sx, tq.y - 1, 3, true);
  }

  // ---------------------------------------------------------------- robe: chest to the ground, belled and dripping
  const front = facing(c, Fc.z);
  const groundRing = (y: number, r: number, k = 16) => Array.from({ length: k }, (_, i) => { const a = (i / k) * Math.PI * 2; return va([Fp.o[0], 0, Fp.o[2]], [Math.cos(a) * r, y, Math.sin(a) * r * 0.85]) as V3; });
  const RB = c.L('robe', M.robe, tz - 0.2, { form: 'round' });
  const lowR = 7.6 + Math.abs(v3(p, 'fL')[2] - v3(p, 'fR')[2]) * 0.25;
  volume(c, RB, [ring(Fc, 8, 5.6, 4), ring(Fc, 2, 5.2, 4), ring(Fp, 0, 6, 4.8), groundRing(3.4, lowR + 0.4), groundRing(1.2, lowR)]);
  // hem: drips falling from the edge and ragged teeth
  {
    const DR = c.L('drips', M.ink, tz - 0.15, { form: 'round', noLine: true });
    const pts = groundRing(1.4, lowR, 14);
    const mid = zOf(c, [Fp.o[0], 1.4, Fp.o[2]]);
    pts.forEach((q, i) => {
      if (zOf(c, q) < mid - 0.5) return;
      const qq = c.pr(q);
      const len = 1 + ((i * 7 + c.f) % 4);
      P.stroke(DR, [qq, add2(qq, { x: 0, y: len })], [1.6, 0.8]);
      if ((i + c.f) % 5 === 0) P.dot(DR, qq.x, qq.y + len + 2, 2);
    });
  }
  // a violet inner panel down the front, and a silver trim line
  if (front > -0.1) {
    const IP = c.L('panel', M.robe2, tz + 0.1, { form: 'round', clip: RB, noLine: true });
    P.poly(IP, [c.pr(at(Fc, -1.4, 6, 4.2)), c.pr(at(Fc, 1.4, 6, 4.2)), c.pr(at(Fp, 2.6, -8, 6)), c.pr([Fp.o[0] + 3.6, 1, Fp.o[2] + lowR * 0.85]), c.pr([Fp.o[0] - 3.6, 1, Fp.o[2] + lowR * 0.85]), c.pr(at(Fp, -2.6, -8, 6))]);
    const RD = c.L('glyphs', M.red, tz + 0.12, { form: 'flat', noLine: true, clip: IP });
    for (let k = 0; k < 3; k++) { const q = c.pr(at(Fp, 0, -2 - k * 5, 5.6)); P.line(RD, add2(q, { x: -1, y: 0 }), add2(q, { x: 1, y: 1 }), 3); P.dot(RD, q.x, q.y - 1, 3); }
  }
  // a ragged mantle over the shoulders
  {
    const MN = c.L('mantle', M.robe2, Math.max(tz + 0.5, zOf(c, B.shR), zOf(c, B.shL)) + 0.8, { form: 'round' });
    volume(c, MN, [ring(Fc, 10.4, 5, 3.8), ring(Fc, 8, 10, 6.4), ring(Fc, 3, 11, 7)]);
    const rim = ring(Fc, 3, 11, 7, 18);
    const mid = zOf(c, at(Fc, 0, 3, 0));
    rim.forEach((q, i) => { if (zOf(c, q) < mid - 0.5) return; const qq = c.pr(q); P.stroke(MN, [qq, add2(qq, { x: 0, y: 2 + (i % 3) })], [2.4, 0.6]); });
  }
  const SA = c.L('sash', M.red, tz + 0.3, { form: 'cyl', sep: true });
  band(c, SA, Fp, 1.5, 6.1, 4.9, 1.8);

  // ---------------------------------------------------------------- arms: wide sleeves, pale hands
  const aLook = { upper: M.robe, fore: M.robe, hand: M.hand, w: [4.4, 4.6, 4.8, 5.6, 5.4], handR: 1.9 };
  const arms = (['R', 'L'] as const).map((side) => arm(c, B, side, aLook));

  // ---------------------------------------------------------------- the brush blade
  const brush = (q: Pose) => {
    const Bq = q === p ? B : body(q, D);
    const Dd = vn(v3(q, 'br'));
    const h = vlerp(Bq.hR, Bq.hL, 0.5);
    return { h, Dd, tip: va(h, vm(Dd, 34)), butt: va(h, vm(Dd, -10)) };
  };
  const BR = brush(p);
  {
    const { h, Dd, butt } = BR;
    const bz = Math.max(...arms.map((a) => a.az)) + 0.4;
    const WD = c.L('shaft', M.wood, bz - 0.1, { form: 'cyl' });
    P.stroke(WD, [c.pr(butt), c.pr(va(h, vm(Dd, 14)))], 2);
    const FE = c.L('ferrule', M.gold, bz, { form: 'metal', sep: true });
    P.stroke(FE, [c.pr(va(h, vm(Dd, 13))), c.pr(va(h, vm(Dd, 16)))], 3.2);
    P.ellipse(FE, c.pr(butt), 1.6, 1.6);
    // tassel at the butt
    const TS = c.L('tassel', M.red, bz - 0.2, { form: 'round', sep: true });
    const bq = c.pr(butt);
    P.stroke(TS, [bq, add2(bq, { x: 1, y: 4 }), add2(bq, { x: 0, y: 7 })], [1.2, 1.6, 0.6]);
    // bristle blade: a fat teardrop of glossy ink tapering to a point
    const side = vn(vcross(Dd, [0, 0, 1]).every((x) => Math.abs(x) < 1e-3) ? [1, 0, 0] : vcross(Dd, [0, 0, 1]));
    const blade: V3[] = [];
    const L0 = 15, L1 = 35;
    for (let i = 0; i <= 8; i++) { const k = i / 8; blade.push(va(h, va(vm(Dd, L0 + k * (L1 - L0)), vm(side, Math.sin(Math.min(1, k * 1.6) * Math.PI * 0.5) * (1 - k) * 5.4 + 0.3)))); }
    for (let i = 8; i >= 0; i--) { const k = i / 8; blade.push(va(h, va(vm(Dd, L0 + k * (L1 - L0)), vm(side, -(Math.sin(Math.min(1, k * 1.6) * Math.PI * 0.5) * (1 - k) * 3.6 + 0.3))))); }
    const BL = c.L('bristle', M.ink, bz + 0.05, { form: 'round', glint: true } as never);
    P.poly(BL, blade.map((q) => c.pr(q)));
    // gloss streak
    P.line(BL, c.pr(va(h, va(vm(Dd, 18), vm(side, 1)))), c.pr(va(h, vm(Dd, 26))), 4, true);
  }
  if (n(p, 'sm') > 0.5) smearArc(c, M.smear, zOf(c, BR.h) + 3, (q) => { const s = brush(q); return [va(s.h, vm(s.Dd, 34)), va(s.h, vm(s.Dd, 16))]; }, 2);

  // ---------------------------------------------------------------- hood and mask
  const hz = zOf(c, Fh.o) + 1;
  const hf = facing(c, Fh.z);
  const HD = c.L('hood', M.robe, hz - 0.5, { form: 'round' });
  volume(c, HD, [ring(Fh, 8.4, 1.4, 1.4, 8, -5), ring(Fh, 5.6, 6.4, 6, 14, -1.8), ring(Fh, 1, 7.6, 7.2, 14, -0.6), ring(Fh, -5, 6.4, 6, 14, 0), ring(Fc, 9.6, 5.4, 4.4, 14)]);
  if (hf > -0.05) {
    // the dark opening of the hood
    const op: V3[] = [];
    for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; op.push(at(Fh, Math.cos(a) * 5, Math.sin(a) * 5.6 - 0.8, 6.6)); }
    const OP = c.L('hoodIn', M.ink, hz - 0.3, { form: 'flat', noLine: true, clip: HD });
    P.poly(OP, hull(op.map((q) => c.pr(q))));
    // the porcelain mask: an oval with a pointed chin
    const mk: V3[] = [];
    for (let i = 0; i < 14; i++) { const a = (i / 14) * Math.PI * 2; const r = 4.2 + (Math.sin(a) < -0.6 ? 1.4 : 0); mk.push(at(Fh, Math.cos(a) * 3.8, Math.sin(a) * r - 0.8, 6.2 + Math.sin(a) * 0.4)); }
    const MK = c.L('mask', M.mask, hz - 0.2, { form: 'round', clip: OP, shade: 0.6 });
    P.poly(MK, hull(mk.map((q) => c.pr(q))));
    // eye slits (they glow red) and the red brush stroke over one eye
    const ey = n(p, 'eye');
    const EY = c.L('maskEye', M.eye, hz - 0.15, { form: 'glow', noInk: true, noLine: true, clip: MK, noCast: true });
    for (const sx of [-1, 1]) {
      const a = c.pr(at(Fh, sx * 1.1, 0.2, 6.8)), b = c.pr(at(Fh, sx * 2.8, 0.8, 6.6));
      if (ey > 0.2) P.line(EY, a, b, ey > 1.2 ? 5 : 3);
    }
    const RS = c.L('maskStroke', M.red, hz - 0.14, { form: 'flat', noLine: true, clip: MK });
    P.stroke(RS, [c.pr(at(Fh, 1.6, 3.2, 6.4)), c.pr(at(Fh, 2.4, 0, 6.8)), c.pr(at(Fh, 1.4, -3.6, 6.6))], [1.6, 1.2, 0.4]);
  }

  // ---------------------------------------------------------------- arcane ink sparks while casting
  if (n(p, 'glow') > 0.3) {
    const SP = c.L('sparks', M.spark, hz + 2, { form: 'glow', noInk: true, noLine: true, noCast: true });
    for (let i = 0; i < 6; i++) {
      const a = c.t * 11 + i * 1.05;
      const o = va(BR.h, [Math.cos(a) * 8, 6 + Math.sin(a * 1.7) * 6, Math.sin(a) * 8]);
      const q = c.pr(o);
      P.dot(SP, q.x, q.y, i % 2 ? 5 : 3);
    }
  }
  restore();
  void lerp2; void vs;
  return { head: S(Fh.o), chest: S(Fc.o), tip: S(BR.tip), handR: S(B.hR), handL: S(B.hL) };
}

// ------------------------------------------------------------------ rig sketch (shared humanoid rig motion, drawn over)
const SK: SketchOpts = { rig: SRC.BODY, fit: (q) => body({ ...base, ...q }, D), arm: D.upper + D.fore, leg: D.thigh + D.shin + D.ank, K: 35, map: { wpn: 'br' }, pre: (p) => twoHand(p, 0.12) };
const RG = SRC.ANIMS;
const own = { cast, hit, death };
const rs = (an: string, extra?: (t: number, p: Pose) => Pose) => {
  const R = RG[an];
  return { frames: R.frames, loop: R.loop, dur: R.dur, sample: sketch(base, R.pose, SK, extra) };
};
const A: Record<string, AnimSpec> = {
  idle: rs('idle', undefined),
  run: rs('run', undefined),
  attack: rs('attack', undefined),
  cast: rs('cast', (t, p) => ({ lash: own.cast(t).lash, glow: Math.max(p.glow as number, own.cast(t).glow as number) })),
  special: rs('special', (t, p) => ({ lash: (p.glow as number) * 0.8, glow: p.glow })),
  hit: rs('hit', (t) => ({ eye: own.hit(t).eye, lash: own.hit(t).lash })),
  death: rs('death', (t) => ({ sink: own.death(t).sink, sq: own.death(t).sq, eye: own.death(t).eye })),
  victory: rs('victory', (t, p) => ({ lash: 0.4, glow: p.glow })),
};
const H: Hero2 = {
  id: 'sable', W: 112, H: 112, ax: 56, ay: 94, stride: 1 / (2 * SRC.STRIDE * SK.K), bust: 50, scale: 1.18,
  anims: A,

  draw,
};
export default H;
