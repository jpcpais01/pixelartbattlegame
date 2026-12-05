/**
 * Leviathan's Wake: an abyssal sea serpent erupting from the water — a
 * crown of bone horns, gill-fans of violet membrane, a pale plated belly and
 * cyan lantern spots running down its neck. Everything below the waterline
 * (y < 0) is carved away so the sheet can sit on the in-game sea surface.
 *   erupt 14f one-shot: burst up -> rear -> roar -> arc forward and dive
 * Usage: npx tsx tools/bake/fx/legendaryB/leviathan.ts [--preview]
 */
import { Builder, render, type Material } from '../../sdf';
import { hex } from '../../color';
import { pat } from '../../kit';
import type { V3 } from '../../mat';
import { pack, preview, type Item, type Img } from './pack';

const mats: Record<string, Material> = {
  scale: { ramp: [hex('#081428'), hex('#0e2c44'), hex('#16525e'), hex('#22807e'), hex('#58b8a4')], sheen: 0.9, metal: 0.35, pattern: pat.scales(9, 0.9) },
  belly: { ramp: [hex('#1e3040'), hex('#4a6468'), hex('#8aa49a'), hex('#c8d4b8'), hex('#f0f0d8')], sheen: 0.85, pattern: pat.bands(7, 0.9, 1) },
  fin: { ramp: [hex('#140c3a'), hex('#28207a'), hex('#3a4ab0'), hex('#4a8ad0'), hex('#8ad8f0')], sheen: 0.7, pattern: pat.bands(10, 0.6, 0) },
  bone: { ramp: [hex('#3a3040'), hex('#7a6a6a'), hex('#b8a890'), hex('#e0d4b8'), hex('#fffaea')], sheen: 0.9 },
  glow: { ramp: [hex('#3ae0ff'), hex('#6af0ff'), hex('#a0f8ff'), hex('#e0ffff'), hex('#ffffff')], emissive: 1, flat: 2 },
  eye: { ramp: [hex('#d8ff5a'), hex('#d8ff5a'), hex('#efff9a'), hex('#ffffff'), hex('#ffffff')], emissive: 1, flat: 2 },
  mouth: { ramp: [hex('#16040e'), hex('#3a0a1a'), hex('#6a1426'), hex('#9a2a34'), hex('#c84a44')], sheen: 0.6 },
  tooth: { ramp: [hex('#8a8a90'), hex('#c8c8c8'), hex('#eeeee4'), hex('#ffffff'), hex('#ffffff')], sheen: 0.8 },
};
const matNames = Object.keys(mats);
const matArr = matNames.map((m) => mats[m]);
// the model is shifted down so its head stays inside the raymarcher's near range (FAR = 6)
const rig = { root: { parent: null, offset: [0, -3.5, 0] as V3 } };

type V = V3;
const add = (a: V, b: V): V => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sc = (a: V, s: number): V => [a[0] * s, a[1] * s, a[2] * s];
const nrm = (a: V): V => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const rotAx = (v: V, ax: V, ang: number): V => {
  const c = Math.cos(ang), s = Math.sin(ang), d = v[0] * ax[0] + v[1] * ax[1] + v[2] * ax[2];
  const cr = cross(ax, v);
  return [v[0] * c + cr[0] * s + ax[0] * d * (1 - c), v[1] * c + cr[1] * s + ax[1] * d * (1 - c), v[2] * c + cr[2] * s + ax[2] * d * (1 - c)];
};
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const sm = (t: number) => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };

interface P { drop: number; bend: number; pitch: number; yaw: number; jaw: number; sway: number }

function pose(t: number): P {
  // keyframes
  const K: [number, P][] = [
    [0, { drop: 5.4, bend: 0.1, pitch: -0.9, yaw: 0.1, jaw: 0.25, sway: 0 }],
    [0.22, { drop: 0.6, bend: 0.25, pitch: -0.5, yaw: 0.2, jaw: 0.35, sway: 0.1 }],
    [0.36, { drop: 0, bend: 0.05, pitch: -0.15, yaw: 0.55, jaw: 0.2, sway: 0.2 }],
    [0.5, { drop: 0, bend: 0.45, pitch: 0.35, yaw: 1.15, jaw: 1, sway: 0.1 }],
    [0.68, { drop: 0, bend: 0.5, pitch: 0.4, yaw: 1.1, jaw: 1, sway: -0.05 }],
    [0.82, { drop: 0.8, bend: 1.7, pitch: 0.7, yaw: 0.5, jaw: 0.4, sway: 0 }],
    [1, { drop: 4.6, bend: 2.6, pitch: 0.6, yaw: 0.4, jaw: 0.2, sway: 0 }],
  ];
  for (let i = 0; i < K.length - 1; i++) {
    const [ta, a] = K[i], [tb, b] = K[i + 1];
    if (t <= tb) {
      const u = sm((t - ta) / (tb - ta));
      const o = {} as P;
      for (const k of Object.keys(a) as (keyof P)[]) o[k] = lerp(a[k], b[k], u);
      return o;
    }
  }
  return K[K.length - 1][1];
}

