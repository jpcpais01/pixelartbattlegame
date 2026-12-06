/**
 * Hilde Kegbreaker — Ironclad / Hunter, cost 2.
 * A stout dwarf gunner: winged iron cap with brass goggles, two thick blonde
 * braids, freckles, a bronze breastplate over a leather apron, one huge
 * riveted pauldron, big gloves and boots, a powder keg on her back and a
 * bell-mouthed brass hand cannon.
 */
import { sketch, type SketchOpts } from './sketch';
import * as SRC from '../pix/gorrum';
import { twoHand } from '../pix/humanoid';
import type { AnimSpec } from './hero';
import type { Hero2, Ctx } from './hero';
import { type Mat, lerp2, add2 } from './paint';
import { ramp, tones } from './color';
import { E, track, type Pose, type V3, va, vs, vm, vn, vlerp, vcross } from './pose';
import { at, ring, volume, facing, hull } from './kit';
import { body, squash, zOf, leg, arm, face, band, runCycle, n, v3, type Dims } from './human';

const M = {
  skin: { ramp: ramp('#f2c09a', { shift: 6, cool: 12, spread: 0.85 }) } as Mat,
  hair: { ramp: ramp('#f0c048', { shift: 10, cool: 20, warm: 60 }) } as Mat,
  iron: { ramp: ramp('#8c96a8', { shift: 8, spread: 1.35 }), form: 'metal' } as Mat,
  bronze: { ramp: ramp('#c8823a', { shift: 10, cool: 350, spread: 1.2 }), form: 'metal' } as Mat,
  brass: { ramp: ramp('#e0b048', { shift: 10, cool: 10, spread: 1.25 }), form: 'metal' } as Mat,
  leather: { ramp: ramp('#7a4a30', { shift: 8, cool: 330 }) } as Mat,
  leatherL: { ramp: ramp('#a86e44', { shift: 8, cool: 340 }) } as Mat,
  cloth: { ramp: ramp('#3c6aa0', { shift: 9, cool: 250 }) } as Mat,
  wood: { ramp: ramp('#8a5634', { shift: 8 }) } as Mat,
  keg: { ramp: ramp('#9a6238', { shift: 8 }) } as Mat,
  lens: { ramp: tones('#1e4058', '#2a6a88', '#58b0d0', '#9ae0f0', '#e0fbff', '#ffffff'), form: 'flat' } as Mat,
  eye: { ramp: tones('#1a1410', '#1a1410', '#2a2010', '#4a7ac0', '#ffffff', '#ffffff'), form: 'flat' } as Mat,
  fuse: { ramp: tones('#ff5a1a', '#ff8a2a', '#ffc040', '#ffe080', '#fff6c0', '#ffffff'), form: 'glow', emis: 1 } as Mat,
  muzzle: { ramp: tones('#ff4a10', '#ff7a20', '#ffb030', '#ffe070', '#fff8c8', '#ffffff'), form: 'glow', emis: 1 } as Mat,
};
const INK: [number, number, number] = [30, 22, 28];
for (const m of Object.values(M)) if (!m.ink) m.ink = [0, 1, 2].map((i) => Math.round(m.ramp[0][i] * 0.5 + INK[i] * 0.5)) as [number, number, number];

const D: Dims = { shin: 6.5, thigh: 6.8, upper: 7, fore: 7, ank: 2.6, hipW: 4.2, shW: 8, chest: 9.5, head: 15, hs: 1.2 };

const base: Pose = {
  pel: [0, 15, 0], yaw: 0, lean: 6, roll: 0, hYaw: 0, hTilt: 0, hRoll: 0,
  fR: [-5, 0, -1.5], fL: [5, 0, 2.5], tR: 0, tL: 0,
  hR: [-6, 17, 2], hL: [4, 20, 9],
  aim: [0.15, 0.25, 1], flash: 0, sq: 1, blink: 0, mouth: 0, fuse: 0,
};

const idle = track(base, [
  { t: 0, p: {} },
  { t: 0.5, p: { pel: [0, 14.4, 0.2], hR: [-6, 16.4, 2.2], hL: [4, 19.4, 9.2], lean: 7.5, aim: [0.15, 0.2, 1] }, e: E.io },
  { t: 0.62, p: { blink: 1 }, e: E.step },
  { t: 0.68, p: { blink: 0 }, e: E.step },
  { t: 1, p: {}, e: E.io },
], true);

