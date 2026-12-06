/**
 * Ser Halvard, the Oathwall — Ironclad / Blademaster, cost 1.
 * A broad, heavy knight: open-faced bascinet with a tall plume, layered
 * pauldrons, crimson tabard with a gold border and sun badge, a big heater
 * shield and an arming sword. Every frame is drawn as 2D shapes.
 */
import { type Hero2, type Ctx } from './hero';
import { type Mat, type P2, lerp2, sub2, add2, mul2, norm2, perp2, len2 } from './paint';
import { ramp, tones } from './color';
import { follow,} from './rig';
import { sketch } from './sketch';
import * as GAR from '../pix/garrick';
import { E, track, bend, type Pose, type V3, va, vs, vm, vn, vl, vlerp, vcross, rotYv } from './pose';
import { frame, at, ring, volume, limb, plate, onPlate, facing, hull, type Frame } from './kit';
import { swapMats, mats } from './skin';

// ------------------------------------------------------------------ palette
const M = {
  steel: { ramp: ramp('#a6b1c4', { shift: 8, spread: 1.4 }), form: 'metal' } as Mat,
  steelD: { ramp: ramp('#7d879c', { shift: 7 }), form: 'metal' } as Mat,
  mail: { ramp: ramp('#8a91a2', { shift: 6 }), form: 'round' } as Mat,
  gold: { ramp: ramp('#e7b24a', { shift: 10, cool: 10 }), form: 'metal' } as Mat,
  red: { ramp: ramp('#b5303f', { shift: 8, cool: 290 }), form: 'round' } as Mat,
  redIn: { ramp: ramp('#7c1f33', { shift: 8, cool: 290 }), form: 'round' } as Mat,
  leather: { ramp: ramp('#7b4b2e', { shift: 8, cool: 330 }), form: 'round' } as Mat,
  skin: { ramp: ramp('#f0bf98', { shift: 6, cool: 18, spread: 0.8 }), form: 'round' } as Mat,
  beard: { ramp: ramp('#8a5634', { shift: 8, cool: 330 }), form: 'round' } as Mat,
  plume: { ramp: ramp('#c8343e', { shift: 9, cool: 290, spread: 1.1 }), form: 'round' } as Mat,
  wood: { ramp: ramp('#8b5a34', { shift: 8 }), form: 'flat' } as Mat,
  blade: { ramp: tones('#2a3146', '#5b6680', '#93a0b8', '#c9d3e2', '#eef3fa', '#ffffff'), form: 'metal' } as Mat,
  smear: { ramp: tones('#5b6680', '#93a0b8', '#c9d6ea', '#e6eefa', '#f6faff', '#ffffff'), form: 'flat', ink: [70, 84, 120] } as Mat,
  eye: { ramp: tones('#1b1420', '#1b1420', '#2a1e2c', '#3a2a3a', '#ffffff', '#ffffff'), form: 'flat' } as Mat,
};
const INK: [number, number, number] = [28, 22, 38];
for (const m of Object.values(M)) if (!m.ink) m.ink = [Math.round(m.ramp[0][0] * 0.45 + INK[0] * 0.55), Math.round(m.ramp[0][1] * 0.45 + INK[1] * 0.55), Math.round(m.ramp[0][2] * 0.45 + INK[2] * 0.55)];

// ------------------------------------------------------------------ skins
// frost: Frostwarden (epic) - ice crystal crest and helm shards, fur mantle, icicle kite shield, ice blade
// sun: Sunforged Paladin (legendary) - white and gold, sun halo, great feathered wings, sunburst shield, radiant blade
let SKIN = '';
const MX = mats({
  ice: { ramp: tones('#24406c', '#3f6ea6', '#6fa6d8', '#a2d4f4', '#d6f0ff', '#ffffff'), form: 'metal', emis: 0.2 } as Mat,
  fur: { ramp: ramp('#e4e2ec', { shift: 6, cool: 240 }), form: 'round' } as Mat,
  sun: { ramp: tones('#a4500c', '#e08a1a', '#ffc23a', '#ffe27a', '#fff4c4', '#ffffff'), form: 'flat', emis: 0.75 } as Mat,
  feather: { ramp: tones('#8a5a26', '#c08c3a', '#e6be68', '#f8e0a0', '#fff6da', '#ffffff'), form: 'round' } as Mat,
}, INK);
const SWAPS: Record<string, Record<string, Mat>> = {
  frost: {
    steel: { ramp: ramp('#b6c6dc', { shift: 8, spread: 1.4 }), form: 'metal' },
    steelD: { ramp: ramp('#7189ab', { shift: 7 }), form: 'metal' },
    mail: { ramp: ramp('#92a3bc', { shift: 6 }), form: 'round' },
    gold: { ramp: ramp('#dbe6f4', { shift: 6 }), form: 'metal' },
    red: { ramp: ramp('#2d4d8e', { shift: 8, cool: 250 }), form: 'round' },
    redIn: { ramp: ramp('#1c2c5e', { shift: 8 }), form: 'round' },
    leather: { ramp: ramp('#4c4058', { shift: 8 }), form: 'round' },
    beard: { ramp: ramp('#d6d2cc', { shift: 6 }), form: 'round' },
    blade: { ramp: tones('#24406c', '#4a7ab0', '#86bce6', '#bfe4fa', '#e8f8ff', '#ffffff'), form: 'metal', emis: 0.15 },
    smear: { ramp: tones('#4a7ab0', '#86bce6', '#bfe4fa', '#e0f4ff', '#f4fbff', '#ffffff'), form: 'flat', ink: [60, 96, 150] },
  },
  sun: {
    steel: { ramp: ramp('#ebe5d6', { shift: 6, spread: 1.2 }), form: 'metal' },
    steelD: { ramp: ramp('#c9b38a', { shift: 8 }), form: 'metal' },
    mail: { ramp: ramp('#d6c49a', { shift: 6 }), form: 'round' },
    gold: { ramp: ramp('#f4bc3c', { shift: 10, cool: 10 }), form: 'metal' },
    red: { ramp: ramp('#f3ecdb', { shift: 6, cool: 30 }), form: 'round' },
    redIn: { ramp: ramp('#c9a878', { shift: 8 }), form: 'round' },
    leather: { ramp: ramp('#8a5a2a', { shift: 8 }), form: 'round' },
    beard: { ramp: ramp('#c9862e', { shift: 8 }), form: 'round' },
    blade: { ramp: tones('#a4500c', '#e0a030', '#ffd86a', '#fff0b0', '#fffbe8', '#ffffff'), form: 'metal', emis: 0.55 },
    smear: { ramp: tones('#e08a1a', '#ffc23a', '#ffe27a', '#fff4c4', '#fffbe8', '#ffffff'), form: 'flat', ink: [190, 110, 30], emis: 0.6 },
  },
};

// ------------------------------------------------------------------ body measures (px)
const HS = 1.12;
const SHIN = 10, THIGH = 10, UPPER = 9.5, FORE = 9, ANK = 3;
const base: Pose = {
  pel: [0, 25.5, 0], yaw: 0, lean: 6, roll: 0, hYaw: 0, hTilt: 0,
  fR: [-5.5, 0, -1.5], fL: [5.5, 0, 3.5], tR: 0, tL: 0,
  hR: [-10, 22, 5], hL: [8, 27, 8],
  // sword: blade direction from the hand, and the flat's normal
  sw: [0.15, 0.65, 0.75], swN: [1, 0, 0],
  // shield: up and face normal
  shU: [0, 1, 0.08], shN: [0.25, 0, 1],
  sq: 1, sm: 0, br: 0, mouth: 0, blink: 0, glow: 0, wind: 0,
};

// ------------------------------------------------------------------ animation
const lerpPose = (a: Pose, b: Pose, k: number): Pose => {
  const o: Pose = { ...a };
  for (const key of Object.keys(b)) { const A = a[key], B = b[key]; o[key] = typeof A === 'number' ? A + ((B as number) - A) * k : vlerp(A as V3, B as V3, k); }
  return o;
};


