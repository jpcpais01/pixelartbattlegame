/**
 * Elowen, the Antlered Bow — Hunter / Oracle, cost 1.
 * A lithe deer-folk archer: small antlers threaded with blossoms, long copper
 * braid, deer ears, a leaf-green hooded capelet with a cream fur collar,
 * leaf skirt, wrapped legs, a quiver of green-fletched arrows and a pale
 * vine-wound longbow.
 */
import { sketch, type SketchOpts } from './sketch';
import * as SRC from '../pix/mirelle';
import type { AnimSpec } from './hero';
import type { Hero2, Ctx } from './hero';
import { type Mat, lerp2, add2 } from './paint';
import { ramp, tones } from './color';
import { type Pose, type V3, va, vs, vm, vn, vlerp, vcross } from './pose';
import { at, ring, volume, facing, hull, plate } from './kit';
import { body, squash, zOf, leg, arm, face, band, panel, n, v3, type Dims } from './human';
import { swapMats, mats } from './skin';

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

// ------------------------------------------------------------------ skins
// autumn: Autumn Stag (epic) - a great branching stag rack hung with maple leaves, long leaf-cut cloak, recurve bow
// moon: Moonlit Hart (legendary) - crystal antlers cradling a crescent moon, starry night cloak, crescent-moon bow, orbiting stars
let SKIN = '';
const MX = mats({
  leaf: { ramp: tones('#4a1010', '#7a1a14', '#a8281c', '#c8402a', '#e0643a', '#f08a50'), form: 'flat' } as Mat,
  leafY: { ramp: tones('#4a2a08', '#7a4a10', '#a86a1a', '#c8902a', '#deb048', '#f0d070'), form: 'flat' } as Mat,
  crystal: { ramp: tones('#3a5aa0', '#5a86d0', '#8ab8f0', '#c0e0ff', '#e8f6ff', '#ffffff'), form: 'metal', emis: 0.45 } as Mat,
  moon: { ramp: tones('#7a8ab8', '#a8b8e0', '#d8e4fa', '#f2f6ff', '#ffffff', '#ffffff'), form: 'flat', emis: 0.85 } as Mat,
  star: { ramp: tones('#5a7ac8', '#8ab0f0', '#c8e0ff', '#f0f8ff', '#ffffff', '#ffffff'), form: 'flat', emis: 1 } as Mat,
}, INK);
const SWAPS: Record<string, Record<string, Mat>> = {
  autumn: {
    green: { ramp: ramp('#c2602c', { shift: 10, cool: 330, warm: 50 }) },
    greenD: { ramp: ramp('#7c3420', { shift: 9, cool: 320 }) },
    hair: { ramp: ramp('#5e2a1c', { shift: 8, cool: 320 }) },
    antler: { ramp: ramp('#d8bf92', { shift: 8, cool: 20 }) },
    vine: { ramp: ramp('#d89a2e', { shift: 9 }) },
    bloom: { ramp: ramp('#e8402c', { shift: 9, cool: 320 }), form: 'flat' },
    fletch: { ramp: ramp('#e87a30', { shift: 9 }), form: 'flat' },
    fur: { ramp: ramp('#e6d0a8', { shift: 7, cool: 30 }) },
    bow: { ramp: ramp('#8a4a26', { shift: 8 }), form: 'cyl' },
    wrap: { ramp: ramp('#b89a74', { shift: 7 }) },
    eye: { ramp: tones('#1a1410', '#1a1410', '#2a2010', '#d08a2a', '#ffffff', '#ffffff'), form: 'flat' },
  },
  moon: {
    green: { ramp: ramp('#2c3a80', { shift: 10, cool: 260 }) },
    greenD: { ramp: ramp('#1a2050', { shift: 9, cool: 260 }) },
    hair: { ramp: ramp('#9aa6d4', { shift: 9, cool: 250 }) },
    skin: { ramp: ramp('#f0d0c0', { shift: 6, cool: 280, spread: 0.8 }) },
    antler: { ramp: tones('#3a5aa0', '#5a86d0', '#8ab8f0', '#c0e0ff', '#e8f6ff', '#ffffff'), form: 'metal', emis: 0.4 },
    leather: { ramp: ramp('#3a3a60', { shift: 8 }) },
    fur: { ramp: ramp('#eef0fa', { shift: 6, cool: 240 }) },
    wrap: { ramp: ramp('#b4bcd8', { shift: 7 }) },
    vine: { ramp: ramp('#b8d4ff', { shift: 8 }), emis: 0.6 },
    bloom: { ramp: tones('#5a7ac8', '#8ab0f0', '#c8e0ff', '#f0f8ff', '#ffffff', '#ffffff'), form: 'flat', emis: 0.9 },
    bow: { ramp: tones('#7a8ab8', '#a8b8e0', '#d8e4fa', '#f2f6ff', '#ffffff', '#ffffff'), form: 'cyl', emis: 0.6 },
    fletch: { ramp: ramp('#a8c8ff', { shift: 8 }), form: 'flat', emis: 0.5 },
    eye: { ramp: tones('#1a1430', '#1a1430', '#2a2050', '#6aa8ff', '#ffffff', '#ffffff'), form: 'flat' },
  },
};
/** a maple leaf stamp (5 points) */
const MAPLE = ['...3...', '3..3..3', '33343 3', '.33433.', '3334333', '..333..', '...2...'].map((r) => r.replace(/ /g, '.'));

