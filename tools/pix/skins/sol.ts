/** Sol skins: Bluefire (epic), Solar Emperor (legendary). */
import { add } from '../core';
import { pauldrons, tassets, collar, sunRays, rp, orbAt, metal } from './shape';
import { M } from '../sol';
import { recolor as rc, tones, glow, motes, halo, flames, type HeroSkins } from './kit';
const S: HeroSkins = { hero: 'sol', M, skins: [
  { id: 'bluefire', ink: '#060a18', mats: {
    coat: rc(M.coat, { h: 226, s: 0.55, l: 1.15 }),
    coatIn: rc(M.coatIn, { h: 230, s: 0.45, l: 1 }),
    trim: tones(M.trim, ['#3a5a7a', '#6a9ac0', '#b0dcf4', '#e8f8ff', '#ffffff'], { emis: 0.35 }),
    fire: rc(M.fire, { h: 205, s: 1, l: 1.02 }),
    fireHot: tones(M.fireHot, ['#3ab0ff', '#8ae0ff', '#d8f8ff', '#ffffff', '#ffffff']),
    ember: rc(M.ember, { h: 200, s: 1 }),
    brass: tones(M.brass, ['#2a3a5a', '#4a6a94', '#8aaed4', '#c8e0f4', '#ffffff']),
  }, extra(cv, P, c) {
    const bf = glow(['#0a4aa0', '#2a9aff', '#a0e0ff', '#ffffff', '#ffffff'], 2, 1, '#04204a');
    const core = glow(['#a0e0ff', '#e0f6ff', '#ffffff', '#ffffff', '#ffffff']);
    const steel = metal(['#0a1028', '#18244a', '#2a3a72', '#4a62a8', '#8aa8e0']);
    pauldrons(cv, steel, { r: 0.095, flare: 1.35, layers: 2, rim: bf, spikes: 2, spikeLen: 0.08 });
    for (const k of ['shR', 'shL'] as const) flames(cv, add(rp(k), [0, 0.06, -0.02]), bf, core, c, { n: 5, r: 0.05, h: 0.3, w: 0.034, name: 'sf' + k });
    orbAt(cv, P.tip, bf, { r: 0.05, ring: core, c });
    collar(cv, bf, { n: 9, back: true, len: 0.16, w: 0.03, up: 0.9, out: 0.5 });
    // cobalt plate skirt rimmed in blue fire
    tassets(cv, steel, { n: 5, len: 0.2, w: 0.06, rim: bf });
 motes(cv, P, glow(['#0a4aa0', '#2a9aff', '#a0e0ff', '#ffffff', '#ffffff']), c, { n: 6, r: 0.32, rise: true, y0: -0.6, y1: 0.6, tone: 2 }); } },
  { id: 'solar', ink: '#2a1408', mats: {
    coat: tones(M.coat, ['#8a7a6a', '#c8b8a2', '#f2e8d8', '#fffaf0', '#ffffff']),
    coatIn: tones(M.coatIn, ['#6a3a10', '#b8781e', '#f6c444', '#ffe88a', '#fffbe0']),
    shirt: rc(M.shirt, { h: 40, s: 0.4, l: 1.6 }),
    trim: tones(M.trim, ['#a8661c', '#f6c444', '#ffe88a', '#fffbe0', '#ffffff'], { emis: 0.5 }),
    brass: tones(M.brass, ['#6a3a10', '#b8781e', '#f6c444', '#ffe88a', '#fffbe0']),
    fire: tones(M.fire, ['#d0801a', '#ffc040', '#ffe890', '#fff8d8', '#ffffff']),
    fireHot: tones(M.fireHot, ['#ffe890', '#fff8d8', '#ffffff', '#ffffff', '#ffffff']),
    ember: tones(M.ember, ['#d0801a', '#ffc040', '#ffe890', '#fff8d8', '#ffffff']),
  }, extra(cv, P, c) {
    const g2 = glow(['#b8781e', '#f6c444', '#ffe88a', '#fffbe0', '#ffffff'], 2, 1, '#6a3a10');
    const gold = metal(['#6a3a10', '#b8781e', '#f6c444', '#ffe88a', '#fffbe0']);
    const fire = glow(['#a01a08', '#ff4a1a', '#ff8a2a', '#ffc85a', '#fff0b0'], 2, 1, '#4a0a04');
    sunRays(cv, g2, c, { n: 14, r0: 0.18, r1: 0.4, w: 0.022, y: 0.04, spin: 0.1 });
    pauldrons(cv, gold, { r: 0.085, flare: 1.35, layers: 2, rim: fire, fin: 0.15, spikeM: gold });
    tassets(cv, gold, { n: 6, len: 0.2, rim: fire });
    orbAt(cv, P.tip, fire, { r: 0.065, ring: g2, c });

    const g = glow(['#d0801a', '#ffc040', '#ffe890', '#fff8d8', '#ffffff'], 2, 1, '#8a4a0a');
    halo(cv, P, g, { r: 0.19, y: 0.12, back: 0.12, tilt: 80, w: 0.02 });
    motes(cv, P, g, c, { n: 8, r: 0.38, cycles: 1, big: 1 });
  } },
] };
export default S;
