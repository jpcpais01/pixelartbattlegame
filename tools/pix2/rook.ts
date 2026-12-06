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
  const crowDraw = () => {
    const cs = n(p, 'crow');
    if (cs > 1.5) return; // flown off (the effect draws the swarm)
    const o = at(Fc, -6.4, 10.5, -0.5);
    const cz = zOf(c, o) + 0.6;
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
    P.poly(LT, [add2(lq, { x: -2.5, y: -3 }), add2(lq, { x: 2.5, y: -3 }), add2(lq, { x: 3, y: 2.5 }), add2(lq, { x: -3, y: 2.5 })]);
    const lamp = n(p, 'lamp');
    const GL = c.L('flame', M.ember, sz + 0.06, { form: 'glow', clip: LT, noInk: true, noLine: true });
    P.poly(GL, [add2(lq, { x: -1.5, y: -2 }), add2(lq, { x: 1.5, y: -2 }), add2(lq, { x: 2, y: 1.5 }), add2(lq, { x: -2, y: 1.5 })]);
    if (lamp < 0.6) P.toneIn(GL, [add2(lq, { x: -3, y: -3 }), add2(lq, { x: 3, y: -3 }), add2(lq, { x: 3, y: -0.5 }), add2(lq, { x: -3, y: -0.5 })], 2);
    P.line(LT, add2(lq, { x: 0, y: -2 }), add2(lq, { x: 0, y: 2 }), 1, true);
    if (lamp > 0.9) {
      const HL = c.L('halo', M.ember, sz + 0.07, { form: 'glow', noInk: true, noLine: true, noCast: true });
      for (const [dx, dy] of [[-5, 0], [5, 0], [0, -6], [0, 5], [-4, -4], [4, -4], [-4, 4], [4, 4]] as [number, number][]) P.dot(HL, lq.x + dx, lq.y + dy, (c.f + dx) % 2 ? 3 : 4);
    }
    return { tip: lo, sz };
  })();

  // ---------------------------------------------------------------- head: burlap sack, stitched mouth, ember eyes, hat
  const hz = zOf(c, Fh.o) + 1;
  const hf = facing(c, Fh.z);
  // straw collar
  for (let i = -2; i <= 2; i++) {
    const a = (i / 2) * 1.2;
    const o = at(Fc, Math.sin(a) * 4, 10.6, Math.cos(a) * 3 * (front > -0.2 ? 1 : -1));
    tuft(c, tz + 0.9, o, vn(va(vs(o, at(Fc, 0, 10, 0)), [0, 0.6, 0])), 0.8);
  }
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
  crowDraw();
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
};
void tones;
export default H;
