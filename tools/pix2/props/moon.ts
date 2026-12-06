/**
 * Tide of the Drowned Moon: a vast pale moon, cold and wet, with dark seas,
 * craters and a teal rim light where the water clings; and the curling crest
 * of a tide wave (three curl frames). Moon anchor = its centre; wave anchor =
 * the foot of the crest.
 */
import { Painter, type Mat, type P2 } from '../paint';
import { tones } from '../color';
import { cut, type Trimmed } from './pack';

const M = {
  moon: { ramp: tones('#4a5a78', '#7488a8', '#a2b4cc', '#cbd8e6', '#e8f0f6', '#ffffff'), form: 'round', emis: 0.6, ink: [40, 52, 80] } as Mat,
  sea: { ramp: tones('#3a4a68', '#56688a', '#7486a6', '#94a6c0', '#b4c4d8', '#d4e0ec'), form: 'flat', emis: 0.5 } as Mat,
  rim: { ramp: tones('#2a8a9a', '#3ab0b8', '#5ad0d0', '#8af0e8', '#c8fff6', '#ffffff'), form: 'glow', emis: 1 } as Mat,
  water: { ramp: tones('#0a2a4a', '#13426a', '#1e5e8a', '#3a86ae', '#6ab4d0', '#a8e0f0'), form: 'round', ink: [8, 22, 44] } as Mat,
  foam: { ramp: tones('#6aa0c0', '#8ac0d8', '#b0dcec', '#d8f2fa', '#f2fcff', '#ffffff'), form: 'round', ink: [40, 90, 130] } as Mat,
};

function moon(): Trimmed {
  const W = 230, H = 230, c: P2 = { x: 115, y: 115 }, R = 98;
  const P = new Painter(W, H);
  const B = P.layer('moon', M.moon, 1, { form: 'round' });
  P.ellipse(B, c, R, R);
  // seas: soft dark blobs (an invented face, not Earth's moon)
  const SE = P.layer('seas', M.sea, 1.1, { clip: B, noInk: true, noLine: true, noCast: true, form: 'flat', base: 2 });
  const seas: [number, number, number, number][] = [[-30, -26, 30, 20], [12, -40, 22, 14], [26, 4, 34, 24], [-22, 30, 26, 16], [-50, 6, 14, 22], [44, 44, 16, 12]];
  for (const [x, y, rx, ry] of seas) { P.blob(SE, Array.from({ length: 9 }, (_, i) => { const t = (i / 9) * Math.PI * 2; const k = 0.8 + 0.35 * Math.abs(Math.sin(i * 2.3 + x)); return { x: c.x + x + Math.cos(t) * rx * k, y: c.y + y + Math.sin(t) * ry * k }; })); }
  for (const [x, y, rx, ry] of seas) P.toneIn(SE, Array.from({ length: 9 }, (_, i) => { const t = (i / 9) * Math.PI * 2; return { x: c.x + x + 3 + Math.cos(t) * rx * 0.55, y: c.y + y + 2 + Math.sin(t) * ry * 0.55 }; }), 1);
  // craters: a dark rim on the upper left, a lit rim on the lower right
  const craters: [number, number, number][] = [[40, -56, 9], [-62, -30, 7], [-8, 58, 11], [60, -14, 6], [-40, 62, 5], [6, -8, 5], [-70, 30, 5], [30, 72, 6]];
  for (const [x, y, r] of craters) {
    const CR = P.layer('cr' + x, M.moon, 1.2, { clip: B, form: 'flat', base: 2, noInk: true, noCast: true, noLine: true });
    P.ellipse(CR, { x: c.x + x, y: c.y + y }, r, r * 0.9);
    P.toneIn(CR, Array.from({ length: 10 }, (_, i) => { const t = (i / 10) * Math.PI * 2; return { x: c.x + x + 1.5 + Math.cos(t) * r * 0.8, y: c.y + y + 1.5 + Math.sin(t) * r * 0.7 }; }), 4);
  }
  // wet teal rim light on the lower right edge
  const RM = P.layer('rim', M.rim, 1.4, { clip: B, form: 'glow', noInk: true, noCast: true, noLine: true });
  const arc: P2[] = [];
  for (let i = 0; i <= 24; i++) { const t = -0.3 + (i / 24) * 2.1; arc.push({ x: c.x + Math.cos(t) * R, y: c.y + Math.sin(t) * R }); }
  for (let i = 24; i >= 0; i--) { const t = -0.3 + (i / 24) * 2.1; const k = 0.93 - 0.03 * Math.sin((i / 24) * Math.PI); arc.push({ x: c.x + 6 + Math.cos(t) * R * k, y: c.y + 4 + Math.sin(t) * R * k }); }
  P.poly(RM, arc);
  // water running off it: a few drips from the lower rim
  for (const x of [-30, 10, 38]) { const y = Math.sqrt(R * R - x * x); P.stroke(RM, [{ x: c.x + x, y: c.y + y - 6 }, { x: c.x + x + 1, y: c.y + y - 1 }], 2); }
  return cut('moon', P, c.x, c.y);
}