const run = track(base, runCycle({ pelY: 15, bounce: 1.8, lean: 10, stride: 6, lift: 4, swing: 1.5, hR: [-6, 17, 2], hL: [4, 20, 9], extra: (s, cc) => ({ roll: cc * 5, aim: [0.15, 0.3 + s * 0.05, 1] }) }).map((p, i) => ({ t: i / 8, p, e: E.lin })), true, 0.5);

// attack: shoulder the cannon, BOOM, recoil kicks her back a step, settle
const aimS: V3 = [0, 0.02, 1];
const attack = track(base, [
  { t: 0, p: {} },
  { t: 0.3, p: { hR: [-4, 22, -1], hL: [2, 22, 7], aim: aimS, lean: 2, yaw: -8, hYaw: 6, sq: 0.97 }, e: E.out },
  { t: 0.44, p: { hR: [-4, 22, -1.2], hL: [2, 22.2, 7], aim: aimS }, e: E.io },
  { t: 0.5, p: { pel: [0, 15.5, -2.5], hR: [-4, 24, -4], hL: [2, 25, 3.5], aim: [0, 0.35, 1], lean: -10, hTilt: -10, flash: 1, sq: 1.05, blink: 1, mouth: 1 }, e: E.out5 },
  { t: 0.58, p: { flash: 1 }, e: E.io },
  { t: 0.64, p: { pel: [0, 15, -2], hR: [-4, 22.5, -2.5], hL: [2, 23, 5], aim: [0, 0.18, 1], lean: -4, flash: 0, sq: 0.97, blink: 0, mouth: 0 }, e: E.out },
  { t: 1, p: {}, e: E.io },
], false, 0.5);

// cast (Grapeshot): plant wide, brace, a huge blast that slides her back
const cast = track(base, [
  { t: 0, p: {} },
  { t: 0.3, p: { pel: [0, 13, -1], fR: [-6.5, 0, -4], fL: [6.5, 0, 4], lean: 16, hR: [-4, 18, 1], hL: [2, 19, 8], aim: [0, -0.05, 1], sq: 0.93, mouth: 1 }, e: E.out },
  { t: 0.46, p: { pel: [0, 13, -1.2], lean: 18, sq: 0.92, mouth: 1 }, e: E.io },
  { t: 0.52, p: { pel: [0, 14.5, -6], fR: [-6.5, 0, -7], fL: [6.5, 0, 0.5], lean: -8, hR: [-4, 22, -4], hL: [2, 24, 3], aim: [0, 0.45, 1], hTilt: -12, flash: 1, sq: 1.06, blink: 1 }, e: E.out5 },
  { t: 0.7, p: { pel: [0, 14.6, -5], lean: -2, aim: [0, 0.2, 1], hR: [-4, 20, -2], hL: [2, 21, 5.5], flash: 0, sq: 0.98, blink: 0, mouth: 0 }, e: E.out },
  { t: 1, p: {}, e: E.io },
], false, 0.5);

// special (Big Bertha): slam the cannon down as a mortar, light it, three thumping shots
const mortar = (k: number, fl: number): Pose => ({ pel: [0, 11.5 - k * 0.8, 0], lean: 22, fR: [-6.5, 0, -3], fL: [6.5, 0, 3], hR: [-3, 9 + k, 6], hL: [3, 10 + k, 8], aim: [0, 1, 0.12], flash: fl, sq: 0.92 + k * 0.04, mouth: fl });
const special = track(base, [
  { t: 0, p: {} },
  { t: 0.15, p: { pel: [0, 17, 0], lean: -4, hR: [-4, 28, 1], hL: [3, 30, 5], aim: [0, 1, -0.2], sq: 1.05, mouth: 1 }, e: E.out },
  { t: 0.28, p: { ...mortar(0, 0), sq: 0.88 }, e: E.in3 },
  { t: 0.38, p: { ...mortar(0, 0), fuse: 1, hR: [-7, 14, 4] }, e: E.io },
  { t: 0.46, p: { ...mortar(1, 1), fuse: 0 }, e: E.out5 },
  { t: 0.56, p: mortar(0, 0), e: E.out },
  { t: 0.62, p: mortar(1, 1), e: E.out5 },
  { t: 0.72, p: mortar(0, 0), e: E.out },
  { t: 0.78, p: mortar(1, 1), e: E.out5 },
  { t: 0.88, p: mortar(0, 0), e: E.out },
  { t: 1, p: {}, e: E.io },
], false, 0.3);

