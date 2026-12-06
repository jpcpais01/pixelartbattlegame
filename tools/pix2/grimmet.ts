/**
 * Grimmet, the Runeforged — Ironclad / Arcanist, cost 4.
 * A hulking golem of carved slate blocks: a furnace heart behind an iron
 * grille, glowing teal rune seams, a small head sunk between moss-covered
 * boulder shoulders with one ember eye slit, huge stone fists and three rune
 * stones that orbit him.
 */
import { sketch, type SketchOpts } from './sketch';
import * as SRC from '../pix/glim';
import type { AnimSpec } from './hero';
import type { Hero2, Ctx } from './hero';
import { type Mat, add2, lerp2 } from './paint';
import { ramp, tones } from './color';
import { type Pose, type V3, va, vs, vm, vn, vlerp } from './pose';
import { at, ring, volume, facing, limb } from './kit';
import { body, squash, zOf, n, type Dims } from './human';
import { swapMats, mats } from './skin';

const M = {
  stone: { ramp: ramp('#6c7488', { shift: 8, cool: 230, spread: 1.15 }) } as Mat,
  stone2: { ramp: ramp('#5a6070', { shift: 8, cool: 220, spread: 1.2 }) } as Mat,
  moss: { ramp: ramp('#5c8a3a', { shift: 10, cool: 120 }) } as Mat,
  iron: { ramp: ramp('#3a3a46', { shift: 6, spread: 1.3 }), form: 'metal' } as Mat,
  brass: { ramp: ramp('#c8963a', { shift: 10, cool: 20 }), form: 'metal' } as Mat,
  rune: { ramp: tones('#1a8a8a', '#2ac8c0', '#5af0e0', '#a8fff4', '#e8fffc', '#ffffff'), form: 'glow', emis: 1 } as Mat,
  fire: { ramp: tones('#c83a10', '#f06a1a', '#ffa83a', '#ffd870', '#fff4c8', '#ffffff'), form: 'glow', emis: 1 } as Mat,
  crys: { ramp: tones('#1a5a7a', '#2a8aa8', '#4ac8d8', '#8af0f0', '#d8fffc', '#ffffff'), form: 'metal', emis: 0.5 } as Mat,
  smear: { ramp: tones('#5a6070', '#8a92a8', '#b8c0d4', '#dce2ee', '#f2f4fa', '#ffffff'), form: 'flat', ink: [50, 54, 70] } as Mat,
};
const INK: [number, number, number] = [22, 22, 32];
for (const m of Object.values(M)) if (!m.ink) m.ink = [0, 1, 2].map((i) => Math.round(m.ramp[0][i] * 0.5 + INK[i] * 0.5)) as [number, number, number];

