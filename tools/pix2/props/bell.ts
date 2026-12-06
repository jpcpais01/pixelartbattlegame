/**
 * Toll of the Great Bell: a temple bell the size of a tower. Old bronze gone
 * green at the rims, raised bands that split the body into panels, rows of
 * bosses in the upper panels, a lotus striking seat, a dragon-loop crown on
 * top. Also the hanging log striker. Anchor = centre of the bell's mouth.
 * Frames: rest, and two swing tilts (the bell rocks as it tolls).
 */
import { Painter, type Mat, type P2 } from '../paint';
import { ramp, tones } from '../color';
import { cut, type Trimmed } from './pack';

const INK: [number, number, number] = [18, 16, 14];
const M = {
  bronze: { ramp: ramp('#a8743a', { shift: 10, cool: 200, spread: 1.15 }), form: 'metal' } as Mat,
  band: { ramp: ramp('#c8924a', { shift: 10, cool: 200 }), form: 'metal' } as Mat,
  patina: { ramp: tones('#1e4a44', '#2e6a5e', '#3e8a76', '#5aaa8e', '#86c8a8', '#bfe8cc'), form: 'flat' } as Mat,
  dark: { ramp: ramp('#3a2a20', { shift: 6 }), form: 'flat' } as Mat,
  wood: { ramp: ramp('#8a5a32', { shift: 9 }), form: 'cyl' } as Mat,
  rope: { ramp: ramp('#d8c08a', { shift: 8 }), form: 'cyl' } as Mat,
  glow: { ramp: tones('#a86a1a', '#e0a030', '#ffd060', '#ffe89a', '#fff6d0', '#ffffff'), form: 'glow', emis: 1 } as Mat,
};
for (const m of Object.values(M)) m.ink = [0, 1, 2].map((i) => Math.round(m.ramp[0][i] * 0.45 + INK[i] * 0.55)) as [number, number, number];

