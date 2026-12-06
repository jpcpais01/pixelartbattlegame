/**
 * Lumi, the Tide Lantern — Arcanist / Oracle, cost 5.
 * A small floating sage crowned by a glowing jellyfish bell: a calm face
 * under the bell's frilled rim, a robe of pale frills that dissolves into
 * trailing tentacles, a coral staff cradling a pearl, and bubbles drifting
 * up around her. She never touches the ground.
 */
import { sketch, type SketchOpts } from './sketch';
import * as SRC from '../pix/astra';
import { twoHand } from '../pix/humanoid';
import type { AnimSpec } from './hero';
import type { Hero2, Ctx } from './hero';
import { type Mat, add2 } from './paint';
import { ramp, tones } from './color';
import { E, track, type Pose, type V3, va, vs, vm, vn, vlerp } from './pose';
import { at, ring, volume, facing } from './kit';
import { body, squash, zOf, arm, n, v3, type Dims } from './human';

const M = {
  skin: { ramp: ramp('#f0d4dc', { shift: 8, cool: 300, spread: 0.8 }) } as Mat,
  bell: { ramp: tones('#3a4aa8', '#5a7ad0', '#7ab0ec', '#a8dcf8', '#dcf6ff', '#ffffff') } as Mat,
  bellIn: { ramp: tones('#c84aa8', '#e070c0', '#f8a0d8', '#ffd0ec', '#fff0fa', '#ffffff'), form: 'glow', emis: 0.8 } as Mat,
  frill: { ramp: tones('#7a6ab8', '#a898dc', '#d0c4f0', '#ece6fc', '#ffffff', '#ffffff') } as Mat,
  robe: { ramp: ramp('#5a68c0', { shift: 10, cool: 250, spread: 1.1 }) } as Mat,
  tent: { ramp: tones('#4a5ab0', '#7a8ad8', '#a8b8f0', '#d0dcff', '#f0f4ff', '#ffffff') } as Mat,
  coral: { ramp: ramp('#e8706a', { shift: 10, cool: 350 }) } as Mat,
  pearl: { ramp: tones('#8a9ac0', '#c0cce4', '#e8eef8', '#ffffff', '#ffffff', '#ffffff'), form: 'metal' } as Mat,
  eye: { ramp: tones('#2a2050', '#2a2050', '#3a3070', '#5ad8e8', '#ffffff', '#ffffff'), form: 'flat' } as Mat,
  glow: { ramp: tones('#3ab8e8', '#5ad8f0', '#8af0f8', '#c8fcff', '#f0ffff', '#ffffff'), form: 'glow', emis: 1 } as Mat,
  bubble: { ramp: tones('#6ab8e0', '#8ad0f0', '#b8e8ff', '#e0f8ff', '#ffffff', '#ffffff'), form: 'flat' } as Mat,
};
const INK: [number, number, number] = [20, 22, 50];
for (const m of Object.values(M)) if (!m.ink) m.ink = [0, 1, 2].map((i) => Math.round(m.ramp[0][i] * 0.5 + INK[i] * 0.5)) as [number, number, number];

const D: Dims = { shin: 7, thigh: 7, upper: 6.6, fore: 6.6, ank: 2, hipW: 2.6, shW: 4.8, chest: 8.4, head: 12.4, hs: 1.12 };

const base: Pose = {
  pel: [0, 24, 0], yaw: -6, lean: 2, roll: 0, hYaw: 4, hTilt: 4, hRoll: 0,
  fR: [-2, 16, 0], fL: [2, 16, 0], tR: 0, tL: 0,
  hR: [-6, 27, 5], hL: [5, 25, 4],
  st: [0.1, 1, 0.1], sq: 1, blink: 1, pulse: 0, glow: 0, stream: 0, spread: 0, orb: 0,
};

const idle = track(base, [
  { t: 0, p: { pulse: 0 } },
  { t: 0.35, p: { pel: [0, 25.6, 0], pulse: 1, hR: [-6, 28.4, 5], hL: [5, 26.4, 4] }, e: E.out },
  { t: 1, p: { pel: [0, 24, 0], pulse: 0 }, e: E.io },
], true);

const run = track(base, [
  { t: 0, p: { pel: [0, 24, 0], lean: 18, stream: 1, pulse: 0, hR: [-6, 24, 0], hL: [5, 23, 0], st: [0.1, 0.4, -1] } },
  { t: 0.4, p: { pel: [0, 25.5, 0.5], lean: 20, stream: 1, pulse: 1, hR: [-6, 25, 0.5], hL: [5, 24, 0.5] }, e: E.out },
  { t: 1, p: { pel: [0, 24, 0], lean: 18, stream: 1, pulse: 0 }, e: E.io },
], true);

