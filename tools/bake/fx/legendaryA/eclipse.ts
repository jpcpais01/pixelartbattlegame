/**
 * Eclipse of the Black Sun assets:
 *  - corona0..7: an animated, banded pixel-art corona (bone-white rim, lilac
 *    and violet streamers, a blood-red outer haze) around a hole of radius
 *    CORONA_R. Drawn additively; the black disc itself is a shape.
 *  - rock0..3 / slab0..2: SDF-baked torn-up ground chunks (basalt with
 *    violet glowing fissures; slabs keep a crust of turf) for the gravity pull.
 */
import { hex, type RGB } from '../../color';
import { Builder, render, norm, type Material, type Rig, type Frame } from '../../sdf';
import { vnoise, fbm, pat } from '../../kit';
import { trim, type Trimmed } from './pack';

export const CORONA_R = 40;

const BAY = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const bay = (x: number, y: number) => (BAY[(x & 3) + (y & 3) * 4] + 0.5) / 16;

function corona(frame: number, n: number): Frame {
  const S = 232, c = S / 2, R = CORONA_R;
  const color = new Uint8ClampedArray(S * S * 4);
  const nrm = new Uint8ClampedArray(S * S * 4);
  const ph = (frame / n) * Math.PI * 2;
  const cols: RGB[] = [hex('#5a0626'), hex('#8a1448'), hex('#7a38e0'), hex('#c8a4ff'), hex('#fff4ff')];
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const dx = x + 0.5 - c, dy = y + 0.5 - c;
    const r = Math.hypot(dx, dy);
    if (r < R - 0.5) continue;
    const th = Math.atan2(dy, dx);
    // streamers: angular noise, slowly evolving around a loop in time
    const a1 = fbm(Math.cos(th) * 2.2 + 10, Math.sin(th) * 2.2, Math.cos(ph) * 0.35 + Math.sin(ph) * 0.2, 3);
    const a2 = vnoise(Math.cos(th) * 6 + 3, Math.sin(th) * 6 + 7, Math.sin(ph) * 0.6);
    const st = Math.max(0, a1 - 0.3) * 2.4 + Math.max(0, a2 - 0.55) * 1.6;
    const len = Math.min(22, 5 + 38 * st * st);
    let v = Math.exp(-(r - R) / Math.max(2.5, len));
    // turbulence on the edge
    v *= 0.85 + 0.3 * vnoise(r * 0.25 - ph * 1.6, th * 5, 1.3);
    // diamond rim
    if (r < R + 1.6) v = Math.max(v, 1);
    const q = v + (bay(x, y) - 0.5) * 0.12;
    let idx = -1;
    if (q > 0.86) idx = 4; else if (q > 0.62) idx = 3; else if (q > 0.38) idx = 2; else if (q > 0.2) idx = 1; else if (q > 0.1) idx = 0;
    if (idx < 0) continue;
    const i = (y * S + x) * 4;
    const k = cols[idx];
    color[i] = k[0]; color[i + 1] = k[1]; color[i + 2] = k[2]; color[i + 3] = 255;
    nrm[i] = 128; nrm[i + 1] = 128; nrm[i + 2] = 255; nrm[i + 3] = 255;
  }
  return { w: S, h: S, color, nrm };
}

