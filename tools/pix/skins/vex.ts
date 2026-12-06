/** Vex skins: Crimson Tempest (epic), Neon Phantom (legendary). */
import { M } from '../vex';
import { recolor as rc, tones, glow, motes, orbit, type HeroSkins } from './kit';
const S: HeroSkins = { hero: 'vex', M, skins: [
  { id: 'crimson', mats: {
    cloak: rc(M.cloak, { h: 352, s: 0.7, l: 1 }),
    cloakIn: rc(M.cloakIn, { h: 350, s: 0.6, l: 0.9 }),
    trim: tones(M.trim, ['#5a5a6a', '#9a9ab0', '#dcdcec', '#f8f8ff', '#ffffff'], { emis: 0.3 }),
    scarf: tones(M.scarf, ['#6a6a7a', '#a8a8bc', '#e4e4f0', '#fbfbff', '#ffffff']),
    eye: rc(M.eye, { h: 355, s: 1 }),
    volt: rc(M.volt, { h: 352, s: 1 }),
    smear: rc(M.smear, { h: 350, s: 1 }),
  }, extra(cv, P, c) { motes(cv, P, glow(['#6a0a14', '#d01a2a', '#ff5a5a', '#ffb0a8', '#ffffff']), c, { n: 4, r: 0.3, cycles: 2 }); } },
  { id: 'neon', ink: '#06040c', mats: {
    cloak: tones(M.cloak, ['#06060c', '#0e0e18', '#181826', '#242436', '#34344c']),
    cloakIn: rc(M.cloakIn, { h: 305, s: 0.8, l: 1.2 }),
    suit: tones(M.suit, ['#04040a', '#0a0a14', '#14141f', '#1e1e2e', '#2c2c42']),
    wrap: rc(M.wrap, { h: 260, s: 0.25, l: 0.7 }),
    mask: tones(M.mask, ['#06060c', '#0e0e18', '#181826', '#242436', '#34344c']),
    trim: rc(M.trim, { h: 305, s: 1, l: 1, emis: 0.7 }),
    scarf: rc(M.scarf, { h: 186, s: 1, l: 1, emis: 0.55 }),
    eye: rc(M.eye, { h: 305, s: 1 }),
    volt: rc(M.volt, { h: 186, s: 1 }),
    smear: rc(M.smear, { h: 300, s: 1 }),
    steel: tones(M.steel, ['#100c1a', '#241c36', '#3e3058', '#6a5090', '#e0b0ff']),
  }, extra(cv, P, c) {
    orbit(cv, P, glow(['#0a6a7a', '#2af0ff', '#a8fcff', '#ffffff', '#ffffff'], 2, 1, '#06303a'), c, { n: 3, r: 0.3, y: 0.05, size: 0.022, cycles: 2 });
    motes(cv, P, glow(['#7a0a6a', '#ff2ad8', '#ff9af0', '#ffffff', '#ffffff']), c, { n: 6, r: 0.34, cycles: 1, big: 1 });
  } },
] };
export default S;
