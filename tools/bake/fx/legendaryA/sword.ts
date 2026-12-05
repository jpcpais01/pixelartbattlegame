/**
 * "The Verdict": a colossal cathedral greatsword of light for Heaven's Verdict.
 * Point-down. A broad silver-gold blade with a glowing rune fuller and
 * light-edged bevels, a crossguard of two spread seraph wings around a
 * sky-blue sun-gem, a halo ring behind the hilt and a crowned pommel.
 * Anchor = the blade tip.
 */
import { ramp, hex } from '../../color';
import { Builder, render, norm, type Material, type Rig } from '../../sdf';
import { pat, vnoise } from '../../kit';
import { trim, type Trimmed } from './pack';

const rig: Rig = { root: { parent: null, offset: [0, 0, 0] } };

const runeBands = (lx: number, ly: number) => {
  const v = ly * 7.5;
  const f = v - Math.floor(v);
  const n = vnoise(Math.floor(v) * 3.1, lx * 20, 0.5);
  return f < 0.16 ? -1.6 : n > 0.62 ? 0.8 : 0;
};

const materials: Record<string, Material> = {
  blade: { ramp: [hex('#3a3f66'), hex('#6f7aa8'), hex('#aab8dc'), hex('#dfe6f6'), hex('#fffaf0')], metal: 1, pattern: pat.mottle(5, 0.18) },
  bevel: { ramp: [hex('#2c3058'), hex('#565f92'), hex('#8e9cc8'), hex('#c6d2ee'), hex('#f4f6ff')], metal: 1 },
  edge: { ramp: [hex('#c88a2a'), hex('#f2c75a'), hex('#ffe9a0'), hex('#fff6d6'), hex('#ffffff')], emissive: 0.85, flat: 3 },
  rune: { ramp: [hex('#b8741c'), hex('#f0b43c'), hex('#ffe08a'), hex('#fff4c8'), hex('#ffffff')], emissive: 1, pattern: runeBands },
  gold: { ramp: ramp('#e4a83a', { shift: 18 }), metal: 1, pattern: pat.mottle(9, 0.2) },
  goldDark: { ramp: ramp('#a8701e', { shift: 16 }), metal: 0.7 },
  feather: { ramp: [hex('#7a6a8a'), hex('#b4a6b8'), hex('#e6dcd6'), hex('#fbf5ea'), hex('#ffffff')], sheen: 0.8, pattern: pat.grain(30, 0.6) },
  featherTip: { ramp: ramp('#f2c24e', { shift: 16 }), metal: 0.6 },
  gem: { ramp: [hex('#1a6aa8'), hex('#3aa8e8'), hex('#86e2ff'), hex('#d0f6ff'), hex('#ffffff')], emissive: 0.9, pattern: pat.sparkle(30, 0.8, 1.5) },
  grip: { ramp: ramp('#2b3a86', { shift: 12 }), sheen: 0.8, pattern: pat.bands(14, 0.9, 1) },
  halo: { ramp: [hex('#d08a1c'), hex('#ffc24a'), hex('#ffe38a'), hex('#fff3c4'), hex('#ffffff')], emissive: 1, flat: 2 },
};
const matNames = Object.keys(materials);
const mats = matNames.map((m) => materials[m]);

