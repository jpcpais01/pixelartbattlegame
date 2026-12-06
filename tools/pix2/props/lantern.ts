/**
 * Night of a Hundred Lanterns: paper sky lanterns. A ribbed paper body that
 * glows from inside (warm core, cooler paper toward the rims), black lacquer
 * caps, a little flame window and a tassel. Four flicker frames per colour;
 * plus a great lantern (the first one, carried up by the caster's team).
 */
import { Painter, type Mat, type P2, add2 } from '../paint';
import { tones, ramp } from '../color';
import { cut, type Trimmed } from './pack';

const INK: [number, number, number] = [26, 12, 14];
const PAPER: Record<string, Mat> = {
  red: { ramp: tones('#6a1410', '#b02a18', '#e2502a', '#ff8a44', '#ffc070', '#fff0c0'), form: 'glow', emis: 0.85 },
  gold: { ramp: tones('#7a3a0a', '#c06a12', '#ec9a2a', '#ffc44e', '#ffe48a', '#fffbe0'), form: 'glow', emis: 0.85 },
  rose: { ramp: tones('#6a1438', '#ac2a5a', '#e2507a', '#ff86a2', '#ffc0cc', '#fff0f2'), form: 'glow', emis: 0.85 },
};
const LAC = { ramp: ramp('#2a1a1e', { shift: 6, spread: 1.2 }), form: 'metal' } as Mat;
const CORD = { ramp: ramp('#c8902a', { shift: 8 }), form: 'cyl' } as Mat;
const TAS = { ramp: ramp('#b0201a', { shift: 8 }), form: 'cyl' } as Mat;
for (const m of [...Object.values(PAPER), LAC, CORD, TAS]) m.ink = [0, 1, 2].map((i) => Math.round(m.ramp[0][i] * 0.5 + INK[i] * 0.5)) as [number, number, number];

function lantern(key: string, paper: Mat, s: number, flick: number): Trimmed {
  const W = Math.ceil(60 * s), H = Math.ceil(90 * s);
  const P = new Painter(W, H);
  const cx = W / 2, top = 10 * s;
  const rw = 9.5 * s, rh = 13 * s; // half width / half height of the paper body
  const cy = top + 4 * s + rh;
  const C: P2 = { x: cx, y: cy };
  // body: a barrel, widest a little above the middle
  const B = P.layer('paper', paper, 1, { form: 'glow', lift: flick });
  const pts: P2[] = [];
  for (let i = 0; i <= 16; i++) { const t = i / 16; const y = -rh + t * 2 * rh; const w = rw * (0.78 + 0.22 * Math.sin(Math.PI * t) + 0.04 * Math.sin(Math.PI * t * 2)); pts.push({ x: cx + w, y: cy + y }); }
  for (let i = 16; i >= 0; i--) { const t = i / 16; const y = -rh + t * 2 * rh; const w = rw * (0.78 + 0.22 * Math.sin(Math.PI * t) + 0.04 * Math.sin(Math.PI * t * 2)); pts.push({ x: cx - w, y: cy + y }); }
  P.poly(B, pts);
  // glow falls off from the flame: core bright, rims darker
  const glowRing = (k: number) => pts.map((p) => add2(C, { x: (p.x - cx) * k, y: (p.y - cy) * k + 2 * s * (1 - k) }));
  P.toneIn(B, glowRing(1.01), 2);
  P.toneIn(B, glowRing(0.8), 3);
  P.toneIn(B, glowRing(0.55), 4);
  P.toneIn(B, glowRing(0.28), 5);
  // ribs: the bamboo frame shows through as darker bands
  const nr = s > 1.5 ? 7 : 5;
  for (let i = 1; i < nr; i++) {
    const y = cy - rh + (2 * rh * i) / nr;
    const t = i / nr;
    const w = rw * (0.78 + 0.22 * Math.sin(Math.PI * t) + 0.04 * Math.sin(Math.PI * t * 2));
    P.line(B, { x: cx - w + 1, y }, { x: cx + w - 1, y }, 1, true);
  }
  // vertical seams
  for (const k of [-0.5, 0.5]) P.lines(B, [{ x: cx + k * rw * 0.8, y: cy - rh + 1 }, { x: cx + k * rw * 1.02, y: cy }, { x: cx + k * rw * 0.8, y: cy + rh - 1 }], 1, true);
  // caps
  const T = P.layer('capT', LAC, 1.5, { form: 'metal', sep: true });
  P.poly(T, [{ x: cx - rw * 0.86, y: cy - rh + 1 }, { x: cx + rw * 0.86, y: cy - rh + 1 }, { x: cx + rw * 0.6, y: cy - rh - 2.5 * s }, { x: cx - rw * 0.6, y: cy - rh - 2.5 * s }]);
  const Bo = P.layer('capB', LAC, 1.5, { form: 'metal', sep: true });
  P.poly(Bo, [{ x: cx - rw * 0.86, y: cy + rh - 1 }, { x: cx + rw * 0.86, y: cy + rh - 1 }, { x: cx + rw * 0.55, y: cy + rh + 2.5 * s }, { x: cx - rw * 0.55, y: cy + rh + 2.5 * s }]);
  // hanging loop and tassel
  const L = P.layer('loop', CORD, 1.4, { form: 'cyl' });
  P.stroke(L, [{ x: cx - 2.5 * s, y: cy - rh - 2 * s }, { x: cx, y: cy - rh - 6 * s }, { x: cx + 2.5 * s, y: cy - rh - 2 * s }], 1.4 * Math.max(1, s * 0.8));
  const TS = P.layer('tassel', TAS, 1.3, { form: 'cyl' });
  P.stroke(TS, [{ x: cx, y: cy + rh + 2 * s }, { x: cx + 0.5, y: cy + rh + 7 * s }], 1.6 * Math.max(1, s * 0.8));
  P.stroke(TS, [{ x: cx, y: cy + rh + 7 * s }, { x: cx + 1, y: cy + rh + 13 * s }], (t) => (2.4 + t * 1.6) * Math.max(1, s * 0.8));
  return cut(key, P, Math.round(cx), Math.round(cy));
}

export function bakeLanterns(): Trimmed[] {
  const out: Trimmed[] = [];
  for (const [c, m] of Object.entries(PAPER)) for (let f = 0; f < 4; f++) out.push(lantern(`${c}${f}`, m, 1, [0, 0.6, 1, 0.4][f]));
  for (let f = 0; f < 4; f++) out.push(lantern(`great${f}`, PAPER.red, 2.6, [0, 0.5, 1, 0.3][f]));
  return out;
}
