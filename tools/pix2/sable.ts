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
import { body, squash, zOf, arm, band, smearArc, n, v3, type Dims } from './human';
import { swapMats, mats } from './skin';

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

// ------------------------------------------------------------------ skins
// oni: Bone Oni (epic) - crimson robe, a bone oni mask with tusks and great curled horns through the hood, a wild white mane, prayer beads, a serrated lacquer blade
// void: Void Calligrapher (legendary) - starry void robe, gilded mask with a third eye, a turning gold halo of glyph rings, a peaked hood with a gold diadem, six tendrils with gold tips, a living scroll spiralling around the body
let SKIN = '';
const MX = mats({
  bone: { ramp: ramp('#ece0c8', { shift: 7, spread: 1.1 }), form: 'round' } as Mat,
  mane: { ramp: ramp('#e8e4ec', { shift: 6, cool: 250, spread: 1.2 }), form: 'cyl' } as Mat,
  bead: { ramp: ramp('#3a1a14', { shift: 8 }), form: 'round' } as Mat,
  lacq: { ramp: tones('#2a0408', '#58101a', '#8c1a26', '#c83440', '#f07a7a', '#ffe0d8'), form: 'round' } as Mat,
  gold: { ramp: tones('#7a4a10', '#b07a1a', '#e0b040', '#ffd870', '#fff2c0', '#ffffff'), form: 'glow', emis: 1 } as Mat,
  goldM: { ramp: ramp('#e0b048', { shift: 10, cool: 10 }), form: 'metal' } as Mat,
  scroll: { ramp: ramp('#efe2c0', { shift: 7, spread: 1.1 }), form: 'cyl' } as Mat,
  star: { ramp: tones('#8a9aff', '#b0c0ff', '#d8e0ff', '#ffffff', '#ffffff', '#ffffff'), form: 'glow', emis: 1 } as Mat,
}, INK);
const SWAPS: Record<string, Record<string, Mat>> = {
  oni: {
    robe: { ramp: ramp('#5a1820', { shift: 9, cool: 340, spread: 1.4 }) },
    robe2: { ramp: ramp('#22161c', { shift: 8, cool: 330, spread: 1.3 }) },
    ink: { ramp: tones('#0c0406', '#200a10', '#3a1018', '#6a1c28', '#c84a50', '#ffd0c8'), form: 'round' },
    mask: { ramp: ramp('#ece0c8', { shift: 7, spread: 1 }) },
    red: { ramp: ramp('#c8202e', { shift: 8 }), form: 'flat' },
    eye: { ramp: tones('#ff8a1a', '#ffa83a', '#ffc870', '#ffe8b0', '#ffffff', '#ffffff'), form: 'glow', emis: 1 },
    smear: { ramp: tones('#0c0406', '#300a12', '#5a1420', '#8a2030', '#c84a50', '#f08a80'), form: 'flat', ink: [8, 2, 4] },
    spark: { ramp: tones('#c83a10', '#f06a1a', '#ffa83a', '#ffd870', '#fff4c8', '#ffffff'), form: 'glow', emis: 1 },
  },
  void: {
    robe: { ramp: tones('#06060e', '#0e0e1e', '#1a1a34', '#2c2a52', '#4a4680', '#8a86c8') },
    robe2: { ramp: ramp('#2a1c5a', { shift: 9, cool: 270, spread: 1.3 }) },
    ink: { ramp: tones('#04040a', '#0a0a1c', '#16163a', '#2a2a6a', '#6a6ad8', '#e0e0ff'), form: 'round' },
    mask: { ramp: ramp('#e0b048', { shift: 10, cool: 10 }), form: 'metal' },
    red: { ramp: ramp('#e8b848', { shift: 9 }), form: 'flat' },
    eye: { ramp: tones('#3ac8ff', '#6ad8ff', '#a8ecff', '#e0f8ff', '#ffffff', '#ffffff'), form: 'glow', emis: 1 },
    gold: { ramp: ramp('#f0c050', { shift: 10, cool: 10 }), form: 'metal' },
    smear: { ramp: tones('#04040a', '#1a1440', '#3a2a80', '#8a6a3a', '#e0b048', '#fff0b0'), form: 'flat', ink: [4, 4, 10] },
    spark: { ramp: tones('#a87a10', '#d8a82a', '#f0d04a', '#fff08a', '#fffcd0', '#ffffff'), form: 'glow', emis: 1 },
  },
};

