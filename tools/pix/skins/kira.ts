/** Kira skins: Crimson Gale (epic), Spirit Dragon (legendary). */
import { antlers, hat, collar, tail, streamers, gauntlet, spineRidge, metal, cloth, soft } from './shape';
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
  }, extra(cv, P, c) {
    const straw = soft(['#3a2410', '#6a4a20', '#a07a3a', '#d8b46a', '#f8e0a0']);
    const red = cloth(['#2a0408', '#5a0a14', '#9a1422', '#d02a34', '#ff6a6a']);
    hat(cv, straw, { brim: 0.26, h: 0.08, tip: 0.13, y: 0.06, band: red });
    streamers(cv, red, c, { n: 2, len: 0.6, w: 0.026, from: 'neck', spread: 0.4 });
    gauntlet(cv, P, red, { hand: 'handR', r: 0.045 });
    gauntlet(cv, P, red, { hand: 'handL', r: 0.045 });
 motes(cv, P, glow(['#6a0a14', '#d01a2a', '#ff5a5a', '#ffb0a8', '#ffffff']), c, { n: 5, r: 0.32, cycles: 2, tone: 2 }); } },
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
    const jade = glow(['#0a5a3a', '#1aa070', '#5ae0a8', '#c0ffe0', '#ffffff'], 2, 0.6, '#043020');
    const gold = metal(['#6a3a10', '#b8781e', '#f6c444', '#ffe88a', '#fffbe0']);
    antlers(cv, gold, { len: 0.22, w: 0.022, tines: 2, tip: jade, spread: 0.5, y: 0.08 });
    spineRidge(cv, jade, { n: 6, h: 0.1, w: 0.028 });
    tail(cv, soft(['#043020', '#0a5a3a', '#1aa070', '#5ae0a8', '#c0ffe0']), c, { len: 0.7, w: 0.055, tip: gold, curl: 1.6, n: 8 });
    streamers(cv, gold, c, { n: 2, len: 0.45, w: 0.012, from: 'head', spread: 0.8 });
    collar(cv, jade, { n: 9, back: true, len: 0.1, w: 0.03, up: 0.6, out: 0.6 });

    const j = glow(['#0a6a3a', '#2affa0', '#b0ffd8', '#ffffff', '#ffffff'], 2, 1, '#04301a');
    halo(cv, P, glow(['#b8781e', '#f6c444', '#ffe88a', '#fffbe0', '#ffffff'], 2, 1, '#6a3a10'), { r: 0.16, y: 0.05, back: 0.14, tilt: 80 });
    orbit(cv, P, j, c, { n: 5, r: 0.34, y: -0.05, size: 0.026, cycles: 1 });
    motes(cv, P, j, c, { n: 6, r: 0.38, rise: true, y0: -0.7, y1: 0.5, tone: 2 });
  } },
] };
export default S;
