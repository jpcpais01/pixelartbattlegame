/**
 * Tomo, the Shrine Shell — Ironclad / Oracle, cost 3.
 * An old tortoise monk: a great mossy domed shell with a tiny stone shrine
 * lantern on top, jade-green scaly skin, a wise wrinkled face with long white
 * brows and beard, a red monk's scarf, big wooden prayer beads, and a
 * shakujō bell staff with jingling bronze rings.
 */
import { sketch, type SketchOpts } from './sketch';
import * as SRC from '../pix/tobin';
import { twoHand } from '../pix/humanoid';
import type { AnimSpec } from './hero';
import type { Hero2, Ctx } from './hero';
import { type Mat, add2 } from './paint';
import { ramp, tones } from './color';
import { E, track, type Pose, type V3, va, vs, vm, vn, vlerp } from './pose';
import { at, ring, volume, facing, limb, type Frame } from './kit';
import { body, squash, zOf, arm, band, runCycle, n, v3, type Dims } from './human';

const M = {
  skin: { ramp: ramp('#8aa47e', { shift: 9, cool: 120, spread: 1.1 }) } as Mat,
  belly: { ramp: ramp('#e8d08a', { shift: 8, cool: 40 }) } as Mat,
  shell: { ramp: ramp('#7a5a3a', { shift: 9, cool: 20, spread: 1.2 }) } as Mat,
  shellRim: { ramp: ramp('#a8844a', { shift: 9, cool: 30 }) } as Mat,
  moss: { ramp: ramp('#6a9a3a', { shift: 10, cool: 110 }) } as Mat,
  stone: { ramp: ramp('#9a9aa4', { shift: 6, cool: 230 }) } as Mat,
  red: { ramp: ramp('#c8343a', { shift: 9, cool: 340 }) } as Mat,
  straw: { ramp: ramp('#d8b468', { shift: 9, cool: 30 }) } as Mat,
  wood: { ramp: ramp('#8a5a32', { shift: 8 }) } as Mat,
  bronze: { ramp: ramp('#c8963a', { shift: 10, cool: 20 }), form: 'metal' } as Mat,
  white: { ramp: tones('#9a9aa8', '#c8c8d4', '#e8e8f0', '#f8f8fc', '#ffffff', '#ffffff') } as Mat,
  eye: { ramp: tones('#1a1410', '#1a1410', '#2a2018', '#e8b84a', '#ffffff', '#ffffff'), form: 'flat' } as Mat,
  light: { ramp: tones('#e8a83a', '#f8c85a', '#ffe08a', '#fff4c8', '#ffffff', '#ffffff'), form: 'glow', emis: 1 } as Mat,
  ward: { ramp: tones('#3aa8a0', '#5ad0c0', '#8af0dc', '#c8fff0', '#f0fffa', '#ffffff'), form: 'glow', emis: 1 } as Mat,
};
const INK: [number, number, number] = [22, 26, 20];
for (const m of Object.values(M)) if (!m.ink) m.ink = [0, 1, 2].map((i) => Math.round(m.ramp[0][i] * 0.5 + INK[i] * 0.5)) as [number, number, number];

const D: Dims = { shin: 6.5, thigh: 6.5, upper: 7.4, fore: 7.4, ank: 2.4, hipW: 4.4, shW: 7.6, chest: 9.5, head: 12, hs: 1.15 };

const base: Pose = {
  pel: [0, 13.6, 0], yaw: -8, lean: 16, roll: 0, hYaw: 6, hTilt: -4, hRoll: 0,
  fR: [-5, 0, -1], fL: [5, 0, 2], tR: 0, tL: 0,
  hR: [-10, 17, 6], hL: [6, 15, 7],
  st: [0.05, 1, 0.12], sq: 1, blink: 0, tuck: 0, ring: 0, glow: 0, lamp: 0.6,
};

