/**
 * Hammer of the First Forge: a god's maul swinging down out of the sky.
 * A blackened iron head with bevelled faces, two gilded bands and a molten
 * rune that burns through cracks in the metal; a long ash haft wrapped in
 * leather with gold ferrules. Painted once per swing angle, anchored on the
 * butt of the haft (the swing pivots there, far up in the sky).
 */
import { Painter, type Mat, type P2, add2, mul2 } from '../paint';
import { ramp, tones } from '../color';
import { cut, type Trimmed } from './pack';

const INK: [number, number, number] = [20, 16, 22];
const M = {
  iron: { ramp: ramp('#4a4a58', { shift: 8, spread: 1.35, cool: 240 }), form: 'metal' } as Mat,
  face: { ramp: ramp('#6a6e7e', { shift: 8, spread: 1.3, cool: 230 }), form: 'metal' } as Mat,
  gold: { ramp: ramp('#d8a23a', { shift: 10, cool: 20 }), form: 'metal' } as Mat,
  wood: { ramp: ramp('#7a4e2e', { shift: 9 }), form: 'cyl' } as Mat,
  wrap: { ramp: ramp('#5a2e22', { shift: 8 }), form: 'cyl' } as Mat,
  rune: { ramp: tones('#a8300c', '#e85a12', '#ff9a2a', '#ffd25a', '#fff2b0', '#ffffff'), form: 'glow', emis: 1 } as Mat,
};
for (const m of Object.values(M)) m.ink = [0, 1, 2].map((i) => Math.round(m.ramp[0][i] * 0.45 + INK[i] * 0.55)) as [number, number, number];

/** swing angles (degrees, screen space, from the pivot toward the head): raised -> impact */
export const FORGE_ANGLES = [250, 228, 208, 188, 168];
const HAFT = 176, HL = 50, HW = 34;

