/**
 * Hero roster: gameplay stats and kit text. Kit logic lives in src/sim/kits.
 * Numbers in [a, b, c] are per star level (1/2/3 stars).
 */
import type { ClassId } from './classes';

export type HeroId =
  | 'halvard' | 'elowen' | 'rook' | 'hilde' | 'sayo' | 'tomo' | 'vesper' | 'grimmet' | 'sable' | 'lumi';

export interface Stats {
  hp: number;
  ad: number; // attack damage
  ap: number; // ability power (100 = 100%)
  armor: number;
  mr: number;
  as: number; // attacks per second
  range: number; // hexes
  mana: number; // max mana
  manaStart: number;
  crit: number; // 0..1
  critDmg: number; // multiplier e.g. 1.4
  speed: number; // hexes per second
}

export interface KitText {
  name: string;
  desc: string;
}

export interface HeroDef {
  id: HeroId;
  name: string;
  title: string;
  cost: 1 | 2 | 3 | 4 | 5;
  classes: [ClassId, ClassId];
  element: string;
  /** ui accent and default VFX colours */
  color: string;
  color2: string;
  stats: Stats;
  passive: KitText;
  attack: KitText;
  ability: KitText;
  special: KitText;
  /** gameplay timing (seconds) — matched to the baked animation impact frames */
  castTime: number;
  specialTime: number;
  /** impact point as a fraction of the action (defaults: cast 0.5, special 0.6), matched to the drawn animation */
  castAt?: number;
  specialAt?: number;
  /** basic attack projectile speed (hexes/s); 0 = melee */
  projSpeed: number;
  role: string;
}

const base = (o: Partial<Stats>): Stats => ({ hp: 650, ad: 50, ap: 100, armor: 30, mr: 30, as: 0.7, range: 1, mana: 80, manaStart: 20, crit: 0.25, critDmg: 1.4, speed: 2, ...o });