const hit = track(base, [
  { t: 0, p: {} },
  { t: 0.3, p: { pel: [0, 14.5, -2.5], lean: -12, yaw: 10, hTilt: -14, blink: 1, sq: 0.95 }, e: E.out3 },
  { t: 1, p: {}, e: E.io },
], false);

const death = track(base, [
  { t: 0, p: {} },
  { t: 0.2, p: { pel: [0, 14.5, -3], lean: -16, hTilt: -18, blink: 1, mouth: 1 }, e: E.out },
  { t: 0.5, p: { pel: [0, 8, -2], lean: -30, roll: 8, hR: [-7, 6, 0], hL: [6, 7, 3], aim: [0.5, 0.2, 0.8], blink: 1, sq: 0.95 }, e: E.in },
  { t: 1, p: { pel: [0, 4, -5], lean: -78, roll: 6, fL: [5, 0, 1], fR: [-5, 0, -1], hR: [-10, 2, -6], hL: [9, 2, -4], aim: [0.9, 0, 0.3], blink: 1, hTilt: -20 }, e: E.in },
], false, 0.4);

const victory = track(base, [
  { t: 0, p: {} },
  { t: 0.25, p: { pel: [0, 12.5, 0], lean: 12, sq: 0.92 }, e: E.out },
  { t: 0.5, p: { pel: [0, 19, 0], fR: [-5, 3, -1], fL: [5, 3.5, 2], lean: -8, hR: [-5, 30, 1], hL: [4, 31, 3], aim: [0.1, 1, 0.1], hTilt: -14, mouth: 1, sq: 1.06, flash: 1 }, e: E.back },
  { t: 0.7, p: { pel: [0, 15, 0], fR: [-5, 0, -1.5], fL: [5, 0, 2.5], hR: [-5, 28, 1], hL: [4, 29, 3], mouth: 1, sq: 0.95, flash: 0 }, e: E.in },
  { t: 1, p: { lean: -4, hR: [-5, 27.5, 1], hL: [4, 28.5, 3], aim: [0.1, 1, 0.1], mouth: 1 }, e: E.io },
], false);