// cast (Aegis Slam): lift the shield high, slam it rim-first into the ground
const cast0 = track(base, [
  { t: 0, p: {} },
  { t: 0.3, p: { pel: [0, 26.5, -1], lean: -6, yaw: -10, hL: [5, 44, 3], shU: [0, 0.2, -1], shN: [0, 1, 0.1], hR: [-11, 29, -2], sw: [-0.2, 0.9, -0.3], hYaw: 0, hTilt: -8, sq: 1.04 }, e: E.out },
  { t: 0.38, p: { pel: [0, 27, -1.4], lean: -8, hL: [5, 46, 2], sq: 1.05 }, e: E.io },
  { t: 0.5, p: { pel: [0, 19, 3], lean: 22, yaw: 0, hL: [3, 9, 13], shU: [0, -1, 0.1], shN: [0, 0.05, 1], hR: [-11, 20, 2], fL: [6, 0, 6], fR: [-6, 0, -3], hTilt: 8, sq: 0.9, glow: 1 }, e: E.in3 },
  { t: 0.66, p: { pel: [0, 19.5, 2.8], lean: 21, hL: [3, 9.5, 13], sq: 0.93, glow: 0.6 }, e: E.out },
  { t: 1, p: { glow: 0 }, e: E.io },
], false, 0.6);

const F = (k: number, d: number) => [{ key: 'sw', k, damp: d }, { key: 'hR', k: k * 1.6, damp: d * 1.3, mix: 0.7 }, { key: 'hL', k: k * 1.4, damp: d * 1.2, mix: 0.6 }, { key: 'hYaw', k: k * 0.8, damp: d }];
const cast = follow(cast0, F(420, 24), 0.9, false);
// ------------------------------------------------------------------ drawing
const P2V = (c: Ctx, p: V3) => c.pr(p);

/** body frames from a pose */
/** keys were blocked with 4px longer legs: everything above the hips sits that much lower */
const DROP = 2;
const down = (q: V3, min = 1): V3 => [q[0], Math.max(min, q[1] - DROP * Math.min(1, q[1] / 20)), q[2]];
function body(p: Pose) {
  const pel = down(p.pel as V3, 4);
  const yaw = p.yaw as number, lean = p.lean as number, roll = p.roll as number;
  const Fp = frame(pel, yaw * 0.35 + ((p.hipYaw as number) ?? 0), lean * 0.25, roll * 0.5);
  const chestO = at(frame(pel, yaw, lean, roll), 0, 11, 0);
  const Fc = frame(chestO, yaw, lean, roll);
  const neck = at(Fc, 0, 9.5, 0.5);
  const Fh0 = frame(at(Fc, 0, 17.5, 1.2), yaw + (p.hYaw as number), lean * 0.3 + (p.hTilt as number), roll * 0.5);
  // the head is drawn big (heroic proportions): scale its frame
  const Fh: Frame = { o: Fh0.o, x: vm(Fh0.x, HS), y: vm(Fh0.y, HS), z: vm(Fh0.z, HS) };
  return { Fp, Fc, Fh, neck };
}