const D: Dims = { shin: 10, thigh: 10, upper: 8.4, fore: 8.4, ank: 2.4, hipW: 3, shW: 6, chest: 10.5, head: 15.6, hs: 1.1 };

const base: Pose = {
  pel: [0, 20, 0], yaw: -10, lean: 8, roll: 0, hYaw: 6, hTilt: 4, hRoll: 0,
  fR: [-3.6, 0, -1.5], fL: [3.6, 0, 2], tR: 0, tL: 0,
  hR: [-5, 17, 7], hL: [2, 21, 8],
  br: [0.25, 1, 0.35], sm: 0, lash: 0, sink: 0, sq: 1, glow: 0, eye: 1,
};

// cast (Ink Lash): the tendrils whip forward while the brush paints a sigil
const cast = track(base, [
  { t: 0, p: {} },
  { t: 0.25, p: { pel: [0, 21, -1], lean: -8, yaw: 0, hYaw: 0, hR: [-4, 26, 8], hL: [3, 24, 9], br: [0, 1, 0.2], lash: -0.4, glow: 0.5, sq: 1.03 }, e: E.out },
  { t: 0.45, p: { pel: [0, 19, 2], lean: 18, hR: [-3, 15, 12], hL: [3, 16, 11], br: [0, -0.3, 1], lash: 1.3, glow: 1, sm: 1, sq: 0.96 }, e: E.in3 },
  { t: 0.62, p: { lash: 1.1, sm: 0, glow: 1 }, e: E.out },
  { t: 1, p: { lash: 0, glow: 0 }, e: E.io },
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
  const NT = SKIN === 'void' ? 6 : 4;
  for (let i = 0; i < NT; i++) {
    const sx = i < 4 ? (i < 2 ? -1 : 1) : i === 4 ? -1 : 1, hi = i < 4 ? i % 2 : -1;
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
    if (SKIN === 'void') {
      const GT = c.L('tTip' + i, MX.gold, z + 0.05, { form: 'glow', noInk: true, noLine: true, noCast: true });
      P.ellipse(GT, tq, 1.6, 1.6);
      P.stroke(GT, [c.pr(pts[4]), tq], [0.8, 1.2]);
    }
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
  if (SKIN === 'void') {
    const ST = c.L('robeStars', MX.star, tz - 0.1, { form: 'glow', noInk: true, noLine: true, clip: RB, noCast: true });
    for (let i = 0; i < 22; i++) {
      const a = i * 2.39996, yy = 1 + ((i * 37) % 23);
      const q = c.pr([Fp.o[0] + Math.cos(a) * (lowR - yy * 0.1), yy, Fp.o[2] + Math.sin(a) * (lowR - yy * 0.1) * 0.85]);
      const tw = (i + c.f) % 6;
      P.dot(ST, q.x, q.y, tw < 2 ? 4 : 2);
      if (tw === 0) { P.dot(ST, q.x - 1, q.y, 2); P.dot(ST, q.x + 1, q.y, 2); P.dot(ST, q.x, q.y - 1, 2); P.dot(ST, q.x, q.y + 1, 2); }
    }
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
  if (SKIN === 'oni') {
    // big prayer beads draped over the mantle, a white rope knot at the front
    const rim = ring(Fc, 8.6, 9.4, 6.4, 16);
    const mid = zOf(c, at(Fc, 0, 8.6, 0));
    const bz = Math.max(tz + 0.5, zOf(c, B.shR), zOf(c, B.shL)) + 1;
    const BD = c.L('beads', MX.bead, bz, { form: 'round', sep: true });
    rim.forEach((q, i) => { if (zOf(c, q) < mid - 0.3) return; const dip = Math.max(0, Math.cos((i / 16) * Math.PI * 2 - Math.PI / 2)); const qq = c.pr(va(q, [0, -dip * 4, 0])); P.ellipse(BD, qq, 1.7, 1.6); });
    if (front > 0) {
      const KN = c.L('beadKnot', MX.mane, bz + 0.05, { form: 'round' });
      const q = c.pr(at(Fc, 0, 4.4, 7.4));
      P.ellipse(KN, q, 1.8, 1.6);
      P.stroke(KN, [q, add2(q, { x: -1, y: 5 })], [1.2, 0.6]);
      P.stroke(KN, [q, add2(q, { x: 1.4, y: 4 })], [1.2, 0.6]);
    }
  }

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
    const TS = c.L('tassel', SKIN === 'oni' ? MX.mane : SKIN === 'void' ? MX.gold : M.red, bz - 0.2, { form: 'round', sep: true });
    const bq = c.pr(butt);
    P.stroke(TS, [bq, add2(bq, { x: 1, y: 4 }), add2(bq, { x: 0, y: 7 })], [1.2, 1.6, 0.6]);
    // bristle blade: a fat teardrop of glossy ink tapering to a point
    const side = vn(vcross(Dd, [0, 0, 1]).every((x) => Math.abs(x) < 1e-3) ? [1, 0, 0] : vcross(Dd, [0, 0, 1]));
    const blade: V3[] = [];
    const L0 = 15, L1 = SKIN === 'oni' ? 37 : SKIN === 'void' ? 38 : 35;
    const wA = SKIN === 'oni' ? 6.6 : SKIN === 'void' ? 6 : 5.4, wB = SKIN === 'oni' ? 4.2 : SKIN === 'void' ? 4.4 : 3.6;
    // oni: saw teeth along the cutting edge; void: the bristle frays into a flame-like split tip
    for (let i = 0; i <= 12; i++) {
      const k = i / 12;
      const tooth = SKIN === 'oni' && i % 2 === 1 && k > 0.1 && k < 0.85 ? 1.6 : 0;
      blade.push(va(h, va(vm(Dd, L0 + k * (L1 - L0)), vm(side, Math.sin(Math.min(1, k * 1.6) * Math.PI * 0.5) * (1 - k) * wA + 0.3 + tooth))));
    }
    if (SKIN === 'void') { blade.push(va(h, va(vm(Dd, L1 - 5), vm(side, 0.6)))); blade.push(va(h, va(vm(Dd, L1 + 1), vm(side, -1.4)))); }
    for (let i = 12; i >= 0; i--) { const k = i / 12; blade.push(va(h, va(vm(Dd, L0 + k * (L1 - L0)), vm(side, -(Math.sin(Math.min(1, k * 1.6) * Math.PI * 0.5) * (1 - k) * wB + 0.3))))); }
    const BL = c.L('bristle', SKIN === 'oni' ? MX.lacq : M.ink, bz + 0.05, { form: 'round', glint: true } as never);
    P.poly(BL, blade.map((q) => c.pr(q)));
    // gloss streak
    P.line(BL, c.pr(va(h, va(vm(Dd, 18), vm(side, 1)))), c.pr(va(h, vm(Dd, 26))), 4, true);
    if (SKIN === 'oni') {
      // a bone spine along the back of the blade
      const SP = c.L('bladeSpine', MX.bone, bz + 0.07, { form: 'round' });
      P.stroke(SP, [c.pr(va(h, va(vm(Dd, 16), vm(side, -2.6)))), c.pr(va(h, va(vm(Dd, 24), vm(side, -2.8)))), c.pr(va(h, va(vm(Dd, 32), vm(side, -1.2))))], [1.6, 1.4, 0.6]);
    }
    if (SKIN === 'void') {
      // gold ink runs along the edge and drips stars
      const GE = c.L('bladeGold', MX.gold, bz + 0.07, { form: 'glow', noInk: true, noLine: true, noCast: true });
      const e: V3[] = [];
      for (let i = 1; i <= 10; i++) { const k = i / 12; e.push(va(h, va(vm(Dd, L0 + k * (L1 - L0)), vm(side, Math.sin(Math.min(1, k * 1.6) * Math.PI * 0.5) * (1 - k) * wA - 0.4)))); }
      P.stroke(GE, e.map((q) => c.pr(q)), [0.6, 1, 1, 0.9, 0.8, 0.7, 0.6, 0.5, 0.4, 0.3]);
      for (let i = 0; i < 3; i++) { const q = c.pr(va(h, va(vm(Dd, 20 + i * 6), vm(side, 3 - i)))); P.dot(GE, q.x, q.y + 2 + ((c.f + i * 2) % 4), 4); }
    }
  }
  if (n(p, 'sm') > 0.5) smearArc(c, M.smear, zOf(c, BR.h) + 3, (q) => { const s = brush(q); return [va(s.h, vm(s.Dd, 34)), va(s.h, vm(s.Dd, 16))]; }, 2);

  // ---------------------------------------------------------------- hood and mask
  const hz = zOf(c, Fh.o) + 1;
  const hf = facing(c, Fh.z);
  if (SKIN === 'void') {
    // a turning gold halo of glyph rings behind the head
    const hc = at(Fh, 0, 2.4, -7.5);
    const HZ = zOf(c, hc);
    const HL = c.L('halo', MX.gold, HZ, { form: 'glow', noInk: true, noLine: true, noCast: true });
    const q = c.pr(hc);
    const circ = (r: number, k: number, gap: number, rot: number) => {
      for (let s = 0; s < k; s++) {
        if (s % gap === gap - 1) continue;
        const a0 = rot + (s / k) * Math.PI * 2, a1 = rot + ((s + 0.8) / k) * Math.PI * 2;
        P.stroke(HL, [add2(q, { x: Math.cos(a0) * r, y: Math.sin(a0) * r }), add2(q, { x: Math.cos(a1) * r, y: Math.sin(a1) * r })], 1.1);
      }
    };
    const rot = c.t * Math.PI * 2;
    circ(12, 24, 6, rot * 0.5);
    circ(9, 18, 100, -rot * 0.5);
    // glyph ticks between the rings
    for (let g = 0; g < 8; g++) {
      const a = -rot * 0.5 + (g / 8) * Math.PI * 2;
      const o = add2(q, { x: Math.cos(a) * 10.5, y: Math.sin(a) * 10.5 });
      P.stroke(HL, [add2(o, { x: Math.cos(a) * -1, y: Math.sin(a) * -1 }), add2(o, { x: Math.cos(a) * 1.2, y: Math.sin(a) * 1.2 })], 1.4);
    }
    // four long rays
    for (let g = 0; g < 4; g++) { const a = rot * 0.25 + g * Math.PI * 0.5 + Math.PI / 4; P.stroke(HL, [add2(q, { x: Math.cos(a) * 13, y: Math.sin(a) * 13 }), add2(q, { x: Math.cos(a) * 17, y: Math.sin(a) * 17 })], [1, 0.3]); }
  }
  if (SKIN === 'oni') {
    // a wild white mane spilling from the hood down the back
    const MN2 = c.L('mane', MX.mane, zOf(c, at(Fc, 0, 9, -5.4)), { form: 'cyl' });
    for (let k = 0; k < 7; k++) {
      const x = -4.2 + k * 1.4;
      const sw = Math.sin(c.t * Math.PI * 2 + k) * 0.8;
      P.stroke(MN2, [c.pr(at(Fh, x * 0.9, 2, -4.4)), c.pr(at(Fc, x * 1.1 + sw, 9, -5.8)), c.pr(at(Fc, x * 1.25 + sw * 1.5, 3 - (k % 3), -6.4)), c.pr(at(Fc, x * 1.3 + sw * 2, -3 - (k % 2) * 2, -6.4))], [2.6, 2.4, 1.6, 0.4]);
    }
  }
  const HD = c.L('hood', M.robe, hz - 0.5, { form: 'round' });
  if (SKIN === 'void') {
    // the hood rises to a tall swept peak
    P.stroke(HD, [c.pr(at(Fh, 0, 7.4, -3)), c.pr(at(Fh, 0, 11, -5.4)), c.pr(at(Fh, 0, 14.4, -8.6))], [4.6, 2.6, 0.6]);
  }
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
    if (SKIN === 'oni') {
      // angry brows and a fanged grin
      for (const sx of [-1, 1]) P.stroke(RS, [c.pr(at(Fh, sx * 0.8, 1.2, 6.9)), c.pr(at(Fh, sx * 3.2, 2.6, 6.5))], [1.4, 0.8]);
      P.stroke(RS, [c.pr(at(Fh, -2, -2.6, 6.6)), c.pr(at(Fh, 0, -3.2, 6.8)), c.pr(at(Fh, 2, -2.6, 6.6))], 0.9);
      const TU = c.L('tusks', MX.bone, hz - 0.1, { form: 'round' });
      for (const sx of [-1, 1]) { const a = c.pr(at(Fh, sx * 1.6, -3.2, 6.9)); P.poly(TU, [add2(a, { x: -1, y: 0 }), add2(a, { x: 1, y: 0 }), add2(a, { x: sx * 0.6, y: -3 })]); }
    } else if (SKIN === 'void') {
      // gold calligraphy across the gilded mask and a third eye
      P.stroke(RS, [c.pr(at(Fh, -2.4, -1.6, 6.6)), c.pr(at(Fh, 0, -2.6, 6.8)), c.pr(at(Fh, 2.6, -1.2, 6.6))], [0.5, 1.2, 0.4]);
      const q = c.pr(at(Fh, 0, 3, 6.6));
      const EY3 = c.L('thirdEye', M.eye, hz - 0.12, { form: 'glow', noInk: true, noLine: true, noCast: true });
      P.ellipse(EY3, q, 1.1, 1.6);
    } else P.stroke(RS, [c.pr(at(Fh, 1.6, 3.2, 6.4)), c.pr(at(Fh, 2.4, 0, 6.8)), c.pr(at(Fh, 1.4, -3.6, 6.6))], [1.6, 1.2, 0.4]);
  }
  if (SKIN === 'oni') {
    // great curled horns breaking out through the hood
    for (const sx of [-1, 1]) {
      const pts = [at(Fh, sx * 3, 5, 1.6), at(Fh, sx * 5, 8.6, 1), at(Fh, sx * 7.4, 11.4, -0.6), at(Fh, sx * 8, 14.6, -2.6), at(Fh, sx * 6.6, 16.4, -4)];
      const HN = c.L('horn' + sx, MX.bone, Math.max(hz - 0.4, zOf(c, pts[2]) + 0.2), { form: 'cyl' });
      P.stroke(HN, pts.map((q) => c.pr(q)), [3.4, 3, 2.4, 1.6, 0.4]);
      const RG2 = c.L('hornRing' + sx, MX.lacq, Math.max(hz - 0.4, zOf(c, pts[2]) + 0.2) + 0.01, { form: 'flat', noLine: true, clip: HN });
      for (const k of [1, 2]) { const a = c.pr(pts[k]); P.stroke(RG2, [add2(a, { x: -2, y: 0.5 }), add2(a, { x: 2, y: -0.5 })], 0.7); }
    }
  }
  if (SKIN === 'void') {
    // a gold diadem of three spikes over the hood's brow
    const DZ = hz - 0.32;
    const DI = c.L('diadem', MX.goldM, hf > -0.05 ? DZ : hz - 0.6, { form: 'metal', sep: true });
    for (const [x, h] of [[-3.2, 3], [0, 5.4], [3.2, 3]] as const) {
      const b0 = c.pr(at(Fh, x - 1.2, 5.6, 5.2)), b1 = c.pr(at(Fh, x + 1.2, 5.6, 5.2)), tp = c.pr(at(Fh, x, 5.6 + h, 4.4));
      P.poly(DI, [b0, b1, tp]);
    }
    P.stroke(DI, [c.pr(at(Fh, -4.6, 5.4, 4.4)), c.pr(at(Fh, 0, 6, 5.6)), c.pr(at(Fh, 4.6, 5.4, 4.4))], 1.2);
    const GM = c.L('diademGem', M.eye, (hf > -0.05 ? DZ : hz - 0.6) + 0.01, { form: 'glow', noInk: true, noLine: true, noCast: true });
    P.ellipse(GM, c.pr(at(Fh, 0, 7.2, 5.4)), 0.9, 0.9);
  }

  if (SKIN === 'void') {
    // a living scroll spiralling up around the body, written in gold
    const segs = 5, per = 5;
    const helix = (k: number): V3 => { const a = c.t * Math.PI * 2 + k * 0.42; return va([Fp.o[0], 0, Fp.o[2]], [Math.cos(a) * 12, 5 + k * 1.05, Math.sin(a) * 9]); };
    for (let sgi = 0; sgi < segs; sgi++) {
      const pts: V3[] = [];
      for (let k = 0; k <= per; k++) pts.push(helix(sgi * per + k));
      const z = zOf(c, pts[Math.floor(per / 2)]);
      const SC = c.L('scroll' + sgi, MX.scroll, z, { form: 'cyl', noCast: true });
      P.stroke(SC, pts.map((q) => c.pr(q)), sgi === 0 ? [0.6, 1.8, 2.6, 2.8, 2.8, 2.8] : sgi === segs - 1 ? [2.8, 2.8, 2.8, 2.6, 1.8, 0.6] : 2.8);
      const GL = c.L('scrollInk' + sgi, M.ink, z + 0.01, { form: 'flat', noLine: true, clip: SC, noCast: true });
      for (let k = 0; k < per; k++) { const q = c.pr(vlerp(pts[k], pts[k + 1], 0.5)); P.line(GL, add2(q, { x: -1, y: 0 }), add2(q, { x: 0, y: (k + sgi) % 2 ? 1 : -1 }), 1); }
    }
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
  skins: ['oni', 'void'],
  skin: (id) => { SKIN = id; swapMats(M, SWAPS[id], INK); },
};
export default H;
