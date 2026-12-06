/**
 * Elowen, the Antlered Bow — Hunter / Oracle, cost 1.
 * A lithe deer-folk archer: small antlers threaded with blossoms, long copper
 * braid, deer ears, a leaf-green hooded capelet with a cream fur collar,
 * leaf skirt, wrapped legs, a quiver of green-fletched arrows and a pale
 * vine-wound longbow.
 */
import { sketch, type SketchOpts } from './sketch';
import * as SRC from '../pix/mirelle';
import { twoHand } from '../pix/humanoid';
import type { AnimSpec } from './hero';
import type { Hero2, Ctx } from './hero';
import { type Mat, lerp2, add2 } from './paint';
import { ramp, tones } from './color';
import { E, track, type Pose, type V3, va, vs, vm, vn, vlerp, vcross } from './pose';
import { at, ring, volume, facing, hull, plate } from './kit';
import { body, squash, zOf, leg, arm, face, band, panel, runCycle, n, v3, type Dims } from './human';

const M = {
  skin: { ramp: ramp('#f4cba6', { shift: 6, cool: 15, spread: 0.8 }) } as Mat,
  hair: { ramp: ramp('#9c3c2c', { shift: 9, cool: 320 }) } as Mat,
  antler: { ramp: ramp('#e6d2ac', { shift: 8, cool: 20 }) } as Mat,
  green: { ramp: ramp('#4f9a4a', { shift: 10, cool: 200, warm: 70 }) } as Mat,
  greenD: { ramp: ramp('#2f6e44', { shift: 10, cool: 210 }) } as Mat,
  fur: { ramp: ramp('#efe2c6', { shift: 7, cool: 30 }) } as Mat,
  leather: { ramp: ramp('#8a5a36', { shift: 8, cool: 330 }) } as Mat,
  wrap: { ramp: ramp('#d8c8a6', { shift: 7, cool: 30 }) } as Mat,
  bow: { ramp: ramp('#e8d7b0', { shift: 8, cool: 30 }), form: 'cyl' } as Mat,
  vine: { ramp: ramp('#5fb04c', { shift: 10, cool: 190 }) } as Mat,
  bloom: { ramp: ramp('#ff9ec8', { shift: 9, cool: 300 }), form: 'flat' } as Mat,
  string: { ramp: tones('#6a6a5a', '#8a8a78', '#c8c8b4', '#eeeedc', '#ffffff', '#ffffff'), form: 'flat' } as Mat,
  arrow: { ramp: ramp('#b08a5a', { shift: 8 }), form: 'flat' } as Mat,
  fletch: { ramp: ramp('#7ad068', { shift: 9 }), form: 'flat' } as Mat,
  tipM: { ramp: tones('#2a3a4a', '#4a5a6a', '#8aa0b0', '#c8dae4', '#f0faff', '#ffffff'), form: 'metal' } as Mat,
  eye: { ramp: tones('#1a1410', '#1a1410', '#2a2010', '#3fae6a', '#ffffff', '#ffffff'), form: 'flat' } as Mat,
  glow: { ramp: tones('#3a8a5a', '#5ac080', '#8ff0b0', '#c8ffd8', '#efffef', '#ffffff'), form: 'glow', emis: 0.9 } as Mat,
};
const INK: [number, number, number] = [30, 24, 32];
for (const m of Object.values(M)) if (!m.ink) m.ink = [0, 1, 2].map((i) => Math.round(m.ramp[0][i] * 0.5 + INK[i] * 0.5)) as [number, number, number];

const D: Dims = { shin: 9.5, thigh: 9.5, upper: 8, fore: 8, ank: 2.5, hipW: 3.2, shW: 6.2, chest: 10, head: 15.8, hs: 1.12 };