// attack: a flick of the staff, the pearl flares and a bubble bolt leaves it
const attack = track(base, [
  { t: 0, p: {} },
  { t: 0.3, p: { yaw: -26, lean: -4, hR: [-8, 32, -2], st: [-0.2, 0.9, -0.5], pulse: 0.5, hYaw: 20 }, e: E.out },
  { t: 0.5, p: { yaw: 10, lean: 10, hR: [-3, 28, 10], st: [0, 0.5, 1], orb: 1, pulse: 1, hYaw: -4 }, e: E.in3 },
  { t: 0.62, p: { hR: [-3, 27.6, 10.4], orb: 0.6 }, e: E.io },
  { t: 1, p: { orb: 0, pulse: 0 }, e: E.io },
], false, 0.6);

// cast (Tidal Lullaby): both hands rise, the bell swells and pulses a lullaby wave
const cast = track(base, [
  { t: 0, p: {} },
  { t: 0.3, p: { pel: [0, 26, 0], yaw: 0, hYaw: 0, lean: -4, hR: [-7, 34, 3], hL: [7, 34, 3], st: [0, 1, 0], pulse: 1.6, glow: 1, spread: 0.4 }, e: E.out },
  { t: 0.5, p: { pel: [0, 25, 0.5], hR: [-9, 31, 7], hL: [9, 31, 7], pulse: 0, glow: 1, spread: 0.8, orb: 1 }, e: E.in },
  { t: 0.65, p: { pulse: 1.4, spread: 0.6 }, e: E.out },
  { t: 1, p: { pulse: 0, glow: 0, spread: 0, orb: 0 }, e: E.io },
], false, 0.5);

// special (Abyssal Bloom): rise, the tentacles bloom out in a ring, the bell blazes
const special = track(base, [
  { t: 0, p: {} },
  { t: 0.2, p: { pel: [0, 22, 0], sq: 0.92, pulse: 0, spread: 0, glow: 0.5 }, e: E.out },
  { t: 0.45, p: { pel: [0, 34, 0], yaw: 0, hYaw: 0, lean: -6, sq: 1.08, hR: [-10, 44, 2], hL: [10, 44, 2], st: [-0.3, 1, 0], pulse: 2, spread: 1, glow: 1, blink: 0 }, e: E.out },
  { t: 0.7, p: { pel: [0, 35, 0], pulse: 1, spread: 1, glow: 1, orb: 1 }, e: E.io },
  { t: 0.85, p: { pel: [0, 26, 0], sq: 0.95, hR: [-6, 29, 5], hL: [5, 27, 4], st: [0.1, 1, 0.1], pulse: 1.4, spread: 0.3, glow: 0.6, blink: 1 }, e: E.in },
  { t: 1, p: { pel: [0, 24, 0], pulse: 0, spread: 0, glow: 0, orb: 0 }, e: E.io },
], false, 0.5);

const hit = track(base, [
  { t: 0, p: {} },
  { t: 0.3, p: { pel: [0, 23, -3], lean: -12, hTilt: -12, sq: 0.9, pulse: 0, blink: 0 }, e: E.out3 },
  { t: 1, p: {}, e: E.io },
], false);

const death = track(base, [
  { t: 0, p: {} },
  { t: 0.25, p: { pel: [0, 22, -2], lean: -10, hTilt: -10, blink: 0, pulse: 1.4 }, e: E.out },
  { t: 1, p: { pel: [0, 6, 2], lean: 70, roll: 10, hTilt: 20, sq: 0.8, hR: [-9, 5, 6], hL: [8, 5, 8], st: [-1, 0.1, 0.4], spread: 0.6, pulse: 0, blink: 1 }, e: E.in },
], false, 0.4);

const victory = track(base, [
  { t: 0, p: {} },
  { t: 0.35, p: { pel: [0, 28, 0], yaw: 0, hYaw: 0, lean: 0, hR: [-7, 33, 4], hL: [6, 31, 6], st: [0, 1, 0], pulse: 1.5, spread: 0.5, glow: 0.6, blink: 0, hTilt: -6 }, e: E.out },
  { t: 0.7, p: { pel: [0, 29, 0], pulse: 0.2, spread: 0.3, roll: 8 }, e: E.io },
  { t: 1, p: { pel: [0, 28, 0], pulse: 1, spread: 0.4, roll: -4, glow: 0.3, hTilt: -6 }, e: E.io },
], false);

