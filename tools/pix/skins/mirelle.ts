/** Mirelle skins: Abyssal Siren (epic), Coral Empress (legendary). */
import { M } from '../mirelle';
import { recolor as rc, tones, glow, motes, orbit, crown, type HeroSkins } from './kit';
const S: HeroSkins = { hero: 'mirelle', M, skins: [
  { id: 'abyssal', ink: '#080616', mats: {
    hair: rc(M.hair, { h: 272, s: 0.6, l: 0.85 }),
    dress: rc(M.dress, { h: 232, s: 0.45, l: 0.55 }),
    teal: rc(M.teal, { h: 250, s: 0.45, l: 0.8 }),
    bodice: rc(M.bodice, { h: 270, s: 0.55, l: 0.9 }),
    coral: rc(M.coral, { h: 182, s: 1, l: 1, emis: 0.5 }),
    pearl: tones(M.pearl, ['#0a0a14', '#1a1a2a', '#2e2e46', '#4a4a6e', '#9a9ad0']),
    shell: rc(M.shell, { h: 260, s: 0.3, l: 0.7 }),
    water: rc(M.water, { h: 282, s: 1, l: 1, emis: 0.65 }),
    waterCore: rc(M.waterCore, { h: 185, s: 1 }),
    string: rc(M.string, { h: 185, s: 1 }),
    skin: rc(M.skin, { h: 222, s: 0.25, l: 0.97 }),
    boot: rc(M.boot, { h: 250, s: 0.3, l: 0.7 }),
  }, extra(cv, P, c) { motes(cv, P, glow(['#0a5a6a', '#2ae0f0', '#a8f8ff', '#ffffff', '#ffffff']), c, { n: 6, r: 0.33, rise: true, y0: -0.6, y1: 0.55, tone: 2 }); } },
  { id: 'coral', ink: '#2a1022', mats: {
    hair: rc(M.hair, { h: 346, s: 0.7, l: 1.08 }),
    dress: tones(M.dress, ['#8a6a5a', '#c8aa8a', '#f2e2c8', '#fff8ec', '#ffffff']),
    teal: rc(M.teal, { h: 356, s: 0.65, l: 1.25 }),
    bodice: tones(M.bodice, ['#6a3a10', '#b8781e', '#f6c444', '#ffe88a', '#fffbe0']),
    coral: tones(M.coral, ['#6a3a10', '#b8781e', '#f6c444', '#ffe88a', '#fffbe0']),
    pearl: tones(M.pearl, ['#9a8aa0', '#d4cadc', '#f8f2ff', '#ffffff', '#ffffff'], { emis: 0.3 }),
    water: rc(M.water, { h: 335, s: 0.95, l: 1.05, emis: 0.6 }),
    waterCore: rc(M.waterCore, { h: 340, s: 1 }),
    string: rc(M.string, { h: 45, s: 1 }),
    boot: rc(M.boot, { h: 350, s: 0.4, l: 1.1 }),
  }, extra(cv, P, c) {
    crown(cv, P, glow(['#6a3a10', '#b8781e', '#f6c444', '#ffe88a', '#fffbe0'], 3, 0.5, '#5a2a08'), glow(['#a01a4a', '#ff4a8a', '#ffa0c8', '#ffffff', '#ffffff']), { r: 0.13, y: 0.14, spikes: 5 });
    orbit(cv, P, tones(M.pearl, ['#9a8aa0', '#d4cadc', '#f8f2ff', '#ffffff', '#ffffff'], { emis: 0.6 }), c, { n: 3, r: 0.3, y: 0.0, size: 0.03 });
    motes(cv, P, glow(['#a01a4a', '#ff6aa0', '#ffc0d8', '#ffffff', '#ffffff']), c, { n: 5, r: 0.36, rise: true, y0: -0.6, y1: 0.6 });
  } },
] };
export default S;
