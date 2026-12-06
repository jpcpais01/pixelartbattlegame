/** Oakheart skins: Autumn Elder (epic), Spirit Grove (legendary). */
import { pauldrons, mandala, antlers, collar, soft } from './shape';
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
  }, extra(cv, P, c) {
    const leaf = soft(['#5a1a08', '#a03a10', '#e0601a', '#ffa03a', '#ffd27a']);
    const cap = soft(['#4a0a08', '#8a1a10', '#c83a1a', '#f07a4a', '#ffd0b0']);
    const bark = soft(['#1a0e08', '#3a2010', '#5a341a', '#7a4c26', '#a06a3a']);
    antlers(cv, bark, { len: 0.36, w: 0.034, tines: 3, tip: leaf, spread: 0.8, y: 0.12 });
    pauldrons(cv, cap, { r: 0.12, flare: 1.7, up: 0.06, out: 0.03 });
    collar(cv, leaf, { n: 9, back: true, len: 0.12, w: 0.04, up: 0.5, out: 0.7 });
 motes(cv, P, glow(['#7a2a08', '#e0601a', '#ffa03a', '#ffd27a', '#ffffff'], 2, 0.4), c, { n: 7, r: 0.5, rise: true, y0: 0.6, y1: -0.85, big: 1, tone: 2 }); } },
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
    const spirit = glow(['#1a5a8a', '#3ab0e0', '#8ae8ff', '#e0fbff', '#ffffff'], 2, 0.9, '#0a2a4a');
    const pale = soft(['#1a2a3a', '#3a5a6a', '#6a92a0', '#a8d0d8', '#e8faff']);
    antlers(cv, pale, { len: 0.46, w: 0.034, tines: 3, tip: spirit, spread: 0.9, y: 0.12 });
    mandala(cv, spirit, c, { r: 0.17, y: 0.34, spokes: 10, inner: spirit, spin: 0.25, dist: 0.24 });
    collar(cv, spirit, { n: 11, len: 0.08, w: 0.03, up: 0.7, out: 0.7 });
    pauldrons(cv, pale, { r: 0.1, flare: 1.4, spikes: 3, spikeLen: 0.12, spikeM: spirit });

    const w = glow(['#0a6a8a', '#3ae8ff', '#b8faff', '#ffffff', '#ffffff'], 2, 1, '#04304a');
    orbit(cv, P, w, c, { n: 3, r: 0.55, y: 0.2, size: 0.045 });
    motes(cv, P, w, c, { n: 8, r: 0.5, rise: true, y0: -0.85, y1: 0.6, big: 1, tone: 2 });
  } },
] };
export default S;
