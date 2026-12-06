/** Kira skins: Crimson Gale (epic), Spirit Dragon (legendary). */
import { M } from '../kira';
import { recolor as rc, tones, glow, motes, orbit, halo, type HeroSkins } from './kit';
const S: HeroSkins = { hero: 'kira', M, skins: [
  { id: 'gale', ink: '#140408', mats: {
    top: rc(M.top, { h: 352, s: 0.7, l: 1.15 }),
    topIn: rc(M.topIn, { h: 350, s: 0.6, l: 1 }),
    mantle: tones(M.mantle, ['#0a080c', '#16121a', '#241e2a', '#362e3e', '#4e4458']),
    pants: rc(M.pants, { h: 250, s: 0.1, l: 0.5 }),
    sash: rc(M.sash, { h: 0, s: 0.85, l: 1 }),
    jade: tones(M.jade, ['#6a3a10', '#b8781e', '#f6c444', '#ffe88a', '#fffbe0']),
    ribbon: rc(M.ribbon, { h: 355, s: 1, l: 0.9 }),
    eye: rc(M.eye, { h: 355, s: 1 }),
    smear: rc(M.smear, { h: 355, s: 1 }),
  }, extra(cv, P, c) { motes(cv, P, glow(['#6a0a14', '#d01a2a', '#ff5a5a', '#ffb0a8', '#ffffff']), c, { n: 5, r: 0.32, cycles: 2, tone: 2 }); } },
  { id: 'dragon', ink: '#1a1408', mats: {
    top: tones(M.top, ['#8a7a6a', '#c8b8a2', '#f2e8d8', '#fffaf0', '#ffffff']),
    topIn: tones(M.topIn, ['#6a3a10', '#b8781e', '#f6c444', '#ffe88a', '#fffbe0']),
    mantle: tones(M.mantle, ['#6a3a10', '#b8781e', '#f6c444', '#ffe88a', '#fffbe0']),
    sash: rc(M.sash, { h: 155, s: 0.9, l: 1, emis: 0.3 }),
    jade: rc(M.jade, { h: 152, s: 1, l: 1.05, emis: 0.65 }),
    ribbon: rc(M.ribbon, { h: 150, s: 1, l: 1, emis: 0.45 }),
    hair: tones(M.hair, ['#5a6070', '#9aa2b4', '#d4dae8', '#f4f6fc', '#ffffff']),
    eye: rc(M.eye, { h: 45, s: 1 }),
    smear: rc(M.smear, { h: 150, s: 1 }),
  }, extra(cv, P, c) {
    const j = glow(['#0a6a3a', '#2affa0', '#b0ffd8', '#ffffff', '#ffffff'], 2, 1, '#04301a');
    halo(cv, P, glow(['#b8781e', '#f6c444', '#ffe88a', '#fffbe0', '#ffffff'], 2, 1, '#6a3a10'), { r: 0.16, y: 0.05, back: 0.14, tilt: 80 });
    orbit(cv, P, j, c, { n: 5, r: 0.34, y: -0.05, size: 0.026, cycles: 1 });
    motes(cv, P, j, c, { n: 6, r: 0.38, rise: true, y0: -0.7, y1: 0.5, tone: 2 });
  } },
] };
export default S;
