/** Gorrum skins: Brass Baron (epic), Sky Dreadnought (legendary). */
import { M } from '../gorrum';
import { recolor as rc, tones, glow, motes, flames, type HeroSkins } from './kit';
import { pauldrons, mandala, crest, hat, backFan, metal, soft } from './shape';
import { add } from '../core';
const S: HeroSkins = { hero: 'gorrum', M, skins: [
  { id: 'baron', ink: '#120a04', mats: {
    iron: tones(M.iron, ['#4a2a08', '#8a5a14', '#c89a2a', '#f0d070', '#fff4c0']), mail: rc(M.mail, { h: 40, s: 0.5 }),
    apron: tones(M.apron, ['#04140c', '#0a2618', '#143a26', '#205438', '#307050']), leather: rc(M.leather, { h: 150, s: 0.35, l: 0.8 }),
    beard: tones(M.beard, ['#1a1a1e', '#3a3a40', '#6a6a72', '#a8a8b0', '#e0e0e8']), copper: tones(M.copper, ['#3a1a0a', '#6a3414', '#a05a24', '#d08a40', '#f0c07a']),
    glass: rc(M.glass, { h: 140, s: 1 }), fire: rc(M.fire, { h: 150, s: 1 }),
  }, extra(cv, P, c) {
    const brass = metal(['#4a2a08', '#8a5a14', '#c89a2a', '#f0d070', '#fff4c0']);
    const green = glow(['#0a5a2a', '#1aa050', '#5ae08a', '#c0ffd8', '#ffffff'], 2, 1, '#042a14');
    hat(cv, soft(['#06060a', '#101016', '#1c1c24', '#2a2a36', '#3e3e50']), { brim: 0.2, h: 0.2, tip: 0.11, y: 0.12, band: brass });
    pauldrons(cv, brass, { r: 0.085, flare: 1.35, layers: 2, rim: tones(M.copper, ['#3a1a0a', '#6a3414', '#a05a24', '#d08a40', '#f0c07a']), spikes: 1, spikeLen: 0.06 });
    backFan(cv, brass, c, { n: 3, len: 0.2, spread: 40, w: 0.045, dist: 0.16, y: 0.12 });
    motes(cv, P, green, c, { n: 5, r: 0.3, rise: true, y0: 0, y1: 0.7, tone: 2 });
  } },
  { id: 'dread', ink: '#04060a', mats: {
    iron: tones(M.iron, ['#04060a', '#0c1018', '#161c28', '#24303e', '#3a4a5e']), mail: rc(M.mail, { h: 210, s: 0.25, l: 0.6 }),
    apron: tones(M.apron, ['#1a0204', '#30040a', '#4a0a14', '#6a1420', '#8a2030']), brass: tones(M.brass, ['#6a3a10', '#b8781e', '#f6c444', '#ffe88a', '#fffbe0']),
    copper: tones(M.copper, ['#6a3a10', '#b8781e', '#f6c444', '#ffe88a', '#fffbe0']), beard: tones(M.beard, ['#6a0a04', '#a01a08', '#e04a1a', '#ff8a4a', '#ffd0a0']),
    glass: rc(M.glass, { h: 190, s: 1, l: 1.2 }), fire: rc(M.fire, { h: 195, s: 1, l: 1.1 }),
  }, extra(cv, P, c) {
    const steel = metal(['#04060a', '#0c1018', '#161c28', '#24303e', '#4a5a72']);
    const gold = metal(['#6a3a10', '#b8781e', '#f6c444', '#ffe88a', '#fffbe0']);
    const cy = glow(['#0a5a7a', '#1ab0e0', '#5ae0ff', '#c0f8ff', '#ffffff'], 2, 1, '#032a3a');
    mandala(cv, steel, c, { r: 0.24, y: 0.22, spokes: 3, teeth: 0, inner: gold, spin: 3, dist: 0.2 });
    backFan(cv, gold, c, { n: 6, len: 0.3, spread: 150, w: 0.04, edge: steel, dist: 0.22, y: 0.05 });
    pauldrons(cv, steel, { r: 0.1, flare: 1.4, layers: 2, rim: gold, spikes: 2, spikeLen: 0.09, spikeM: cy, spikeW: 0.035 });
    crest(cv, gold, { h: 0.06, n: 4, w: 0.02, sweep: 0.4 });
    flames(cv, add(P.chimney ?? P.chest, [0, 0.04, 0]), cy, glow(['#c0f8ff', '#ffffff', '#ffffff', '#ffffff', '#ffffff']), c, { n: 4, r: 0.03, h: 0.18, w: 0.025, name: 'chim' });
  } },
] };
export default S;