const base: Pose = {
  pel: [0, 20.6, 0], yaw: 0, lean: 4, roll: 0, hYaw: 0, hTilt: 0, hRoll: 0,
  fR: [-4, 0, -1], fL: [4, 0, 2.5], tR: 0, tL: 0,
  hR: [-7, 18, 3], hL: [7.5, 19, 5],
  aim: [0.2, -0.35, 1], bowU: [0.25, 1, 0.1], draw: 0, nock: 0, arrows: 1,
  sq: 1, blink: 0, ear: 0, glow: 0, mouth: 0,
};

const idle = track(base, [
  { t: 0, p: { ear: 0 } },
  { t: 0.3, p: { pel: [0, 20.1, 0.1], hR: [-7.1, 17.6, 3.2], hL: [7.6, 18.6, 5.2], ear: 1, lean: 5 }, e: E.io },
  { t: 0.5, p: { pel: [0, 19.9, 0.2], hL: [7.6, 18.4, 5.3], ear: 0, lean: 5.5, blink: 1 }, e: E.io },
  { t: 0.56, p: { blink: 0 }, e: E.step },
  { t: 1, p: {}, e: E.io },
], true);

const run = track(base, runCycle({ pelY: 20.2, bounce: 2.2, lean: 15, stride: 8.5, lift: 6, swing: 4, hR: [-7.5, 18, 3], hL: [7.5, 19, 6], extra: (s) => ({ aim: [0.1, -0.5, 1], ear: Math.max(0, s) }) }).map((p, i) => ({ t: i / 8, p, e: E.lin })), true, 0.6);

// attack: nock, draw to the cheek, loose with a snap of the bow hand, string hand flicks back
const aimF: V3 = [0, 0.05, 1];
const attack = track(base, [
  { t: 0, p: {} },
  { t: 0.18, p: { yaw: -30, hL: [6, 26, 9], aim: aimF, bowU: [0.1, 1, -0.05], hR: [-1, 26, 7], nock: 1, draw: 0.2, fL: [4, 0, 3.5], hYaw: 26 }, e: E.out },
  { t: 0.45, p: { yaw: -48, lean: 0, hL: [5.5, 27, 12], aim: aimF, hR: [-3.5, 27.5, -1.5], nock: 1, draw: 1, hYaw: 44, hTilt: -3, sq: 0.98 }, e: E.io },
  { t: 0.52, p: { yaw: -48, hR: [-3.6, 27.6, -1.7], draw: 1, nock: 1 }, e: E.io },
  { t: 0.56, p: { yaw: -44, hL: [5.5, 27.8, 12.6], hR: [-7, 29, -4], draw: 0, nock: 0, sq: 1.02 }, e: E.out5 },
  { t: 0.75, p: { yaw: -38, hL: [6, 26.5, 11], hR: [-8, 25, -2], hYaw: 36 }, e: E.out },
  { t: 1, p: {}, e: E.io },
], false, 0.5);

// cast (Thornvolley): skip back, three arrows fanned on the string, loose
const cast = track(base, [
  { t: 0, p: {} },
  { t: 0.2, p: { pel: [0, 22.5, -3], fR: [-4, 2, -4], fL: [4, 3, -1], lean: -4, yaw: -30, hL: [6, 27, 8], aim: [0, 0.1, 1], bowU: [0.8, 0.6, 0], hR: [-1, 27, 6], nock: 3, draw: 0.3, hYaw: 26, sq: 1.04 }, e: E.out },
  { t: 0.38, p: { pel: [0, 19, -4], fR: [-4, 0, -6], fL: [4, 0, -2], lean: 6, yaw: -46, hL: [5.5, 25, 12], aim: [0, 0.1, 1], bowU: [0.85, 0.5, 0], hR: [-4, 25, -2], nock: 3, draw: 1, hYaw: 42, sq: 0.94 }, e: E.in },
  { t: 0.56, p: { yaw: -46, hR: [-4.2, 25.2, -2.2], nock: 3, draw: 1, sq: 0.96 }, e: E.io },
  { t: 0.6, p: { yaw: -42, hR: [-8, 27, -5], draw: 0, nock: 0, hL: [5.5, 25.6, 13], sq: 1.02, glow: 1 }, e: E.out5 },
  { t: 1, p: { glow: 0 }, e: E.io },
], false, 0.5);

