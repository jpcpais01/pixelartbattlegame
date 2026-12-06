/** Ren skins: Oni Mask (epic), Nine-Tailed Ronin (legendary). */
import { M } from '../ren';
import { recolor as rc, tones, glow, motes, orbit, horns, flames, type HeroSkins } from './kit';
import { collar, tail, faceplate, rp, metal, cloth, soft } from './shape';
import { add } from '../core';
const S: HeroSkins = { hero: 'ren', M, skins: [
  { id: 'oni', ink: '#0e0204', mats: {
    haori: tones(M.haori, ['#0a0406', '#160a0c', '#241214', '#341c1e', '#4a2a2c']), haoriIn: rc(M.haoriIn, { h: 355, s: 0.8 }),
    kimono: tones(M.kimono, ['#3a0408', '#6a0a14', '#a01a24', '#d03a3a', '#ff8a7a']), hakama: tones(M.hakama, ['#0a0406', '#160a0c', '#241214', '#341c1e', '#4a2a2c']),
    mist: rc(M.mist, { h: 355, s: 0.8 }), spirit: rc(M.spirit, { h: 355, s: 1 }), eye: rc(M.eye, { h: 40, s: 1, l: 1.2 }), straw: rc(M.straw, { h: 15, s: 0.25, l: 0.55 }),
  }, extra(cv, P, c) {
    const oni = metal(['#2a0406', '#5a0a10', '#9a1a20', '#d04040', '#ff9a8a']);
    const fire = glow(['#6a0a14', '#d01a2a', '#ff5a5a', '#ffb0a8', '#ffffff'], 2, 1, '#2a0408');
    horns(cv, P, oni, { len: 0.2, curl: 0.5, w: 0.034, y: 0.16, x: 0.14 });
    faceplate(cv, oni, { w: 0.12, h: 0.09, y: -0.03, eye: fire });
    collar(cv, cloth(['#3a0408', '#6a0a14', '#a01a24', '#d03a3a', '#ff8a7a']), { n: 9, back: true, len: 0.1, w: 0.03, up: 0.5, out: 0.7 });
    for (const k of ['shR', 'shL'] as const) flames(cv, add(rp(k), [0, 0.05, -0.03]), fire, glow(['#ff8a7a', '#ffd0c8', '#ffffff', '#ffffff', '#ffffff']), c, { n: 3, r: 0.03, h: 0.14, w: 0.022, name: 'oni' + k });
  } },
  { id: 'kitsune', ink: '#0a0e1a', mats: {
    haori: tones(M.haori, ['#8a7a6a', '#c8b8a2', '#f2e8d8', '#fffaf0', '#ffffff']), haoriIn: tones(M.haoriIn, ['#6a1a04', '#b03a08', '#ff7a1a', '#ffc04a', '#fff0b0']),
    kimono: tones(M.kimono, ['#6a1a04', '#b03a08', '#ff7a1a', '#ffc04a', '#fff0b0']), hakama: tones(M.hakama, ['#3a0a1a', '#6a1430', '#a02a4a', '#d05a7a', '#ffa0b8']),
    mist: tones(M.mist, ['#1a4a8a', '#3a8ad0', '#8ad0ff', '#e0f6ff', '#ffffff'], { emis: 0.6 }), spirit: tones(M.spirit, ['#1a4a8a', '#3a8ad0', '#8ad0ff', '#e0f6ff', '#ffffff'], { emis: 0.8 }),
    straw: tones(M.straw, ['#6a3a10', '#b8781e', '#f6c444', '#ffe88a', '#fffbe0']), bead: rc(M.bead, { h: 200, s: 1, l: 1.2 }),
  }, extra(cv, P, c) {
    const fox = soft(['#6a1a04', '#b03a08', '#ff7a1a', '#ffc04a', '#fff0b0']);
    const white = soft(['#8a7a6a', '#c8b8a2', '#f2e8d8', '#fffaf0', '#ffffff']);
    const blue = glow(['#1a4a8a', '#3a8ad0', '#8ad0ff', '#e0f6ff', '#ffffff'], 2, 1, '#0a2448');
    for (let i = 0; i < 5; i++) tail(cv, fox, c, { len: 0.5 + (i % 2) * 0.08, w: 0.07, tip: white, curl: 1.3 + i * 0.1, n: 6, side: (i - 2) * 0.55, name: 'fox' + i, phase: i * 0.13 });
    for (const k of ['shR', 'shL'] as const) flames(cv, add(rp(k), [0, 0.05, -0.03]), blue, glow(['#e0f6ff', '#ffffff', '#ffffff', '#ffffff', '#ffffff']), c, { n: 4, r: 0.035, h: 0.18, w: 0.026, name: 'kf' + k });
    orbit(cv, P, blue, c, { n: 3, r: 0.4, y: 0.25, size: 0.035 });
    motes(cv, P, blue, c, { n: 7, r: 0.4, rise: true, y0: -0.7, y1: 0.6, big: 1, tone: 2 });
  } },
] };
export default S;