// ------------------------------------------------------------------ skins
// grove: Mossback Grove (epic) - overgrown with moss, a little tree growing from one shoulder, red-capped mushrooms on the other, leaf orbit
// obsidian: Obsidian Titan (legendary) - black volcanic glass split by magma, a crown and pauldrons of obsidian spires, molten orbiting rocks
let SKIN = '';
const MX = mats({
  bark: { ramp: ramp('#6a4a32', { shift: 8 }), form: 'cyl' } as Mat,
  leaf: { ramp: ramp('#5aa848', { shift: 10, cool: 130 }), form: 'round' } as Mat,
  cap: { ramp: ramp('#d0382e', { shift: 9, cool: 330 }), form: 'round' } as Mat,
  stalk: { ramp: ramp('#e8dcc0', { shift: 6 }), form: 'round' } as Mat,
  glass: { ramp: tones('#08060c', '#14101c', '#241e30', '#3a3050', '#6a5a8a', '#c8a0ff'), form: 'metal' } as Mat,
}, INK);
const SWAPS: Record<string, Record<string, Mat>> = {
  grove: {
    stone: { ramp: ramp('#6e7a68', { shift: 8, cool: 140, spread: 1.15 }) },
    stone2: { ramp: ramp('#5a6656', { shift: 8, cool: 140, spread: 1.2 }) },
    moss: { ramp: ramp('#58a03a', { shift: 10, cool: 120 }) },
    iron: { ramp: ramp('#4a3a2a', { shift: 6, spread: 1.3 }) },
    brass: { ramp: ramp('#8a6a3a', { shift: 8 }), form: 'metal' },
    rune: { ramp: tones('#3a8a2a', '#5ac83a', '#8af05a', '#c8ffa0', '#f0ffe0', '#ffffff'), form: 'glow', emis: 1 },
    fire: { ramp: tones('#a87a10', '#d8a82a', '#f0d04a', '#fff08a', '#fffcd0', '#ffffff'), form: 'glow', emis: 1 },
  },
  obsidian: {
    stone: { ramp: tones('#0e0c14', '#1e1a28', '#2e2a3c', '#44405a', '#6c6890', '#a8a4d0'), form: 'metal' },
    stone2: { ramp: tones('#0a080e', '#16131e', '#24202e', '#363248', '#565274', '#8a86b0'), form: 'metal' },
    moss: { ramp: tones('#c83a10', '#f06a1a', '#ffa83a', '#ffd870', '#fff4c8', '#ffffff'), form: 'glow', emis: 1 },
    iron: { ramp: ramp('#2a2026', { shift: 6, spread: 1.3 }), form: 'metal' },
    brass: { ramp: ramp('#c8602a', { shift: 10 }), form: 'metal' },
    rune: { ramp: tones('#c83a10', '#f06a1a', '#ffa83a', '#ffd870', '#fff4c8', '#ffffff'), form: 'glow', emis: 1 },
    fire: { ramp: tones('#f0a03a', '#ffd060', '#fff0a0', '#fffadc', '#ffffff', '#ffffff'), form: 'glow', emis: 1 },
    crys: { ramp: tones('#0e0c14', '#1e1a28', '#34304a', '#5a5478', '#9a94c0', '#e0dcff'), form: 'metal' },
    smear: { ramp: tones('#c83a10', '#f06a1a', '#ffa83a', '#ffd870', '#fff4c8', '#ffffff'), form: 'flat', ink: [120, 40, 20], emis: 0.6 },
  },
};

const D: Dims = { shin: 8.5, thigh: 8.5, upper: 9, fore: 9.5, ank: 2.6, hipW: 5, shW: 11, chest: 12, head: 14.5, hs: 1.15 };

const base: Pose = {
  pel: [0, 18.4, 0], yaw: -6, lean: 14, roll: 0, hYaw: 4, hTilt: 0, hRoll: 0,
  fR: [-6, 0, -1.5], fL: [6, 0, 2], tR: 0, tL: 0,
  hR: [-14, 10, 4], hL: [14, 10, 5],
  sq: 1, heart: 0.5, open: 0, eye: 1, glow: 0, sm: 0, orbit: 0,
};

