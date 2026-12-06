/** Vex skins: Crimson Tempest (epic), Neon Phantom (legendary). */
import { pauldrons, kneeSpikes, mandala, crest, collar, backFan, streamers, cloak, metal, cloth } from './shape';
import { M } from '../vex';
import { recolor as rc, tones, glow, motes, orbit, horns, type HeroSkins } from './kit';
const S: HeroSkins = { hero: 'vex', M, skins: [
  { id: 'crimson', mats: {
    cloak: rc(M.cloak, { h: 352, s: 0.7, l: 1 }),
    cloakIn: rc(M.cloakIn, { h: 350, s: 0.6, l: 0.9 }),
    trim: tones(M.trim, ['#5a5a6a', '#9a9ab0', '#dcdcec', '#f8f8ff', '#ffffff'], { emis: 0.3 }),
    scarf: tones(M.scarf, ['#6a6a7a', '#a8a8bc', '#e4e4f0', '#fbfbff', '#ffffff']),
    eye: rc(M.eye, { h: 355, s: 1 }),
    volt: rc(M.volt, { h: 352, s: 1 }),
    smear: rc(M.smear, { h: 350, s: 1 }),
  }, extra(cv, P, c) {
    const red = cloth(['#2a0408', '#5a0a14', '#9a1422', '#d02a34', '#ff6a6a']);
    const steel = metal(['#1a1418', '#3a2e34', '#6a5a62', '#a8969e', '#f0e4ea']);
    streamers(cv, red, c, { n: 2, len: 0.5, w: 0.03, from: 'neck', spread: 0.4 });
    backFan(cv, steel, c, { n: 4, len: 0.22, spread: 80, w: 0.02, hilt: red, dist: 0.14, y: -0.05 });
    collar(cv, red, { n: 7, back: true, len: 0.08, w: 0.03, up: 0.5 });
    kneeSpikes(cv, steel, { len: 0.06 });
    horns(cv, P, metal(['#1a0408', '#3a0a10', '#6a1018', '#a02028', '#e05a5a']), { len: 0.28, curl: 0.8, w: 0.04, y: 0.1, x: 0.12 });
    cloak(cv, red, cloth(['#0e0204', '#1e0408', '#3a0a10', '#5a1018', '#7a1a22']), { len: 0.62, w1: 0.32, tattered: true });
    pauldrons(cv, steel, { r: 0.07, flare: 1.3, rim: red, spikes: 2, spikeLen: 0.08 });
 motes(cv, P, glow(['#6a0a14', '#d01a2a', '#ff5a5a', '#ffb0a8', '#ffffff']), c, { n: 4, r: 0.3, cycles: 2 }); } },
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
    const cy = glow(['#0a6a7a', '#2af0ff', '#a8fcff', '#ffffff', '#ffffff'], 2, 1, '#06303a');
    const mg = glow(['#7a0a6a', '#ff2ad8', '#ff9af0', '#ffffff', '#ffffff'], 2, 1, '#3a0434');
    mandala(cv, cy, c, { r: 0.26, y: 0.14, spokes: 8, inner: mg, spin: 1 });
    backFan(cv, mg, c, { n: 5, len: 0.3, spread: 130, w: 0.022, edge: cy, dist: 0.2, float: 0.03 });
    crest(cv, cy, { h: 0.1, n: 6, w: 0.02, sweep: 0.8, y: 0.03 });
    streamers(cv, cy, c, { n: 2, len: 0.55, w: 0.018, from: 'neck', spread: 0.5 });
    pauldrons(cv, metal(['#06040c', '#140e22', '#241a3a', '#3a2a5a', '#5a4a8a']), { r: 0.075, flare: 1.3, rim: mg, fin: 0.12, spikeM: cy });

    orbit(cv, P, glow(['#0a6a7a', '#2af0ff', '#a8fcff', '#ffffff', '#ffffff'], 2, 1, '#06303a'), c, { n: 3, r: 0.3, y: 0.05, size: 0.022, cycles: 2 });
    motes(cv, P, glow(['#7a0a6a', '#ff2ad8', '#ff9af0', '#ffffff', '#ffffff']), c, { n: 6, r: 0.34, cycles: 1, big: 1 });
  } },
] };
export default S;
