/** Nyra skins: Night Valkyrie (epic), Celestial Seraph (legendary). */
import { pauldrons, helmWings, mandala, crest, cloak, metal, cloth } from './shape';
import { M } from '../nyra';
import { recolor as rc, tones, glow, motes, halo, wings, type HeroSkins } from './kit';
const S: HeroSkins = { hero: 'nyra', M, skins: [
  { id: 'night', ink: '#04040e', mats: {
    wing: tones(M.wing, ['#06060c', '#10101c', '#1c1c2e', '#2c2c46', '#444468']),
    wingIn: rc(M.wingIn, { h: 270, s: 0.4, l: 0.6 }),
    wingTip: rc(M.wingTip, { h: 268, s: 1, l: 1, emis: 0.5 }),
    silver: tones(M.silver, ['#141420', '#262a3a', '#3e4458', '#606a84', '#9aa4c0']),
    gold: tones(M.gold, ['#2a3a5a', '#4a6a94', '#8aaed4', '#c8e0f4', '#ffffff']),
    tabard: rc(M.tabard, { h: 235, s: 0.35, l: 0.45 }),
    tabardIn: rc(M.tabardIn, { h: 235, s: 0.3, l: 0.5 }),
    cape: rc(M.cape, { h: 270, s: 0.65, l: 1 }),
    capeIn: rc(M.capeIn, { h: 265, s: 0.5, l: 1 }),
    hair: tones(M.hair, ['#06060c', '#121220', '#1e2034', '#30344e', '#4a5070']),
    light: rc(M.light, { h: 268, s: 1 }),
    shaft: tones(M.shaft, ['#10101a', '#1e1e30', '#30304a', '#4a4a6a', '#6a6a90']),
  }, extra(cv, P, c) {
    const dark = metal(['#04040e', '#0e0c22', '#1e1a3a', '#342e5a', '#5a4e8a']);
    const vio = glow(['#4a1a8a', '#a06aff', '#e0c8ff', '#ffffff', '#ffffff'], 2, 1, '#1a0a3a');
    helmWings(cv, dark, vio, { size: 0.17, y: 0.04 });
    pauldrons(cv, dark, { r: 0.085, flare: 1.3, rim: vio, spikes: 3, spikeLen: 0.1, spikeM: dark });
    cloak(cv, cloth(['#02020a', '#08061a', '#120e2e', '#201a4a', '#342a6a']), cloth(['#1a0a3a', '#4a1a8a', '#a06aff', '#e0c8ff', '#ffffff']), { len: 0.66, tattered: true });
 motes(cv, P, glow(['#4a1a8a', '#a06aff', '#e0c8ff', '#ffffff', '#ffffff']), c, { n: 6, r: 0.4, rise: true, y0: 0.6, y1: -0.8, tone: 2 }); } },
  { id: 'seraph', ink: '#0e1430', mats: {
    wing: tones(M.wing, ['#a8b8d8', '#d8e4f8', '#f4f8ff', '#ffffff', '#ffffff'], { emis: 0.2 }),
    wingIn: tones(M.wingIn, ['#5a8ab8', '#8ac0e8', '#c0e4ff', '#ecf8ff', '#ffffff']),
    wingTip: rc(M.wingTip, { h: 192, s: 1, l: 1.05, emis: 0.6 }),
    gold: tones(M.gold, ['#6a3a10', '#b8781e', '#f6c444', '#ffe88a', '#fffbe0'], { emis: 0.35 }),
    tabard: tones(M.tabard, ['#8a92a8', '#c4cce0', '#eef2fc', '#ffffff', '#ffffff']),
    cape: rc(M.cape, { h: 200, s: 0.75, l: 1.1 }),
    capeIn: rc(M.capeIn, { h: 210, s: 0.6, l: 1.1 }),
    hair: tones(M.hair, ['#8a6a3a', '#c8a870', '#f4e0a8', '#fff8dc', '#ffffff']),
    light: tones(M.light, ['#7ad4ff', '#c8f0ff', '#ffffff', '#ffffff', '#ffffff']),
  }, extra(cv, P, c) {
    const g2 = glow(['#b8781e', '#f6c444', '#ffe88a', '#fffbe0', '#ffffff'], 2, 1, '#6a3a10');
    const sky = glow(['#3a8ad0', '#9ae0ff', '#ffffff', '#ffffff', '#ffffff'], 1, 0.7, '#1a4a8a');
    const gold = metal(['#6a3a10', '#b8781e', '#f6c444', '#ffe88a', '#fffbe0']);
    wings(cv, P, sky, g2, c, { span: 0.44, feathers: 5, y: -0.16, flap: 10, width: 0.07 });
    mandala(cv, g2, c, { r: 0.3, y: 0.24, spokes: 12, inner: sky, spin: 0.2, dist: 0.26 });
    crest(cv, gold, { h: 0.08, n: 5, w: 0.018, sweep: 0.6 });
    pauldrons(cv, metal(['#7a6a80', '#b8b0c8', '#ecE8f8', '#ffffff', '#ffffff']), { r: 0.085, flare: 1.3, layers: 2, rim: gold, fin: 0.15, spikeM: gold });

    const g = glow(['#b8781e', '#f6c444', '#ffe88a', '#fffbe0', '#ffffff'], 2, 1, '#6a3a10');
    halo(cv, P, g, { r: 0.13, y: 0.36, back: 0.05 });
    motes(cv, P, glow(['#3a8ad0', '#9ae0ff', '#ffffff', '#ffffff', '#ffffff']), c, { n: 8, r: 0.45, big: 1, rise: true, y0: 0.7, y1: -0.8, tone: 2 });
  } },
] };
export default S;