// special (Spirit Stag): spin up, drop to one knee, palm to the ground, then sweep the hand forward
const special = track(base, [
  { t: 0, p: {} },
  { t: 0.22, p: { pel: [0, 22, 0], lean: -6, hR: [-4, 34, 4], hL: [8, 22, 2], hTilt: -14, glow: 0.5, mouth: 1, sq: 1.04 }, e: E.out },
  { t: 0.45, p: { pel: [0, 12.5, 2], lean: 24, fR: [-4, 0, -6], fL: [4, 0, 6], tR: 50, hR: [-5, 1.5, 9], hL: [8, 14, 4], hTilt: 8, glow: 1, mouth: 0, sq: 0.94 }, e: E.in3 },
  { t: 0.62, p: { pel: [0, 12.8, 2], lean: 22, hR: [-5, 1.5, 9.5], glow: 1 }, e: E.io },
  { t: 0.78, p: { pel: [0, 16, 2], lean: 12, hR: [-6, 22, 14], hL: [8, 16, 2], glow: 1, hTilt: -4 }, e: E.back },
  { t: 1, p: { glow: 0 }, e: E.io },
], false, 0.5);

const hit = track(base, [
  { t: 0, p: {} },
  { t: 0.3, p: { pel: [0, 20, -3], lean: -12, yaw: 10, hTilt: -14, hR: [-8, 20, 0], hL: [8, 21, 3], blink: 1, ear: 1, sq: 0.96 }, e: E.out3 },
  { t: 1, p: {}, e: E.io },
], false);

const death = track(base, [
  { t: 0, p: {} },
  { t: 0.2, p: { pel: [0, 20, -3], lean: -14, hTilt: -16, blink: 1, ear: 1 }, e: E.out },
  { t: 0.5, p: { pel: [0, 10, -1], lean: 20, roll: -8, fL: [5, 0, 3], fR: [-4, 0, -2], hR: [-8, 4, 6], hL: [8, 6, 8], aim: [0.6, -0.8, 0.3], blink: 1, sq: 0.95 }, e: E.in },
  { t: 1, p: { pel: [0, 4, 4], lean: 80, roll: -10, fL: [5, 0, 0], fR: [-4, 0, -2], hR: [-10, 1.5, 12], hL: [8, 2, 14], aim: [1, 0, 0.2], bowU: [0, 0.05, 1], blink: 1, hTilt: 25 }, e: E.in },
], false, 0.4);

const victory = track(base, [
  { t: 0, p: {} },
  { t: 0.25, p: { pel: [0, 18, 0], lean: 10, sq: 0.94 }, e: E.out },
  { t: 0.5, p: { pel: [0, 24.5, 0], fR: [-4, 3.5, -1], fL: [4, 4, 2], tR: 40, tL: 40, lean: -6, hL: [6, 36, 4], aim: [0, 1, 0.2], bowU: [1, 0, 0], hR: [-8, 26, 1], hTilt: -12, mouth: 1, ear: 1, sq: 1.06 }, e: E.back },
  { t: 0.72, p: { pel: [0, 20.6, 0], fR: [-4, 0, -1], fL: [4, 0, 2.5], tR: 0, tL: 0, lean: -3, hL: [6, 34, 4], hR: [-8, 25, 1], mouth: 1, sq: 0.97 }, e: E.in },
  { t: 1, p: { lean: -2, hL: [6, 33.5, 4.5], aim: [0, 1, 0.2], bowU: [1, 0, 0], hR: [-8, 24, 1], mouth: 1, ear: 0 }, e: E.io },
], false);

