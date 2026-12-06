/** Valka skins: Emberforged (epic), Aurora Queen (legendary). */
import { add } from '../core';
import { pauldrons, collar, backFan, cloak, tassets, crest, rp, metal, cloth, soft } from './shape';
import { M } from '../valka';
import { recolor as rc, tones, glow, motes, orbit, crown, flames, type HeroSkins } from './kit';
const S: HeroSkins = { hero: 'valka', M, skins: [
  { id: 'ember', ink: '#120808', mats: {
    fur: tones(M.fur, ['#1a1214', '#2e2224', '#4a3a38', '#6a5650', '#8e786c']),
    scale: tones(M.scale, ['#160608', '#2e0c0e', '#4e1612', '#7a2618', '#b4441e']),
    cloth: rc(M.cloth, { h: 20, s: 0.35, l: 0.9 }),
    bronze: rc(M.bronze, { h: 30, s: 0.9, l: 1.05 }),
    helm: tones(M.helm, ['#0e0a0c', '#1e1618', '#322628', '#4e3c3a', '#7a5e56']),
    hair: rc(M.hair, { h: 18, s: 0.9, l: 0.95, emis: 0.15 }),
    horn: tones(M.horn, ['#140a08', '#2a1a14', '#46302a', '#6a4a3e', '#946a58']),
    ice: rc(M.ice, { h: 18, s: 1, l: 0.95, emis: 0.55 }),
    iceGlow: rc(M.iceGlow, { h: 30, s: 1, l: 0.95 }),
  }, extra(cv, P, c) {
    const iron = metal(['#1a0c08', '#3a1a10', '#6a3018', '#a0542a', '#e09a5a']);
    const fire = glow(['#a01a08', '#ff4a1a', '#ff8a2a', '#ffc85a', '#fff0b0'], 2, 1, '#4a0a04');
    const core = glow(['#ff8a2a', '#ffd27a', '#fff6d0', '#ffffff', '#ffffff']);
    pauldrons(cv, iron, { r: 0.09, flare: 1.3, layers: 2, rim: fire, spikes: 2, spikeLen: 0.08, spikeM: iron });
    for (const k of ['shR', 'shL'] as const) flames(cv, add(rp(k), [0, 0.07, -0.03]), fire, core, c, { n: 5, r: 0.05, h: 0.28, w: 0.034, name: 'pf' + k });
    collar(cv, soft(['#140806', '#2a120a', '#4a2414', '#6a3a20', '#8a5030']), { n: 9, back: true, len: 0.1, w: 0.03 });
    // forge-plate skirt and a flame crest: the silhouette reads heavier and hotter than the base
    tassets(cv, iron, { n: 5, len: 0.2, w: 0.06, rim: fire });
    crest(cv, fire, { h: 0.12, n: 6, w: 0.024, sweep: 0.7, y: 0.04 });
    cloak(cv, cloth(['#0e0606', '#221010', '#3a1a14', '#5a2a1c', '#7a3a24']), cloth(['#5a0a04', '#a01a08', '#e0400e', '#ff8a2a', '#ffc85a']), { len: 0.55, w1: 0.26, tattered: true });
 motes(cv, P, glow(['#7a1a08', '#e0400e', '#ff8a2a', '#ffd27a', '#ffffff']), c, { n: 6, r: 0.32, rise: true, y0: -0.7, y1: 0.5, tone: 2 }); } },
  { id: 'aurora', ink: '#120c26', mats: {
    fur: tones(M.fur, ['#7a5a8a', '#b496c4', '#e4d0ee', '#faf0ff', '#ffffff']),
    scale: rc(M.scale, { h: 158, s: 0.7, l: 1.05, emis: 0.15 }),
    cloth: rc(M.cloth, { h: 272, s: 0.5, l: 1.05 }),
    bronze: tones(M.bronze, ['#4a4a6a', '#7e80a8', '#b8bcdc', '#e6e8f8', '#ffffff']),
    helm: rc(M.helm, { h: 265, s: 0.35, l: 1.15 }),
    hair: rc(M.hair, { h: 318, s: 0.55, l: 1.08 }),
    horn: tones(M.horn, ['#3a5a6a', '#6aa0b0', '#a8e4e8', '#e0fff8', '#ffffff']),
    ice: rc(M.ice, { h: 150, s: 0.95, l: 1, emis: 0.6 }),
    iceGlow: rc(M.iceGlow, { h: 300, s: 1, l: 1 }),
  }, extra(cv, P, c) {
    const ice = glow(['#1a6a8a', '#3ad0e0', '#a8f4ff', '#e8fdff', '#ffffff'], 2, 0.6, '#0a3a4a');
    const aur = glow(['#1a8a6a', '#3af0b0', '#b0ffe4', '#ffffff', '#ffffff'], 2, 0.8, '#0a4a4a');
    const pink = glow(['#8a1a8a', '#ff5ad8', '#ffb0f0', '#ffffff', '#ffffff'], 2, 0.8, '#4a0a4a');
    cloak(cv, cloth(['#0a2a3a', '#105a6a', '#1a9a9a', '#5ad8c8', '#b0fff0'], { emis: 0.2 }), cloth(['#2a0a3a', '#5a1a6a', '#9a3aa0', '#d07ad8', '#ffc0f8']), { len: 0.7, w1: 0.3, tattered: true });
    backFan(cv, ice, c, { n: 7, len: 0.34, spread: 150, w: 0.03, edge: pink, dist: 0.2 });
    crown(cv, P, ice, pink, { r: 0.12, y: 0.17, spikes: 7, h: 0.12 });
    pauldrons(cv, metal(['#3a5a7a', '#6a9ab8', '#a8d4ec', '#e0f6ff', '#ffffff']), { r: 0.085, flare: 1.2, rim: aur, spikes: 3, spikeLen: 0.11, spikeM: ice });

    orbit(cv, P, glow(['#1a8a6a', '#3af0b0', '#b0ffe4', '#ffffff', '#ffffff'], 2, 0.9, '#0a4a4a'), c, { n: 4, r: 0.22, y: 0.36, size: 0.03, shard: true, around: 'chest' });
    motes(cv, P, glow(['#8a1a8a', '#ff5ad8', '#ffb0f0', '#ffffff', '#ffffff']), c, { n: 6, r: 0.36, big: 1 });
  } },
] };
export default S;
