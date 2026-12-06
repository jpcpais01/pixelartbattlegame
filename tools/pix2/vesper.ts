/**
 * Vesper, the Duskmoth — Blademaster / Hunter, cost 4.
 * A lithe moth huntress: four dusk-violet wings with amber eyespots, a white
 * fur ruff, feathery antennae, short plum hair, pale moon eyes, a dark plum
 * bodysuit with gold greaves, and a crescent moon glaive she throws and
 * catches.
 */
import { sketch, type SketchOpts } from './sketch';
import * as SRC from '../pix/nyra';
import type { AnimSpec } from './hero';
import type { Hero2, Ctx } from './hero';
import { type Mat, add2 } from './paint';
import { ramp, tones } from './color';
import { type Pose, type V3, va, vs, vm, vn, vlerp, vcross } from './pose';
import { at, ring, volume, facing } from './kit';
import { body, squash, zOf, leg, arm, face, band, smearArc, n, v3, type Dims } from './human';
import { swapMats, mats } from './skin';

const M = {
  skin: { ramp: ramp('#e8c8d8', { shift: 8, cool: 280, spread: 0.8 }) } as Mat,
  hair: { ramp: ramp('#5a2a5e', { shift: 9, cool: 280, spread: 1.2 }) } as Mat,
  suit: { ramp: ramp('#3a2650', { shift: 9, cool: 270, spread: 1.2 }) } as Mat,
  wing: { ramp: ramp('#6a4a9a', { shift: 10, cool: 260, spread: 1.3 }) } as Mat,
  wing2: { ramp: ramp('#8a5aa8', { shift: 10, cool: 290, spread: 1.2 }) } as Mat,
  spot: { ramp: ramp('#f0a83a', { shift: 10, cool: 20 }), form: 'flat' } as Mat,
  pupil: { ramp: ramp('#2a1838', { shift: 4 }), form: 'flat' } as Mat,
  vein: { ramp: ramp('#2e1e48', { shift: 4 }), form: 'flat' } as Mat,
  fur: { ramp: tones('#7a6a8a', '#b0a4c0', '#ddd6e8', '#f4f0fa', '#ffffff', '#ffffff') } as Mat,
  gold: { ramp: ramp('#e8b84a', { shift: 10, cool: 10 }), form: 'metal' } as Mat,
  moon: { ramp: tones('#3a4a7a', '#6a80b8', '#a8bce8', '#d8e4ff', '#f4f8ff', '#ffffff'), form: 'metal' } as Mat,
  eye: { ramp: tones('#1a1030', '#1a1030', '#2a2048', '#8a6aff', '#ffffff', '#ffffff'), form: 'flat' } as Mat,
  antM: { ramp: ramp('#c8a46a', { shift: 10, cool: 30 }) } as Mat,
  dust: { ramp: tones('#c088ff', '#d8a8ff', '#ecd0ff', '#fff0c8', '#ffffff', '#ffffff'), form: 'glow', emis: 1 } as Mat,
  smear: { ramp: tones('#6a80b8', '#8ea4e0', '#c4d4ff', '#e4ecff', '#f6f8ff', '#ffffff'), form: 'flat', ink: [60, 70, 130] } as Mat,
};
const INK: [number, number, number] = [24, 16, 36];
for (const m of Object.values(M)) if (!m.ink) m.ink = [0, 1, 2].map((i) => Math.round(m.ramp[0][i] * 0.5 + INK[i] * 0.5)) as [number, number, number];