function draw(c: Ctx) {
  const p = c.pose;
  const { S, restore } = squash(c, n(p, 'sq', 1));
  const B = body(p, D);
  const { Fp, Fc, Fh } = B;
  const P = c.P;
  const front = facing(c, Fc.z);
  const tz = zOf(c, Fc.o);

  // ---------------------------------------------------------------- braid (behind) and quiver
  const br = c.strand('braid');
  if (br.length) {
    const bz = facing(c, Fh.z) > -0.3 ? zOf(c, Fh.o) - 3 : zOf(c, Fh.o) + 2;
    const BR = c.L('braid', M.hair, bz, { form: 'cyl' });
    const path = br.map((q) => c.pr(q));
    P.stroke(BR, path, [4.5, 4, 3.6, 3, 2.2]);
    // braid weave: alternating dark notches
    for (let i = 0; i < path.length - 1; i++) for (let k = 0; k < 3; k++) { const q = lerp2(path[i], path[i + 1], k / 3); P.dot(BR, q.x + (k % 2 ? 1 : -1), q.y, 1, true); }
    const tie = path[path.length - 2];
    const TI = c.L('braidTie', M.green, bz + 0.05, { form: 'round', sep: true });
    P.ellipse(TI, tie, 2, 1.4);
  }
  const quiver = () => {
    const qo = at(Fc, 2.5, 2, -5.2);
    const qd = vn(va(vm(Fc.y, 1), va(vm(Fc.x, -0.55), vm(Fc.z, -0.15))));
    const qz = zOf(c, qo);
    const Q = c.L('quiver', M.leather, qz, { form: 'cyl' });
    P.stroke(Q, [c.pr(va(qo, vm(qd, -8))), c.pr(va(qo, vm(qd, 6)))], [4, 5]);
    P.line(Q, c.pr(va(qo, vm(qd, -6))), c.pr(va(qo, va(vm(qd, -6), vm(Fc.x, 0.1)))), 1, true);
    if (n(p, 'arrows', 1) > 0.5) {
      const FL = c.L('fletch', M.fletch, qz - 0.01, { form: 'flat' });
      for (const k of [-1.3, 0, 1.3]) {
        const a = va(qo, va(vm(qd, 6), vm(vn(vcross(qd, Fc.z)), k)));
        P.stroke(FL, [c.pr(a), c.pr(va(a, vm(qd, 3.6)))], [1.8, 2.4, 1.2]);
      }
    }
    // strap across the chest
    return qz;
  };
  if (front < 0.2) { /* quiver in front of the back */ } else quiver();

  // ---------------------------------------------------------------- legs: wrapped legs, soft boots
  const wrap = (x: number, y: number) => ((Math.floor(y + x * 0.5) % 3) === 0 ? -1 : 0);
  const look = { thigh: M.wrap, shin: M.wrap, boot: M.leather, w: [6, 5.6, 4.2, 4.6, 3.4], bootLen: 4.5, bootW: 2.4, bootTop: 3, cuff: M.fur, thighPattern: wrap };
  leg(c, B, p, 'R', look);
  leg(c, B, p, 'L', look);

  // ---------------------------------------------------------------- torso: bodice + leaf skirt
  const SK = c.L('skirt', M.green, zOf(c, at(Fp, 0, -2, 0)), { form: 'round' });
  const sk1 = ring(Fp, 2.5, 5.4, 4.4, 12), sk2 = ring(Fp, -5, 7.4, 6.2, 12);
  volume(c, SK, [sk1, sk2]);
  // leaf tips along the hem: notch the hull with small triangles
  {
    const hem = ring(Fp, -5, 7.4, 6.2, 14).filter((q) => zOf(c, q) > zOf(c, Fp.o) - 3);
    for (const q of hem) {
      const a = c.pr(q), b = c.pr(va(q, [0, -2.6, 0]));
      P.poly(SK, [add2(a, { x: -1.6, y: 0 }), add2(a, { x: 1.6, y: 0 }), b]);
      P.line(SK, a, lerp2(a, b, 0.8), 2, true);
    }
  }
  const BD = c.L('bodice', M.leather, tz, { form: 'round' });
  volume(c, BD, [ring(Fc, -3.5, 4.8, 3.8), ring(Fc, 3, 5.6, 4), ring(Fc, 6.4, 5.8, 3.8)]);
  if (front > -0.3) {
    // lacing down the front
    const lt = c.pr(at(Fc, 0, 5.5, 4)), lb = c.pr(at(Fc, 0, -3, 4.6));
    for (let k = 0; k < 4; k++) { const q = lerp2(lt, lb, k / 3); P.dot(BD, q.x - 1, q.y, 4, true); P.dot(BD, q.x + 1, q.y + 1, 4, true); }
  }
  const BELT = c.L('belt', M.greenD, tz + 0.2, { form: 'cyl', sep: true });
  band(c, BELT, Fp, 2.8, 5.6, 4.6, 2.2);

  // ---------------------------------------------------------------- arms (sleeveless: skin, leather bracers)
  const aLook = { upper: M.skin, fore: M.leather, hand: M.skin, w: [4.4, 4, 3.4, 3.8, 3], handR: 2 };
  // bow arm (left, +x), string arm (right)
  const armR = arm(c, B, 'R', aLook);
  const armL = arm(c, B, 'L', aLook);

  // ---------------------------------------------------------------- capelet with fur collar + hood
  const sL = c.strand('capeL'), sC = c.strand('capeC'), sR = c.strand('capeR');
  {
    const back = facing(c, vm(Fc.z, -1)) > -0.2;
    const cz = back ? tz + 0.5 : tz - 2;
    const CP = c.L('capelet', back ? M.green : M.greenD, cz, { form: 'round' });
    if (sL.length) {
      const top = [at(Fc, -6.5, 7.8, 0), at(Fc, -3, 9, -3.4), at(Fc, 3, 9, -3.4), at(Fc, 6.5, 7.8, 0)];
      const out = [...top.map((q) => c.pr(q)), ...sR.slice(1).map((q) => c.pr(q)), c.pr(sC[sC.length - 1]), ...sL.slice(1).reverse().map((q) => c.pr(q))];
      P.blob(CP, out);
      // leaf-cut hem and a fold
      if (back) {
        const hem = [sL[sL.length - 1], sC[sC.length - 1], sR[sR.length - 1]].map((q) => c.pr(q));
        P.lines(CP, [lerp2(c.pr(top[1]), c.pr(top[2]), 0.5), ...sC.slice(1).map((q) => c.pr(q))], 2, true);
        for (const q of hem) P.dot(CP, q.x, q.y, 1, true);
      }
    }
    // shoulder mantle in front: the capelet wraps over the shoulders
    const MN = c.L('mantle', M.green, tz + 0.6, { form: 'round', sep: true });
    volume(c, MN, [ring(Fc, 8.6, 5.2, 4.2), ring(Fc, 5.2, 7.6, 5.4)]);
    P.lines(MN, band(c, c.L('mantleTrim', M.greenD, tz + 0.61, { form: 'flat', noLine: true, clip: MN }), Fc, 5.4, 7.6, 5.4, 1.4).slice(0, 0), 2);
    // cream fur collar
    const FR = c.L('fur', M.fur, tz + 0.7, { form: 'round', sep: true });
    volume(c, FR, [ring(Fc, 10, 4.6, 4), ring(Fc, 8, 6, 4.8)]);
    const fz = ring(Fc, 8, 6, 4.8, 16).filter((q) => zOf(c, q) > zOf(c, Fc.o)).map((q) => c.pr(q));
    for (const q of fz) P.dot(FR, q.x, q.y + 1, 2, true);
  }

  // ---------------------------------------------------------------- bow + string + arrows
  const bowZ = (() => {
    const g = B.hL;
    const A = vn(v3(p, 'aim'));
    let U = vn(v3(p, 'bowU'));
    U = vn(vs(U, vm(A, U[0] * A[0] + U[1] * A[1] + U[2] * A[2])));
    const draw = n(p, 'draw');
    const tipU = va(g, va(vm(U, 13), vm(A, -2.6 - draw * 1.6)));
    const tipD = va(g, va(vm(U, -13), vm(A, -2.6 - draw * 1.6)));
    const midU = va(g, va(vm(U, 7), vm(A, 1.2)));
    const midD = va(g, va(vm(U, -7), vm(A, 1.2)));
    const z = Math.max(zOf(c, g) + 0.4, armL.az + 0.35);
    const BW = c.L('bow', M.bow, z, { form: 'cyl' });
    const path = [tipD, midD, g, midU, tipU].map((q) => c.pr(q));
    P.stroke(BW, path, [1.4, 2.4, 3, 2.4, 1.4]);
    // vine winding + a blossom at each limb
    const VN = c.L('vine', M.vine, z + 0.01, { form: 'flat', noLine: true, clip: BW });
    for (let i = 0; i < path.length - 1; i++) for (let k = 0; k < 3; k++) { const q = lerp2(path[i], path[i + 1], (k + 0.5) / 3); P.dot(VN, q.x, q.y, (i + k) % 2 ? 3 : 4); }
    const BL = c.L('bloom', M.bloom, z + 0.02, { form: 'flat' });
    for (const q of [midU, midD]) { const a = c.pr(q); P.stamp(BL, ['.4.', '454', '.4.'], { '4': 4, '5': 5 }, a); }
    // string: from tip to tip, through the drawing hand when drawn
    const ST = c.L('string', M.string, z + 0.03, { form: 'flat', noLine: true, noInk: true });
    const pull = draw > 0.05 ? vlerp(vlerp(tipU, tipD, 0.5), B.hR, draw) : vlerp(tipU, tipD, 0.5);
    P.lines(ST, [c.pr(tipU), c.pr(pull), c.pr(tipD)], 3);
    // nocked arrows
    const nock = n(p, 'nock');
    if (nock > 0.5) {
      const AR = c.L('arrow', M.arrow, z + 0.04, { form: 'flat' });
      const k = Math.round(nock);
      for (let i = 0; i < k; i++) {
        const spread = k > 1 ? (i - (k - 1) / 2) * 0.22 : 0;
        const dir = vn(va(A, vm(U, spread)));
        const tail = pull, head = va(tail, vm(dir, 17));
        P.line(AR, c.pr(tail), c.pr(head), 3);
        const TP = c.L('arrowTip', M.tipM, z + 0.05, { form: 'flat', noLine: true });
        const h2 = c.pr(head);
        P.dot(TP, h2.x, h2.y, 4); P.dot(TP, h2.x + 0.5, h2.y - 0.5, 5);
        const FL = c.L('arrowFl', M.fletch, z + 0.05, { form: 'flat', noLine: true });
        P.line(FL, c.pr(va(tail, vm(dir, 0.5))), c.pr(va(tail, vm(dir, 3))), 4);
      }
    }
    return z;
  })();
  void bowZ;

  // ---------------------------------------------------------------- head: hair, face, ears, antlers
  const hz = zOf(c, Fh.o) + 1;
  const hf = facing(c, Fh.z);
  const HB = c.L('hairBack', M.hair, hz - 0.6, { form: 'round' });
  volume(c, HB, [ring(Fh, 6, 4.6, 4.6, 14, -0.6), ring(Fh, 2, 7.3, 6.8, 14, -1.2), ring(Fh, -3.5, 7.1, 5.8, 14, -2.4), ring(Fh, -7.5, 5.6, 4.4, 14, -3.4)]);
  const { F } = face(c, Fh, p, { skin: M.skin, eye: M.eye, eyeY: -0.6, eyeX: 2.7, eyeH: 3, iris: [63, 174, 106], blush: [236, 140, 120], r: 7.1, elTop: 30, elBot: -58, az: 75 }, hz + 0.1);
  void F;
  // fringe: hair over the forehead, swept to one side
  {
    const FR = c.L('fringe', M.hair, hz + 0.3, { form: 'round', sep: true });
    const pts: V3[] = [at(Fh, -7, 2.4, 0.5), at(Fh, -6, 5.4, 2), at(Fh, -2, 7.2, 2.6), at(Fh, 3, 6.8, 2.8), at(Fh, 6.8, 3.4, 1.5), at(Fh, 6.8, 2.2, 1.2), at(Fh, 4.6, 3.4, 5.2), at(Fh, 1.5, 2.8, 6.4), at(Fh, -2.4, 3.6, 6.1), at(Fh, -5.6, 2.6, 4.2)];
    const vis = pts.filter((q) => facing(c, vs(q, Fh.o)) > -0.35);
    if (vis.length > 2) P.poly(FR, hull(vis.map((q) => c.pr(q))));
    // strand lines
    const s1 = [at(Fh, -1, 6.8, 4), at(Fh, 1, 2, 6.8)], s2 = [at(Fh, 3.5, 6, 4.2), at(Fh, 4.5, 2.2, 6)];
    for (const s of [s1, s2]) if (facing(c, vs(s[1], Fh.o)) > 0) P.line(FR, c.pr(s[0]), c.pr(s[1]), 2, true);
    // shine
    const sh = at(Fh, -3, 6, 4.2);
    if (facing(c, vs(sh, Fh.o)) > 0) { const q = c.pr(sh); P.dot(FR, q.x, q.y, 5, true); P.dot(FR, q.x + 1, q.y, 4, true); }
  }
  // deer ears: leaf-shaped, angled out, twitching
  const ear = n(p, 'ear');
  for (const sx of [-1, 1]) {
    const root = at(Fh, sx * 6.6, 1.5, 0);
    const dir = vn(va(vm(vn(Fh.x), sx), va(vm(vn(Fh.y), 0.45 + ear * 0.35 * (sx > 0 ? 1 : 0.4)), vm(vn(Fh.z), -0.45))));
    const tip = va(root, vm(dir, 5.5));
    const ez = zOf(c, root) > zOf(c, Fh.o) ? hz + 0.4 : hz - 0.7;
    const EA = c.L('ear' + sx, M.skin, ez, { form: 'round', sep: true });
    P.stroke(EA, [c.pr(root), c.pr(vlerp(root, tip, 0.45)), c.pr(tip)], [4, 4.4, 1]);
    P.line(EA, c.pr(vlerp(root, tip, 0.15)), c.pr(vlerp(root, tip, 0.7)), 2, true);
  }
  // antlers: branching tines, blossoms threaded on them
  {
    const AZ = hf > 0.2 ? hz - 0.8 : hz + 0.5;
    const AN = c.L('antler', M.antler, AZ, { form: 'cyl' });
    const BLs: V3[] = [];
    for (const sx of [-1, 1]) {
      const a0 = at(Fh, sx * 3.6, 6.2, -0.5);
      const a1 = va(a0, va(vm(vn(Fh.y), 4.5), vm(vn(Fh.x), sx * 2)));
      const a2 = va(a1, va(vm(vn(Fh.y), 4), vm(vn(Fh.x), sx * 3.5)));
      const b1 = va(a1, va(vm(vn(Fh.y), 3.2), vm(vn(Fh.z), 1.4)));
      const b2 = va(a2, va(vm(vn(Fh.y), 2.4), vm(vn(Fh.x), sx * -0.6)));
      P.stroke(AN, [c.pr(a0), c.pr(a1), c.pr(a2)], [2.6, 2.2, 1.4]);
      P.stroke(AN, [c.pr(a1), c.pr(b1)], [1.8, 1.1]);
      P.stroke(AN, [c.pr(vlerp(a1, a2, 0.6)), c.pr(b2)], [1.6, 1]);
      BLs.push(a1);
    }
    const BLM = c.L('antlerBloom', M.bloom, AZ + 0.05, { form: 'flat' });
    for (const q of BLs) P.stamp(BLM, ['.4.', '454', '.4.'], { '4': 4, '5': 5 }, c.pr(q));
  }
  // mouth
  if (hf > 0.3) {
    const mq = c.pr(at(Fh, 0, -4.4, 6.8));
    const ML = c.L('mouth', M.skin, hz + 0.2, { form: 'flat', noLine: true });
    if (n(p, 'mouth') > 0.5) { P.dot(ML, mq.x, mq.y, 1); P.dot(ML, mq.x, mq.y + 1, 0); }
    else P.dot(ML, mq.x, mq.y, 1);
  }
  if (front < 0.2) quiver();
  // hand glow (heal/special)
  if (n(p, 'glow') > 0.3) {
    const GL = c.L('glow', M.glow, armR.az + 0.5, { form: 'glow', noInk: true, noLine: true, noCast: true });
    P.ellipse(GL, armR.hc, 2.6 * n(p, 'glow'), 2.6 * n(p, 'glow'));
  }
  restore();
  void plate; void sL; void sC; void sR;
  return { head: S(Fh.o), chest: S(Fc.o), tip: S(va(B.hL, vm(vn(v3(p, 'aim')), 4))), handR: S(B.hR), handL: S(B.hL) };
}

