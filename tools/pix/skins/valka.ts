/** Valka skins: Emberforged (epic), Aurora Queen (legendary). */
import { M } from '../valka';
import { recolor as rc, tones, glow, motes, orbit, type HeroSkins } from './kit';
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
  }, extra(cv, P, c) { motes(cv, P, glow(['#7a1a08', '#e0400e', '#ff8a2a', '#ffd27a', '#ffffff']), c, { n: 6, r: 0.32, rise: true, y0: -0.7, y1: 0.5, tone: 2 }); } },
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
    orbit(cv, P, glow(['#1a8a6a', '#3af0b0', '#b0ffe4', '#ffffff', '#ffffff'], 2, 0.9, '#0a4a4a'), c, { n: 4, r: 0.22, y: 0.36, size: 0.03, shard: true, around: 'chest' });
    motes(cv, P, glow(['#8a1a8a', '#ff5ad8', '#ffb0f0', '#ffffff', '#ffffff']), c, { n: 6, r: 0.36, big: 1 });
  } },
] };
export default S;
