/** Morwen skins: Blood Moon (epic), Starlit Coven (legendary). */
import { M } from '../morwen';
import { recolor as rc, tones, glow, motes, orbit, type HeroSkins } from './kit';
const S: HeroSkins = { hero: 'morwen', M, skins: [
  { id: 'bloodmoon', ink: '#0c0204', mats: {
    gown: rc(M.gown, { h: 352, s: 0.65, l: 1.1 }),
    gownIn: rc(M.gownIn, { h: 350, s: 0.55, l: 1 }),
    band: rc(M.band, { h: 355, s: 1, l: 1, emis: 0.4 }),
    flame: rc(M.flame, { h: 355, s: 1 }),
    eye: rc(M.eye, { h: 355, s: 1 }),
    lips: rc(M.lips, { h: 350, s: 0.8, l: 0.8 }),
    hair: tones(M.hair, ['#140808', '#2a1012', '#44181c', '#621e24', '#8a2a2e']),
  }, extra(cv, P, c) { motes(cv, P, glow(['#6a0a14', '#d01a2a', '#ff5a5a', '#ffb0a8', '#ffffff']), c, { n: 6, r: 0.34, rise: true, y0: 0.6, y1: -0.8, tone: 2 }); } },
  { id: 'starlit', ink: '#04061a', mats: {
    gown: rc(M.gown, { h: 228, s: 0.65, l: 1.25 }),
    gownIn: rc(M.gownIn, { h: 232, s: 0.55, l: 1.2 }),
    feather: rc(M.feather, { h: 238, s: 0.45, l: 1.3 }),
    hat: rc(M.hat, { h: 232, s: 0.5, l: 1.35 }),
    band: tones(M.band, ['#6a3a10', '#b8781e', '#f6c444', '#ffe88a', '#fffbe0'], { emis: 0.4 }),
    flame: tones(M.flame, ['#b8781e', '#f6c444', '#ffe88a', '#fffbe0', '#ffffff']),
    eye: rc(M.eye, { h: 45, s: 1, l: 1.05 }),
    hair: tones(M.hair, ['#3a4a6a', '#6a82aa', '#a8c0e0', '#dce8f8', '#ffffff']),
    bone: tones(M.bone, ['#4a5468', '#7e8aa4', '#b8c4dc', '#e4ecf8', '#ffffff']),
  }, extra(cv, P, c) {
    const g = glow(['#b8781e', '#f6c444', '#ffe88a', '#fffbe0', '#ffffff'], 2, 1, '#5a3008');
    orbit(cv, P, g, c, { n: 3, r: 0.3, y: 0.42, size: 0.022, around: 'chest' });
    motes(cv, P, glow(['#4a6ad0', '#a8c4ff', '#ffffff', '#ffffff', '#ffffff']), c, { n: 9, r: 0.42, big: 1, tone: 2 });
  } },
] };
export default S;