function bell(key: string, tilt: number, ring: number): Trimmed {
  const W = 220, H = 262, ax = 110, ay = 236;
  const P = new Painter(W, H);
  const a = (tilt * Math.PI) / 180, cs = Math.cos(a), sn = Math.sin(a);
  // local (x right, y up from the mouth centre) -> canvas, rotated about the crown (it swings from the top)
  const pivot = { x: 0, y: 176 };
  const T = (x: number, y: number): P2 => { const dx = x - pivot.x, dy = y - pivot.y; return { x: ax + pivot.x + dx * cs - dy * sn, y: ay - (pivot.y + dx * sn + dy * cs) }; };
  const R0 = 66, R1 = 50; // mouth / shoulder half widths
  const prof = (y: number) => (y < 20 ? R0 - (y / 20) * 3 : y < 150 ? R0 - 3 - ((y - 20) / 130) * (R0 - 3 - R1) : R1 - Math.pow((y - 150) / 26, 2) * 22);
  const body: P2[] = [];
  for (let y = 0; y <= 176; y += 4) body.push(T(prof(y), y));
  for (let y = 176; y >= 0; y -= 4) body.push(T(-prof(y), y));
  const B = P.layer('body', M.bronze, 2, { form: 'metal', lift: ring });
  P.poly(B, body);
  // the mouth lip (a rolled rim) and patina drips
  const LIP = P.layer('lip', M.band, 2.2, { form: 'metal', sep: true, lift: ring });
  P.poly(LIP, [T(-R0 - 2, -2), T(R0 + 2, -2), T(R0 + 1, 10), T(-R0 - 1, 10)]);
  const PA = P.layer('patina', M.patina, 2.1, { clip: B, noInk: true, noLine: true, noCast: true, form: 'flat', base: 2 });
  for (let i = 0; i < 9; i++) { const x = -56 + i * 14, h = 12 + ((i * 37) % 16); P.poly(PA, [T(x - 4, 10), T(x + 4, 10), T(x + 2, 10 + h), T(x - 1, 10 + h + 3)]); }
  P.poly(PA, [T(-R1, 150), T(R1, 150), T(R1 - 8, 168), T(-R1 + 8, 168)]);
  // horizontal bands and the vertical band dividing the panels
  for (const y of [34, 96, 146]) {
    const BD = P.layer('band' + y, M.band, 2.4, { form: 'metal', sep: true, lift: ring });
    P.poly(BD, [T(-prof(y) - 1, y - 3), T(prof(y) + 1, y - 3), T(prof(y + 4) + 1, y + 3), T(-prof(y + 4) - 1, y + 3)]);
  }
  const VB = P.layer('vband', M.band, 2.3, { form: 'metal', sep: true, lift: ring });
  P.poly(VB, [T(-3, 34), T(3, 34), T(3, 146), T(-3, 146)]);
  // bosses: 3 rows x 3 in each upper panel
  for (const side of [-1, 1]) for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) {
    const BS = P.layer(`boss${side}${r}${c}`, M.band, 2.5, { form: 'round', sep: true, lift: ring });
    const p = T(side * (14 + c * 13), 110 + r * 12);
    P.ellipse(BS, p, 3.4, 3.4);
  }
  // the lotus striking seat
  const LO = P.layer('lotus', M.band, 2.5, { form: 'round', sep: true, lift: ring });
  const lc = T(-34, 62);
  P.ellipse(LO, lc, 11, 11);
  for (let i = 0; i < 8; i++) { const t = (i / 8) * Math.PI * 2; P.ellipse(LO, { x: lc.x + Math.cos(t) * 10, y: lc.y + Math.sin(t) * 10 }, 4, 4); }
  const LC = P.layer('lotusC', M.dark, 2.6, { form: 'flat', base: 2, noInk: true });
  P.ellipse(LC, lc, 4, 4);
  // dragon loop on the crown: two arched necks meeting in a ring
  const DL = P.layer('loop', M.band, 1.9, { form: 'cyl', lift: ring });
  P.stroke(DL, [T(-26, 172), T(-30, 190), T(-14, 206), T(0, 200)], 10);
  P.stroke(DL, [T(26, 172), T(30, 190), T(14, 206), T(0, 200)], 10);
  P.ellipse(DL, T(0, 204), 7, 7);
  // glowing seam when it rings
  if (ring > 0) {
    const G = P.layer('glow', M.glow, 3, { form: 'glow', clip: B, noInk: true, noCast: true, noLine: true });
    for (const y of [34, 96, 146]) P.lines(G, [T(-prof(y) + 2, y), T(prof(y) - 2, y)], 3);
    P.ellipse(G, lc, 4, 4);
  }
  // the dark inside of the mouth
  const IN = P.layer('inside', M.dark, 1.5, { form: 'flat', base: 1 });
  P.ellipse(IN, T(0, 2), R0 - 4, 7, -a);
  return cut(key, P, ax, ay);
}

function striker(): Trimmed {
  const W = 200, H = 70;
  const P = new Painter(W, H);
  const L = P.layer('log', M.wood, 1, { form: 'cyl', pattern: (lx) => (Math.floor(lx / 13) % 4 === 0 ? -1 : 0), frame: { o: { x: 20, y: 40 }, u: { x: 1, y: 0 }, v: { x: 0, y: 1 } } });
  P.stroke(L, [{ x: 20, y: 40 }, { x: 180, y: 40 }], 24, { smooth: false });
  for (const x of [60, 140]) {
    const R = P.layer('rope' + x, M.rope, 1.2, { form: 'cyl', sep: true });
    P.stroke(R, [{ x: x - 3, y: 40 }, { x: x + 3, y: 40 }], 27, { smooth: false, cap: false });
    P.stroke(R, [{ x, y: 28 }, { x: x + 2, y: 6 }], 3);
  }
  const E = P.layer('end', M.dark, 1.1, { form: 'flat', base: 2 });
  P.ellipse(E, { x: 21, y: 40 }, 5, 11);
  return cut('striker', P, 20, 40);
}

export function bakeBell(): Trimmed[] {
  return [bell('rest', 0, 0), bell('tiltL', -7, 0), bell('tiltR', 7, 0), bell('ring', 0, 1), striker()];
}
