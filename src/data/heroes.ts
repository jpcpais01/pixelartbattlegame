/**
 * Hero roster: gameplay stats and kit text. Kit logic lives in src/sim/kits.
 * Numbers in [a, b, c] are per star level (1/2/3 stars).
 */
import type { ClassId } from './classes';

export type HeroId =
  | 'garrick' | 'valka' | 'vex' | 'mirelle' | 'korrin' | 'lirael' | 'seren' | 'oakheart' | 'sol' | 'astra'
  | 'pip' | 'kira' | 'morwen' | 'brakka' | 'nyra'
  | 'tobin' | 'zahra' | 'glim' | 'fenn' | 'akane' | 'wren' | 'gorrum' | 'ren' | 'drakhar' | 'chronia';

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
  pip: {
    id: 'pip', name: 'Pip', title: 'Sparkwhistle', cost: 1, classes: ['hunter', 'arcanist'], element: 'Spark',
    color: '#ffd23a', color2: '#ff6a2a', role: 'Ranged area damage',
    stats: base({ hp: 560, ad: 46, armor: 22, mr: 25, as: 0.7, range: 3, mana: 70, manaStart: 20, speed: 2.1 }),
    passive: { name: 'Overclock', desc: 'Every 4th attack is a sticky bomb that splashes [70/105/160] magic damage in 1 hex.' },
    attack: { name: 'Pocket Bomb', desc: 'Lobs a fizzing bomb.' },
    ability: { name: 'Clockwork Barrage', desc: 'Lobs 3 bombs at the densest enemies, each dealing [120/180/280] magic damage in 1 hex. The last one stuns for 0.75s.' },
    special: { name: 'Big Boom Contraption', desc: 'Winds up a giant clockwork bomb on the largest enemy group: after a 1s fuse it blows up for [300/450/700] magic damage in 2 hexes, flinging enemies outward.' },
    castTime: 0.9, specialTime: 1.3, projSpeed: 7,
  },
  kira: {
    id: 'kira', name: 'Kira', title: 'Windstep', cost: 2, classes: ['blademaster', 'oracle'], element: 'Wind',
    color: '#9dffd8', color2: '#2ac0a0', role: 'Skirmisher, control',
    stats: base({ hp: 640, ad: 52, armor: 28, mr: 30, as: 0.85, mana: 70, manaStart: 20, speed: 2.4 }),
    passive: { name: 'Flowing Strikes', desc: 'Each attack grants +6% Attack Speed until the end of combat (max 8 stacks).' },
    attack: { name: 'Palm Strike', desc: 'A lightning-fast palm and kick combo.' },
    ability: { name: 'Cyclone Kick', desc: 'Spins into a whirling kick: adjacent enemies take [150/225/350] + 60% AD physical damage and are knocked back. Kira gains a [120/180/280] shield.' },
    special: { name: 'Eye of the Storm', desc: 'Summons a tornado on her target for 3s that pulls nearby enemies in and deals [60/90/140] magic damage every 0.5s, then hurls them up for 1s.' },
    castTime: 0.8, specialTime: 1.2, projSpeed: 0,
  },
  morwen: {
    id: 'morwen', name: 'Morwen', title: 'Hollowveil', cost: 3, classes: ['arcanist', 'oracle'], element: 'Shadow',
    color: '#c77bff', color2: '#3a1f6e', role: 'Mage, debuffer',
    stats: base({ hp: 640, ad: 44, armor: 25, mr: 38, as: 0.7, range: 4, mana: 80, manaStart: 25 }),
    passive: { name: 'Grave Harvest', desc: 'When an enemy dies within 3 hexes, Morwen heals 10% of her max Health and gains 20 Mana.' },
    attack: { name: 'Raven Bolt', desc: 'Sends a shadow raven at her target.' },
    ability: { name: 'Hex of Withering', desc: 'Curses the 2 strongest enemies: they take [200/300/450] magic damage over 3s and deal 30% less damage.' },
    special: { name: 'Night of Ravens', desc: 'A storm of ravens sweeps the battlefield: all enemies take [250/375/600] magic damage and are Silenced for 1.5s. Allies heal for 30% of the damage.' },
    castTime: 1.0, specialTime: 1.5, projSpeed: 9,
  },
  brakka: {
    id: 'brakka', name: 'Brakka', title: 'Stonehide', cost: 4, classes: ['ironclad', 'blademaster'], element: 'Beast',
    color: '#ff7a4a', color2: '#8a2e18', role: 'Bruiser, initiator',
    stats: base({ hp: 980, ad: 72, armor: 45, mr: 35, as: 0.65, mana: 90, manaStart: 30, speed: 1.9 }),
    passive: { name: 'Bloodrage', desc: 'Gains up to +50% Attack Damage as his Health drops.' },
    attack: { name: 'Cleave', desc: 'Swings his great axe; enemies next to his target take 50% of the damage.' },
    ability: { name: 'Gore Charge', desc: 'Charges the farthest enemy within 3 hexes, knocking up everyone in his path, then gores the target for [250/375/600] + 100% AD physical damage and stuns it for 1.25s.' },
    special: { name: 'Earthshaker', desc: 'Leaps onto the largest enemy group and stomps: [400/600/1000] + 150% AD physical damage in 2 hexes and a 1.5s stun. Takes 40% less damage for 4s.' },
    castTime: 1.0, specialTime: 1.5, projSpeed: 0,
  },
  nyra: {
    id: 'nyra', name: 'Nyra', title: 'Dawnwing', cost: 5, classes: ['hunter', 'ironclad'], element: 'Light',
    color: '#fff2a8', color2: '#ffb43a', role: 'Ranged guardian',
    stats: base({ hp: 820, ad: 64, armor: 40, mr: 35, as: 0.75, range: 3, mana: 80, manaStart: 20 }),
    passive: { name: 'Aegis Wings', desc: 'At the start of combat and every 8s, shields herself and her most injured ally for [150/225/600].' },
    attack: { name: 'Sunlance', desc: 'Hurls a spear of light that pierces into the enemy behind for 50% damage.' },
    ability: { name: 'Judgement Spear', desc: 'Throws a radiant spear through a line of enemies: [300/450/1200] magic damage and a 0.5s stun.' },
    special: { name: "Valkyrie's Descent", desc: 'Soars out of reach, then dives onto the lowest-Health enemy: [700/1050/2800] magic damage in 1.5 hexes and a knock-up. Nearby allies heal 20% max Health and gain 30% Attack Speed for 4s.' },
    castTime: 0.9, specialTime: 1.6, projSpeed: 13,
  },
  tobin: {
    id: 'tobin', name: 'Tobin', title: 'Shellguard', cost: 1, classes: ['ironclad', 'oracle'], element: 'Tide',
    color: '#7ae0b0', color2: '#2a8a6a', role: 'Tank, shields',
    stats: base({ hp: 760, ad: 46, armor: 45, mr: 40, as: 0.6, mana: 80, manaStart: 30, speed: 1.7 }),
    passive: { name: 'Tidal Shell', desc: 'Every 6th hit Tobin takes, he heals [60/90/140] and gains 20 Armor for 3s.' },
    attack: { name: 'Coral Staff', desc: 'Cracks his target with a staff of living coral.' },
    ability: { name: 'Spring Shell', desc: 'Pulls into his shell and spins: adjacent enemies take [130/195/300] magic damage and are knocked back; allies within 2 hexes gain a [100/150/230] shield.' },
    special: { name: 'Tidepool Sanctuary', desc: 'Plants his staff and floods 2 hexes with spirit water for 4s: allies inside heal 5% max Health per second, enemies inside are Chilled.' },
    castTime: 1.0, specialTime: 1.4, projSpeed: 0,
  },
  zahra: {
    id: 'zahra', name: 'Zahra', title: 'Dunewind', cost: 1, classes: ['blademaster', 'hunter'], element: 'Sand',
    color: '#f0c85a', color2: '#16808a', role: 'Skirmisher, javelins',
    stats: base({ hp: 580, ad: 52, armor: 25, mr: 22, as: 0.75, range: 2, mana: 60, manaStart: 10, crit: 0.3, speed: 2.3 }),
    passive: { name: 'Twin Javelins', desc: 'Every 3rd attack throws a second javelin at another nearby enemy for 70% damage.' },
    attack: { name: 'Javelin', desc: 'Hurls a bronze-tipped javelin.' },
    ability: { name: 'Sandstorm Volley', desc: 'Throws 3 javelins in a fan at her target, each dealing [110/165/250] + 50% AD physical damage and Chilling.' },
    special: { name: 'Dune Collapse', desc: 'Drives a javelin into the largest enemy group: quicksand (2 hexes) drags enemies in and Roots them for 1.5s, then erupts for [260/390/600] magic damage.' },
    castTime: 0.9, specialTime: 1.3, projSpeed: 11,
  },
  glim: {
    id: 'glim', name: 'Glim', title: 'Crystalhusk', cost: 2, classes: ['ironclad', 'arcanist'], element: 'Crystal',
    color: '#b88aff', color2: '#3aa8d8', role: 'Tank, beam',
    stats: base({ hp: 780, ad: 50, armor: 45, mr: 45, as: 0.6, mana: 80, manaStart: 30, speed: 1.8 }),
    passive: { name: 'Prism Core', desc: 'Each cast leaves a crystal shield worth [120/180/280] that lasts 4s.' },
    attack: { name: 'Crystal Fist', desc: 'Punches with crystal-studded knuckles.' },
    ability: { name: 'Prism Lance', desc: 'Fires a crystal beam through his target that splits into 3 rays behind it: [160/240/370] magic damage to each enemy hit.' },
    special: { name: 'Crystal Prison', desc: 'Encases the 2 strongest enemies in crystal for 2s, then the crystals shatter for [250/375/580] magic damage in 1 hex.' },
    castTime: 1.0, specialTime: 1.4, projSpeed: 0,
  },
  fenn: {
    id: 'fenn', name: 'Fenn', title: 'Bogwhistle', cost: 2, classes: ['arcanist', 'hunter'], element: 'Venom',
    color: '#9ae03a', color2: '#a85ad8', role: 'Ranged poison',
    stats: base({ hp: 540, ad: 44, armor: 22, mr: 25, as: 0.75, range: 4, mana: 70, manaStart: 20, speed: 2.1 }),
    passive: { name: 'Toxic Darts', desc: 'Attacks Poison for 3s, dealing [20/30/45] magic damage per second.' },
    attack: { name: 'Blowdart', desc: 'Puffs a venom dart from his reed pipe.' },
    ability: { name: 'Plague Flask', desc: 'Lobs a flask at the densest enemies: [140/210/320] magic damage in 1 hex, then a cloud Poisons for [40/60/90] per second and halves healing for 3s.' },
    special: { name: 'Miasma Bloom', desc: 'A giant toxic flower erupts on the largest group (2.5 hexes): enemies are Poisoned for [100/150/230] per second and Chilled for 4s.' },
    castTime: 0.9, specialTime: 1.3, projSpeed: 10,
  },
  akane: {
    id: 'akane', name: 'Akane', title: 'Inkblade', cost: 3, classes: ['blademaster', 'arcanist'], element: 'Ink',
    color: '#ff4a4a', color2: '#14141e', role: 'Diver, execute',
    stats: base({ hp: 700, ad: 66, armor: 32, mr: 30, as: 0.85, mana: 70, manaStart: 10, crit: 0.3, speed: 2.3 }),
    passive: { name: 'Brushstroke', desc: 'Every attack paints an ink rune on the target. The 3rd rune detonates for [150/225/340] magic damage.' },
    attack: { name: 'Draw Cut', desc: 'A rising draw-cut from the low guard.' },
    ability: { name: 'Crescent Script', desc: 'Dashes through her target, cutting a 3-hex line: [220/330/500] + 70% AD physical damage to every enemy on it.' },
    special: { name: 'Final Calligraphy', desc: 'Paints a great stroke across the field, blinking to up to 4 enemies with the lowest Health: [240/360/560] + 80% AD physical damage each.' },
    castTime: 0.8, specialTime: 1.4, projSpeed: 0,
  },
  wren: {
    id: 'wren', name: 'Wren', title: 'Songweaver', cost: 3, classes: ['hunter', 'oracle'], element: 'Song',
    color: '#5ae0c8', color2: '#a252aa', role: 'Ranged support',
    stats: base({ hp: 600, ad: 54, armor: 24, mr: 30, as: 0.8, range: 4, mana: 80, manaStart: 20 }),
    passive: { name: 'Rhythm', desc: 'Every 4th attack plays a chord: allies within 2 hexes gain 15% Attack Speed for 3s.' },
    attack: { name: 'Lyre Shot', desc: 'Looses an arrow from his lyre-bow.' },
    ability: { name: 'Ballad of Mending', desc: 'Heals the 2 most injured allies for [200/300/450] and shields them for [90/135/200].' },
    special: { name: 'Crescendo', desc: 'One great chord: enemies within 4 hexes take [260/390/600] magic damage and are stunned for 0.75s; allies gain 25% Attack Speed for 4s.' },
    castTime: 1.0, specialTime: 1.4, projSpeed: 12,
  },
  gorrum: {
    id: 'gorrum', name: 'Gorrum', title: 'Siegebreaker', cost: 4, classes: ['ironclad', 'hunter'], element: 'Steam',
    color: '#e6b85a', color2: '#d8703a', role: 'Ranged tank, artillery',
    stats: base({ hp: 900, ad: 70, armor: 45, mr: 35, as: 0.6, range: 3, mana: 90, manaStart: 30, speed: 1.7 }),
    passive: { name: 'Boiler Plating', desc: 'Each attack vents steam: +4 Armor and Magic Resist, up to 12 times.' },
    attack: { name: 'Scattergun', desc: 'A cannon blast that also hits an enemy next to the target for 40% damage.' },
    ability: { name: 'Mortar Volley', desc: 'Lobs 3 mortar shells at the farthest enemies: [180/270/420] magic damage each in 1 hex.' },
    special: { name: 'Siege Cannon', desc: 'Braces and fires a colossal shot down a line: [450/675/1050] + 150% AD physical damage to every enemy hit, knocking them back.' },
    castTime: 1.0, specialTime: 1.6, projSpeed: 12,
  },
  ren: {
    id: 'ren', name: 'Ren', title: 'the Pale Ronin', cost: 4, classes: ['blademaster', 'oracle'], element: 'Spirit',
    color: '#8ad0f0', color2: '#f0d080', role: 'Duelist, undying',
    stats: base({ hp: 820, ad: 72, armor: 35, mr: 35, as: 0.8, mana: 80, manaStart: 20, speed: 2.2 }),
    passive: { name: 'Vow Unbroken', desc: 'The first time Ren would die, he becomes a spirit for 2.5s (untargetable, attacks heal him for 100% of the damage), then reforms with [25/30/40]% Health.' },
    attack: { name: 'Moon Cut', desc: 'A clean descending cut of spectral steel.' },
    ability: { name: 'Spirit Draw', desc: 'A wide draw-cut in front of him: [260/390/600] + 100% AD physical damage to adjacent enemies; heals for 30% of the damage.' },
    special: { name: 'Hundred Lanterns', desc: 'Spirit lanterns rise: allies heal 15% max Health, and Ren cuts through the 3 lowest-Health enemies for [320/480/760] magic damage each.' },
    castTime: 0.9, specialTime: 1.6, projSpeed: 0,
  },
  drakhar: {
    id: 'drakhar', name: 'Drakhar', title: 'Ashwyrm', cost: 5, classes: ['ironclad', 'blademaster'], element: 'Magma',
    color: '#ff7a1a', color2: '#3a1c24', role: 'Bruiser, area',
    stats: base({ hp: 1050, ad: 80, armor: 50, mr: 40, as: 0.65, mana: 90, manaStart: 30, speed: 1.9 }),
    passive: { name: 'Molten Scales', desc: 'Melee attackers take [25/40/120] magic damage per hit. Immune to Burn.' },
    attack: { name: 'Ashen Blade', desc: 'An overhead chop with a molten greatsword.' },
    ability: { name: 'Magma Cleave', desc: 'A colossal sweep: [300/450/1400] + 120% AD physical damage to enemies within 1.5 hexes; the ground burns for [60/90/280] per second for 3s.' },
    special: { name: 'Dragonfall', desc: 'Spreads his wings, leaps onto the largest enemy group and erupts: [600/900/2700] magic damage in 2 hexes and a 1.25s stun. Takes 40% less damage for 5s.' },
    castTime: 1.0, specialTime: 1.6, projSpeed: 0,
  },
  chronia: {
    id: 'chronia', name: 'Chronia', title: 'the Hourglass Sage', cost: 5, classes: ['arcanist', 'oracle'], element: 'Time',
    color: '#f0d070', color2: '#3e56a4', role: 'Mage, rewind',
    stats: base({ hp: 680, ad: 46, armor: 26, mr: 40, as: 0.7, range: 4, mana: 90, manaStart: 30 }),
    passive: { name: 'Borrowed Time', desc: 'Every 6s, the most injured ally regains 40% of the Health they lost in the last 3s.' },
    attack: { name: 'Time Mote', desc: 'Flicks a mote of frozen time.' },
    ability: { name: 'Time Lock', desc: 'Freezes the strongest enemy in time for [1.5/2/3]s and deals [180/270/800] magic damage.' },
    special: { name: 'Rewind', desc: 'Turns the hourglass: every ally returns to the Health they had 4s ago (if higher); enemies take [300/450/1400] magic damage and are Chilled for 3s.' },
    castTime: 1.0, specialTime: 1.8, projSpeed: 12,
  },
};

export const HERO_IDS = Object.keys(HEROES) as HeroId[];

/** pool copies per hero by cost (shared by all players) */
export const POOL_SIZE: Record<number, number> = { 1: 30, 2: 25, 3: 18, 4: 12, 5: 10 };

export const starMult = (star: number) => (star === 1 ? 1 : star === 2 ? 1.8 : 3.24);
