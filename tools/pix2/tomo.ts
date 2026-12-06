/**
 * Tomo, the Shrine Shell — Ironclad / Oracle, cost 3.
 * An old tortoise monk: a great mossy domed shell with a tiny stone shrine
 * lantern on top, jade-green scaly skin, a wise wrinkled face with long white
 * brows and beard, a red monk's scarf, big wooden prayer beads, and a
 * shakujō bell staff with jingling bronze rings.
 */
import { sketch, type SketchOpts } from './sketch';
import * as SRC from '../pix/tobin';
import type { AnimSpec } from './hero';
import type { Hero2, Ctx } from './hero';
import { type Mat, add2 } from './paint';
import { ramp, tones } from './color';
import { type Pose, va, vs, vm, vn, vlerp } from './pose';
import { at, ring, volume, facing, limb, type Frame } from './kit';
import { body, squash, zOf, arm, band, n, v3, type Dims } from './human';
import { swapMats, mats } from './skin';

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

// ------------------------------------------------------------------ skins
// lotus: Lotus Pond Sage (epic) - lily pads over the shell with a blooming lotus on top, a lotus-leaf hat, a lotus-bud staff
// pagoda: Mountain Temple (legendary) - a three-tier pagoda shrine on a stone shell, glowing windows and hanging bells, gilded hat
let SKIN = '';
const MX = mats({
  pad: { ramp: ramp('#4a9a52', { shift: 10, cool: 160 }), form: 'round' } as Mat,
  petal: { ramp: ramp('#f08ab4', { shift: 9, cool: 300 }), form: 'round' } as Mat,
  pillar: { ramp: ramp('#c8303a', { shift: 9, cool: 330 }), form: 'flat' } as Mat,
  roof: { ramp: ramp('#3a4458', { shift: 8, spread: 1.4, cool: 230 }), form: 'round' } as Mat,
  gild: { ramp: ramp('#f0c048', { shift: 10, cool: 10 }), form: 'metal' } as Mat,
}, INK);
const SWAPS: Record<string, Record<string, Mat>> = {
  lotus: {
    skin: { ramp: ramp('#7ab0a0', { shift: 9, cool: 180, spread: 1.1 }) },
    shell: { ramp: ramp('#4a6a5a', { shift: 9, cool: 160, spread: 1.2 }) },
    shellRim: { ramp: ramp('#7a9a7a', { shift: 9 }) },
    moss: { ramp: ramp('#4a9a52', { shift: 10, cool: 160 }) },
    red: { ramp: ramp('#e07aa8', { shift: 9, cool: 300 }) },
    straw: { ramp: ramp('#5aa85a', { shift: 10, cool: 150 }) },
    light: { ramp: tones('#e070a0', '#f090c0', '#ffb8d8', '#ffe0f0', '#ffffff', '#ffffff'), form: 'glow', emis: 1 },
  },
  pagoda: {
    skin: { ramp: ramp('#8a9a8a', { shift: 8, cool: 150, spread: 1.1 }) },
    shell: { ramp: ramp('#6e6e7a', { shift: 8, cool: 230, spread: 1.3 }) },
    shellRim: { ramp: ramp('#9a9aa6', { shift: 7 }) },
    moss: { ramp: ramp('#5aa83a', { shift: 10, cool: 110 }) },
    red: { ramp: ramp('#e8902a', { shift: 10, cool: 350 }) },
    straw: { ramp: ramp('#e0a83a', { shift: 10, cool: 15 }), form: 'metal' },
    wood: { ramp: ramp('#5a3a2a', { shift: 8 }) },
    bronze: { ramp: ramp('#f0c048', { shift: 10, cool: 10 }), form: 'metal' },
  },
};

const D: Dims = { shin: 6.5, thigh: 6.5, upper: 7.4, fore: 7.4, ank: 2.4, hipW: 4.4, shW: 7.6, chest: 9.5, head: 12, hs: 1.15 };

