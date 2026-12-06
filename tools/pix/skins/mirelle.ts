/** Mirelle skins: Abyssal Siren (epic), Coral Empress (legendary). */
import { pauldrons, helmWings, antlers, collar, backFan, tail, cloak, metal, cloth, soft } from './shape';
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
  }, extra(cv, P, c) {
    const fin = glow(['#0a3a6a', '#1a7ab0', '#2ae0f0', '#a8f8ff', '#ffffff'], 2, 0.45, '#06203a');
    const scale = soft(['#06102a', '#0e2050', '#1a3a7a', '#2a5aa0', '#5a8ad0']);
    helmWings(cv, fin, scale, { size: 0.22, y: 0.0, n: 4 });
    // a dorsal fin fan behind the shoulders, like a deep-sea lionfish
    backFan(cv, scale, c, { n: 7, len: 0.3, spread: 150, w: 0.03, edge: fin, dist: 0.16 });
    tail(cv, scale, c, { len: 0.62, w: 0.075, tip: fin, curl: 0.9 });
    collar(cv, fin, { n: 7, back: true, len: 0.1, w: 0.03, up: 0.4, out: 0.8 });
 motes(cv, P, glow(['#0a5a6a', '#2ae0f0', '#a8f8ff', '#ffffff', '#ffffff']), c, { n: 6, r: 0.33, rise: true, y0: -0.6, y1: 0.55, tone: 2 }); } },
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
    const coral = soft(['#6a0a2a', '#b01a4a', '#ff4a7a', '#ff9ab0', '#ffe0e8']);
    const pearl = glow(['#9a8aa0', '#d4cadc', '#f8f2ff', '#ffffff', '#ffffff'], 2, 0.5, '#5a4a6a');
    const gold = metal(['#6a3a10', '#b8781e', '#f6c444', '#ffe88a', '#fffbe0']);
    antlers(cv, coral, { len: 0.3, w: 0.026, tines: 3, tip: pearl, spread: 0.8, y: 0.06 });
    backFan(cv, coral, c, { n: 6, len: 0.3, spread: 140, w: 0.026, edge: gold, dist: 0.18 });
    cloak(cv, cloth(['#3a0a2a', '#6a1a4a', '#a02a6a', '#d85a9a', '#ffa0c8']), cloth(['#6a3a10', '#b8781e', '#f6c444', '#ffe88a', '#fffbe0']), { len: 0.72, w1: 0.3, tattered: true });
    pauldrons(cv, pearl, { r: 0.07, flare: 1.4, rim: gold, spikes: 3, spikeLen: 0.07, spikeM: coral });

    crown(cv, P, glow(['#6a3a10', '#b8781e', '#f6c444', '#ffe88a', '#fffbe0'], 3, 0.5, '#5a2a08'), glow(['#a01a4a', '#ff4a8a', '#ffa0c8', '#ffffff', '#ffffff']), { r: 0.13, y: 0.14, spikes: 5 });
    orbit(cv, P, tones(M.pearl, ['#9a8aa0', '#d4cadc', '#f8f2ff', '#ffffff', '#ffffff'], { emis: 0.6 }), c, { n: 3, r: 0.3, y: 0.0, size: 0.03 });
    motes(cv, P, glow(['#a01a4a', '#ff6aa0', '#ffc0d8', '#ffffff', '#ffffff']), c, { n: 5, r: 0.36, rise: true, y0: -0.6, y1: 0.6 });
  } },
] };
export default S;
