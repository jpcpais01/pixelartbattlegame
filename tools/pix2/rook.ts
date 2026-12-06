/**
 * Rook, the Hollow Watcher — Arcanist / Hunter, cost 2.
 * A lanky living scarecrow: a stitched burlap head with ember eyes under a
 * wide, tattered hat, straw bursting from collar, cuffs and boots, a
 * patchwork coat with ragged tails, a crooked staff with a hanging lantern
 * and his crow riding on his shoulder.
 */
import { sketch, type SketchOpts } from './sketch';
import * as SRC from '../pix/morwen';
import type { AnimSpec } from './hero';
import type { Hero2, Ctx } from './hero';
import { type Mat, lerp2, add2 } from './paint';
import { ramp, tones } from './color';
import { type Pose, type V3, va, vs, vm, vn, vlerp, vcross } from './pose';
import { at, ring, volume, facing, hull } from './kit';
import { body, squash, zOf, leg, arm, band, n, v3, type Dims } from './human';
import { swapMats, mats } from './skin';

const M = {
  burlap: { ramp: ramp('#c8a46a', { shift: 8, cool: 20 }) } as Mat,
  straw: { ramp: ramp('#e8c450', { shift: 10, cool: 20 }) } as Mat,
  hat: { ramp: ramp('#3c3048', { shift: 8, spread: 1.3 }) } as Mat,
  band: { ramp: ramp('#8a2a3a', { shift: 8 }) } as Mat,
  coat: { ramp: ramp('#4a6a3a', { shift: 9, cool: 200 }) } as Mat,
  patch: { ramp: ramp('#8a4a2a', { shift: 8 }) } as Mat,
  patch2: { ramp: ramp('#4a5a8a', { shift: 8 }) } as Mat,
  pants: { ramp: ramp('#5a4a3a', { shift: 8 }) } as Mat,
  wood: { ramp: ramp('#6a4a2e', { shift: 8 }), form: 'cyl' } as Mat,
  iron: { ramp: ramp('#5a5a6a', { shift: 6, spread: 1.3 }), form: 'metal' } as Mat,
  crow: { ramp: ramp('#2a2a3a', { shift: 8, spread: 1.5, cool: 240 }) } as Mat,
  beak: { ramp: ramp('#e8a030', { shift: 8 }), form: 'flat' } as Mat,
  ember: { ramp: tones('#ff4a10', '#ff7a1a', '#ffb030', '#ffe070', '#fff6c0', '#ffffff'), form: 'glow', emis: 1 } as Mat,
  stitch: { ramp: ramp('#3a2a1a', { shift: 6 }), form: 'flat' } as Mat,
};
const INK: [number, number, number] = [26, 20, 26];
for (const m of Object.values(M)) if (!m.ink) m.ink = [0, 1, 2].map((i) => Math.round(m.ramp[0][i] * 0.5 + INK[i] * 0.5)) as [number, number, number];

// ------------------------------------------------------------------ skins
// pumpkin: Harvest King (epic) - a carved jack-o'-lantern head with stem and curling vine, a gourd lantern, harvest coat
// plague: Plague Crow Lord (legendary) - beaked plague mask with glowing lenses, tall hat, crow-feather mantle, crow-skull staff, violet flame
let SKIN = '';
const MX = mats({
  pumpkin: { ramp: ramp('#e8782a', { shift: 10, cool: 330, warm: 50 }), form: 'round' } as Mat,
  stem: { ramp: ramp('#5a6a2a', { shift: 9 }), form: 'cyl' } as Mat,
  vine: { ramp: ramp('#5a9a3a', { shift: 10, cool: 190 }), form: 'flat' } as Mat,
  bone: { ramp: ramp('#e6dcc4', { shift: 7, cool: 30 }), form: 'round' } as Mat,
  hood: { ramp: ramp('#2a2236', { shift: 8, spread: 1.4 }), form: 'round' } as Mat,
  feather: { ramp: ramp('#34344e', { shift: 9, spread: 1.8, cool: 260 }), form: 'round' } as Mat,
  lens: { ramp: tones('#6a1aa0', '#9a3ad8', '#c070ff', '#e0b0ff', '#f6e8ff', '#ffffff'), form: 'glow', emis: 1 } as Mat,
}, INK);
const SWAPS: Record<string, Record<string, Mat>> = {
  pumpkin: {
    coat: { ramp: ramp('#5a2e4a', { shift: 9, cool: 280 }) },
    patch: { ramp: ramp('#d0702a', { shift: 8 }) },
    patch2: { ramp: ramp('#c8a030', { shift: 8 }) },
    hat: { ramp: ramp('#3a2a1e', { shift: 8 }) },
    band: { ramp: ramp('#3a6a2a', { shift: 8 }) },
    pants: { ramp: ramp('#4a3a2a', { shift: 8 }) },
  },
  plague: {
    coat: { ramp: ramp('#4a3a6a', { shift: 10, spread: 1.4, cool: 260 }) },
    patch: { ramp: ramp('#4a2a5a', { shift: 8 }) },
    patch2: { ramp: ramp('#3a3050', { shift: 8 }) },
    hat: { ramp: ramp('#2e2840', { shift: 9, spread: 1.6 }) },
    band: { ramp: tones('#5a1a8a', '#8a3ac8', '#b060f0', '#d8a0ff', '#f0e0ff', '#ffffff'), emis: 0.7 },
    pants: { ramp: ramp('#3a3048', { shift: 8 }) },
    burlap: { ramp: ramp('#3a3048', { shift: 8 }) },
    straw: { ramp: ramp('#4a4060', { shift: 8, spread: 1.4 }) },
    wood: { ramp: ramp('#3a2a3a', { shift: 8, spread: 1.3 }), form: 'cyl' },
    iron: { ramp: ramp('#6a6080', { shift: 6, spread: 1.3 }), form: 'metal' },
    ember: { ramp: tones('#6a1aa0', '#9a3ad8', '#c070ff', '#e0b0ff', '#f6e8ff', '#ffffff'), form: 'glow', emis: 1 },
    beak: { ramp: ramp('#c8b890', { shift: 8 }), form: 'flat' },
  },
};