const idle = track(base, [
  { t: 0, p: {} },
  { t: 0.5, p: { pel: [0, 13.1, 0.2], hL: [6, 14.4, 7.2], lean: 18, hTilt: -2, ring: 0.3 }, e: E.io },
  { t: 0.72, p: { blink: 1 }, e: E.step },
  { t: 0.8, p: { blink: 0 }, e: E.step },
  { t: 1, p: {}, e: E.io },
], true);

const run = track(base, runCycle({ pelY: 13.2, bounce: 1.4, lean: 22, stride: 6, lift: 3.5, swing: 3, hR: [-10, 16, 4], hL: [6, 14, 6], extra: (s, cc) => ({ roll: cc * 6, st: [0.05, 1, 0.3], ring: Math.abs(s) }) }).map((p, i) => ({ t: i / 8, p, e: E.lin })), true, 0.6);

// attack: a two-handed thrust of the staff's bell head
const attack = track(base, [
  { t: 0, p: {} },
  { t: 0.3, p: { pel: [0, 13.2, -1.5], yaw: -20, lean: 6, hR: [-6, 20, -2], hL: [-1, 19, 1], st: [0, 0.35, 1], sq: 0.96 }, e: E.out },
  { t: 0.48, p: { pel: [0, 13.6, 2.5], yaw: 6, lean: 24, hR: [-3, 17, 10], hL: [1, 17, 13], st: [0, 0.15, 1], ring: 1, sq: 1.03, fL: [5, 0, 4.5] }, e: E.in3 },
  { t: 0.6, p: { pel: [0, 13.6, 2.6], hR: [-3, 17, 10.4], hL: [1, 17, 13.4], ring: 0.6 }, e: E.io },
  { t: 1, p: { ring: 0 }, e: E.io },
], false, 0.6);

// cast (Temple Bell): lift the staff high and strike its foot on the ground
const cast = track(base, [
  { t: 0, p: {} },
  { t: 0.3, p: { pel: [0, 14.4, 0], lean: 2, yaw: 0, hYaw: 0, hR: [-5, 30, 6], hL: [3, 25, 7], st: [0, 1, 0], ring: 1, glow: 0.5, sq: 1.03 }, e: E.out },
  { t: 0.46, p: { pel: [0, 12, 1], lean: 20, hR: [-5, 14, 9], hL: [3, 12, 9], st: [0, 1, 0.05], ring: 1, glow: 1, sq: 0.9 }, e: E.in3 },
  { t: 0.7, p: { pel: [0, 12.6, 1], lean: 16, ring: 0.6, glow: 1, sq: 0.97 }, e: E.out },
  { t: 1, p: { ring: 0, glow: 0 }, e: E.io },
], false, 0.6);

// special (Sanctuary Shell): tuck into the shell, the shell's shrine flares, then pop back out
const special = track(base, [
  { t: 0, p: {} },
  { t: 0.15, p: { pel: [0, 14, 0], lean: 4, hR: [-6, 24, 6], hL: [6, 24, 6], st: [0, 1, 0], glow: 0.6, ring: 1 }, e: E.out },
  { t: 0.32, p: { tuck: 1, pel: [0, 9, 0], lean: 10, yaw: 0, hYaw: 0, sq: 0.94, glow: 1, lamp: 2 }, e: E.in },
  { t: 0.7, p: { tuck: 1, pel: [0, 8.6, 0], sq: 0.92, glow: 1, lamp: 2.4 }, e: E.lin },
  { t: 0.84, p: { tuck: 0, pel: [0, 14.6, 0], lean: 0, sq: 1.06, hR: [-9, 22, 4], hL: [9, 22, 4], glow: 0.6, lamp: 1.2 }, e: E.out },
  { t: 1, p: { glow: 0, lamp: 0.6 }, e: E.io },
], false, 0.5);

const hit = track(base, [
  { t: 0, p: {} },
  { t: 0.3, p: { pel: [0, 13, -2.4], lean: 4, hTilt: -14, blink: 1, sq: 0.96 }, e: E.out3 },
  { t: 1, p: {}, e: E.io },
], false);

