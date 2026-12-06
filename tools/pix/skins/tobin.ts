/** Tobin skins: Magma Shell (epic), Jade Emperor (legendary). */
import { M } from '../tobin';
import { recolor as rc, tones, glow, motes, orbit, crown, type HeroSkins } from './kit';
import { pauldrons, mandala, backFan, streamers, spineRidge, metal } from './shape';

const S: HeroSkins = { hero: 'tobin', M, skins: [
  { id: 'magma', ink: '#0a0406', mats: {
    skin: rc(M.skin, { h: 260, s: 0.12, l: 0.75 }), face: rc(M.face, { h: 260, s: 0.12, l: 0.8 }),
    shell: tones(M.shell, ['#0a0606', '#1a0e0c', '#2c1a14', '#40281c', '#5a3a26']),
    scute: tones(M.scute, ['#7a1a08', '#e0400e', '#ff8a2a', '#ffd27a', '#ffffff'], { emis: 0.6 }),
    rim: tones(M.rim, ['#1a0a06', '#3a1a0c', '#5a2a14', '#7a3e20', '#9a5430']),
    plastron: rc(M.plastron, { h: 20, s: 0.3, l: 0.6 }), sash: rc(M.sash, { h: 2, s: 0.8 }), wrap: rc(M.wrap, { h: 6, s: 0.5, l: 0.7 }),
    eye: rc(M.eye, { h: 20, s: 1, l: 1.1 }),
  }, extra(cv, P, c) {
    const rock = metal(['#0a0606', '#1a0e0c', '#2c1a14', '#40281c', '#6a4a32']);
    const lava = glow(['#7a1a08', '#e0400e', '#ff8a2a', '#ffd27a', '#ffffff'], 2, 1, '#3a0804');
    backFan(cv, rock, c, { n: 7, len: 0.2, spread: 170, w: 0.04, edge: lava, dist: 0.2, y: -0.02 });
    spineRidge(cv, lava, { n: 4, h: 0.09, w: 0.03 });
    pauldrons(cv, rock, { r: 0.08, flare: 1.3, rim: lava, spikes: 2, spikeLen: 0.07 });
    motes(cv, P, lava, c, { n: 6, r: 0.36, rise: true, y0: -0.6, y1: 0.5, tone: 2 });
  } },
  { id: 'jade', ink: '#0a1a12', mats: {
    skin: rc(M.skin, { h: 150, s: 0.35, l: 1.25 }), face: rc(M.face, { h: 150, s: 0.35, l: 1.25 }),
    shell: tones(M.shell, ['#0a3a2a', '#14604a', '#2a9a70', '#6ad0a0', '#c8ffe0']),
    scute: tones(M.scute, ['#6a3a10', '#b8781e', '#f6c444', '#ffe88a', '#fffbe0'], { emis: 0.3 }),
    rim: tones(M.rim, ['#6a3a10', '#b8781e', '#f6c444', '#ffe88a', '#fffbe0']),
    plastron: rc(M.plastron, { h: 45, s: 0.4, l: 1.05 }), sash: rc(M.sash, { h: 355, s: 0.85 }), wrap: rc(M.wrap, { h: 45, s: 0.8, l: 1.05 }),
    pearl: tones(M.pearl, ['#9a8aa0', '#d4cadc', '#f8f2ff', '#ffffff', '#ffffff'], { emis: 0.6 }),
  }, extra(cv, P, c) {
    const gold = metal(['#6a3a10', '#b8781e', '#f6c444', '#ffe88a', '#fffbe0']);
    const jade = glow(['#0a5a3a', '#1aa070', '#5ae0a8', '#c0ffe0', '#ffffff'], 2, 0.8, '#043020');
    mandala(cv, gold, c, { r: 0.22, y: 0.26, spokes: 8, inner: jade, spin: 0.2, dist: 0.26 });
    crown(cv, P, gold, jade, { r: 0.12, y: 0.15, spikes: 5, h: 0.08 });
    pauldrons(cv, gold, { r: 0.08, flare: 1.4, layers: 2, rim: jade, fin: 0.12, spikeM: gold });
    streamers(cv, gold, c, { n: 2, len: 0.35, w: 0.012, from: 'head', spread: 0.7 });
    orbit(cv, P, tones(M.pearl, ['#9a8aa0', '#d4cadc', '#f8f2ff', '#ffffff', '#ffffff'], { emis: 0.7 }), c, { n: 4, r: 0.36, y: 0.1, size: 0.03 });
  } },
] };
export default S;
