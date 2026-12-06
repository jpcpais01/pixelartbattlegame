/** Lirael skins: Moonlit Waltz (epic), Sakura Duelist (legendary). */
import { helmWings, antlers, backFan, cloak, streamers, sunRays, metal, cloth, soft } from './shape';
import { M } from '../lirael';
import { recolor as rc, tones, glow, motes, halo, type HeroSkins } from './kit';
const S: HeroSkins = { hero: 'lirael', M, skins: [
  { id: 'moonlit', ink: '#0c1024', mats: {
    crimson: rc(M.crimson, { h: 222, s: 0.5, l: 1.25 }),
    hair: tones(M.hair, ['#3a4060', '#6a7298', '#a8b0d0', '#dce2f4', '#ffffff']),
    black: rc(M.black, { h: 230, s: 0.45, l: 1.1 }),
    gold: tones(M.gold, ['#3a4258', '#6a7698', '#a8b4d4', '#e0e8f8', '#ffffff']),
    ribbon: rc(M.ribbon, { h: 205, s: 0.6, l: 1.25 }),
    blood: rc(M.blood, { h: 198, s: 1 }),
    eye: rc(M.eye, { h: 215, s: 0.7, l: 1.4 }),
    smear: rc(M.smear, { h: 200, s: 1 }),
  }, extra(cv, P, c) {
    const moon = glow(['#3a5a9a', '#8ac4ff', '#dff2ff', '#ffffff', '#ffffff'], 2, 0.8, '#1a2a5a');
    const silk = cloth(['#0a1028', '#18244a', '#2a3a72', '#4a62a8', '#8aa8e0']);
    cloak(cv, silk, cloth(['#1a2a5a', '#3a5a9a', '#8ac4ff', '#dff2ff', '#ffffff']), { len: 0.75, w0: 0.12, w1: 0.3 });
    helmWings(cv, cloth(['#3a4a6a', '#6a82a8', '#b4c8e8', '#eef4ff', '#ffffff']), moon, { size: 0.22, y: 0.06, n: 4 });
    // a fan of moonlit blades behind her, like a dancer's folding fan
    backFan(cv, metal(['#2a3a5a', '#5a7aa8', '#a8c8f0', '#e8f4ff', '#ffffff']), c, { n: 7, len: 0.3, spread: 140, w: 0.024, edge: moon, dist: 0.18 });
    sunRays(cv, moon, c, { n: 9, r0: 0.18, r1: 0.32, w: 0.02, y: 0.08 });
    streamers(cv, moon, c, { n: 2, len: 0.45, w: 0.014, from: 'waist', spread: 0.5 });
 motes(cv, P, glow(['#3a5a9a', '#8ac4ff', '#dff2ff', '#ffffff', '#ffffff']), c, { n: 5, r: 0.32, tone: 3 }); } },
  { id: 'sakura', ink: '#2a0c1e', mats: {
    crimson: tones(M.crimson, ['#8a3a5a', '#d06a8e', '#f8a8c4', '#ffd8e6', '#ffffff']),
    black: rc(M.black, { h: 322, s: 0.4, l: 1.4 }),
    hair: tones(M.hair, ['#7a4a6a', '#c48aac', '#f4c8dc', '#fff0f6', '#ffffff']),
    ribbon: rc(M.ribbon, { h: 330, s: 0.85, l: 1.15 }),
    gold: tones(M.gold, ['#6a3a10', '#b8781e', '#f6c444', '#ffe88a', '#fffbe0']),
    blood: rc(M.blood, { h: 330, s: 1, l: 1.1 }),
    steel: tones(M.steel, ['#6a4a5a', '#b08a9a', '#ecd8e2', '#fff6fa', '#ffffff']),
    eye: rc(M.eye, { h: 335, s: 0.8, l: 1.3 }),
    smear: rc(M.smear, { h: 335, s: 1 }),
  }, extra(cv, P, c) {
    const pink = soft(['#7a1a4a', '#d04a8a', '#ff8ab8', '#ffc8dc', '#fff0f6']);
    const bark = soft(['#1a0a08', '#3a1a12', '#5a2a1a', '#7a4026', '#a0603a']);
    const gold = metal(['#6a3a10', '#b8781e', '#f6c444', '#ffe88a', '#fffbe0']);
    backFan(cv, pink, c, { n: 9, len: 0.3, spread: 170, w: 0.035, edge: soft(['#a01a5a', '#ff4a8a', '#ffa0c8', '#ffe0ee', '#ffffff']), dist: 0.2 });
    antlers(cv, bark, { len: 0.22, w: 0.016, tines: 3, tip: pink, spread: 0.6, y: 0.08 });
    cloak(cv, cloth(['#4a0a2a', '#8a1a4a', '#d04a80', '#ff8ab8', '#ffd0e4']), cloth(['#6a3a10', '#b8781e', '#f6c444', '#ffe88a', '#fffbe0']), { len: 0.75, w1: 0.32, tattered: true });
    streamers(cv, gold, c, { n: 2, len: 0.4, w: 0.012, from: 'head', spread: 0.6 });

    const petal = glow(['#a03a6a', '#ff7ab0', '#ffc0dc', '#ffffff', '#ffffff'], 2, 0.7);
    halo(cv, P, glow(['#b8781e', '#f6c444', '#ffe88a', '#fffbe0', '#ffffff'], 2, 1, '#7a3a10'), { r: 0.12, y: 0.3, tilt: 20 });
    motes(cv, P, petal, c, { n: 9, r: 0.38, rise: true, y0: -0.7, y1: 0.6, big: 1, tone: 2 });
  } },
] };
export default S;
