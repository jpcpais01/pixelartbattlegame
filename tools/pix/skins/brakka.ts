/** Brakka skins: Obsidian Bull (epic), Labyrinth King (legendary). */
import { pauldrons, kneeSpikes, tassets, collar, cloak, spineRidge, metal, cloth, soft } from './shape';
import { M } from '../brakka';
import { recolor as rc, tones, glow, motes, crown, horns, type HeroSkins } from './kit';
const S: HeroSkins = { hero: 'brakka', M, skins: [
  { id: 'obsidian', ink: '#060406', mats: {
    hide: tones(M.hide, ['#08060a', '#141018', '#221a26', '#32283a', '#4a3c54']),
    belly: tones(M.belly, ['#141018', '#221a26', '#32283a', '#4a3c54', '#665674']),
    mane: rc(M.mane, { h: 10, s: 0.6, l: 1.3 }),
    muzzle: tones(M.muzzle, ['#141018', '#221a26', '#32283a', '#4a3c54', '#665674']),
    horn: tones(M.horn, ['#140808', '#2a1010', '#4a1a14', '#e0501a', '#ffc070'], { emis: 0.3 }),
    stone: tones(M.stone, ['#08060a', '#16101a', '#261c2c', '#3a2c44', '#5a4468']),
    edge: rc(M.edge, { h: 18, s: 1, l: 1.05, emis: 0.7 }),
    eye: rc(M.eye, { h: 22, s: 1 }),
    smear: rc(M.smear, { h: 20, s: 1 }),
  }, extra(cv, P, c) {
    const obs = metal(['#060406', '#140e12', '#261c22', '#3e2e36', '#604a54']);
    const lava = glow(['#7a1a08', '#e0400e', '#ff8a2a', '#ffd27a', '#ffffff'], 2, 1, '#3a0804');
    horns(cv, P, obs, { len: 0.34, curl: 0.4, w: 0.05, y: 0.04, x: 0.13 });
    pauldrons(cv, obs, { r: 0.11, flare: 1.3, layers: 2, rim: lava, spikes: 3, spikeLen: 0.14, spikeM: obs, spikeW: 0.032 });
    kneeSpikes(cv, obs, { len: 0.09, w: 0.03 });
    spineRidge(cv, lava, { n: 4, h: 0.1, w: 0.03 });
 motes(cv, P, glow(['#7a1a08', '#e0400e', '#ff8a2a', '#ffd27a', '#ffffff']), c, { n: 7, r: 0.5, rise: true, y0: -1, y1: 0.5, tone: 2 }); } },
  { id: 'king', ink: '#12061a', mats: {
    hide: rc(M.hide, { h: 268, s: 0.35, l: 1.05 }),
    belly: rc(M.belly, { h: 275, s: 0.25, l: 1.05 }),
    mane: tones(M.mane, ['#5a5a6e', '#9a9ab0', '#d4d4e4', '#f4f4fc', '#ffffff']),
    muzzle: rc(M.muzzle, { h: 272, s: 0.25, l: 1.05 }),
    horn: tones(M.horn, ['#6a3a10', '#b8781e', '#f6c444', '#ffe88a', '#fffbe0'], { emis: 0.15 }),
    brass: tones(M.brass, ['#6a3a10', '#b8781e', '#f6c444', '#ffe88a', '#fffbe0']),
    kilt: rc(M.kilt, { h: 280, s: 0.6, l: 1.25 }),
    iron: tones(M.iron, ['#2a1a08', '#4a3010', '#6e4a1a', '#9a6a28', '#c89a48']),
    edge: rc(M.edge, { h: 285, s: 1, l: 1.05, emis: 0.7 }),
    eye: rc(M.eye, { h: 285, s: 1 }),
    smear: rc(M.smear, { h: 285, s: 1 }),
  }, extra(cv, P, c) {
    const gold = metal(['#6a3a10', '#b8781e', '#f6c444', '#ffe88a', '#fffbe0']);
    const fur = soft(['#6a6a7a', '#a8a8b8', '#e0e0ec', '#ffffff', '#ffffff']);
    const royal = cloth(['#12061a', '#2a0a3a', '#4a1a6a', '#7a3aa0', '#b07ad8']);
    cloak(cv, royal, cloth(['#6a3a10', '#b8781e', '#f6c444', '#ffe88a', '#fffbe0']), { len: 0.85, w0: 0.2, w1: 0.38 });
    collar(cv, fur, { n: 13, len: 0.07, w: 0.05, up: 0.3, out: 0.9 });
    pauldrons(cv, gold, { r: 0.11, flare: 1.35, layers: 3, rim: royal, spikes: 1, spikeLen: 0.1, spikeM: gold });
    tassets(cv, gold, { n: 6, len: 0.22, rim: royal, w: 0.06 });

    crown(cv, P, glow(['#6a3a10', '#b8781e', '#f6c444', '#ffe88a', '#fffbe0'], 3, 0.5, '#4a2208'), glow(['#5a0a8a', '#b04aff', '#e0b0ff', '#ffffff', '#ffffff']), { r: 0.12, y: 0.2, spikes: 5, h: 0.08 });
    motes(cv, P, glow(['#5a0a8a', '#b04aff', '#e0b0ff', '#ffffff', '#ffffff']), c, { n: 8, r: 0.55, big: 1, tone: 2 });
  } },
] };
export default S;