// ------------------------------------------------------------------ skins
// luna: Luna Moth (epic) - pale jade wings with long swallowtail streamers, moonlit silver glaive
// queen: Death's-Head Queen (legendary) - vast jagged black-and-gold wings marked with skulls, a gold crown, a crimson glaive, ember dust
let SKIN = '';
const MX = mats({
  bone: { ramp: ramp('#f0e6cc', { shift: 7, cool: 30 }), form: 'flat' } as Mat,
  crown: { ramp: ramp('#f0c048', { shift: 10, cool: 10 }), form: 'metal' } as Mat,
  gem: { ramp: tones('#6a0a14', '#a01a24', '#e0303a', '#ff7a7a', '#ffd0d0', '#ffffff'), form: 'flat', emis: 0.6 } as Mat,
}, INK);
const SWAPS: Record<string, Record<string, Mat>> = {
  luna: {
    wing: { ramp: ramp('#9ad8b0', { shift: 9, cool: 170, spread: 1.1 }) },
    wing2: { ramp: ramp('#b4e8c4', { shift: 9, cool: 160 }) },
    spot: { ramp: ramp('#c8a0e8', { shift: 9, cool: 280 }), form: 'flat' },
    pupil: { ramp: ramp('#4a3a6a', { shift: 4 }), form: 'flat' },
    vein: { ramp: ramp('#5a8a6a', { shift: 4 }), form: 'flat' },
    suit: { ramp: ramp('#3e6a5a', { shift: 9, cool: 180 }) },
    hair: { ramp: ramp('#8c78c0', { shift: 9, cool: 260 }) },
    antM: { ramp: ramp('#e8e0b0', { shift: 8 }) },
    moon: { ramp: tones('#3a6a5a', '#6aa88a', '#a8e0c4', '#d8f8e8', '#f4fff8', '#ffffff'), form: 'metal' },
    dust: { ramp: tones('#7ae8a8', '#a8f0c4', '#d0ffe0', '#f0fff4', '#ffffff', '#ffffff'), form: 'glow', emis: 1 },
    eye: { ramp: tones('#1a1030', '#1a1030', '#2a2048', '#5ad0a0', '#ffffff', '#ffffff'), form: 'flat' },
  },
  queen: {
    wing: { ramp: ramp('#2e2630', { shift: 8, spread: 1.6 }) },
    wing2: { ramp: ramp('#c8902a', { shift: 10, cool: 10 }) },
    spot: { ramp: ramp('#f0e6cc', { shift: 7, cool: 30 }), form: 'flat' },
    pupil: { ramp: ramp('#1a1418', { shift: 4 }), form: 'flat' },
    vein: { ramp: ramp('#d8a03a', { shift: 6 }), form: 'flat' },
    suit: { ramp: ramp('#2a2228', { shift: 8, spread: 1.4 }) },
    hair: { ramp: ramp('#1e1820', { shift: 8, spread: 1.6 }) },
    fur: { ramp: tones('#7a5a2a', '#b88a3a', '#e8b84a', '#f8dc88', '#fff4d0', '#ffffff') },
    antM: { ramp: ramp('#e8b84a', { shift: 10 }) },
    moon: { ramp: tones('#4a0a14', '#8a1a24', '#c8303a', '#f06a6a', '#ffc0c0', '#ffffff'), form: 'metal', emis: 0.3 },
    dust: { ramp: tones('#c82a10', '#ff5a2a', '#ff9a4a', '#ffd08a', '#fff4d0', '#ffffff'), form: 'glow', emis: 1 },
    smear: { ramp: tones('#8a1a24', '#c8303a', '#f06a6a', '#ffc0c0', '#fff0f0', '#ffffff'), form: 'flat', ink: [120, 20, 30] },
    eye: { ramp: tones('#1a1030', '#1a1030', '#2a2048', '#ff4a3a', '#ffffff', '#ffffff'), form: 'flat' },
  },
};
/** a tiny skull: the death's-head mark */
const SKULL = ['.555.', '55555', '5.5.5', '55555', '.5.5.'];

const D: Dims = { shin: 10, thigh: 10, upper: 8, fore: 8, ank: 2.4, hipW: 3, shW: 5.6, chest: 10, head: 15.4, hs: 1.1 };