function draw(c: Ctx) {
  const p = c.pose;
  const { S, restore } = squash(c, n(p, 'sq', 1));
  const B = body(p, D);
  const { Fp, Fc, Fh } = B;
  const P = c.P;
  const tz = zOf(c, Fc.o);
  const front = facing(c, Fc.z);
  const heart = n(p, 'heart'), glow = n(p, 'glow');

  // rune seams: short glowing lines carved across a stone layer
  const seams = (L: ReturnType<typeof c.L>, pts: V3[][], z: number, nm: string) => {
    const R = c.L(nm, M.rune, z + 0.02, { form: 'glow', noLine: true, noInk: true, clip: L, noCast: true });
    for (const s of pts) P.lines(R, s.map((q) => c.pr(q)), glow > 0.5 ? 4 : SKIN === 'obsidian' ? 3 : 2);
    // obsidian: the magma cracks are wide and bright
    if (SKIN === 'obsidian') for (const s of pts) P.lines(R, s.map((q) => add2(c.pr(q), { x: 1, y: 0 })), 2);
  };

  // ---------------------------------------------------------------- legs: stubby pillars with blocky feet
  for (const side of ['R', 'L'] as const) {
    const hip = side === 'R' ? B.hipR : B.hipL, knee = side === 'R' ? B.kneeR : B.kneeL, ank = side === 'R' ? B.ankR : B.ankL, foot = side === 'R' ? B.fR : B.fL;
    const lz = zOf(c, knee);
    const LG = c.L('leg' + side, M.stone2, lz, { form: 'round' });
    limb(c, LG, hip, knee, ank, [8, 8.4, 7.6, 7.8, 7.2]);
    const FT = c.L('foot' + side, M.stone, lz + 0.3, { form: 'round', sep: true });
    const fq = c.pr(va(foot, [0, 1.4, 1.8]));
    P.ellipse(FT, fq, 5.2, 3);
    const KN = c.L('knee' + side, M.stone, lz + 0.4, { form: 'round', sep: true });
    P.ellipse(KN, c.pr(knee), 3.6, 3.2);
  }

  // ---------------------------------------------------------------- torso boulder
  const TO = c.L('torso', M.stone, tz, { form: 'round' });
  volume(c, TO, [ring(Fp, 0, 7, 5.6), ring(Fc, -6, 10, 7.4), ring(Fc, 1, 13, 9), ring(Fc, 7, 12.4, 8.4), ring(Fc, 11, 7, 5)]);
  // blocky chips on the silhouette and plate cracks
  P.lines(TO, [c.pr(at(Fc, -10, 4, 6)), c.pr(at(Fc, -6, 3, 8)), c.pr(at(Fc, -5, -3, 7.6))], 1, true);
  P.lines(TO, [c.pr(at(Fc, 10, -2, 6)), c.pr(at(Fc, 6, -4, 7.6))], 1, true);
  const hc = at(Fc, 0, 2.5, 8.2);
  if (front > -0.1) {
    // the furnace heart: glowing core behind an iron grille, plates that part
    const op = n(p, 'open');
    const HR = c.L('heart', M.fire, tz + 0.3, { form: 'glow', noInk: true, noCast: true });
    const hq = c.pr(hc);
    const r = 3.4 + heart * 0.5 + op * 1.6;
    P.ellipse(HR, hq, r, r * 0.95);
    P.dot(HR, hq.x, hq.y, 5);
    P.ellipse(HR, hq, r * 0.5, r * 0.5);
    const GR = c.L('grille', M.iron, tz + 0.35, { form: 'metal', sep: true });
    if (op < 0.5) for (const dx of [-1.5, 1.5]) P.line(GR, add2(hq, { x: dx, y: -r + 1 }), add2(hq, { x: dx, y: r - 1 }), 2);
    const RIM = c.L('heartRim', M.brass, tz + 0.36, { form: 'metal', noLine: true });
    const pts = Array.from({ length: 20 }, (_, i) => { const a = (i / 20) * Math.PI * 2; return add2(hq, { x: Math.cos(a) * (r + 1), y: Math.sin(a) * (r + 1) * 0.95 }); });
    P.stroke(RIM, [...pts, pts[0]], 1.4, { cap: false });
    // chest plates sliding apart
    for (const sx of [-1, 1]) {
      const PL = c.L('plate' + sx, M.stone, tz + 0.4, { form: 'round', sep: true });
      const ox = sx * (3.4 + op * 3.4);
      P.poly(PL, [c.pr(at(Fc, ox, 8, 7.4)), c.pr(at(Fc, ox + sx * 6, 7, 6.6)), c.pr(at(Fc, ox + sx * 6.4, 4.5, 7.6)), c.pr(at(Fc, ox + sx * 0.5, 6, 8.4))]);
    }
    seams(TO, [[at(Fc, -8, 6, 6.6), at(Fc, -9, 0, 7.4), at(Fc, -6, -4, 7.4)], [at(Fc, 8, 5, 6.6), at(Fc, 9.5, -1, 7)], [at(Fc, -2, -3.5, 8.4), at(Fc, 2, -5, 8.2)]], tz, 'seamT');
  } else {
    // back: a vent stack with embers
    const vq = c.pr(at(Fc, 0, 6, -8.6));
    const VT = c.L('vent', M.iron, tz + 0.3, { form: 'metal', sep: true });
    for (const dx of [-3, 3]) P.stroke(VT, [add2(vq, { x: dx, y: 2 }), add2(vq, { x: dx, y: -6 })], 2.6);
    const EM = c.L('ember', M.fire, tz + 0.32, { form: 'glow', noInk: true, noLine: true, noCast: true });
    for (const dx of [-3, 3]) P.dot(EM, vq.x + dx, vq.y - 6 - ((c.f + dx) % 3), 3);
    seams(TO, [[at(Fc, -6, 8, -7), at(Fc, -2, 1, -8.6), at(Fc, -5, -5, -7.6)], [at(Fc, 7, 4, -7), at(Fc, 4, -3, -8.4)]], tz, 'seamB');
  }
  // belt of iron with brass rivets
  {
    const BE = c.L('belt', M.iron, tz + 0.5, { form: 'cyl', sep: true });
    const pts = ring(Fp, 1, 7.4, 6, 20);
    const mid = zOf(c, Fp.o);
    const vis = pts.filter((q) => zOf(c, q) >= mid - 0.4).map((q) => c.pr(q)).sort((a, b) => a.x - b.x);
    if (vis.length > 1) P.stroke(BE, vis, 2.6, { cap: false });
    const RV = c.L('rivets', M.brass, tz + 0.51, { form: 'flat', noLine: true, clip: BE });
    for (let i = 1; i < vis.length; i += 3) P.dot(RV, vis[i].x, vis[i].y, 4);
  }

  // ---------------------------------------------------------------- head: a small block sunk into the shoulders
  const hz = zOf(c, Fh.o) + 0.6;
  const HD = c.L('head', M.stone, hz, { form: 'round' });
  volume(c, HD, [ring(Fh, -4, 4.2, 4, 6), ring(Fh, -1, 5.2, 5, 6), ring(Fh, 3, 5.2, 5, 6), ring(Fh, 5.4, 3.6, 3.4, 6)]);
  const hf = facing(c, Fh.z);
  if (hf > 0) {
    const ey = n(p, 'eye');
    const EY = c.L('eye', M.fire, hz + 0.1, { form: 'glow', noInk: true, noLine: true, noCast: true, clip: HD });
    const a = c.pr(at(Fh, -2.8, 0.6, 4.8)), b = c.pr(at(Fh, 2.8, 0.6, 4.8));
    if (ey > 0.2) P.line(EY, a, b, ey > 1.1 ? 5 : 3);
    if (ey > 0.6) P.line(EY, add2(a, { x: 0, y: 1 }), add2(b, { x: 0, y: 1 }), 1);
    // brow ridge
    P.line(HD, c.pr(at(Fh, -4, 2.4, 4.4)), c.pr(at(Fh, 4, 2.4, 4.4)), 0, true);
  }
  if (SKIN === 'obsidian') {
    const CZ = hz + 0.15;
    const CR = c.L('crownSpires', MX.glass, CZ, { form: 'metal', sep: true });
    for (const [x, h, zz] of [[0, 13, 0], [-3.4, 9, 0.5], [3.4, 9, 0.5], [-5.6, 6, -0.5], [5.6, 6, -0.5]] as const) {
      const b0 = at(Fh, x, 4.4, zz), tip = at(Fh, x * 1.25, 4.4 + h, zz - 0.6);
      const q0 = c.pr(b0), q1 = c.pr(tip);
      P.poly(CR, [add2(q0, { x: -2.2, y: 0 }), q1, add2(q0, { x: 2.2, y: 0 })]);
      P.line(CR, lerp2(q0, q1, 0.2), lerp2(q0, q1, 0.8), 4, true);
    }
  }
  // a rune carved on the brow
  if (hf > 0.2) {
    const q = c.pr(at(Fh, 0, 3.6, 4));
    const RN = c.L('brow', M.rune, hz + 0.12, { form: 'glow', noInk: true, noLine: true, clip: HD, noCast: true });
    P.stamp(RN, ['.4.', '444', '.4.'], { '4': glow > 0.5 ? 4 : 2 }, q);
  }

  // ---------------------------------------------------------------- arms: boulder shoulders, stone forearms, giant fists
  const fistOf = (side: 'R' | 'L') => (side === 'R' ? B.hR : B.hL);
  for (const side of ['R', 'L'] as const) {
    const sx = side === 'R' ? -1 : 1;
    const sh = side === 'R' ? B.shR : B.shL, el = side === 'R' ? B.elR : B.elL, h = fistOf(side);
    const az = Math.max(zOf(c, el), zOf(c, h) - 0.5, zOf(c, sh) + 0.6);
    const UA = c.L('upper' + side, M.stone2, az, { form: 'round' });
    limb(c, UA, sh, el, vlerp(el, h, 0.2), [6, 6.4, 5.8, 5.8, 5.8]);
    const FA = c.L('fore' + side, M.stone, az + 0.1, { form: 'round', sep: true });
    limb(c, FA, vlerp(sh, el, 0.85), el, h, [6, 7, 8, 8.6, 8.4]);
    seams(FA, [[vlerp(el, h, 0.25), vlerp(el, h, 0.7)]], az + 0.1, 'seamA' + side);
    const BR = c.L('bracer' + side, M.iron, az + 0.2, { form: 'metal', sep: true });
    const b0 = c.pr(vlerp(el, h, 0.55)), b1 = c.pr(vlerp(el, h, 0.72));
    P.stroke(BR, [b0, b1], 9, { cap: false });
    const FI = c.L('fist' + side, M.stone, az + 0.3, { form: 'round', sep: true });
    const fq = c.pr(h);
    P.ellipse(FI, fq, 5.6, 5);
    // knuckle notches
    const kd = vn(vs(h, el));
    const kq = c.pr(va(h, vm(kd, 3)));
    for (const dx of [-2, 0, 2]) P.dot(FI, kq.x + dx, kq.y, 1, true);
    // the boulder shoulder with moss on top
    const SH = c.L('shoulder' + side, M.stone, Math.max(az, tz) + 0.5, { form: 'round', sep: true });
    const so = va(sh, [sx * 1.5, 2, 0]);
    volume(c, SH, [ring({ o: so, x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }, -3.4, 4.4, 4.4, 10), ring({ o: so, x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }, 0.5, 6.4, 6, 10), ring({ o: so, x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }, 3.6, 4.4, 4, 10)]);
    if (SKIN === 'obsidian') {
      // great obsidian spires bursting from both shoulders, magma at their roots
      const cz = Math.max(az, tz) + 0.53;
      const CR = c.L('spire' + side, MX.glass, cz, { form: 'metal', sep: true });
      for (const [dx, h, lean] of [[0, 19, 0.3], [-2.6, 13, -0.2], [2.8, 10, 0.75], [-4.4, 7, -0.6]] as const) {
        const b0 = va(so, [dx * -sx, 3, -0.5]);
        const tip = va(b0, [lean * h * -sx, h, -0.8]);
        const w = h > 12 ? 3.6 : 2.6;
        const q0 = c.pr(b0), q1 = c.pr(tip);
        P.poly(CR, [add2(q0, { x: -w, y: 0 }), add2(lerp2(q0, q1, 0.7), { x: -w * 0.8, y: 0 }), q1, add2(lerp2(q0, q1, 0.7), { x: w * 0.8, y: 0 }), add2(q0, { x: w, y: 0 })]);
        P.line(CR, lerp2(q0, q1, 0.15), lerp2(q0, q1, 0.85), 4, true);
        // a magma vein running up the spire
        P.line(c.L('spireVein' + side + dx, M.rune, cz + 0.005, { form: 'glow', noInk: true, noLine: true, noCast: true, clip: CR }), q0, lerp2(q0, q1, 0.45), 3);
      }
      const MG = c.L('magmaRoot' + side, M.moss, cz + 0.01, { form: 'glow', noInk: true, noLine: true, noCast: true });
      const mq = c.pr(va(so, [0, 3.4, 0]));
      P.ellipse(MG, mq, 4.4, 1.6);
    } else if (SKIN === 'grove' && side === 'L') {
      const MO = c.L('moss' + side, M.moss, Math.max(az, tz) + 0.52, { form: 'round', noLine: true, clip: SH });
      const mq = c.pr(va(so, [0, 4, 0]));
      P.ellipse(MO, mq, 6.4, 3.8);
      // a sapling: crooked trunk, two branches, a round leafy crown swaying
      const cz = Math.max(az, tz) + 0.55;
      const sway = c.frames > 1 ? Math.sin(c.t * Math.PI * 2) * 0.8 : 0;
      const t0 = va(so, [0, 4, 0]), t1 = va(t0, [1, 7, 0]), t2 = va(t1, [-0.5 + sway, 7, -0.5]);
      const TR = c.L('trunk', MX.bark, cz, { form: 'cyl' });
      P.stroke(TR, [c.pr(t0), c.pr(t1), c.pr(t2)], [3, 2.2, 1.6]);
      P.stroke(TR, [c.pr(t1), c.pr(va(t1, [4, 4, 0]))], [1.4, 0.8]);
      P.stroke(TR, [c.pr(vlerp(t0, t1, 0.6)), c.pr(va(t1, [-4, 2, 0]))], [1.2, 0.6]);
      const LF = c.L('canopy', MX.leaf, cz + 0.02, { form: 'round' });
      const cq = c.pr(va(t2, [0, 2, 0]));
      P.blob(LF, [add2(cq, { x: -8, y: 2 }), add2(cq, { x: -7, y: -4 }), add2(cq, { x: -2, y: -8 }), add2(cq, { x: 4, y: -7 }), add2(cq, { x: 8, y: -2 }), add2(cq, { x: 7, y: 3 }), add2(cq, { x: 1, y: 5 }), add2(cq, { x: -4, y: 5 })]);
      for (const [dx, dy] of [[-4, -2], [2, -4], [4, 1], [-1, 2], [-5, 2]] as [number, number][]) { P.dot(LF, cq.x + dx, cq.y + dy, 4, true); P.dot(LF, cq.x + dx + 1, cq.y + dy + 1, 2, true); }
      const L2 = c.L('canopy2', MX.leaf, cz + 0.01, { form: 'round' });
      const sq = c.pr(va(t1, [4.5, 4.5, 0]));
      P.ellipse(L2, sq, 3.6, 2.8);
    } else if (SKIN === 'grove') {
      const MO = c.L('moss' + side, M.moss, Math.max(az, tz) + 0.52, { form: 'round', noLine: true, clip: SH });
      const mq = c.pr(va(so, [0, 4, 0]));
      P.ellipse(MO, mq, 6, 3.4);
      // red-capped mushrooms
      const cz = Math.max(az, tz) + 0.55;
      for (const [dx, h, r] of [[-2, 5, 3.6], [2.6, 3.4, 2.6], [-5, 2.4, 2]] as const) {
        const b0 = va(so, [dx, 3.4, 0.5]);
        const top = va(b0, [0, h, 0]);
        const ST = c.L('stalk' + dx, MX.stalk, cz, { form: 'round', sep: true });
        P.stroke(ST, [c.pr(b0), c.pr(top)], [r * 0.6, r * 0.5]);
        const CP = c.L('cap' + dx, MX.cap, cz + 0.01, { form: 'round', sep: true });
        const tq = c.pr(top);
        P.blob(CP, [add2(tq, { x: -r * 1.3, y: 1 }), add2(tq, { x: -r, y: -r * 0.8 }), add2(tq, { x: 0, y: -r * 1.1 }), add2(tq, { x: r, y: -r * 0.8 }), add2(tq, { x: r * 1.3, y: 1 })]);
        P.dot(CP, tq.x - 1, tq.y - r * 0.6, 5); P.dot(CP, tq.x + 1, tq.y - 1, 5);
      }
    } else if (side === 'L') {
      const MO = c.L('moss' + side, M.moss, Math.max(az, tz) + 0.52, { form: 'round', noLine: true, clip: SH });
      const mq = c.pr(va(so, [0, 4, 0]));
      P.ellipse(MO, mq, 6, 3.4);
      for (const dx of [-4, -1, 2, 5]) P.dot(MO, mq.x + dx, mq.y + 3 + (dx & 1), 2);
    } else {
      // a cluster of rune crystals grown through the right shoulder
      const cz = Math.max(az, tz) + 0.53;
      const CR = c.L('crystal', M.crys, cz, { form: 'metal', sep: true });
      for (const [dx, h, lean] of [[-1.5, 9, -0.35], [1.5, 6.5, 0.25], [-3.6, 5, -0.7], [3, 4, 0.6]] as const) {
        const b0 = va(so, [dx, 3, -0.5]);
        const tip = va(b0, [lean * h, h, -0.8]);
        const w = h > 6 ? 2.4 : 1.8;
        const q0 = c.pr(b0), q1 = c.pr(tip);
        P.poly(CR, [add2(q0, { x: -w, y: 0 }), add2(lerp2(q0, q1, 0.8), { x: -w, y: 0 }), q1, add2(lerp2(q0, q1, 0.8), { x: w, y: 0 }), add2(q0, { x: w, y: 0 })]);
        P.line(CR, lerp2(q0, q1, 0.2), lerp2(q0, q1, 0.85), 5, true);
      }
    }
  }

  // ---------------------------------------------------------------- slam smear
  if (n(p, 'sm') > 0.5) {
    const L = c.L('smear', M.smear, Math.max(zOf(c, B.hR), zOf(c, B.hL)) + 1, { form: 'flat', base: 3, noCast: true });
    for (const side of ['R', 'L'] as const) {
      const T = [];
      for (let i = 0; i <= 6; i++) { const q = c.at(c.t - c.dt * 1.6 * (1 - i / 6)); const Bq = body(q, D); T.push(c.pr(side === 'R' ? Bq.hR : Bq.hL)); }
      P.stroke(L, T, (t: number) => 1 + t * 8);
    }
  }

  // ---------------------------------------------------------------- orbiting rune stones
  {
    const sp = c.anim === 'idle' || c.anim === 'run' ? c.t : c.t * 2;
    for (let i = 0; i < 3; i++) {
      const a = (sp + i / 3) * Math.PI * 2;
      const rad = 17 + glow * 4;
      const o = va(Fc.o, [Math.cos(a) * rad, 10 + Math.sin(a * 2 + i) * 2 + glow * 6, Math.sin(a) * rad * 0.9]);
      const q = c.pr(o);
      if (SKIN === 'grove') {
        // drifting leaves instead of rune stones
        const LF = c.L('orbLeaf' + i, MX.leaf, zOf(c, o) + 0.2, { form: 'round' });
        const r = a * 0.5;
        P.stroke(LF, [add2(q, { x: -Math.cos(r) * 3.4, y: -Math.sin(r) * 2 }), q, add2(q, { x: Math.cos(r) * 3.4, y: Math.sin(r) * 2 })], [0.6, 3, 0.6]);
        P.line(LF, add2(q, { x: -Math.cos(r) * 2.4, y: -Math.sin(r) * 1.4 }), add2(q, { x: Math.cos(r) * 2.4, y: Math.sin(r) * 1.4 }), 2, true);
        continue;
      }
      const RS = c.L('runestone' + i, M.stone, zOf(c, o) + 0.2, { form: 'round' });
      P.poly(RS, [add2(q, { x: -2.4, y: -3 }), add2(q, { x: 2.2, y: -3.4 }), add2(q, { x: 2.6, y: 2.6 }), add2(q, { x: -2, y: 3 })]);
      if (SKIN === 'obsidian') {
        // molten trail behind each rock
        const TL = c.L('rockTrail' + i, M.rune, zOf(c, o) + 0.15, { form: 'glow', noInk: true, noLine: true, noCast: true });
        const prev = c.pr(va(Fc.o, [Math.cos(a - 0.35) * rad, 10 + Math.sin((a - 0.35) * 2 + i) * 2 + glow * 6, Math.sin(a - 0.35) * rad * 0.9]));
        P.stroke(TL, [prev, q], [0.4, 2.6]);
      }
      const RG = c.L('runeglyph' + i, M.rune, zOf(c, o) + 0.21, { form: 'glow', noInk: true, noLine: true, clip: RS, noCast: true });
      P.line(RG, add2(q, { x: -1, y: -2 }), add2(q, { x: 1, y: 2 }), 3);
      P.line(RG, add2(q, { x: 1, y: -2 }), add2(q, { x: -1, y: 0 }), 3);
    }
  }
  // forge glow pouring from the heart while channelling
  if (n(p, 'open') > 0.6 && front > -0.1) {
    const GL = c.L('pour', M.fire, tz + 3, { form: 'glow', noInk: true, noLine: true, noCast: true });
    const q = c.pr(hc);
    for (let i = 0; i < 5; i++) {
      const a = c.t * 20 + i * 1.3;
      P.ellipse(GL, add2(q, { x: Math.cos(a) * 4, y: Math.sin(a) * 3 }), 1.4, 1.4);
    }
    P.ellipse(GL, q, 2.6, 2.6);
  }
  restore();
  void lerp2;
  return { head: S(Fh.o), chest: S(hc), handR: S(B.hR), handL: S(B.hL), tip: S(vlerp(B.hR, B.hL, 0.5)), heart: S(hc) };
}

