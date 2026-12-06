/** Akane skins: Crimson Ink (epic), Sumi Dragon (legendary). */
import { M } from '../akane';
import { recolor as rc, tones, glow, motes, horns, type HeroSkins } from './kit';
import { antlers, backFan, tail, streamers, sunRays, metal, cloth, soft } from './shape';

const S: HeroSkins = { hero: 'akane', M, skins: [
  { id: 'crimson', ink: '#0e0204', mats: {
    kosode: tones(M.kosode, ['#0a0608', '#16100e', '#221a18', '#302624', '#463a36']), sleeve: tones(M.sleeve, ['#3a0408', '#6a0a14', '#a01a24', '#d03a3a', '#ff8a7a']),
    hakama: tones(M.hakama, ['#1a0206', '#30040c', '#4a0a14', '#6a1420', '#8a2030']), obi: rc(M.obi, { h: 45, s: 0.8 }),
    blade: tones(M.blade, ['#3a0a10', '#7a1420', '#c02a34', '#ff7a7a', '#ffe0e0'], { emis: 0.3 }), edge: rc(M.edge, { h: 355, s: 1 }), smear: rc(M.smear, { h: 355, s: 1 }),
  }, extra(cv, P, c) {
    const red = cloth(['#3a0408', '#6a0a14', '#a01a24', '#d03a3a', '#ff8a7a']);
    const oni = metal(['#2a0406', '#5a0a10', '#9a1a20', '#d04040', '#ff9a8a']);
    horns(cv, P, oni, { len: 0.16, curl: 0.4, w: 0.028, y: 0.12, x: 0.09 });
    streamers(cv, red, c, { n: 2, len: 0.55, w: 0.035, from: 'waist', spread: 0.5 });
    backFan(cv, metal(['#0a0608', '#1a1214', '#2e2426', '#4a3a3e', '#7a6a6e']), c, { n: 3, len: 0.24, spread: 50, w: 0.02, hilt: red, dist: 0.14, y: -0.06 });
    motes(cv, P, glow(['#6a0a14', '#d01a2a', '#ff5a5a', '#ffb0a8', '#ffffff']), c, { n: 5, r: 0.32, cycles: 2, tone: 2 });
  } },
  { id: 'sumi', ink: '#060408', mats: {
    kosode: tones(M.kosode, ['#8a7a6a', '#c8b8a2', '#f2e8d8', '#fffaf0', '#ffffff']), sleeve: tones(M.sleeve, ['#020204', '#08080c', '#121218', '#1e1e28', '#2e2e3e']),
    hakama: tones(M.hakama, ['#020204', '#08080c', '#121218', '#1e1e28', '#2e2e3e']), obi: tones(M.obi, ['#6a3a10', '#b8781e', '#f6c444', '#ffe88a', '#fffbe0']),
    blade: tones(M.blade, ['#6a3a10', '#b8781e', '#f6c444', '#fff0b0', '#ffffff'], { emis: 0.5 }), gold: tones(M.gold, ['#6a3a10', '#b8781e', '#f6c444', '#ffe88a', '#fffbe0']),
  }, extra(cv, P, c) {
    const ink = soft(['#010102', '#050508', '#0c0c12', '#16161e', '#22222e']);
    const gold = glow(['#b8781e', '#f6c444', '#ffe88a', '#fffbe0', '#ffffff'], 2, 1, '#6a3a10');
    backFan(cv, ink, c, { n: 7, len: 0.36, spread: 160, w: 0.04, edge: gold, dist: 0.2, float: 0.02 });
    tail(cv, ink, c, { len: 0.6, w: 0.05, tip: gold, curl: 1.5, n: 8 });
    sunRays(cv, gold, c, { n: 10, r0: 0.17, r1: 0.3, w: 0.016, y: 0.1, spin: 0.1 });
    antlers(cv, metal(['#6a3a10', '#b8781e', '#f6c444', '#ffe88a', '#fffbe0']), { len: 0.18, w: 0.016, tines: 2, spread: 0.5, y: 0.12 });
    streamers(cv, ink, c, { n: 2, len: 0.5, w: 0.03, from: 'waist', spread: 0.6 });
  } },
] };
export default S;