const base: Pose = {
  pel: [0, 20.4, 0], yaw: -8, lean: 6, roll: 0, hYaw: 6, hTilt: 0, hRoll: 0,
  fR: [-4, 0, -1.5], fL: [4.2, 0, 2.5], tR: 0, tL: 0,
  hR: [-9, 18, 5], hL: [6, 14, 2],
  gl: [-0.25, 1, 0.35], glN: [0, 0, 1], spin: 0, sm: 0, thrown: 0, throwP: [0, 20, 20],
  sq: 1, blink: 0, flap: 0.55, ant: 0, glow: 0, lift: 0,
};

function draw(c: Ctx) {
  const p = c.pose;
  const { S, restore } = squash(c, n(p, 'sq', 1));
  const B = body(p, D);
  const { Fp, Fc, Fh } = B;
  const P = c.P;
  const tz = zOf(c, Fc.o);

  // ---------------------------------------------------------------- wings: two pairs from the upper back
  const flap = n(p, 'flap');
  const wing = (sx: number, upper: boolean) => {
    const root = at(Fc, sx * 1.4, upper ? 6 : 2, -3.4);
    const f = flap * (upper ? 1 : 0.85);
    const out = vn(va(vm(vn(Fc.x), sx * Math.cos(f)), vm(vn(Fc.z), -Math.sin(f) * 1.0)));
    const up = vn(va(vm(vn(Fc.y), 1), vm(vn(Fc.z), -0.25)));
    const K = SKIN === 'queen' ? (upper ? 1.4 : 1.25) : SKIN === 'luna' ? 1.1 : 1;
    const W = (u: number, v: number) => va(root, va(vm(out, u * K), vm(up, v * K)));
    let shape: [number, number][] = upper
      ? [[0, 0], [4, 7], [10, 12], [16, 13], [19, 9], [17, 3], [12, -1], [5, -2]]
      : [[0, 0], [5, -1], [10, -5], [12, -10], [9, -13], [4, -9], [1, -4]];
    if (SKIN === 'luna' && !upper) {
      // the swallowtail streamer, swaying behind
      const sw = Math.sin(c.t * Math.PI * 2 + sx) * 2;
      shape = [[0, 0], [5, -1], [10, -5], [12, -10], [12.5 + sw * 0.3, -16], [13 + sw, -23], [11.4 + sw, -24.5], [10.4 + sw * 0.5, -17], [8.6, -13], [4, -9], [1, -4]];
    }
    if (SKIN === 'queen') shape = upper
      ? [[0, 0], [3, 8], [8, 14], [14, 15], [17, 17.5], [19, 13], [21.5, 11], [19, 7], [20, 3], [16, 2], [14, -1.5], [9, -0.5], [5, -2.5]]
      : [[0, 0], [5, -1], [9, -4], [13, -5.5], [11, -8], [12.5, -12], [8.5, -11], [7, -14], [4, -9], [1, -4]];
    const pts = shape.map(([u, v]) => W(u, v));
    const mid = W(upper ? 10 : 7, upper ? 5 : -6);
    const z = zOf(c, mid) - (facing(c, vm(vn(Fc.z), -1)) > 0.2 ? -0.2 : 0.8) + (upper ? 0.05 : 0);
    const nm = (upper ? 'wingU' : 'wingD') + sx;
    const WL = c.L(nm, upper ? M.wing : M.wing2, z, { form: 'round', shade: 0.6 });
    if (SKIN === 'queen') P.poly(WL, pts.map((q) => c.pr(q)));
    else P.blob(WL, pts.map((q) => c.pr(q)));
    // a light rim on the leading edge
    const RM = c.L(nm + 'rim', M.fur, z + 0.01, { form: 'flat', noLine: true, clip: WL });
    P.stroke(RM, (upper ? [[4, 7], [10, 12], [16, 13], [19, 9]] : [[9, -13], [12, -10], [10, -5]]).map(([u, v]) => c.pr(W(u as number, v as number))), 1.5, { cap: false });
    // veins
    const VN = c.L(nm + 'vein', M.vein, z + 0.012, { form: 'flat', noLine: true, clip: WL });
    for (const [u, v] of upper ? [[16, 13], [18, 8], [13, 0]] : [[11, -9], [6, -11]]) P.line(VN, c.pr(W(1, 0)), c.pr(W(u * 0.85, v * 0.85)), 3);
    // the eyespot
    const ec = c.pr(W(upper ? 11.5 : 7.5, upper ? 6.5 : -7));
    const sz = upper ? 3.4 : 2.2;
    const SP = c.L(nm + 'spot', M.spot, z + 0.015, { form: 'flat', noLine: true, clip: WL });
    if (SKIN === 'queen') {
      // gold bands across the black wing, and a skull where the eyespot was
      const GB = c.L(nm + 'band', M.wing2, z + 0.013, { form: 'flat', noLine: true, clip: WL });
      if (upper) P.stroke(GB, [c.pr(W(5, 9)), c.pr(W(11, 11)), c.pr(W(18, 9))], 2.2);
      if (upper) { const BN = c.L(nm + 'skull', MX.bone, z + 0.02, { form: 'flat', noLine: true, clip: WL }); P.stamp(BN, SKULL, { '5': 4 }, ec); return; }
      return;
    }
    P.ellipse(SP, ec, sz, sz * 0.9);
    const PU = c.L(nm + 'pupil', M.pupil, z + 0.02, { form: 'flat', noLine: true, clip: SP });
    P.ellipse(PU, ec, sz * 0.45, sz * 0.45);
    P.dot(SP, ec.x - 1, ec.y - Math.ceil(sz * 0.55), 5);
  };
  for (const sx of [-1, 1]) { wing(sx, false); wing(sx, true); }

  // ---------------------------------------------------------------- legs: plum, gold greaves
  const look = { thigh: M.suit, shin: M.suit, boot: M.suit, cuff: M.gold, w: [5.6, 5.2, 4.2, 4.6, 3.2], bootLen: 4, bootW: 2, bootTop: 2.4 };
  leg(c, B, p, 'R', look);
  leg(c, B, p, 'L', look);

  // ---------------------------------------------------------------- torso
  const TO = c.L('torso', M.suit, tz, { form: 'round' });
  volume(c, TO, [ring(Fp, 1, 4.6, 3.6), ring(Fc, -4, 4.2, 3.2), ring(Fc, 3, 5.2, 3.8), ring(Fc, 7, 5.4, 3.6)]);
  // gold sash-belt and a hanging tasset of wing scales at the hips
  const BE = c.L('belt', M.gold, tz + 0.4, { form: 'cyl', sep: true });
  band(c, BE, Fc, -6, 4.8, 3.8, 1.8);
  {
    const sk = c.L('scales', M.wing, zOf(c, Fp.o) + 0.3, { form: 'round', sep: true });
    for (let i = -2; i <= 2; i++) {
      const a = (i / 2) * 1.2;
      const top = at(Fp, Math.sin(a) * 4.8, 0.5, Math.cos(a) * 4);
      if (facing(c, vs(top, Fp.o)) < -0.15) continue;
      const bot = at(Fp, Math.sin(a) * 6, -6 + Math.abs(i) * 1.2, Math.cos(a) * 4.8);
      P.stroke(sk, [c.pr(top), c.pr(bot)], [3.4, 1]);
    }
  }
  // front: a crescent clasp at the sternum; back: nothing (wings)
  if (facing(c, Fc.z) > 0.1) {
    const cq = c.pr(at(Fc, 0, 4, 4));
    const CL = c.L('clasp', M.gold, tz + 0.5, { form: 'metal', noLine: true });
    P.stamp(CL, ['.44.', '4..4', '4...', '.44.'], { '4': 4 }, cq);
  }

  // ---------------------------------------------------------------- fur ruff (white, fluffy) at the neck
  {
    const RF = c.L('ruff', M.fur, tz + 0.7, { form: 'round' });
    const pts = ring(Fc, 8, 7, 5.4, 16);
    const mid = zOf(c, at(Fc, 0, 9, 0));
    for (const q of pts) { const pq = c.pr(q); P.ellipse(RF, pq, 3, 2.6); }
    for (const q of pts.filter((q) => zOf(c, q) > mid)) { const pq = c.pr(q); P.dot(RF, pq.x, pq.y + 2, 1, true); }
    const nq = c.pr(at(Fc, 0, 9.5, 0));
    P.ellipse(RF, nq, 5.6, 3);
  }

  // ---------------------------------------------------------------- arms
  const aLook = { upper: M.suit, fore: M.suit, hand: M.skin, w: [3.8, 3.6, 3.2, 3.6, 2.8], handR: 1.9, cuff: M.gold };
  const arms = (['R', 'L'] as const).map((side) => arm(c, B, side, aLook));

  // ---------------------------------------------------------------- crescent glaive
  const glaive = (q: Pose) => {
    const Bq = q === p ? B : body(q, D);
    const thrown = n(q, 'thrown') > 0.5;
    const h = thrown ? v3(q, 'throwP') : Bq.hR;
    let Dd = vn(v3(q, 'gl'));
    let Nn = vn(v3(q, 'glN'));
    const sp = n(q, 'spin') * Math.PI * 2 * (thrown ? 3 : 1);
    if (sp) {
      // spin about the plane normal
      const W0 = vn(vcross(Nn, Dd));
      Dd = vn(va(vm(Dd, Math.cos(sp)), vm(W0, Math.sin(sp))));
    }
    const Wv = vn(vcross(Dd, Nn).every((x) => Math.abs(x) < 1e-4) ? [1, 0, 0] : vcross(Dd, Nn));
    return { h, Dd, Wv, tip: va(h, vm(Dd, 12)), tail: va(h, vm(Dd, -12)) };
  };
  const G = glaive(p);
  const held = n(p, 'thrown') < 0.5;
  if (held) {
    const { h, Dd, Wv } = G;
    const gz = (n(p, 'thrown') > 0.5 ? zOf(c, h) : Math.max(...arms.map((a) => a.az))) + 0.4;
    // two crescents, each sweeping from the grip out to a point, curving toward +W / -W
    const BL = c.L('glaive', M.moon, gz, { form: 'metal' });
    for (const s of [1, -1]) {
      const outer: V3[] = [], inner: V3[] = [];
      for (let i = 0; i <= 8; i++) {
        const k = i / 8;
        const a = k * Math.PI * 0.95;
        const R = 12;
        const o = va(h, va(vm(Dd, s * Math.sin(a) * R), vm(Wv, s * (1 - Math.cos(a)) * R * 0.55)));
        const thick = Math.sin(k * Math.PI) * 3.6 + 0.4;
        outer.push(o);
        inner.push(va(o, vm(va(vm(Wv, s * 1), vm(Dd, s * -0.25)), -thick)));
      }
      P.poly(BL, [...outer, ...inner.reverse()].map((q) => c.pr(q)));
      P.lines(BL, outer.slice(2, 7).map((q) => c.pr(q)), 5, true);
    }
    const GR = c.L('glaiveGrip', M.gold, gz + 0.05, { form: 'metal', sep: true });
    P.stroke(GR, [c.pr(va(h, vm(Dd, -3))), c.pr(va(h, vm(Dd, 3)))], 2.4);
    P.ellipse(GR, c.pr(h), 1.8, 1.8);
    if (n(p, 'glow') > 0.3 || n(p, 'thrown') > 0.5) {
      const GL = c.L('glaiveGlow', M.dust, gz + 0.1, { form: 'glow', noInk: true, noLine: true, noCast: true });
      const q = c.pr(h);
      P.ellipse(GL, q, 1.4, 1.4);
    }
  }
  if (held && n(p, 'sm') > 0.5) smearArc(c, M.smear, zOf(c, G.h) + 3, (q) => { const s = glaive(q); return [s.tip, va(s.h, vm(s.Dd, 5))]; });

  // ---------------------------------------------------------------- head
  const hz = zOf(c, Fh.o) + 1;
  const HB = c.L('hairBack', M.hair, hz - 0.6, { form: 'round' });
  volume(c, HB, [ring(Fh, 6.4, 4.6, 4.4, 14, -0.6), ring(Fh, 2, 7.2, 6.8, 14, -1), ring(Fh, -3, 7.2, 6, 14, -1.6), ring(Fh, -6, 5.6, 4.2, 14, -2)]);
  face(c, Fh, p, { skin: M.skin, eye: M.eye, eyeY: 0.4, eyeX: 2.7, eyeH: 3, iris: [138, 106, 255], blush: [220, 150, 200], r: 7.1, elTop: 20, elBot: -58, az: 70 }, hz + 0.1);
  // bob fringe: swept to one side
  {
    const BG = c.L('bangs', M.hair, hz + 0.3, { form: 'round', sep: true });
    const locks: [number, number][] = [[-5.4, 2.6], [-3, 4.6], [-0.6, 5.4], [2, 5.6], [4.4, 4.8]];
    for (const [x, y] of locks) {
      const root = at(Fh, x * 0.5 - 1, 6.8, 3), tip = at(Fh, x, y, 7.1);
      if (facing(c, vs(tip, Fh.o)) < -0.1) continue;
      P.stroke(BG, [c.pr(root), c.pr(tip)], [4, 1]);
    }
    for (const sx of [-1, 1]) {
      const root = at(Fh, sx * 6.8, 2, 2), tip = at(Fh, sx * 6.6, -3.5, 2.6);
      if (facing(c, vs(tip, Fh.o)) < -0.3) continue;
      P.stroke(BG, [c.pr(root), c.pr(tip)], [2.8, 1]);
    }
  }
  // feathery antennae sweeping up and back
  for (const sx of [-1, 1]) {
    const tw = n(p, 'ant') * (sx > 0 ? 0.6 : 0.3);
    const root = at(Fh, sx * 2.2, 6.4, 3.6);
    const ak = SKIN === 'queen' ? 1.35 : 1;
    const mid = va(root, vm(vs(at(Fh, sx * (4 + tw), 11, 3), root), ak));
    const tip = va(root, vm(vs(at(Fh, sx * (8 + tw * 2), 11.5, -1.5), root), ak));
    const az = facing(c, vm(vn(Fh.z), 1)) > -0.2 ? hz + 0.35 : hz - 0.8;
    const AN = c.L('ant' + sx, M.antM, az, { form: 'round', sep: true });
    const path = [c.pr(root), c.pr(mid), c.pr(tip)];
    P.stroke(AN, path, [1, 1.1, 0.8]);
    // the feather combs: short barbs along the outer two thirds
    for (let i = 3; i <= 9; i++) {
      const k = i / 10;
      const q3 = k < 0.5 ? vlerp(root, mid, k * 2) : vlerp(mid, tip, (k - 0.5) * 2);
      const q = c.pr(q3);
      const len = 2 * Math.sin(k * Math.PI);
      P.line(AN, q, add2(q, { x: sx * len * 0.3 - len * 0.2, y: len }), 3);
      P.line(AN, q, add2(q, { x: sx * len * 0.3 + len * 0.6, y: -len * 0.3 }), 3);
    }
  }
  if (SKIN === 'queen') {
    // a gold crown of moth-wing points with a red gem
    const CR = c.L('crown', MX.crown, hz + 0.4, { form: 'metal', sep: true });
    const pts: V3[] = [];
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const tall = i % 2 === 0 ? (Math.cos(a) > 0.5 ? 5.6 : 3.6) : 0.8;
      pts.push(at(Fh, Math.sin(a) * 5.6, 6.2 + tall, Math.cos(a) * 5.4));
    }
    const base = ring(Fh, 6, 5.6, 5.4, 16);
    const front = base.filter((q) => zOf(c, q) > zOf(c, Fh.o) - 1).map((q) => c.pr(q)).sort((a, b) => a.x - b.x);
    for (let i = 0; i < 10; i += 2) {
      const a = (i / 10) * Math.PI * 2;
      const b0 = at(Fh, Math.sin(a - 0.3) * 5.6, 6, Math.cos(a - 0.3) * 5.4), b1 = at(Fh, Math.sin(a + 0.3) * 5.6, 6, Math.cos(a + 0.3) * 5.4);
      P.poly(CR, [c.pr(b0), c.pr(pts[i]), c.pr(b1)]);
    }
    if (front.length > 1) P.stroke(CR, front, 1.8, { cap: false });
    const g3 = at(Fh, 0, 7.6, 5.6);
    if (facing(c, vs(g3, Fh.o)) > 0) { const GM = c.L('crownGem', MX.gem, hz + 0.42, { form: 'flat', noLine: true }); const q = c.pr(g3); P.dot(GM, q.x, q.y, 3); P.dot(GM, q.x + 1, q.y, 4); P.dot(GM, q.x, q.y + 1, 2); }
  }
  if (facing(c, Fh.z) > 0.3) {
    const mq = c.pr(at(Fh, 0, -4.4, 6.8));
    const ML = c.L('mouth', M.skin, hz + 0.2, { form: 'flat', noLine: true });
    P.dot(ML, mq.x, mq.y, 1);
  }

  // ---------------------------------------------------------------- moth dust
  const g = Math.max(n(p, 'glow'), c.anim === 'idle' || c.anim === 'run' ? 0.5 : 0);
  if (g > 0.3) {
    const DU = c.L('dust', M.dust, hz + 2, { form: 'glow', noInk: true, noLine: true, noCast: true });
    const cnt = n(p, 'glow') > 0.3 ? 7 : 3;
    for (let i = 0; i < cnt; i++) {
      const ph = (c.t * (c.anim === 'idle' ? 1 : 2) + i / cnt) % 1;
      const a = i * 2.3;
      const o = va(Fc.o, [Math.cos(a) * (9 + ph * 4), 4 - ph * 14 + (i % 3) * 3, Math.sin(a) * (6 + ph * 3) - 4]);
      const q = c.pr(o);
      P.dot(DU, q.x, q.y, ph < 0.5 ? 5 : 3);
    }
  }
  restore();
  return { head: S(Fh.o), chest: S(Fc.o), tip: S(G.tip), handR: S(B.hR), handL: S(B.hL), glaive: S(G.h) };
}