const base: Pose = {
  pel: [0, 13.6, 0], yaw: -8, lean: 16, roll: 0, hYaw: 6, hTilt: -4, hRoll: 0,
  fR: [-5, 0, -1], fL: [5, 0, 2], tR: 0, tL: 0,
  hR: [-10, 17, 6], hL: [6, 15, 7],
  st: [0.05, 1, 0.12], sq: 1, blink: 0, tuck: 0, ring: 0, glow: 0, lamp: 0.6,
};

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
  // whatever sits on the shell's crown is behind the head and hat whenever we see his front
  const shrineZ = () => (back > 0.05 ? Math.max(lz, shz + 0.1) : Math.min(Math.max(lz, shz + 0.1), zOf(c, Fh.o) - 1.5));
  if (SKIN === 'lotus') {
    // lily pads overlapping across the shell, a lotus in bloom on the crown
    for (const [x, h, zz, r] of [[-6, 4, 4, 3.6], [5.5, 5, -3, 3.2], [-3, 7.5, -5, 2.8], [7, 2, 5, 3], [0, 3, 9, 3.2]] as [number, number, number, number][]) {
      const o = at(SF, x, h, zz);
      if (zOf(c, o) < shz - 2) continue;
      const PD = c.L('pad' + x, MX.pad, shz + 0.05, { form: 'round', clip: SH, sep: true });
      const q = c.pr(o);
      const pts = Array.from({ length: 14 }, (_, i) => { const a = (i / 14) * Math.PI * 2 + 0.3; return add2(q, { x: Math.cos(a) * r * 1.3, y: Math.sin(a) * r * 0.8 }); });
      P.poly(PD, [q, ...pts.slice(1)]);
      P.line(PD, q, pts[7], 2, true);
    }
    const q = c.pr(LT);
    const LZ = shrineZ();
    const PT = c.L('petals', MX.petal, LZ, { form: 'round', sep: true });
    for (const [a, l, w] of [[-75, 6, 3.6], [75, 6, 3.6], [-35, 7.5, 3.8], [35, 7.5, 3.8], [0, 8.5, 4]] as [number, number, number][]) {
      const r = (a * Math.PI) / 180;
      P.stroke(PT, [add2(q, { x: 0, y: -1 }), add2(q, { x: Math.sin(r) * l * 0.55, y: -1 - Math.cos(r) * l * 0.55 }), add2(q, { x: Math.sin(r) * l, y: -1 - Math.cos(r) * l })], [w * 0.6, w, 0.5]);
    }
    const LM = c.L('lotusHeart', M.light, LZ + 0.01, { form: 'glow', noInk: true, noLine: true, noCast: true });
    P.ellipse(LM, add2(q, { x: 0, y: -3 }), 1.6, 1.3);
  } else if (SKIN === 'pagoda') {
    // a three-tier pagoda: red posts, dark curved roofs with gilt tips, lit windows and little bells
    const q = c.pr(LT);
    const LZ = shrineZ();
    const tiers = [{ w: 6.5, h: 6, rw: 11 }, { w: 5, h: 5, rw: 8.6 }, { w: 3.6, h: 4.2, rw: 6.4 }];
    let y = 0;
    const la = n(p, 'lamp');
    tiers.forEach((t, i) => {
      const PI = c.L('pagodaBody' + i, MX.pillar, LZ + i * 0.002, { form: 'flat', sep: true });
      P.poly(PI, [add2(q, { x: -t.w, y: -y }), add2(q, { x: t.w, y: -y }), add2(q, { x: t.w, y: -y - t.h }), add2(q, { x: -t.w, y: -y - t.h })]);
      const WN = c.L('pagodaWin' + i, M.light, LZ + i * 0.002 + 0.0005, { form: 'glow', noInk: true, noLine: true, noCast: true, clip: PI });
      for (const wx of i === 0 ? [-3, 0, 3] : i === 1 ? [-2, 2] : [0]) P.poly(WN, [add2(q, { x: wx - 0.8, y: -y - 1.2 }), add2(q, { x: wx + 0.8, y: -y - 1.2 }), add2(q, { x: wx + 0.8, y: -y - t.h + 1.6 }), add2(q, { x: wx - 0.8, y: -y - t.h + 1.6 })]);
      if (la < 0.6) P.toneIn(WN, [add2(q, { x: -t.w, y: -y }), add2(q, { x: t.w, y: -y }), add2(q, { x: t.w, y: -y - t.h }), add2(q, { x: -t.w, y: -y - t.h })], 2);
      y += t.h;
      const RF = c.L('pagodaRoof' + i, MX.roof, LZ + i * 0.002 + 0.001, { form: 'round', sep: true });
      P.blob(RF, [add2(q, { x: -t.rw - 1.6, y: -y + 1.6 }), add2(q, { x: -t.rw + 1, y: -y + 0.4 }), add2(q, { x: 0, y: -y + 0.6 }), add2(q, { x: t.rw - 1, y: -y + 0.4 }), add2(q, { x: t.rw + 1.6, y: -y + 1.6 }), add2(q, { x: t.rw * 0.5, y: -y - 2.6 }), add2(q, { x: -t.rw * 0.5, y: -y - 2.6 })]);
      P.line(RF, add2(q, { x: -t.rw * 0.6, y: -y - 1.4 }), add2(q, { x: t.rw * 0.6, y: -y - 1.4 }), 4, true);
      const GD = c.L('pagodaGild' + i, MX.gild, LZ + i * 0.002 + 0.0015, { form: 'metal', noLine: true });
      for (const sx of [-1, 1]) {
        const tip = add2(q, { x: sx * (t.rw + 1.6), y: -y + 0.6 });
        P.dot(GD, tip.x, tip.y, 4); P.dot(GD, tip.x, tip.y - 1, 5);
        // bell on a short cord under each eave
        const sw = Math.sin(c.t * Math.PI * 2 + i + sx) * 0.6;
        const bq = add2(q, { x: sx * (t.rw - 0.5) + sw, y: -y + 3.4 });
        P.line(GD, add2(q, { x: sx * (t.rw - 0.5), y: -y + 1.4 }), bq, 3);
        P.ellipse(GD, bq, 1, 1.1);
      }
      y += 2.4;
    });
    const GD = c.L('pagodaSpire', MX.gild, LZ + 0.01, { form: 'metal', sep: true });
    P.stroke(GD, [add2(q, { x: 0, y: -y + 1 }), add2(q, { x: 0, y: -y - 5 })], [1.6, 0.8]);
    for (const k of [1.5, 3, 4.5]) P.ellipse(GD, add2(q, { x: 0, y: -y - k + 0.5 }), 1.6 - k * 0.2, 0.7);
  } else {
    const q = c.pr(LT);
    const ST = c.L('lantern', M.stone, shrineZ(), { form: 'round', sep: true });
    P.poly(ST, [add2(q, { x: -1.6, y: 0 }), add2(q, { x: 1.6, y: 0 }), add2(q, { x: 1.4, y: -3 }), add2(q, { x: -1.4, y: -3 })]);
    P.poly(ST, [add2(q, { x: -3, y: -3 }), add2(q, { x: 3, y: -3 }), add2(q, { x: 2.6, y: -7 }), add2(q, { x: -2.6, y: -7 })]);
    P.poly(ST, [add2(q, { x: -4.4, y: -7 }), add2(q, { x: 4.4, y: -7 }), add2(q, { x: 0.6, y: -10.4 }), add2(q, { x: -0.6, y: -10.4 })]);
    P.dot(ST, q.x, q.y - 11, 3);
    const LM = c.L('lanternLight', M.light, shrineZ() + 0.01, { form: 'glow', noInk: true, noLine: true, noCast: true });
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
    if (SKIN === 'lotus') {
      const BD = c.L('bud', MX.petal, sz + 0.06, { form: 'round', sep: true });
      P.stroke(BD, [add2(fq, { x: 0, y: 1.6 }), add2(fq, { x: 0, y: -1 }), add2(fq, { x: 0, y: -4 })], [2.2, 3.6, 0.6]);
      P.line(BD, add2(fq, { x: 0, y: 1 }), add2(fq, { x: 0, y: -3 }), 2, true);
    }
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
    const KA = c.L('kasa', M.straw, kz, { form: SKIN === 'pagoda' ? 'metal' : 'round', shade: 0.8, });
    if (SKIN === 'lotus') {
      // a broad lotus leaf worn as a hat: wide, shallow, edges curling up, a notch at the back
      const leaf = Array.from({ length: 26 }, (_, i) => { const a = (i / 26) * Math.PI * 2; const r = 9.6 + Math.sin(a * 5) * 0.5; return at(KF, Math.cos(a) * r, 2.4 + Math.sin(a * 3) * 0.7 + Math.max(0, Math.sin(a)) * 1.2, Math.sin(a) * r * 0.92); });
      volume(c, KA, [leaf, ring(KF, 3.4, 4.6, 4.6, 14)]);
      const ctr = c.pr(at(KF, 0, 2.6, 0));
      for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2; const e = at(KF, Math.cos(a) * 10, 1.2, Math.sin(a) * 10); if (zOf(c, e) > zOf(c, KF.o) - 1) P.line(KA, ctr, c.pr(e), 2, true); }
      const ed = leaf.filter((q) => zOf(c, q) > zOf(c, KF.o) - 0.3).map((q) => c.pr(q)).sort((a, b) => a.x - b.x);
      if (ed.length > 1) P.stroke(KA, ed, 1, { cap: false });
      // a dewdrop on the leaf
      const DW = c.L('dew', M.light, kz + 0.02, { form: 'glow', noInk: true, noLine: true });
      const dq = c.pr(at(KF, 4, 2.2, 4)); P.dot(DW, dq.x, dq.y, 4); P.dot(DW, dq.x, dq.y - 1, 5);
    } else volume(c, KA, [ring(KF, 0, SKIN === 'pagoda' ? 9 : 8, SKIN === 'pagoda' ? 9 : 8, 18), ring(KF, 2.6, 5, 5, 14), ring(KF, SKIN === 'pagoda' ? 8.4 : 6.4, 0.6, 0.6, 6)]);
    const apex = c.pr(at(KF, 0, SKIN === 'pagoda' ? 8.4 : 6.4, 0));
    if (SKIN === 'pagoda') {
      // gilded finial and bells hanging from the hat rim
      const FN = c.L('hatFinial', MX.gild, kz + 0.03, { form: 'metal', sep: true });
      P.stroke(FN, [apex, add2(apex, { x: 0, y: -4 })], [1.4, 0.6]);
      P.ellipse(FN, add2(apex, { x: 0, y: -1.5 }), 1.5, 0.8);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + 0.5;
        const e = at(KF, Math.cos(a) * 9, -0.3, Math.sin(a) * 9);
        if (zOf(c, e) < zOf(c, KF.o) - 0.5) continue;
        const bq = add2(c.pr(e), { x: 0, y: 2.4 });
        P.line(FN, c.pr(e), bq, 3);
        P.ellipse(FN, bq, 0.9, 1);
      }
    }
    if (SKIN !== 'lotus') for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; const e = at(KF, Math.cos(a) * 8, 0, Math.sin(a) * 8); if (zOf(c, e) > zOf(c, KF.o) - 1) P.line(KA, apex, c.pr(e), 1, true); }
    const brim = (SKIN === 'lotus' ? [] : ring(KF, 0, SKIN === 'pagoda' ? 9 : 8, SKIN === 'pagoda' ? 9 : 8, 24)).filter((q) => zOf(c, q) > zOf(c, KF.o) - 0.3).map((q) => c.pr(q)).sort((a, b) => a.x - b.x);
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
  skins: ['lotus', 'pagoda'],
  skin: (id) => { SKIN = id; swapMats(M, SWAPS[id], INK); },
};
export default H;
