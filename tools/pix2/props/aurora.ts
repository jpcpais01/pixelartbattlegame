/**
 * Crown of the Aurora: ice spires that burst out of the ground under every
 * enemy (three cluster shapes, each in a "rising" and a "cracked" state), and
 * the floating ice crown over the caster. Crystal facets are separate layers,
 * so each face takes its own light. Anchor = ground point under the spire.
 */
import { Painter, type Mat, type P2 } from '../paint';
import { tones } from '../color';
import { cut, type Trimmed } from './pack';

const M = {
  ice: { ramp: tones('#163a6a', '#2a6aa8', '#4aa0d8', '#86d0f0', '#c8f0ff', '#ffffff'), form: 'metal', emis: 0.35, ink: [14, 30, 64] } as Mat,
  ice2: { ramp: tones('#1a2e5a', '#28508a', '#3a7cb8', '#62aee0', '#a8e0fa', '#eafcff'), form: 'metal', emis: 0.3, ink: [12, 24, 56] } as Mat,
  core: { ramp: tones('#2a8ab8', '#4ac0e0', '#7ae6f6', '#b8fbff', '#e8ffff', '#ffffff'), form: 'glow', emis: 1 } as Mat,
  crack: { ramp: tones('#ffffff', '#ffffff', '#ffffff', '#ffffff', '#ffffff', '#ffffff'), form: 'glow', emis: 1 } as Mat,
  gold: { ramp: tones('#5a3a1a', '#9a6a2a', '#d0a040', '#f0d070', '#fff0b0', '#ffffff'), form: 'metal' } as Mat,
};

/** a shard: base centre, height, half width, lean (px), as two facets (lit left, shaded right) */
function shard(P: Painter, name: string, b: P2, h: number, w: number, lean: number, z: number, mat: Mat) {
  const tip: P2 = { x: b.x + lean, y: b.y - h };
  const L = P.layer(name + 'L', mat, z, { form: 'flat', base: 4 });
  P.poly(L, [{ x: b.x - w, y: b.y }, { x: b.x - w * 0.8, y: b.y - h * 0.55 }, tip, { x: b.x + w * 0.1, y: b.y + 1 }]);
  const R = P.layer(name + 'R', mat, z + 0.01, { form: 'flat', base: 2, sep: true });
  P.poly(R, [{ x: b.x + w * 0.1, y: b.y + 1 }, tip, { x: b.x + w * 0.85, y: b.y - h * 0.5 }, { x: b.x + w, y: b.y }]);
  // facet glints and a bright edge on the ridge
  P.line(L, { x: b.x - w * 0.5, y: b.y - h * 0.2 }, { x: tip.x - 1, y: tip.y + h * 0.2 }, 5, true);
  P.line(R, { x: b.x + w * 0.15, y: b.y - 2 }, { x: tip.x + 1, y: tip.y + 3 }, 3, true);
  return [L, R];
}

function spire(key: string, v: number, cracked: boolean): Trimmed {
  const W = 120, H = 150, ax = 60, ay = 128;
  const P = new Painter(W, H);
  const g: P2 = { x: ax, y: ay };
  const sets: [number, number, number, number, number][][] = [
    [[0, 0, 92, 15, 3], [-16, 4, 58, 11, -9], [17, 3, 64, 12, 8], [-28, 7, 30, 8, -10], [29, 6, 34, 8, 9]],
    [[-4, 0, 104, 17, -4], [15, 3, 76, 13, 7], [-22, 5, 46, 10, -9], [30, 7, 28, 8, 10]],
    [[3, 0, 80, 14, 5], [-14, 3, 70, 13, -6], [22, 6, 44, 10, 9], [-30, 8, 24, 7, -8]],
  ];
  const s = sets[v];
  // back shards first (smaller ones), the main shard in front
  const order = s.map((_, i) => i).sort((a, b) => s[a][2] - s[b][2]);
  const layers: ReturnType<typeof shard>[] = [];
  order.forEach((i, k) => {
    const [dx, dy, h, w, lean] = s[i];
    layers.push(shard(P, 's' + i, { x: g.x + dx, y: g.y + dy }, h, w, lean, 1 + (i === 0 ? 2 : k * 0.1) + dy * 0.01, i % 2 ? M.ice2 : M.ice));
  });
  // frozen core light inside the main shard
  const main = layers[layers.length - 1];
  const CO = P.layer('core', M.core, 4, { form: 'glow', clip: main[0], noInk: true, noCast: true, noLine: true });
  P.ellipse(CO, { x: g.x - 3, y: g.y - s[0][2] * 0.35 }, 4, s[0][2] * 0.18);
  if (cracked) {
    for (const [L] of layers) {
      const C = P.layer('crack' + L.name, M.crack, 5, { form: 'glow', clip: L, noInk: true, noCast: true, noLine: true });
      const cx = (L.x0 + L.x1) / 2, cy = (L.y0 + L.y1) / 2;
      P.lines(C, [{ x: cx - 6, y: cy - 10 }, { x: cx, y: cy - 2 }, { x: cx - 3, y: cy + 5 }, { x: cx + 4, y: cy + 12 }], 5);
      P.lines(C, [{ x: cx, y: cy - 2 }, { x: cx + 7, y: cy - 6 }], 5);
    }
  }
  // frost skirt at the base
  const FR = P.layer('frost', M.ice2, 0.5, { form: 'flat', base: 3 });
  P.ellipse(FR, { x: g.x, y: g.y + 3 }, 40, 8);
  P.toneIn(FR, Array.from({ length: 16 }, (_, i) => { const t = (i / 16) * Math.PI * 2; return { x: g.x - 6 + Math.cos(t) * 24, y: g.y + 2 + Math.sin(t) * 5 }; }), 4);
  return cut(key, P, ax, ay);
}

/** the floating crown: a gold circlet with ice tines, an aurora gem in front */
function crown(): Trimmed {
  const W = 110, H = 80, ax = 55, ay = 60;
  const P = new Painter(W, H);
  const B = P.layer('band', M.gold, 2, { form: 'metal' });
  P.stroke(B, Array.from({ length: 13 }, (_, i) => { const t = Math.PI * (i / 12); return { x: 55 - Math.cos(t) * 36, y: 52 + Math.sin(t) * 9 }; }), 7);
  const tines: [number, number, number][] = [[-30, 22, -6], [-16, 34, -3], [0, 46, 0], [16, 34, 3], [30, 22, 6]];
  tines.forEach(([dx, h, lean], i) => shard(P, 't' + i, { x: 55 + dx, y: 56 + Math.abs(dx) * -0.24 + 3 }, h, 6 + (i === 2 ? 2 : 0), lean, 1 + (i === 2 ? 0.5 : 0), M.ice));
  const G = P.layer('gem', M.core, 3, { form: 'glow' });
  P.ellipse(G, { x: 55, y: 59 }, 5, 6);
  P.dot(G, 54, 57, 5);
  return cut('crown', P, ax, ay);
}

export function bakeAurora(): Trimmed[] {
  const out: Trimmed[] = [];
  for (let v = 0; v < 3; v++) { out.push(spire('spire' + v, v, false)); out.push(spire('spire' + v + 'x', v, true)); }
  out.push(crown());
  return out;
}
