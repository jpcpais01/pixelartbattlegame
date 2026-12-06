/** Wren skins: Nightingale (epic), Phoenix Song (legendary). */
import { M } from '../wren';
import { recolor as rc, tones, glow, motes, wings, flames, type HeroSkins } from './kit';
import { pauldrons, helmWings, cloak, streamers, metal, cloth, soft } from './shape';
import { add } from '../core';
const S: HeroSkins = { hero: 'wren', M, skins: [
  { id: 'nightingale', ink: '#04040c', mats: {
    doublet: tones(M.doublet, ['#04061a', '#0a0e2e', '#141c4a', '#22306a', '#3a4a9a']), slash: tones(M.slash, ['#3a3a4a', '#6a6a7a', '#a8a8bc', '#e0e0f0', '#ffffff']),
    cape: tones(M.cape, ['#020208', '#06061a', '#0e0e2a', '#1a1a3e', '#2a2a5a']), capeIn: rc(M.capeIn, { h: 220, s: 0.5 }),
    hat: tones(M.hat, ['#020204', '#08080e', '#12121c', '#1e1e2c', '#2e2e44']), plume: tones(M.plume, ['#3a3a4a', '#6a6a7a', '#a8a8bc', '#e0e0f0', '#ffffff'], { emis: 0.2 }),
    gold: tones(M.gold, ['#3a3a4a', '#6a6a7a', '#a8a8bc', '#e0e0f0', '#ffffff']), note: rc(M.note, { h: 220, s: 1, l: 1.2 }),
  }, extra(cv, P, c) {
    const silver = soft(['#3a3a4a', '#6a6a7a', '#a8a8bc', '#e0e0f0', '#ffffff']);
    const moon = glow(['#3a5a9a', '#8ac4ff', '#dff2ff', '#ffffff', '#ffffff'], 2, 0.8, '#1a2a5a');
    cloak(cv, cloth(['#020208', '#06061a', '#0e0e2a', '#1a1a3e', '#2a2a5a']), cloth(['#1a2a5a', '#3a5a9a', '#8ac4ff', '#dff2ff', '#ffffff']), { len: 0.7, w1: 0.3, tattered: true });
    helmWings(cv, silver, moon, { size: 0.14, y: 0.12 });
    pauldrons(cv, metal(['#1a1a2a', '#3a3a5a', '#6a6a9a', '#a8a8e0', '#f0f0ff']), { r: 0.065, flare: 1.4, rim: moon, fin: 0.1, spikeM: silver });
    motes(cv, P, moon, c, { n: 6, r: 0.34, tone: 3 });
  } },
  { id: 'phoenix', ink: '#1a0604', mats: {
    doublet: tones(M.doublet, ['#4a0a04', '#8a1a08', '#d03a10', '#ff7a2a', '#ffc87a']), slash: tones(M.slash, ['#6a3a10', '#b8781e', '#f6c444', '#ffe88a', '#fffbe0']),
    cape: tones(M.cape, ['#6a1a04', '#b03a08', '#ff7a1a', '#ffc04a', '#fff0b0'], { emis: 0.3 }), capeIn: tones(M.capeIn, ['#6a3a10', '#b8781e', '#f6c444', '#ffe88a', '#fffbe0']),
    hat: tones(M.hat, ['#3a0604', '#6a0e08', '#a01a10', '#d03a20', '#ff7a4a']), plume: tones(M.plume, ['#a01a08', '#ff4a1a', '#ff8a2a', '#ffc85a', '#fff0b0'], { emis: 0.6 }),
    gold: tones(M.gold, ['#6a3a10', '#b8781e', '#f6c444', '#ffe88a', '#fffbe0']), string: rc(M.string, { h: 30, s: 1, l: 1.2 }), note: rc(M.note, { h: 30, s: 1, l: 1.2 }),
  }, extra(cv, P, c) {
    const fire = glow(['#a01a08', '#ff4a1a', '#ff8a2a', '#ffc85a', '#fff0b0'], 2, 1, '#4a0a04');
    const core = glow(['#ff8a2a', '#ffd27a', '#fff6d0', '#ffffff', '#ffffff']);
    wings(cv, P, fire, core, c, { span: 0.72, feathers: 7, y: 0.08, flap: 10 });
    flames(cv, add(P.head, [0, 0.16, -0.02]), fire, core, c, { n: 6, r: 0.07, h: 0.2, w: 0.03 });
    streamers(cv, fire, c, { n: 3, len: 0.5, w: 0.026, from: 'waist', spread: 0.6 });
    pauldrons(cv, metal(['#6a3a10', '#b8781e', '#f6c444', '#ffe88a', '#fffbe0']), { r: 0.07, flare: 1.4, rim: fire, fin: 0.12 });
    motes(cv, P, fire, c, { n: 8, r: 0.4, rise: true, y0: -0.7, y1: 0.6, big: 1, tone: 2 });
  } },
] };
export default S;
