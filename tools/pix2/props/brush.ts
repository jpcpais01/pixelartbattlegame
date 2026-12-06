/**
 * The Heavenly Brushstroke: a calligraphy brush the size of a tower. A bamboo
 * handle with knotted nodes and a red silk cord, a brass ferrule, and a fat
 * belly of ink-soaked bristles drawn to a fine point. Painted upright and
 * tilted (it leans into each stroke). Anchor = the bristle tip.
 * Also the vermilion seal that stamps the strokes shut, seen on the ground.
 */
import { Painter, type Mat, type P2, add2, mul2 } from '../paint';
import { ramp, tones } from '../color';
import { cut, type Trimmed } from './pack';

const INK: [number, number, number] = [14, 12, 18];
const M = {
  bamboo: { ramp: ramp('#c8a868', { shift: 9 }), form: 'cyl' } as Mat,
  node: { ramp: ramp('#8a6a3a', { shift: 9 }), form: 'cyl' } as Mat,
  brass: { ramp: ramp('#c8963a', { shift: 10, cool: 20 }), form: 'metal' } as Mat,
  hair: { ramp: tones('#08080c', '#121218', '#1e1e28', '#2c2c3a', '#4a4a5e', '#7a7a92'), form: 'cyl' } as Mat,
  silk: { ramp: ramp('#c8281e', { shift: 8 }), form: 'cyl' } as Mat,
  seal: { ramp: tones('#5a0806', '#8a120c', '#c0241a', '#e43a26', '#f86a48', '#ff9a78'), form: 'flat', base: 3 } as Mat,
};
for (const m of Object.values(M)) m.ink = [0, 1, 2].map((i) => Math.round(m.ramp[0][i] * 0.5 + INK[i] * 0.5)) as [number, number, number];

function brush(key: string, tiltDeg: number): Trimmed {
  const W = 300, H = 340, ax = 150, ay = 320;
  const P = new Painter(W, H);
  const a = (tiltDeg * Math.PI) / 180;
  // axis from the tip up the handle
  const u: P2 = { x: Math.sin(a), y: -Math.cos(a) }, v: P2 = { x: -u.y, y: u.x };
  const O: P2 = { x: ax, y: ay };
  const at = (along: number, across = 0): P2 => add2(O, add2(mul2(u, along), mul2(v, across)));
  const frame = { o: O, u, v };
  // bristles: a teardrop from the point to the ferrule, the belly fattest a third up
  const HR = P.layer('hair', M.hair, 2, { form: 'cyl', frame, pattern: (lx, ly) => ((Math.floor(ly / 2) + Math.floor(lx / 11)) % 4 === 0 ? 1 : 0) });
  P.stroke(HR, [at(0), at(26), at(58), at(92)], (t) => 2 + 40 * Math.pow(Math.sin(Math.min(1, t * 1.2) * Math.PI * 0.6), 0.9));
  // wet sheen down the belly
  P.lines(HR, [at(10, -2), at(38, -9), at(72, -11)], 4, true);
  P.lines(HR, [at(18, -2), at(44, -6)], 5, true);
  P.lines(HR, [at(30, 6), at(60, 10)], 1, true);
  // ferrule
  const FE = P.layer('ferrule', M.brass, 2.5, { form: 'metal', sep: true });
  P.stroke(FE, [at(88), at(108)], 30, { smooth: false, cap: false });
  P.line(FE, at(96, -14), at(96, 14), 1, true);
  P.line(FE, at(100, -14), at(100, 14), 4, true);
  // bamboo handle with nodes
  const BA = P.layer('bamboo', M.bamboo, 1.5, { form: 'cyl', frame, pattern: (lx, ly) => (Math.abs(ly) < 2 && Math.floor(lx / 7) % 3 === 0 ? 1 : 0) });
  P.stroke(BA, [at(106), at(262)], 22, { smooth: false, cap: false });
  for (const s of [146, 190, 234]) {
    const N = P.layer('node' + s, M.node, 1.6, { form: 'cyl', sep: true });
    P.stroke(N, [at(s - 2), at(s + 2)], 25, { smooth: false, cap: false });
  }
  // end cap and silk cord loop with a tassel
  const CP = P.layer('cap', M.brass, 1.7, { form: 'metal', sep: true });
  P.stroke(CP, [at(260), at(270)], 24, { smooth: false, cap: false });
  const SK = P.layer('silk', M.silk, 1.4, { form: 'cyl' });
  P.stroke(SK, [at(268, -4), at(282, -9), at(288, 0), at(282, 9), at(268, 4)], 3);
  P.stroke(SK, [at(264, 10), at(246, 22), at(220, 26)], (t) => 3 + t * 3);
  return cut(key, P, ax, ay);
}

/** the seal impression on the ground: a vermilion square with carved glyph lines (seen at the game's tilt) */
function seal(): Trimmed {
  const W = 140, H = 110;
  const P = new Painter(W, H);
  const cx = 70, cy = 55, hw = 48, hh = 37;
  const S = P.layer('seal', M.seal, 1, { form: 'flat', noInk: true, base: 3 });
  // a slightly worn square
  P.poly(S, [{ x: cx - hw, y: cy - hh + 2 }, { x: cx - hw + 2, y: cy - hh }, { x: cx + hw - 1, y: cy - hh }, { x: cx + hw, y: cy - hh + 3 }, { x: cx + hw, y: cy + hh - 1 }, { x: cx + hw - 3, y: cy + hh }, { x: cx - hw + 1, y: cy + hh }, { x: cx - hw, y: cy + hh - 2 }]);
  // carved border
  const inset = (k: number): P2[] => [{ x: cx - hw + k, y: cy - hh + k * 0.77 }, { x: cx + hw - k, y: cy - hh + k * 0.77 }, { x: cx + hw - k, y: cy + hh - k * 0.77 }, { x: cx - hw + k, y: cy + hh - k * 0.77 }];
  const b = inset(6);
  P.lines(S, [...b, b[0]], 0, true);
  P.lines(S, [...inset(7), inset(7)[0]], 0, true);
  // an invented glyph in seal script: four strokes, clearly not a real character
  const G = (pts: [number, number][]) => { const q = pts.map(([x, y]) => ({ x: cx + x, y: cy + y * 0.77 })); for (const [ox, oy] of [[0, 0], [1, 0], [0, 1], [1, 1], [2, 0], [0, 2]]) P.lines(S, q.map((p) => ({ x: p.x + ox - 1, y: p.y + oy - 1 })), 0, true); };
  G([[-28, -24], [28, -24]]);
  G([[0, -24], [0, 30]]);
  G([[-26, -6], [-12, 6], [-26, 18], [-12, 30]]);
  G([[12, -6], [26, -6], [26, 30], [12, 30], [12, -6]]);
  G([[14, 12], [24, 12]]);
  // ink speckle wear
  for (let i = 0; i < 40; i++) { const x = cx - hw + 4 + ((i * 37) % (2 * hw - 8)), y = cy - hh + 4 + ((i * 53) % (2 * hh - 8)); P.dot(S, x, y, (i % 3) ? 4 : 2, true); }
  return cut('seal', P, cx, cy);
}

export function bakeBrush(): Trimmed[] {
  return [brush('upright', 0), brush('lean', -24), brush('leanR', 24), seal()];
}