function draw(c: Ctx) {
  const p = c.pose;
  const sq = p.sq as number;
  // squash & stretch around the feet: scale y, widen x/z to keep volume
  const S = (q: V3): V3 => [q[0] * (1 + (1 - sq) * 0.6), q[1] * sq, q[2] * (1 + (1 - sq) * 0.6)];
  const pr0 = c.pr;
  c.pr = (q: V3) => pr0(S(q));
  const { Fp, Fc, Fh, neck } = body(p);
  const fR = p.fR as V3, fL = p.fL as V3;
  const ankR = va(fR, [0, ANK, 0]), ankL = va(fL, [0, ANK, 0]);
  const hipR = at(Fp, -4.3, -1.5, 0), hipL = at(Fp, 4.3, -1.5, 0);
  const kneeR = bend(hipR, ankR, THIGH, SHIN, va(vm(Fp.z, 1), vm(Fp.x, -0.25)));
  const kneeL = bend(hipL, ankL, THIGH, SHIN, va(vm(Fp.z, 1), vm(Fp.x, 0.25)));
  const shR = at(Fc, -9, 5.5, -0.5), shL = at(Fc, 9, 5.5, -0.5);
  const hR = down(p.hR as V3), hL = down(p.hL as V3);
  const elR = bend(shR, hR, UPPER, FORE, va(vm(Fc.z, -0.7), va(vm(Fc.x, -0.5), [0, -0.6, 0])));
  const elL = bend(shL, hL, UPPER, FORE, va(vm(Fc.z, -0.6), va(vm(Fc.x, 0.7), [0, -0.5, 0])));
  const z = (q: V3) => c.pr(q).z;
  const front = facing(c, Fc.z); // torso facing the viewer
  const P = c.P;
  const glow = p.glow as number;

  // ---------------------------------------------------------------- cape (behind, three strand edges)
  {
    const sL = c.strand('capeL'), sC = c.strand('capeC'), sR = c.strand('capeR');
    if (sL.length && sC.length && sR.length) {
      const back = facing(c, vm(Fc.z, -1)) > -0.1;
      const top = [at(Fc, -9.5, 7.5, -3), at(Fc, -4, 8.8, -5), at(Fc, 4, 8.8, -5), at(Fc, 9.5, 7.5, -3)];
      const outline: P2[] = [c.pr(top[0]), c.pr(top[1]), c.pr(top[2]), c.pr(top[3]), ...sL.slice(1).map((q) => c.pr(q)), ...sC.slice(1).reverse().map((q) => c.pr(q)).slice(0, 0), c.pr(sC[sC.length - 1]), ...sR.slice(1).reverse().map((q) => c.pr(q))];
      const cz = z(at(Fc, 0, 4, -6));
      const L = c.L('cape', back ? M.red : M.redIn, back ? cz : z(at(Fc, 0, 0, -9)) - 4, { form: 'round' });
      P.blob(L, outline);
      // fold lines following the strands
      if (back) {
        const mid = sC.map((q) => c.pr(q));
        P.lines(L, [lerp2(c.pr(top[1]), c.pr(top[2]), 0.5), ...mid.slice(1)].map((q) => ({ x: q.x, y: q.y })), 2, true);
        const ml = sL.map((q, i) => lerp2(c.pr(q), mid[i], 0.5));
        P.lines(L, ml.slice(1), 2, true);
        const mr = sR.map((q, i) => lerp2(c.pr(q), mid[i], 0.5));
        P.lines(L, mr.slice(1), 4, true);
        // gold hem
        const hem = [c.pr(sL[sL.length - 1]), mid[mid.length - 1], c.pr(sR[sR.length - 1])];
        const G = c.L('capeHem', SKIN === 'frost' ? MX.fur : M.gold, L.z + 0.01, { form: SKIN === 'frost' ? 'round' : 'flat', noLine: SKIN !== 'frost', clip: L });
        P.stroke(G, hem, SKIN === 'frost' ? 4.5 : SKIN === 'sun' ? 3 : 2.2, { cap: false });
      }
    }
  }

  // ---------------------------------------------------------------- legs
  const legLayer = (side: 'R' | 'L') => {
    const hip = side === 'R' ? hipR : hipL, knee = side === 'R' ? kneeR : kneeL, ank = side === 'R' ? ankR : ankL, foot = side === 'R' ? fR : fL;
    const toe = p[side === 'R' ? 'tR' : 'tL'] as number;
    const lz = z(knee) + (z(ank) - z(hip)) * 0.2;
    // mail chausses (thigh), plate greave (shin), sabaton
    const T = c.L('thigh' + side, M.mail, lz - 0.3, { form: 'cyl', pattern: (x, y) => (((Math.floor(x) + Math.floor(y)) & 1) ? 0 : -1), frame: { o: c.pr(hip), u: { x: 1, y: 0 }, v: { x: 0, y: 1 } } });
    limb(c, T, hip, knee, vlerp(knee, ank, 0.2), [8, 7.5, 6, 6, 5.5]);
    const G = c.L('shin' + side, M.steel, lz, { form: 'cyl' });
    limb(c, G, vlerp(hip, knee, 0.72), knee, ank, [5, 6.4, 6.6, 6.2, 5]);
    // knee cop: a pointed plate on the knee
    const kf = vn(va(vs(knee, hip), vs(knee, ank)));
    const K = c.L('knee' + side, M.steel, lz + 0.2, { form: 'metal', sep: true });
    const kc = c.pr(va(knee, vm(vn(va(kf, vm(Fp.z, 1.2))), 1.4)));
    P.ellipse(K, kc, 3.4, 3, 0);
    P.dot(K, kc.x - 1, kc.y - 1, 5);
    // sabaton: a pointed, layered boot
    const fwd = rotYv([0, 0, 1], (p.yaw as number) * 0.3);
    const tdir = vn(va(fwd, [0, Math.sin((toe * Math.PI) / 180) * 0.4, 0]));
    const heel = va(ank, va(vm(tdir, -2.2), [0, -2.2, 0]));
    const toeP = va(foot, va(vm(tdir, 5.6), [0, 0.6, 0]));
    const B = c.L('boot' + side, M.steelD, lz + 0.25, { form: 'metal', sep: true });
    const sideV = vn(vcross([0, 1, 0], tdir));
    const pts = [va(heel, vm(sideV, 3.1)), va(ank, va(vm(sideV, 3.3), [0, 1.6, 0])), va(ank, va(vm(sideV, -3.3), [0, 1.6, 0])), va(heel, vm(sideV, -3.1)), va(toeP, vm(sideV, -2)), va(toeP, vm(sideV, 2)), va(toeP, [0, 0.8, 1])];
    P.poly(B, hull(pts.map((q) => c.pr(q))));
    // sabaton lames
    const a1 = c.pr(va(vlerp(ank, toeP, 0.45), [0, 1.2, 0])), sdx = c.pr(va(vlerp(ank, toeP, 0.45), va(vm(sideV, 2.6), [0, 0.6, 0])));
    const sdx2 = c.pr(va(vlerp(ank, toeP, 0.45), va(vm(sideV, -2.6), [0, 0.6, 0])));
    P.lines(B, [sdx, a1, sdx2], 1, true);
    return lz;
  };
  legLayer('R');
  legLayer('L');

  // ---------------------------------------------------------------- torso: mail skirt, cuirass, tabard, belt
  const tz = z(at(Fc, 0, 0, 0));
  // mail skirt under the tabard
  const skirt = c.L('skirt', M.mail, z(at(Fp, 0, -2, 0)) - 0.5, { form: 'round', pattern: (x, y) => (((Math.floor(x) + Math.floor(y)) & 1) ? 0 : -1), frame: { o: c.pr(Fp.o), u: { x: 1, y: 0 }, v: { x: 0, y: 1 } } });
  volume(c, skirt, [ring(Fp, 3, 7.5, 5.8), ring(Fp, -6, 8.8, 6.8)]);
  // cuirass
  const C = c.L('cuirass', M.steel, tz, { form: 'metal' });
  volume(c, C, [ring(Fc, -3, 6.6, 5), ring(Fc, 3, 8.4, 6), ring(Fc, 7, 9, 6.3), ring(Fc, 9.6, 6.2, 4.4)]);
  // cuirass details: centre ridge, plackart line, armpit gussets, rivets
  if (front > -0.25) {
    const ridgeT = c.pr(at(Fc, 0, 9.2, 4.8)), ridgeB = c.pr(at(Fc, 0, -2.5, 5.6));
    P.line(C, ridgeT, ridgeB, 5, true);
    P.line(C, add2(ridgeT, { x: 1, y: 0 }), add2(ridgeB, { x: 1, y: 0 }), 2, true);
    // plackart (lower plate) edge: a V
    const pl = [c.pr(at(Fc, -6.6, 1.8, 3.8)), c.pr(at(Fc, 0, -0.5, 5.8)), c.pr(at(Fc, 6.6, 1.8, 3.8))];
    P.lines(C, pl, 1, true);
    P.lines(C, pl.map((q) => add2(q, { x: 0, y: 1 })), 4, true);
  } else {
    // backplate: spine + shoulder blade plates
    const sp = [c.pr(at(Fc, 0, 9, -4.6)), c.pr(at(Fc, 0, -2, -5.4))];
    P.line(C, sp[0], sp[1], 2, true);
  }
  // tabard: a front panel and a back panel that hang and swing
  const tabFront = front > -0.5;
  const tab = (dirZ: 1 | -1) => {
    const strand = c.strand(dirZ > 0 ? 'tabF' : 'tabB');
    const topL = at(Fc, -4.4, 4, 5.6 * dirZ), topR = at(Fc, 4.4, 4, 5.6 * dirZ);
    const waistL = at(Fp, -4.6, 2, 5.6 * dirZ), waistR = at(Fp, 4.6, 2, 5.6 * dirZ);
    const end = strand.length ? strand[strand.length - 1] : at(Fp, 0, -11, 6 * dirZ);
    const mid = strand.length ? strand[1] : at(Fp, 0, -5, 6 * dirZ);
    const botL = va(end, vm(Fp.x, -4.6)), botR = va(end, vm(Fp.x, 4.6));
    const midL = va(mid, vm(Fp.x, -5.2)), midR = va(mid, vm(Fp.x, 5.2));
    const zz = z(at(Fc, 0, 0, 7 * dirZ)) + 0.3;
    const L = c.L('tabard' + dirZ, M.red, zz, { form: 'round', shade: 0.8 });
    const pts = [topL, topR, waistR, midR, botR, va(end, [0, -1.2, 0]), botL, midL, waistL].map((q) => c.pr(q));
    P.poly(L, pts);
    // gold border inside the edges
    const G = c.L('tabardTrim' + dirZ, M.gold, zz + 0.01, { form: 'flat', noLine: true, clip: L });
    P.lines(G, [pts[2], pts[3], pts[4], pts[5], pts[6], pts[7], pts[8]], 3);
    P.lines(G, [add2(pts[4], { x: 0, y: -1 }), add2(pts[5], { x: 0, y: -1 }), add2(pts[6], { x: 0, y: -1 })], 4);
    // sun badge on the chest (front only)
    if (dirZ > 0) {
      const sc = c.pr(at(Fc, 0, 2.5, 6.6));
      const Bd = c.L('badge', M.gold, zz + 0.02, { form: 'flat', noLine: true, clip: L });
      const sideK = Math.abs(c.s) > 0.9 && Math.abs(c.c) < 0.4;
      if (!sideK && SKIN === 'frost') P.stamp(Bd, ['3.4.3', '.454.', '45554', '.454.', '3.4.3'], { '3': 3, '4': 4, '5': 5 }, sc, { ax: 2, ay: 2 });
      else if (!sideK && SKIN === 'sun') P.stamp(Bd, ['...4...', '.4.5.4.', '..454..', '4555554', '..454..', '.4.5.4.', '...4...'], { '3': 3, '4': 4, '5': 5 }, sc, { ax: 3, ay: 3 });
      else if (!sideK) P.stamp(Bd, ['  4 4  ', ' 45554 ', '4532354', ' 45554 ', '  4 4  '].map((r) => r.replace(/ /g, '.')), { '2': 2, '3': 3, '4': 4, '5': 5 }, sc, { ax: 3, ay: 2 });
    }
    // a fold down the middle
    P.lines(L, [c.pr(vlerp(waistL, waistR, 0.42)), c.pr(va(mid, vm(Fp.x, -1))), c.pr(va(end, vm(Fp.x, -1.5)))], 2, true);
    return L;
  };
  if (tabFront) tab(1);
  if (front < 0.5) tab(-1);
  // belt with buckle and a pouch
  const belt = c.L('belt', M.leather, tz + 0.4, { form: 'cyl', sep: true });
  const bring = ring(Fp, 3.4, 7.8, 6.2, 18).filter((q) => facing(c, vs(q, Fp.o)) > -0.15 || true);
  {
    const pts = ring(Fp, 3.4, 7.6, 6.1, 24);
    const vis = pts.filter((q) => z(q) >= z(Fp.o) - 1);
    const ord = vis.map((q) => c.pr(q)).sort((a, b) => a.x - b.x);
    if (ord.length > 1) P.stroke(belt, ord, 2.6, { cap: false });
    const bk = at(Fp, 0, 3.4, 6.3);
    if (facing(c, Fp.z) > 0.1) {
      const BK = c.L('buckle', M.gold, tz + 0.5, { form: 'metal', noLine: true });
      const q = c.pr(bk);
      P.stamp(BK, ['454', '5.3', '432'], { '2': 2, '3': 3, '4': 4, '5': 5 }, q, { ax: 1, ay: 1 });
    }
  }
  void bring;

  // ---------------------------------------------------------------- arms
  const arm = (side: 'R' | 'L') => {
    const sh = side === 'R' ? shR : shL, el = side === 'R' ? elR : elL, h = side === 'R' ? hR : hL;
    const az = Math.max(z(el), z(h) - 0.5, z(sh) + 0.6);
    const A = c.L('upper' + side, M.mail, az, { form: 'cyl', pattern: (x, y) => (((Math.floor(x) + Math.floor(y)) & 1) ? 0 : -1), frame: { o: c.pr(sh), u: { x: 1, y: 0 }, v: { x: 0, y: 1 } } });
    limb(c, A, sh, el, vlerp(el, h, 0.25), [6.5, 6, 5, 5, 5]);
    // vambrace + gauntlet
    const V = c.L('vamb' + side, M.steel, az + 0.1, { form: 'cyl', sep: true });
    limb(c, V, vlerp(sh, el, 0.75), el, vlerp(el, h, 0.85), [5, 5.4, 5.6, 5.2, 4.8]);
    // elbow cop
    const ec = c.pr(va(el, vm(vn(va(vs(el, sh), vs(el, h))), 1.6)));
    const EC = c.L('elbow' + side, M.steel, az + 0.15, { form: 'metal', sep: true });
    P.ellipse(EC, ec, 2.6, 2.2, 0);
    // fist
    const F = c.L('fist' + side, M.steelD, az + 0.3, { form: 'metal', sep: true });
    const hc = c.pr(h);
    P.ellipse(F, hc, 3.3, 3, 0);
    P.dot(F, hc.x - 1, hc.y - 1, 5);
    // flared gauntlet cuff with a gold edge
    const cuffC = c.pr(vlerp(h, el, 0.3));
    const CF = c.L('cuff' + side, M.steel, az + 0.25, { form: 'metal', sep: true });
    P.ellipse(CF, cuffC, 3.4, 2.4, Math.atan2(c.pr(el).y - c.pr(h).y, c.pr(el).x - c.pr(h).x) + Math.PI / 2);
    const CG = c.L('cuffG' + side, M.gold, az + 0.26, { form: 'flat', noLine: true, clip: CF });
    P.line(CG, { x: cuffC.x - 4, y: cuffC.y + 1.5 }, { x: cuffC.x + 4, y: cuffC.y + 1.5 }, 4);
    return az;
  };

  // ---------------------------------------------------------------- pauldrons (layered lames)
  const pauldron = (side: 'R' | 'L') => {
    const sx = side === 'R' ? -1 : 1;
    const o = at(Fc, sx * 9.4, 7.2, -0.3);
    const pz = z(at(Fc, sx * 10.5, 7, 0)) + 0.8;
    const sideF = frame(o, 0, 0, 0);
    void sideF;
    const out = vn(va(vm(Fc.x, sx), vm(Fc.y, 0.25)));
    const lames = [{ r: 5.6, y: 1.6, k: 0 }, { r: 5.1, y: -1.6, k: 1 }, { r: 4.4, y: -4.2, k: 2 }];
    let zz = pz;
    for (const l of lames) {
      const cc = va(o, va(vm(Fc.y, l.y), vm(out, 1.2 + l.k * 0.4)));
      const L = c.L('paul' + side + l.k, l.k === 0 ? M.steel : M.steelD, zz, { form: 'metal', sep: true });
      // each lame: half dome seen from any side -> hull of a squashed ring
      const R1 = Array.from({ length: 16 }, (_, i) => { const a = (i / 16) * Math.PI * 2; return va(cc, va(va(vm(Fc.z, Math.cos(a) * l.r), vm(out, Math.sin(a) * l.r * 0.7)), vm(Fc.y, 1.6))); });
      const R2 = Array.from({ length: 16 }, (_, i) => { const a = (i / 16) * Math.PI * 2; return va(cc, va(vm(Fc.z, Math.cos(a) * l.r * 1.02), vm(out, Math.sin(a) * l.r * 0.78))); });
      const hp = hull([...R1, ...R2].map((q) => c.pr(q)));
      P.poly(L, hp);
      // gold edge on the lowest lame
      if (l.k === 2) {
        const G = c.L('paulTrim' + side, M.gold, zz + 0.01, { form: 'flat', noLine: true, clip: L });
        const ed = R2.filter((q) => z(q) > z(cc) - 1).map((q) => c.pr(q)).sort((a, b) => a.x - b.x);
        if (ed.length > 1) P.stroke(G, ed.map((q) => add2(q, { x: 0, y: -0.3 })), 1.6, { cap: false });
      }
      zz -= 0.05;
    }
    // a rivet on the top lame
    const rv = c.pr(va(o, va(vm(Fc.y, 3), vm(out, 2.5))));
    const RV = c.L('rivet' + side, M.gold, pz + 0.05, { form: 'flat', noLine: true });
    P.dot(RV, rv.x, rv.y, 4);
    return pz;
  };

  // ---------------------------------------------------------------- shield (left arm)
  const shield = (azL: number) => {
    const U = vn(p.shU as V3), N = vn(p.shN as V3);
    const R = vn(vcross(U, N)); // shield's right in its own plane
    let o = va(hL, va(vm(N, 2.2), vm(U, -3)));
    // never let the shield sink into the torso: keep its centre outside the chest's radius
    {
      const dx = o[0] - Fc.o[0], dz = o[2] - Fc.o[2], len = Math.hypot(dx, dz);
      const RMIN = 10.5;
      if (o[1] > Fc.o[1] - 16 && o[1] < Fc.o[1] + 12 && len < RMIN) {
        const dir: V3 = len > 0.5 ? [dx / len, 0, dz / len] : vn([N[0], 0, N[2]]);
        o = va(o, vm(dir, RMIN - len));
      }
    }
    let shape: [number, number][] = [[-9, 9], [-9.4, 5], [-9, 0], [-7.5, -5], [-4.8, -9.5], [0, -13], [4.8, -9.5], [7.5, -5], [9, 0], [9.4, 5], [9, 9], [0, 10.2]];
    let inner: [number, number][] = shape.map(([a, b]) => [a * 0.8, b * 0.82 - 0.2]);
    if (SKIN === 'frost') {
      // tall kite with icicles hanging from the lower rim
      shape = [[-8.5, 11], [-9.2, 6], [-8.6, 0], [-7, -5], [-5.6, -6], [-5, -10], [-3.6, -8.4], [-2.4, -13], [-1, -10.5], [0, -17], [1, -10.5], [2.4, -13.5], [3.6, -8.4], [5, -10.5], [5.6, -6], [7, -5], [8.6, 0], [9.2, 6], [8.5, 11], [0, 12.6]];
      inner = [[-7, 9.6], [-7.4, 5], [-7, 0], [-5.6, -4], [0, -9], [5.6, -4], [7, 0], [7.4, 5], [7, 9.6], [0, 10.8]];
    } else if (SKIN === 'sun') {
      // round sunburst: 16 rays round a disc
      shape = Array.from({ length: 32 }, (_, i) => { const a = (i / 32) * Math.PI * 2, r = i % 2 ? 10 : 13.2; return [Math.cos(a) * r, Math.sin(a) * r - 1] as [number, number]; });
      inner = Array.from({ length: 20 }, (_, i) => { const a = (i / 20) * Math.PI * 2; return [Math.cos(a) * 7.6, Math.sin(a) * 7.6 - 1] as [number, number]; });
    }
    const showFront = facing(c, N) > -0.05;
    // the face of the shield hides the arm that holds it; seen from behind, the arm and strap are in front
    let fz = Math.max(z(va(o, vm(N, 1))), z(hL) + 0.6);
    if (showFront) fz = Math.max(fz, azL + 0.4, z(o) > tz ? tz + 0.6 : -Infinity);
    else fz = Math.min(fz, azL - 0.05);
    const rim = c.L('shRim', M.gold, fz, { form: 'metal' });
    plate(c, rim, o, R, U, shape);
    if (showFront) {
      const F = c.L('shField', M.red, fz + 0.01, { form: 'round', noLine: true, clip: rim, shade: 0.9 });
      plate(c, F, o, R, U, inner);
      // quartered: a gold cross band and the sun boss
      const G = c.L('shBand', SKIN === 'frost' ? MX.ice : M.gold, fz + 0.02, { form: 'flat', clip: F, sep: true });
      if (SKIN === 'frost') {
        // a six-armed snowflake of ice
        for (let k = 0; k < 3; k++) {
          const a = (k / 3) * Math.PI, ca = Math.cos(a), sa = Math.sin(a);
          plate(c, G, o, R, U, [[-ca * 6.5 - sa * 0.9, -sa * 6.5 + ca * 0.9 + 1], [ca * 6.5 - sa * 0.9, sa * 6.5 + ca * 0.9 + 1], [ca * 6.5 + sa * 0.9, sa * 6.5 - ca * 0.9 + 1], [-ca * 6.5 + sa * 0.9, -sa * 6.5 - ca * 0.9 + 1]]);
        }
      } else if (SKIN !== 'sun') {
        plate(c, G, o, R, U, [[-1.2, 8.5], [1.2, 8.5], [1.2, -11], [-1.2, -11]]);
        plate(c, G, o, R, U, [[-7.5, 2.6], [7.5, 2.6], [7.5, 0.2], [-7.5, 0.2]]);
      }
      const boss = onPlate(c, o, R, U, 0, SKIN === 'sun' ? -1 : 1.4);
      const BS = c.L('shBoss', SKIN === 'sun' ? MX.sun : SKIN === 'frost' ? MX.ice : M.gold, fz + 0.03, { form: 'metal', sep: true });
      const bk = SKIN === 'sun' ? 1.6 : 1;
      P.ellipse(BS, boss, (3.3 * Math.max(0.45, Math.abs(facing(c, N))) + 0.6) * bk, 3.1 * bk, 0);
      P.dot(BS, boss.x - 1, boss.y - 1.2, 5);
      if (SKIN === 'sun') {
        // the sun's face: two eyes and a smile pressed into the boss
        const e1 = onPlate(c, o, R, U, -1.8, 0), e2 = onPlate(c, o, R, U, 1.8, 0), m1 = onPlate(c, o, R, U, 0, -3.2);
        P.dot(BS, e1.x, e1.y, 1); P.dot(BS, e2.x, e2.y, 1); P.dot(BS, m1.x - 1, m1.y, 2); P.dot(BS, m1.x, m1.y + 0.5, 2); P.dot(BS, m1.x + 1, m1.y, 2);
        // ray grooves
        for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; P.line(rim, onPlate(c, o, R, U, Math.cos(a) * 8.2, Math.sin(a) * 8.2 - 1), onPlate(c, o, R, U, Math.cos(a) * 11.8, Math.sin(a) * 11.8 - 1), 5, true); }
      }
      // rivets round the rim
      if (SKIN === '') for (const [a, b] of [[-8, 7.5], [8, 7.5], [-8.2, -1], [8.2, -1], [-4.3, -9], [4.3, -9], [0, 9]] as [number, number][]) {
        const q = onPlate(c, o, R, U, a, b);
        P.dot(rim, q.x, q.y, 5, true);
      }
    } else {
      const Wd = c.L('shBack', M.wood, fz + 0.01, { form: 'flat', noLine: true, clip: rim });
      plate(c, Wd, o, R, U, inner);
      for (const a of [-4.5, 0, 4.5]) P.line(Wd, onPlate(c, o, R, U, a, 8), onPlate(c, o, R, U, a, -11), 2, true);
      const st = c.L('shStrap', M.leather, fz + 0.02, { form: 'flat', clip: Wd, sep: true });
      plate(c, st, o, R, U, [[-6, 1.5], [6, 1.5], [6, -1], [-6, -1]]);
    }
    return fz;
  };

  // ---------------------------------------------------------------- sword (right hand)
  const sword = () => {
    const D = vn(p.sw as V3);
    let Nn = vn(p.swN as V3);
    const W = vn(vcross(D, Nn).every((x) => Math.abs(x) < 1e-4) ? [0, 0, 1] : vcross(D, Nn)); // blade width axis
    const h = hR;
    const sz = z(va(h, vm(D, 6))) + 0.4;
    const L = c.L('blade', M.blade, sz, { form: 'metal' });
    const len = SKIN === 'sun' ? 25 : SKIN === 'frost' ? 22 : 21;
    let pts: V3[] = [va(h, va(vm(D, 2.5), vm(W, 1.9))), va(h, va(vm(D, len - 3), vm(W, 1.7))), va(h, vm(D, len + 0.5)), va(h, va(vm(D, len - 3), vm(W, -1.7))), va(h, va(vm(D, 2.5), vm(W, -1.9)))];
    if (SKIN === 'frost') {
      // a jagged ice blade: crystal teeth up one edge
      pts = [va(h, va(vm(D, 2.5), vm(W, 2))), va(h, va(vm(D, 7), vm(W, 2.8))), va(h, va(vm(D, 8.5), vm(W, 1.8))), va(h, va(vm(D, 13), vm(W, 3))), va(h, va(vm(D, 14.5), vm(W, 1.8))), va(h, va(vm(D, len - 2), vm(W, 2.2))), va(h, vm(D, len + 1.5)), va(h, va(vm(D, len - 4), vm(W, -1.7))), va(h, va(vm(D, 2.5), vm(W, -1.9)))];
    } else if (SKIN === 'sun') {
      // a broad radiant blade that flares near the tip
      pts = [va(h, va(vm(D, 2.5), vm(W, 2.1))), va(h, va(vm(D, len - 7), vm(W, 2.6))), va(h, va(vm(D, len - 3), vm(W, 2))), va(h, vm(D, len + 1)), va(h, va(vm(D, len - 3), vm(W, -2))), va(h, va(vm(D, len - 7), vm(W, -2.6))), va(h, va(vm(D, 2.5), vm(W, -2.1)))];
    }
    P.poly(L, pts.map((q) => c.pr(q)));
    // fuller (the groove) + edge light
    P.line(L, c.pr(va(h, vm(D, 4))), c.pr(va(h, vm(D, len - 5))), 2, true);
    P.line(L, c.pr(va(h, va(vm(D, 4), vm(W, -0.9)))), c.pr(va(h, va(vm(D, len - 4), vm(W, -0.9)))), 5, true);
    // crossguard, grip, pommel
    const G = c.L('guard', M.gold, sz + 0.05, { form: 'metal', sep: true });
    if (SKIN === 'sun') {
      // winged crossguard
      P.stroke(G, [c.pr(va(h, va(vm(D, 4.5), vm(W, -6)))), c.pr(va(h, va(vm(D, 1.8), vm(W, -3)))), c.pr(va(h, va(vm(D, 2.6), vm(W, 0)))), c.pr(va(h, va(vm(D, 1.8), vm(W, 3)))), c.pr(va(h, va(vm(D, 4.5), vm(W, 6))))], [1, 2.2, 3, 2.2, 1]);
      const gem = c.L('gem', MX.sun, sz + 0.07, { form: 'flat', noLine: true });
      const gq = c.pr(va(h, vm(D, 2.4)));
      P.dot(gem, gq.x, gq.y, 5); P.dot(gem, gq.x + 1, gq.y, 4);
    } else if (SKIN === 'frost') {
      P.stroke(G, [c.pr(va(h, va(vm(D, 0.5), vm(W, -4.6)))), c.pr(va(h, va(vm(D, 2.4), vm(W, 0)))), c.pr(va(h, va(vm(D, 0.5), vm(W, 4.6))))], [1.2, 2.6, 1.2]);
    } else P.stroke(G, [c.pr(va(h, va(vm(D, 1.8), vm(W, -4.3)))), c.pr(va(h, va(vm(D, 2.4), vm(W, 0)))), c.pr(va(h, va(vm(D, 1.8), vm(W, 4.3))))], [1.6, 2.6, 1.6]);
    const pm = c.pr(va(h, vm(D, -3.2)));
    const PM = c.L('pommel', M.gold, sz + 0.05, { form: 'metal', sep: true });
    P.ellipse(PM, pm, 1.6, 1.6);
    return { tip: va(h, vm(D, len)), D };
  };

  // smear: sweep from where the blade tip was 2 frames ago
  const drawSmear = () => {
    if ((p.sm as number) < 0.5) return;
    const T: V3[] = [], Rr: V3[] = [];
    for (let i = 0; i <= 10; i++) {
      const q = c.at(c.t - c.dt * 1.7 * (1 - i / 10));
      const D = vn(q.sw as V3), h = down(q.hR as V3);
      T.push(va(h, vm(D, SKIN === 'sun' ? 26 : 22))); Rr.push(va(h, vm(D, 8)));
    }
    const Tp = T.map((q) => c.pr(q)), Rp = Rr.map((q) => c.pr(q));
    const n = Tp.length;
    const inner = Rp.map((r, i) => lerp2(Tp[i], r, 0.25 + 0.75 * (i / (n - 1))));
    const L = c.L('smear', M.smear, z(hR) + 2, { form: 'flat', base: 3, noCast: true });
    P.poly(L, [...Tp, ...inner.reverse()]);
    // bright leading band
    const lead = Tp.slice(Math.floor(n * 0.5));
    P.stroke(L, lead, 2, { cap: false });
    for (let i = Math.floor(n * 0.45); i < n; i++) P.dot(L, Tp[i].x, Tp[i].y, 5, true);
    for (let i = 0; i < Math.floor(n * 0.4); i++) P.dot(L, Tp[i].x, Tp[i].y, 2, true);
  };

  // ---------------------------------------------------------------- skin parts
  /** frost: a crown of ice crystals standing on the helm */
  const crystalCrest = (hz: number) => {
    const shards: [number, number, number, number, number][] = [[0, 7, -0.6, 0, 12], [-2.6, 6.4, -0.3, -0.35, 8.5], [2.6, 6.4, -0.3, 0.35, 8.5], [-1.2, 6.6, -3, -0.15, 7], [1.2, 6.6, -3, 0.15, 7]];
    for (const [x, y, zz, tilt, len] of shards) {
      const o = at(Fh, x, y, zz);
      const up = vn(va(vm(vn(Fh.y), 1), vm(vn(Fh.x), tilt)));
      const side = vn(Fh.x);
      const back = facing(c, Fh.z) > 0.3 && zz < -1;
      const L = c.L('crystal' + x + zz, MX.ice, z(o) + (back ? -0.2 : 0.45), { form: 'metal', sep: true });
      const tip = va(o, vm(up, len * HS * 0.8));
      const pts = [va(o, vm(side, -1.8)), va(va(o, vm(up, len * 0.5)), vm(side, -1.9)), tip, va(va(o, vm(up, len * 0.5)), vm(side, 1.9)), va(o, vm(side, 1.8))].map((q) => c.pr(q));
      P.poly(L, pts);
      P.line(L, c.pr(va(o, vm(up, 1))), c.pr(va(o, vm(up, len * 0.75))), 5, true);
    }
    void hz;
  };
  /** sun: a radiant halo disc behind the head */
  const halo = (hz: number) => {
    const o = at(Fh, 0, 5.5, -7.5);
    const u = vn(Fh.x), v = vn(Fh.y);
    const spin = c.t * Math.PI * 2 * (c.frames > 1 ? 1 / 8 : 0);
    const star: [number, number][] = Array.from({ length: 48 }, (_, i) => { const a = (i / 48) * Math.PI * 2 + spin; const r = i % 4 === 0 ? 17 : i % 2 === 0 ? 14 : 12; return [Math.cos(a) * r, Math.sin(a) * r]; });
    const hole: [number, number][] = Array.from({ length: 24 }, (_, i) => { const a = (i / 24) * Math.PI * 2; return [Math.cos(a) * 9.4, Math.sin(a) * 9.4]; });
    const L = c.L('halo', MX.sun, z(o) - 0.2, { form: 'flat', base: 3, noCast: true, emis: 0.8 });
    plate(c, L, o, u, v, star);
    plate(c, L, o, u, v, hole).length;
    P.poly(L, hole.map(([a, b]) => onPlate(c, o, u, v, a, b)), true);
    // inner bright ring
    const R2 = c.L('haloRing', MX.sun, z(o) - 0.19, { form: 'flat', base: 5, noLine: true, noCast: true, emis: 1 });
    const ring2 = Array.from({ length: 33 }, (_, i) => { const a = (i / 32) * Math.PI * 2; return onPlate(c, o, u, v, Math.cos(a) * 10.4, Math.sin(a) * 10.4); });
    P.stroke(R2, ring2, 1.6, { cap: false });
    void hz;
  };
  /** frost: a thick fur mantle over the shoulders */
  const mantle = () => {
    const L = c.L('mantle', MX.fur, z(neck) + 0.9, { form: 'round' });
    const rings = [ring(Fc, 6.5, 11.6, 7.6, 20), ring(Fc, 9.6, 9.4, 6.8, 20), ring(Fc, 11.4, 6.4, 5.4, 20)];
    const hp = hull(rings.flat().map((q) => c.pr(q)));
    P.blob(L, hp);
    // tufts along the lower edge
    const edge = ring(Fc, 6, 11.8, 7.8, 22).filter((q) => z(q) > z(Fc.o) - 3).map((q) => c.pr(q));
    for (const q of edge) { P.dot(L, q.x, q.y + 1, 2); P.dot(L, q.x, q.y + 2, 1); }
    for (let i = 0; i < edge.length; i += 2) P.line(L, add2(edge[i], { x: 0, y: -3 }), add2(edge[i], { x: 0.5, y: 0 }), 4, true);
    // clasp
    if (front > -0.2) { const q = c.pr(at(Fc, 0, 8.6, 6.4)); const CL = c.L('clasp', MX.ice, L.z + 0.05, { form: 'metal', sep: true }); P.ellipse(CL, q, 1.8, 1.8); P.dot(CL, q.x - 0.5, q.y - 0.5, 5); }
  };
  /** sun: two great feathered wings from the back, breathing with the pose */
  const wings = () => {
    const flap = c.frames > 1 ? Math.sin(c.t * Math.PI * 2) * 0.12 : 0;
    for (const sx of [-1, 1]) {
      const o = at(Fc, sx * 3.2, 7, -5);
      const u = vn(va(va(vm(Fc.x, sx * 0.86), vm(Fc.z, -0.38 - flap)), vm(Fc.y, 0.12)));
      const v = vn(va(vm(Fc.y, 1), vm(Fc.z, -0.25)));
      const K = 1.15;
      const Q = (x: number, y: number) => onPlate(c, o, vm(u, K), vm(v, K), x, y);
      // seen from behind the wings grow out over the cape; from the front they sit behind the body
      const backView = facing(c, vm(Fc.z, -1)) > -0.1;
      const zo = z(va(o, vm(u, 7)));
      const zw = backView && zo > z(Fc.o) - 2 ? Math.max(zo, z(at(Fc, 0, 4, -6)) + 0.4) : Math.min(zo, z(o)) - 0.6;
      // primaries: long rounded flight feathers fanning down and out
      const PR = c.L('wingP' + sx, MX.feather, zw - 0.05, { form: 'round', sep: true, shade: 0.8 });
      const prim: [number, number, number, number][] = [[23, 14.5, 30, 7.5], [20.5, 13, 27, 2.5], [17.5, 11.5, 22.5, -2], [14.5, 9.5, 18, -5], [11.5, 7.5, 13.5, -7], [8.5, 5.5, 9, -7.5], [5.5, 3.5, 4.8, -6.5], [3, 1.5, 1.2, -4.5]];
      for (const [x1, y1, x2, y2] of prim) {
        const m = { x: (x1 + x2) / 2 + 0.8, y: (y1 + y2) / 2 };
        P.stroke(PR, [Q(x1, y1), Q(m.x, m.y), Q(x2, y2)], [5, 5.8, 5.4, 4, 2]);
      }
      for (const [x1, y1, x2, y2] of prim) P.line(PR, Q(x1 + (x2 - x1) * 0.25, y1 + (y2 - y1) * 0.25), Q(x1 + (x2 - x1) * 0.85, y1 + (y2 - y1) * 0.85), 4, true);
      // coverts: the soft upper wing over the feather roots
      const L = c.L('wingB' + sx, MX.feather, zw, { form: 'round', shade: 0.85 });
      const pts = [Q(0, -2), Q(2, 4), Q(7, 9.5), Q(13, 13.5), Q(19, 16.5), Q(24, 17), Q(26, 14.5), Q(22, 11), Q(17, 8), Q(11, 4.5), Q(5, 0.5), Q(1, -3.5)];
      P.blob(L, pts);
      // scalloped covert rows
      for (const [x, y] of [[21, 12.5], [17.5, 10], [14, 8], [10.5, 5.5], [7, 3], [4, 0.5], [19, 14.5], [15, 12], [11, 9.5], [7.5, 6.5]] as [number, number][]) {
        const q = Q(x, y); P.dot(L, q.x, q.y, 2); P.dot(L, q.x + 1, q.y, 2); P.dot(L, q.x, q.y - 1, 4);
      }
      P.lines(L, [Q(2.5, 3.5), Q(7.5, 9), Q(13.5, 13), Q(19.5, 16), Q(24, 16.4)], 5, true);
      void pts;
    }
  };

  // ---------------------------------------------------------------- head: bascinet, face, beard, plume
  const head = () => {
    const hz = z(Fh.o) + 1;
    const hf = facing(c, Fh.z);
    // neck / aventail (mail cape at the neck)
    const AV = c.L('aventail', M.mail, hz - 0.6, { form: 'round', pattern: (x, y) => (((Math.floor(x) + Math.floor(y)) & 1) ? 0 : -1), frame: { o: c.pr(neck), u: { x: 1, y: 0 }, v: { x: 0, y: 1 } } });
    volume(c, AV, [ring(Fc, 8.4, 7, 5.2), ring(Fc, 12, 5.4, 5)]);
    // gorget band
    const GO = c.L('gorget', M.gold, hz - 0.5, { form: 'metal', sep: true });
    const gr = ring(Fc, 8.8, 7.2, 5.3, 20).filter((q) => z(q) >= z(at(Fc, 0, 8.8, 0)) - 0.5).map((q) => c.pr(q)).sort((a, b) => a.x - b.x);
    if (gr.length > 1) P.stroke(GO, gr, 2, { cap: false });
    // helmet dome
    const Hd = c.L('helm', M.steel, hz, { form: 'metal' });
    const R = 7.4;
    volume(c, Hd, [ring(Fh, 5.5, 4.6, 5.2), ring(Fh, 3, 7, 7.4), ring(Fh, -1.5, 7.3, 7.6), ring(Fh, -5.4, 6.4, 6.6)]);
    void R;
    // face opening: skin, eyes, nose guard, beard
    if (hf > -0.15) {
      const F = c.L('face', M.skin, hz + 0.1, { form: 'round', clip: Hd, shade: 0.7 });
      const fo: V3[] = [];
      for (let ai = -4; ai <= 4; ai++) for (const el of [12, -5, -22, -40]) {
        const a = (ai * 15 * Math.PI) / 180, e = (el * Math.PI) / 180;
        const rr = 7.3 * (el < -30 ? 0.82 : 1);
        const n: V3 = [Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)];
        fo.push(at(Fh, n[0] * rr * 0.78 * (1 - Math.max(0, -el - 20) / 60), n[1] * rr, n[2] * rr));
      }
      const vis = fo.filter((q) => facing(c, vs(q, Fh.o)) > 0.05);
      const pts = vis.map((q) => c.pr(q));
      if (pts.length > 2) P.poly(F, hull(pts));
      // brow shadow under the helmet rim
      P.toneIn(F, [c.pr(at(Fh, -5, 2, 7)), c.pr(at(Fh, 5, 2, 7)), c.pr(at(Fh, 5, 0.6, 7)), c.pr(at(Fh, -5, 0.6, 7))], 2);
      // eyes: each only when its side faces us
      const blink = (p.blink as number) > 0.5;
      for (const ex of [-2.3, 2.3]) {
        const e3 = at(Fh, ex, -0.6, 6.6);
        const en = vn(va(Fh.z, vm(Fh.x, ex * 0.18)));
        if (facing(c, en) < 0.15) continue;
        const q = c.pr(e3);
        const EY = c.L('eye', M.eye, hz + 0.2, { form: 'flat', noLine: true, clip: F });
        if (blink) P.dot(EY, q.x, q.y + 0.5, 0);
        else { P.dot(EY, q.x, q.y - 0.5, 0); P.dot(EY, q.x, q.y + 0.5, 0); }
      }
      // beard: a full block below the mouth
      const BD = c.L('beard', M.beard, hz + 0.25, { form: 'round' });
      const bpts = [at(Fh, -4.4, -2.8, 6.2), at(Fh, -2, -2.2, 6.8), at(Fh, 2, -2.2, 6.8), at(Fh, 4.4, -2.8, 6.2), at(Fh, 3.4, -7, 5.4), at(Fh, 0, -8.6, 6.4), at(Fh, -3.4, -7, 5.4), at(Fh, 0, -6.5, 7.6)].map((q) => c.pr(q));
      P.poly(BD, hull(bpts));
      // mouth: a dark line, open when shouting
      const mq = c.pr(at(Fh, 0, -3.8, 6.9));
      if ((p.mouth as number) > 0.5) { P.dot(BD, mq.x, mq.y, 0); P.dot(BD, mq.x + 1, mq.y, 0); P.dot(BD, mq.x, mq.y + 1, 0); P.dot(BD, mq.x + 1, mq.y + 1, 1); }
      else { P.dot(BD, mq.x, mq.y, 1); P.dot(BD, mq.x + 1, mq.y, 1); }
      // nose guard
      const NG = c.L('nasal', M.steel, hz + 0.3, { form: 'metal', sep: true });
      P.stroke(NG, [c.pr(at(Fh, 0, 3.5, 7.2)), c.pr(at(Fh, 0, -2, 7.4))], [2.2, 1.6]);
    }
    // helmet details: brow band (gold), ridge, cheek guard rivets
    const band = ring(Fh, 2.2, 7.2, 7.5, 24).filter((q) => z(q) > z(Fh.o) - 0.5).map((q) => c.pr(q)).sort((a, b) => a.x - b.x);
    const BB = c.L('helmBand', M.gold, hz + 0.32, { form: 'metal', noLine: true, clip: Hd });
    if (band.length > 1) P.stroke(BB, band, 1.8, { cap: false });
    const ridge = [at(Fh, 0, 7.4, -3), at(Fh, 0, 7.6, 0), at(Fh, 0, 6.6, 4), at(Fh, 0, 3.6, 6.8)].filter((q) => z(q) > z(Fh.o) - 2).map((q) => c.pr(q));
    if (ridge.length > 1) P.lines(Hd, ridge, 5, true);
    // plume: three locks of crimson horsehair streaming from the crest
    const pz = facing(c, Fh.z) > 0.3 ? hz - 0.4 : hz + 0.4;
    if (SKIN === 'frost') crystalCrest(hz);
    if (SKIN === 'sun') halo(hz);
    if (SKIN === '') {
    const PL = c.L('plume', M.plume, pz, { form: 'cyl' });
    const root = c.pr(at(Fh, 0, 6.6, -1.2));
    const locks = ['plumeA', 'plumeB', 'plumeC'].map((n) => c.strand(n)).filter((q) => q.length);
    locks.forEach((lk, li) => {
      const path = [root, ...lk.slice(1).map((q) => c.pr(q))];
      P.stroke(PL, path, li === 1 ? [5, 6.5, 5.5, 3.5, 1.2] : [3.5, 4.5, 4, 2.5, 1]);
    });
    // hair streaks along the locks
    locks.forEach((lk) => {
      const path = lk.map((q) => c.pr(q));
      for (let i = 1; i < path.length; i++) {
        const a = path[i - 1], b = path[i];
        P.line(PL, lerp2(a, b, 0.1), lerp2(a, b, 0.8), i < 2 ? 5 : 4, true);
        P.line(PL, add2(lerp2(a, b, 0.2), { x: 1, y: 1 }), add2(lerp2(a, b, 0.9), { x: 1, y: 1 }), 2, true);
      }
    });
    }
    // crest socket
    const CS = c.L('crest', M.gold, Math.max(pz, hz) + 0.05, { form: 'metal', sep: true });
    P.ellipse(CS, c.pr(at(Fh, 0, 7, -0.8)), 2, 1.6);
    // gilded wings on the helmet sides: swept-back feathers
    for (const sx of [-1, 1]) {
      const o = at(Fh, sx * 6.9, 2.4, -1.5);
      const wn: V3 = vm(vn(Fh.x), sx);
      const near = facing(c, wn) > -0.2;
      if (Math.abs(facing(c, vn(vcross(vn(va(vm(vn(Fh.z), -0.75), vm(vn(Fh.x), sx * 0.66))), vn(Fh.y))))) < 0.12) continue;
      const u = vn(va(vm(vn(Fh.z), -0.75), vm(vn(Fh.x), sx * 0.66))), vv = vn(Fh.y);
      if (SKIN === 'frost') {
        // three ice shards sweep back from each cheek
        const W = c.L('wing' + sx, MX.ice, near ? hz + 0.35 : hz - 0.5, { form: 'metal', sep: true });
        plate(c, W, o, vm(u, HS), vm(vv, HS), [[-1, -1], [2, -1.4], [9, 1.2], [3.6, 1.6], [8.4, 5.6], [2.6, 3.4], [5.4, 9.6], [0.4, 4]]);
        P.line(W, onPlate(c, o, vm(u, HS), vm(vv, HS), 0.5, 0.2), onPlate(c, o, vm(u, HS), vm(vv, HS), 8, 1.3), 5, true);
        continue;
      }
      const ws = SKIN === 'sun' ? 1.45 : 1;
      const W = c.L('wing' + sx, M.gold, near ? hz + 0.35 : hz - 0.5, { form: 'metal', sep: true });
      const wpts = plate(c, W, o, vm(u, HS * ws), vm(vv, HS * ws), [[-1, -1.2], [1.6, -1.6], [5.4, 0.2], [7.6, 3.4], [6.2, 3.2], [7.4, 6.6], [5, 5.2], [4.6, 8], [2.6, 5.4], [0.2, 4.2]]);
      // feather separations
      P.line(W, onPlate(c, o, vm(u, HS * ws), vm(vv, HS * ws), 1.5, 0.6), onPlate(c, o, vm(u, HS * ws), vm(vv, HS * ws), 6.2, 3.2), 2, true);
      P.line(W, onPlate(c, o, vm(u, HS * ws), vm(vv, HS * ws), 1.5, 1.6), onPlate(c, o, vm(u, HS * ws), vm(vv, HS * ws), 5, 5.2), 2, true);
      void wpts;
    }
    return hz;
  };

  // ---------------------------------------------------------------- order: far arm, far pauldron, torso stack, near arm, near pauldron, head
  if (SKIN === 'sun') wings();
  arm('R');
  const azL = arm('L');
  pauldron('R');
  pauldron('L');
  if (SKIN === 'frost') mantle();
  shield(azL);
  const sw = sword();
  drawSmear();
  head();
  // glow from the oath (special, cast): a halo of gold on the blade/shield edge handled by fx; here a faint emissive pulse on the gold trims
  void glow;
  c.pr = pr0;
  return { head: S(Fh.o), chest: S(Fc.o), tip: S(sw.tip), handR: S(hR), handL: S(hL) };
}

