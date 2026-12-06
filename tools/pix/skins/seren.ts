/** Seren skins: Sunbreaker (epic), Abyss Monarch (legendary). */
import { M } from '../seren';
import { recolor as rc, tones, glow, motes, orbit, crown, type HeroSkins } from './kit';
const S: HeroSkins = { hero: 'seren', M, skins: [
  { id: 'sunbreaker', ink: '#1a0e08', mats: {
    armor: tones(M.armor, ['#5a2e0a', '#a8661c', '#e8a83a', '#ffd87a', '#fff8d8']),
    glass: tones(M.glass, ['#6a5a50', '#a8988a', '#e2d6c8', '#f8f2ea', '#ffffff']),
    trim: rc(M.trim, { h: 28, s: 1, l: 1.05, emis: 0.4 }),
    cape: tones(M.cape, ['#7a6a5a', '#b8a890', '#ece0cc', '#fbf6ec', '#ffffff']),
    capeIn: rc(M.capeIn, { h: 24, s: 0.9, l: 1.05 }),
    mail: rc(M.mail, { h: 30, s: 0.3, l: 1.05 }),
    crystal: rc(M.crystal, { h: 40, s: 1, l: 1.05, emis: 0.6 }),
    void: rc(M.void, { h: 35, s: 1 }),
    visor: rc(M.visor, { h: 30, s: 1 }),
    horn: tones(M.horn, ['#5a2e0a', '#a8661c', '#e8a83a', '#ffd87a', '#fff8d8']),
    smear: rc(M.smear, { h: 35, s: 1 }),
  }, extra(cv, P, c) { motes(cv, P, glow(['#a8661c', '#ffb02a', '#ffe08a', '#ffffff', '#ffffff']), c, { n: 5, r: 0.34, tone: 3 }); } },
  { id: 'abyss', ink: '#020a0a', mats: {
    armor: rc(M.armor, { h: 178, s: 0.45, l: 0.7 }),
    trim: rc(M.trim, { h: 165, s: 1, l: 1, emis: 0.55 }),
    capeIn: rc(M.capeIn, { h: 172, s: 0.85, l: 0.95, emis: 0.2 }),
    cape: rc(M.cape, { h: 185, s: 0.4, l: 1 }),
    mail: rc(M.mail, { h: 185, s: 0.25, l: 0.9 }),
    crystal: rc(M.crystal, { h: 172, s: 1, l: 1.05, emis: 0.75 }),
    void: rc(M.void, { h: 165, s: 1 }),
    visor: rc(M.visor, { h: 160, s: 1 }),
    horn: rc(M.horn, { h: 180, s: 0.4, l: 1 }),
    smear: rc(M.smear, { h: 168, s: 1 }),
  }, extra(cv, P, c) {
    const cy = glow(['#0a6a5a', '#2affc8', '#b0fff0', '#ffffff', '#ffffff'], 2, 0.9, '#04302a');
    crown(cv, P, tones(M.horn, ['#020608', '#081416', '#10262a', '#1c3e44', '#2e6068'], { emis: 0 }), cy, { r: 0.13, y: 0.24, spikes: 7, h: 0.1, float: 0.015, c });
    orbit(cv, P, cy, c, { n: 4, r: 0.32, y: 0.3, size: 0.03, shard: true });
    motes(cv, P, cy, c, { n: 5, r: 0.36, rise: true, y0: -0.7, y1: 0.4, tone: 2 });
  } },
] };
export default S;
