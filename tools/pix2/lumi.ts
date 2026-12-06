/**
 * Lumi, the Tide Lantern — Arcanist / Oracle, cost 5.
 * A small floating sage crowned by a glowing jellyfish bell: a calm face
 * under the bell's frilled rim, a robe of pale frills that dissolves into
 * trailing tentacles, a coral staff cradling a pearl, and bubbles drifting
 * up around her. She never touches the ground.
 */
import { sketch, type SketchOpts } from './sketch';
import * as SRC from '../pix/astra';
import type { AnimSpec } from './hero';
import type { Hero2, Ctx } from './hero';
import { type Mat, add2 } from './paint';
import { ramp, tones } from './color';
import { type Pose, type V3, va, vs, vm, vn, vlerp } from './pose';
import { at, ring, volume, facing } from './kit';
import { body, squash, zOf, arm, n, v3, type Dims } from './human';
import { swapMats, mats } from './skin';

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

// ------------------------------------------------------------------ skins
// coral: Coral Bloom (epic) - a sunset coral bell crowned with branching coral, anemone frills, a starfish pin, a fan-coral staff with a conch
// abyss: Abyssal Lantern (legendary) - a deep-sea bell ringed with bioluminescent spots and fanged rim, an angler lure arching over her head, nine long glowing tentacles, a caged lantern staff and little lantern fish
let SKIN = '';
const MX = mats({
  branch: { ramp: ramp('#ff7a5a', { shift: 10, cool: 350 }), form: 'cyl' } as Mat,
  star: { ramp: ramp('#ffb03a', { shift: 10 }), form: 'round' } as Mat,
  conch: { ramp: ramp('#f4d8c0', { shift: 8, cool: 20 }), form: 'round' } as Mat,
  fan: { ramp: ramp('#c8386a', { shift: 9, cool: 330 }), form: 'flat' } as Mat,
  lure: { ramp: tones('#4ac850', '#7ae060', '#a8f07a', '#d0ffa8', '#f0ffe0', '#ffffff'), form: 'glow', emis: 1 } as Mat,
  stalk: { ramp: tones('#0a1020', '#141e38', '#223058', '#38487a', '#5a6aa0', '#8a9ac8'), form: 'cyl' } as Mat,
  fang: { ramp: ramp('#e8e4d8', { shift: 6 }), form: 'round' } as Mat,
  cage: { ramp: ramp('#3a4458', { shift: 6, spread: 1.3 }), form: 'metal' } as Mat,
}, INK);
const SWAPS: Record<string, Record<string, Mat>> = {
  coral: {
    bell: { ramp: tones('#b8384a', '#e05a5a', '#f8886a', '#ffb890', '#ffe4cc', '#ffffff') },
    bellIn: { ramp: tones('#e0a020', '#f8c040', '#ffe070', '#fff4b0', '#ffffff', '#ffffff'), form: 'glow', emis: 0.8 },
    frill: { ramp: tones('#c85a6a', '#f08a8a', '#ffb8a8', '#ffe0d0', '#ffffff', '#ffffff') },
    robe: { ramp: ramp('#2a8a90', { shift: 10, cool: 190, spread: 1.1 }) },
    tent: { ramp: tones('#c84a4a', '#f07a5a', '#ffa880', '#ffd0b0', '#fff0e4', '#ffffff') },
    coral: { ramp: ramp('#c8386a', { shift: 10, cool: 330 }) },
    pearl: { ramp: tones('#c0a080', '#e4ccb0', '#f8ecdc', '#ffffff', '#ffffff', '#ffffff'), form: 'metal' },
    glow: { ramp: tones('#e8a020', '#f8c040', '#ffe070', '#fff4b0', '#ffffff', '#ffffff'), form: 'glow', emis: 1 },
  },
  abyss: {
    bell: { ramp: tones('#060814', '#0e1428', '#1a2444', '#2a3a66', '#46609a', '#7a9ad0') },
    bellIn: { ramp: tones('#2a8a30', '#4ac850', '#8af07a', '#c8ffb0', '#f0ffe8', '#ffffff'), form: 'glow', emis: 1 },
    frill: { ramp: tones('#1a1438', '#2e2660', '#4a3e8a', '#7468b8', '#a8a0e0', '#e0dcff') },
    robe: { ramp: tones('#06060e', '#0c0e1e', '#181c36', '#262c50', '#3c4678', '#6a78b0') },
    tent: { ramp: tones('#0a0c1a', '#161c36', '#243058', '#384a80', '#5a70b0', '#9ab0e8') },
    coral: { ramp: ramp('#2a3448', { shift: 6, spread: 1.3 }), form: 'metal' },
    pearl: { ramp: tones('#4ac850', '#8af07a', '#c8ffb0', '#f0ffe8', '#ffffff', '#ffffff'), form: 'glow', emis: 1 },
    glow: { ramp: tones('#4ac850', '#8af07a', '#b8ff9a', '#e0ffd0', '#f8fff0', '#ffffff'), form: 'glow', emis: 1 },
    skin: { ramp: ramp('#c8d4e8', { shift: 8, cool: 230, spread: 0.8 }) },
    eye: { ramp: tones('#0a1020', '#0a1020', '#1a2040', '#8af07a', '#ffffff', '#ffffff'), form: 'flat' },
    bubble: { ramp: tones('#2a4a6a', '#3a6a8a', '#5a8aaa', '#8ab8d0', '#c8e8f8', '#ffffff'), form: 'flat' },
  },
};