function build(b: Builder) {
  const R = 'root';
  // ---- blade (tip at y=0, guard at y=6)
  const Z = 0.17; // flatten
  b.cone(R, [0, 0.02, 0], [0, 1.7, 0], 0.035, 0.46, 'blade', { group: 'blade', scale: [1, 1, Z], k: 0.04 });
  b.cone(R, [0, 1.7, 0], [0, 5.95, 0], 0.46, 0.56, 'blade', { group: 'blade', scale: [1, 1, Z], k: 0.04 });
  // central bevel ridge (raised spine) so the blade reads as forged steel
  b.cone(R, [0, 0.2, 0.0], [0, 5.9, 0.0], 0.03, 0.12, 'bevel', { group: 'ridge', scale: [1, 1, 1.05] });
  // rune fuller (glowing channel) down the middle
  b.box(R, [0, 4.0, 0.085], [0.1, 1.75, 0.02], 0.02, 'rune', { group: 'fuller' });
  b.cone(R, [0, 2.25, 0.085], [0, 1.2, 0.085], 0.1, 0.02, 'rune', { group: 'fuller', scale: [1, 1, 0.25] });
  // light edges
  for (const s of [-1, 1]) {
    b.cone(R, [s * 0.03, 0.05, 0], [s * 0.45, 1.7, 0], 0.025, 0.04, 'edge', { group: 'edge' + s });
    b.cone(R, [s * 0.45, 1.7, 0], [s * 0.55, 5.9, 0], 0.04, 0.04, 'edge', { group: 'edge' + s });
  }
  // ---- crossguard: a bar with a sun-gem
  b.box(R, [0, 6.08, 0], [0.86, 0.17, 0.22], 0.08, 'gold', { group: 'guard', k: 0.06 });
  b.cone(R, [-0.86, 6.08, 0], [-1.05, 5.82, 0], 0.13, 0.05, 'gold', { group: 'guard', k: 0.06 });
  b.cone(R, [0.86, 6.08, 0], [1.05, 5.82, 0], 0.13, 0.05, 'gold', { group: 'guard', k: 0.06 });
  b.cone(R, [0, 6.0, 0.05], [0, 5.55, 0.05], 0.2, 0.04, 'goldDark', { group: 'guardDrop', scale: [1, 1, 0.8] });
  b.cyl(R, [0, 6.12, 0.2], 0.27, 0.06, 0.03, 'gold', { group: 'gemSet', rot: [90, 0, 0] });
  b.sphere(R, [0, 6.12, 0.24], 0.19, 'gem', { group: 'gem' });
  // ---- seraph wings: heraldic raised wings; a gilded arm arcs up and out,
  // primaries fan from pointing down-out at the root to up-out at the tip
  for (const s of [-1, 1]) {
    const NF = 12;
    const arm = (u: number): [number, number] => [s * (0.62 + 1.55 * u), 6.15 + 1.75 * u + 0.45 * Math.sin(Math.PI * u)];
    for (let i = 0; i < NF; i++) {
      const u = i / (NF - 1);
      const [bx, by] = arm(u);
      const ang = ((-70 + 108 * u) * Math.PI) / 180;
      const L = 0.62 + 0.95 * Math.pow(u, 0.8);
      const dx = Math.cos(ang) * s, dy = Math.sin(ang);
      const rz = (Math.atan2(dy, dx) * 180) / Math.PI;
      const z = -0.05 - (NF - i) * 0.018;
      b.ellip(R, [bx + dx * L * 0.5, by + dy * L * 0.5, z], [L * 0.52, 0.15, 0.04], 'feather', { group: `pf${s}${i}`, rot: [0, 0, rz] });
      // secondary row (shorter, over the primaries)
      if (i % 2 === 0 && i < NF - 1) {
        const L2 = L * 0.55;
        b.ellip(R, [bx + dx * L2 * 0.5, by + dy * L2 * 0.5, 0.03], [L2 * 0.52, 0.14, 0.04], 'feather', { group: `sf${s}${i}`, rot: [0, 0, rz] });
      }
    }
    // gilded arm (leading edge) + covert scales
    for (let i = 0; i < 6; i++) {
      const u0 = i / 6, u1 = (i + 1) / 6;
      const [x0, y0] = arm(u0), [x1, y1] = arm(u1);
      b.cone(R, [x0, y0, 0.08], [x1, y1, 0.08], 0.15 - u0 * 0.07, 0.15 - u1 * 0.07, 'gold', { group: `arm${s}`, k: 0.05 });
    }
    const [tx, ty] = arm(1);
    b.cone(R, [tx, ty, 0.08], [tx + s * 0.25, ty + 0.3, 0.08], 0.08, 0.01, 'featherTip', { group: `arm${s}`, k: 0.04 });
  }
  // ---- grip + pommel
  b.cyl(R, [0, 6.85, 0], 0.15, 0.58, 0.04, 'grip', { group: 'grip' });
  b.torus(R, [0, 6.3, 0], 0.16, 0.05, 'gold', { group: 'ferrule' });
  b.torus(R, [0, 7.42, 0], 0.15, 0.05, 'gold', { group: 'ferrule2' });
  b.sphere(R, [0, 7.68, 0], 0.27, 'gold', { group: 'pommel' });
  b.sphere(R, [0, 7.68, 0.2], 0.12, 'gem', { group: 'pgem' });
  for (let i = -1; i <= 1; i++) b.cone(R, [i * 0.14, 7.85, 0], [i * 0.26, 8.18 - Math.abs(i) * 0.08, 0], 0.07, 0.01, 'gold', { group: 'crown' + i });
  // ---- halo behind the hilt
  b.torus(R, [0, 7.1, -0.35], 0.98, 0.055, 'halo', { group: 'halo', rot: [90, 0, 0] });
}

export function bakeSword(): Trimmed[] {
  const W = 180, H = 230, ax = 90, ay = 222;
  const b = new Builder(rig, {}, 0, matNames, 1);
  build(b);
  const fr = render(b, mats, { pitch: 12, ppu: 24, w: W, h: H, ax, ay }, { dir: norm([-0.45, 0.75, 0.6]), ambient: 0.32, shadows: true });
  return [trim('sword', fr, ax, ay)];
}
