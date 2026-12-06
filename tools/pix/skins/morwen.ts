/** Morwen skins: Blood Moon (epic), Starlit Coven (legendary). */
import { mandala, collar, orbAt, cloak, cloth, soft } from './shape';
import { M } from '../morwen';
import { recolor as rc, tones, glow, motes, orbit, horns, wings, type HeroSkins } from './kit';
const metal2 = () => soft(['#140204', '#2e060c', '#5a0e18', '#8a1a24', '#c03a3a']);
const S: HeroSkins = { hero: 'morwen', M, skins: [
  { id: 'bloodmoon', ink: '#0c0204', mats: {
    gown: rc(M.gown, { h: 352, s: 0.65, l: 1.1 }),
    gownIn: rc(M.gownIn, { h: 350, s: 0.55, l: 1 }),
    band: rc(M.band, { h: 355, s: 1, l: 1, emis: 0.4 }),
    flame: rc(M.flame, { h: 355, s: 1 }),
    eye: rc(M.eye, { h: 355, s: 1 }),
    lips: rc(M.lips, { h: 350, s: 0.8, l: 0.8 }),
    hair: tones(M.hair, ['#140808', '#2a1012', '#44181c', '#621e24', '#8a2a2e']),
  }, extra(cv, P, c) {
    const feather = soft(['#0c0204', '#1e060a', '#3a0a14', '#6a1222', '#a02a3a']);
    const blood = glow(['#6a0a14', '#d01a2a', '#ff5a5a', '#ffb0a8', '#ffffff'], 2, 1, '#2a0408');
    collar(cv, feather, { n: 11, back: true, len: 0.16, w: 0.035, up: 0.6, out: 0.8 });
    mandala(cv, blood, c, { r: 0.16, y: 0.34, dist: 0.18, w: 0.03 });
    horns(cv, P, metal2(), { len: 0.24, curl: 0.7, w: 0.036, y: 0.0, x: 0.13 });
    // blood-moon bat wings and a tattered mantle
    wings(cv, P, feather, blood, c, { span: 0.42, feathers: 4, y: 0.06, flap: 6, width: 0.05 });
    cloak(cv, cloth(['#0c0204', '#1e060a', '#3a0a14', '#5a1020', '#7a1a2a']), cloth(['#3a0408', '#6a0a14', '#a01a24', '#d03a3a', '#ff7a6a']), { len: 0.6, w1: 0.3, tattered: true });
    orbAt(cv, P.lantern, blood, { r: 0.05 });
 motes(cv, P, glow(['#6a0a14', '#d01a2a', '#ff5a5a', '#ffb0a8', '#ffffff']), c, { n: 6, r: 0.34, rise: true, y0: 0.6, y1: -0.8, tone: 2 }); } },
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
    const star = glow(['#4a6ad0', '#a8c4ff', '#ffffff', '#ffffff', '#ffffff'], 2, 1, '#1a2a6a');
    const gold = glow(['#b8781e', '#f6c444', '#ffe88a', '#fffbe0', '#ffffff'], 2, 1, '#6a3a10');
    const night = soft(['#02040e', '#060c24', '#0e1a44', '#1a2c6a', '#2a44a0']);
    wings(cv, P, night, star, c, { span: 0.62, feathers: 7, y: 0.06, flap: 8 });
    mandala(cv, gold, c, { r: 0.28, y: 0.18, spokes: 8, inner: star, spin: 0.2, dist: 0.24 });
    collar(cv, star, { n: 9, back: true, len: 0.1, w: 0.02, up: 0.8, out: 0.5 });
    orbAt(cv, P.lantern, star, { r: 0.055, ring: gold, c });

    const g = glow(['#b8781e', '#f6c444', '#ffe88a', '#fffbe0', '#ffffff'], 2, 1, '#5a3008');
    orbit(cv, P, g, c, { n: 3, r: 0.3, y: 0.42, size: 0.022, around: 'chest' });
    motes(cv, P, glow(['#4a6ad0', '#a8c4ff', '#ffffff', '#ffffff', '#ffffff']), c, { n: 9, r: 0.42, big: 1, tone: 2 });
  } },
] };
export default S;