const D: Dims = { shin: 10.5, thigh: 10.5, upper: 9, fore: 9, ank: 2, hipW: 3, shW: 6.8, chest: 11, head: 16.8, hs: 1.08 };

const base: Pose = {
  pel: [0, 22, 0], yaw: 0, lean: 6, roll: 4, hYaw: 0, hTilt: 0, hRoll: -12,
  fR: [-4, 0, 0], fL: [4, 0, 1], tR: 0, tL: 0,
  hR: [-9, 20, 4], hL: [8, 21, 3],
  st: [0.1, 1, 0.15], lamp: 0.5, sq: 1, crow: 0, float: 0, hat: 0,
};

/** straw tufts bursting from a point along a direction */
function tuft(c: Ctx, z: number, o: V3, dir: V3, k = 1) {
  const L = c.L('straw', M.straw, z, { form: 'flat', sep: true });
  const sd = vn(vcross(dir, [0, 0, 1]).every((x) => Math.abs(x) < 1e-4) ? [1, 0, 0] : vcross(dir, [0, 0, 1]));
  for (let i = -2; i <= 2; i++) {
    const tip = va(o, va(vm(dir, (3 + (i & 1) * 1.6) * k), vm(sd, i * 1.1 * k)));
    c.P.line(L, c.pr(o), c.pr(tip), i & 1 ? 4 : 3);
  }
  return L;
}