// death: topples back onto the shell, rocks, still
const death = track(base, [
  { t: 0, p: {} },
  { t: 0.25, p: { pel: [0, 13, -2], lean: -6, hTilt: -14, blink: 1 }, e: E.out },
  { t: 0.6, p: { pel: [0, 8, -3], lean: -60, fR: [-5, 3, 3], fL: [5, 4, 5], hR: [-10, 12, 2], hL: [10, 12, 2], blink: 1, lamp: 0 }, e: E.in },
  { t: 0.8, p: { pel: [0, 8.4, -3.4], lean: -70, roll: 6, fR: [-5, 6, 4], fL: [5, 5, 6] }, e: E.out },
  { t: 1, p: { pel: [0, 8, -3.2], lean: -66, roll: 0, fR: [-5, 5, 4], fL: [5, 5, 5.5], blink: 1, lamp: 0 }, e: E.io },
], false, 0.4);

const victory = track(base, [
  { t: 0, p: {} },
  { t: 0.3, p: { pel: [0, 14, 0], lean: 4, yaw: 0, hYaw: 0, hL: [2, 21, 7], ring: 1 }, e: E.out },
  { t: 0.55, p: { hR: [-9, 26, 5], st: [0.2, 1, 0], hTilt: 6, blink: 1, ring: 1, glow: 0.4 }, e: E.io },
  { t: 1, p: { pel: [0, 14, 0], hR: [-9, 25, 5], hL: [2, 21, 7], st: [0.1, 1, 0], hTilt: 8, blink: 1, ring: 0.4, glow: 0.2 }, e: E.io },
], false);