// ------------------------------------------------------------------ rig sketch (shared humanoid rig motion, drawn over)
const SK: SketchOpts = { rig: SRC.BODY, fit: (q) => body({ ...base, ...q }, D), arm: D.upper + D.fore, leg: D.thigh + D.shin + D.ank, K: 34.3, map: { aim: 'aim', draw: 'draw', arrow: 'nock' }, pre: (p) => {
  const a = vn(p.aim as V3), hl = p.handL as V3;
  const nk = vs(hl, vm(a, 0.1 + 0.42 * ((p.draw as number) ?? 0)));
  return { ...p, handR: vlerp(p.handR as V3, nk, Math.min(1, (p.pull as number) ?? 0)) };
} };
const RG = SRC.ANIMS;
const bowUp = (_t: number, p: Pose): Pose => {
  const a = vn(p.aim as V3);
  const u0: V3 = [0.12, 1, 0];
  return { bowU: vn(vs(u0, vm(a, u0[0] * a[0] + u0[1] * a[1] + u0[2] * a[2]))) };
};
const rs = (an: string, extra?: (t: number, p: Pose) => Pose) => {
  const R = RG[an];
  return { frames: R.frames, loop: R.loop, dur: R.dur, sample: sketch(base, R.pose, SK, extra) };
};
const A: Record<string, AnimSpec> = {
  idle: rs('idle', bowUp),
  run: rs('run', bowUp),
  attack: rs('attack', bowUp),
  cast: rs('cast', (t, p) => ({ ...bowUp(t, p), nock: (p.nock as number) > 0.5 ? 3 : 0 })),
  special: rs('special', (t, p) => ({ ...bowUp(t, p), glow: p.glow })),
  hit: rs('hit', bowUp),
  death: rs('death', bowUp),
  victory: rs('victory', bowUp),
};
const H: Hero2 = {
  id: 'elowen', W: 96, H: 104, ax: 48, ay: 90, stride: 1 / (2 * SRC.STRIDE * SK.K), bust: 50, scale: 1.2,
  anims: A,

  strands: {
    braid: { root: (p) => at(body(p, D).Fh, 0, -1, -6.5), rest: (p) => va(vm(vn(body(p, D).Fc.z), -0.25), [0, -1, 0]), segs: 4, len: 17, stiff: 0.16, damp: 0.8, grav: 0.1 },
    capeL: { root: (p) => at(body(p, D).Fc, -6, 7.5, -2.5), rest: (p) => va(vm(body(p, D).Fc.z, -0.35), [0, -1, 0]), segs: 3, len: 13, stiff: 0.18, damp: 0.8 },
    capeC: { root: (p) => at(body(p, D).Fc, 0, 8.6, -4), rest: (p) => va(vm(body(p, D).Fc.z, -0.4), [0, -1, 0]), segs: 3, len: 16, stiff: 0.15, damp: 0.8 },
    capeR: { root: (p) => at(body(p, D).Fc, 6, 7.5, -2.5), rest: (p) => va(vm(body(p, D).Fc.z, -0.35), [0, -1, 0]), segs: 3, len: 13, stiff: 0.18, damp: 0.8 },
  },
  draw,
};
void plate; void panel; void tones;
export default H;