function draw(c: Ctx) {
  const p = c.pose;
  const { S, restore } = squash(c, n(p, 'sq', 1));
  const B = body(p, D);
  const { Fp, Fc, Fh } = B;
  const P = c.P;
  const front = facing(c, Fc.z);
  const tz = zOf(c, Fc.o);

  // ---------------------------------------------------------------- coat tails (behind, ragged)
  const tails = ['tailL', 'tailC', 'tailR'].map((nm) => c.strand(nm));
  if (tails.every((t) => t.length)) {
    const back = facing(c, vm(Fc.z, -1)) > -0.3;
    const T = c.L('coatTail', back ? M.coat : M.coat, back ? tz + 0.2 : tz - 3, { form: 'round' });
    const top = [at(Fp, -5.4, 3, -2), at(Fp, 0, 3, -4.6), at(Fp, 5.4, 3, -2)];
    const out = [c.pr(top[0]), c.pr(top[1]), c.pr(top[2]), ...tails[2].slice(1).map((q) => c.pr(q))];
    // ragged hem: zig-zag between the three strand ends
    const ends = [tails[2], tails[1], tails[0]].map((t) => t[t.length - 1]);
    for (let i = 0; i < ends.length - 1; i++) { out.push(c.pr(ends[i])); out.push(c.pr(va(vlerp(ends[i], ends[i + 1], 0.5), [0, 3, 0]))); }
    out.push(c.pr(ends[2]));
    out.push(...tails[0].slice(1, -1).reverse().map((q) => c.pr(q)));
    P.poly(T, out);
    if (back) {
      const PT = c.L('tailPatch', M.patch, T.z + 0.01, { form: 'flat', clip: T, sep: true });
      const q = c.pr(vlerp(tails[1][1], tails[2][1], 0.5));
      P.poly(PT, [add2(q, { x: -2, y: -2 }), add2(q, { x: 3, y: -2 }), add2(q, { x: 3, y: 3 }), add2(q, { x: -2, y: 3 })]);
      P.lines(PT, [add2(q, { x: -2, y: -2 }), add2(q, { x: 3, y: -2 })], 1);
    }
  }

  // ---------------------------------------------------------------- legs: thin, patched trousers, straw at the ankles
  const look = { thigh: M.pants, shin: M.pants, boot: M.patch, w: [5, 4.4, 3.4, 3.6, 3], bootLen: 4.5, bootW: 2.2, bootTop: 1.5, shinForm: 'round' as const };
  const lR = leg(c, B, p, 'R', look);
  const lL = leg(c, B, p, 'L', look);
  for (const l of [lR, lL]) tuft(c, l.lz + 0.3, va(l.ank, [0, 2.2, 0]), [0, -0.5, 0.2], 0.9);

  // ---------------------------------------------------------------- torso: patchwork coat
  const CT = c.L('coat', M.coat, tz, { form: 'round' });
  volume(c, CT, [ring(Fp, 3, 5.4, 4.2), ring(Fc, -3, 5, 4), ring(Fc, 3, 5.8, 4.2), ring(Fc, 7.5, 6.4, 4)]);
  if (front > -0.2) {
    // patches and buttons
    const pq = c.pr(at(Fc, -2.4, 1, 4.6));
    const PA = c.L('patchA', M.patch2, tz + 0.05, { form: 'flat', clip: CT, sep: true });
    P.poly(PA, [add2(pq, { x: -2, y: -2 }), add2(pq, { x: 2, y: -3 }), add2(pq, { x: 3, y: 2 }), add2(pq, { x: -2, y: 2 })]);
    P.dot(PA, pq.x - 1, pq.y - 1, 1); P.dot(PA, pq.x + 1, pq.y + 1, 1);
    for (const y of [5, 1.5, -2]) { const q = c.pr(at(Fc, 1.6, y, 4.6)); P.dot(CT, q.x, q.y, 5, true); }
    const ST = c.L('stitchC', M.stitch, tz + 0.06, { form: 'flat', noLine: true, clip: CT });
    P.line(ST, c.pr(at(Fc, 0.4, 8, 4)), c.pr(at(Fc, 0.6, -4, 5)), 3);
  }
  const RP = c.L('rope', M.straw, tz + 0.3, { form: 'cyl', sep: true });
  band(c, RP, Fc, -3.6, 5.3, 4.2, 1.8);

  // ---------------------------------------------------------------- crow on the right shoulder
  const crowDraw = (sx = 1) => {
    const cs = n(p, 'crow');
    if (cs > 1.5) return; // flown off (the effect draws the swarm)
    const o = at(Fc, -6.4 * sx, 10.5, -0.5);
    const cz = zOf(c, o) + (SKIN === 'plague' ? 1.6 : 0.6);
    const CR = c.L('crow', M.crow, cz, { form: 'round' });
    const fwd = vn(va(Fc.z, vm(Fc.x, -0.2)));
    const head = va(o, va(vm(fwd, 2.6), [0, 3.6 + cs * 0.8, 0]));
    P.ellipse(CR, c.pr(va(o, [0, 1.6, 0])), 3.2, 2.6);
    P.ellipse(CR, c.pr(head), 2.3, 2.1);
    P.stroke(CR, [c.pr(va(o, vm(fwd, -1))), c.pr(va(o, va(vm(fwd, -5), [0, -1.5, 0])))], [3, 1.4]);
    const BK = c.L('beak', M.beak, cz + 0.05, { form: 'flat' });
    const bq = c.pr(va(head, vm(fwd, 2)));
    const hq = c.pr(head);
    P.line(BK, hq, add2(bq, { x: 0, y: cs > 0.5 ? -0.5 : 0 }), 3);
    const EY = c.L('crowEye', M.ember, cz + 0.06, { form: 'flat', noLine: true, noInk: true });
    if (facing(c, fwd) > -0.5) P.dot(EY, (hq.x + bq.x) / 2 + (c.s > 0 ? 0 : -0.5), hq.y - 0.8, 4);
  };

  // ---------------------------------------------------------------- arms: sleeves with straw cuffs
  const aLook = { upper: M.coat, fore: M.coat, hand: M.burlap, w: [4.6, 4, 3.4, 4, 3.6], handR: 1.9 };
  const aR = arm(c, B, 'R', aLook);
  const aL = arm(c, B, 'L', aLook);
  tuft(c, aR.az + 0.2, vlerp(B.hR, B.elR, 0.25), vn(vs(B.hR, B.elR)), 0.9);
  tuft(c, aL.az + 0.2, vlerp(B.hL, B.elL, 0.25), vn(vs(B.hL, B.elL)), 0.9);
  // elbow patch on the near arm
  {
    const near = aR.az > aL.az ? 'R' : 'L';
    const el = near === 'R' ? B.elR : B.elL;
    const PZ = c.L('elbowPatch', M.patch, Math.max(aR.az, aL.az) + 0.25, { form: 'flat', sep: true });
    const q = c.pr(el);
    P.poly(PZ, [add2(q, { x: -1.5, y: -1.5 }), add2(q, { x: 1.5, y: -1.5 }), add2(q, { x: 1.5, y: 1.5 }), add2(q, { x: -1.5, y: 1.5 })]);
  }

  // ---------------------------------------------------------------- lantern staff (left hand)
  const staff = (() => {
    const Dd = vn(v3(p, 'st'));
    const h = B.hL;
    const top = va(h, vm(Dd, 17));
    const bot = va(h, vm(Dd, -14));
    const crook = va(top, va(vm(Dd, 2.5), vm(vn(vcross(Dd, [0, 0, 1]).every((x) => Math.abs(x) < 1e-4) ? [1, 0, 0] : vcross(Dd, [0, 0, 1])), 4)));
    const sz = Math.max(aL.az + 0.35, zOf(c, h) + 0.4);
    const SF = c.L('staff', M.wood, sz, { form: 'cyl' });
    P.stroke(SF, [c.pr(bot), c.pr(vlerp(bot, top, 0.45)), c.pr(va(top, [0.6, 0, 0])), c.pr(crook)], [2.6, 2.4, 2.2, 1.8], { smooth: true });
    // knots
    for (const k of [0.3, 0.7]) { const q = c.pr(vlerp(bot, top, k)); P.dot(SF, q.x + 1, q.y, 1, true); }
    // lantern hanging from the crook
    const lo = va(crook, [0, -4.5, 0]);
    const LT = c.L('lantern', M.iron, sz + 0.05, { form: 'metal' });
    P.line(LT, c.pr(crook), c.pr(va(lo, [0, 2.6, 0])), 2);
    const lq = c.pr(lo);
    const lamp = n(p, 'lamp');
    if (SKIN === 'pumpkin') {
      // a little jack-o'-lantern hangs from the crook
      const PK = c.L('gourd', MX.pumpkin, sz + 0.05, { form: 'round' });
      P.ellipse(PK, add2(lq, { x: 0, y: 0.5 }), 4.2, 3.4);
      P.line(PK, add2(lq, { x: -1.5, y: -2.5 }), add2(lq, { x: -1.5, y: 3 }), 2, true);
      P.line(PK, add2(lq, { x: 1.5, y: -2.5 }), add2(lq, { x: 1.5, y: 3 }), 2, true);
      const GF = c.L('gourdFace', M.ember, sz + 0.06, { form: 'glow', clip: PK, noInk: true, noLine: true });
      const t = lamp > 0.6 ? 0 : -1;
      P.dot(GF, lq.x - 1.5, lq.y - 0.5, 4 + t); P.dot(GF, lq.x + 1.5, lq.y - 0.5, 4 + t);
      P.line(GF, add2(lq, { x: -2, y: 1.6 }), add2(lq, { x: 2, y: 1.6 }), 4 + t);
      const STM = c.L('gourdStem', MX.stem, sz + 0.07, { form: 'cyl' });
      P.line(STM, add2(lq, { x: 0, y: -3 }), add2(lq, { x: 0.5, y: -4.5 }), 3);
    } else if (SKIN === 'plague') {
      // a crow skull lashed to the crook, and an iron cage of violet fire below it
      const SKL = c.L('skull', MX.bone, sz + 0.08, { form: 'round', sep: true });
      const sk = c.pr(va(crook, [0, 1.6, 0]));
      P.ellipse(SKL, sk, 2.6, 2.2);
      P.stroke(SKL, [add2(sk, { x: 1.6, y: 0.4 }), add2(sk, { x: 6, y: 2.2 })], [2, 0.6]);
      P.dot(SKL, sk.x - 0.5, sk.y - 0.3, 0); P.dot(SKL, sk.x + 0.5, sk.y - 0.3, 0);
      P.poly(LT, [add2(lq, { x: -2.5, y: -3.5 }), add2(lq, { x: 2.5, y: -3.5 }), add2(lq, { x: 3, y: 3 }), add2(lq, { x: 0, y: 4.5 }), add2(lq, { x: -3, y: 3 })]);
    } else P.poly(LT, [add2(lq, { x: -2.5, y: -3 }), add2(lq, { x: 2.5, y: -3 }), add2(lq, { x: 3, y: 2.5 }), add2(lq, { x: -3, y: 2.5 })]);
    if (SKIN !== 'pumpkin') {
    const GL = c.L('flame', M.ember, sz + 0.06, { form: 'glow', clip: LT, noInk: true, noLine: true });
    P.poly(GL, [add2(lq, { x: -1.5, y: -2 }), add2(lq, { x: 1.5, y: -2 }), add2(lq, { x: 2, y: 1.5 }), add2(lq, { x: -2, y: 1.5 })]);
    if (lamp < 0.6) P.toneIn(GL, [add2(lq, { x: -3, y: -3 }), add2(lq, { x: 3, y: -3 }), add2(lq, { x: 3, y: -0.5 }), add2(lq, { x: -3, y: -0.5 })], 2);
    P.line(LT, add2(lq, { x: 0, y: -2 }), add2(lq, { x: 0, y: 2 }), 1, true);
    if (SKIN === 'plague') P.line(LT, add2(lq, { x: -2, y: 0.5 }), add2(lq, { x: 2, y: 0.5 }), 1, true);
    }
    if (lamp > 0.9) {
      const HL = c.L('halo', M.ember, sz + 0.07, { form: 'glow', noInk: true, noLine: true, noCast: true });
      for (const [dx, dy] of [[-5, 0], [5, 0], [0, -6], [0, 5], [-4, -4], [4, -4], [-4, 4], [4, 4]] as [number, number][]) P.dot(HL, lq.x + dx, lq.y + dy, (c.f + dx) % 2 ? 3 : 4);
    }
    return { tip: lo, sz };
  })();

  // ---------------------------------------------------------------- skin heads
  function pumpkinHead(hz: number, hf: number) {
    // a fat ribbed pumpkin, carved and lit from inside
    const PK = c.L('pumpkin', MX.pumpkin, hz, { form: 'round' });
    const rings = [ring(Fh, 5.6, 5.4, 5.2, 18), ring(Fh, 2, 8.6, 8, 18), ring(Fh, -2.6, 8.8, 8.2, 18), ring(Fh, -6.4, 5.8, 5.6, 18)];
    volume(c, PK, rings);
    // ribs: meridians on the visible side
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      const mer = [5.6, 2, -2.6, -6.4].map((y, i) => at(Fh, Math.cos(a) * [5.4, 8.6, 8.8, 5.8][i], y, Math.sin(a) * [5.2, 8, 8.2, 5.6][i]));
      if (facing(c, vs(mer[1], Fh.o)) < 0.05) continue;
      P.lines(PK, mer.map((q) => c.pr(q)), 2, true);
    }
    // stem + leaf + a curling vine
    const st = at(Fh, 0, 5.6, 0), stTop = at(Fh, 1.2, 9.4, -0.6);
    const STM = c.L('stem', MX.stem, hz + 0.3, { form: 'cyl' });
    P.stroke(STM, [c.pr(st), c.pr(vlerp(st, stTop, 0.5)), c.pr(stTop), c.pr(va(stTop, [1.8, 0.4, 0]))], [3.4, 2.8, 2.2, 1.6]);
    const LF = c.L('leaf', MX.vine, hz + (hf > 0 ? 0.32 : -0.3), { form: 'flat' });
    const lr = at(Fh, -1, 6.2, 0.5), ltip = at(Fh, -7, 8.6, 1.5);
    P.blob(LF, [c.pr(lr), c.pr(va(vlerp(lr, ltip, 0.5), [0, 2.2, 0])), c.pr(ltip), c.pr(va(vlerp(lr, ltip, 0.5), [0, -1.4, 0]))]);
    P.line(LF, c.pr(lr), c.pr(ltip), 2, true);
    const vine = [at(Fh, 1, 6, -0.5), at(Fh, 4, 8, -2), at(Fh, 6.5, 7, -1), at(Fh, 6.4, 5, 0.5), at(Fh, 4.8, 5.4, 1.2)];
    P.lines(c.L('vine', MX.vine, hz + 0.31, { form: 'flat' }), vine.map((q) => c.pr(q)), 3);
    if (hf > -0.1) {
      // carved face: triangle eyes, a jagged grin, all glowing
      const GF = c.L('carve', M.ember, hz + 0.1, { form: 'glow', noInk: true, noLine: true, clip: PK });
      const tri = (x: number) => [at(Fh, x - 2, 1.8, 8.4), at(Fh, x + 2, 1.8, 8.4), at(Fh, x, -1.2, 8.8)];
      for (const x of [-3.2, 3.2]) { const t = tri(x); if (facing(c, vs(t[2], Fh.o)) > 0.15) P.poly(GF, t.map((q) => c.pr(q))); }
      const mouth: V3[] = [at(Fh, -5.4, -2.6, 7), at(Fh, -3, -3.4, 8.2), at(Fh, -2, -2.6, 8.6), at(Fh, 0, -3.6, 8.8), at(Fh, 2, -2.6, 8.6), at(Fh, 3, -3.4, 8.2), at(Fh, 5.4, -2.6, 7), at(Fh, 3.6, -5.6, 7.8), at(Fh, 1.4, -5, 8.4), at(Fh, 0, -6, 8.4), at(Fh, -1.4, -5, 8.4), at(Fh, -3.6, -5.6, 7.8)];
      const vis = mouth.filter((q) => facing(c, vs(q, Fh.o)) > 0.1);
      if (vis.length > 2) P.poly(GF, vis.map((q) => c.pr(q)));
    }
  }
  function plagueHead(hz: number, hf: number) {
    // hood
    const HO = c.L('hood', MX.hood, hz - 0.2, { form: 'round' });
    volume(c, HO, [ring(Fh, 6, 5.4, 5.6, 14, -0.8), ring(Fh, 0, 7.4, 7.2, 14, -0.8), ring(Fh, -6, 8.2, 7.6, 14, -1)]);
    // bone mask with a long curved beak and glowing round lenses
    const MK = c.L('mask', MX.bone, hz + 0.1, { form: 'round', sep: true });
    const fwd = vn(Fh.z);
    if (hf > -0.4) {
      const face = [at(Fh, -5, 3.4, 4.8), at(Fh, 5, 3.4, 4.8), at(Fh, 5.6, -2, 4.6), at(Fh, 0, -3.4, 6.4), at(Fh, -5.6, -2, 4.6)];
      const vis = face.filter((q) => facing(c, vs(q, Fh.o)) > -0.25);
      if (vis.length > 2) P.poly(MK, hull(vis.map((q) => c.pr(q))));
    }
    const b0 = at(Fh, 0, -0.5, 6), b1 = va(b0, va(vm(fwd, 6), [0, -2.6, 0])), b2 = va(b0, va(vm(fwd, 11), [0, -6.4, 0]));
    const BK = c.L('beakM', MX.bone, zOf(c, b1) + 0.3, { form: 'round', sep: true });
    P.stroke(BK, [c.pr(b0), c.pr(b1), c.pr(b2)], [6, 3.8, 1.2]);
    P.line(BK, c.pr(va(b0, [0, -1, 0])), c.pr(b2), 2, true);
    // stitched seam and nostrils on the beak
    const nq = c.pr(vlerp(b0, b1, 0.55));
    P.dot(BK, nq.x, nq.y - 1, 1);
    if (hf > -0.1) {
      const LN = c.L('lens', MX.lens, hz + 0.15, { form: 'glow', noLine: true });
      for (const sx of [-2.8, 2.8]) {
        const e3 = at(Fh, sx, 1, 6.2);
        if (facing(c, vs(e3, Fh.o)) < 0.1) continue;
        const q = c.pr(e3);
        const RM = c.L('lensRim', M.iron, hz + 0.14, { form: 'metal' });
        P.ellipse(RM, q, 2.4, 2.4);
        P.ellipse(LN, q, 1.5, 1.5);
        P.dot(LN, q.x - 0.5, q.y - 0.5, 5);
      }
    }
    // tall hat: flat wide brim and a tall crown with a violet band
    const HT = c.L('hatBrim', M.hat, hz + 0.4, { form: 'round' });
    const brim = Array.from({ length: 24 }, (_, i) => { const a = (i / 24) * Math.PI * 2; return at(Fh, Math.cos(a) * 11.4, 5 + Math.sin(a * 2) * 0.3, Math.sin(a) * 11.4); });
    P.poly(HT, hull(brim.map((q) => c.pr(q))));
    const HC = c.L('hatCrown', M.hat, hz + 0.45, { form: 'cyl', sep: true });
    volume(c, HC, [ring(Fh, 5.2, 5.2, 5.2, 14), ring(Fh, 13.5, 4.8, 4.8, 14)]);
    const BN = c.L('hatBand', M.band, hz + 0.46, { form: 'cyl', noLine: true, clip: HC });
    band(c, BN, Fh, 6.6, 5.1, 5.1, 2.2);
    // a crow feather plume
    const fo = at(Fh, -3.6, 7.4, 3);
    const FT = c.L('hatPlume', MX.feather, hz + 0.47, { form: 'round', sep: true });
    P.stroke(FT, [c.pr(fo), c.pr(va(fo, [-3, 5, -2])), c.pr(va(fo, [-4.4, 9, -4]))], [2.6, 2.4, 0.8]);
  }
  /** plague: a ragged mantle of crow feathers over the shoulders */
  function featherMantle() {
    const L = c.L('mantleF', MX.feather, tz + 0.8, { form: 'round' });
    for (let i = 0; i < 15; i++) {
      const a = Math.PI * 2 * (i / 15);
      const o = at(Fc, Math.cos(a) * 6.4, 9.4, Math.sin(a) * 4.6);
      const out = vn(va(vs(o, at(Fc, 0, 12, 0)), [0, -0.6, 0]));
      const tip = va(o, vm(out, 6.5 + (i % 3) * 1.6));
      const vis = zOf(c, o) > zOf(c, Fc.o) - 3;
      P.stroke(vis ? L : c.L('mantleFb', MX.feather, tz - 0.5, { form: 'round' }), [c.pr(o), c.pr(vlerp(o, tip, 0.5)), c.pr(tip)], [4.2, 3.8, 1]);
    }
    for (let i = 0; i < 15; i += 2) {
      const a = Math.PI * 2 * (i / 15);
      const o = at(Fc, Math.cos(a) * 6.4, 9.4, Math.sin(a) * 4.6);
      if (zOf(c, o) > zOf(c, Fc.o)) { const q = c.pr(o); P.dot(L, q.x, q.y + 2, 4, true); }
    }
  }

  // ---------------------------------------------------------------- head: burlap sack, stitched mouth, ember eyes, hat
  const hz = zOf(c, Fh.o) + 1;
  const hf = facing(c, Fh.z);
  if (SKIN === 'plague') featherMantle();
  // straw collar
  if (SKIN !== 'plague') for (let i = -2; i <= 2; i++) {
    const a = (i / 2) * 1.2;
    const o = at(Fc, Math.sin(a) * 4, 10.6, Math.cos(a) * 3 * (front > -0.2 ? 1 : -1));
    tuft(c, tz + 0.9, o, vn(va(vs(o, at(Fc, 0, 10, 0)), [0, 0.6, 0])), 0.8);
  }
  if (SKIN === 'pumpkin') pumpkinHead(hz, hf);
  else if (SKIN === 'plague') plagueHead(hz, hf);
  else {
  const HD = c.L('sack', M.burlap, hz, { form: 'round', pattern: (x, y) => (((Math.floor(x) * 3 + Math.floor(y) * 5) % 7) === 0 ? -1 : 0), frame: { o: c.pr(Fh.o), u: { x: 1, y: 0 }, v: { x: 0, y: 1 } } });
  volume(c, HD, [ring(Fh, 5, 5.6, 5.4), ring(Fh, 0, 7, 6.8), ring(Fh, -5, 6.2, 6), ring(Fh, -7.4, 4, 3.6)]);
  // neck tie (the sack cinched at the neck)
  const NT = c.L('neckTie', M.band, hz + 0.05, { form: 'cyl', sep: true });
  band(c, NT, Fh, -6.6, 4.6, 4.2, 2);
  if (hf > -0.1) {
    // ember eyes (stitched X on one eye when blinking? keep both glowing), stitched grin
    const EY = c.L('eyes', M.ember, hz + 0.1, { form: 'glow', noInk: true, noLine: true });
    for (const sx of [-2.8, 2.8]) {
      const e3 = at(Fh, sx, 0.4, 6.4);
      if (facing(c, vs(e3, Fh.o)) < 0.15) continue;
      const q = c.pr(e3);
      P.dot(EY, q.x, q.y, 5); P.dot(EY, q.x + 1, q.y, 4); P.dot(EY, q.x, q.y + 1, 3); P.dot(EY, q.x + 1, q.y + 1, 2);
    }
    const ST = c.L('grin', M.stitch, hz + 0.1, { form: 'flat', noLine: true, clip: HD });
    const g = [-3.6, -2, 0, 2, 3.6].map((x, i) => at(Fh, x, -3.4 - (i === 0 || i === 4 ? -0.8 : 0) - (i === 2 ? 0.6 : 0), 6.2));
    const gp = g.filter((q) => facing(c, vs(q, Fh.o)) > 0.1).map((q) => c.pr(q));
    P.lines(ST, gp, 1);
    for (const q of gp) { P.dot(ST, q.x, q.y - 1, 1); P.dot(ST, q.x, q.y + 1, 1); }
  }
  // hat: wide floppy brim + crooked cone, band
  const hat = n(p, 'hat');
  const HT = c.L('hatBrim', M.hat, hz + 0.4, { form: 'round' });
  const brimR = 11.5;
  const brim: V3[] = [];
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * Math.PI * 2;
    const droop = (Math.sin(a * 3 + 1) * 0.8 + Math.cos(a) * 0.6) * (1 + hat * 0.6) - 0.6;
    brim.push(at(Fh, Math.cos(a) * brimR / D.hs, 4.5 + droop, Math.sin(a) * brimR / D.hs));
  }
  P.poly(HT, hull(brim.map((q) => c.pr(q))));
  // ragged brim edge
  for (let i = 0; i < 20; i += 3) { const q = c.pr(brim[i]); P.dot(HT, q.x, q.y + 1, 0); }
  const HC = c.L('hatCone', M.hat, hz + 0.45, { form: 'round', sep: true });
  const tipD = vn(va(vm(vn(Fh.y), 1), va(vm(vn(Fh.z), -0.6 - hat * 0.15), vm(vn(Fh.x), 0.35))));
  const coneTop = va(at(Fh, 0, 9, -1), vm(tipD, 8));
  const cb = ring(Fh, 4.8, 4.8, 4.8, 12);
  P.poly(HC, hull([...cb, at(Fh, 0, 9.5, -1.4), vlerp(at(Fh, 0, 9, -1), coneTop, 0.6), coneTop].map((q) => c.pr(q))));
  const BN = c.L('hatBand', M.band, hz + 0.46, { form: 'cyl', noLine: true, clip: HC });
  band(c, BN, Fh, 5.6, 4.9, 4.9, 2);
  // a crow feather in the band
  {
    const fo = at(Fh, 4, 6.2, 2.5);
    if (facing(c, vs(fo, Fh.o)) > -0.2) { const FT = c.L('feather', M.crow, hz + 0.47, { form: 'round', sep: true }); P.stroke(FT, [c.pr(fo), c.pr(va(fo, [3, 5, -1]))], [2.4, 0.8]); }
  }
  }
  crowDraw();
  if (SKIN === 'plague') {
    crowDraw(-1);
    // violet will-o'-wisps drifting round the coat hem
    for (let i = 0; i < 4; i++) {
      const a = c.t * Math.PI * 2 + (i * Math.PI) / 2;
      const q = at(Fp, Math.cos(a) * 9, -6 + Math.sin(a * 2 + i) * 2.5, Math.sin(a) * 7);
      const fz = zOf(c, q);
      const WL = c.L('wisp' + i, M.ember, fz, { form: 'glow', noInk: true, noLine: true, noCast: true, emis: 1 });
      const sp = c.pr(q);
      P.stroke(WL, [add2(sp, { x: 0, y: 2 }), add2(sp, { x: 0.5, y: -0.5 }), add2(sp, { x: -0.5, y: -3.5 })], [3.8, 3, 1]);
      P.dot(WL, sp.x, sp.y + 1, 5); P.dot(WL, sp.x + 1, sp.y + 1, 4);
    }
  }
  restore();
  void hull; void staff; void lerp2;
  return { head: S(Fh.o), chest: S(Fc.o), tip: S(staff.tip), handR: S(B.hR), handL: S(B.hL), lantern: S(staff.tip) };
}