function draw(c: Ctx) {
  const p = c.pose;
  const { S, restore } = squash(c, n(p, 'sq', 1));
  const tuck = n(p, 'tuck');
  const q0 = { ...p };
  if (tuck > 0) {
    // limbs and head pull toward the shell
    q0.hR = vlerp(v3(p, 'hR'), [-6, 12, 1], tuck);
    q0.hL = vlerp(v3(p, 'hL'), [6, 12, 1], tuck);
    q0.fR = vlerp(v3(p, 'fR'), [-4, 3, 0], tuck);
    q0.fL = vlerp(v3(p, 'fL'), [4, 3, 0], tuck);
  }
  const B = body(q0, D);
  const { Fp, Fc } = B;
  const Fh: Frame = tuck > 0 ? { ...B.Fh, o: vlerp(B.Fh.o, at(Fc, 0, 6, 1), tuck * 0.8) } : B.Fh;
  const P = c.P;
  const tz = zOf(c, Fc.o);
  const back = facing(c, vm(vn(Fc.z), -1));

  // ---------------------------------------------------------------- the shell (a dome on the back)
  const So = at(Fc, 0, 0.5, -4.6);
  const SF: Frame = { o: So, x: Fc.x, y: vn(va(vm(vn(Fc.y), 0.55), vm(vn(Fc.z), -0.85))), z: Fc.y };
  // SF.y points out of the shell's dome (backward-up), SF.z points up along the spine
  const shz = zOf(c, at(SF, 0, 3, 0)) + (back > 0 ? 0.6 : -0.6);
  const SH = c.L('shell', M.shell, shz, { form: 'round', shade: 0.9 });
  const ringS = (h: number, r: number, rl: number) => Array.from({ length: 16 }, (_, i) => { const a = (i / 16) * Math.PI * 2; return at(SF, Math.cos(a) * r, h, Math.sin(a) * rl); });
  volume(c, SH, [ringS(-1, 11.4, 12.4), ringS(3.5, 10.6, 11.6), ringS(7, 7.6, 8.4), ringS(9, 3.4, 4)]);
  const RIM = c.L('shellRim', M.shellRim, shz + 0.02, { form: 'round', clip: SH, noLine: true });
  {
    const rp = ringS(-1, 11.4, 12.4).filter((q) => zOf(c, q) > shz - 4).map((q) => c.pr(q));
    rp.sort((a, b) => a.x - b.x);
    if (rp.length > 1) P.stroke(RIM, rp, 2.6, { cap: false });
  }
  if (back > -0.5) {
    // scute plates: a hexagon in the middle and plate seams radiating
    const SC = c.L('scutes', M.shell, shz + 0.03, { form: 'flat', noLine: true, clip: SH });
    const cen = at(SF, 0, 9.6, 0);
    const hex = Array.from({ length: 6 }, (_, i) => { const a = (i / 6) * Math.PI * 2; return at(SF, Math.cos(a) * 4.6, 8.4, Math.sin(a) * 5); });
    const hq = hex.map((q) => c.pr(q));
    P.lines(SC, [...hq, hq[0]], 0);
    hex.forEach((q) => { const o = at(SF, (q[0] - So[0]) * 0, 0, 0); void o; });
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; P.line(SC, hq[i], c.pr(at(SF, Math.cos(a) * 10.6, 2, Math.sin(a) * 11.6)), 0); }
    void cen;
    // moss on the crown and the tiny stone lantern
    const MO = c.L('shellMoss', M.moss, shz + 0.04, { form: 'round', clip: SH, noLine: true });
    const mq = c.pr(at(SF, 0, 9.5, 2));
    P.blob(MO, [add2(mq, { x: -6, y: 0 }), add2(mq, { x: -3, y: -3 }), add2(mq, { x: 3, y: -3 }), add2(mq, { x: 7, y: 0 }), add2(mq, { x: 2, y: 3 }), add2(mq, { x: -3, y: 2 })]);
    for (const dx of [-5, -2, 2, 5]) P.dot(MO, mq.x + dx, mq.y + 3 + (dx & 1), 1);
  }
  // shrine lantern on top of the shell (always visible, it sticks up)
  const lampBase = at(SF, 0, 9.6, 2.4);
  const LT = vs(lampBase, [0, 0, 0]);
  const lz = zOf(c, lampBase) + 0.5 + (back > -0.2 ? 0.4 : -0.2);
  {
    const q = c.pr(LT);
    const ST = c.L('lantern', M.stone, Math.max(lz, shz + 0.1), { form: 'round', sep: true });
    P.poly(ST, [add2(q, { x: -1.6, y: 0 }), add2(q, { x: 1.6, y: 0 }), add2(q, { x: 1.4, y: -3 }), add2(q, { x: -1.4, y: -3 })]);
    P.poly(ST, [add2(q, { x: -3, y: -3 }), add2(q, { x: 3, y: -3 }), add2(q, { x: 2.6, y: -7 }), add2(q, { x: -2.6, y: -7 })]);
    P.poly(ST, [add2(q, { x: -4.4, y: -7 }), add2(q, { x: 4.4, y: -7 }), add2(q, { x: 0.6, y: -10.4 }), add2(q, { x: -0.6, y: -10.4 })]);
    P.dot(ST, q.x, q.y - 11, 3);
    const LM = c.L('lanternLight', M.light, Math.max(lz, shz + 0.1) + 0.01, { form: 'glow', noInk: true, noLine: true, noCast: true });
    const la = n(p, 'lamp');
    P.ellipse(LM, add2(q, { x: 0, y: -5 }), 1.4 + la * 0.3, 1.4 + la * 0.2);
    if (la > 1.5) { P.ellipse(LM, add2(q, { x: 0, y: -5 }), 3.4, 3); }
  }

  // ---------------------------------------------------------------- legs: stumpy, scaly, clawed
  if (tuck < 0.95) for (const side of ['R', 'L'] as const) {
    const hip = side === 'R' ? B.hipR : B.hipL, knee = side === 'R' ? B.kneeR : B.kneeL, ank = side === 'R' ? B.ankR : B.ankL, foot = side === 'R' ? B.fR : B.fL;
    const lzz = zOf(c, knee);
    const LG = c.L('leg' + side, M.skin, lzz, { form: 'round', pattern: (x, y) => ((x * 3 + y * 5) % 7 === 0 ? -1 : 0), frame: { o: c.pr(hip), u: { x: 1, y: 0 }, v: { x: 0, y: 1 } } });
    limb(c, LG, hip, knee, ank, [6.4, 6.6, 5.6, 5.8, 5.2]);
    const FT = c.L('foot' + side, M.skin, lzz + 0.3, { form: 'round', sep: true });
    const fq = c.pr(va(foot, [0, 1.2, 1.4]));
    P.ellipse(FT, fq, 3.8, 2.4);
    for (const dx of [-2, 0, 2]) P.dot(FT, fq.x + dx, fq.y + 2, 5);
  }

  // ---------------------------------------------------------------- torso: plastron belly, red scarf
  const TO = c.L('torso', M.skin, tz - 0.1, { form: 'round' });
  volume(c, TO, [ring(Fp, -1, 6, 5), ring(Fc, -4, 8, 6), ring(Fc, 2, 8.4, 6), ring(Fc, 7, 6.6, 5)]);
  if (back < 0.3) {
    const PL = c.L('plastron', M.belly, tz + 0.1, { form: 'round', clip: TO, sep: true });
    volume(c, PL, [ring(Fp, -2, 4, 2, 10, 3.6), ring(Fc, 1, 5.6, 2, 10, 5), ring(Fc, 6, 4.4, 2, 10, 4.4)]);
    const SE = c.L('plastronSeam', M.belly, tz + 0.11, { form: 'flat', noLine: true, clip: PL });
    for (const y of [-5, -1, 3]) P.line(SE, c.pr(at(Fc, -4, y, 6.6)), c.pr(at(Fc, 4, y, 6.6)), 1);
    P.line(SE, c.pr(at(Fc, 0, 6, 6.6)), c.pr(at(Fp, 0, -2, 5.4)), 1);
  }
  // prayer beads draped diagonally
  {
    const BD = c.L('beads', M.wood, tz + 0.5, { form: 'round' });
    for (let i = 0; i <= 9; i++) {
      const k = i / 9;
      const a = -0.9 + k * 1.8;
      const q = at(Fc, Math.sin(a) * 7.6, 7 - k * 9 + Math.sin(k * Math.PI) * -1.5, Math.cos(a) * 6.4);
      if (facing(c, vs(q, Fc.o)) < -0.1) continue;
      const pq = c.pr(q);
      P.ellipse(BD, pq, i === 5 ? 2.2 : 1.5, i === 5 ? 2.2 : 1.5);
    }
  }
  const SC = c.L('scarf', M.red, tz + 0.6, { form: 'round', sep: true });
  band(c, SC, Fc, 7.6, 6.6, 5.2, 3.2);
  if (back < 0.2) {
    const k0 = c.pr(at(Fc, 3, 6.6, 5.6));
    P.stroke(SC, [k0, add2(k0, { x: 1, y: 5 }), add2(k0, { x: 0, y: 9 })], [2.6, 2.2, 1.4]);
  }

  // ---------------------------------------------------------------- arms
  const aLook = { upper: M.skin, fore: M.skin, hand: M.skin, w: [4.8, 4.6, 4, 4.2, 3.6], handR: 2.4, cuff: M.red };
  const arms = tuck < 0.95 ? (['R', 'L'] as const).map((side) => arm(c, B, side, aLook)) : [];

  // ---------------------------------------------------------------- the shakujō
  if (tuck < 0.5) {
    const h = B.hR;
    const Dd = vn(v3(p, 'st'));
    const top = va(h, vm(Dd, 15)), foot = va(h, vm(Dd, -14));
    const sz = (arms.length ? arms[0].az : tz) + (zOf(c, h) > tz ? 0.3 : -0.4);
    const WD = c.L('staff', M.wood, sz, { form: 'cyl' });
    P.stroke(WD, [c.pr(foot), c.pr(top)], 2);
    // bronze finial loop with rings
    const BR = c.L('finial', M.bronze, sz + 0.05, { form: 'metal', sep: true });
    const fq = c.pr(va(top, vm(Dd, 3)));
    const loop = Array.from({ length: 14 }, (_, i) => { const a = (i / 14) * Math.PI * 2; return add2(fq, { x: Math.cos(a) * 3.6, y: Math.sin(a) * 4.4 }); });
    P.stroke(BR, [...loop, loop[0]], 1.2, { cap: false });
    P.dot(BR, fq.x, fq.y - 5, 4);
    const rg = n(p, 'ring');
    for (let i = 0; i < 4; i++) {
      const sx = i < 2 ? -1 : 1, k = i % 2;
      const swing = Math.sin(c.t * Math.PI * 2 * (1 + rg * 3) + i) * rg * 1.6;
      const rq = add2(fq, { x: sx * (3.6 + swing * 0.5), y: -1 + k * 3 + swing * 0.3 });
      P.ellipse(BR, rq, 1.4, 1.4);
    }
    P.stroke(BR, [c.pr(va(top, vm(Dd, -1))), c.pr(va(top, vm(Dd, 1)))], 2.6);
    if (n(p, 'glow') > 0.3) {
      const WG = c.L('bellGlow', M.ward, sz + 2, { form: 'glow', noInk: true, noLine: true, noCast: true });
      P.ellipse(WG, fq, 1.4, 1.4);
      for (let i = 0; i < 6; i++) { const a = c.t * 9 + i; P.dot(WG, fq.x + Math.cos(a) * 6, fq.y + Math.sin(a) * 6, 4); }
    }
  }

  // ---------------------------------------------------------------- head: wise old tortoise
  const hz = zOf(c, Fh.o) + 1;
  const hf = facing(c, Fh.z);
  const neck = c.L('neck', M.skin, hz - 0.8, { form: 'cyl' });
  P.stroke(neck, [c.pr(at(Fc, 0, 6, 2)), c.pr(Fh.o)], 5);
  const HD = c.L('head', M.skin, hz, { form: 'round' });
  volume(c, HD, [ring(Fh, -3.6, 4, 4.6, 12, 0.6), ring(Fh, 0, 5.4, 6, 12, 0.6), ring(Fh, 3.4, 4.8, 5.2, 12, 0), ring(Fh, 5.4, 2.6, 3, 12, -0.4)]);
  // snout bump
  if (hf > -0.4) P.ellipse(HD, c.pr(at(Fh, 0, -1.6, 6.2)), 3.2, 2.4);
  if (hf > 0.1) {
    const blink = n(p, 'blink') > 0.5;
    const EY = c.L('eyes', M.eye, hz + 0.1, { form: 'flat', noLine: true, clip: HD });
    const BR = c.L('brows', M.white, hz + 0.2, { form: 'round', sep: true });
    for (const sx of [-1, 1]) {
      const e3 = at(Fh, sx * 2.6, 0.4, 5.6);
      if (facing(c, vs(e3, Fh.o)) < 0.15) continue;
      const q = c.pr(e3);
      if (blink) P.line(EY, add2(q, { x: -1, y: 0 }), add2(q, { x: 1, y: 0 }), 0);
      else { P.dot(EY, q.x, q.y, 0); P.dot(EY, q.x + sx * -1, q.y, 0); P.dot(EY, q.x, q.y + 1, 3); P.dot(EY, q.x + sx * -1, q.y + 1, 0); }
      // long drooping white brows
      const b0 = c.pr(at(Fh, sx * 1.4, 2.8, 5.6)), b1 = c.pr(at(Fh, sx * 6.4, 1.8, 3.6)), b2 = c.pr(at(Fh, sx * 8.6, -2, 2.4));
      P.stroke(BR, [b0, b1, b2], [1.8, 1.6, 0.6]);
    }
    // beard: a long white tuft under the chin
    const bq0 = c.pr(at(Fh, 0, -3.4, 5.2));
    P.stroke(BR, [bq0, add2(bq0, { x: 0.5, y: 4 }), add2(bq0, { x: 1.5, y: 7.5 })], [3, 2.4, 0.6]);
    // nostrils & mouth line
    const NS = c.L('mouth', M.skin, hz + 0.15, { form: 'flat', noLine: true, clip: HD });
    const mq = c.pr(at(Fh, 0, -2.4, 6.6));
    P.line(NS, add2(mq, { x: -2, y: 0 }), add2(mq, { x: 2, y: 0 }), 0);
  }
  // a wide straw kasa hat, tilted back a little, with a red cord
  {
    const KF: Frame = { o: at(Fh, 0, 4.6, -1.2), x: Fh.x, y: vn(va(vn(Fh.y), vm(vn(Fh.z), -0.18))), z: Fh.z };
    const kz = hz + 0.35;
    const KA = c.L('kasa', M.straw, kz, { form: 'round', shade: 0.8, });
    volume(c, KA, [ring(KF, 0, 8, 8, 18), ring(KF, 2.6, 5, 5, 14), ring(KF, 6.4, 0.6, 0.6, 6)]);
    const apex = c.pr(at(KF, 0, 6.4, 0));
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; const e = at(KF, Math.cos(a) * 8, 0, Math.sin(a) * 8); if (zOf(c, e) > zOf(c, KF.o) - 1) P.line(KA, apex, c.pr(e), 1, true); }
    const brim = ring(KF, 0, 8, 8, 24).filter((q) => zOf(c, q) > zOf(c, KF.o) - 0.3).map((q) => c.pr(q)).sort((a, b) => a.x - b.x);
    if (brim.length > 1) P.stroke(KA, brim, 1, { cap: false });
    const CD = c.L('kasaKnot', M.red, kz + 0.01, { form: 'round', sep: true });
    P.ellipse(CD, apex, 1.4, 1.2);
  }

  // ---------------------------------------------------------------- warding glow around him while channelling
  if (n(p, 'glow') > 0.3) {
    const WG = c.L('ward', M.ward, hz + 3, { form: 'glow', noInk: true, noLine: true, noCast: true });
    const g = n(p, 'glow');
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 + c.t * 3;
      const q = c.pr([Math.cos(a) * 15 * g, 1 + Math.sin(c.t * 10 + i) * 1.5, Math.sin(a) * 13 * g]);
      P.dot(WG, q.x, q.y, i % 2 ? 4 : 2);
    }
  }
  restore();
  return { head: S(Fh.o), chest: S(Fc.o), handR: S(B.hR), handL: S(B.hL), tip: S(va(B.hR, vm(vn(v3(p, 'st')), 17))), lantern: S(LT) };
}