function draw(c: Ctx) {
  const p = c.pose;
  const { S, restore } = squash(c, n(p, 'sq', 1));
  const B = body(p, D);
  const { Fp, Fc, Fh } = B;
  const P = c.P;
  const front = facing(c, Fc.z);
  const tz = zOf(c, Fc.o);

  // ---------------------------------------------------------------- powder keg on the back
  const keg = () => {
    const ko = at(Fc, 0, 2, -7.4);
    const kz = zOf(c, ko);
    const K = c.L('keg', M.keg, kz, { form: 'round' });
    const ax = vn(Fc.x);
    const kr: V3[] = [];
    for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; for (const s of [-5, 5]) kr.push(va(ko, va(vm(ax, s), va(vm(vn(Fc.y), Math.cos(a) * 4.6), vm(vn(Fc.z), Math.sin(a) * 4.6))))); }
    P.poly(K, hull(kr.map((q) => c.pr(q))));
    // hoops and staves
    for (const s of [-3.4, 3.4]) {
      const hoop = Array.from({ length: 16 }, (_, i) => { const a = (i / 16) * Math.PI * 2; return va(ko, va(vm(ax, s), va(vm(vn(Fc.y), Math.cos(a) * 4.7), vm(vn(Fc.z), Math.sin(a) * 4.7)))); }).filter((q) => zOf(c, q) > kz - 1).map((q) => c.pr(q)).sort((a, b) => a.y - b.y);
      const HP = c.L('hoop', M.iron, kz + 0.01, { form: 'flat', clip: K, sep: true });
      P.lines(HP, hoop, 3);
    }
    // fuse with a spark
    const fz0 = va(ko, va(vm(vn(Fc.y), 4.6), vm(ax, 2)));
    const FU = c.L('fuse', M.leather, kz + 0.02, { form: 'flat' });
    P.lines(FU, [c.pr(fz0), c.pr(va(fz0, [0, 2, -1])), c.pr(va(fz0, [1, 3.5, -1]))], 2);
    const SP = c.L('spark', M.fuse, kz + 0.03, { form: 'glow', noInk: true });
    const sq = c.pr(va(fz0, [1, 3.8, -1]));
    P.dot(SP, sq.x, sq.y, 5); if ((c.f % 2) === 0) { P.dot(SP, sq.x + 1, sq.y - 1, 3); P.dot(SP, sq.x - 1, sq.y, 3); }
    return kz;
  };
  const kegBehind = front > -0.3;
  if (kegBehind) keg();

  // ---------------------------------------------------------------- braids (two thick plaits) behind or in front
  const braid = (name: string) => {
    const br = c.strand(name);
    if (!br.length) return;
    const bz = zOf(c, br[1]) + 0.3;
    const BR = c.L(name, M.hair, bz, { form: 'cyl' });
    const path = br.map((q) => c.pr(q));
    P.stroke(BR, path, [4.2, 4, 3.6, 3.2, 2.6]);
    for (let i = 0; i < path.length - 1; i++) for (let k = 0; k < 3; k++) { const q = lerp2(path[i], path[i + 1], k / 3); P.dot(BR, q.x - 1, q.y, 2, true); P.dot(BR, q.x + 1, q.y + 1, 2, true); }
    const end = path[path.length - 1];
    const TI = c.L(name + 'band', M.brass, bz + 0.02, { form: 'metal', sep: true });
    P.ellipse(TI, lerp2(path[path.length - 2], end, 0.5), 2.2, 1.6);
  };

  // ---------------------------------------------------------------- legs: stout, heavy boots with cuffs
  const look = { thigh: M.cloth, shin: M.cloth, boot: M.leather, w: [7.5, 7.4, 6.2, 6.4, 5], bootLen: 5, bootW: 3.6, bootTop: 4, cuff: M.leatherL };
  leg(c, B, p, 'R', look);
  leg(c, B, p, 'L', look);

  // ---------------------------------------------------------------- torso: apron, breastplate
  const AP = c.L('tunic', M.cloth, zOf(c, at(Fp, 0, -1, 0)), { form: 'round' });
  volume(c, AP, [ring(Fp, 3, 7, 5.6), ring(Fp, -4, 8.4, 6.6)]);
  const TR = c.L('torso', M.bronze, tz, { form: 'metal' });
  volume(c, TR, [ring(Fc, -3, 7.4, 6), ring(Fc, 3, 8.6, 6.6), ring(Fc, 7, 8, 6), ring(Fc, 9.4, 6, 4.6)]);
  if (front > -0.2) {
    // embossed anvil on the breastplate + rivets
    const em = c.pr(at(Fc, 0, 3, 6.8));
    P.stamp(TR, ['44444', '.343.', '..3..', '.333.'], { '3': 2, '4': 5 }, em);
    for (const sx of [-5, 5]) { const q = c.pr(at(Fc, sx, 6.5, 5)); P.dot(TR, q.x, q.y, 5, true); }
  }
  // leather apron hanging in front
  if (front > -0.4) {
    const ap = c.strand('apron');
    if (ap.length) {
      const L = c.L('apron', M.leatherL, tz + 0.4, { form: 'round', shade: 0.8 });
      const tl = at(Fp, -4.8, 3, 6.2), tr = at(Fp, 4.8, 3, 6.2);
      const side = vn(Fp.x);
      const pts = [c.pr(tl), c.pr(tr), ...ap.slice(1).map((q, i) => c.pr(va(q, vm(side, 4.8 + i * 0.4)))), ...ap.slice(1).reverse().map((q, i) => c.pr(va(q, vm(side, -(4.8 + (ap.length - 2 - i) * 0.4)))))];
      P.poly(L, pts);
      P.lines(L, [lerp2(c.pr(tl), c.pr(tr), 0.5), ...ap.slice(1).map((q) => c.pr(q))], 2, true);
      // pocket with a tool
      const pk = c.pr(va(ap[1], vm(side, 1.5)));
      P.stamp(L, ['11111', '1...1', '1...1', '11111'], { '1': 1 }, pk);
    }
  }
  const BELT = c.L('belt', M.leather, tz + 0.5, { form: 'cyl', sep: true });
  band(c, BELT, Fp, 3.2, 7.6, 6.2, 2.8);
  if (facing(c, Fp.z) > 0.1) {
    const BK = c.L('buckle', M.brass, tz + 0.55, { form: 'metal', noLine: true });
    P.stamp(BK, ['4554', '5..3', '4332'], { '2': 2, '3': 3, '4': 4, '5': 5 }, c.pr(at(Fp, 0, 3.2, 6.6)));
  }

  // ---------------------------------------------------------------- arms with big gloves
  const aLook = { upper: M.cloth, fore: M.skin, hand: M.leather, cuff: M.leatherL, w: [6, 5.6, 5, 5.6, 4.6], handR: 3.2 };
  const armR = arm(c, B, 'R', aLook);
  arm(c, B, 'L', aLook);
  // the huge riveted pauldron on the left shoulder, a small cap on the right
  for (const side of ['L', 'R'] as const) {
    const sx = side === 'L' ? 1 : -1;
    const big = side === 'L';
    const o = at(Fc, sx * 8.4, 7, 0);
    const out = vn(va(vm(vn(Fc.x), sx), vm(vn(Fc.y), 0.5)));
    const r = big ? 6.8 : 4.6;
    const pz = zOf(c, va(o, vm(out, 2))) + 0.8;
    const PD = c.L('paul' + side, big ? M.iron : M.bronze, pz, { form: 'metal', sep: true });
    const R1 = Array.from({ length: 18 }, (_, i) => { const a = (i / 18) * Math.PI * 2; return va(o, va(vm(vn(Fc.z), Math.cos(a) * r), vm(out, Math.sin(a) * r * 0.7 + 1.6))); });
    const R2 = Array.from({ length: 18 }, (_, i) => { const a = (i / 18) * Math.PI * 2; return va(o, va(va(vm(vn(Fc.z), Math.cos(a) * r * 0.6), vm(out, Math.sin(a) * r * 0.5 + 1.6)), vm(vn(Fc.y), 2.4))); });
    P.poly(PD, hull([...R1, ...R2].map((q) => c.pr(q))));
    if (big) {
      for (let i = 0; i < 18; i += 3) { const q = R1[i]; if (zOf(c, q) > pz - 2) { const a = c.pr(va(q, vm(vs(o, q), 0.18))); P.dot(PD, a.x, a.y, 5, true); } }
      // brass rim
      const RIM = c.L('paulRim', M.brass, pz + 0.01, { form: 'flat', clip: PD, noLine: true });
      const rim = R1.filter((q) => zOf(c, q) > pz - 2.5).map((q) => c.pr(q)).sort((a, b) => a.x - b.x);
      if (rim.length > 1) P.stroke(RIM, rim.map((q) => add2(q, { x: 0, y: -0.5 })), 1.6, { cap: false });
    }
  }

  // ---------------------------------------------------------------- the hand cannon
  const gun = () => {
    const A = vn(v3(p, 'aim'));
    const g = vlerp(B.hR, B.hL, 0.5);
    const up = vn(vcross(vcross(A, [0, 1, 0]), A).every((x) => Math.abs(x) < 1e-4) ? [0, 0, -1] : vcross(vcross(A, [0, 1, 0]), A));
    const stock = va(B.hR, va(vm(A, -4), vm(up, -1.2)));
    const breech = va(B.hR, vm(A, 1.5));
    const muzzle = va(B.hL, vm(A, 12));
    const gz = Math.max(zOf(c, B.hR), zOf(c, B.hL), zOf(c, muzzle) - 1) + 0.6;
    const ST = c.L('stock', M.wood, gz - 0.05, { form: 'cyl' });
    P.stroke(ST, [c.pr(stock), c.pr(breech)], [4.4, 3.6]);
    const BR = c.L('barrel', M.brass, gz, { form: 'cyl' });
    P.stroke(BR, [c.pr(breech), c.pr(vlerp(breech, muzzle, 0.5)), c.pr(va(muzzle, vm(A, -2))), c.pr(muzzle)], [5.4, 4.4, 4.6, 7.6], { smooth: false });
    // iron bands + bore
    const BD = c.L('bands', M.iron, gz + 0.02, { form: 'metal', sep: true, clip: BR });
    const sideG = vn(vcross(A, up));
    for (const k of [0.12, 0.55, 0.84]) {
      const q = vlerp(breech, muzzle, k);
      const a = c.pr(va(q, vm(sideG, 4))), b = c.pr(va(q, vm(sideG, -4))), a2 = c.pr(va(va(q, vm(A, 0.8)), vm(sideG, 4))), b2 = c.pr(va(va(q, vm(A, 0.8)), vm(sideG, -4)));
      P.poly(BD, [a, b, b2, a2]);
    }
    if (facing(c, A) > 0.3) { const q = c.pr(va(muzzle, vm(A, 0.3))); const BO = c.L('bore', M.iron, gz + 0.03, { form: 'flat', noLine: true }); P.ellipse(BO, q, 1.6, 1.4); P.dot(BO, q.x, q.y, 0); }
    // muzzle flash
    if (n(p, 'flash') > 0.4) {
      const FL = c.L('flash', M.muzzle, gz + 0.5, { form: 'glow', noInk: true, noLine: true, noCast: true });
      const m0 = c.pr(va(muzzle, vm(A, 2))), m1 = c.pr(va(muzzle, vm(A, 9)));
      P.stroke(FL, [m0, lerp2(m0, m1, 0.4), m1], [6, 9, 2]);
      const side = vn(vcross(A, [0, 1, 0]));
      for (const s of [-1, 1]) P.stroke(FL, [m0, c.pr(va(va(muzzle, vm(A, 4)), vm(side, s * 5)))], [3, 1]);
    }
    return { gz, muzzle };
  };
  const G = gun();

  // ---------------------------------------------------------------- head: helmet with wings, goggles, face, braids
  const hz = zOf(c, Fh.o) + 1;
  const hf = facing(c, Fh.z);
  const HB = c.L('hairBack', M.hair, hz - 0.6, { form: 'round' });
  volume(c, HB, [ring(Fh, 2, 7.3, 6.2, 14, -2), ring(Fh, -3, 7, 5.2, 14, -3), ring(Fh, -6, 5.6, 4, 14, -3.6)]);
  face(c, Fh, p, { skin: M.skin, eye: M.eye, eyeY: -1.4, eyeX: 2.7, eyeH: 2, iris: [74, 122, 192], blush: [236, 140, 110], r: 7.2, elTop: 8, elBot: -58, az: 72 }, hz + 0.1);
  if (hf > 0.25) {
    // freckles + nose + mouth
    const FK = c.L('freckles', M.skin, hz + 0.15, { form: 'flat', noLine: true });
    for (const [x, y] of [[-3.2, -3.2], [-2.2, -3.6], [2.2, -3.6], [3.2, -3.2]] as [number, number][]) {
      const q3 = at(Fh, x, y, 6.6);
      if (facing(c, vs(q3, Fh.o)) > 0.3) { const q = c.pr(q3); P.dot(FK, q.x, q.y, 1); }
    }
    const nq = c.pr(at(Fh, 0, -2.8, 7.4));
    P.dot(FK, nq.x, nq.y, 1);
    const mq = c.pr(at(Fh, 0, -5, 6.8));
    if (n(p, 'mouth') > 0.5) { P.dot(FK, mq.x - 1, mq.y, 0); P.dot(FK, mq.x, mq.y, 0); P.dot(FK, mq.x, mq.y + 1, 0); P.dot(FK, mq.x - 1, mq.y + 1, 1); }
    else { P.dot(FK, mq.x - 1, mq.y, 1); P.dot(FK, mq.x, mq.y, 1); }
  }
  // helmet: iron cap with brass brow band, little wings
  const HL = c.L('helm', M.iron, hz + 0.3, { form: 'metal' });
  volume(c, HL, [ring(Fh, 7.6, 3.6, 3.6), ring(Fh, 5, 6.8, 6.8), ring(Fh, 2, 7.8, 7.8)]);
  const BB = c.L('helmBand', M.brass, hz + 0.32, { form: 'metal', noLine: true, clip: HL });
  band(c, BB, Fh, 2.4, 7.8, 7.8, 2.2);
  // goggles on the brow
  if (hf > -0.4) {
    for (const sx of [-2.6, 2.6]) {
      const g3 = at(Fh, sx, 4.2, 6.6);
      if (facing(c, vs(g3, Fh.o)) < 0.05) continue;
      const q = c.pr(g3);
      const GR = c.L('gogRim', M.brass, hz + 0.4, { form: 'metal', sep: true });
      P.ellipse(GR, q, 2.5, 2.2);
      const GL = c.L('gogLens', M.lens, hz + 0.41, { form: 'flat', noLine: true, clip: GR });
      P.ellipse(GL, q, 1.6, 1.4);
      P.dot(GL, q.x - 0.6, q.y - 0.6, 5);
    }
  }
  for (const sx of [-1, 1]) {
    const o = at(Fh, sx * 7.2, 4.5, -1);
    const near = zOf(c, o) > zOf(c, Fh.o);
    const W = c.L('wing' + sx, M.iron, near ? hz + 0.45 : hz - 0.7, { form: 'metal', sep: true });
    const dx = vn(va(vm(vn(Fh.x), sx), vm(vn(Fh.z), -0.6)));
    const up = vn(Fh.y);
    const pts = [[0, 0], [3, -1], [6.5, 1.5], [8, 5], [5.5, 4], [4.5, 6.5], [2.5, 4], [0, 3]].map(([a, b]) => c.pr(va(o, va(vm(dx, a), vm(up, b)))));
    P.poly(W, pts);
    P.line(W, pts[1], pts[4], 2, true);
  }
  braid('braidL');
  braid('braidR');
  if (!kegBehind) keg();
  restore();
  void armR;
  return { head: S(Fh.o), chest: S(Fc.o), tip: S(G.muzzle), handR: S(B.hR), handL: S(B.hL) };
}