function draw(c: Ctx) {
  const p = c.pose;
  const { S, restore } = squash(c, n(p, 'sq', 1));
  const B = body(p, D);
  const { Fp, Fc, Fh } = B;
  const P = c.P;
  const tz = zOf(c, Fc.o);
  const pulse = n(p, 'pulse'), spread = n(p, 'spread'), stream = n(p, 'stream');
  const t2 = c.t * Math.PI * 2;

  // ---------------------------------------------------------------- the glow pool she casts on the ground
  {
    const GP = c.L('groundGlow', M.glow, -40, { form: 'glow', noInk: true, noLine: true, noCast: true, base: 0 });
    const q = c.pr([0, 0, 0]);
    P.ellipse(GP, q, 6 + pulse * 1.5 + spread * 6, 2 + spread * 2);
  }

  // ---------------------------------------------------------------- trailing tentacles from under the robe
  const tents: { pts: V3[]; z: number }[] = [];
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + 0.3;
    const root = at(Fp, Math.cos(a) * 3.4, -3, Math.sin(a) * 3);
    const out = [Math.cos(a) * spread * 1.2, -1 + spread * 0.6, Math.sin(a) * spread * 1.2 - stream * 1.4] as V3;
    const len = 15 + (i % 3) * 3 + spread * 4;
    const pts: V3[] = [];
    for (let k = 0; k <= 6; k++) {
      const s = k / 6;
      const wv = Math.sin(t2 + i * 1.3 + s * 4) * 1.6 * s;
      pts.push(va(root, va(vm(vn(out), s * len), [wv, -s * s * (1 - spread) * 2, wv * 0.6])));
    }
    tents.push({ pts, z: zOf(c, pts[2]) });
  }
  tents.forEach((T, i) => {
    const L = c.L('tent' + i, M.tent, T.z - 1, { form: 'cyl', shade: 0.6 });
    P.stroke(L, T.pts.map((q) => c.pr(q)), [2, 1.8, 1.5, 1.2, 0.9, 0.7, 0.4]);
    const GL = c.L('tentGlow' + i, M.glow, T.z - 0.99, { form: 'glow', noInk: true, noLine: true, noCast: true, clip: L });
    const k = (Math.floor(c.t * 12) + i) % 6;
    const q = c.pr(T.pts[k + 1]);
    P.dot(GL, q.x, q.y, 3);
  });

  // ---------------------------------------------------------------- robe of frills
  const RB = c.L('robe', M.robe, tz - 0.2, { form: 'round' });
  volume(c, RB, [ring(Fc, 6, 3.6, 3), ring(Fc, 0, 4.4, 3.6), ring(Fp, -1, 5.6, 4.6), ring(Fp, -4, 6.6, 5.4)]);
  // the frill layers: three scalloped skirts
  for (let l = 0; l < 3; l++) {
    const h = -4 + l * 3.4, r = 6.8 - l * 1.1;
    const FR = c.L('frill' + l, M.frill, tz + 0.05 + l * 0.05, { form: 'round', sep: true });
    const rim = ring(Fp, h, r, r * 0.84, 20);
    const mid = zOf(c, at(Fp, 0, h, 0));
    const vis = rim.filter((q) => zOf(c, q) > mid - 0.6).map((q) => c.pr(q)).sort((a, b) => a.x - b.x);
    vis.forEach((q, i) => P.ellipse(FR, add2(q, { x: 0, y: (i % 2) * 0.6 }), 1.9, 1.6));
  }
  // collar of frills
  {
    const CO = c.L('collar', M.frill, tz + 0.3, { form: 'round', sep: true });
    for (const q of ring(Fc, 7, 4.8, 4, 12)) { if (zOf(c, q) < zOf(c, at(Fc, 0, 7, 0)) - 0.6) continue; P.ellipse(CO, c.pr(q), 1.7, 1.4); }
  }

  // ---------------------------------------------------------------- arms (small, sleeved) and coral staff
  const aLook = { upper: M.robe, fore: M.robe, hand: M.skin, w: [3, 3, 2.8, 3.6, 3.4], handR: 1.6, cuff: M.frill };
  const arms = (['R', 'L'] as const).map((side) => arm(c, B, side, aLook));
  const Dd = vn(v3(p, 'st'));
  const sTop = va(B.hR, vm(Dd, 12)), sFoot = va(B.hR, vm(Dd, -9));
  {
    const sz = arms[0].az + (zOf(c, B.hR) > tz ? 0.3 : -0.4);
    const CR = c.L('coral', M.coral, sz, { form: 'cyl' });
    P.stroke(CR, [c.pr(sFoot), c.pr(B.hR), c.pr(sTop)], [1.4, 1.8, 1.6]);
    // coral branches cradling the pearl
    const tq = c.pr(sTop);
    P.stroke(CR, [c.pr(va(sTop, vm(Dd, -3))), add2(tq, { x: -3, y: -2 }), add2(tq, { x: -3.6, y: -4 })], [1.4, 1.1, 0.6]);
    P.stroke(CR, [c.pr(va(sTop, vm(Dd, -3))), add2(tq, { x: 3, y: -1.5 }), add2(tq, { x: 3.4, y: -4 })], [1.4, 1.1, 0.6]);
    const PE = c.L('pearl', M.pearl, sz + 0.05, { form: 'metal', sep: true });
    P.ellipse(PE, add2(tq, { x: 0, y: -2.6 }), 2.2, 2.2);
    if (n(p, 'orb') > 0.3 || n(p, 'glow') > 0.3) {
      const OG = c.L('pearlGlow', M.glow, sz + 0.1, { form: 'glow', noInk: true, noLine: true, noCast: true });
      const o = Math.max(n(p, 'orb'), n(p, 'glow'));
      P.ellipse(OG, add2(tq, { x: 0, y: -2.6 }), 1.2 + o * 1.4, 1.2 + o * 1.4);
    }
  }

  // ---------------------------------------------------------------- face under the bell
  const hz = zOf(c, Fh.o) + 1;
  const hf = facing(c, Fh.z);
  const HE = c.L('headBack', M.robe, hz - 0.8, { form: 'round' });
  volume(c, HE, [ring(Fh, -4.4, 4.6, 4.4, 12, -0.4), ring(Fh, -1, 5.8, 5.6, 12, -0.6)]);
  if (hf > -0.1) {
    const FA = c.L('face', M.skin, hz - 0.2, { form: 'round', shade: 0.7 });
    const pts: V3[] = [];
    for (let i = -4; i <= 4; i++) for (const el of [-0.2, -0.75, -1.15]) { const a = (i / 4) * 1.15; pts.push(at(Fh, Math.sin(a) * 5.4 * Math.cos(el), Math.sin(el) * 5.6, Math.cos(a) * 5.2 * Math.cos(el))); }
    const vis = pts.filter((q) => facing(c, vs(q, Fh.o)) > 0.02);
    if (vis.length > 2) P.blob(FA, vis.map((q) => c.pr(q)).sort((a, b) => Math.atan2(a.y - c.pr(Fh.o).y, a.x - c.pr(Fh.o).x) - Math.atan2(b.y - c.pr(Fh.o).y, b.x - c.pr(Fh.o).x)));
    const EY = c.L('eyes', M.eye, hz - 0.15, { form: 'flat', noLine: true, clip: FA });
    const closed = n(p, 'blink') > 0.5;
    for (const sx of [-1, 1]) {
      const e3 = at(Fh, sx * 2.2, -1.8, 5.2);
      if (facing(c, vs(e3, Fh.o)) < 0.15) continue;
      const q = c.pr(e3);
      if (closed) { P.dot(EY, q.x - 1, q.y, 0); P.dot(EY, q.x, q.y + 1, 0); P.dot(EY, q.x + 1, q.y, 0); }
      else { P.dot(EY, q.x, q.y, 0); P.dot(EY, q.x, q.y + 1, 3); P.dot(EY, q.x + 1, q.y, 0); P.dot(EY, q.x + 1, q.y + 1, 3); }
      const BL = c.L('blush', { ramp: tones('#f0a0c0', '#f0a0c0', '#f0a0c0', '#f0a0c0', '#f0a0c0', '#f0a0c0') }, hz - 0.14, { form: 'flat', noLine: true, clip: FA });
      P.dot(BL, q.x + sx * 1, q.y + 2.4, 3);
    }
    const mq = c.pr(at(Fh, 0, -4.2, 5));
    P.dot(EY, mq.x, mq.y, 1);
  }

  // ---------------------------------------------------------------- the jellyfish bell
  const bs = 1 + pulse * 0.08;
  const BF = { o: at(Fh, 0, 0.6, -0.4), x: vm(Fh.x, bs * 1.05), y: vm(Fh.y, 1 + pulse * 0.1 - 0.05), z: vm(Fh.z, bs) };
  const bz = hz + 0.3;
  const BE = c.L('bell', M.bell, bz, { form: 'round', shade: 0.8 });
  volume(c, BE, [ring(BF, 0, 8.4, 8.2, 18), ring(BF, 3.4, 7.8, 7.6, 18), ring(BF, 6.4, 6, 5.8, 14), ring(BF, 8.4, 3, 3, 10)]);
  // inner glowing organ (four-leaf pattern) through the translucent top
  {
    const IN = c.L('bellIn', M.bellIn, bz + 0.02, { form: 'glow', noInk: true, noLine: true, clip: BE, noCast: true });
    const cq = c.pr(at(BF, 0, 5.4, 0));
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * Math.PI * 2 + c.d * 0.4;
      P.ellipse(IN, add2(cq, { x: Math.cos(a) * 2.4, y: Math.sin(a) * 1.4 }), 1.6, 1.1);
    }
    // radial canals
    const CA = c.L('canals', M.bell, bz + 0.03, { form: 'flat', noLine: true, clip: BE });
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      const e = at(BF, Math.cos(a) * 8, 0.3, Math.sin(a) * 7.8);
      if (zOf(c, e) < zOf(c, BF.o) - 1) continue;
      P.line(CA, cq, c.pr(e), 4);
    }
  }
  // the frilled rim: scallops along the visible bottom edge
  {
    const RM = c.L('bellRim', M.frill, bz + 0.05, { form: 'round', sep: true });
    const rim = ring(BF, -0.2, 8.6, 8.4, 22);
    const mid = zOf(c, BF.o);
    rim.forEach((q, i) => {
      if (zOf(c, q) < mid - 0.8) return;
      const pq = c.pr(q);
      P.ellipse(RM, add2(pq, { x: 0, y: 0.6 + (i % 2) * 0.6 }), 1.6, 1.3);
    });
  }

  // ---------------------------------------------------------------- bubbles and casting light
  {
    const BU = c.L('bubbles', M.bubble, hz + 2, { form: 'flat', noLine: false, noCast: true });
    for (let i = 0; i < 4; i++) {
      const ph = (c.t * (c.anim === 'idle' ? 1 : 2) + i / 4) % 1;
      const o: V3 = [Math.sin(i * 2.4) * 12, 6 + ph * 34, Math.cos(i * 2.4) * 8];
      const q = c.pr(o);
      const r = 0.8 + (i % 2) * 0.6;
      P.ellipse(BU, q, r, r);
      P.dot(BU, q.x - 0.5, q.y - 0.5, 5);
    }
  }
  if (n(p, 'glow') > 0.3) {
    const GL = c.L('notes', M.glow, hz + 3, { form: 'glow', noInk: true, noLine: true, noCast: true });
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + c.t * 4;
      const r = 10 + spread * 8;
      const q = c.pr(va(Fc.o, [Math.cos(a) * r, 4 + Math.sin(c.t * 9 + i) * 3, Math.sin(a) * r]));
      P.dot(GL, q.x, q.y, i % 2 ? 4 : 3);
    }
  }
  restore();
  void vlerp;
  return { head: S(Fh.o), chest: S(Fc.o), handR: S(B.hR), handL: S(B.hL), tip: S(va(sTop, [0, 2.6, 0])), orb: S(va(sTop, [0, 2.6, 0])) };
}

