/** Garrick skins: Obsidian Oath (epic), Celestial Sovereign (legendary). */
import { M } from '../garrick';
import { recolor as rc, tones, glow, halo, wings, motes, horns, type HeroSkins } from './kit';
import { pauldrons, kneeSpikes, bladeOver, helmWings, tassets, mandala, crest } from './shape';

const obsidian: HeroSkins['skins'][number] = {
  id: 'obsidian',
  mats: {
    steel: tones(M.steel, ['#120e1c', '#251c36', '#3c2f52', '#5e4a78', '#9a86b8']),
    steelD: tones(M.steelD, ['#09070f', '#141020', '#201a30', '#30283f', '#4a3e5c']),
    chain: tones(M.chain, ['#0a0810', '#16121e', '#221c2e', '#322a40', '#4a3e5c']),
    gold: rc(M.gold, { h: 8, s: 0.75, l: 0.95 }),
    goldGlow: rc(M.goldGlow, { h: 0, s: 1, l: 0.95 }),
    blue: tones(M.blue, ['#1c040c', '#3e0818', '#6a0f22', '#9a1c2c', '#d0404a']),
    red: tones(M.red, ['#06040a', '#0e0a14', '#18121f', '#241c2e', '#342a42']),
    plume: tones(M.plume, ['#10060a', '#2a0a12', '#4a0e18', '#701824', '#a02a30']),
    eye: rc(M.eye, { h: 355, s: 1, l: 0.95 }),
    rune: rc(M.rune, { h: 352, s: 1, l: 0.92 }),
    blade: tones(M.blade, ['#1a1220', '#30223a', '#504060', '#8a7494', '#e6d6f0']),
    smear: rc(M.smear, { h: 350, s: 0.85, l: 0.95 }),
    smearGold: rc(M.smearGold, { h: 355, s: 1, l: 0.9 }),
    visor: tones(M.visor, ['#1a0306', '#2a050a', '#3a0a10', '#4a0e14', '#5a1218']),
  },
  ink: '#08050c',
  extra(cv, P, c) {
    const plate = tones(M.steel, ['#0e0a16', '#1e1630', '#33284a', '#4e3e68', '#8a76aa']);
    const ember = glow(['#5a0a14', '#a8162a', '#ff3a44', '#ff9a8a', '#ffffff'], 2, 0.8, '#2a0408');
    pauldrons(cv, plate, { r: 0.1, flare: 1.25, layers: 2, rim: ember, spikes: 3, spikeLen: 0.12, spikeM: plate });
    horns(cv, P, tones(M.steel, ['#0a0810', '#1a1424', '#2e2440', '#4a3c60', '#7a6898']), { len: 0.24, curl: 0.85, w: 0.04, y: 0.06, x: 0.12 });
    kneeSpikes(cv, plate, { len: 0.08 });
    bladeOver(cv, P, tones(M.blade, ['#1a0a14', '#3a1020', '#6a1428', '#c02a3a', '#ff8a8a'], { emis: 0.35 }), { w0: 0.045, w1: 0.01, teeth: 4, toothM: plate, ext: 1.12 });
    motes(cv, P, ember, c, { n: 5, r: 0.3, rise: true, y0: -0.75, y1: 0.45, cycles: 1, tone: 2 });
  },
};

const celestial: HeroSkins['skins'][number] = {
  id: 'celestial',
  mats: {
    steel: tones(M.steel, ['#6a5a6e', '#a8a0b4', '#e0dcec', '#fbf8ff', '#ffffff']),
    steelD: tones(M.steelD, ['#5a3a1c', '#9a6a2a', '#d8a440', '#f6d276', '#fff4c4']),
    chain: tones(M.chain, ['#3a3448', '#5e5672', '#8a82a0', '#b4aec8', '#dedaf0']),
    gold: tones(M.gold, ['#6a3a10', '#b8781e', '#f6c444', '#ffe88a', '#fffbe0']),
    goldGlow: tones(M.goldGlow, ['#b8781e', '#f6c444', '#ffe88a', '#fffbe0', '#ffffff']),
    blue: tones(M.blue, ['#0c2a5a', '#1a5aa0', '#3a92d8', '#7ac4f4', '#c8ecff']),
    red: tones(M.red, ['#5a4a6a', '#9a92b4', '#d8d4ec', '#f4f2ff', '#ffffff']),
    plume: tones(M.plume, ['#a85a10', '#f09a1e', '#ffd04a', '#fff09a', '#ffffff'], { emis: 0.45 }),
    eye: rc(M.eye, { h: 190, s: 1, l: 1 }),
    rune: rc(M.rune, { h: 195, s: 1, l: 1 }),
    visor: tones(M.visor, ['#0a1a2e', '#102844', '#18385a', '#204870', '#2a5a88']),
    blade: tones(M.blade, ['#6a4a2a', '#c49a50', '#f4dc90', '#fff6d8', '#ffffff'], { emis: 0.25 }),
    smear: tones(M.smear, ['#7ac4f4', '#c8ecff', '#f0fbff', '#ffffff', '#ffffff']),
    smearGold: tones(M.smearGold, ['#f6c444', '#ffe88a', '#fffbe0', '#ffffff', '#ffffff']),
  },
  ink: '#1a1030',
  extra(cv, P, c) {
    const gold = glow(['#b8781e', '#f6c444', '#ffe88a', '#fffbe0', '#ffffff'], 2, 1, '#8a4a12');
    const goldM = tones(M.gold, ['#6a3a10', '#b8781e', '#f6c444', '#ffe88a', '#fffbe0']);
    const white = tones(M.steel, ['#7a6a80', '#b8b0c8', '#ecE8f8', '#ffffff', '#ffffff']);
    const sky = glow(['#7ac4f4', '#c8ecff', '#f0fbff', '#ffffff', '#ffffff'], 1, 0.7, '#3a6ab0');
    mandala(cv, gold, c, { r: 0.3, y: 0.2, spokes: 12, inner: sky, dist: 0.24 });
    halo(cv, P, gold, { r: 0.13, y: 0.42, back: 0.08 });
    wings(cv, P, sky, glow(['#f6c444', '#ffe88a', '#fff6c8', '#ffffff', '#ffffff'], 1, 0.8, '#a8661c'), c, { span: 0.8, feathers: 7, y: 0.1 });
    pauldrons(cv, white, { r: 0.1, flare: 1.3, layers: 3, rim: goldM, fin: 0.16, spikeM: goldM });
    helmWings(cv, white, goldM, { size: 0.17, y: 0.04 });
    crest(cv, goldM, { h: 0.06, n: 5, w: 0.018 });
    tassets(cv, white, { n: 6, len: 0.2, rim: goldM });
    bladeOver(cv, P, tones(M.blade, ['#b8781e', '#f6c444', '#fff0b0', '#ffffff', '#ffffff'], { emis: 0.6 }), { w0: 0.05, w1: 0.012, ext: 1.2, guard: goldM, guardW: 0.09 });
    motes(cv, P, gold, c, { n: 6, r: 0.36, cycles: 1, big: 1 });
  },
};

const S: HeroSkins = { hero: 'garrick', M, skins: [obsidian, celestial] };
export default S;
