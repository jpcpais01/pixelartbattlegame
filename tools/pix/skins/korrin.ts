/** Korrin skins: Frostbeard (epic), Forge Titan (legendary). */
import { M } from '../korrin';
import { recolor as rc, tones, glow, motes, flames, type HeroSkins } from './kit';
import { add } from '../core';
const S: HeroSkins = { hero: 'korrin', M, skins: [
  { id: 'frost', ink: '#0a1020', mats: {
    beard: tones(M.beard, ['#3a5a7a', '#6a9ac0', '#a8d4f0', '#e0f4ff', '#ffffff']),
    bronze: tones(M.bronze, ['#1e2a40', '#3a4e70', '#6a84a8', '#a4bcd8', '#e4f0ff']),
    gold: tones(M.gold, ['#2a4a6a', '#4a80a8', '#8ac4e4', '#c8eeff', '#ffffff']),
    stone: rc(M.stone, { h: 200, s: 0.45, l: 1.1 }),
    rune: rc(M.rune, { h: 192, s: 1 }),
    runeHot: rc(M.runeHot, { h: 190, s: 1 }),
    smear: rc(M.smear, { h: 195, s: 1 }),
    leather: rc(M.leather, { h: 215, s: 0.25, l: 0.9 }),
  }, extra(cv, P, c) { motes(cv, P, glow(['#4a7aa0', '#a8dcff', '#e8faff', '#ffffff', '#ffffff']), c, { n: 6, r: 0.36, y0: -0.4, y1: 0.4, tone: 2 }); } },
  { id: 'titan', ink: '#0c0606', mats: {
    bronze: tones(M.bronze, ['#0c0808', '#1c1414', '#2e2222', '#463434', '#6a4c48']),
    stone: tones(M.stone, ['#140c0a', '#281814', '#3e2620', '#5a3a2e', '#7e5240']),
    beard: rc(M.beard, { h: 20, s: 1, l: 1.12, emis: 0.45 }),
    gold: tones(M.gold, ['#7a2a08', '#d0601a', '#ffa03a', '#ffd87a', '#fff8d0'], { emis: 0.25 }),
    mail: rc(M.mail, { h: 10, s: 0.15, l: 0.75 }),
    rune: rc(M.rune, { h: 22, s: 1, l: 1.05 }),
    runeHot: tones(M.runeHot, ['#ffb02a', '#ffe070', '#fff8d0', '#ffffff', '#ffffff']),
    horn: tones(M.horn, ['#1c1010', '#3a2020', '#5a3028', '#ff7a2a', '#ffd27a']),
  }, extra(cv, P, c) {
    flames(cv, add(P.head, [0, 0.12, -0.02]), glow(['#a01a08', '#ff4a1a', '#ff8a2a', '#ffc85a', '#fff0b0']), glow(['#ff8a2a', '#ffd27a', '#fff6d0', '#ffffff', '#ffffff']), c, { n: 6, r: 0.08, h: 0.16 });
    motes(cv, P, glow(['#7a1a08', '#e0400e', '#ff8a2a', '#ffd27a', '#ffffff']), c, { n: 7, r: 0.36, rise: true, y0: -0.6, y1: 0.55, tone: 2 });
  } },
] };
export default S;