// ------------------------------------------------------------------ rig sketch (shared humanoid rig motion, drawn over)
const SK: SketchOpts = { rig: SRC.BODY, fit: (q) => body({ ...base, ...q }, D), arm: D.upper + D.fore, leg: D.thigh + D.shin + D.ank, K: 29, map: { wpn: 'st', tuck: 'tuck' } };
const RG = SRC.ANIMS;

const rs = (an: string, extra?: (t: number, p: Pose) => Pose) => {
  const R = RG[an];
  return { frames: R.frames, loop: R.loop, dur: R.dur, sample: sketch(base, R.pose, SK, extra) };
};
const A: Record<string, AnimSpec> = {
  idle: rs('idle', undefined),
  run: rs('run', (t, p) => ({ ring: 0.6 })),
  attack: rs('attack', (t, p) => ({ ring: p.sm })),
  cast: rs('special', (t, p) => ({ glow: p.glow, ring: p.glow, lamp: 0.6 + (p.glow as number) })),
  special: rs('cast', (t, p) => ({ glow: Math.max(p.glow as number, p.tuck as number), lamp: 0.6 + 1.8 * (p.tuck as number) })),
  hit: rs('hit', undefined),
  death: rs('death', (t) => ({ lamp: 0.6 * (1 - t) })),
  victory: rs('victory', (t, p) => ({ ring: 0.5, blink: 1 })),
};
const H: Hero2 = {
  id: 'tomo', W: 120, H: 112, ax: 60, ay: 96, stride: 1 / (2 * SRC.STRIDE * SK.K), bust: 46, scale: 1.25,
  anims: A,

  draw,
};
export default H;
