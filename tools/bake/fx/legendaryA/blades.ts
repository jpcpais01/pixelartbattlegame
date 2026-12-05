/**
 * Thousand Blade Tempest: a spectral "tempest edge" — a slender, slightly
 * curved blade of frozen light with a notched spine, a crescent guard and a
 * trailing ribbon-tassel — baked flat to the camera in 16 screen directions
 * (blade k points at screen angle -(90 + k * 22.5) deg, i.e. k=0 up, k=4 left).
 * Anchor = blade centre.
 */
import { hex } from '../../color';
import { Builder, render, norm, type Material, type Rig } from '../../sdf';
import { trim, type Trimmed } from './pack';

const rig: Rig = { root: { parent: null, offset: [0, 0, 0] } };
const materials: Record<string, Material> = {
  spirit: { ramp: [hex('#1c4a8a'), hex('#3a8ad8'), hex('#7cd4ff'), hex('#c8f4ff'), hex('#ffffff')], emissive: 0.75, metal: 1 },
  edge: { ramp: [hex('#8ae8ff'), hex('#c4f6ff'), hex('#eafcff'), hex('#ffffff'), hex('#ffffff')], emissive: 1, flat: 3 },
  guard: { ramp: [hex('#2a1450'), hex('#5a2aa0'), hex('#9a62e8'), hex('#d0a8ff'), hex('#f4e8ff')], emissive: 0.5, metal: 0.8 },
  ribbon: { ramp: [hex('#7a0a2a'), hex('#c41e3a'), hex('#ff4a5e'), hex('#ff9aa4'), hex('#ffe0e4')], emissive: 0.6, sheen: 0.6 },
};
const matNames = Object.keys(materials);
const mats = matNames.map((m) => materials[m]);

function build(b: Builder) {
  const R = 'root';
  // curved blade: three flattened cone segments bending slightly toward +x
  const P: [number, number, number][] = [[0, -0.18, 0], [0.025, 0.45, 0], [0.065, 0.98, 0], [0.12, 1.32, 0]];
  const RR = [0.085, 0.08, 0.06, 0.006];
  for (let i = 0; i < 3; i++) b.cone(R, P[i], P[i + 1], RR[i], RR[i + 1], 'spirit', { group: 'blade', scale: [1, 1, 0.25], k: 0.03 });
  // cutting edge (on -x side)
  for (let i = 0; i < 3; i++) b.cone(R, [P[i][0] - RR[i] * 0.85, P[i][1], 0.0], [P[i + 1][0] - RR[i + 1] * 0.85, P[i + 1][1], 0], 0.018, 0.012, 'edge', { group: 'edge', k: 0.01 });
  // notches on the spine
  for (let i = 0; i < 3; i++) b.sphere(R, [0.1 + i * 0.012, 0.2 + i * 0.22, 0], 0.035, 'spirit', { group: 'blade', sub: true });
  // crescent guard
  b.torus(R, [0, -0.22, 0], 0.13, 0.03, 'guard', { group: 'guard', rot: [90, 0, 0], scale: [1, 0.55, 1] });
  b.sphere(R, [0, -0.22, 0.02], 0.05, 'edge', { group: 'gem' });
  // hilt + ribbon
  b.cone(R, [0, -0.26, 0], [-0.02, -0.62, 0], 0.045, 0.035, 'guard', { group: 'hilt' });
  b.cone(R, [-0.02, -0.64, 0.02], [0.12, -0.86, 0.02], 0.035, 0.012, 'ribbon', { group: 'rib' });
  b.cone(R, [-0.02, -0.64, 0.02], [-0.06, -0.9, 0.02], 0.03, 0.01, 'ribbon', { group: 'rib2' });
}

export function bakeBlades(): Trimmed[] {
  const out: Trimmed[] = [];
  const S = 96;
  for (let k = 0; k < 16; k++) {
    const b = new Builder(rig, { _rootRot: [0, 0, k * 22.5] }, 0, matNames, 1);
    build(b);
    const fr = render(b, mats, { pitch: 0, ppu: 30, w: S, h: S, ax: S / 2, ay: S / 2 }, { dir: norm([-0.3, 0.6, 0.8]), ambient: 0.4, shadows: false }, { outlineColor: hex('#0a1a3a') });
    out.push(trim('b' + k, fr, S / 2, S / 2));
  }
  return out;
}
