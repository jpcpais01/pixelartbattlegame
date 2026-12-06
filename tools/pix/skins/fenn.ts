/** Fenn skins: Toxic Bloom (epic), Frog Prince (legendary). */
import { M } from '../fenn';
import { recolor as rc, tones, glow, motes, crown, type HeroSkins } from './kit';
import { mandala, collar, cloak, spineRidge, orbAt, metal, cloth, soft } from './shape';

const S: HeroSkins = { hero: 'fenn', M, skins: [
  { id: 'toxic', ink: '#0a040e', mats: {
    skin: rc(M.skin, { h: 280, s: 0.55, l: 0.85 }), belly: rc(M.belly, { h: 290, s: 0.3, l: 1 }), spot: tones(M.spot, ['#1a6a0a', '#3ab01a', '#8aff3a', '#d0ffa0', '#ffffff'], { emis: 0.5 }),
    coat: tones(M.coat, ['#0a0a0e', '#16161c', '#24242c', '#34343e', '#4a4a58']), patch: rc(M.patch, { h: 100, s: 0.6 }),
    cap: tones(M.cap, ['#1a4a0a', '#2a8a1a', '#5ad02a', '#a8ff6a', '#e0ffc0'], { emis: 0.2 }), capDot: tones(M.capDot, ['#3a0a4a', '#6a1a8a', '#a03ad0', '#d07aff', '#f0d0ff']),
    vialP: rc(M.vialP, { h: 100, s: 1 }),
  }, extra(cv, P, c) {
    const neon = glow(['#1a6a0a', '#3ab01a', '#8aff3a', '#d0ffa0', '#ffffff'], 2, 1, '#0a3004');
    const frill = soft(['#2a0a3a', '#5a1a7a', '#9a3ac0', '#d07af0', '#f4d0ff']);
    collar(cv, frill, { n: 11, len: 0.11, w: 0.035, up: 0.3, out: 1 });
    spineRidge(cv, neon, { n: 4, h: 0.07, w: 0.025 });
    orbAt(cv, P.tip, neon, { r: 0.04 });
    motes(cv, P, neon, c, { n: 6, r: 0.3, rise: true, y0: -0.4, y1: 0.5, tone: 2 });
  } },
  { id: 'prince', ink: '#140a06', mats: {
    skin: rc(M.skin, { h: 85, s: 0.55, l: 1.1 }), spot: tones(M.spot, ['#6a3a10', '#b8781e', '#f6c444', '#ffe88a', '#fffbe0']),
    coat: tones(M.coat, ['#0a1040', '#141e6a', '#2234a0', '#4a62d0', '#8aa8f0']), patch: rc(M.patch, { h: 45, s: 0.8 }),
    cap: tones(M.cap, ['#6a3a10', '#b8781e', '#f6c444', '#ffe88a', '#fffbe0']), capDot: tones(M.capDot, ['#7a0a1a', '#c01a2a', '#ff4a5a', '#ffa0a8', '#ffffff'], { emis: 0.4 }),
    leather: rc(M.leather, { h: 350, s: 0.6 }), vialP: rc(M.vialP, { h: 330, s: 1 }),
  }, extra(cv, P, c) {
    const gold = metal(['#6a3a10', '#b8781e', '#f6c444', '#ffe88a', '#fffbe0']);
    const ruby = glow(['#7a0a1a', '#c01a2a', '#ff4a5a', '#ffa0a8', '#ffffff'], 2, 1, '#3a0408');
    cloak(cv, cloth(['#3a0408', '#6a0a14', '#a01a24', '#d04a4a', '#ff9a8a']), cloth(['#6a3a10', '#b8781e', '#f6c444', '#ffe88a', '#fffbe0']), { len: 0.5, w0: 0.1, w1: 0.2 });
    collar(cv, soft(['#6a6a7a', '#a8a8b8', '#e0e0ec', '#ffffff', '#ffffff']), { n: 11, len: 0.05, w: 0.035, up: 0.3, out: 0.9 });
    crown(cv, P, gold, ruby, { r: 0.1, y: 0.22, spikes: 5, h: 0.08 });
    mandala(cv, gold, c, { r: 0.16, y: 0.3, spokes: 8, inner: ruby, spin: 0.3, dist: 0.16 });
    orbAt(cv, P.tip, ruby, { r: 0.045, ring: gold, c });
    motes(cv, P, glow(['#b8781e', '#f6c444', '#ffe88a', '#fffbe0', '#ffffff']), c, { n: 6, r: 0.32, big: 1 });
  } },
] };
export default S;