// ------------------------------------------------------------------ rig sketch (shared humanoid rig motion, drawn over)
const SK: SketchOpts = { rig: SRC.BODY, fit: (q) => body({ ...base, ...q }, D), arm: D.upper + D.fore, leg: D.thigh + D.shin + D.ank, K: 35.7, map: { wpn: 'aim' }, pre: (p) => twoHand(p, 0.32, [0.02, -0.03, 0]) };
const RG = SRC.ANIMS;
const fl = (_t: number, p: Pose): Pose => ({ flash: (p.glow as number) > 0.6 ? 1 : 0, mouth: (p.glow as number) > 0.6 ? 1 : 0, blink: (p.glow as number) > 0.6 ? 1 : 0, fuse: p.glow });
const rs = (an: string, extra?: (t: number, p: Pose) => Pose) => {
  const R = RG[an];
  return { frames: R.frames, loop: R.loop, dur: R.dur, sample: sketch(base, R.pose, SK, extra) };
};
const A: Record<string, AnimSpec> = {
  idle: rs('idle', undefined),
  run: rs('run', undefined),
  attack: rs('attack', fl),
  cast: rs('special', fl),
  special: rs('cast', fl),
  hit: rs('hit', undefined),
  death: rs('death', undefined),
  victory: rs('victory', (t, p) => ({ mouth: 1 })),
};
const H: Hero2 = {
  id: 'hilde', W: 96, H: 96, ax: 48, ay: 84, stride: 1 / (2 * SRC.STRIDE * SK.K), bust: 44, scale: 1.2,
  anims: A,

  strands: {
    braidL: { root: (p) => at(body(p, D).Fh, 7, -1.5, -2), rest: (p) => va(vm(vn(body(p, D).Fc.z), 0.25), [0.15, -1, 0]), segs: 4, len: 13, stiff: 0.18, damp: 0.78, grav: 0.1 },
    braidR: { root: (p) => at(body(p, D).Fh, -7, -1.5, -2), rest: (p) => va(vm(vn(body(p, D).Fc.z), 0.25), [-0.15, -1, 0]), segs: 4, len: 13, stiff: 0.18, damp: 0.78, grav: 0.1 },
    apron: { root: (p) => at(body(p, D).Fp, 0, 3, 6.6), rest: (p) => va(vm(vn(body(p, D).Fp.z), 0.15), [0, -1, 0]), segs: 2, len: 9, stiff: 0.3, damp: 0.75 },
  },
  draw,
};
void tones; void hull;
export default H;