// ------------------------------------------------------------------ rig sketch (shared humanoid rig motion, drawn over)
const SK: SketchOpts = { rig: SRC.BODY, fit: (q) => body({ ...base, ...q }, D), arm: D.upper + D.fore, leg: D.thigh + D.shin + D.ank, K: 34, map: { wpn: 'gl', thrown: 'thrown', spread: 'spread', beat: 'beat' } };
const RG = SRC.ANIMS;
const wg = (_t: number, p: Pose): Pose => ({ flap: Math.max(0, 0.8 - 0.8 * ((p.spread as number) ?? 0) - 0.4 * ((p.beat as number) ?? 0)), glN: [1, 0, 0], ant: (p.spread as number) > 0.5 ? 1 : 0 });
const rs = (an: string, extra?: (t: number, p: Pose) => Pose) => {
  const R = RG[an];
  return { frames: R.frames, loop: R.loop, dur: R.dur, sample: sketch(base, R.pose, SK, extra) };
};
const A: Record<string, AnimSpec> = {
  idle: rs('idle', wg),
  run: rs('run', wg),
  attack: rs('attack', wg),
  cast: rs('cast', wg),
  special: rs('special', wg),
  hit: rs('hit', wg),
  death: rs('death', wg),
  victory: rs('victory', wg),
};
const H: Hero2 = {
  id: 'vesper', W: 112, H: 112, ax: 56, ay: 94, stride: 1 / (2 * SRC.STRIDE * SK.K), bust: 50, scale: 1.15,
  anims: A,

  draw,
  skins: ['luna', 'queen'],
  skin: (id) => { SKIN = id; swapMats(M, SWAPS[id], INK); },
};
export default H;
