/** Drakhar skins: Frost Wyrm (epic), Void Emperor (legendary). */
import { M } from '../drakhar';
import { recolor as rc, tones, glow, motes, crown, wings, type HeroSkins } from './kit';
import { pauldrons, bladeOver, mandala, spineRidge, metal, soft } from './shape';

const S: HeroSkins = { hero: 'drakhar', M, skins: [
  { id: 'frost', ink: '#060c18', mats: {
    scale: tones(M.scale, ['#0a1a2e', '#1a3a5a', '#3a6a92', '#7aaed4', '#d0f0ff']), belly: rc(M.belly, { h: 200, s: 0.3, l: 1.2 }),
    plate: tones(M.plate, ['#1a2a3a', '#3a5a7a', '#6a92b4', '#a8d0ec', '#e8faff']), magma: tones(M.magma, ['#1a6a8a', '#3ad0e0', '#a8f4ff', '#e8fdff', '#ffffff'], { emis: 0.8 }),
    horn: tones(M.horn, ['#3a5a7a', '#6a9ab8', '#a8d4ec', '#e0f6ff', '#ffffff']), wing: tones(M.wing, ['#0a1a2e', '#1a3a5a', '#3a6a92', '#7aaed4', '#d0f0ff']),
    wingIn: rc(M.wingIn, { h: 200, s: 0.6, l: 1.2 }), steel: rc(M.steel, { h: 200, s: 0.4, l: 1.1 }), eye: rc(M.eye, { h: 190, s: 1, l: 1.2 }), smear: rc(M.smear, { h: 190, s: 1 }),
  }, extra(cv, P, c) {
    const ice = glow(['#1a6a8a', '#3ad0e0', '#a8f4ff', '#e8fdff', '#ffffff'], 2, 0.6, '#0a3a4a');
    spineRidge(cv, ice, { n: 6, h: 0.12, w: 0.035 });
    pauldrons(cv, metal(['#1a2a3a', '#3a5a7a', '#6a92b4', '#a8d0ec', '#e8faff']), { r: 0.1, flare: 1.3, layers: 2, rim: ice, spikes: 4, spikeLen: 0.13, spikeM: ice, spikeW: 0.032 });
    crown(cv, P, ice, ice, { r: 0.12, y: 0.16, spikes: 6, h: 0.1 });
    motes(cv, P, glow(['#4a7aa0', '#a8dcff', '#e8faff', '#ffffff', '#ffffff']), c, { n: 7, r: 0.45, y0: -0.4, y1: 0.4, tone: 2 });
  } },
  { id: 'void', ink: '#040208', mats: {
    scale: tones(M.scale, ['#040208', '#0c0618', '#180c2a', '#281644', '#402468']), belly: rc(M.belly, { h: 280, s: 0.3, l: 0.6 }),
    plate: tones(M.plate, ['#0a0614', '#160e26', '#24183c', '#3a2a5a', '#5a4a8a']), magma: tones(M.magma, ['#5a0a8a', '#b04aff', '#e0b0ff', '#ffffff', '#ffffff'], { emis: 0.9 }),
    horn: tones(M.horn, ['#6a3a10', '#b8781e', '#f6c444', '#ffe88a', '#fffbe0']), wing: tones(M.wing, ['#040208', '#0c0618', '#180c2a', '#281644', '#402468']),
    wingIn: tones(M.wingIn, ['#3a0a5a', '#6a1a9a', '#b04aff', '#e0b0ff', '#ffffff'], { emis: 0.4 }), steel: tones(M.steel, ['#2a0a4a', '#5a1a8a', '#9a4ad0', '#d0a0ff', '#ffffff'], { emis: 0.3 }),
    eye: rc(M.eye, { h: 280, s: 1, l: 1.2 }), smear: rc(M.smear, { h: 280, s: 1 }),
  }, extra(cv, P, c) {
    const vio = glow(['#5a0a8a', '#b04aff', '#e0b0ff', '#ffffff', '#ffffff'], 2, 1, '#2a0444');
    const voidm = soft(['#040208', '#0c0618', '#180c2a', '#281644', '#402468']);
    const gold = metal(['#6a3a10', '#b8781e', '#f6c444', '#ffe88a', '#fffbe0']);
    wings(cv, P, voidm, vio, c, { span: 0.9, feathers: 6, y: 0.12, flap: 6, width: 0.1 });
    mandala(cv, vio, c, { r: 0.26, y: 0.3, spokes: 10, inner: gold, spin: 0.3, dist: 0.3 });
    crown(cv, P, gold, vio, { r: 0.12, y: 0.2, spikes: 7, h: 0.11, float: 0.02, c });
    pauldrons(cv, voidm, { r: 0.11, flare: 1.35, layers: 2, rim: vio, spikes: 3, spikeLen: 0.12, spikeM: gold });
    bladeOver(cv, P, glow(['#2a0a4a', '#6a1a9a', '#b04aff', '#e0b0ff', '#ffffff'], 2, 0.7, '#14042a'), { w0: 0.06, w1: 0.015, ext: 1.1, teeth: 4, toothM: gold });
  } },
] };
export default S;
