/** Chronia skins: Dusk Sage (epic), Eternity (legendary). */
import { M } from '../chronia';
import { recolor as rc, tones, glow, motes, orbit, crown, wings, type HeroSkins } from './kit';
import { pauldrons, helmWings, mandala, collar, sunRays, metal, cloth } from './shape';

const S: HeroSkins = { hero: 'chronia', M, skins: [
  { id: 'dusk', ink: '#12040e', mats: {
    robe: tones(M.robe, ['#1a0414', '#340a26', '#561440', '#80225e', '#b04a8a']), robeIn: rc(M.robeIn, { h: 20, s: 0.8 }),
    sand: tones(M.sand, ['#6a2a1a', '#b05a3a', '#f0905a', '#ffc89a', '#fff0e0']), gold: tones(M.gold, ['#6a2a1a', '#b05a3a', '#f0905a', '#ffc89a', '#fff0e0']),
    hair: rc(M.hair, { h: 330, s: 0.25, l: 1 }), glass: rc(M.glass, { h: 20, s: 1 }), star: rc(M.star, { h: 25, s: 1 }), halo: rc(M.halo, { h: 20, s: 1 }),
  }, extra(cv, P, c) {
    const rose = glow(['#6a2a1a', '#b05a3a', '#f0905a', '#ffc89a', '#fff0e0'], 2, 0.9, '#3a120a');
    const plum = cloth(['#1a0414', '#340a26', '#561440', '#80225e', '#b04a8a']);
    helmWings(cv, metal(['#6a2a1a', '#b05a3a', '#f0905a', '#ffc89a', '#fff0e0']), rose, { size: 0.13, y: 0.08 });
    collar(cv, plum, { n: 9, back: true, len: 0.12, w: 0.035, up: 0.9, out: 0.3 });
    sunRays(cv, rose, c, { n: 12, r0: 0.18, r1: 0.26, w: 0.012, y: 0.02, spin: 0.25 });
    motes(cv, P, rose, c, { n: 6, r: 0.34, rise: true, y0: 0.6, y1: -0.6, tone: 2 });
  } },
  { id: 'eternity', ink: '#141024', mats: {
    robe: tones(M.robe, ['#8a7a6a', '#c8b8a2', '#f2e8d8', '#fffaf0', '#ffffff']), robeIn: tones(M.robeIn, ['#0a2a5a', '#1a5aa0', '#3a92d8', '#7ac4f4', '#c8ecff']),
    sand: tones(M.sand, ['#3a92d8', '#7ac4f4', '#c8ecff', '#ffffff', '#ffffff'], { emis: 0.5 }), gold: tones(M.gold, ['#6a3a10', '#b8781e', '#f6c444', '#ffe88a', '#fffbe0']),
    hair: tones(M.hair, ['#6a5a80', '#a89ac8', '#e0d8f4', '#ffffff', '#ffffff']), glass: rc(M.glass, { h: 195, s: 1, l: 1.2 }), star: rc(M.star, { h: 195, s: 1, l: 1.2 }),
  }, extra(cv, P, c) {
    const gold = metal(['#6a3a10', '#b8781e', '#f6c444', '#ffe88a', '#fffbe0']);
    const g = glow(['#b8781e', '#f6c444', '#ffe88a', '#fffbe0', '#ffffff'], 2, 1, '#6a3a10');
    const sky = glow(['#3a92d8', '#7ac4f4', '#c8ecff', '#ffffff', '#ffffff'], 2, 1, '#1a4a8a');
    mandala(cv, g, c, { r: 0.3, y: 0.18, spokes: 12, teeth: 12, inner: sky, spin: 0.15, dist: 0.28 });
    wings(cv, P, sky, g, c, { span: 0.6, feathers: 6, y: 0.1, flap: 6 });
    crown(cv, P, gold, sky, { r: 0.12, y: 0.14, spikes: 7, h: 0.09 });
    pauldrons(cv, gold, { r: 0.07, flare: 1.5, rim: sky, fin: 0.14, spikeM: gold });
    orbit(cv, P, sky, c, { n: 5, r: 0.42, y: 0.0, size: 0.024 });
  } },
] };
export default S;
