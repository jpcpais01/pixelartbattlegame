/** Zahra skins: Night Sand (epic), Djinn Sultana (legendary). */
import { M } from '../zahra';
import { recolor as rc, tones, glow, motes, orbit, crown, type HeroSkins } from './kit';
import { pauldrons, bladeOver, mandala, tail, streamers, sunRays, metal, cloth, soft } from './shape';

const S: HeroSkins = { hero: 'zahra', M, skins: [
  { id: 'nightsand', ink: '#06040e', mats: {
    wrap: tones(M.wrap, ['#06061a', '#0e0e30', '#1a1a4a', '#2a2a6a', '#4a4a9a']), veil: rc(M.veil, { h: 280, s: 0.6 }),
    vest: tones(M.vest, ['#0a0a12', '#16161e', '#22222e', '#32323e', '#4a4a5a']), shirt: rc(M.shirt, { h: 240, s: 0.15, l: 0.7 }),
    pants: rc(M.pants, { h: 270, s: 0.4, l: 0.6 }), gold: tones(M.gold, ['#3a3a4a', '#6a6a7a', '#a8a8bc', '#e0e0f0', '#ffffff']),
    steel: tones(M.steel, ['#1a1a2a', '#3a3a5a', '#6a6a9a', '#a8a8e0', '#f0f0ff']), eye: rc(M.eye, { h: 280, s: 1, l: 1.2 }),
  }, extra(cv, P, c) {
    const silver = metal(['#2a2a3a', '#5a5a6a', '#9a9aac', '#d8d8e8', '#ffffff']);
    const vio = glow(['#4a1a8a', '#a06aff', '#e0c8ff', '#ffffff', '#ffffff'], 2, 1, '#1a0a3a');
    streamers(cv, cloth(['#06061a', '#0e0e30', '#1a1a4a', '#2a2a6a', '#4a4a9a']), c, { n: 2, len: 0.5, w: 0.03, from: 'waist', spread: 0.5 });
    pauldrons(cv, silver, { r: 0.07, flare: 1.4, rim: vio, spikes: 2, spikeLen: 0.07 });
    sunRays(cv, vio, c, { n: 7, r0: 0.16, r1: 0.24, w: 0.016, y: 0.1 });
    bladeOver(cv, P, glow(['#2a0a5a', '#6a2aba', '#a06aff', '#e0c8ff', '#ffffff'], 2, 0.6, '#14062a'), { w0: 0.03, w1: 0.006, ext: 1.15, start: 0.5 });
    motes(cv, P, vio, c, { n: 5, r: 0.34, tone: 3 });
  } },
  { id: 'djinn', ink: '#0a1420', mats: {
    skin: rc(M.skin, { h: 200, s: 0.55, l: 1.25 }), wrap: tones(M.wrap, ['#8a7a6a', '#c8b8a2', '#f2e8d8', '#fffaf0', '#ffffff']),
    veil: tones(M.veil, ['#6a3a10', '#b8781e', '#f6c444', '#ffe88a', '#fffbe0']), vest: tones(M.vest, ['#0a3a4a', '#14606a', '#1aa0a0', '#5ae0d0', '#c0fff4']),
    pants: tones(M.pants, ['#3a0a3a', '#6a1a6a', '#a03aa0', '#d07ad0', '#ffc0f8']), gold: tones(M.gold, ['#6a3a10', '#b8781e', '#f6c444', '#ffe88a', '#fffbe0']),
    eye: rc(M.eye, { h: 45, s: 1, l: 1.3 }),
  }, extra(cv, P, c) {
    const gold = metal(['#6a3a10', '#b8781e', '#f6c444', '#ffe88a', '#fffbe0']);
    const teal = glow(['#0a5a6a', '#1ab0c0', '#5ae8f0', '#c0fcff', '#ffffff'], 2, 0.9, '#03282e');
    tail(cv, soft(['#0a4a5a', '#1a8aa0', '#5ad0e0', '#a8f4ff', '#ffffff'], { emis: 0.4 }), c, { len: 0.55, w: 0.08, tip: teal, curl: 1.8, n: 7 });
    crown(cv, P, gold, teal, { r: 0.13, y: 0.18, spikes: 3, h: 0.1 });
    mandala(cv, gold, c, { r: 0.24, y: 0.22, spokes: 10, inner: teal, spin: 0.3, dist: 0.24 });
    streamers(cv, teal, c, { n: 2, len: 0.55, w: 0.02, from: 'neck', spread: 0.6 });
    pauldrons(cv, gold, { r: 0.07, flare: 1.5, rim: teal, fin: 0.12, spikeM: gold });
    orbit(cv, P, glow(['#b8781e', '#f6c444', '#ffe88a', '#fffbe0', '#ffffff']), c, { n: 3, r: 0.34, y: 0.0, size: 0.022 });
  } },
] };
export default S;
