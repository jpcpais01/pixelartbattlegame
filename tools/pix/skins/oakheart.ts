/** Oakheart skins: Autumn Elder (epic), Spirit Grove (legendary). */
import { M } from '../oakheart';
import { recolor as rc, tones, glow, motes, orbit, type HeroSkins } from './kit';
const S: HeroSkins = { hero: 'oakheart', M, skins: [
  { id: 'autumn', mats: {
    leaf: rc(M.leaf, { h: 28, s: 0.85, l: 1.05 }),
    leafD: rc(M.leafD, { h: 6, s: 0.75, l: 1.05 }),
    moss: rc(M.moss, { h: 40, s: 0.65, l: 1 }),
    blossom: rc(M.blossom, { h: 42, s: 1, l: 1 }),
    glow: rc(M.glow, { h: 38, s: 1 }),
    eye: rc(M.eye, { h: 38, s: 1 }),
    smear: rc(M.smear, { h: 30, s: 1 }),
  }, extra(cv, P, c) { motes(cv, P, glow(['#7a2a08', '#e0601a', '#ffa03a', '#ffd27a', '#ffffff'], 2, 0.4), c, { n: 7, r: 0.5, rise: true, y0: 0.6, y1: -0.85, big: 1, tone: 2 }); } },
  { id: 'spirit', ink: '#06101e', mats: {
    bark: tones(M.bark, ['#2a3a5a', '#4a628a', '#7a96bc', '#b0c8e4', '#e4f0ff']),
    barkD: tones(M.barkD, ['#121c30', '#1e2c48', '#2c4064', '#3e5680', '#56709e']),
    moss: rc(M.moss, { h: 186, s: 0.75, l: 1.15, emis: 0.3 }),
    leaf: rc(M.leaf, { h: 180, s: 0.65, l: 1.25, emis: 0.35 }),
    leafD: rc(M.leafD, { h: 195, s: 0.6, l: 1.15, emis: 0.2 }),
    blossom: rc(M.blossom, { h: 275, s: 0.85, l: 1.05, emis: 0.6 }),
    glow: rc(M.glow, { h: 185, s: 1 }),
    eye: rc(M.eye, { h: 185, s: 1 }),
    smear: rc(M.smear, { h: 185, s: 1 }),
  }, extra(cv, P, c) {
    const w = glow(['#0a6a8a', '#3ae8ff', '#b8faff', '#ffffff', '#ffffff'], 2, 1, '#04304a');
    orbit(cv, P, w, c, { n: 3, r: 0.55, y: 0.2, size: 0.045 });
    motes(cv, P, w, c, { n: 8, r: 0.5, rise: true, y0: -0.85, y1: 0.6, big: 1, tone: 2 });
  } },
] };
export default S;