const D: Dims = { shin: 9.5, thigh: 9.5, upper: 8, fore: 8, ank: 2.5, hipW: 3.2, shW: 6.2, chest: 10, head: 15.8, hs: 1.12 };

const base: Pose = {
  pel: [0, 20.6, 0], yaw: 0, lean: 4, roll: 0, hYaw: 0, hTilt: 0, hRoll: 0,
  fR: [-4, 0, -1], fL: [4, 0, 2.5], tR: 0, tL: 0,
  hR: [-7, 18, 3], hL: [7.5, 19, 5],
  aim: [0.2, -0.35, 1], bowU: [0.25, 1, 0.1], draw: 0, nock: 0, arrows: 1,
  sq: 1, blink: 0, ear: 0, glow: 0, mouth: 0,
};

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
        if (SKIN === 'moon') {
          // a field of stars sewn into the night cloak
          const ST = c.L('capeStars', MX.star, cz + 0.01, { form: 'flat', noLine: true, noInk: true, clip: CP });
          const all = [...sL, ...sC, ...sR];
          for (let i = 0; i < 14; i++) {
            const a = all[(i * 5) % all.length], b = all[(i * 7 + 3) % all.length];
            const q = lerp2(c.pr(a), c.pr(b), ((i * 37) % 10) / 10);
            P.dot(ST, q.x, q.y, i % 3 === 0 ? 5 : 3);
            if (i % 4 === 0) { P.dot(ST, q.x + 1, q.y, 2); P.dot(ST, q.x - 1, q.y, 2); P.dot(ST, q.x, q.y + 1, 2); P.dot(ST, q.x, q.y - 1, 2); }
          }
        }
        if (SKIN === 'autumn') {
          // leaf-cut hem: maple leaves along the bottom edge
          const LF = c.L('capeLeaves', MX.leaf, cz + 0.02, { form: 'flat' });
          const edge = [sL[sL.length - 1], sC[sC.length - 1], sR[sR.length - 1]];
          for (let i = 0; i < 4; i++) {
            const k = (i + 0.5) / 4, q = k < 0.5 ? lerp2(c.pr(edge[0]), c.pr(edge[1]), k * 2) : lerp2(c.pr(edge[1]), c.pr(edge[2]), k * 2 - 1);
            P.stamp(i % 2 ? c.L('capeLeavesY', MX.leafY, cz + 0.021, { form: 'flat' }) : LF, MAPLE, { '2': 1, '3': 3, '4': 4, '5': 5 }, add2(q, { x: 0, y: 1 }));
          }
        }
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
    let path = [tipD, midD, g, midU, tipU].map((q) => c.pr(q));
    if (SKIN === 'autumn') {
      // recurve: the limb ends flick forward
      const rU = va(tipU, va(vm(U, 2), vm(A, 2.6))), rD = va(tipD, va(vm(U, -2), vm(A, 2.6)));
      path = [rD, tipD, midD, g, midU, tipU, rU].map((q) => c.pr(q));
      P.stroke(BW, path, [1, 1.6, 2.6, 3.2, 2.6, 1.6, 1]);
    } else if (SKIN === 'moon') {
      // a crescent moon: a thick belly that thins to two sharp horns
      const fat = va(g, vm(A, 3.6));
      const outer = [tipD, va(g, va(vm(U, -9), vm(A, 2.8))), fat, va(g, va(vm(U, 9), vm(A, 2.8))), tipU].map((q) => c.pr(q));
      const inner = [tipU, va(g, va(vm(U, 7), vm(A, 0.6))), va(g, vm(A, 0.4)), va(g, va(vm(U, -7), vm(A, 0.6))), tipD].map((q) => c.pr(q));
      P.blob(BW, [...outer, ...inner]);
      P.lines(BW, outer.slice(1, 4), 5, true);
    } else P.stroke(BW, path, [1.4, 2.4, 3, 2.4, 1.4]);
    // vine winding + a blossom at each limb
    const VN = c.L('vine', M.vine, z + 0.01, { form: 'flat', noLine: true, clip: BW });
    for (let i = 0; i < path.length - 1; i++) for (let k = 0; k < 3; k++) { const q = lerp2(path[i], path[i + 1], (k + 0.5) / 3); P.dot(VN, q.x, q.y, (i + k) % 2 ? 3 : 4); }
    const BL = c.L('bloom', M.bloom, z + 0.02, { form: 'flat' });
    if (SKIN === 'autumn') for (const q of [midU, midD]) P.stamp(c.L('bowLeaf', MX.leaf, z + 0.02, { form: 'flat' }), MAPLE, { '2': 1, '3': 3, '4': 4, '5': 5 }, c.pr(q));
    else if (SKIN === '') for (const q of [midU, midD]) { const a = c.pr(q); P.stamp(BL, ['.4.', '454', '.4.'], { '4': 4, '5': 5 }, a); }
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

  // ---------------------------------------------------------------- skin antlers
  function skinAntlers(hz: number, hf: number) {
    const AZ = hf > 0.2 ? hz - 0.8 : hz + 0.5;
    const big = SKIN === 'moon' ? 1.15 : 1.25;
    const AN = c.L('antler', M.antler, AZ, { form: SKIN === 'moon' ? 'metal' : 'cyl' });
    const X = vn(Fh.x), Y = vn(Fh.y), Z = vn(Fh.z);
    const leaves: [V3, number][] = [];
    const tips: V3[] = [];
    for (const sx of [-1, 1]) {
      // main beam sweeps out, back and up; four tines rise off it
      const a0 = at(Fh, sx * 3.6, 6.2, -0.5);
      const a1 = va(a0, vm(va(vm(Y, 3.6), va(vm(X, sx * 3), vm(Z, -0.6))), big));
      const a2 = va(a1, vm(va(vm(Y, 3.4), va(vm(X, sx * 3.6), vm(Z, -0.8))), big));
      const a3 = va(a2, vm(va(vm(Y, 3.8), va(vm(X, sx * 1.6), vm(Z, -0.4))), big));
      const a4 = va(a3, vm(va(vm(Y, 3), vm(X, sx * -1)), big));
      P.stroke(AN, [c.pr(a0), c.pr(a1), c.pr(a2), c.pr(a3), c.pr(a4)], [2.8, 2.5, 2.1, 1.6, 1]);
      const tine = (from: V3, d: V3, w: number) => { const e = va(from, vm(d, big)); P.stroke(AN, [c.pr(from), c.pr(e)], [w, w * 0.45]); return e; };
      tips.push(tine(vlerp(a0, a1, 0.7), va(vm(Y, 3.4), vm(Z, 2)), 1.9));
      tips.push(tine(a1, va(vm(Y, 4.6), va(vm(Z, 1), vm(X, sx * -0.6))), 1.8));
      tips.push(tine(vlerp(a1, a2, 0.8), va(vm(Y, 4.4), vm(X, sx * -0.4)), 1.6));
      tips.push(tine(a3, va(vm(Y, 1.6), vm(X, sx * 2.6)), 1.3));
      tips.push(a4);
      leaves.push([vlerp(a1, a2, 0.5), sx]);
    }
    if (SKIN === 'autumn') {
      // maple leaves caught in the rack, one hanging on a thread
      leaves.forEach(([q, sx], i) => {
        const L = c.L('antLeaf' + i, i % 2 ? MX.leafY : MX.leaf, AZ + 0.05 + i * 0.001, { form: 'flat' });
        const a = c.pr(q);
        P.stamp(L, MAPLE, { '2': 1, '3': 3, '4': 4, '5': 5 }, add2(a, { x: sx * 1.5, y: i % 3 === 2 ? 3 : 0 }));
      });
    } else {
      // crystal glints at the tips, and a crescent moon cradled between the beams
      const GL = c.L('antTips', MX.star, AZ + 0.05, { form: 'flat', noLine: true, noInk: true });
      for (const q of tips) { const a = c.pr(q); P.dot(GL, a.x, a.y, 5); }
      const mo = at(Fh, 0, 17.5, -1.2);
      const bob = c.frames > 1 ? Math.sin(c.t * Math.PI * 2) * 0.8 : 0;
      const mc = va(mo, [0, bob, 0]);
      const MZ = c.L('crescent', MX.moon, zOf(c, mc) + (hf > 0.2 ? -0.5 : 0.6), { form: 'flat', noCast: true, emis: 0.9 });
      const outer: [number, number][] = Array.from({ length: 13 }, (_, i) => { const a = Math.PI * (0.15 + (i / 12) * 1.7); return [Math.cos(a) * 5.2, Math.sin(a) * 5.2]; });
      const inner: [number, number][] = Array.from({ length: 13 }, (_, i) => { const a = Math.PI * (1.85 - (i / 12) * 1.7); return [Math.cos(a) * 4.2 + 1.9, Math.sin(a) * 4.2 + 0.6]; });
      // the moon always turns its face to the viewer (a sprite-like disc)
      const vu: V3 = [Math.cos((c.d * Math.PI) / 4), 0, Math.sin((c.d * Math.PI) / 4)];
      const vv: V3 = [0, 1, 0];
      plate(c, MZ, mc, vu, vv, [...outer, ...inner]);
      // orbiting star motes
      const SL = c.L('motes', MX.star, zOf(c, Fh.o) + 3, { form: 'flat', noLine: true, noInk: true, noCast: true, emis: 1 });
      for (let i = 0; i < 3; i++) {
        const a = c.t * Math.PI * 2 + (i * Math.PI * 2) / 3;
        const q = va(Fh.o, [Math.cos(a) * 11, 6 + Math.sin(a * 2) * 2, Math.sin(a) * 11]);
        const z2 = zOf(c, q);
        const Lm = z2 > zOf(c, Fh.o) ? SL : c.L('motesB' + i, MX.star, zOf(c, Fh.o) - 3, { form: 'flat', noLine: true, noInk: true, noCast: true, emis: 1 });
        const sp = c.pr(q);
        P.dot(Lm, sp.x, sp.y, 5); P.dot(Lm, sp.x + 1, sp.y, 3); P.dot(Lm, sp.x - 1, sp.y, 3); P.dot(Lm, sp.x, sp.y + 1, 3); P.dot(Lm, sp.x, sp.y - 1, 3);
      }
    }
  }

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
  if (SKIN !== '') skinAntlers(hz, hf);
  else {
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
  skins: ['autumn', 'moon'],
  skin: (id) => {
    SKIN = id;
    swapMats(M, SWAPS[id], INK);
    // longer cloaks for both skins (the night cloak sweeps the ground)
    const k = id === 'moon' ? 1.9 : 1.45;
    for (const s of ['capeL', 'capeC', 'capeR']) H.strands![s].len *= k;
  },
};
void plate; void panel; void tones;
export default H;
