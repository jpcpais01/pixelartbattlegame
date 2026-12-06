/**
 * The five classes. Every hero has exactly two: the first 10 heroes are all
 * 10 possible pairs and the 5 newer ones add a second set of pairs, so each
 * class has 6 heroes. Breakpoints 1/3/5/7 count
 * every unit on the battlefield (copies included). Tiers are cumulative.
 */
export type ClassId = 'ironclad' | 'blademaster' | 'arcanist' | 'hunter' | 'oracle';

export interface ClassDef {
  id: ClassId;
  name: string;
  color: string;
  icon: string; // icon key (ui/icons)
  blurb: string;
  tiers: { n: number; desc: string }[];
}

export const BREAKS = [1, 3, 5, 7];

export const CLASSES: Record<ClassId, ClassDef> = {
  ironclad: {
    id: 'ironclad',
    name: 'Ironclad',
    color: '#8fb3ff',
    icon: 'shield',
    blurb: 'Walls of steel and stone that hold the line.',
    tiers: [
      { n: 1, desc: 'Ironclads gain +12% max Health.' },
      { n: 3, desc: 'Ironclads start combat with a shield worth 20% of their max Health.' },
      { n: 5, desc: 'All allies gain +25 Armor and Magic Resist. Ironclads gain +50 instead.' },
      { n: 7, desc: 'Unbreakable: Ironclads are immune to crowd control and reflect 25% of damage taken.' },
    ],
  },
  blademaster: {
    id: 'blademaster',
    name: 'Blademaster',
    color: '#ffb35c',
    icon: 'swords',
    blurb: 'Relentless duelists who strike faster with every blow.',
    tiers: [
      { n: 1, desc: 'Blademasters gain +12% Attack Speed.' },
      { n: 3, desc: 'Blademaster attacks have a 25% chance to strike twice.' },
      { n: 5, desc: 'Blademasters gain +30% Crit Chance and +30% Crit Damage.' },
      { n: 7, desc: 'Every 3rd Blademaster attack unleashes a phantom blade wave through a line of enemies for 120% Attack Damage.' },
    ],
  },
  arcanist: {
    id: 'arcanist',
    name: 'Arcanist',
    color: '#c58bff',
    icon: 'rune',
    blurb: 'Wielders of raw aether whose spells grow ever stronger.',
    tiers: [
      { n: 1, desc: 'Arcanists gain +20 Ability Power.' },
      { n: 3, desc: 'All allies gain +20 Ability Power. Arcanists gain +45 instead.' },
      { n: 5, desc: 'Arcanists gain 3 Mana per second.' },
      { n: 7, desc: 'Echo: Arcanist abilities cast a second time at 40% power.' },
    ],
  },
  hunter: {
    id: 'hunter',
    name: 'Hunter',
    color: '#7ee08a',
    icon: 'bow',
    blurb: 'Patient marksmen who mark their prey for death.',
    tiers: [
      { n: 1, desc: 'Hunters deal +10% damage.' },
      { n: 3, desc: 'Hunters gain +1 Range and +20% Attack Speed.' },
      { n: 5, desc: 'Hunter attacks Mark their target: Marked enemies take 20% more damage from all sources.' },
      { n: 7, desc: 'Hunter attacks split, firing 2 extra shots at nearby enemies for 50% damage.' },
    ],
  },
  oracle: {
    id: 'oracle',
    name: 'Oracle',
    color: '#7fe8ff',
    icon: 'eye',
    blurb: 'Seers and healers who bend fate around their allies.',
    tiers: [
      { n: 1, desc: 'Oracles restore 2% of their max Health per second.' },
      { n: 3, desc: 'Every 5 seconds, the lowest-health ally is healed for 15% of their max Health.' },
      { n: 5, desc: 'All allies gain +25% healing and shielding received. Oracles shield adjacent allies for 150 every 4 seconds.' },
      { n: 7, desc: "Fate's Grace: the first ally that would die is instead restored to 50% Health and becomes untargetable for 1.5 seconds." },
    ],
  },
};

export const CLASS_IDS = Object.keys(CLASSES) as ClassId[];

/** active tier index (-1 = none) for a count */
export function tierFor(count: number): number {
  let t = -1;
  for (let i = 0; i < BREAKS.length; i++) if (count >= BREAKS[i]) t = i;
  return t;
}
