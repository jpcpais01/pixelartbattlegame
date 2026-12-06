/** Pip skins: Chrome Tinker (epic), Gilded Inventor (legendary). */
import { M } from '../pip';
import { recolor as rc, tones, glow, motes, orbit, type HeroSkins } from './kit';
const S: HeroSkins = { hero: 'pip', M, skins: [
  { id: 'chrome', ink: '#061014', mats: {
    brass: tones(M.brass, ['#2a3440', '#56667a', '#9aacc0', '#dce8f4', '#ffffff']),
    copper: rc(M.copper, { h: 176, s: 0.55, l: 1.05 }),
    vest: rc(M.vest, { h: 215, s: 0.35, l: 1.2 }),
    patch: rc(M.patch, { h: 200, s: 0.25, l: 1.1 }),
    lens: rc(M.lens, { h: 312, s: 1, emis: 0.7 }),
    spark: rc(M.spark, { h: 186, s: 1 }),
    glass: rc(M.glass, { h: 186, s: 1 }),
    hair: rc(M.hair, { h: 172, s: 0.75, l: 1.05 }),
  }, extra(cv, P, c) { motes(cv, P, glow(['#0a6a7a', '#2af0ff', '#a8fcff', '#ffffff', '#ffffff']), c, { n: 4, r: 0.24, cycles: 2 }); } },
  { id: 'gilded', ink: '#1a0a20', mats: {
    brass: tones(M.brass, ['#6a3a10', '#b8781e', '#f6c444', '#ffe88a', '#fffbe0'], { emis: 0.15 }),
    copper: tones(M.copper, ['#6a2a2a', '#b8604a', '#eca080', '#ffd8c4', '#fff4ec']),
    iron: tones(M.iron, ['#2a1a08', '#4a3010', '#6e4a1a', '#9a6a28', '#c89a48']),
    vest: rc(M.vest, { h: 276, s: 0.5, l: 1.25 }),
    patch: rc(M.patch, { h: 280, s: 0.45, l: 1.1 }),
    shirt: rc(M.shirt, { h: 40, s: 0.25, l: 1.15 }),
    pants: rc(M.pants, { h: 272, s: 0.45, l: 1.05 }),
    hair: tones(M.hair, ['#8a6a3a', '#c8a870', '#f4e0a8', '#fff8dc', '#ffffff']),
    lens: rc(M.lens, { h: 150, s: 1, emis: 0.8 }),
    spark: rc(M.spark, { h: 285, s: 1, l: 1.1 }),
    glass: rc(M.glass, { h: 285, s: 1, l: 1.1 }),
  }, extra(cv, P, c) {
    const g = glow(['#b8781e', '#f6c444', '#ffe88a', '#fffbe0', '#ffffff'], 2, 0.9, '#6a3a10');
    orbit(cv, P, g, c, { n: 3, r: 0.22, y: 0.32, size: 0.028, around: 'chest' });
    motes(cv, P, glow(['#6a1aa0', '#c06aff', '#e8c8ff', '#ffffff', '#ffffff']), c, { n: 5, r: 0.28, big: 1 });
  } },
] };
export default S;