// ------------------------------------------------------------------ rig sketch (shared humanoid rig motion, drawn over)
const SK: SketchOpts = { rig: SRC.BODY, fit: (q) => body({ ...base, ...q }, D), arm: D.upper + D.fore, leg: D.thigh + D.shin + D.ank, K: 31.6, map: { wpn: 'st', supernova: 'spread' } };
const RG = SRC.ANIMS;
const pl = (t: number, p: Pose): Pose => ({ pulse: Math.max(0, Math.sin(t * Math.PI * 2 * (RG.idle.dur > 0 ? 1 : 1))) * 0.8 + ((p.glow as number) ?? 0), orb: p.glow, spread: (p.spread as number) ?? 0 });
const rs = (an: string, extra?: (t: number, p: Pose) => Pose) => {
  const R = RG[an];
  return { frames: R.frames, loop: R.loop, dur: R.dur, sample: sketch(base, R.pose, SK, extra) };
};
const A: Record<string, AnimSpec> = {
  idle: rs('idle', pl),
  run: rs('run', (t, p) => ({ ...pl(t, p), stream: 1 })),
  attack: rs('attack', pl),
  cast: rs('cast', pl),
  special: rs('special', pl),
  hit: rs('hit', (t, p) => ({ ...pl(t, p), blink: 0 })),
  death: rs('death', pl),
  victory: rs('victory', pl),
};
const H: Hero2 = {
  id: 'lumi', W: 104, H: 120, ax: 52, ay: 104, stride: 1 / (2 * SRC.STRIDE * SK.K), bust: 56, scale: 1.18,
  anims: A,

  draw,
};
export default H;