/** a curling crest: k = 0 rising, 1 curled, 2 breaking */
function wave(k: number): Trimmed {
  const W = 240, H = 140, ax = 120, ay = 120;
  const P = new Painter(W, H);
  const h = 70 + k * 12, curl = 30 + k * 18;
  const body: P2[] = [
    { x: 10, y: ay }, { x: 60, y: ay - h * 0.25 }, { x: 100, y: ay - h * 0.7 }, { x: 132, y: ay - h },
    { x: 132 + curl * 0.8, y: ay - h - 6 + k * 2 }, { x: 132 + curl * 1.2, y: ay - h + 18 + k * 6 },
    { x: 132 + curl * 0.7, y: ay - h + 14 + k * 4 }, { x: 136, y: ay - h * 0.55 }, { x: 160, y: ay - 6 }, { x: 230, y: ay },
  ];
  const B = P.layer('water', M.water, 1, { form: 'round' });
  P.blob(B, body);
  // bands of lighter water along the face
  P.toneIn(B, [{ x: 70, y: ay - h * 0.3 }, { x: 110, y: ay - h * 0.75 }, { x: 128, y: ay - h * 0.8 }, { x: 128, y: ay - h * 0.4 }, { x: 96, y: ay - 6 }], 4);
  P.toneIn(B, [{ x: 112, y: ay - h * 0.75 }, { x: 130, y: ay - h * 0.95 }, { x: 132, y: ay - h * 0.6 }], 5);
  // foam: a crest of claws on top, curling over
  const F = P.layer('foam', M.foam, 2, { form: 'round' });
  P.stroke(F, [{ x: 92, y: ay - h * 0.62 }, { x: 122, y: ay - h * 0.98 }, { x: 132 + curl * 0.6, y: ay - h - 8 }, { x: 132 + curl * 1.15, y: ay - h + 10 + k * 6 }], (t) => 5 + 8 * Math.sin(Math.PI * t));
  for (let i = 0; i < 5 + k; i++) {
    const t = 0.35 + i * 0.12;
    const bx = 132 + curl * (t * 1.1), by = ay - h - 6 + t * (18 + k * 6);
    P.stroke(F, [{ x: bx, y: by }, { x: bx + 6, y: by + 4 + i }, { x: bx + 4 + i, y: by + 10 + i * 2 }], (q) => 4 * (1 - q) + 1);
  }
  // spray dots
  for (let i = 0; i < 8; i++) P.ellipse(F, { x: 110 + i * 9 + k * 6, y: ay - h - 12 - ((i * 7) % 10) }, 1.6, 1.6);
  // foot foam
  P.stroke(F, [{ x: 140, y: ay - 4 }, { x: 180, y: ay - 2 }, { x: 228, y: ay - 1 }], 5);
  return cut('wave' + k, P, ax, ay);
}

export function bakeMoon(): Trimmed[] {
  return [moon(), wave(0), wave(1), wave(2)];
}