const W = (p: Pose) => (p.wind as number) ?? 0;
// ------------------------------------------------------------------ rig sketch (shared humanoid rig motion)
const SK = { K: 43.6, map: { wpn: 'sw', off: 'shN', offUp: 'shU' } };
const swN = (t: number, p: Pose): Pose => {
  const d = vn(p.sw as V3);
  let up: V3 = [0, 0, -1];
  if (Math.abs(d[2]) > 0.9) up = [0, 1, 0];
  return { swN: vn(vcross(d, up)) };
};
const R = GAR.ANIMS;
const rs = (an: string) => sketch(base, R[an].pose, SK, swN);
const A = {
  idle: { frames: R.idle.frames, loop: true, dur: R.idle.dur, sample: rs('idle') },
  run: { frames: R.run.frames, loop: true, dur: R.run.dur, sample: rs('run') },
  attack: { frames: R.attack.frames, loop: false, dur: R.attack.dur, sample: rs('attack') },
  attack2: { frames: R.cast.frames, loop: false, dur: R.cast.dur, sample: rs('cast') },
  cast: { frames: 16, loop: false, dur: 0.9, sample: cast },
  special: { frames: R.special.frames, loop: false, dur: R.special.dur, sample: rs('special') },
  hit: { frames: R.hit.frames, loop: false, dur: R.hit.dur, sample: rs('hit') },
  death: { frames: R.death.frames, loop: false, dur: R.death.dur, sample: rs('death') },
  victory: { frames: R.victory.frames, loop: true, dur: R.victory.dur, sample: rs('victory') },
};
const H: Hero2 = {
  id: 'halvard',
  W: 96, H: 104, ax: 48, ay: 88,
  stride: 1 / (2 * GAR.STRIDE * SK.K),
  bust: 55,
  anims: A,

  strands: {
    capeL: { root: (p) => at(body(p).Fc, -9, 7, -4), rest: (p) => va(vm(body(p).Fc.z, -0.35 - W(p) * 0.75), [0, -1 + W(p) * 0.15, 0]), segs: 3, len: 23, stiff: 0.16, damp: 0.8, grav: 0.12 },
    capeC: { root: (p) => at(body(p).Fc, 0, 8.5, -6), rest: (p) => va(vm(body(p).Fc.z, -0.4 - W(p) * 0.85), [0, -1 + W(p) * 0.2, 0]), segs: 3, len: 25, stiff: 0.14, damp: 0.8, grav: 0.12 },
    capeR: { root: (p) => at(body(p).Fc, 9, 7, -4), rest: (p) => va(vm(body(p).Fc.z, -0.35 - W(p) * 0.75), [0, -1 + W(p) * 0.15, 0]), segs: 3, len: 23, stiff: 0.16, damp: 0.8, grav: 0.12 },
    tabF: { root: (p) => at(body(p).Fp, 0, 1, 6), rest: (p) => va(vm(body(p).Fp.z, 0.18), [0, -1, 0]), segs: 2, len: 12, stiff: 0.25, damp: 0.75 },
    tabB: { root: (p) => at(body(p).Fp, 0, 1, -6), rest: (p) => va(vm(body(p).Fp.z, -0.18), [0, -1, 0]), segs: 2, len: 12, stiff: 0.25, damp: 0.75 },
    plumeA: { root: (p) => at(body(p).Fh, 0, 6.6, -1.2), rest: (p) => va(va(vm(vn(body(p).Fh.z), -1), vm(vn(body(p).Fh.x), -0.45)), [0, 0.5, 0]), segs: 4, len: 15, stiff: 0.14, damp: 0.8, grav: 0.18 },
    plumeB: { root: (p) => at(body(p).Fh, 0, 6.6, -1.2), rest: (p) => va(vm(vn(body(p).Fh.z), -1), [0, 0.7, 0]), segs: 4, len: 18, stiff: 0.12, damp: 0.8, grav: 0.2 },
    plumeC: { root: (p) => at(body(p).Fh, 0, 6.6, -1.2), rest: (p) => va(va(vm(vn(body(p).Fh.z), -1), vm(vn(body(p).Fh.x), 0.45)), [0, 0.5, 0]), segs: 4, len: 15, stiff: 0.14, damp: 0.8, grav: 0.18 },
  },
  draw,
  scale: 1.2,
  skins: ['frost', 'sun'],
  skin: (id) => { SKIN = id; swapMats(M, SWAPS[id], INK); },
};
void lerpPose; void P2V; void sub2; void mul2; void norm2; void perp2; void len2; void vl; void hull; void ring; void vs;
export default H;