// ------------------------------------------------------------------ rig sketch (shared humanoid rig motion, drawn over)
const SK: SketchOpts = { rig: SRC.BODY, fit: (q) => body({ ...base, ...q }, D), arm: D.upper + D.fore, leg: D.thigh + D.shin + D.ank, K: 36.7, map: { wpn: 'st' }, mirror: true };
const RG = SRC.ANIMS;
const cr = (_t: number, p: Pose): Pose => ({ lamp: 0.5 + ((p.glow as number) ?? 0) * 0.8 });
const rs = (an: string, extra?: (t: number, p: Pose) => Pose) => {
  const R = RG[an];
  return { frames: R.frames, loop: R.loop, dur: R.dur, sample: sketch(base, R.pose, SK, extra) };
};
const A: Record<string, AnimSpec> = {
  idle: rs('idle', cr),
  run: rs('run', cr),
  attack: rs('attack', cr),
  cast: rs('cast', cr),
  special: rs('special', (t, p) => ({ ...cr(t, p), crow: t > 0.6 ? 2 : (p.crow as number) })),
  hit: rs('hit', cr),
  death: rs('death', cr),
  victory: rs('victory', cr),
};
const H: Hero2 = {
  id: 'rook', W: 104, H: 112, ax: 52, ay: 96, stride: 1 / (2 * SRC.STRIDE * SK.K), bust: 56, scale: 1.15,
  anims: A,

  strands: {
    tailL: { root: (p) => at(body(p, D).Fp, 4.6, 2, -3), rest: (p) => va(vm(vn(body(p, D).Fp.z), -0.35), [0.15, -1, 0]), segs: 3, len: 14, stiff: 0.15, damp: 0.82 },
    tailC: { root: (p) => at(body(p, D).Fp, 0, 2, -4.6), rest: (p) => va(vm(vn(body(p, D).Fp.z), -0.4), [0, -1, 0]), segs: 3, len: 16, stiff: 0.13, damp: 0.82 },
    tailR: { root: (p) => at(body(p, D).Fp, -4.6, 2, -3), rest: (p) => va(vm(vn(body(p, D).Fp.z), -0.35), [-0.15, -1, 0]), segs: 3, len: 14, stiff: 0.15, damp: 0.82 },
  },
  draw,
  skins: ['pumpkin', 'plague'],
  skin: (id) => {
    SKIN = id;
    swapMats(M, SWAPS[id], INK);
    if (id === 'plague') for (const s of ['tailL', 'tailC', 'tailR']) H.strands![s].len *= 1.6;
  },
};
void tones;
export default H;
