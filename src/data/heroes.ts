/**
 * Hero roster: gameplay stats and kit text. Kit logic lives in src/sim/kits.
 * Numbers in [a, b, c] are per star level (1/2/3 stars).
 */
import type { ClassId } from './classes';

export type HeroId = 'garrick' | 'valka' | 'vex' | 'mirelle' | 'korrin' | 'lirael' | 'seren' | 'oakheart' | 'sol' | 'astra';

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
  /** basic attack projectile speed (hexes/s); 0 = melee */
  projSpeed: number;
  role: string;
}

const base = (o: Partial<Stats>): Stats => ({ hp: 650, ad: 50, ap: 100, armor: 30, mr: 30, as: 0.7, range: 1, mana: 80, manaStart: 20, crit: 0.25, critDmg: 1.4, speed: 2, ...o });

export const HEROES: Record<HeroId, HeroDef> = {
  garrick: {
    id: 'garrick', name: 'Garrick', title: 'the Dawnshield', cost: 1, classes: ['ironclad', 'blademaster'], element: 'Sun',
    color: '#ffcf5a', color2: '#ff8a2a', role: 'Frontline bruiser',
    stats: base({ hp: 720, ad: 55, armor: 45, mr: 35, as: 0.7, mana: 80, manaStart: 30 }),
    passive: { name: 'Sunsworn Vow', desc: 'The first time Garrick falls below 50% Health, he gains a shield of [25/30/40]% max Health for 4s.' },
    attack: { name: 'Dawnblade', desc: 'Slashes his target. Every 3rd attack is a shield bash that stuns for 0.6s.' },
    ability: { name: 'Bulwark Charge', desc: 'Charges his target, dealing [160/240/380] + 60% AD physical damage to enemies in his path and knocking them up for 0.75s. Gains 30 Armor for 4s.' },
    special: { name: "Oathkeeper's Stand", desc: 'Plants his blade and raises a dome of dawn light (2 hexes) for 4s: allies inside take 35% less damage, enemies inside burn for [40/60/100] magic damage per second and are taunted.' },
    castTime: 0.9, specialTime: 1.3, projSpeed: 0,
  },
  valka: {
    id: 'valka', name: 'Valka', title: 'Frostbrand', cost: 1, classes: ['ironclad', 'hunter'], element: 'Frost',
    color: '#9ee8ff', color2: '#3f8cff', role: 'Ranged tank, control',
    stats: base({ hp: 680, ad: 48, armor: 40, mr: 35, as: 0.65, range: 3, mana: 70, manaStart: 20 }),
    passive: { name: 'Glacial Hide', desc: 'Every 4th time Valka is hit she gains Frost Armor: +[25/35/50] Armor and Magic Resist for 3s, and attackers are Chilled.' },
    attack: { name: 'Frost Harpoon', desc: 'Fires a harpoon bolt that Chills (-25% Attack Speed for 2s).' },
    ability: { name: 'Hooked Harpoon', desc: 'Fires a chained harpoon at the farthest enemy within 4 hexes, dealing [180/270/420] magic damage, dragging them next to her and stunning them for 1s.' },
    special: { name: 'Avalanche Breaker', desc: 'Slams her launcher into the ground: a wave of ice spikes erupts in a 3-hex cone, dealing [240/360/560] magic damage and Freezing enemies for 1.5s.' },
    castTime: 1.0, specialTime: 1.3, projSpeed: 9,
  },
  vex: {
    id: 'vex', name: 'Vex', title: 'Stormstrike', cost: 2, classes: ['blademaster', 'hunter'], element: 'Storm',
    color: '#ffe95c', color2: '#4fd8ff', role: 'Assassin, chain damage',
    stats: base({ hp: 600, ad: 58, armor: 25, mr: 25, as: 0.8, range: 2, mana: 60, manaStart: 10, crit: 0.3 }),
    passive: { name: 'Static Charge', desc: 'Every 3rd attack arcs lightning to 2 more enemies for [60/90/140] magic damage.' },
    attack: { name: 'Chakram Throw', desc: 'Hurls a chakram that returns to his hand.' },
    ability: { name: 'Thunderstep', desc: 'Blinks behind the lowest-Health enemy within 4 hexes and strikes with both chakrams for [200/300/460] + 80% AD physical damage. Gains 40% Attack Speed for 3s.' },
    special: { name: 'Stormwheel', desc: 'Hurls both chakrams in a ricochet across up to 6 enemies. Each hit calls down a lightning strike for [120/180/280] magic damage.' },
    castTime: 0.8, specialTime: 1.2, projSpeed: 10,
  },
  mirelle: {
    id: 'mirelle', name: 'Mirelle', title: 'Tidecaller', cost: 2, classes: ['hunter', 'oracle'], element: 'Tide',
    color: '#5cf0e0', color2: '#2a7bff', role: 'Ranged healer',
    stats: base({ hp: 560, ad: 50, armor: 22, mr: 28, as: 0.75, range: 4, mana: 70, manaStart: 20 }),
    passive: { name: 'Ebb and Flow', desc: 'Her attacks heal the lowest-Health ally for [25/35/55].' },
    attack: { name: 'Tide Arrow', desc: 'Looses an arrow of living water.' },
    ability: { name: 'Healing Rain', desc: 'Summons rain over the most injured ally (2 hexes) for 3s: allies heal [220/320/480] total, enemies take [110/160/240] magic damage.' },
    special: { name: 'Maelstrom Shot', desc: 'Fires a colossal arrow that bursts into a whirlpool (2 hexes), pulling enemies in and dealing [300/450/700] magic damage over 2s.' },
    castTime: 1.0, specialTime: 1.3, projSpeed: 12,
  },
  korrin: {
    id: 'korrin', name: 'Korrin', title: 'Runehammer', cost: 3, classes: ['ironclad', 'arcanist'], element: 'Earth',
    color: '#ffaa44', color2: '#c25a1c', role: 'Tank, area stun',
    stats: base({ hp: 850, ad: 60, armor: 50, mr: 40, as: 0.65, mana: 90, manaStart: 40 }),
    passive: { name: 'Runic Plating', desc: 'Each cast grants a stack of +12 Armor and Magic Resist (max 5).' },
    attack: { name: 'Stonebreaker', desc: 'Brings his hammer down on his target.' },
    ability: { name: 'Rune Quake', desc: 'Slams the ground: runes erupt around him (1 hex), dealing [180/270/420] magic damage and stunning for 1s.' },
    special: { name: "Mountain's Wrath", desc: 'Leaps onto the largest group of enemies; crystal pillars burst out in 2 hexes, dealing [340/510/800] magic damage and knocking up for 1.25s.' },
    castTime: 1.0, specialTime: 1.5, projSpeed: 0,
  },
  lirael: {
    id: 'lirael', name: 'Lirael', title: 'Crimsonveil', cost: 3, classes: ['blademaster', 'oracle'], element: 'Blood',
    color: '#ff4d6d', color2: '#9a1033', role: 'Sustain duelist',
    stats: base({ hp: 720, ad: 62, armor: 32, mr: 32, as: 0.85, mana: 70, manaStart: 10 }),
    passive: { name: 'Sanguine Grace', desc: 'Has 20% Omnivamp. Overhealing becomes a shield (up to [200/300/450]).' },
    attack: { name: 'Twin Crescents', desc: 'A quick crossing double slash.' },
    ability: { name: 'Crimson Waltz', desc: 'Whirls through adjacent enemies for [170/250/380] magic damage each, healing allies within 2 hexes for 30% of the damage dealt.' },
    special: { name: 'Blood Moon Requiem', desc: 'A blood moon rises: all enemies bleed for 10% of their max Health over 4s, and allies heal for half of it.' },
    castTime: 1.0, specialTime: 1.4, projSpeed: 0,
  },
  seren: {
    id: 'seren', name: 'Seren', title: 'Voidblade', cost: 4, classes: ['blademaster', 'arcanist'], element: 'Void',
    color: '#b46bff', color2: '#4b1aa0', role: 'Diver, burst',
    stats: base({ hp: 820, ad: 70, armor: 38, mr: 38, as: 0.8, mana: 80, manaStart: 20 }),
    passive: { name: 'Riftwalker', desc: 'After each cast, his next 3 attacks deal +[60/90/150] bonus magic damage.' },
    attack: { name: 'Void Edge', desc: 'A sweeping crystal blade.' },
    ability: { name: 'Rift Lunge', desc: 'Tears a rift to the farthest enemy within 4 hexes and lunges through, dealing [300/450/800] magic damage. The rift burns for 2s.' },
    special: { name: 'Event Horizon', desc: 'Drives his blade into the ground and opens a singularity on the densest enemy group: enemies are pulled in for 1.5s, then it collapses for [420/650/1100] magic damage.' },
    castTime: 0.9, specialTime: 1.6, projSpeed: 0,
  },
  oakheart: {
    id: 'oakheart', name: 'Oakheart', title: 'the Elder', cost: 4, classes: ['ironclad', 'oracle'], element: 'Grove',
    color: '#8dff6a', color2: '#2f9a3a', role: 'Tank, team sustain',
    stats: base({ hp: 1050, ad: 65, armor: 55, mr: 50, as: 0.6, mana: 100, manaStart: 40, speed: 1.6 }),
    passive: { name: 'Deep Roots', desc: 'While not moving, regenerates [2/2.5/3]% max Health per second.' },
    attack: { name: 'Branch Slam', desc: 'Crushes his target with a branch-arm.' },
    ability: { name: 'Thornwall', desc: 'Roots burst from the earth (2 hexes): enemies take [150/225/350] magic damage and are Rooted for 1.5s; allies gain a [200/300/500] shield.' },
    special: { name: 'Grove of Ages', desc: 'The battlefield blooms around him (3 hexes) for 5s: allies heal 4% max Health per second, enemies are Rooted every 2s.' },
    castTime: 1.1, specialTime: 1.6, projSpeed: 0,
  },
  sol: {
    id: 'sol', name: 'Sol', title: 'Pyrewright', cost: 5, classes: ['arcanist', 'hunter'], element: 'Fire',
    color: '#ff9a2a', color2: '#ff3a1a', role: 'Ranged carry, burn',
    stats: base({ hp: 700, ad: 62, armor: 30, mr: 30, as: 0.8, range: 4, mana: 80, manaStart: 20 }),
    passive: { name: 'Kindling', desc: 'Attacks Burn for 2% max Health per second for 3s. Every 5th attack is a fireball that explodes in 1 hex.' },
    attack: { name: 'Flame Lance', desc: 'Fires a bolt of fire.' },
    ability: { name: 'Sunflare Barrage', desc: 'Fires 5 fireballs at random enemies, each dealing [140/210/600] magic damage in a small blast.' },
    special: { name: 'Cataclysm', desc: 'Calls a meteor down on the largest group of enemies: [600/900/2400] magic damage in 2 hexes, leaving scorched ground that burns.' },
    castTime: 1.0, specialTime: 1.8, projSpeed: 11,
  },
  astra: {
    id: 'astra', name: 'Astra', title: 'Starweaver', cost: 5, classes: ['arcanist', 'oracle'], element: 'Cosmos',
    color: '#ffe8a0', color2: '#8a6bff', role: 'Mage, healer',
    stats: base({ hp: 680, ad: 45, armor: 28, mr: 40, as: 0.7, range: 4, mana: 90, manaStart: 30 }),
    passive: { name: 'Constellation', desc: 'Her three orbiting stars each strike a nearby enemy every 2s for [40/60/160] magic damage.' },
    attack: { name: 'Starbolt', desc: 'Flicks a bolt of starlight.' },
    ability: { name: 'Starlight Embrace', desc: 'Heals the 3 lowest-Health allies for [260/380/1000] and grants them 20% damage amp for 4s.' },
    special: { name: 'Supernova', desc: 'Ascends and releases a supernova: all enemies take [380/560/1800] magic damage and are stunned for 1s; allies heal 25% max Health.' },
    castTime: 1.0, specialTime: 1.8, projSpeed: 12,
  },
};

export const HERO_IDS = Object.keys(HEROES) as HeroId[];

/** pool copies per hero by cost (shared by all players) */
export const POOL_SIZE: Record<number, number> = { 1: 30, 2: 25, 3: 18, 4: 12, 5: 10 };

export const starMult = (star: number) => (star === 1 ? 1 : star === 2 ? 1.8 : 3.24);