export const HEROES: Record<HeroId, HeroDef> = {
  halvard: {
    id: 'halvard', name: 'Halvard', title: 'the Oathwall', cost: 1, classes: ['ironclad', 'blademaster'], element: 'Oath',
    color: '#ffd27a', color2: '#4a7ad8', role: 'Frontline knight',
    stats: base({ hp: 700, ad: 50, armor: 45, mr: 35, as: 0.7, mana: 80, manaStart: 30 }),
    passive: { name: 'Oathwall', desc: 'Every 4th hit Halvard takes is caught on his shield (no damage) and answered with a riposte for 60% AD + [30/45/70].' },
    attack: { name: 'Knight\'s Cut', desc: 'A heavy sword cut. Every 3rd attack is a shield bash that stuns for 0.5s.' },
    ability: { name: 'Aegis Slam', desc: 'Slams his shield into the ground: enemies within 1.5 hexes take [120/180/290] magic damage and are taunted for 1.5s. Gains a [200/280/420] shield for 4s.' },
    special: { name: 'Oath of the Wall', desc: 'Plants his sword and swears the oath: allies within 2.5 hexes gain a shield of 15% of Halvard\'s max Health and take 20% less damage for 4s. Enemies within 1.5 hexes take [150/225/360] magic damage and are thrown back.' },
    castTime: 0.9, specialTime: 1.3, projSpeed: 0,
  },
  elowen: {
    id: 'elowen', name: 'Elowen', title: 'of the Antler Wood', cost: 1, classes: ['hunter', 'oracle'], element: 'Grove',
    color: '#9ef07a', color2: '#2f8a5a', role: 'Archer, healer',
    stats: base({ hp: 560, ad: 52, armor: 22, mr: 28, as: 0.75, range: 4, mana: 70, manaStart: 10 }),
    passive: { name: 'Heartwood', desc: 'Every 4th arrow blooms: the lowest-Health ally heals [45/65/100] (scales with AP).' },
    attack: { name: 'Hazel Arrow', desc: 'Looses a hazel arrow.' },
    ability: { name: 'Thornvolley', desc: 'Fans three thorned arrows at her target: each enemy struck takes [130/195/300] magic damage and is rooted for 1s.' },
    special: { name: 'Spirit Stag', desc: 'A spirit stag bursts from the wood and charges through the largest enemy group: enemies in its path take [260/390/600] magic damage and are knocked up for 0.6s; allies it passes heal [150/225/350].' },
    castTime: 1.0, specialTime: 1.3, projSpeed: 13,
  },
  rook: {
    id: 'rook', name: 'Rook', title: 'the Harvest Lantern', cost: 2, classes: ['arcanist', 'hunter'], element: 'Harvest',
    color: '#ffb04a', color2: '#5a3a8a', role: 'Mage, debuffer',
    stats: base({ hp: 600, ad: 44, armor: 25, mr: 36, as: 0.7, range: 4, mana: 75, manaStart: 25 }),
    passive: { name: 'Murder of Crows', desc: 'Every 3rd attack sends a crow that pecks the target for [40/60/90] magic damage and Marks it (+12% damage taken) for 3s.' },
    attack: { name: 'Lantern Ember', desc: 'Flings an ember from his lantern.' },
    ability: { name: 'Crow Swarm', desc: 'A storm of crows engulfs his target: [170/255/400] magic damage to it and enemies within 1 hex over 1.5s, and the target is silenced for 1.5s.' },
    special: { name: 'Harvest Moon', desc: 'Raises his lantern to a blood-orange moon: crows dive every enemy within 2.5 hexes of his target for [200/300/480] magic damage and set them Burning for [40/60/90] per second for 3s.' },
    castTime: 1.0, specialTime: 1.5, projSpeed: 10,
  },
  hilde: {
    id: 'hilde', name: 'Hilde', title: 'Boomhammer', cost: 2, classes: ['ironclad', 'hunter'], element: 'Powder',
    color: '#ffc04a', color2: '#c8582a', role: 'Ranged tank, artillery',
    stats: base({ hp: 760, ad: 56, armor: 40, mr: 32, as: 0.6, range: 3, mana: 85, manaStart: 25, speed: 1.8 }),
    passive: { name: 'Steady Footing', desc: 'After standing still for 1.5s, Hilde plants her boots: +[20/30/45] Armor and Magic Resist and +15% Attack Speed until she moves.' },
    attack: { name: 'Blunderbuss', desc: 'A booming shot: enemies within 0.8 hexes of the target take 40% of the damage.' },
    ability: { name: 'Grapeshot', desc: 'Blasts a 3-hex cone: [180/270/420] physical damage and enemies are knocked back.' },
    special: { name: 'Big Bertha', desc: 'Hauls out the mortar and lobs three shells onto the enemy formation: each deals [200/300/460] magic damage in 1.2 hexes and stuns for 1s.' },
    castTime: 1.6, specialTime: 1.0, castAt: 0.6, specialAt: 0.3, projSpeed: 12,
  },
  sayo: {
    id: 'sayo', name: 'Sayo', title: 'Ninefold', cost: 3, classes: ['blademaster', 'oracle'], element: 'Foxfire',
    color: '#ffe0a8', color2: '#5ab8ff', role: 'Duelist, sustain',
    stats: base({ hp: 760, ad: 64, armor: 32, mr: 32, as: 0.8, mana: 70, manaStart: 20, speed: 2.2 }),
    passive: { name: 'Fox Talismans', desc: 'Sayo carries [2/2/3] talismans. A hit for more than 10% of her max Health burns one instead and deals no damage.' },
    attack: { name: 'Fox Cut', desc: 'A quick draw-cut. Every 3rd attack is a spinning cut that also hits enemies around her for 70% AD.' },
    ability: { name: 'Foxfire Draw', desc: 'Dashes through her target: enemies in her path take [200/300/480] + 100% AD physical damage and Burn for [30/45/70] per second for 2s. Heals for 25% of the damage.' },
    special: { name: 'Kitsune Bloom', desc: 'Nine foxfire wisps bloom around her and hunt the nearest enemies, each for [90/135/210] magic damage. Gains 30% Attack Speed for 4s.' },
    castTime: 0.9, specialTime: 1.6, projSpeed: 0,
  },
  tomo: {
    id: 'tomo', name: 'Tomo', title: 'the Shrine Shell', cost: 3, classes: ['ironclad', 'oracle'], element: 'Shrine',
    color: '#8ae0b0', color2: '#e0b04a', role: 'Tank, protector',
    stats: base({ hp: 900, ad: 50, armor: 50, mr: 45, as: 0.6, mana: 90, manaStart: 30, speed: 1.6 }),
    passive: { name: 'Shell Up', desc: 'The first time Tomo falls below 40% Health he tucks into his shell for 2s: takes 80% less damage and heals [15/20/30]% max Health.' },
    attack: { name: 'Shakujo', desc: 'Raps his target with a ringing staff.' },
    ability: { name: 'Temple Bell', desc: 'Rings the shrine bell: allies within 2 hexes heal [150/220/350] and gain 25 Armor for 4s; enemies within 1.5 hexes take [80/120/190] magic damage and are stunned for 1s.' },
    special: { name: 'Sanctuary Shell', desc: 'Raises a shrine dome (2 hexes) for 4s: allies inside take 30% less damage, and when it fades they heal 20% of their max Health.' },
    castTime: 1.4, specialTime: 1.0, castAt: 0.6, specialAt: 0.62, projSpeed: 0,
  },
  vesper: {
    id: 'vesper', name: 'Vesper', title: 'Duskwing', cost: 4, classes: ['blademaster', 'hunter'], element: 'Dust',
    color: '#d8a8ff', color2: '#ffcf6a', role: 'Skirmisher, poison',
    stats: base({ hp: 800, ad: 70, armor: 34, mr: 32, as: 0.8, range: 2, mana: 80, manaStart: 20, speed: 2.3 }),
    passive: { name: 'Moth Dust', desc: 'Hits dust the target. At 4 dust it is Poisoned for [60/90/140] per second for 3s.' },
    attack: { name: 'Crescent Glaive', desc: 'Hurls her crescent glaive, which spins back to her hand.' },
    ability: { name: 'Ricochet', desc: 'A full-strength throw that bounces between 4 enemies: [160/240/380] + 50% AD physical damage and 2 dust each.' },
    special: { name: 'Eclipse Dive', desc: 'Beats her wings, rises over the largest enemy group and dives: [380/570/1700] magic damage within 1.5 hexes, a 0.75s knock-up and 4 dust on everything hit.' },
    castTime: 0.9, specialTime: 1.6, projSpeed: 13,
  },
  grimmet: {
    id: 'grimmet', name: 'Grimmet', title: 'the Runeforged', cost: 4, classes: ['ironclad', 'arcanist'], element: 'Rune',
    color: '#ff9a3a', color2: '#5ac8ff', role: 'Tank, beam',
    stats: base({ hp: 1100, ad: 60, armor: 50, mr: 40, as: 0.6, mana: 80, manaStart: 30, speed: 1.7 }),
    passive: { name: 'Furnace Heart', desc: 'Grimmet stores 30% of the damage he takes as heat (up to [300/450/1200]). His next Forge Beam releases it as bonus magic damage.' },
    attack: { name: 'Stone Fist', desc: 'A grinding stone punch.' },
    ability: { name: 'Forge Beam', desc: 'Opens his chest furnace and fires a beam 3.5 hexes long: [220/330/520] magic damage plus stored heat to every enemy in the line.' },
    special: { name: 'Earthforge', desc: 'Pounds the earth: runes erupt within 2 hexes, dealing [300/450/1300] magic damage and knocking enemies up for 1s. Gains 40 Armor and Magic Resist for 5s.' },
    castTime: 1.0, specialTime: 1.4, projSpeed: 0,
  },
  sable: {
    id: 'sable', name: 'Sable', title: 'the Ink Wraith', cost: 5, classes: ['blademaster', 'arcanist'], element: 'Ink',
    color: '#ff5a7a', color2: '#1a1830', role: 'Assassin',
    stats: base({ hp: 860, ad: 76, armor: 35, mr: 35, as: 0.85, mana: 70, manaStart: 20, crit: 0.3, speed: 2.4 }),
    passive: { name: 'Ink-Born', desc: 'The first time Sable falls below 30% Health she sinks into a pool of ink: cleansed, untargetable for 1s, then rises behind the farthest enemy within 4 hexes.' },
    attack: { name: 'Brush Blade', desc: 'A sweeping stroke of her brush blade.' },
    ability: { name: 'Ink Lash', desc: 'Tendrils lash every enemy within 1.5 hexes: [180/270/700] + 60% AD physical damage, slowing them by 30% for 2s.' },
    special: { name: 'Abyssal Calligraphy', desc: 'Vanishes and writes through up to 5 enemies, lowest Health first, striking each for [280/420/1300] + 100% AD physical damage. The stroke then bursts, dealing 30% more to all struck.' },
    castTime: 0.8, specialTime: 1.4, projSpeed: 0,
  },
  lumi: {
    id: 'lumi', name: 'Lumi', title: 'Tide of Stars', cost: 5, classes: ['arcanist', 'oracle'], element: 'Abyss',
    color: '#8af0ff', color2: '#ff8ad8', role: 'Mage, healer',
    stats: base({ hp: 760, ad: 46, armor: 28, mr: 45, as: 0.7, range: 4, mana: 85, manaStart: 30 }),
    passive: { name: 'Bioluminescence', desc: 'Every 3s Lumi pulses: the lowest-Health ally heals [45/70/200] (scales with AP) and gains 8 Mana.' },
    attack: { name: 'Pearl Bolt', desc: 'A drifting bolt of pearl light.' },
    ability: { name: 'Tidal Lullaby', desc: 'Seals the strongest enemy in a bubble: [250/375/1100] magic damage and Frozen for 1.5s; enemies near it are Chilled.' },
    special: { name: 'Abyssal Bloom', desc: 'The deep blooms over the whole field: every enemy takes [280/420/1250] magic damage and is Chilled for 3s; every ally heals 20% of their max Health.' },
    castTime: 1.0, specialTime: 1.8, projSpeed: 11,
  },
};

export const HERO_IDS = Object.keys(HEROES) as HeroId[];

/** pool copies per hero by cost (shared by all players) */
export const POOL_SIZE: Record<number, number> = { 1: 30, 2: 25, 3: 18, 4: 12, 5: 10 };

export const starMult = (star: number) => (star === 1 ? 1 : star === 2 ? 1.8 : 3.24);