// ------------------------------------------------------------------ rig sketch (shared humanoid rig motion, drawn over)
const SK: SketchOpts = { rig: SRC.BODY, fit: (q) => body({ ...base, ...q }, D), arm: D.upper + D.fore, leg: D.thigh + D.shin + D.ank, K: 41.8 };
const RG = SRC.ANIMS;
const ht = (_t: number, p: Pose): Pose => ({ heart: 0.5 + ((p.glow as number) ?? 0) * 1.5 });
const rs = (an: string, extra?: (t: number, p: Pose) => Pose) => {
  const R = RG[an];
  return { frames: R.frames, loop: R.loop, dur: R.dur, sample: sketch(base, R.pose, SK, extra) };
};
const A: Record<string, AnimSpec> = {
  idle: rs('idle', ht),
  run: rs('run', ht),
  attack: rs('attack', ht),
  cast: rs('cast', (t, p) => ({ ...ht(t, p), open: Math.min(1, (p.glow as number) * 1.4) })),
  special: rs('special', ht),
  hit: rs('hit', ht),
  death: rs('death', (t, p) => ({ heart: 0.5 * (1 - t), eye: 1 - t })),
  victory: rs('victory', ht),
};
const H: Hero2 = {
  id: 'grimmet', W: 136, H: 136, ax: 68, ay: 112, stride: 1 / (2 * SRC.STRIDE * SK.K), bust: 52, scale: 1.25,
  anims: A,

  draw,
  skins: ['grove', 'obsidian'],
  skin: (id) => { SKIN = id; swapMats(M, SWAPS[id], INK); },
};
export default H;
