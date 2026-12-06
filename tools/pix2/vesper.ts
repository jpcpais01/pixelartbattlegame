/**
 * Vesper, the Duskmoth — Blademaster / Hunter, cost 4.
 * A lithe moth huntress: four dusk-violet wings with amber eyespots, a white
 * fur ruff, feathery antennae, short plum hair, pale moon eyes, a dark plum
 * bodysuit with gold greaves, and a crescent moon glaive she throws and
 * catches.
 */
import { sketch, type SketchOpts } from './sketch';
import * as SRC from '../pix/nyra';
import { twoHand } from '../pix/humanoid';
import type { AnimSpec } from './hero';
import type { Hero2, Ctx } from './hero';
import { type Mat, add2 } from './paint';
import { ramp, tones } from './color';
import { E, track, type Pose, type V3, va, vs, vm, vn, vlerp, vcross } from './pose';
import { at, ring, volume, facing } from './kit';
import { body, squash, zOf, leg, arm, face, band, runCycle, smearArc, n, v3, type Dims } from './human';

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

const D: Dims = { shin: 10, thigh: 10, upper: 8, fore: 8, ank: 2.4, hipW: 3, shW: 5.6, chest: 10, head: 15.4, hs: 1.1 };

const base: Pose = {
  pel: [0, 20.4, 0], yaw: -8, lean: 6, roll: 0, hYaw: 6, hTilt: 0, hRoll: 0,
  fR: [-4, 0, -1.5], fL: [4.2, 0, 2.5], tR: 0, tL: 0,
  hR: [-9, 18, 5], hL: [6, 14, 2],
  gl: [-0.25, 1, 0.35], glN: [0, 0, 1], spin: 0, sm: 0, thrown: 0, throwP: [0, 20, 20],
  sq: 1, blink: 0, flap: 0.55, ant: 0, glow: 0, lift: 0,
};

const idle = track(base, [
  { t: 0, p: {} },
  { t: 0.25, p: { flap: 0.35, ant: 1 }, e: E.io },
  { t: 0.5, p: { pel: [0, 19.9, 0.2], hR: [-7, 15.4, 3.2], hL: [6, 13.6, 2.2], flap: 0.6, lean: 7.5 }, e: E.io },
  { t: 0.7, p: { blink: 1, flap: 0.4 }, e: E.step },
  { t: 0.76, p: { blink: 0 }, e: E.step },
  { t: 1, p: { flap: 0.55, ant: 0 }, e: E.io },
], true);

const run = track(base, runCycle({ pelY: 20, bounce: 1.4, lean: 24, stride: 9.5, lift: 5, swing: 4, hR: [-6, 15, -4], hL: [5, 16, 2], extra: (s) => ({ gl: [0, 0.3, -1], glN: [1, 0, 0], flap: 1.05 + s * 0.08, ant: 1, hYaw: 0 }) }).map((p, i) => ({ t: i / 8, p, e: E.lin })), true, 0.6);

// attack: wind the glaive behind, hurl it spinning, catch it on its way back
const attack = track(base, [
  { t: 0, p: {} },
  { t: 0.22, p: { pel: [0, 19.6, -1], yaw: -34, lean: 2, hR: [-8, 22, -5], gl: [0, 0.6, -0.8], glN: [1, 0, 0], hYaw: 30, flap: 0.3, sq: 0.97 }, e: E.out },
  { t: 0.32, p: { pel: [0, 19.4, -1.2], yaw: -36, hR: [-8.4, 22.4, -5.6] }, e: E.io },
  { t: 0.42, p: { pel: [0, 20.4, 2.5], yaw: 24, lean: 12, hR: [-1, 20, 12], gl: [0, 0.2, 1], glN: [0, 1, 0], sm: 1, fL: [4.2, 0, 5.5], sq: 1.03, flap: 0.8 }, e: E.in },
  { t: 0.5, p: { pel: [0, 20.2, 3], yaw: 30, hR: [0, 18, 13], thrown: 1, throwP: [0, 20, 24], spin: 0.5, sm: 0 }, e: E.step },
  { t: 0.62, p: { throwP: [0, 21, 48], spin: 1 }, e: E.out },
  { t: 0.8, p: { pel: [0, 20.4, 1], yaw: 8, hR: [-4, 19, 10], throwP: [0, 20, 14], spin: 1.6, flap: 0.5 }, e: E.in },
  { t: 0.86, p: { thrown: 0, hR: [-5, 18, 8], gl: [0, 0.8, 0.5], glN: [0, 0, 1], spin: 0 }, e: E.step },
  { t: 1, p: {}, e: E.io },
], false, 0.6);

// cast (Moth Dance): a wing-beat hop and a spinning pirouette with the glaive held out
const cast = track(base, [
  { t: 0, p: {} },
  { t: 0.2, p: { pel: [0, 17, 0], lean: 14, sq: 0.9, flap: 0.1, hR: [-8, 13, 2], hL: [7, 13, 2] }, e: E.out },
  { t: 0.36, p: { pel: [0, 25, 1], lean: 4, sq: 1.06, flap: 1.2, fR: [-3, 4, -1], fL: [3, 5, 1], hR: [-14, 22, 0], gl: [-1, 0.1, 0], glN: [0, 1, 0], sm: 1, yaw: 40, glow: 1 }, e: E.out },
  { t: 0.52, p: { pel: [0, 26, 1], yaw: 220, flap: 0.2, hR: [-14, 22, 0], sm: 1, glow: 1 }, e: E.lin },
  { t: 0.68, p: { pel: [0, 24, 0.5], yaw: 400, flap: 1.2, sm: 1, glow: 1 }, e: E.lin },
  { t: 0.8, p: { pel: [0, 18, 0], yaw: 352, lean: 12, sq: 0.92, flap: 0.5, fR: [-4, 0, -1.5], fL: [4.2, 0, 2.5], hR: [-8, 15, 4], gl: [0, 1, 0.2], glN: [0, 0, 1], sm: 0, glow: 0.4 }, e: E.in },
  { t: 1, p: { yaw: 352, glow: 0 }, e: E.io },
], false, 0.5);