function hammer(phi: number, heat: number): Trimmed {
  const W = 520, H = 520, ax = 260, ay = 260;
  const P = new Painter(W, H);
  const a = (phi * Math.PI) / 180;
  const d: P2 = { x: Math.cos(a), y: Math.sin(a) };
  // the head's long axis: the perpendicular that points down-screen at impact (the striking face)
  let n: P2 = { x: -d.y, y: d.x };
  if (n.y < 0 || (Math.abs(n.y) < 0.2 && n.x > 0)) n = { x: d.y, y: -d.x };
  const O: P2 = { x: ax, y: ay };
  const at = (along: number, across: number): P2 => add2(O, add2(mul2(d, along), mul2(n, across)));
  const frame = { o: O, u: d, v: n };

  // ---- haft
  const HF = P.layer('haft', M.wood, 1, { form: 'cyl', frame, pattern: (lx) => ((Math.floor(lx / 9) % 3) === 0 ? -1 : 0) });
  P.stroke(HF, [at(-6, 0), at(HAFT * 0.5, 0), at(HAFT + 6, 0)], (t) => 13 - t * 2, { smooth: false });
  const WR = P.layer('wrap', M.wrap, 1.1, { form: 'cyl', sep: true, frame, pattern: (lx, ly) => (((Math.floor((lx + ly * 0.8) / 4)) & 1) ? -1 : 0) });
  P.stroke(WR, [at(10, 0), at(70, 0)], 15, { smooth: false });
  for (const s of [4, 76, HAFT - 10]) {
    const FE = P.layer('ferrule' + s, M.gold, 1.2, { form: 'metal', sep: true });
    P.stroke(FE, [at(s - 3, 0), at(s + 3, 0)], s > 100 ? 17 : 17, { smooth: false });
  }
  // pommel: a gold knot with a spike
  const PO = P.layer('pommel', M.gold, 1.3, { form: 'round', sep: true });
  P.ellipse(PO, at(-8, 0), 9, 9);
  P.poly(PO, [at(-14, -5), at(-30, 0), at(-14, 5)]);

  // ---- head (the long axis is n; the striking face at +n)
  const c0 = HAFT + HW * 0.6;
  const HD = P.layer('head', M.iron, 2, { form: 'metal' });
  const bev = 9;
  P.poly(HD, [
    at(c0 - HW, -HL + bev), at(c0 - HW + bev, -HL), at(c0 + HW - bev, -HL), at(c0 + HW, -HL + bev),
    at(c0 + HW, HL - bev), at(c0 + HW - bev, HL), at(c0 - HW + bev, HL), at(c0 - HW, HL - bev),
  ]);
  // waist: the head narrows around the eye, so it reads as forged rather than a box
  P.poly(HD, [at(c0 - HW - 4, -14), at(c0 + HW + 4, -14), at(c0 + HW + 4, 14), at(c0 - HW - 4, 14)]);
  // faces: the striking face (+n) and the back face, darker steel plates
  for (const s of [-1, 1]) {
    const FC = P.layer('face' + s, M.face, 2.2, { form: 'metal', sep: true });
    P.poly(FC, [at(c0 - HW + 3, s * (HL - 1)), at(c0 + HW - 3, s * (HL - 1)), at(c0 + HW + 3, s * (HL + 7)), at(c0 - HW - 3, s * (HL + 7))]);
    // gilded band a little in from each face
    const GB = P.layer('band' + s, M.gold, 2.3, { form: 'metal', sep: true });
    P.poly(GB, [at(c0 - HW - 1, s * (HL - 13)), at(c0 + HW + 1, s * (HL - 13)), at(c0 + HW + 1, s * (HL - 6)), at(c0 - HW - 1, s * (HL - 6))]);
    for (const k of [-0.5, 0, 0.5]) P.dot(GB, at(c0 + k * HW * 1.4, s * (HL - 9.5)).x, at(c0 + k * HW * 1.4, s * (HL - 9.5)).y, 5);
  }
  // collar where the haft enters
  const CL = P.layer('collar', M.gold, 2.4, { form: 'metal', sep: true });
  P.poly(CL, [at(c0 - HW - 7, -12), at(c0 - HW + 2, -16), at(c0 - HW + 2, 16), at(c0 - HW - 7, 12)]);
  // the molten rune: a sun disc with rays, and cracks that bleed light
  const RU = P.layer('rune', M.rune, 2.6, { form: 'glow', noInk: true, noCast: true, clip: HD, lift: heat });
  const rc = at(c0, 0);
  P.ellipse(RU, rc, 10, 10);
  P.ellipse(HD, rc, 13, 13);
  const RI = P.layer('runeRing', M.gold, 2.5, { form: 'metal', sep: true });
  const ring: P2[] = Array.from({ length: 24 }, (_, i) => { const t = (i / 24) * Math.PI * 2; return add2(rc, { x: Math.cos(t) * 13, y: Math.sin(t) * 13 }); });
  P.stroke(RI, [...ring, ring[0]], 3, { cap: false, smooth: false });
  P.ellipse(RU, rc, 10, 10);
  const circ = (r: number) => Array.from({ length: 20 }, (_, i) => { const t = (i / 20) * Math.PI * 2; return add2(rc, { x: Math.cos(t) * r, y: Math.sin(t) * r }); });
  P.toneIn(RU, circ(10.5), 1 + heat);
  P.toneIn(RU, circ(7.5), 2 + heat);
  P.toneIn(RU, circ(4.5), 3 + heat);
  P.toneIn(RU, circ(2), 4 + heat);
  // sun rays carved into the disc
  for (let i = 0; i < 6; i++) { const t = (i / 6) * Math.PI * 2 + 0.26; P.line(RU, add2(rc, { x: Math.cos(t) * 3, y: Math.sin(t) * 3 }), add2(rc, { x: Math.cos(t) * 9, y: Math.sin(t) * 9 }), 0, true); }
  const CR = P.layer('cracks', M.rune, 2.7, { form: 'glow', noInk: true, noCast: true, noLine: true, clip: HD });
  const cracks: [number, number][][] = [
    [[0, 14], [5, 22], [2, 30], [9, 38]],
    [[0, -14], [-6, -22], [-2, -31], [-10, -37]],
    [[13, 0], [22, 5], [29, 2]],
    [[-13, 0], [-21, -4], [-28, 1]],
    [[9, 10], [16, 18], [24, 20]],
  ];
  for (const cr of cracks) P.lines(CR, cr.map(([u, v]) => at(c0 + u, v)), heat > 0.5 ? 3 : 1);
  return cut('swing' + FORGE_ANGLES.indexOf(phi) + (heat > 0.5 ? 'hot' : ''), P, ax, ay);
}

export function bakeForge(): Trimmed[] {
  const out: Trimmed[] = [];
  for (const phi of FORGE_ANGLES) out.push(hammer(phi, 0));
  out.push(hammer(FORGE_ANGLES[FORGE_ANGLES.length - 1], 1));
  return out;
}