// ------------------------------------------------------------------ debris
const rig: Rig = { root: { parent: null, offset: [0, 0, 0] } };
const fissure = (lx: number, ly: number, lz: number) => (Math.abs(vnoise(lx * 6, ly * 6, lz * 6) - 0.5) < 0.04 ? 3 : 0);
const materials: Record<string, Material> = {
  basalt: { ramp: [hex('#0c0a14'), hex('#1e1a2a'), hex('#363044'), hex('#544a5e'), hex('#7a6c7c')], sheen: 0.95, pattern: (x, y, z) => pat.mottle(9, 0.4)(x, y, z) + fissure(x, y, z) * 0 },
  dirt: { ramp: [hex('#1a0e0c'), hex('#36201a'), hex('#5a3824'), hex('#7e5434'), hex('#a47a4e')], sheen: 0.9, pattern: pat.mottle(10, 0.5) },
  turf: { ramp: [hex('#0e2414'), hex('#1e4a22'), hex('#3a7a30'), hex('#64a23c'), hex('#9cc85a')], sheen: 0.8, pattern: pat.mottle(14, 0.6) },
  fiss: { ramp: [hex('#4a1a8a'), hex('#7a3ae0'), hex('#b07aff'), hex('#e0c8ff'), hex('#ffffff')], emissive: 1, flat: 2 },
};
const matNames = Object.keys(materials);
const mats = matNames.map((m) => materials[m]);
const rnd = (i: number) => { const x = Math.sin(i * 91.7 + 13.1) * 43758.5453; return x - Math.floor(x); };

function rock(b: Builder, seed: number, size: number) {
  for (let i = 0; i < 4; i++) {
    const p: [number, number, number] = [(rnd(seed + i) - 0.5) * size * 0.8, (rnd(seed + i + 9) - 0.5) * size * 0.6, (rnd(seed + i + 17) - 0.5) * size * 0.8];
    b.ellip('root', p, [size * (0.4 + rnd(seed + i + 3) * 0.3), size * (0.32 + rnd(seed + i + 5) * 0.25), size * (0.4 + rnd(seed + i + 7) * 0.3)], 'basalt', { group: 'r', k: size * 0.25, rot: [rnd(seed + i + 1) * 60, rnd(seed + i + 2) * 180, rnd(seed + i + 4) * 60] });
  }
  b.box('root', [0, size * 0.05, 0], [size * 0.04, size * 0.5, size * 0.62], 0.01, 'fiss', { group: 'f', rot: [0, rnd(seed) * 180, 30] });
}

function slab(b: Builder, seed: number, size: number) {
  // a wedge of earth: dirt body tapering down, a turf crust on top
  b.cone('root', [0, -size * 0.36, 0], [0, -size * 0.85, 0], size * 0.6, size * 0.12, 'dirt', { group: 's', k: size * 0.2, scale: [1, 1, 0.8] });
  b.ellip('root', [(rnd(seed) - 0.5) * 0.1, -size * 0.4, 0.05], [size * 0.3, size * 0.25, size * 0.3], 'basalt', { group: 's', k: size * 0.15 });
  b.cyl('root', [0, -size * 0.08, 0], size * 0.66, size * 0.1, size * 0.05, 'turf', { group: 't', scale: [1, 1, 0.8] });
  b.box('root', [0, -size * 0.3, 0], [size * 0.03, size * 0.4, size * 0.5], 0.01, 'fiss', { group: 'f', rot: [0, 40 + rnd(seed) * 60, 0] });
}

export function bakeEclipse(): Trimmed[] {
  const out: Trimmed[] = [];
  const N = 8;
  for (let f = 0; f < N; f++) out.push(trim('corona' + f, corona(f, N), 116, 116));
  const L = { dir: norm([-0.4, 0.8, 0.5]), ambient: 0.3, shadows: true };
  for (let i = 0; i < 4; i++) {
    const b = new Builder(rig, {}, i * 47, matNames, 1);
    rock(b, i * 31 + 5, 0.32 + i * 0.07);
    out.push(trim('rock' + i, render(b, mats, { pitch: 35, ppu: 30, w: 40, h: 40, ax: 20, ay: 20 }, L), 20, 20));
  }
  for (let i = 0; i < 3; i++) {
    const b = new Builder(rig, {}, i * 63 + 10, matNames, 1);
    slab(b, i * 17 + 3, 0.5 + i * 0.12);
    out.push(trim('slab' + i, render(b, mats, { pitch: 35, ppu: 30, w: 64, h: 64, ax: 32, ay: 26 }, L), 32, 26));
  }
  return out;
}
