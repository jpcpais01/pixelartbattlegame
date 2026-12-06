/** Astra skins: Dawn Oracle (epic), Eclipse Weaver (legendary). */
import { helmWings, collar, backFan, orbAt, metal, soft } from './shape';
import { M } from '../astra';
import { recolor as rc, tones, glow, motes, halo, crown, horns, type HeroSkins } from './kit';
const S: HeroSkins = { hero: 'astra', M, skins: [
  { id: 'dawn', ink: '#2a1424', mats: {
    cloak: rc(M.cloak, { h: 345, s: 0.4, l: 1.7 }),
    cloakIn: rc(M.cloakIn, { h: 18, s: 0.7, l: 1.15 }),
    robe: rc(M.robe, { h: 338, s: 0.5, l: 1.45 }),
    gold: tones(M.gold, ['#7a3a2a', '#c87a5a', '#f4b494', '#ffe0cc', '#fff8f0'], { emis: 0.3 }),
    hair: rc(M.hair, { h: 330, s: 0.45, l: 1.05 }),
    star: rc(M.star, { h: 18, s: 1 }),
    orb: rc(M.orb, { h: 345, s: 1, l: 1.05 }),
    staff: rc(M.staff, { h: 340, s: 0.3, l: 1.6 }),
  }, extra(cv, P, c) {
    const peach = glow(['#a04a3a', '#ff9a7a', '#ffd8c8', '#ffffff', '#ffffff'], 2, 0.7, '#5a1a14');
    const white = soft(['#6a5a6a', '#a89aa8', '#e0d8e4', '#fbf6ff', '#ffffff']);
    helmWings(cv, white, peach, { size: 0.18, y: 0.04, n: 3 });
    collar(cv, peach, { n: 9, back: true, len: 0.12, w: 0.03, up: 0.7, out: 0.6 });
    orbAt(cv, P.tip, peach, { r: 0.045, ring: white, c });
 motes(cv, P, glow(['#a04a3a', '#ff9a7a', '#ffd8c8', '#ffffff', '#ffffff']), c, { n: 6, r: 0.36, tone: 3 }); } },
  { id: 'eclipse', ink: '#0a0206', mats: {
    cloak: tones(M.cloak, ['#060408', '#0e0a10', '#18121c', '#241a2a', '#34263c']),
    cloakIn: rc(M.cloakIn, { h: 355, s: 0.85, l: 0.95, emis: 0.15 }),
    robe: rc(M.robe, { h: 350, s: 0.45, l: 0.6 }),
    gold: rc(M.gold, { h: 5, s: 0.95, l: 0.95, emis: 0.5 }),
    hair: tones(M.hair, ['#1a1418', '#2e262c', '#4a3e46', '#6a5a64', '#9a8a94']),
    star: rc(M.star, { h: 358, s: 1, l: 0.95 }),
    orb: tones(M.orb, ['#ff2a3a', '#7a0a14', '#2a0408', '#0a0204', '#ff8a8a'], { emis: 0.9 }),
    staff: tones(M.staff, ['#060408', '#140c12', '#24161e', '#3a2230', '#5a3448']),
    eye: rc(M.eye, { h: 355, s: 1, l: 1 }),
  }, extra(cv, P, c) {
    const red2 = glow(['#5a0a14', '#c01a2a', '#ff4a4a', '#ffb0a0', '#ffffff'], 2, 1, '#2a0408');
    const voidm = metal(['#020104', '#08040e', '#140a1e', '#22142e', '#3a2448']);
    backFan(cv, voidm, c, { n: 7, len: 0.4, spread: 160, w: 0.03, edge: red2, dist: 0.22, float: 0.03 });
    horns(cv, P, voidm, { len: 0.22, curl: 0.95, w: 0.032, y: 0.1, x: 0.1 });
    crown(cv, P, red2, red2, { r: 0.1, y: 0.26, spikes: 5, h: 0.07, float: 0.02, c });
    orbAt(cv, P.tip, red2, { r: 0.055, ring: voidm, c });

    const red = glow(['#7a0a14', '#ff2a3a', '#ff8a8a', '#ffe0e0', '#ffffff'], 2, 1, '#2a0408');
    halo(cv, P, red, { r: 0.22, y: 0.0, back: 0.14, tilt: 82, w: 0.026 });
    motes(cv, P, red, c, { n: 7, r: 0.4, rise: true, y0: -0.8, y1: 0.5, tone: 2, big: 1 });
  } },
] };
export default S;