// special (Eclipse Glaive): rise on the wings, the glaive orbits overhead, then she points it down
const special = track(base, [
  { t: 0, p: {} },
  { t: 0.18, p: { pel: [0, 18, 0], lean: 12, sq: 0.9, flap: 0.05, glow: 0.5 }, e: E.out },
  { t: 0.34, p: { pel: [0, 30, 0], lean: -4, yaw: 0, hYaw: 0, sq: 1.05, flap: 1.25, fR: [-3, 9, -2], fL: [3, 10, 0], hR: [-5, 42, 3], hL: [5, 41, 3], gl: [0, 0, 1], glN: [0, 1, 0], ant: 1, glow: 1, lift: 1 }, e: E.out },
  { t: 0.5, p: { flap: 0.2, hR: [-5, 43, 3], spin: 0.6, glow: 1, blink: 1 }, e: E.io },
  { t: 0.66, p: { flap: 1.25, spin: 1.2, blink: 0 }, e: E.io },
  { t: 0.78, p: { pel: [0, 26, 2], lean: 18, hR: [-3, 24, 14], gl: [0, -0.4, 1], glN: [1, 0, 0], sm: 1, spin: 1.2, flap: 0.6 }, e: E.in3 },
  { t: 0.9, p: { pel: [0, 19, 0], lean: 10, sq: 0.92, fR: [-4, 0, -1.5], fL: [4.2, 0, 2.5], sm: 0, flap: 0.3, glow: 0.3, lift: 0 }, e: E.in },
  { t: 1, p: { glow: 0 }, e: E.io },
], false, 0.5);

const hit = track(base, [
  { t: 0, p: {} },
  { t: 0.3, p: { pel: [0, 19.6, -3], lean: -10, hTilt: -14, blink: 1, flap: 0.05, ant: 1, sq: 0.96 }, e: E.out3 },
  { t: 1, p: {}, e: E.io },
], false);

const death = track(base, [
  { t: 0, p: {} },
  { t: 0.22, p: { pel: [0, 19, -3], lean: -12, hTilt: -16, blink: 1, flap: 1.2 }, e: E.out },
  { t: 0.55, p: { pel: [0, 9, 0], lean: 30, roll: 8, fL: [5, 0, 3], fR: [-4, 0, -3], hR: [-8, 3, 6], hL: [5, 4, 8], blink: 1, flap: 0.8, sq: 0.95 }, e: E.in },
  { t: 1, p: { pel: [0, 4, 5], lean: 84, roll: 10, fL: [5, 0, 0], fR: [-4, 0, -2], hR: [-12, 1.5, 12], hL: [7, 2, 14], gl: [-1, 0, 0.3], glN: [0, 1, 0], blink: 1, hTilt: 25, flap: 1.3 }, e: E.in },
], false, 0.4);

const victory = track(base, [
  { t: 0, p: {} },
  { t: 0.3, p: { pel: [0, 21, 0], yaw: 0, lean: 0, hYaw: 0, flap: 1.1, ant: 1 }, e: E.out },
  { t: 0.55, p: { pel: [0, 22, 0], yaw: 0, hR: [-7, 30, 2], hL: [6, 14, 4], gl: [0, 1, 0], glN: [0, 0, 1], hTilt: -6, flap: 0.3, spin: 0 }, e: E.back },
  { t: 1, p: { pel: [0, 21.5, 0], yaw: 0, hR: [-7, 29, 2], hL: [6, 14, 4], gl: [0, 1, 0], hTilt: -8, flap: 0.9, ant: 0 }, e: E.io },
], false);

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
    const W = (u: number, v: number) => va(root, va(vm(out, u), vm(up, v)));
    const shape: [number, number][] = upper
      ? [[0, 0], [4, 7], [10, 12], [16, 13], [19, 9], [17, 3], [12, -1], [5, -2]]
      : [[0, 0], [5, -1], [10, -5], [12, -10], [9, -13], [4, -9], [1, -4]];
    const pts = shape.map(([u, v]) => W(u, v));
    const mid = W(upper ? 10 : 7, upper ? 5 : -6);
    const z = zOf(c, mid) - (facing(c, vm(vn(Fc.z), -1)) > 0.2 ? -0.2 : 0.8) + (upper ? 0.05 : 0);
    const nm = (upper ? 'wingU' : 'wingD') + sx;
    const WL = c.L(nm, upper ? M.wing : M.wing2, z, { form: 'round', shade: 0.6 });
    P.blob(WL, pts.map((q) => c.pr(q)));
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
    const mid = at(Fh, sx * (4 + tw), 11, 3);
    const tip = at(Fh, sx * (8 + tw * 2), 11.5, -1.5);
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
};
export default H;