function build(b: Builder, t: number, f: number) {
  const p = pose(t);
  const G = { group: 'body' };
  const cut = () => b.box('root', [0, -3, 0], [6, 3, 6], 0, 'scale', { group: 'body', sub: true });
  // ---- neck centreline
  const L = 5.4, N = 16;
  const pts: V[] = [];
  const tans: V[] = [];
  let q: V = [0, -p.drop, 0];
  for (let i = 0; i <= N; i++) {
    const s = i / N;
    const th = 0.12 + p.bend * Math.pow(s, 1.6);
    const sw = 0;
    const dir = nrm([Math.sin(s * 5.5 + 0.4) * (p.sway + 0.25) * 0.9, Math.cos(th), Math.sin(th)]);
    pts.push(add(q, [sw * 0.1, 0, 0]));
    tans.push(dir);
    q = add(q, sc(dir, L / N));
  }
  const rad = (s: number) => lerp(0.66, 0.38, Math.pow(s, 0.8));
  for (let i = 0; i < N; i++) {
    const s = i / N;
    const a = pts[i], c = pts[i + 1];
    b.cone('root', a, c, rad(s), rad(s + 1 / N), 'scale', { ...G, k: 0.08 });
    // pale belly plates on the camera side
    const off: V = [0, -0.05, rad(s) * 0.42];
    b.cone('root', add(a, off), add(c, off), rad(s) * 0.68, rad(s + 1 / N) * 0.68, 'belly', { ...G, k: 0.02 });
    // lantern spots down both flanks
    if (i % 2 === 0 && i < N - 1) for (const sx of [-1, 1]) b.sphere('root', add(a, [sx * rad(s) * 0.93, 0, rad(s) * 0.1]), 0.075, 'glow', { group: 'lamp' });
    // dorsal spines + membrane
    if (i % 2 === 1) {
      const back = nrm(add([0, 0.35, -1], sc(tans[i], -0.3)));
      const tip = add(a, sc(back, rad(s) + 0.45 - s * 0.15));
      b.cone('root', add(a, sc(back, rad(s) * 0.6)), tip, 0.07, 0.01, 'bone', { group: 'spine', k: 0.0 });
      b.cone('root', add(a, sc(back, rad(s) * 0.7)), add(c, sc(back, rad(s) * 0.7 + 0.2)), 0.16, 0.05, 'fin', { group: 'frill', k: 0.05, scale: [0.35, 1, 1] });
    }
  }
  // ---- head frame (HS scales the whole head)
  const H = pts[N];
  let fw = tans[N];
  const side0 = nrm(cross([0, 1, 0], fw[1] > 0.95 ? [0, 0, 1] : fw));
  fw = nrm(rotAx(fw, side0, p.pitch));
  fw = nrm(rotAx(fw, [0, 1, 0], p.yaw));
  let side = nrm(cross([0, 1, 0], fw));
  if (!isFinite(side[0])) side = [1, 0, 0];
  const up = nrm(cross(fw, side));
  const HS = 1.55;
  const at = (a: number, u: number, s2: number): V => add(add(add(H, sc(fw, a * HS)), sc(up, u * HS)), sc(side, s2 * HS));
  const cone = (a: V, c: V, ra: number, rb: number, m: string, o: { group: string; k?: number; scale?: V3 }) => b.cone('root', a, c, ra * HS, rb * HS, m, o);
  const sph = (a: V, r: number, m: string, o: { group: string; k?: number }) => b.sphere('root', a, r * HS, m, o);
  // skull, snout, brow ridges
  sph(at(0, 0.05, 0), 0.4, 'scale', { ...G, k: 0.1 });
  cone(at(0.1, 0.14, 0), at(1.1, 0.04, 0), 0.32, 0.15, 'scale', { ...G, k: 0.1 });
  for (const sx of [-1, 1]) {
    cone(at(0.0, 0.3, sx * 0.2), at(0.62, 0.22, sx * 0.16), 0.11, 0.06, 'bone', { group: 'brow', k: 0.04 });
    cone(at(0.75, 0.16, sx * 0.1), at(1.05, 0.12, sx * 0.08), 0.05, 0.03, 'bone', { group: 'brow', k: 0.02 });
  }
  // lower jaw hinged under the skull, swinging down
  const ja = p.jaw * 0.8;
  const jf = nrm(rotAx(fw, side, ja));
  const ju = nrm(cross(jf, side));
  const jb = at(-0.05, -0.16, 0);
  const jt = add(jb, sc(jf, 1.0 * HS));
  cone(jb, jt, 0.25, 0.11, 'belly', { group: 'jaw', k: 0.05 });
  // mouth interior + tongue
  if (p.jaw > 0.15) {
    cone(at(0.05, -0.06, 0), add(jb, sc(nrm(add(fw, jf)), 0.62 * HS)), 0.24, 0.1, 'mouth', { group: 'mouth', k: 0.06 });
  }
  // teeth: upper row hanging, lower row standing
  for (let i = 0; i < 6; i++) {
    const a = 0.3 + i * 0.14;
    for (const sx of [-1, 1]) {
      const base = at(a, -0.1, sx * (0.19 - i * 0.018));
      cone(base, add(base, sc(up, (-0.12 - (i === 1 ? 0.1 : 0)) * HS)), 0.035, 0.004, 'tooth', { group: 'tooth' });
      const lb = add(jb, add(sc(jf, (a - 0.05) * HS), sc(side, sx * (0.16 - i * 0.018) * HS)));
      cone(add(lb, sc(ju, 0.08 * HS)), add(lb, sc(ju, (0.17 + (i === 1 ? 0.08 : 0)) * HS)), 0.03, 0.004, 'tooth', { group: 'tooth' });
    }
  }
  // eyes
  for (const sx of [-1, 1]) sph(at(0.36, 0.24, sx * 0.25), 0.08, 'eye', { group: 'eye' });
  // crown of bone horns sweeping back
  const horns: [number, number, number][] = [[0.22, 1.25, 0.55], [0.36, 0.95, 0.35], [0.1, 0.8, 0.85]];
  for (const sx of [-1, 1]) horns.forEach(([sd, len, rise], i) => {
    const h0 = at(-0.05 - i * 0.12, 0.3, sx * sd);
    const h1 = add(h0, sc(add(add(sc(fw, -len * 0.55), sc(up, rise * 0.7)), sc(side, sx * 0.25)), HS));
    const h2 = add(h1, sc(add(sc(fw, -len * 0.45), sc(up, rise * 0.1 - 0.1)), HS));
    cone(h0, h1, 0.1 - i * 0.015, 0.06, 'bone', { group: 'horn', k: 0.03 });
    cone(h1, h2, 0.06, 0.01, 'bone', { group: 'horn', k: 0.03 });
  });
  // gill fans: violet membranes on bone rays
  for (const sx of [-1, 1]) {
    const base = at(-0.25, -0.05, sx * 0.3);
    for (let r = 0; r < 4; r++) {
      const ang = -0.5 + r * 0.42;
      const dir = nrm(add(add(sc(side, sx * Math.cos(ang)), sc(up, Math.sin(ang))), sc(fw, -0.45)));
      const tip = add(base, sc(dir, (0.95 - Math.abs(r - 1.5) * 0.12) * HS));
      cone(base, tip, 0.05, 0.012, 'bone', { group: 'ray', k: 0.0 });
      cone(base, add(base, sc(dir, 0.85 * HS)), 0.18, 0.13, 'fin', { group: 'gill', k: 0.08, scale: [1, 1, 0.3] });
    }
  }
  cut();
  for (const g of ['lamp', 'spine', 'frill', 'brow', 'jaw', 'mouth', 'tooth', 'eye', 'horn', 'ray', 'gill']) b.box('root', [0, -3, 0], [6, 3, 6], 0, 'scale', { group: g, sub: true });
}

const items: Item[] = [];
const prev: Img[] = [];
const F = 14;
for (let f = 0; f < F; f++) {
  const t = f / (F - 1);
  const b = new Builder(rig, {}, 0, matNames, 1.4);
  build(b, t, f);
  const W = 300, H = 330, ax = 130, ay = 300;
  const fr = render(b, matArr, { pitch: 35, ppu: 30, w: W, h: H, ax, ay: ay - 120 });
  items.push({ anim: 'erupt', frame: f, img: fr, ax, ay });
  prev.push(fr);
}
pack('leviathan', items);
if (process.argv.includes('--preview')) preview('/tmp/legB/leviathan-prev.png', prev.filter((_, i) => [2, 4, 6, 8, 11, 12].includes(i)), 1, 6, [40, 70, 90]);