const D: Dims = { shin: 7, thigh: 7, upper: 6.6, fore: 6.6, ank: 2, hipW: 2.6, shW: 4.8, chest: 8.4, head: 12.4, hs: 1.12 };

const base: Pose = {
  pel: [0, 24, 0], yaw: -6, lean: 2, roll: 0, hYaw: 4, hTilt: 4, hRoll: 0,
  fR: [-2, 16, 0], fL: [2, 16, 0], tR: 0, tL: 0,
  hR: [-6, 27, 5], hL: [5, 25, 4],
  st: [0.1, 1, 0.1], sq: 1, blink: 1, pulse: 0, glow: 0, stream: 0, spread: 0, orb: 0,
};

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
  const NT = SKIN === 'abyss' ? 9 : 7;
  for (let i = 0; i < NT; i++) {
    const a = (i / NT) * Math.PI * 2 + 0.3;
    const root = at(Fp, Math.cos(a) * 3.4, -3, Math.sin(a) * 3);
    const out = [Math.cos(a) * spread * 1.2, -1 + spread * 0.6, Math.sin(a) * spread * 1.2 - stream * 1.4] as V3;
    const len = (15 + (i % 3) * 3 + spread * 4) * (SKIN === 'abyss' ? 1.3 : 1);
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
    P.stroke(L, T.pts.map((q) => c.pr(q)), SKIN === 'abyss' ? [2.2, 2, 1.7, 1.4, 1.1, 0.9, 0.6] : [2, 1.8, 1.5, 1.2, 0.9, 0.7, 0.4]);
    const GL = c.L('tentGlow' + i, M.glow, T.z - 0.99, { form: 'glow', noInk: true, noLine: true, noCast: true, clip: SKIN === 'abyss' ? undefined : L });
    const k = (Math.floor(c.t * 12) + i) % 6;
    const q = c.pr(T.pts[k + 1]);
    P.dot(GL, q.x, q.y, 3);
    if (SKIN === 'abyss') {
      // bioluminescent beads down each tentacle and a bright tip
      for (const j of [2, 4]) { const b = c.pr(T.pts[j]); P.dot(GL, b.x, b.y, 2); }
      P.ellipse(GL, c.pr(T.pts[6]), 1.1, 1.1);
    }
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
    if (SKIN === 'coral') {
      // a sea fan spread behind the pearl, and a conch hanging from the staff
      const FN = c.L('seaFan', MX.fan, sz - 0.05, { form: 'flat' });
      const fc = add2(tq, { x: 0, y: -4 });
      const fp: { x: number; y: number }[] = [];
      for (let k = 0; k <= 10; k++) { const a = Math.PI * (1.05 + k * 0.09); fp.push(add2(fc, { x: Math.cos(a) * 8.5, y: Math.sin(a) * 7.5 + 2 })); }
      P.blob(FN, [add2(fc, { x: 0, y: 3 }), ...fp]);
      for (let k = 0; k <= 6; k++) { const a = Math.PI * (1.1 + k * 0.13); P.line(FN, add2(fc, { x: 0, y: 3 }), add2(fc, { x: Math.cos(a) * 7.5, y: Math.sin(a) * 6.5 + 2 }), 4); }
      const CN = c.L('conch', MX.conch, sz + 0.06, { form: 'round', sep: true });
      const cq = c.pr(va(B.hR, vm(Dd, 4)));
      const sw = Math.sin(t2) * 1;
      P.stroke(CN, [add2(cq, { x: 1.6, y: 0 }), add2(cq, { x: 2 + sw, y: 3 })], 0.4);
      P.blob(CN, [add2(cq, { x: 0 + sw, y: 3 }), add2(cq, { x: 4 + sw, y: 3.4 }), add2(cq, { x: 3 + sw, y: 7 }), add2(cq, { x: 1.4 + sw, y: 8.6 })]);
    }
    if (SKIN === 'abyss') {
      // a caged lantern instead of the pearl's coral cradle
      const CG = c.L('cage', MX.cage, sz + 0.07, { form: 'metal', sep: true });
      const lc = add2(tq, { x: 0, y: -2.6 });
      P.stroke(CG, [add2(lc, { x: -3.2, y: 2.4 }), add2(lc, { x: -3.6, y: -1 }), add2(lc, { x: 0, y: -4.4 }), add2(lc, { x: 3.6, y: -1 }), add2(lc, { x: 3.2, y: 2.4 })], 0.7);
      P.stroke(CG, [add2(lc, { x: 0, y: -4.4 }), add2(lc, { x: 0, y: 3 })], 0.6);
      P.stroke(CG, [add2(lc, { x: -3.6, y: 2.8 }), add2(lc, { x: 3.6, y: 2.8 })], 0.9);
      P.ellipse(CG, add2(lc, { x: 0, y: -5.4 }), 1.2, 1);
    }
    P.stroke(CR, [c.pr(va(sTop, vm(Dd, -3))), add2(tq, { x: -3, y: -2 }), add2(tq, { x: -3.6, y: -4 })], [1.4, 1.1, 0.6]);
    P.stroke(CR, [c.pr(va(sTop, vm(Dd, -3))), add2(tq, { x: 3, y: -1.5 }), add2(tq, { x: 3.4, y: -4 })], [1.4, 1.1, 0.6]);
    const PE = c.L('pearl', M.pearl, sz + 0.05, { form: 'metal', sep: true });
    P.ellipse(PE, add2(tq, { x: 0, y: -2.6 }), 2.2, 2.2);
    if (SKIN === 'abyss' || n(p, 'orb') > 0.3 || n(p, 'glow') > 0.3) {
      const OG = c.L('pearlGlow', M.glow, sz + 0.1, { form: 'glow', noInk: true, noLine: true, noCast: true });
      const o = Math.max(n(p, 'orb'), n(p, 'glow'), SKIN === 'abyss' ? 0.4 + Math.sin(t2) * 0.2 : 0);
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
    // (face)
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
  if (SKIN === 'abyss') {
    // the bell grows taller and flatter-topped like a deep-sea helmet
    volume(c, BE, [ring(BF, 0, 9, 8.8, 18), ring(BF, 3.4, 8.4, 8.2, 18), ring(BF, 7, 6.6, 6.4, 14), ring(BF, 9.4, 3.6, 3.6, 10)]);
  } else volume(c, BE, [ring(BF, 0, 8.4, 8.2, 18), ring(BF, 3.4, 7.8, 7.6, 18), ring(BF, 6.4, 6, 5.8, 14), ring(BF, 8.4, 3, 3, 10)]);
  if (SKIN === 'coral') {
    // branching coral growing out of the crown of the bell, swaying a little
    const sw = Math.sin(t2) * 0.5;
    const tree = (sx: number, h: number, lean: number, zz: number) => {
      const b0 = at(BF, sx * 2.6, 6.4, zz), b1 = at(BF, sx * (4 + lean) + sw, 6.4 + h * 0.55, zz), b2 = at(BF, sx * (5.4 + lean * 1.6) + sw * 1.6, 6.4 + h, zz - 0.5);
      const Z = Math.max(bz + 0.06, zOf(c, b1) + 0.2);
      const L = c.L('cbranch' + sx + h, MX.branch, zOf(c, b1) < zOf(c, BF.o) - 1 ? bz - 0.3 : Z, { form: 'cyl' });
      P.stroke(L, [c.pr(b0), c.pr(b1), c.pr(b2)], [2, 1.6, 1]);
      const m = c.pr(b1);
      const t = c.pr(b2);
      P.stroke(L, [m, add2(m, { x: sx * -2.4, y: -3.4 }), add2(m, { x: sx * -2.8, y: -5.2 })], [1.3, 1, 0.7]);
      P.stroke(L, [add2(m, { x: sx * 0.8, y: -1.6 }), add2(m, { x: sx * 3.4, y: -2.6 })], [1, 0.7]);
      P.ellipse(L, t, 1.2, 1.2);
      P.ellipse(L, add2(m, { x: sx * -2.8, y: -5.2 }), 1, 1);
    };
    tree(-1, 9, 0.4, 1.2); tree(1, 11, 0.8, 0.4); tree(-1, 7, 1.6, -2.6); tree(1, 6, 0.2, -3);
  }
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
  if (SKIN === 'abyss') {
    // a ring of bioluminescent spots around the bell
    const SPT = c.L('bellSpots', M.glow, bz + 0.04, { form: 'glow', noInk: true, noLine: true, clip: BE, noCast: true });
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI * 2 + c.t * 0.6;
      const e = at(BF, Math.cos(a) * 8.1, 2.4, Math.sin(a) * 7.9);
      if (zOf(c, e) < zOf(c, BF.o) - 0.5) continue;
      const on = (k + Math.floor(c.t * 8)) % 3 !== 0;
      P.ellipse(SPT, c.pr(e), on ? 1.1 : 0.6, on ? 1.1 : 0.6);
    }
    for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2 + 0.5; const e = at(BF, Math.cos(a) * 5.2, 6.8, Math.sin(a) * 5); if (zOf(c, e) < zOf(c, BF.o)) continue; const q = c.pr(e); P.dot(SPT, q.x, q.y, 4); }
    // fangs hanging from the rim
    const FG = c.L('fangs', MX.fang, bz + 0.06, { form: 'round' });
    const rim = ring(BF, -0.2, 9.1, 8.9, 16);
    const mid = zOf(c, BF.o);
    rim.forEach((q, i) => {
      if (zOf(c, q) < mid - 0.8 || i % 2) return;
      const pq = c.pr(q);
      P.poly(FG, [add2(pq, { x: -1.2, y: 0 }), add2(pq, { x: 1.2, y: 0 }), add2(pq, { x: 0, y: 3.6 })]);
    });
    // the angler lure: a stalk from the crown arching forward over her face
    const sway = Math.sin(t2) * 0.8;
    const lp = [at(BF, 0, 9, -1.6), at(BF, 1.4, 14.6, -0.4), at(BF, 4.4 + sway, 16.6, 2.4), at(BF, 8 + sway * 1.4, 14.6, 4.4), at(BF, 9.6 + sway * 1.6, 11, 5)];
    const lz = Math.max(bz + 0.1, zOf(c, lp[3]) + 0.4);
    const ST = c.L('lureStalk', MX.stalk, zOf(c, lp[3]) < zOf(c, BF.o) - 1 ? bz - 0.4 : lz, { form: 'cyl' });
    P.stroke(ST, lp.map((q) => c.pr(q)), [1.8, 1.4, 1.1, 0.9, 0.8]);
    const LU = c.L('lure', MX.lure, (zOf(c, lp[3]) < zOf(c, BF.o) - 1 ? bz - 0.4 : lz) + 0.02, { form: 'glow', noInk: true, noLine: true, noCast: true });
    const lq = c.pr(lp[4]);
    const pr2 = 1.6 + Math.sin(t2 * 2) * 0.25 + pulse * 0.4;
    P.ellipse(LU, add2(lq, { x: 0, y: 1.4 }), pr2, pr2 * 1.15);
  }
  // the frilled rim: scallops along the visible bottom edge
  if (SKIN !== 'abyss') {
    const RM = c.L('bellRim', M.frill, bz + 0.05, { form: 'round', sep: true });
    const rim = ring(BF, -0.2, 8.6, 8.4, 22);
    const mid = zOf(c, BF.o);
    rim.forEach((q, i) => {
      if (zOf(c, q) < mid - 0.8) return;
      const pq = c.pr(q);
      if (SKIN === 'coral') P.ellipse(RM, add2(pq, { x: 0, y: 1 + (i % 2) * 1.2 }), 2, 1.8);
      else P.ellipse(RM, add2(pq, { x: 0, y: 0.6 + (i % 2) * 0.6 }), 1.6, 1.3);
    });
  }

  if (SKIN === 'coral') {
    // a starfish pinned to the side of the bell
    const sp = at(BF, 5.4, 3.4, 5.4);
    if (zOf(c, sp) > zOf(c, BF.o) - 0.5) {
      const SF = c.L('starfish', MX.star, bz + 0.08, { form: 'round', sep: true });
      const q = c.pr(sp);
      for (let k = 0; k < 5; k++) { const a = -Math.PI / 2 + (k / 5) * Math.PI * 2 + 0.2; P.stroke(SF, [q, add2(q, { x: Math.cos(a) * 3.4, y: Math.sin(a) * 3.4 })], [1.4, 0.5]); }
    }
    // anemone tufts on the robe
    const AN = c.L('anemone', MX.branch, tz + 0.2, { form: 'round', sep: true });
    for (const [x, y] of [[-3.6, -2], [3.4, 0.6]] as const) {
      const e = at(Fp, x, y, 4.4);
      if (zOf(c, e) < tz - 0.5) continue;
      const q = c.pr(e);
      for (let k = 0; k < 5; k++) { const a = -Math.PI * (0.15 + k * 0.17); P.stroke(AN, [q, add2(q, { x: Math.cos(a) * 2.6, y: Math.sin(a) * 2.6 + Math.sin(t2 + k) * 0.4 })], [0.9, 0.5]); }
    }
  }
  if (SKIN === 'abyss') {
    // little lantern fish circling her
    for (let i = 0; i < 3; i++) {
      const a = c.t * Math.PI * 2 + (i / 3) * Math.PI * 2;
      const o = va(Fc.o, [Math.cos(a) * 13, 2 + i * 5 + Math.sin(a * 2) * 1.5, Math.sin(a) * 10]);
      const z = zOf(c, o);
      const FI = c.L('fish' + i, M.tent, z, { form: 'round', noCast: true });
      const q = c.pr(o);
      const dir = c.pr(va(o, [-Math.sin(a), 0, Math.cos(a)])).x - q.x >= 0 ? 1 : -1;
      P.ellipse(FI, q, 2, 1.2);
      P.poly(FI, [add2(q, { x: -dir * 1.6, y: 0 }), add2(q, { x: -dir * 3.6, y: -1.6 }), add2(q, { x: -dir * 3.6, y: 1.6 })]);
      const FG = c.L('fishGlow' + i, M.glow, z + 0.01, { form: 'glow', noInk: true, noLine: true, noCast: true });
      P.dot(FG, q.x + dir * 1, q.y - 0.5, 4);
      P.dot(FG, q.x - dir * 0.5, q.y + 0.5, 2);
    }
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
  skins: ['coral', 'abyss'],
  skin: (id) => { SKIN = id; swapMats(M, SWAPS[id], INK); },
};
export default H;
