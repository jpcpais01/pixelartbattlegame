/** Glim skins: Ruby Geode (epic), Cosmic Geode (legendary). */
import { M } from '../glim';
import { recolor as rc, tones, glow, motes, orbit, crown, type HeroSkins } from './kit';
import { pauldrons, mandala, backFan } from './shape';

const S: HeroSkins = { hero: 'glim', M, skins: [
  { id: 'ruby', ink: '#100406', mats: {
    stone: tones(M.stone, ['#1a0c0c', '#3a1c1a', '#5a2e2a', '#7a443c', '#a0624e']), stoneD: tones(M.stoneD, ['#0e0606', '#1e0e0c', '#2e1814', '#40241e', '#5a362a']),
    moss: rc(M.moss, { h: 30, s: 0.5, l: 0.8 }), crystal: tones(M.crystal, ['#5a0a1a', '#a01a2a', '#ff3a4a', '#ff9aa0', '#ffe8ea'], { emis: 0.35 }),
    crystalB: tones(M.crystalB, ['#3a0610', '#7a1020', '#c82a3a', '#ff7a80', '#ffd0d4'], { emis: 0.25 }), core: rc(M.core, { h: 355, s: 1, l: 1.05 }), eye: rc(M.eye, { h: 355, s: 1 }),
  }, extra(cv, P, c) {
    const ruby = glow(['#5a0a1a', '#a01a2a', '#ff3a4a', '#ff9aa0', '#ffe8ea'], 2, 0.5, '#2a0410');
    backFan(cv, ruby, c, { n: 5, len: 0.26, spread: 110, w: 0.05, edge: tones(M.crystalB, ['#3a0610', '#7a1020', '#c82a3a', '#ff7a80', '#ffd0d4']), dist: 0.14 });
    pauldrons(cv, tones(M.stone, ['#1a0c0c', '#3a1c1a', '#5a2e2a', '#7a443c', '#a0624e']), { r: 0.08, flare: 1.3, spikes: 3, spikeLen: 0.12, spikeM: ruby, spikeW: 0.035 });
    motes(cv, P, ruby, c, { n: 5, r: 0.3, tone: 2 });
  } },
  { id: 'cosmic', ink: '#04020e', mats: {
    stone: tones(M.stone, ['#06041a', '#100c30', '#1c164a', '#2c2468', '#443a90'], { emis: 0.05 }), stoneD: tones(M.stoneD, ['#030210', '#08061e', '#100c30', '#1a1446', '#2a2260']),
    moss: tones(M.moss, ['#2a0a4a', '#5a1a8a', '#9a3ad0', '#d07aff', '#f0d0ff'], { emis: 0.4 }), crystal: tones(M.crystal, ['#3a6ad0', '#8ac4ff', '#dff2ff', '#ffffff', '#ffffff'], { emis: 0.6 }),
    crystalB: tones(M.crystalB, ['#7a1a8a', '#d04ad8', '#ff9af0', '#ffe0fa', '#ffffff'], { emis: 0.5 }), core: rc(M.core, { h: 300, s: 1, l: 1.1 }), eye: rc(M.eye, { h: 190, s: 1, l: 1.2 }),
  }, extra(cv, P, c) {
    const star = glow(['#3a6ad0', '#8ac4ff', '#dff2ff', '#ffffff', '#ffffff'], 2, 1, '#14245a');
    const pink = glow(['#7a1a8a', '#d04ad8', '#ff9af0', '#ffe0fa', '#ffffff'], 2, 1, '#3a0a44');
    backFan(cv, star, c, { n: 9, len: 0.34, spread: 170, w: 0.045, edge: pink, dist: 0.16, float: 0.02 });
    mandala(cv, pink, c, { r: 0.2, y: 0.36, spokes: 6, inner: star, spin: 0.5, dist: 0.2 });
    crown(cv, P, star, pink, { r: 0.12, y: 0.12, spikes: 6, h: 0.12, float: 0.02, c });
    orbit(cv, P, star, c, { n: 4, r: 0.4, y: 0.05, size: 0.035, shard: true });
    motes(cv, P, pink, c, { n: 8, r: 0.42, big: 1, tone: 2 });
  } },
] };
export default S;
